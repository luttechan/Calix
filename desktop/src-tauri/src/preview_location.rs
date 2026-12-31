//! Keep preview data isolated even across a restart, account switch or crash.
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

const PREVIEW: &str = "LutteLaurent/Calix-2-Local";

pub(crate) fn invalid() -> io::Error {
    io::Error::new(ErrorKind::InvalidData, "Invalid preview profile. Original data left untouched.")
}

pub(crate) fn directory(path: &Path) -> io::Result<()> {
    use std::os::windows::fs::MetadataExt;
    let meta = path.symlink_metadata()?;
    if !meta.is_dir() || meta.file_attributes() & 0x400 != 0 {
        return Err(invalid());
    }
    Ok(())
}

pub(crate) fn choose(base: &Path, choice: &str) -> io::Result<PathBuf> {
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

pub(crate) fn locations() -> io::Result<(PathBuf, PathBuf, PathBuf, PathBuf)> {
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
    Ok((local, old, base, active))
}
