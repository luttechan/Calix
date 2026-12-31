//! A process keeps the same WebView, campus and app data roots until restart.
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

fn parse(text: &str) -> Option<&str> {
    match text {
        "primary" => None,
        value if value.len() == 64 && value.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f')) => Some(value),
        _ => Some("unavailable"),
    }
}

fn active() -> Option<&'static str> {
    static PROFILE: OnceLock<Option<String>> = OnceLock::new();
    PROFILE.get_or_init(|| {
        let root = PathBuf::from(std::env::var_os("APPDATA")?).join("LutteLaurent/Calix");
        match std::fs::read_to_string(root.join("account-active")) {
            Ok(value) => parse(&value).map(str::to_owned),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => None,
            Err(_) => Some("unavailable".to_string()),
        }
    }).as_deref()
}

pub(crate) fn scoped(root: impl AsRef<Path>) -> PathBuf {
    let root = root.as_ref();
    match active() {
        Some(profile) => root.join("account-profiles").join(profile),
        None => root.to_owned(),
    }
}

// Tool data is already scoped by account. Only the WebView browser store itself
// uses the secondary account's nested folder after a 1.x transfer.
pub(crate) static TOOL_ROOT: OnceLock<PathBuf> = OnceLock::new();
pub(crate) fn tool_root() -> Option<PathBuf> {
    TOOL_ROOT.get().cloned().or_else(|| std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").map(PathBuf::from))
}

pub(crate) fn main_data() -> Option<PathBuf> {
    active().map(|id| PathBuf::from("io.github.luttechan.calix").join("account-profiles").join(id).join("web"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_id_is_not_a_path() {
        let valid = "1f".repeat(32);
        assert_eq!(parse(&valid), Some(valid.as_str()));
        assert_eq!(parse("primary"), None);
        for invalid in ["", " ", "../primary", "C:/user", "primary\n", &"g".repeat(64)] {
            assert_eq!(parse(invalid), Some("unavailable"));
        }
    }
}
