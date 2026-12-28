use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, Webview, WebviewUrl, WebviewWindowBuilder};

pub const WINDOW: &str = "focus-widget";
const WIDTH: f64 = 306.0;
const HEIGHT: f64 = 202.0;

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusSnapshot {
    pub seconds: u32,
    pub next_tick_at: Option<u64>,
    pub running: bool,
    pub phase: Phase,
    pub language: String,
    #[serde(default)]
    pub actor: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub activity: Option<String>,
    pub tier: u8,
    pub grape: bool,
    pub notice: bool,
    pub alert_only: bool,
    #[serde(default)]
    pub count_up: bool,
    #[serde(default)]
    pub speech: String,
    #[serde(default)]
    pub study_label: Option<StudyLabel>,
    #[serde(default)]
    pub napping: bool,
    #[serde(default)]
    pub nap_seconds: u32,
    #[serde(default)]
    pub nap_tick_at: Option<u64>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase { Focus, Break }

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum StudyLabel { Pomodoro, Personal, Task, Anki }

#[derive(Default)]
pub struct FocusWidget {
    sample: Mutex<Option<FocusSnapshot>>,
    gate: tokio::sync::Mutex<()>,
}

fn sample(app: &AppHandle) -> Result<Option<FocusSnapshot>, String> {
    app.state::<FocusWidget>().sample.lock().map(|value| value.clone()).map_err(|error| error.to_string())
}

fn update(app: &AppHandle, value: Option<FocusSnapshot>) -> Result<(), String> {
    if let Some(ref value) = value {
        if value.actor.as_deref().is_some_and(|a| !matches!(a,"off"|"fruit"|"clone"|"gana"|"lisette"))
            || value.source.as_deref().is_some_and(|s| !matches!(s,
                "anki"|"checklist"|"calendar"|"timetable"|"planner"|"library"|"research"|"assignment"|"home"))
            || value.activity.as_deref().is_some_and(|s| value.source.is_none() || s.chars().count() > 160 || s.chars().any(char::is_control))
            || (!value.count_up && value.seconds > 10800) || value.tier > 29 || value.running != value.next_tick_at.is_some()
            || value.napping != value.nap_tick_at.is_some() || (value.napping && value.running)
            || !crate::LANGUAGES.contains(&value.language.as_str()) {
            return Err("Invalid focus widget state.".into());
        }
    }
    *app.state::<FocusWidget>().sample.lock().map_err(|error| error.to_string())? = value;
    let Some(value) = sample(app)? else {
        if let Some(window) = app.get_webview_window(WINDOW) {
            let _ = window.hide();
            window.destroy().map_err(|error| error.to_string())?;
        }
        return Ok(());
    };
    if app.get_webview_window(WINDOW).is_some() {
        return app.emit_to(WINDOW, "focus-widget:update", value).map_err(|error| error.to_string());
    }
    let monitor = app.get_webview_window("main")
        .and_then(|window| window.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let mut builder = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("focus-widget.html".into()))
        .title("Calix Focus").inner_size(WIDTH, HEIGHT).decorations(false).shadow(false).resizable(false)
        .visible(false).focused(false).skip_taskbar(true).always_on_top(true)
        .transparent(true).background_color(tauri::window::Color(0, 0, 0, 0))
        .additional_browser_args(crate::reminder::UI_ARGS);
    if std::env::args().any(|arg| arg == "--reminder-check") {
        builder = builder.data_directory(std::env::temp_dir().join(format!("calix-media-check-{}", std::process::id())));
    }
    let window = builder.build().map_err(|error| error.to_string())?;
    if let Some(monitor) = monitor {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        window.set_position(PhysicalPosition::new(
            area.position.x + (area.size.width as i32 - ((WIDTH + 16.0) * scale) as i32).max(0),
            area.position.y + (area.size.height as i32 - ((HEIGHT + 16.0) * scale) as i32).max(0),
        )).map_err(|error| error.to_string())?;
    }
    Ok(())
}

async fn update_safely(app: AppHandle, snapshot: Option<FocusSnapshot>) -> Result<(), String> {
    let state = app.state::<FocusWidget>();
    let _guard = state.gate.lock().await;
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || update(&handle, snapshot)).await.map_err(|error| error.to_string())?
}

pub async fn dismiss(app: AppHandle, user_closed: bool) -> Result<(), String> {
    update_safely(app.clone(), None).await?;
    if user_closed {
        app.emit_to("main", "focus-widget:action", "hide").map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn focus_widget_update(app: AppHandle, webview: Webview, snapshot: Option<FocusSnapshot>) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    update_safely(app, snapshot).await
}

#[tauri::command]
pub fn focus_widget_payload(app: AppHandle, webview: Webview) -> Result<Option<FocusSnapshot>, String> {
    crate::auth::trusted(&webview, &[WINDOW])?;
    sample(&app)
}

#[tauri::command]
pub fn focus_widget_ready(app: AppHandle, webview: Webview) -> Result<(), String> {
    crate::auth::trusted(&webview, &[WINDOW])?;
    if sample(&app)?.is_some() {
        app.get_webview_window(WINDOW).ok_or("Focus widget is unavailable.")?.show().map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn focus_widget_action(app: AppHandle, webview: Webview, action: String) -> Result<(), String> {
    crate::auth::trusted(&webview, &[WINDOW])?;
    if action == "hide" { return dismiss(app, true).await; }
    let current = sample(&app)?.ok_or("Focus widget is inactive.")?;
    if current.alert_only { return Ok(()); }
    if current.napping {
        return if action == "nap_end" {
            app.emit_to("main", "focus-widget:action", action).map_err(|error| error.to_string())
        } else { Ok(()) };
    }
    match (action.as_str(), current.running) {
        ("stop", _) if current.count_up && current.source.as_deref().is_some_and(|s| s != "anki") =>
            app.emit_to("main", "focus-widget:action", action).map_err(|error| error.to_string()),
        ("pause", true) | ("start", false) | ("nap_start", _) => app.emit_to("main", "focus-widget:action", action).map_err(|error| error.to_string()),
        _ => Ok(()),
    }
}

pub async fn self_check(app: AppHandle) -> Result<(), String> {
    use std::time::{Duration, Instant};
    update_safely(app.clone(), Some(FocusSnapshot {
        seconds: 17, next_tick_at: None, running: false, phase: Phase::Focus, language: "ko".into(), actor: Some("fruit".into()), source: None, activity: None, tier: 19, grape: false, notice: false, alert_only: false, count_up: false, speech: "계속 집중".into(), study_label: Some(StudyLabel::Pomodoro), napping: false, nap_seconds: 0, nap_tick_at: None,
    })).await?;
    let window = app.get_webview_window(WINDOW).ok_or("FOCUS_WIDGET_WINDOW_MISSING")?;
    let result = async {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let shown = window.is_visible().map_err(|error| error.to_string())?;
            let clock = crate::campus::evaluate(&window, "document.querySelector('#clock')?.textContent === '00:17' && !document.querySelector('#rest')?.hidden && document.querySelector('#speech')?.textContent === '계속 집중' && document.querySelector('#speech').getBoundingClientRect().bottom + 5 <= document.querySelector('.focus-study-sprite').getBoundingClientRect().top && Boolean(document.querySelector('.focus-study-sprite canvas')?.getContext('2d').getImageData(0,0,40,32).data.some((byte,index)=>index%4===3&&byte>0))".into()).await?;
            if shown && clock == true {
                #[cfg(windows)]
                {
                    use windows::Win32::{Foundation::HWND, UI::WindowsAndMessaging::{GetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TOPMOST}};
                    let hwnd = HWND(window.hwnd().map_err(|error| error.to_string())?.0);
                    let flags = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
                    if flags & WS_EX_TOPMOST.0 as isize == 0 { return Err("FOCUS_WIDGET_NOT_TOPMOST".to_string()); }
                }
                return Ok(());
            }
            if Instant::now() > deadline { return Err("FOCUS_WIDGET_UI_TIMEOUT".to_string()); }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    }.await;
    dismiss(app, false).await?;
    result
}
