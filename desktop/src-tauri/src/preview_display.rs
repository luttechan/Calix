//! Import portable Calix display choices. A one-shot, hidden view opens only a
//! private copy of the app's local storage. It never opens a live 1.x profile.
use std::{collections::BTreeMap, fs, io::{self, Write}, path::{Path, PathBuf}, time::Duration};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

type Choices = BTreeMap<String, String>;
const KEYS: &[&str] = &[
    "calix:compact-nav", "calix.checklist.columns", "calix:focus-sound", "calix:daily-focus-goal",
    "calix-focus-profile", "calix-focus-orchard", "calix-focus-card", "calix-focus-stars",
    "calix-focus-claimed-seals", "calix-focus-frame", "calix-focus-title", "calix-focus-nameplate",
    "calix-focus-alarms", "calix-focus-game", "calix-focus-scenery", "calix:genesis:controls:1",
    "calix-language", "calix.reduce-motion", "calix-performance", "calix-aurora-glass-v1",
    "calix:focus-digits:v1", "calix:week-start:v1", "calix.pc.schedule.width.1",
    "calix-orchard-assistant", "calix:buddy-fruit", "calix:hide-assistant", "calix:buddy-imported",
    "calix-startup-audio",
];
const LIMIT: u64 = 2 * 1024 * 1024;

fn identifier(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}
fn allowed(key: &str) -> bool {
    if KEYS.contains(&key) { return true; }
    if let Some(id) = key.strip_prefix("calix:exam-sound:") { return identifier(id); }
    if let Some(s) = key.strip_prefix("calix.comedy.1.") {
        return identifier(s.strip_suffix(".instant").or_else(|| s.strip_suffix(".position")).unwrap_or(s));
    }
    false
}

fn read_choices(path: &Path) -> Option<Choices> {
    let meta = path.symlink_metadata().ok()?;
    if !meta.file_type().is_file() || meta.len() > LIMIT { return None; }
    let mut choices: Choices = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    choices.retain(|k, _| allowed(k));
    Some(choices)
}

/// Only the app origin receives the initial values. This runs before React
/// reads its theme. Later launches and explicit resets keep the user's changes.
pub fn restore_script() -> Option<String> {
    let dir = PathBuf::from(std::env::var_os("WEBVIEW2_USER_DATA_FOLDER")?);
    let values = read_choices(&dir.join("display-1.x.json"))?;
    if values.is_empty() { return None; }
    Some(format!(r#"(() => {{
        if (window !== window.top || location.origin !== 'http://tauri.localhost' ||
            !['/', '/index.html'].includes(location.pathname)) return;
        const receipt = 'calix:display-imported:v1';
        try {{
            if(localStorage.getItem(receipt)) return;
            for(const [key,value] of Object.entries({})) {{
                if(localStorage.getItem(key) === null) localStorage.setItem(key,value);
            }}
            localStorage.setItem(receipt, '1');
        }} catch {{ /* Keep the verified settings for retry on next launch. */ }}
    }})();"#, serde_json::to_string(&values).ok()?))
}

// Do not accept a path from the command line or render process.
fn scratch() -> Option<PathBuf> {
    use std::os::windows::fs::MetadataExt;
    let base = PathBuf::from(std::env::var_os("CALIX_PREVIEW_ROOT")?);
    let root = PathBuf::from(std::env::var_os("WEBVIEW2_USER_DATA_FOLDER")?);
    let local = PathBuf::from(std::env::var_os("CALIX_V1_LOCAL")?);
    if !local.is_absolute() || base != local.join("LutteLaurent/Calix-2-Local")
        || root.parent()? != base || !identifier(root.file_name()?.to_str()?.strip_prefix("view-")?)
    { return None; }
    let mut folder = local;
    for part in root.strip_prefix(&folder).ok()?.iter() {
        folder.push(part);
        let m = folder.symlink_metadata().ok()?;
        if !m.is_dir() || m.file_attributes() & 0x400 != 0 { return None; }
    }
    Some(root)
}

#[tauri::command]
fn save_display(view: tauri::Webview, choices: Choices) {
    let try_save = || -> Option<()> {
        crate::auth::trusted(&view, &["display-reader"]).ok()?;
        if choices.keys().any(|key| !allowed(key)) { return None; }
        let root = scratch()?;
        let bytes = serde_json::to_vec(&choices).ok()?;
        if bytes.len() as u64 > LIMIT { return None; }
        let mut handle = fs::File::create_new(root.join("selected.json")).ok()?;
        handle.write_all(&bytes).ok()?;
        handle.sync_all().ok()?;
        Some(())
    };
    view.app_handle().exit(if try_save().is_some() { 0 } else { 1 });
}

pub fn read(mut ctx: tauri::Context<tauri::Wry>) -> tauri::Result<()> {
    let folder = scratch().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "Invalid staging folder"))?;
    ctx.config_mut().app.windows.clear();
    let selection = format!(r#"(() => {{
        if (location.origin !== 'http://tauri.localhost') return;
        const keep = new Set({});
        const names = Object.keys(localStorage).filter(k =>
           keep.has(k) || /^calix:exam-sound:[a-f0-9]{{32}}$/.test(k) ||
           /^calix\.comedy\.1\.[a-f0-9]{{32}}(\.instant|\.position)?$/.test(k));
        window.__TAURI_INTERNALS__.invoke("save_display", {{
            choices: Object.fromEntries(names.map(k => [k,localStorage.getItem(k)]))
        }});
    }})();"#, serde_json::to_string(KEYS).expect("static keys"));
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_display])
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "display-reader", WebviewUrl::App("display-reader.html".into()))
                .skip_taskbar(true).visible(false).focused(false).decorations(false)
                .data_directory(folder)
                .on_navigation(|url| url.scheme()=="http" && url.host_str()==Some("tauri.localhost")
                    && url.port().is_none() && url.path()=="/display-reader.html")
                .on_page_load(move |view, event| {
                    if matches!(event.event(), tauri::webview::PageLoadEvent::Finished)
                        && event.url().path() == "/display-reader.html" && view.eval(&selection).is_err()
                    { view.app_handle().exit(1); }
                }).build()?;
            let handle=app.handle().clone();
            std::thread::spawn(move || { std::thread::sleep(Duration::from_secs(20)); handle.exit(1); });
            Ok(())
        })
        .run(ctx)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_calix_preferences() {
        assert!(allowed("calix-focus-nameplate"));
        let id="c5".repeat(16);
        assert!(allowed(&format!("calix:exam-sound:{id}")));
        assert!(allowed(&format!("calix.comedy.1.{id}.position")));
        for key in ["other", "calix:account", "calix:qa", "calix:exam-sound:abc",
                    "calix-focus-nameplate-2", "calix.comedy.1.ignored", "calix:display-imported:v1"] {
            assert!(!allowed(key));
        }
    }
}
