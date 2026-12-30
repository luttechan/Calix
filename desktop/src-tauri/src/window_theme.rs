use crate::glass_settings::Glass;
use tauri::{Emitter, Manager};
use std::{fs, io::Write, path::Path, sync::Mutex};

static WRITER: Mutex<()> = Mutex::new(());

fn write_theme(file: &Path, value: Option<Glass>) -> std::io::Result<()> {
    if value.as_ref().is_some_and(|g| !g.valid()) {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    if value.is_none() && !file.exists() { return Ok(()); }
    write_setting(file, &serde_json::to_vec(&value)?)
}

fn write_setting(file: &Path, data: &[u8]) -> std::io::Result<()> {
    let _lock = WRITER.lock().unwrap_or_else(|e| e.into_inner());
    if fs::symlink_metadata(file).is_ok_and(|m| m.is_file() && m.len() == data.len() as u64)
        && fs::read(file).is_ok_and(|current| current == data) {
        return Ok(());
    }
    let parent = file.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    let tmp = file.with_extension(format!("pending-{}", std::process::id()));
    let mut output = fs::OpenOptions::new().create_new(true).write(true).open(&tmp)?;
    let result = output.write_all(data);
    drop(output);
    let result = result.and_then(|_| fs::rename(&tmp, file));
    if result.is_err() { let _ = fs::remove_file(tmp); }
    result
}

#[tauri::command]
pub(crate) fn set_window_theme(
    webview: tauri::Webview,
    value: Option<Glass>,
    language: Option<String>,
    date_era: Option<String>,
) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    if language.as_deref().is_some_and(|code| !crate::LANGUAGES.contains(&code)) {
        return Err("Invalid interface language".into());
    }
    if date_era.as_deref().is_some_and(|era| !matches!(era, "gregorian" | "dangi" | "buddhist" | "japanese")) {
        return Err("Invalid calendar".into());
    }
    let file = crate::glass_settings::path().ok_or("Theme location unavailable")?;
    write_theme(&file, value.clone()).map_err(|_| "Theme unavailable".to_owned())?;
    // Reader also follows the interface language when glass is disabled.
    if let Some(language) = language {
        write_setting(&file.with_file_name("interface-language.txt"), language.as_bytes())
            .map_err(|_| "Language setting unavailable".to_owned())?;
    }
    if let Some(era) = date_era {
        write_setting(&file.with_file_name("date-era.txt"), era.as_bytes())
            .map_err(|_| "Calendar setting unavailable".to_owned())?;
    }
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
