#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod reminder;
mod study_image;
mod scholar;
mod focus_widget;
mod discord;
mod external_media;
mod mail_return;
mod account_profile;
mod glass_settings;
mod window_theme;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState};
mod auth;
mod campus;
mod orchard;
mod companion;
#[cfg(windows)]
mod taskbar;

/// Run the independent reader outside the Aurora preview's redirected profile.
/// No credentials, tokens, note bodies or command-line arguments cross over.
#[tauri::command]
fn memoria_open(webview: tauri::Webview) -> Result<(),String> {
    auth::trusted(&webview,&["main"])?;
    let missing = || "Calix Memoria를 찾을 수 없습니다. Aurora 설치 파일을 확인하세요.".to_owned();
    let app = std::env::current_exe().map_err(|_|missing())?;
    let root = app.parent().ok_or_else(missing)?.to_path_buf();
    #[cfg(debug_assertions)]
    let root = if root.join("Calix-Memoria.exe").is_file() {root} else {std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("engine")};
    let path = root.join("Calix-Memoria.exe");
    if !path.is_file() {return Err(missing())}
    let mut cmd=std::process::Command::new(path);
    cmd.current_dir(root).env_remove("WEBVIEW2_USER_DATA_FOLDER")
        .env_remove("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")
        .env("PYINSTALLER_RESET_ENVIRONMENT","1")
        .stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    for (k,_) in std::env::vars_os() {
        if k.to_string_lossy().to_ascii_uppercase().starts_with("CALIX_"){cmd.env_remove(k);}
    }
    for (target,source) in [("APPDATA","CALIX_V1_ROAMING"),("LOCALAPPDATA","CALIX_V1_LOCAL")] {
        if let Some(v)=std::env::var_os(source){cmd.env(target,v);}
    }
    cmd.spawn().map_err(|_|"Calix Memoria를 열 수 없습니다.".to_owned())?;
    Ok(())
}

#[derive(Default)]
pub struct DeveloperState(pub std::sync::atomic::AtomicBool);

// Serve only two bundled exam cues and 31 CSAT announcements to the main WebView.
// The player creates a Blob to keep download managers out of the playback path.
#[tauri::command]
async fn practice_broadcast(app: tauri::AppHandle, webview: tauri::Webview, path: String, clip: u8)
    -> Result<tauri::ipc::Response, String>
{
    let missing = || "Exam audio asset is unavailable".to_owned();
    auth::trusted(&webview, &["main"])?;
    if clip > 32 {
        return Err(missing());
    }
    let stem = match clip {
        0 => "maiden".to_owned(),
        32 => "west".to_owned(),
        _ => format!("{clip:03}"),
    };
    let prefix = format!("/assets/{stem}-");
    if let Some(hash) = path.strip_prefix(prefix.as_str()).and_then(|s| s.strip_suffix(".mp3")) {
        if !hash.is_empty() && hash.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')) {
            return app.asset_resolver().get(path)
                .map(|asset| tauri::ipc::Response::new(asset.bytes)).ok_or_else(missing);
        }
    }
    #[cfg(debug_assertions)]
    {
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../asset/sound");
        let filename = if clip == 0 || clip == 32 { folder.join(format!("{stem}.mp3")) }
            else { folder.join("korean_sat").join(format!("{stem}.mp3")) };
        return std::fs::read(filename)
            .map(tauri::ipc::Response::new).map_err(|_| missing());
    }
    #[cfg(not(debug_assertions))]
    Err(missing())
}

#[tauri::command]
async fn focus_sound_asset(app: tauri::AppHandle, webview: tauri::Webview, path: String) -> Result<tauri::ipc::Response, String> {
    let missing = || "Focus audio asset is unavailable".to_string();
    auth::trusted(&webview, &["main"])?;
    let tracks = ["alpha", "beta", "gamma", "delta", "theta", "rain", "fireplace",
                  "city", "inside-car", "airplane", "white-noise"];
    if let Some(name) = path.strip_prefix("/assets/") {
        if let Some(stem) = name.strip_suffix(".ogg") {
            if stem.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
                && tracks.iter().any(|track| stem.strip_prefix(*track).is_some_and(|suffix| suffix.starts_with('-')))
            {
                return app.asset_resolver().get(path)
                    .map(|asset| tauri::ipc::Response::new(asset.bytes))
                    .ok_or_else(missing);
            }
        }
    }
    #[cfg(debug_assertions)]
    if let Some(stem) = path.strip_prefix("/src/assets/focus-audio/").and_then(|name| name.strip_suffix(".ogg")) {
        if tracks.contains(&stem) {
            let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/assets/focus-audio");
            return std::fs::read(folder.join(format!("{stem}.ogg"))).map(tauri::ipc::Response::new)
                .map_err(|_| missing());
        }
    }
    Err(missing())
}

const CONSOLE_WINDOW: &str = "developer-console";
const DEFAULT_THEME: &str = "aurora";
const LANGUAGES: &[&str] = &["ko", "en", "ja", "zh-Hans", "zh-Hant", "de", "es", "fr", "pt-BR", "vi", "ru", "ar"];
const THEMES: &[&str] = &[
    DEFAULT_THEME, "aurora-dawn", "aurora-dusk", "pink", "sky", "mint", "purple", "dark",
    "peach", "amber", "olive", "lavender",
];

fn developer_settings_enabled(value: &serde_json::Value) -> bool {
    value["developer_mode"].as_bool() == Some(true) && value["developer_acknowledged"].as_bool() == Some(true)
}

pub(crate) fn require_developer() -> Result<(), String> {
    let enabled = std::env::var_os("APPDATA").map(std::path::PathBuf::from)
        .map(|path|account_profile::scoped(path.join("LutteLaurent/Calix")).join("settings.json"))
        .and_then(|path|std::fs::metadata(&path).ok().filter(|meta|meta.len() <= 5_000_000).and_then(|_|std::fs::read(path).ok()))
        .and_then(|data|serde_json::from_slice::<serde_json::Value>(&data).ok())
        .is_some_and(|value|developer_settings_enabled(&value));
    if enabled { Ok(()) } else { Err("Developer Mode is disabled.".into()) }
}

#[tauri::command]
fn developer_disable(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    close_developer_console(&app);
    if let Some(window) = app.get_webview_window("main") { window.close_devtools(); let _=window.set_always_on_top(false); }
    campus::campus_debug(app, webview, false)
}

pub fn focus_developer(app: &tauri::AppHandle) {
    if app.state::<DeveloperState>().0.load(std::sync::atomic::Ordering::SeqCst) {
        if let Some(window) = app.get_webview_window(CONSOLE_WINDOW) {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn restore_developer_priority(app: &tauri::AppHandle) {
    use std::sync::atomic::Ordering;
    if app.state::<DeveloperState>().0.swap(false, Ordering::SeqCst) {
        for label in ["login", "reminder"] {
            if let Some(window) = app.get_webview_window(label) {
                let _ = window.set_always_on_top(true);
            }
        }
        let _ = app.emit_to("main", "developer-console:closed", ());
    }
}

fn close_developer_console(app: &tauri::AppHandle) {
    restore_developer_priority(app);
    if let Some(window) = app.get_webview_window(CONSOLE_WINDOW) {
        let _ = window.destroy();
    }
}

static UI_PROFILE: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();

fn ui_window<'a>(
    app: &'a tauri::AppHandle,
    label: &str,
    page: impl Into<std::path::PathBuf>,
) -> WebviewWindowBuilder<'a, tauri::Wry, tauri::AppHandle> {
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App(page.into()))
        .additional_browser_args(reminder::UI_ARGS);
    if let Some(profile) = UI_PROFILE.get() {
        builder = builder.data_directory(profile.clone());
    }
    builder
}

pub(crate) fn create_developer_console_window(
    app: &tauri::AppHandle,
    test_profile: Option<&std::path::Path>,
) -> Result<tauri::WebviewWindow, String> {
    let mut builder = ui_window(app, CONSOLE_WINDOW, "developer-console.html")
        .title("Calix Console")
        .inner_size(900.0, 620.0)
        .min_inner_size(580.0, 420.0)
        .always_on_top(true);
    if let Some(profile) = test_profile {
        builder = builder.visible(false).data_directory(profile.to_path_buf());
    }
    builder.build().map_err(|error| error.to_string())
}

#[tauri::command]
async fn developer_console(app: tauri::AppHandle, webview: tauri::Webview, open: bool) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    if !open {
        close_developer_console(&app);
        return Ok(());
    }
    require_developer()?;
    if app.get_webview_window(CONSOLE_WINDOW).is_none() {
        create_developer_console_window(&app, None)?;
    }
    app.state::<DeveloperState>().0.store(true, std::sync::atomic::Ordering::SeqCst);
    for label in ["main", "login", "reminder"] {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.set_always_on_top(false);
        }
    }
    focus_developer(&app);
    Ok(())
}

#[tauri::command]
fn developer_console_publish(app: tauri::AppHandle, webview: tauri::Webview, state: serde_json::Value) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    require_developer()?;
    if app.get_webview_window(CONSOLE_WINDOW).is_none() { return Ok(()); }
    app.emit_to(CONSOLE_WINDOW, "developer-console:update", state).map_err(|error| error.to_string())
}

#[tauri::command]
fn developer_console_action(app: tauri::AppHandle, webview: tauri::Webview, action: String) -> Result<(), String> {
    auth::trusted(&webview, &[CONSOLE_WINDOW])?;
    require_developer()?;
    if !matches!(action.as_str(), "ready" | "sync" | "force" | "dismiss" | "cancel" | "capture" | "pause") {
        return Err("Unknown console action.".into());
    }
    app.emit_to("main", "developer-console:action", action).map_err(|error| error.to_string())
}

#[tauri::command]
async fn developer_devtools(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    require_developer()?;
    let window = app.get_webview_window("main").ok_or("Main window unavailable.")?;
    window.open_devtools();
    Ok(())
}

#[tauri::command]
async fn developer_export(app: tauri::AppHandle, webview: tauri::Webview, report: serde_json::Value) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    auth::trusted(&webview, &["main"])?;
    require_developer()?;
    let content = serde_json::to_vec_pretty(&report).map_err(|_| "Invalid diagnostics report.")?;
    if content.len() > 4 * 1024 * 1024 { return Err("Diagnostics report exceeds the size limit.".into()); }
    let parent = app.get_webview_window("main").ok_or("Main window unavailable.")?;
    let selected = app.dialog().file().set_parent(&parent).add_filter("JSON report", &["json"])
        .set_file_name("Calix-diagnostics.json").blocking_save_file();
    let Some(selected) = selected else { return Ok(false); };
    let mut path = selected.into_path().map_err(|_| "Invalid destination.")?;
    if path.extension().is_none() {
        path.set_extension("json");
        if path.exists() {
            return Err("같은 이름의 파일이 있습니다. 다른 이름을 지정하세요.".into());
        }
    }
    if !path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("json")) {
        return Err("파일 형식을 확인하세요.".into());
    }
    study_image::save(&path, &content).map_err(|_| "파일을 저장하지 못했습니다.")?;
    Ok(true)
}

static COMPANION_EXIT_GUARD: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
#[tauri::command]
fn companion_exit_guard(webview: tauri::Webview, enabled: bool) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    COMPANION_EXIT_GUARD.store(enabled, std::sync::atomic::Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    #[cfg(windows)]
    clear_taskbar_identity(&app);
    app.exit(0);
    Ok(())
}
#[tauri::command]
fn restart_app(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    #[cfg(windows)]
    clear_taskbar_identity(&app);
    app.state::<discord::Service>().shutdown();
    app.restart();
}
// Focusing the Tauri window alone does not route keyboard input to WebView2.
// The startup callback can arrive after the user has switched applications.
fn focus_active_content(app: &tauri::AppHandle, label: &str) {
    let Some(view) = app.get_webview(label) else { return };
    let window = view.window();
    if !window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(true) { return; }
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
        let Ok(hwnd) = window.hwnd() else { return };
        // SAFETY: GetForegroundWindow takes no arguments and returns a borrowed handle.
        if unsafe { GetForegroundWindow() }.0 != hwnd.0 { return; }
    }
    #[cfg(not(windows))]
    if !window.is_focused().unwrap_or(false) { return; }
    let _ = view.set_focus();
}

#[tauri::command]
fn app_ready(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    if let Some(window) = app.get_webview_window("main") { let _ = window.set_always_on_top(false); }
    focus_active_content(&app, "main");
    #[cfg(windows)]
    installer_ready::painted();
    Ok(())
}

fn show(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let restored = !window.is_visible().unwrap_or(true) || window.is_minimized().unwrap_or(false);
        let _ = window.unminimize(); let _ = window.show(); let _ = window.set_focus();
        focus_active_content(app, "main");
        if restored { let _ = window.emit("app:revealed", ()); }
    }
}

fn position_main_window(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    let monitor = window.current_monitor()?.or(window.primary_monitor()?);
    let Some(monitor) = monitor else { return window.center(); };
    let area = monitor.work_area();
    let original = window.outer_size()?;
    let width = original.width.min(area.size.width);
    let height = original.height.min(area.size.height);
    let x = area.position.x + ((area.size.width - width) / 2) as i32;
    let y = area.position.y + ((area.size.height - height) / 2) as i32;
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER};
        let hwnd = windows::Win32::Foundation::HWND(window.hwnd()?.0);
        // Set the outer bounds together. Tauri's set_size sets the client area
        // and can add the Windows shadow frame back to the requested size.
        return unsafe { SetWindowPos(hwnd, None, x, y, width as i32, height as i32, SWP_NOACTIVATE | SWP_NOZORDER) }
            .map_err(|error| std::io::Error::other(error).into());
    }
    #[cfg(not(windows))]
    {
        if width != original.width || height != original.height {
            let client = window.inner_size()?;
            let frame_width = original.width.saturating_sub(client.width);
            let frame_height = original.height.saturating_sub(client.height);
            window.set_size(tauri::PhysicalSize::new(
                width.saturating_sub(frame_width),
                height.saturating_sub(frame_height),
            ))?;
        }
        window.set_position(tauri::PhysicalPosition::new(x, y))
    }
}

#[cfg(windows)]
fn register_taskbar_identity(identifier: &str) {
    #[link(name = "shell32")]
    extern "system" {
        fn SetCurrentProcessExplicitAppUserModelID(app_id: *const u16) -> i32;
    }
    let identifier: Vec<u16> = identifier.encode_utf16().chain(std::iter::once(0)).collect();
    // Windows reads this null-terminated string before any window is created.
    unsafe { SetCurrentProcessExplicitAppUserModelID(identifier.as_ptr()) };
}

#[cfg(windows)]
fn clear_taskbar_identity(app: &tauri::AppHandle) {
    if let Some(hwnd) = app.get_webview_window("main").and_then(|window| window.hwnd().ok()) {
        taskbar::clear_identity(windows::Win32::Foundation::HWND(hwnd.0));
    }
}

#[cfg(windows)]
fn verify_taskbar_identity(app: &tauri::App, title: &str) -> Result<String, String> {
    let probe = tauri::window::WindowBuilder::new(app, "taskbar-probe")
        .visible(false)
        .skip_taskbar(true)
        .build()
        .map_err(|error| error.to_string())?;
    // The hidden probe stays open until the self-check exits the application.
    // Destroying the only window here could end the event loop before the WebView check starts.
    probe.hwnd().map_err(|error| error.to_string()).and_then(|hwnd| {
        taskbar::verify_identity(windows::Win32::Foundation::HWND(hwnd.0), &app.config().identifier, title)
    })
}

#[tauri::command]
async fn privacy_lock(app: tauri::AppHandle, webview: tauri::Webview) -> Result<(), String> {
    auth::trusted(&webview, &["main"])?;
    close_developer_console(&app);
    if let Some(window) = app.get_webview_window("main") { window.close_devtools(); }
    if let Some(window) = app.get_webview_window("login") { let _ = window.hide(); }
    let _ = focus_widget::dismiss(app.clone(), false).await;
    let _ = reminder::dismiss_window(app).await;
    Ok(())
}

// Diagnostic switches should never truncate a file named on the command line.
fn write_check_result(path: &std::path::Path, report: &serde_json::Value) -> std::io::Result<()> {
    use std::io::Write;
    if !path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("json")) {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    let mut output = std::fs::OpenOptions::new().create_new(true).write(true).open(path)?;
    output.write_all(report.to_string().as_bytes())?;
    output.sync_all()
}

#[cfg(windows)]
mod installer_ready;
// The standalone Windows preview must never fall back to an installed profile.
// Only this process and the children it starts inherit these directories.
#[cfg(windows)]
mod preview_profile;
#[cfg(windows)]
mod preview_display;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let reminder_check=args.iter().any(|arg|arg=="--reminder-check");
    let check = args.iter().position(|arg| arg == "--campus-check" || arg == "--reminder-check").and_then(|index|args.get(index+1)).cloned();
    let mut context = tauri::generate_context!();
    let preview = context.config().identifier == "io.github.luttechan.calix.aurorapreview";
    #[cfg(windows)]
    if preview {
        if args.len() == 2 && args[1] == "--preview-read-display" {
            if preview_display::read(context).is_err() { std::process::exit(1); }
            return;
        }
        preview_profile::isolate().expect("Cannot isolate the Calix preview");
        installer_ready::register(&args);
    }
    companion::attach(&mut context, &args);
    #[cfg(windows)]
    if check.is_none() {
        register_taskbar_identity(&context.config().identifier);
    }
    let window_title = if preview {
        "Calix Aurora 2.0 Beta".to_owned()
    } else {
        format!("Calix ({})", env!("CARGO_PKG_VERSION"))
    };
    for window in &mut context.config_mut().app.windows {
        if window.label == "main" {
            window.title = window_title.clone();
            if UI_PROFILE.get().is_some() {
                // A config dataDirectory is relative. Use the validated absolute
                // pre-upgrade/secondary path when constructing the window below.
                window.create = false;
            } else {
                window.data_directory = account_profile::main_data();
            }
        }
    }
    if check.is_some() { context.config_mut().app.windows.clear(); }
    let check_mode = check.is_some();
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = match preview.then(preview_display::restore_script).flatten() {
        Some(script) => builder.plugin(tauri::plugin::Builder::<tauri::Wry>::new("preview-display")
            .js_init_script(script).build()),
        None => builder,
    };
    let builder = builder.on_page_load(move |view, page| {
            if check_mode || view.label() == "campus-worker" {
                let loaded = matches!(page.event(), tauri::webview::PageLoadEvent::Finished)
                    && page.url().scheme() != "about";
                view.state::<campus::CampusState>().set_loaded(view.label(), loaded);
            }
        })
        .register_asynchronous_uri_scheme_protocol("orchard", |_, request, responder| {
            // Disk reads must not block window input. Bound concurrent file buffers
            // when a gallery requests many location or inventory thumbnails at once.
            static READS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(3);
            tauri::async_runtime::spawn(async move {
                let _permit = READS.acquire().await.expect("permanent asset semaphore");
                let response = tauri::async_runtime::spawn_blocking(move || orchard::asset(request))
                    .await.unwrap_or_else(|_| tauri::http::Response::builder()
                        .status(500).body(Vec::new()).unwrap());
                responder.respond(response);
            });
        })
        .manage(campus::CampusState::default())
        .manage(DeveloperState::default())
        .manage(reminder::ReminderState::default())
        .manage(focus_widget::FocusWidget::default())
        .manage(discord::Service::new(!check_mode))
        .manage(auth::AuthGate(std::sync::Mutex::new(())))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![memoria_open, discord::discord_presence, window_theme::set_window_theme, window_theme::window_theme, companion::companion_probe, companion::companion_launch, campus::resource_policy, scholar::read_scholar, scholar::save_scholar, scholar::export_scholar, privacy_lock, practice_broadcast, focus_sound_asset, external_media::external_media_session, focus_widget::focus_widget_update, focus_widget::focus_widget_ready, focus_widget::focus_widget_payload, focus_widget::focus_widget_action, reminder::reminder_show, reminder::reminder_payload, reminder::reminder_ready, reminder::reminder_close, reminder::reminder_snooze_today, reminder::reminder_open_event, developer_console, developer_console_publish, developer_console_action, developer_disable, developer_devtools, developer_export, study_image::save_study_image, study_image::save_references, campus::campus_identity, campus::campus_collect, campus::campus_cancel, campus::campus_debug, companion_exit_guard, quit_app, restart_app, app_ready, auth::auth_open, auth::auth_mount, auth::auth_complete, auth::auth_status, auth::auth_reload, auth::auth_logout, auth::backup_file, auth::research_folder])
        .setup(move |app| {
            if let Some(path) = check.clone() {
                #[cfg(windows)]
                let taskbar_check = (!reminder_check).then(|| verify_taskbar_identity(app, &window_title));
                let handle=app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let result=if reminder_check {reminder::self_check(handle.clone()).await}else{campus::self_check(handle.clone()).await};
                    let mut report=result.unwrap_or_else(|error|serde_json::json!({"passed":false,"error":error}));
                    report["mainWindowTitle"] = serde_json::Value::String(window_title);
                    #[cfg(windows)]
                    if let Some(check) = taskbar_check {
                        match check {
                            Ok(name) => report["taskbarDisplayName"] = serde_json::Value::String(name),
                            Err(error) => {
                                report["taskbarError"] = serde_json::Value::String(error);
                                report["passed"] = serde_json::Value::Bool(false);
                            }
                        }
                    }
                    let passed = report["passed"].as_bool() == Some(true);
                    let saved = write_check_result(std::path::Path::new(&path), &report).is_ok();
                    handle.exit(if passed && saved {0}else{1});
                });
                return Ok(());
            }
            if let Some(profile) = UI_PROFILE.get() {
                let main = app.config().app.windows.iter().find(|w| w.label == "main")
                    .ok_or_else(|| std::io::Error::other("Missing main window"))?;
                WebviewWindowBuilder::from_config(app, main)?
                    .data_directory(profile.clone())
                    .additional_browser_args(reminder::UI_ARGS)
                    .build()?;
            }
            #[cfg(windows)]
            if let Some(hwnd) = app.get_webview_window("main").and_then(|window| window.hwnd().ok()) {
                if let Err(error) = taskbar::set_identity(windows::Win32::Foundation::HWND(hwnd.0), &app.config().identifier, &window_title) {
                    eprintln!("Could not set the Windows taskbar title: {error}");
                }
            }
            scholar::register(app)?;
            let open = MenuItem::with_id(app, "open", "열기", true, None::<&str>)?;
            let exit = MenuItem::with_id(app, "exit", "종료", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &exit])?;
            let mut tray = TrayIconBuilder::new().tooltip(window_title.clone()).menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show(app),
                    "exit" => { show(app); let _ = app.emit("app:exit-request", ()); },
                    _ => ()
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event { show(tray.app_handle()); }
                });
            if let Some(icon) = app.default_window_icon() { tray = tray.icon(icon.clone()); }
            tray.build(app)?;
            if let Some(window) = app.get_webview_window("main") {
                let _ = position_main_window(&window);
                window.show()?;
                let _ = window.set_focus();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Re-focusing WebView2 on Focused(true) can retrigger the same event.
            if window.label() == CONSOLE_WINDOW && matches!(event, WindowEvent::Destroyed) {
                restore_developer_priority(window.app_handle());
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    if COMPANION_EXIT_GUARD.load(std::sync::atomic::Ordering::SeqCst) {
                        show(window.app_handle());
                        let _ = window.emit_to("main", "app:exit-request", ());
                    } else {
                        let _ = window.emit("app:hidden", ());
                        let _ = window.hide();
                    }
                }
                else if window.label() == focus_widget::WINDOW {
                    api.prevent_close();
                    let app = window.app_handle().clone();
                    tauri::async_runtime::spawn(async move { let _ = focus_widget::dismiss(app, true).await; });
                }
                else if window.label() == "reminder" {
                    api.prevent_close();
                    let app=window.app_handle().clone();
                    tauri::async_runtime::spawn(async move {let _=reminder::dismiss_window(app).await;});
                }
                else if window.label() == "login" { let _ = window.app_handle().emit_to("main", "auth:dismissed", ()); }
            }
        })
        ;
    let builder = if check_mode { builder } else { builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
        show(app);
        #[cfg(windows)]
        installer_ready::register(&args);
        if let Some(target) = companion::destination(&args) {
            let _ = app.emit_to("main", "companion:open", target);
        } else if let Some(code) = mail_return::confirmation(&args) {
            // Only the main window can complete an existing, in-memory signup.
            let _ = app.emit_to("main", "cloud:mail-return", code);
        } else if !args.iter().skip(1).any(|arg| arg.starts_with("calix-aurora:")) {
            let _ = app.emit_to("main", "app:launch", ());
        }
    })) };
    if check_mode {
        // The diagnostic closes its last WebView before writing the report.
        // Only its explicit exit, after sync_all, may stop the event loop.
        builder.build(context).expect("Calix failed to start").run(|_, event| {
            if let tauri::RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
    } else {
        builder.build(context).expect("Calix failed to start").run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<discord::Service>().shutdown();
            }
        });
    }
}

#[cfg(test)]
mod developer_gate_tests {
    use super::*;
    #[test]
    fn diagnostic_checks_create_only_new_json_files() {
        let path = std::env::temp_dir().join(format!("calix-{}-check.json", std::process::id()));
        let report = serde_json::json!({"passed":true});
        assert!(write_check_result(&path.with_extension("db"), &report).is_err());
        write_check_result(&path, &report).unwrap();
        assert!(write_check_result(&path, &serde_json::json!({})).is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), report.to_string());
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn developer_tools_require_explicit_boolean_consent() {
        assert!(developer_settings_enabled(&serde_json::json!({"developer_mode":true,"developer_acknowledged":true})));
        for value in [serde_json::json!({}),serde_json::json!({"developer_mode":true}),serde_json::json!({"developer_mode":"true","developer_acknowledged":true}),serde_json::json!({"developer_mode":true,"developer_acknowledged":false})] { assert!(!developer_settings_enabled(&value)); }
    }
}
