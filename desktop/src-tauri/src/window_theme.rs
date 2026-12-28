use crate::glass_settings::Glass;
use tauri::{Emitter, Manager};
use std::{fs, io::Write, path::Path, sync::Mutex};

static WRITER: Mutex<()> = Mutex::new(());

fn write_theme(file: &Path, value: Option<Glass>) -> std::io::Result<()> {
    if value.as_ref().is_some_and(|g| !g.valid()) {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    let _lock = WRITER.lock().unwrap_or_else(|e| e.into_inner());
    if value.is_none() && !file.exists() { return Ok(()); }
    let data = serde_json::to_vec(&value)?;
    let parent = file.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    let tmp = file.with_extension(format!("pending-{}", std::process::id()));
    let mut output = fs::OpenOptions::new().create_new(true).write(true).open(&tmp)?;
    let result = output.write_all(&data);
    drop(output);
    let result = result.and_then(|_| fs::rename(&tmp, file));
    if result.is_err() { let _ = fs::remove_file(tmp); }
    result
}

#[tauri::command]
pub(crate) fn set_window_theme(webview: tauri::Webview, value: Option<Glass>) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    let file = crate::glass_settings::path().ok_or("Theme location unavailable")?;
    write_theme(&file, value.clone()).map_err(|_| "Theme unavailable".to_owned())?;
    for target in ["login", "reminder", "focus-widget", "developer-console"] {
        if let Some(window) = webview.app_handle().get_webview_window(target) {
            let _ = window.emit("calix:window-theme", &value);
        }
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn window_theme(webview: tauri::Webview) -> Result<Option<Glass>, String> {
    crate::auth::trusted(&webview, &["login", "reminder", "focus-widget", "developer-console"])?;
    Ok(crate::glass_settings::read())
}
