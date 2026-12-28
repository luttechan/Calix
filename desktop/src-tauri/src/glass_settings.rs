//! Narrow, per-profile interface between the two installed executables.
//! Only named styles and bounded numbers can cross this boundary.
use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct Glass {
    look: String,
    palette: String,
    art: String,
    blur: u8,
    brightness: u8,
    shade: u8,
    opacity: u8,
    reduced: bool,
    conserve: bool,
}
impl Glass {
    pub(crate) fn valid(&self) -> bool {
        matches!(self.look.as_str(), "dusk" | "dawn" | "air" | "polar" | "wine")
            && matches!(self.palette.as_str(), "peach" | "rose" | "iris" | "blue" | "mint" | "lime"
                | "apricot" | "lake" | "lilac" | "cherry" | "tea" | "silver")
            && matches!(self.art.as_str(), "silk" | "mist" | "tide" | "orbit" | "plain")
            && self.blur <= 32 && (65..=135).contains(&self.brightness)
            && self.shade <= 85 && self.opacity <= 100
    }
}

pub(crate) fn path() -> Option<PathBuf> {
    let root = crate::account_profile::tool_root()
        .or_else(|| std::env::var_os("LOCALAPPDATA").map(PathBuf::from))
        .filter(|p| p.is_absolute())?;
    Some(crate::account_profile::scoped(root.join("io.github.luttechan.calix"))
        .join("appearance").join("glass-v1.json"))
}

pub(crate) fn read() -> Option<Glass> {
    let file = path()?;
    let info = fs::symlink_metadata(&file).ok()?;
    if !info.is_file() || info.len() > 512 { return None; }
    serde_json::from_slice::<Glass>(&fs::read(file).ok()?).ok().filter(Glass::valid)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_local_appearance_tokens() {
        let sample = serde_json::json!({"look":"dusk", "palette":"peach", "art":"silk", "blur":10,
            "brightness":100, "shade":12, "opacity":38, "reduced":false, "conserve":false});
        assert!(serde_json::from_value::<Glass>(sample.clone()).unwrap().valid());
        for (key, value) in [
            ("art", serde_json::json!("photo")), ("look", serde_json::json!("custom")),
            ("brightness", serde_json::json!(240)), ("shade", serde_json::json!(99)),
            ("photo", serde_json::json!("x")), ("palette", serde_json::json!("url(x)"))
        ] {
            let mut row = sample.clone();
            row[key] = value;
            assert!(!serde_json::from_value::<Glass>(row).is_ok_and(|g| g.valid()));
        }
    }
}
