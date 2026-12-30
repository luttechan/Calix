//! Keep preview data isolated even across a restart, account switch or crash.
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

const PREVIEW: &str = "LutteLaurent/Calix-2-Local";

fn invalid() -> io::Error {
    io::Error::new(ErrorKind::InvalidData, "Invalid preview profile. Original data left untouched.")
}

fn directory(path: &Path) -> io::Result<()> {
    use std::os::windows::fs::MetadataExt;
    let meta = path.symlink_metadata()?;
    if !meta.is_dir() || meta.file_attributes() & 0x400 != 0 {
        return Err(invalid());
    }
    Ok(())
}

fn choose(base: &Path, choice: &str) -> io::Result<PathBuf> {
    if choice == "fresh" {
        return Ok(base.to_owned());
    }
    let (kind, id) = choice.split_once(':').ok_or_else(invalid)?;
    if !matches!(kind, "local" | "copy")
        || id.len() != 32
        || !id.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'))
    {
        return Err(invalid());
    }
    if kind == "local" {
        return Ok(base.to_owned());
    }
    let candidates = base.join("imports");
    directory(&candidates)?;
    let copy = candidates.join(id);
    directory(&copy)?;
    if std::fs::read_to_string(copy.join("verified"))? != id {
        return Err(invalid());
    }
    for part in ["Roaming", "Roaming/LutteLaurent", "Roaming/LutteLaurent/Calix"] {
        directory(&copy.join(part))?;
    }
    Ok(copy)
}

fn absolute(name: &str) -> io::Result<PathBuf> {
    std::env::var_os(name)
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or_else(invalid)
}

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
    let location = absolute("LOCALAPPDATA")?;
    let roaming = absolute("APPDATA")?;
    let (local, old) = match absolute("CALIX_V1_LOCAL") {
        Ok(original) if location.starts_with(original.join(PREVIEW))
            && location.ends_with("Local")
            && roaming == location.with_file_name("Roaming") =>
        {
            (original, absolute("CALIX_V1_ROAMING")?)
        }
        _ if location.ends_with(Path::new("LutteLaurent/Calix-2-Local/Local")) => {
            // Also handle a restart from an older build that did not set the
            // original locations. Do not guess a redirected Roaming folder.
            (location.ancestors().nth(3).ok_or_else(invalid)?.to_owned(), roaming)
        }
        _ => (location, roaming),
    };
    let base = local.join(PREVIEW);
    std::fs::create_dir_all(&base)?;
    directory(&base)?;
    let active = match std::fs::read_to_string(base.join("profile-v2")) {
        Ok(value) => choose(&base, &value)?,
        Err(e) if e.kind() == ErrorKind::NotFound => base.clone(),
        Err(e) => return Err(e),
    };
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
