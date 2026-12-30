use serde_json::{json, Value};
use std::{collections::HashSet, sync::{Mutex, atomic::{AtomicBool, AtomicU64, Ordering}}, time::{Duration, Instant}};
use tauri::{AppHandle, Emitter, Manager, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const ARGS: &str = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=user-gesture-required";
const MEDIA_RULES: &str = include_str!("../../../learning_calendar/media_types.json");
const CANVAS_MODULES: &str = include_str!("../../scripts/canvas-modules.js");
const AGENT: &str = include_str!("../../scripts/campus-agent.js");
const SNAPSHOT: &str = include_str!("../../scripts/campus-snapshot.js");

#[derive(Default)]
pub struct CampusState {
    gate: tokio::sync::Mutex<()>,
    epoch: AtomicU64,
    debug: AtomicBool,
    conserve_idle: AtomicBool,
    sequence: AtomicU64,
    loaded: Mutex<HashSet<String>>,
}

impl CampusState {
    pub(crate) fn set_loaded(&self, label: &str, loaded: bool) {
        let mut pages = self.loaded.lock().unwrap_or_else(|err| err.into_inner());
        if loaded { pages.insert(label.to_owned()); } else { pages.remove(label); }
    }

    fn is_loaded(&self, label: &str) -> bool {
        self.loaded.lock().unwrap_or_else(|err| err.into_inner()).contains(label)
    }
}

fn navigate(view: &WebviewWindow, url: url::Url) -> tauri::Result<()> {
    // WebView2 queues navigation. The first poll must not read the previous course.
    let state = view.state::<CampusState>();
    let was_loaded = state.is_loaded(view.label());
    state.set_loaded(view.label(), false);
    if let Err(error) = view.navigate(url) {
        state.set_loaded(view.label(), was_loaded);
        return Err(error);
    }
    Ok(())
}

// Trim idle working sets without closing the LMS session, suspending scripts
// or slowing down the active timer. Older WebView2 builds keep the default.
#[cfg(windows)]
fn memory_target(view: &WebviewWindow, conserve: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;
    let _ = view.with_webview(move |platform| {
        // The callback runs on the WebView's own COM apartment.
        let Ok(core) = (unsafe { platform.controller().CoreWebView2() }) else { return; };
        if let Ok(memory) = core.cast::<ICoreWebView2_19>() {
            let target = if conserve { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW }
                else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
            let _ = unsafe { memory.SetMemoryUsageTargetLevel(target) };
        }
    });
}

#[cfg(not(windows))]
fn memory_target(_: &WebviewWindow, _: bool) {}

#[tauri::command]
pub fn resource_policy(app: AppHandle, webview: Webview, mode: String, hidden: bool) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    let conserve = match mode.as_str() {
        "standard" => false,
        "low" | "balanced" => true,
        _ => return Err("성능 설정을 확인하세요.".into()),
    };
    let state = app.state::<CampusState>();
    let changed = state.conserve_idle.swap(conserve, Ordering::SeqCst) != conserve;
    if changed || conserve {
        if let Some(view) = app.get_webview_window("main") {
            memory_target(&view, conserve && hidden);
        }
    }
    if changed {
        if let Ok(_idle) = state.gate.try_lock() {
            if let Some(view) = app.get_webview_window("campus-worker") {
                memory_target(&view, conserve);
            }
        }
    }
    Ok(())
}

struct CampusVisit(WebviewWindow);
impl CampusVisit {
    fn start(view: &WebviewWindow) -> Self {
        if view.state::<CampusState>().conserve_idle.load(Ordering::SeqCst) {
            memory_target(view, false);
        }
        Self(view.clone())
    }
}
impl Drop for CampusVisit {
    fn drop(&mut self) {
        let _ = self.0.hide();
        if self.0.state::<CampusState>().conserve_idle.load(Ordering::SeqCst) {
            memory_target(&self.0, true);
        }
    }
}

pub fn directory(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let local = match crate::account_profile::TOOL_ROOT.get() {
        Some(web) => web.with_file_name("Local").join(&app.config().identifier),
        None => app.path().app_local_data_dir().map_err(|_| "학교 저장소를 준비하지 못했습니다.")?,
    };
    Ok(crate::account_profile::scoped(local).join("campus-session"))
}

fn worker(app: &AppHandle) -> Result<WebviewWindow, String> {
    if let Some(view) = app.get_webview_window("campus-worker") { return Ok(view); }
    let gate = app.state::<crate::auth::AuthGate>();
    let _guard = gate.0.lock().map_err(|_| "학사 정보를 불러올 창을 준비하지 못했습니다.")?;
    if let Some(view) = app.get_webview_window("campus-worker") { return Ok(view); }
    app.state::<CampusState>().set_loaded("campus-worker", false);
    WebviewWindowBuilder::new(app, "campus-worker", WebviewUrl::External("https://canvas.bufs.ac.kr/".parse().unwrap()))
        .title("Calix 동기화").inner_size(1280.0, 900.0).visible(false).focused(false).skip_taskbar(true)
        .data_directory(directory(app)?).additional_browser_args(ARGS)
        .initialization_script_for_all_frames(format!("{}\n{}",AGENT.replace("__CALIX_MEDIA_RULES__", MEDIA_RULES),CANVAS_MODULES))
        .on_navigation(crate::auth::campus)
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build().map_err(|e| format!("학사 정보 조회용 브라우저를 열지 못했습니다. ({e})"))
}

fn current(app: &AppHandle, epoch: u64) -> Result<(), String> {
    if app.state::<CampusState>().epoch.load(Ordering::SeqCst) != epoch { Err("CANCELLED".into()) } else { Ok(()) }
}

pub(crate) async fn evaluate(view: &WebviewWindow, script: String) -> Result<Value, String> {
    // A callback dispatched against about:blank can be lost when WebView2
    // replaces the document. The caller's poll owns cancellation and the deadline.
    if !view.state::<CampusState>().is_loaded(view.label()) {
        return Ok(Value::Null);
    }
    let (sender, receiver) = tokio::sync::oneshot::channel::<String>();
    let sender = Mutex::new(Some(sender));
    view.eval_with_callback(script, move |value| {
        if let Ok(mut sender) = sender.lock() { if let Some(sender) = sender.take() { let _ = sender.send(value); } }
    }).map_err(|_| "BROWSER_SCRIPT_FAILED")?;
    let text = tokio::time::timeout(Duration::from_secs(8), receiver).await.map_err(|_| "BROWSER_SCRIPT_TIMEOUT")?.map_err(|_| "BROWSER_CLOSED")?;
    if text.len() > 4 * 1024 * 1024 { return Err("BROWSER_RESPONSE_TOO_LARGE".into()); }
    let value: Value = serde_json::from_str(&text).map_err(|_| "INVALID_BROWSER_RESPONSE")?;
    if let Value::String(text) = value { serde_json::from_str(&text).map_err(|_| "INVALID_BROWSER_RESPONSE".into()) } else { Ok(value) }
}

async fn request(app: &AppHandle, view: &WebviewWindow, operation: &str, course: Value, epoch: u64) -> Result<Value, String> {
    let id = app.state::<CampusState>().sequence.fetch_add(1, Ordering::SeqCst).to_string();
    let deadline = Instant::now() + Duration::from_secs(65);
    let mut started = false;
    loop {
        current(app, epoch)?;
        if Instant::now() > deadline { return Err("BROWSER_REQUEST_TIMEOUT".into()); }
        if let Ok(url) = view.url() {
            if url.host_str().is_some_and(|host| host != "canvas.bufs.ac.kr") { return Err("AUTH_REQUIRED".into()); }
        }
        let script = if !started {
            format!("(()=>{{if(location.origin!=='https://canvas.bufs.ac.kr')return {{status:'loading'}};const s=window[Symbol.for('calix.campus.reader')];if(!s)return {{status:'loading'}};s.debug={debug};s.start({},{},{});return {{status:'started'}};}})()", json!(id), json!(operation), json!(course), debug=app.state::<CampusState>().debug.load(Ordering::SeqCst))
        } else {
            format!("(()=>{{const s=window[Symbol.for('calix.campus.reader')];return s?.jobs[{}]?{{...s.jobs[{}],logs:s.logs.splice(0)}}:{{status:'lost'}};}})()", json!(id),json!(id))
        };
        let value = evaluate(view, script).await?;
        if app.state::<CampusState>().debug.load(Ordering::SeqCst) {
            if let Some(logs)=value["logs"].as_array() { for log in logs { if let Some(message)=log.as_str() { let _=app.emit_to("main","campus:diagnostic",json!({"message":message})); } } }
        }
        match value["status"].as_str() {
            Some("started") => started = true,
            Some("ready") => return Ok(value["value"].clone()),
            Some("error") => return Err(value["error"].as_str().unwrap_or("BROWSER_REQUEST_FAILED").to_string()),
            Some("lost") => return Err("BROWSER_NAVIGATED".into()),
            _ => (),
        }
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
}

async fn identity(app: &AppHandle, view: &WebviewWindow, epoch: u64) -> Result<Value, String> {
    request(app, view, "identity", Value::Null, epoch).await
}

pub async fn identity_internal(app: &AppHandle) -> Result<Value, String> {
    let state = app.state::<CampusState>();
    let epoch = state.epoch.load(Ordering::SeqCst);
    let _guard = state.gate.lock().await;
    current(app, epoch)?;
    let view = worker(app)?;
    let _visit = CampusVisit::start(&view);
    if state.is_loaded(view.label()) && view.url().ok().and_then(|u|u.host_str().map(str::to_owned)).as_deref() != Some("canvas.bufs.ac.kr") {
        navigate(&view, "https://canvas.bufs.ac.kr/".parse().unwrap()).map_err(|_|"BROWSER_NAVIGATION_FAILED")?;
        let deadline = Instant::now()+Duration::from_secs(20);
        loop {
            current(app,epoch)?;
            if Instant::now()>deadline { return Err("AUTH_REQUIRED".into()); }
            let ready=evaluate(&view,"(location.origin==='https://canvas.bufs.ac.kr'&&!!window[Symbol.for('calix.campus.reader')])".into()).await?;
            if ready==true { break; }
            tokio::time::sleep(Duration::from_millis(150)).await;
        }
    }
    identity(app, &view, epoch).await
}

#[tauri::command]
pub async fn campus_identity(app: AppHandle, webview: Webview) -> Result<Value, String> {
    crate::auth::trusted(&webview, &["main"])?;
    identity_internal(&app).await
}

#[tauri::command]
pub fn campus_debug(app: AppHandle, webview: Webview, enabled: bool) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    if enabled { crate::require_developer()?; }
    app.state::<CampusState>().debug.store(enabled, Ordering::SeqCst);
    if let Some(view)=app.get_webview_window("campus-worker") {
        let script=format!("(()=>{{const walk=(w,n=0)=>{{if(n>6)return;try{{const s=w[Symbol.for('calix.campus.reader')];if(s){{s.debug={enabled};if(!s.debug)s.logs=[];}}for(const f of w.document.querySelectorAll('iframe'))if(f.contentWindow)walk(f.contentWindow,n+1);}}catch{{}}}};walk(window);}})()");
        let _=view.eval(script);
    }
    Ok(())
}

#[tauri::command]
pub fn campus_cancel(app: AppHandle, webview: Webview) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    app.state::<CampusState>().epoch.fetch_add(1, Ordering::SeqCst);
    if let Some(view)=app.get_webview_window("campus-worker") {
        let _=view.eval("(()=>{const walk=(w,n=0)=>{if(n>6)return;try{w[Symbol.for('calix.campus.reader')]?.cancel();for(const f of w.document.querySelectorAll('iframe'))if(f.contentWindow)walk(f.contentWindow,n+1);}catch{}};walk(window);})()");
        let _=view.hide();
    }
    Ok(())
}

fn progress(app: &AppHandle, run_id: &str, message: String, log: bool) {
    if !log || app.state::<CampusState>().debug.load(Ordering::SeqCst) {
        let _ = app.emit_to("main", "campus:progress", json!({"runId":run_id,"message":message,"log":log}));
    }
}

async fn course_snapshot(app: &AppHandle, view: &WebviewWindow, owner: &str, course: u64, epoch: u64, entry:Option<&str>, known:bool) -> Result<Value, String> {
    let start_url=entry.and_then(|value|url::Url::parse(value).ok()).filter(|u|u.scheme()=="https" && u.host_str()==Some("canvas.bufs.ac.kr") && u.port_or_known_default()==Some(443) && u.username().is_empty() && u.password().is_none() && u.path().starts_with(&format!("/courses/{course}/external_tools/"))).unwrap_or_else(||format!("https://canvas.bufs.ac.kr/courses/{course}").parse().unwrap());
    navigate(view, start_url).map_err(|_| "COURSE_NAVIGATION_FAILED")?;
    let deadline = Instant::now() + Duration::from_secs(30);
    let mut routes = HashSet::new();
    let mut last = String::new();
    let mut since = Instant::now();
    let mut shown = false;
    let course_key = course.to_string();
    let started = Instant::now();
    loop {
        current(app, epoch)?;
        if Instant::now() > deadline { return Err("COURSE_CONTENT_TIMEOUT".into()); }
        if view.url().ok().and_then(|u|u.host_str().map(str::to_owned)).is_some_and(|host|host!="canvas.bufs.ac.kr") { return Err("AUTH_REQUIRED".into()); }
        let script = format!(r#"(()=>{{try{{const snapshot=JSON.parse({SNAPSHOT});let network=null,logs=[],viewport={{width:innerWidth,height:innerHeight,hidden:document.hidden}};const scan=(d,n=0)=>{{if(n>6)return;const root=d.querySelector('#root[data-canvas_course_id]');if(root&&root.getAttribute('data-canvas_course_id')==={course_id}){{const w=d.defaultView;if(w[Symbol.for('calix.campus.reader')])w[Symbol.for('calix.campus.reader')].debug={debug};network=w[Symbol.for('calix.campus.reader')]?.courses[{course_id}]||null;if({debug})logs.push(...(w[Symbol.for('calix.campus.reader')]?.logs.splice(0)||[]));viewport={{width:w.innerWidth,height:w.innerHeight,hidden:d.hidden}};}}for(const f of d.querySelectorAll('iframe')){{try{{if(f.contentDocument)scan(f.contentDocument,n+1)}}catch{{}}}}}};scan(document);return {{snapshot,network,viewport,logs}};}}catch{{return {{error:'SNAPSHOT_FAILED'}};}}}})()"#, course_id=json!(course.to_string()),debug=app.state::<CampusState>().debug.load(Ordering::SeqCst));
        let value = evaluate(view, script).await?;
        if value.is_null() {
            tokio::time::sleep(Duration::from_millis(150)).await;
            continue;
        }
        if value.get("error").is_some() { return Err("SNAPSHOT_FAILED".into()); }
        if app.state::<CampusState>().debug.load(Ordering::SeqCst) {
            if let Some(logs)=value["logs"].as_array() { for log in logs { if let Some(message)=log.as_str() { let _=app.emit_to("main","campus:diagnostic",json!({"message":message})); } } }
        }
        let snap = &value["snapshot"];
        if value["viewport"]["width"].as_u64().unwrap_or(0) == 0 || value["viewport"]["height"].as_u64().unwrap_or(0) == 0 || (!shown && value["viewport"]["hidden"]==true && started.elapsed()>=Duration::from_secs(3)) {
            if !shown { view.show().map_err(|_| "COLLECTION_VIEWPORT_ZERO")?; shown = true; }
            tokio::time::sleep(Duration::from_millis(250)).await; continue;
        }
        if snap["state"] == "navigate" {
            if let Some(url) = snap["url"].as_str() {
                let parsed = url::Url::parse(url).map_err(|_| "UNSAFE_COURSE_URL")?;
                if parsed.scheme() != "https" || parsed.host_str() != Some("canvas.bufs.ac.kr") || parsed.port_or_known_default() != Some(443) || !parsed.username().is_empty() || parsed.password().is_some() || !parsed.path().starts_with(&format!("/courses/{course}/")) { return Err("UNSAFE_COURSE_URL".into()); }
                if routes.insert(url.to_string()) { navigate(view, parsed).map_err(|_| "COURSE_NAVIGATION_FAILED")?; }
            }
            last.clear();
        } else if snap["state"] == "ready" && snap["course_id"].as_str() == Some(course_key.as_str()) && snap["owner"].as_str() == Some(owner) {
            let network = &value["network"];
            let items = snap["items"].as_array().ok_or("INVALID_VIDEO_LIST")?;
            let loaded = network["modules"] == true && network["lessons"] == true && network["pending"].as_u64() == Some(0) && network["failed"] != true;
            if network["failed"] == true && network["pending"].as_u64() == Some(0) { return Err("COURSE_RESPONSE_FAILED".into()); }
            if loaded && (network["unsupported"] == true || snap["unsupported_items"].as_u64().unwrap_or(0) > 0) { return Err("UNSUPPORTED_LEARNING_CONTENT".into()); }
            let allowed_empty = !items.is_empty() || network["hasVideo"] == false;
            let complete_count = items.len() as u64 >= network["videoCount"].as_u64().unwrap_or(0);
            if loaded && allowed_empty && complete_count {
                let signature = serde_json::to_string(snap).map_err(|_| "INVALID_SNAPSHOT")?;
                if signature != last { last = signature; since = Instant::now(); }
                else if since.elapsed() >= Duration::from_secs(1) { let _ = view.hide(); return Ok(snap.clone()); }
            } else { last.clear(); }
        } else {
            last.clear();
            if !known && started.elapsed()>=Duration::from_secs(5) {return Err("LEARNINGX_NOT_FOUND".into());}
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
}

fn cancel_reads(view:&WebviewWindow) {
    let _=view.eval("(()=>{const walk=(w,n=0)=>{if(n>6)return;try{w[Symbol.for('calix.campus.reader')]?.cancel();for(const f of w.document.querySelectorAll('iframe'))if(f.contentWindow)walk(f.contentWindow,n+1);}catch{}};walk(window);})()");
}
async fn bounded_request(app:&AppHandle,view:&WebviewWindow,operation:&str,course:Option<u64>,epoch:u64,budget:Duration)->Result<Value,String> {
    if budget.is_zero(){return Err("COURSE_BUDGET_EXCEEDED".into());}
    match tokio::time::timeout(budget,request(app,view,operation,json!(course),epoch)).await {
        Ok(value)=>value,
        Err(_)=>{cancel_reads(view);Err("COURSE_BUDGET_EXCEEDED".into())}
    }
}
fn reuse_manifest(probe:&Value, previous:&str)->bool {
    probe["cacheable"]==true && probe["complete"]==true && previous.len()==64 && previous.bytes().all(|b|b.is_ascii_hexdigit()) && probe["digest"].as_str()==Some(previous)
}
fn manifest_matches_snapshot(snapshot:&Value,baseline:&Value)->bool {
    snapshot["items"].as_array().is_some_and(|rows|rows.iter().all(|item|item["url"].as_str().and_then(|url|url.split("/modules/items/").nth(1)).and_then(|tail|tail.split(['?','#','/']).next()).is_some_and(|id|item["completed"].is_boolean() && baseline["states"][id]==item["completed"])))
}
#[cfg(test)]
mod incremental_tests {
    use super::*;
    #[test]
    fn initial_load_and_navigation_gate_only_the_affected_view() {
        let state = CampusState::default();
        assert!(!state.is_loaded("campus-worker"));
        state.set_loaded("main", true);
        assert!(!state.is_loaded("campus-worker"));
        state.set_loaded("campus-worker", true);
        assert!(state.is_loaded("campus-worker"));
        state.set_loaded("campus-worker", false);
        assert!(!state.is_loaded("campus-worker"));
        assert!(state.is_loaded("main"));
    }
    #[test]
    fn fresh_content_must_match_verified_hash() {
        let hash="a".repeat(64);
        assert!(reuse_manifest(&json!({"cacheable":true,"complete":true,"digest":hash}),&hash));
        assert!(!reuse_manifest(&json!({"cacheable":true,"complete":true,"digest":"b".repeat(64)}),&hash));
        assert!(!reuse_manifest(&json!({"cacheable":false,"complete":true,"digest":hash}),&hash));
        assert!(!reuse_manifest(&json!({"cacheable":true,"complete":false,"digest":hash}),&hash));
    }
    #[test]
    fn stale_dom_cannot_seed_a_newer_api_fingerprint() {
        let snapshot=json!({"items":[{"url":"/courses/1/modules/items/123","completed":false}]});
        assert!(manifest_matches_snapshot(&snapshot,&json!({"states":{"123":false}})));
        assert!(!manifest_matches_snapshot(&snapshot,&json!({"states":{"123":true}})));
        assert!(!manifest_matches_snapshot(&snapshot,&json!({"states":{}})));
        assert!(!manifest_matches_snapshot(&json!({"items":[{"url":"/courses/1/modules/items/123","completed":null}]}),&json!({"states":{"123":null}})));
    }
}

#[tauri::command]
pub async fn campus_collect(app: AppHandle, webview: Webview, run_id: String, cache: Option<Value>, attendance_sync: Option<bool>) -> Result<Value, String> {
    crate::auth::trusted(&webview, &["main"])?;
    if run_id.len() != 32 || !run_id.bytes().all(|b| b.is_ascii_hexdigit()) { return Err("INVALID_RUN".into()); }
    let state = app.state::<CampusState>();
    let epoch = state.epoch.load(Ordering::SeqCst);
    let _guard = state.gate.lock().await;
    current(&app, epoch)?;
    let view = worker(&app)?;
    let _visit = CampusVisit::start(&view);
    let collection_deadline=Instant::now()+Duration::from_secs(180);
    let who = bounded_request(&app,&view,"identity",None,epoch,Duration::from_secs(12)).await?;
    let owner = who["owner"].as_str().ok_or("INVALID_OWNER")?;
    let courses = who["courses"].as_array().ok_or("INVALID_COURSES")?;
    let mut results = Vec::new();
    let mut responses = serde_json::Map::new();
    let known = cache.filter(|c|c["owner"].as_str()==Some(owner)).unwrap_or(Value::Null);
    let mut reused = 0;
    let courses_started = Instant::now();
    let attendance_enabled = attendance_sync.unwrap_or(false);
    for (index, course) in courses.iter().enumerate() {
        current(&app, epoch)?;
        let id = course["id"].as_u64().ok_or("INVALID_COURSE")?;
        progress(&app, &run_id, format!("{} / 주차학습 확인 중", course["name"].as_str().unwrap_or("수업")), false);
        let remaining=collection_deadline.saturating_duration_since(Instant::now());
        let remaining_seconds = if index == 0 {
            None
        } else {
            let average = courses_started.elapsed().as_secs_f64() / index as f64;
            let estimate = average * (courses.len() - index) as f64;
            Some(estimate.min(remaining.as_secs_f64()).ceil() as u64 + 1)
        };
        let _=app.emit_to("main","campus:progress",json!({"runId":run_id,"message":format!("{} 확인 중",course["name"].as_str().unwrap_or("수업")),"current":index,"total":courses.len(),"remainingSeconds":remaining_seconds}));
        if remaining.is_zero(){
            results.push(json!({"course_id":id,"error":"COLLECTION_BUDGET_EXCEEDED"}));
            responses.insert(format!("/api/v1/courses/{id}/assignments"),json!({"error":"COLLECTION_BUDGET_EXCEEDED"}));continue;
        }
        let course_deadline=Instant::now()+remaining.min(Duration::from_secs(45));
        let canvas=match bounded_request(&app,&view,"canvas-modules",Some(id),epoch,course_deadline.saturating_duration_since(Instant::now()).min(Duration::from_secs(13))).await {
            Ok(value)=>value,
            Err(error)=>{if error=="CANCELLED"||error=="AUTH_REQUIRED"{return Err(error);}json!({"status":"unavailable","complete":false,"items":[],"learningx":{"present":null},"warnings":["모듈 응답 시간 초과"]})}
        };
        match bounded_request(&app,&view,"assignments",Some(id),epoch,course_deadline.saturating_duration_since(Instant::now()).min(Duration::from_secs(8))).await {
            Ok(Value::Object(values))=>responses.extend(values),
            Ok(_)=>(),
            Err(error)=>{responses.insert(format!("/api/v1/courses/{id}/assignments"),json!({"error":error}));}
        }
        let need_lx=canvas["learningx"]["present"]!=false;
        let canvas_clear=canvas["complete"]==true && canvas["items"].as_array().is_some_and(|rows|rows.is_empty());
        let previous=known["videos"][id.to_string()].as_str().filter(|v|v.len()==64);
        let unchanged=if need_lx && canvas_clear { if let Some(digest)=previous {
            match bounded_request(&app,&view,"video-probe",Some(id),epoch,course_deadline.saturating_duration_since(Instant::now()).min(Duration::from_secs(8))).await {
                Ok(probe)=>reuse_manifest(&probe,digest),
                Err(error)=>{if error=="CANCELLED"{return Err(error);}false}
            }
        } else {false} } else {false};
        if unchanged {
            reused+=1;results.push(json!({"course_id":id,"unchanged":true,"fingerprint":previous}));
            progress(&app,&run_id,format!("과목 {id} 변경 없음: 저장된 영상 유지"),true);
        } else if !need_lx {
            results.push(json!({"course_id":id,"canvas":canvas,"sources_complete":canvas["complete"]==true,"verified":true}));
        } else {
            let budget=course_deadline.saturating_duration_since(Instant::now()).min(Duration::from_secs(30));
            let collected=tokio::time::timeout(budget,course_snapshot(&app,&view,owner,id,epoch,canvas["learningx"]["url"].as_str(),canvas["learningx"]["present"]==true)).await;
            match collected {
                Ok(Ok(snapshot))=>{
                    let baseline=bounded_request(&app,&view,"video-baseline",Some(id),epoch,course_deadline.saturating_duration_since(Instant::now()).min(Duration::from_secs(2))).await.unwrap_or(Value::Null);
                    let fingerprint=if canvas_clear && manifest_matches_snapshot(&snapshot,&baseline) && baseline["cacheable"]==true && baseline["complete"]==true {baseline["digest"].clone()}else{Value::Null};
                    results.push(json!({"course_id":id,"verified":true,"empty_confirmed":snapshot["items"].as_array().is_some_and(|v|v.is_empty()),"snapshot":snapshot,"fingerprint":fingerprint,"canvas":canvas,"sources_complete":canvas["complete"]==true}));
                }
                value=>{
                    let error=match value {Ok(Err(error))=>error,_=>"COURSE_CONTENT_TIMEOUT".into()};
                    if error=="CANCELLED"||error=="AUTH_REQUIRED"{return Err(error);}
                    cancel_reads(&view);
                    results.push(json!({"course_id":id,"canvas":canvas,"sources_complete":false,"error":error}));
                    progress(&app,&run_id,format!("과목 {id} 영상 확인 보류: {error}"),true);
                }
            }
        }

    }
    if attendance_enabled {
        let course_ids: Vec<u64> = courses.iter().filter_map(|course| course["id"].as_u64()).collect();
        let attendance_started = Instant::now();
        let attendance_deadline = attendance_started + Duration::from_secs(20);
        let batches = course_ids.chunks(3);
        let total_batches = batches.len();
        for (index, batch) in batches.enumerate() {
            current(&app, epoch)?;
            let remaining = attendance_deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() { break; }
            let seconds_per_batch = if index == 0 { 4.5 } else {
                attendance_started.elapsed().as_secs_f64() / index as f64
            };
            let estimate = (seconds_per_batch * (total_batches - index) as f64)
                .min(remaining.as_secs_f64()).ceil() as u64 + 1;
            let _ = app.emit_to("main", "campus:progress", json!({
                "runId": run_id, "message": "출결 확인 중", "current": courses.len(),
                "total": courses.len(), "remainingSeconds": estimate
            }));
            let budget = remaining.min(Duration::from_secs(6));
            match tokio::time::timeout(budget, request(&app, &view, "attendance-batch", json!(batch), epoch)).await {
                Ok(Ok(Value::Object(values))) => responses.extend(values),
                Ok(Err(error)) if error == "CANCELLED" => return Err(error),
                Err(_) => cancel_reads(&view),
                _ => (),
            }
        }
    }
    let _=app.emit_to("main","campus:progress",json!({"runId":run_id,"message":"변경 사항 저장 중","current":courses.len(),"total":courses.len()}));
    let final_identity = bounded_request(&app,&view,"owner",None,epoch,Duration::from_secs(8)).await?;
    if final_identity["owner"] != who["owner"] { return Err("AUTH_REQUIRED".into()); }
    let _ = view.hide();
    let result = json!({"owner":owner,"courses":courses,"results":results,"responses":responses,"transport":"webview2","reused_courses":reused,"attendance_sync":attendance_enabled});
    if result.to_string().len() > 1500000 { return Err("COLLECTION_TOO_LARGE".into()); }
    Ok(result)
}

// The offline self-check uses a disposable hidden WebView. Read back both
// targets on its own UI thread so a silently ignored setting is detectable.
#[cfg(windows)]
async fn verify_memory_targets(view: &WebviewWindow) -> Result<&'static str, String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;
    for conserve in [true, false] {
        memory_target(view, conserve);
        let (sender, receiver) = tokio::sync::oneshot::channel();
        view.with_webview(move |platform| {
            let reading = (|| -> windows::core::Result<Option<bool>> {
                let core = unsafe { platform.controller().CoreWebView2()? };
                let Ok(memory) = core.cast::<ICoreWebView2_19>() else { return Ok(None); };
                let mut target = COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL;
                unsafe { memory.MemoryUsageTargetLevel(&mut target)?; }
                Ok(Some(if conserve { target == COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW }
                    else { target == COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL }))
            })();
            let _ = sender.send(reading.map_err(|e| e.to_string()));
        }).map_err(|e| e.to_string())?;
        let applied = tokio::time::timeout(Duration::from_secs(3), receiver).await
            .map_err(|_| "MEMORY_TARGET_CHECK_TIMEOUT")?.map_err(|_| "MEMORY_TARGET_CHECK_CLOSED")??;
        match applied {
            Some(true) => (),
            Some(false) => return Err("MEMORY_TARGET_CHECK_FAILED".into()),
            None => return Ok("unsupported"),
        }
    }
    Ok("low-normal")
}

pub async fn self_check(app: AppHandle) -> Result<Value, String> {
    use std::{io::{Read, Write}, net::TcpListener, sync::Arc};
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e|e.to_string())?;
    listener.set_nonblocking(true).map_err(|e|e.to_string())?;
    let address = listener.local_addr().map_err(|e|e.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    let signal = stop.clone();
    std::thread::spawn(move || {
        while !signal.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
                    let mut bytes = [0;8192];
                    let count = stream.read(&mut bytes).unwrap_or(0);
                    let request = String::from_utf8_lossy(&bytes[..count]);
                    let setting = request.starts_with("GET /set ");
                    let shared = request.lines().any(|l|l.to_ascii_lowercase().starts_with("cookie:") && l.contains("calix_probe=shared"));
                    let body = if request.starts_with("GET /ui ") {
                        "<!doctype html><div id='ui'>Calix</div>".to_owned()
                    } else if setting || request.starts_with("GET /check ") { "<!doctype html><div id='probe'>Calix offline check</div>".to_string() } else { format!("<!doctype html><script>function ready(){{if(!document.hidden&&!document.getElementById('probe'))document.body.innerHTML=\"<div id='probe' data-shared='{shared}'>Calix offline check</div>\";}}document.addEventListener('visibilitychange',ready);document.addEventListener('DOMContentLoaded',ready);</script>") };
                    let cookie = if setting {
                        "Set-Cookie: calix_probe=shared; Path=/; HttpOnly; SameSite=Lax\r\n"
                    } else if request.starts_with("GET /next ") {
                        "Set-Cookie: calix_probe=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax\r\n"
                    } else { "" };
                    let response = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n{cookie}Connection: close\r\n\r\n{body}",body.len());
                    let _ = stream.write_all(response.as_bytes());
                },
                Err(_) => std::thread::sleep(Duration::from_millis(10)),
            }
        }
    });
    let folder = std::env::temp_dir().join(format!("calix-webview-check-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
    let mut views = Vec::new();
    let mut readings = Vec::new();
    let mut window_centered = false;
    let result = async {
        // Reproduce login's nested WebView while the local UI browser is open.
        // Both origins are identical, so a profile leak cannot hide behind CORS.
        let url = |path: &str| format!("http://{address}/{path}").parse::<url::Url>().unwrap();
        let ui = WebviewWindowBuilder::new(&app, "check-ui", WebviewUrl::External(url("ui")))
            .inner_size(1024.0, 768.0).visible(false).focused(false).skip_taskbar(true)
            .data_directory(folder.join("ui")).additional_browser_args(crate::reminder::UI_ARGS)
            .build().map_err(|e| e.to_string())?;
        views.push(ui.clone());
        let deadline = Instant::now() + Duration::from_secs(25);
        loop {
            let ready = evaluate(&ui, "!!document.getElementById('ui')".into()).await?;
            if ready == true { break; }
            if Instant::now() > deadline { return Err("LOGIN_PARENT_TIMEOUT".to_owned()); }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        let marker = format!("calix-check-{}", std::process::id());
        let probe = format!("localStorage.getItem('{marker}')");
        if evaluate(&ui, format!("(localStorage.setItem('{marker}', 'app'), {probe} === 'app')")).await? != true {
            return Err("LOGIN_PARENT_STORAGE".to_owned());
        }
        let school = folder.join("campus");
        app.get_window("check-ui").ok_or("LOGIN_PARENT_CLOSED")?.add_child(
            crate::auth::school_view("check-embedded", url("set"), school.clone()),
            tauri::LogicalPosition::new(0.0, 48.0), tauri::LogicalSize::new(800.0, 600.0),
        ).map_err(|e| format!("LOGIN_CHILD_FAILED: {e}"))?;
        let deadline = Instant::now() + Duration::from_secs(25);
        while !app.state::<CampusState>().is_loaded("check-embedded") {
            if Instant::now() > deadline { return Err("LOGIN_CHILD_TIMEOUT".to_owned()); }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        for (label,path) in [("check-set","check"),("check-read","read")] {
            let view = WebviewWindowBuilder::new(&app,label,WebviewUrl::External(format!("http://{address}/{path}").parse().unwrap()))
                .inner_size(1280.0,900.0).decorations(false).visible(false).focused(false).skip_taskbar(true).data_directory(school.clone()).additional_browser_args(ARGS)
                .build().map_err(|e|e.to_string())?;
            views.push(view.clone());
            if readings.is_empty() {
                crate::position_main_window(&view).map_err(|e| e.to_string())?;
                if let Some(monitor) = view.current_monitor().map_err(|e| e.to_string())? {
                    let area = monitor.work_area();
                    let offset = view.outer_position().map_err(|e| e.to_string())?;
                    let size = view.outer_size().map_err(|e| e.to_string())?;
                    let centered = |position: i32, origin: i32, size: u32, available: u32|
                        (2 * (i64::from(position) - i64::from(origin)) + i64::from(size) - i64::from(available)).abs() <= 4;
                    window_centered = centered(offset.x, area.position.x, size.width, area.size.width)
                        && centered(offset.y, area.position.y, size.height, area.size.height)
                        && size.width <= area.size.width && size.height <= area.size.height;
                    if !window_centered {
                        return Err(format!(
                            "WINDOW_CENTER_CHECK_FAILED: window {}x{} at ({}, {}), work area {}x{} at ({}, {})",
                            size.width, size.height, offset.x, offset.y,
                            area.size.width, area.size.height, area.position.x, area.position.y,
                        ));
                    }
                }
                if !window_centered { return Err("WINDOW_CENTER_CHECK_FAILED".into()); }
            }
            let deadline = Instant::now()+Duration::from_secs(25);
            let started=Instant::now();
            loop {
                if Instant::now()>deadline { return Err("WEBVIEW2_CHECK_TIMEOUT".to_string()); }
                let value=evaluate(&view,"({ready:!!document.getElementById('probe'),shared:document.getElementById('probe')?.dataset.shared,width:innerWidth,height:innerHeight,hidden:document.hidden,httpOnlyHidden:!document.cookie.includes('calix_probe')})".into()).await?;
                if started.elapsed()>=Duration::from_secs(3) && value["hidden"]==true { view.show().map_err(|e|e.to_string())?; }
                if value["ready"]==true {
                    if value["width"].as_u64().unwrap_or(0)==0 || value["height"].as_u64().unwrap_or(0)==0 { view.show().map_err(|e|e.to_string())?; }
                    else { readings.push(value); break; }
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        }
        if readings[1]["shared"]!="true" || readings[1]["httpOnlyHidden"]!=true { return Err("WEBVIEW2_PROFILE_NOT_SHARED".to_string()); }
        #[cfg(windows)]
        let targets = verify_memory_targets(&views[2]).await?;
        #[cfg(not(windows))]
        let targets = "unsupported";
        // Exercise the same immediate poll used when switching courses.
        let view = &views[2];
        if evaluate(view, format!("{probe} === null")).await? != true {
            return Err("LOGIN_UI_PROFILE_SHARED".to_owned());
        }
        navigate(view, format!("http://{address}/next").parse().unwrap()).map_err(|e| e.to_string())?;
        let deadline = Instant::now() + Duration::from_secs(15);
        loop {
            let probe = evaluate(view, "({path:location.pathname})".into()).await?;
            if !probe.is_null() {
                if probe["path"] != "/next" { return Err("STALE_NAVIGATION_RESULT".to_string()); }
                break;
            }
            if Instant::now() > deadline { return Err("COURSE_NAVIGATION_TIMEOUT".to_string()); }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        if evaluate(&ui, format!("({probe} === 'app' && (localStorage.removeItem('{marker}'), true))")).await? != true {
            return Err("LOGIN_UI_PROFILE_LOST".to_owned());
        }
        Ok(json!({"passed":true,"transport":"webview2","embeddedLogin":true,"uiIsolated":true,"sameProfile":true,"httpOnlyProtected":true,"windowCentered":window_centered,"viewport":readings[1],"navigation":true,"memoryTargets":targets}))
    }.await;
    for view in views { let _=view.destroy(); }
    stop.store(true,Ordering::SeqCst);
    result
}
