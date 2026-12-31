use serde::Deserialize;
use serde_json::json;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Webview, WebviewUrl, WebviewWindowBuilder};
use tauri::webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder};

pub struct AuthGate(pub Mutex<()>);

fn local_origin(url: &url::Url) -> bool {
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    match (url.scheme(), url.host_str(), url.port()) {
        ("tauri", Some("localhost"), None) | ("http" | "https", Some("tauri.localhost"), None) => true,
        ("http", Some("127.0.0.1"), Some(5173)) => cfg!(debug_assertions),
        _ => false,
    }
}

pub(crate) fn trusted(view: &Webview, labels: &[&str]) -> Result<(), String> {
    let url = view.url().map_err(|_| "창 주소를 확인하지 못했습니다.")?;
    let local = local_origin(&url);
    if !local || !labels.contains(&view.label()) { return Err("허용되지 않는 창입니다.".into()); }
    Ok(())
}

pub(crate) fn campus(url: &url::Url) -> bool {
    url.scheme() == "https" && url.port_or_known_default() == Some(443)
        && url.username().is_empty() && url.password().is_none()
        && url.host_str().is_some_and(|host| host == "bufs.ac.kr" || host.ends_with(".bufs.ac.kr"))
}

#[tauri::command]
pub async fn auth_open(app: AppHandle, webview: Webview, theme: Option<String>, font: Option<String>, language: Option<String>) -> Result<(), String> {
    trusted(&webview, &["main"])?;
    let language = language.as_deref().filter(|value| crate::LANGUAGES.contains(value)).unwrap_or("ko");
    let gate = app.state::<AuthGate>();
    let _guard = gate.0.lock().map_err(|_| "로그인 창을 준비하지 못했습니다.")?;
    if let Some(window) = app.get_window("login") {
        window.unminimize().map_err(|_| "로그인 창을 복원하지 못했습니다.")?;
        window.show().map_err(|_| "로그인 창을 표시하지 못했습니다.")?;
        window.set_focus().map_err(|_| "로그인 창을 표시하지 못했습니다.")?;
        let _ = app.emit_to("login", "auth:theme", json!({"theme":theme,"font":font,"language":language}));
        crate::focus_developer(&app);
        return Ok(());
    }
    let theme = theme.filter(|t| crate::THEMES.contains(&t.as_str())).unwrap_or_else(|| crate::DEFAULT_THEME.into());
    let font = if font.as_deref() == Some("windows") { "windows" } else { "pretendard" };
    let page = format!("login.html?theme={theme}&font={font}&language={language}");
    crate::ui_window(&app, "login", page)
        .title("Calix 로그인").inner_size(1040.0, 780.0).min_inner_size(820.0, 600.0)
        .decorations(false).always_on_top(!app.state::<crate::DeveloperState>().0.load(std::sync::atomic::Ordering::SeqCst)).center().build()
        .map_err(|error| {
            eprintln!("Sign-in window: {error}");
            "로그인 창을 열지 못했습니다."
        })?;
    crate::focus_developer(&app);
    Ok(())
}

#[derive(Deserialize)]
pub struct Bounds { x: f64, y: f64, width: f64, height: f64 }

pub(crate) fn school_view(
    label: &str,
    url: url::Url,
    directory: std::path::PathBuf,
) -> WebviewBuilder<tauri::Wry> {
    WebviewBuilder::new(label, WebviewUrl::External(url))
        .data_directory(directory)
        .additional_browser_args(crate::campus::ARGS)
        .incognito(false)
        .general_autofill_enabled(false)
}

#[tauri::command]
pub async fn auth_mount(app: AppHandle, webview: Webview, bounds: Bounds) -> Result<(), String> {
    trusted(&webview, &["login"])?;
    if [bounds.x,bounds.y,bounds.width,bounds.height].iter().any(|n| !n.is_finite() || *n < 0.0 || *n > 10000.0)
        || bounds.width < 100.0 || bounds.height < 100.0 { return Err("로그인 화면 크기를 확인하세요.".into()); }
    let gate = app.state::<AuthGate>();
    let _guard = gate.0.lock().map_err(|_| "로그인 창을 준비하지 못했습니다.")?;
    let rect = Rect { position: LogicalPosition::new(bounds.x,bounds.y).into(), size: LogicalSize::new(bounds.width,bounds.height).into() };
    if let Some(child) = app.get_webview("school-login") {
        child.set_bounds(rect).map_err(|_| "로그인 화면 크기를 적용하지 못했습니다.")?;
        child.show().map_err(|_| "로그인 화면을 표시하지 못했습니다.")?;
        crate::focus_developer(&app);
        return Ok(());
    }
    let window = app.get_window("login").ok_or("로그인 창이 닫혔습니다.")?;
    let directory = crate::campus::directory(&app)?;
    let page_app = app.clone();
    let popup_app = app.clone();
    let builder = school_view("school-login", "https://canvas.bufs.ac.kr/login".parse().unwrap(), directory)
        .on_navigation(campus)
        .on_page_load(move |_view, payload| {
            let _ = page_app.emit_to("login", "auth:page", json!({"loaded":matches!(payload.event(),PageLoadEvent::Finished)}));
        })
        .on_new_window(move |url, _features| {
            if campus(&url) {
                let handle = popup_app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Some(child) = handle.get_webview("school-login") { let _ = child.navigate(url); }
                });
            }
            NewWindowResponse::Deny
        });
    window.add_child(builder, LogicalPosition::new(bounds.x,bounds.y), LogicalSize::new(bounds.width,bounds.height))
        .map_err(|error| {
            eprintln!("School sign-in WebView: {error}");
            "학교 로그인 화면을 불러오지 못했습니다."
        })?;
    crate::focus_developer(&app);
    Ok(())
}

#[tauri::command]
pub async fn auth_complete(app: AppHandle, webview: Webview) -> Result<(), String> {
    trusted(&webview, &["login"])?;
    let identity = crate::campus::identity_internal(&app).await.map_err(|error| {
        if error.contains("AUTH_REQUIRED") { "학교 계정에 로그인하지 않았습니다.".to_string() }
        else if error.contains("INVALID_JSON") { "학교 서버의 응답을 읽지 못했습니다.".to_string() }
        else { "학교 로그인 상태를 확인하지 못했습니다.".to_string() }
    })?;
    app.emit_to("main", "auth:identity", identity).map_err(|_| "로그인 정보를 전달하지 못했습니다.".into())
}

#[tauri::command]
pub async fn auth_status(app: AppHandle, webview: Webview, success: bool, message: String) -> Result<(), String> {
    trusted(&webview, &["main"])?;
    let _ = app.emit_to("login", "auth:status", json!({"success":success,"message":message}));
    if success {
        if let Some(window) = app.get_window("login") {
            let visible = window.is_visible().unwrap_or(false);
            let _ = window.destroy();
            if visible { if let Some(main) = app.get_webview_window("main") { let _ = main.show();let _ = main.set_focus(); } }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn auth_reload(app: AppHandle, webview: Webview) -> Result<(), String> {
    trusted(&webview, &["login"])?;
    if let Some(child) = app.get_webview("school-login") { child.reload().map_err(|_| "학교 페이지를 새로 고치지 못했습니다.")?; }
    Ok(())
}

#[tauri::command]
pub async fn auth_logout(app: AppHandle, webview: Webview) -> Result<(), String> {
    trusted(&webview, &["main"])?;
    if let Some(child) = app.get_webview("school-login") {
        tauri::async_runtime::spawn_blocking(move || child.clear_all_browsing_data()).await
            .map_err(|_| "로그아웃하지 못했습니다.")?.map_err(|_| "로그아웃하지 못했습니다.")?;
    } else {
        let directory = crate::campus::directory(&app)?;
        if directory.exists() {
            let cleanup = WebviewWindowBuilder::new(&app, "session-clear", WebviewUrl::External("about:blank".parse().unwrap()))
                .data_directory(directory).additional_browser_args(crate::campus::ARGS).visible(false).skip_taskbar(true).build().map_err(|_| "로그아웃을 준비하지 못했습니다.")?;
            let view = cleanup.clone();
            let result = tauri::async_runtime::spawn_blocking(move || view.clear_all_browsing_data()).await
                .map_err(|_| "로그아웃하지 못했습니다.")?;
            let _ = cleanup.destroy();
            result.map_err(|_| "로그아웃하지 못했습니다.")?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn backup_file(app: AppHandle, webview: Webview, mode: String) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    trusted(&webview, &["main"])?;
    if mode != "backup" && mode != "restore" { return Err("작업을 확인하세요.".into()); }
    let parent = app.get_webview_window("main").ok_or("메인 창을 찾지 못했습니다.")?;
    let dialog = app.dialog().file().set_parent(&parent).add_filter("Calix backup", &["calix"]);
    let result = if mode == "backup" { dialog.set_file_name("Calix-backup.calix").blocking_save_file() } else { dialog.blocking_pick_file() };
    result.map(|path| path.into_path().map(|path| path.to_string_lossy().into_owned()).map_err(|_| "파일 경로를 확인하지 못했습니다.".into())).transpose()
}

// The webview can request a picker but cannot supply a new directory to index.
// Only the selected path is sealed, with the current notebook context and time.
#[cfg(windows)]
fn paper_grant(path: String, context: String, single: bool) -> Result<String, String> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };
    let issued = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| "PC 시간을 확인하세요.")?.as_secs();
    let scope = if single { "calix.research.file.1" } else { "calix.research.folder.1" };
    let mut bytes = json!([scope, context, issued, path]).to_string().into_bytes();
    let input = CRYPT_INTEGER_BLOB { cbData: bytes.len() as u32, pbData: bytes.as_mut_ptr() };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // DPAPI allocates the result with LocalAlloc. Copy it before freeing it.
    unsafe {
        CryptProtectData(&input, PCWSTR::null(), None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output)
            .map_err(|_| "폴더 선택 확인 실패")?;
        if output.pbData.is_null() {
            return Err("폴더 선택 확인 실패".into());
        }
        let selected = std::slice::from_raw_parts(output.pbData, output.cbData as usize);
        let ticket = selected.iter().map(|b| format!("{b:02x}")).collect::<String>();
        let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(ticket)
    }
}

#[tauri::command]
pub async fn research_folder(app: AppHandle, webview: Webview, context: String, single: Option<bool>) -> Result<Option<String>, String> {
    trusted(&webview, &["main"])?;
    if context.len() != 32 || !context.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err("연구실을 다시 여세요.".into());
    }
    #[cfg(windows)]
    {
        use tauri_plugin_dialog::DialogExt;
        let parent = app.get_webview_window("main").ok_or("메인 창을 찾지 못했습니다.")?;
        let single = single.unwrap_or(false);
        let dialog = app.dialog().file().set_parent(&parent);
        let result = if single {
            dialog.add_filter("Documents", &["pdf", "docx", "doc", "hwpx", "hwp", "epub", "djvu", "txt", "md", "markdown"])
                .blocking_pick_file()
        } else {
            dialog.blocking_pick_folder()
        };
        return result.map(|entry| {
            let path = entry.into_path().map_err(|_| "폴더 경로 확인 실패")?;
            paper_grant(path.into_os_string().into_string().map_err(|_| "경로 확인 실패")?, context, single)
        }).transpose();
    }
    #[cfg(not(windows))]
    Err("폴더 연결은 Windows용 Calix에서 지원합니다.".into())
}

#[cfg(test)]
mod origin_tests {
    use super::local_origin;

    #[test]
    fn allow_only_pinned_desktop_origins() {
        let permits = |s| local_origin(&url::Url::parse(s).unwrap());
        for uri in ["tauri://localhost/", "https://tauri.localhost/", "http://tauri.localhost/index.html"] {
            assert!(permits(uri));
        }
        for uri in ["tauri://other.invalid/", "https://tauri.localhost:9000/",
                    "https://identity@tauri.localhost/", "https://tauri.localhost.example.invalid/"] {
            assert!(!permits(uri));
        }
        assert_eq!(permits("http://127.0.0.1:5173/"), cfg!(debug_assertions));
    }
}
