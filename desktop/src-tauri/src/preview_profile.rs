//! Keep preview data isolated even across a restart, account switch or crash.
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

#[path = "preview_location.rs"]
mod location;
use location::{invalid,directory};
#[cfg(test)]
use location::choose;

fn browser_dir(web: &Path, account: &str) -> io::Result<PathBuf> {
    if account.len() != 64 || !account.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f')) {
        return Err(invalid());
    }
    // Shorten only the folder name. Validate the entire account ID on every
    // launch, even if two profiles happen to have the same prefix.
    let dir = web.join(format!("u-{}", &account[..24]));
    let owner = dir.join("owner.id");
    match std::fs::create_dir(&dir) {
        Ok(()) => {
            use std::io::Write;
            let mut handle = std::fs::File::create_new(&owner)?;
            handle.write_all(account.as_bytes())?;
            handle.sync_all()?;
        }
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            directory(&dir)?;
            let info = owner.symlink_metadata()?;
            if !info.is_file() || info.len() != 64 || std::fs::read_to_string(&owner)? != account {
                return Err(invalid());
            }
        }
        Err(e) => return Err(e),
    }
    Ok(dir)
}

pub fn isolate() -> io::Result<()> {
    let (local, old, base, active) = location::locations()?;
    // Called once, before starting Tauri or any threads. No arbitrary
    // source or destination path comes from the WebView.
    let _ = crate::companion::PROGRAM_HOME.set(local.clone());
    std::env::set_var("CALIX_V1_LOCAL", &local);
    std::env::set_var("CALIX_V1_ROAMING", &old);
    std::env::set_var("CALIX_PREVIEW_ROOT", &base);
    for (name, child) in [("APPDATA", "Roaming"), ("LOCALAPPDATA", "Local")] {
        let dir = active.join(child);
        std::fs::create_dir_all(&dir)?;
        directory(&dir)?;
        std::env::set_var(name, dir);
    }

    // WebView2 gives this process-wide override precedence over every builder.
    // The school session must never share a browser profile with the app UI.
    std::env::remove_var("WEBVIEW2_USER_DATA_FOLDER");
    let web = active.join("WebView");
    std::fs::create_dir_all(&web)?;
    directory(&web)?;
    crate::account_profile::TOOL_ROOT.set(web.clone()).map_err(|_| invalid())?;
    let mut ui = web.clone();
    if active != base && active.join("view-profiles-v1").is_file() {
        let scoped = crate::account_profile::scoped(&web);
        if scoped != web {
            let tag = scoped.file_name().and_then(|name| name.to_str()).ok_or_else(invalid)?;
            ui = browser_dir(&web, tag)?;
        }
    }
    crate::UI_PROFILE.set(ui).map_err(|_| invalid())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn secondary_views_require_the_entire_account_identifier() {
        let web = std::env::temp_dir().join(format!("calix-scoped-{}", std::process::id()));
        std::fs::create_dir(&web).unwrap();
        let tag = "ab".repeat(32);
        let folder = browser_dir(&web, &tag).unwrap();
        assert_eq!(folder, web.join(format!("u-{}", "ab".repeat(12))));
        assert_eq!(browser_dir(&web, &tag).unwrap(), folder);
        assert!(browser_dir(&web, &format!("{}{}", "ab".repeat(12), "cd".repeat(20))).is_err());
        assert!(browser_dir(&web, "unavailable").is_err());
        std::fs::remove_file(folder.join("owner.id")).unwrap();
        std::fs::remove_dir(folder).unwrap();
        std::fs::remove_dir(web).unwrap();
    }
    #[test]
    fn never_select_an_incomplete_or_untrusted_copy() {
        let base = std::env::temp_dir().join(format!("calix-test-{}", std::process::id()));
        assert_eq!(choose(&base, "fresh").unwrap(), base);
        let id = "a2".repeat(16);
        assert_eq!(choose(&base, &format!("local:{id}")).unwrap(), base);
        for input in ["", "copy:../", "copy:primary", "local:", "missing:1", &format!("copy:{id}")] {
            assert!(choose(&base, input).is_err());
        }
    }
}
