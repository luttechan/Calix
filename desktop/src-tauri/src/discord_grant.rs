//! The desktop engine checks the same receipt and files in has_gana_patch.
//! The Discord worker also checks them on a fresh connection or a handoff.
//! No character assets or user profile information go into an IPC message.
use std::{fs, io::Read, os::windows::fs::MetadataExt, path::Path};

fn regular(path: &Path, max: u64) -> Option<Vec<u8>> {
    let meta = path.symlink_metadata().ok()?;
    if !meta.is_file() || meta.file_attributes() & 0x400 != 0 || !(1..=max).contains(&meta.len()) {
        return None;
    }
    let mut buffer = Vec::with_capacity(meta.len() as usize);
    fs::File::open(path)
        .ok()?
        .take(max + 1)
        .read_to_end(&mut buffer)
        .ok()?;
    (buffer.len() as u64 == meta.len()).then_some(buffer)
}

fn verified(folder: &Path) -> Option<()> {
    let marker = regular(&folder.join("orchard-assistant.dpapi"), 4096)?;
    let clear = crate::scholar::protect(&marker, false).ok()?;
    if clear.len() > 2048 {
        return None;
    }
    let pack = serde_json::from_slice::<serde_json::Value>(&clear).ok()?;
    if pack
        != serde_json::json!({
            "schema":1,"artwork":true,"arrival":true,"name":"가나","style":"longhair",
            "hair":"#42343D","shade":"#231D29","highlight":"#A85565","eyes":"#ED4D63",
            "jacket":"#493B45","accent":"#D94755"
        })
    {
        return None;
    }
    for (name, limit, expected) in [
        (
            "orchard-assistant-art.png",
            3 * 1024 * 1024,
            "1766cc5f7bdba7128bd055148cab815e9c7787c77e6a7a24f24534d4a9b8d3eb",
        ),
        (
            "orchard-assistant-arrival.png",
            5 * 1024 * 1024,
            "036f5af1c1819eaba2238c71e49c2ddf292eb60bbc3a07f4dbb8444a153a9111",
        ),
    ] {
        let bytes = regular(&folder.join(name), limit)?;
        if crate::companion::hex(&bytes) != expected {
            return None;
        }
    }
    Some(())
}

pub(super) fn allowed() -> bool {
    std::env::var_os("APPDATA")
        .map(std::path::PathBuf::from)
        .filter(|dir| dir.is_absolute())
        .and_then(|dir| verified(&dir.join("LutteLaurent/Calix")))
        .is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn refuses_missing_legacy_and_corrupt_receipts() {
        let path = std::env::temp_dir().join(format!("calix-grant-test-{}", std::process::id()));
        fs::create_dir(&path).unwrap();
        assert!(verified(&path).is_none());
        let receipt = path.join("orchard-assistant.dpapi");
        for data in [
            b"not-a-receipt".to_vec(),
            vec![0u8; 4097],
            crate::scholar::protect(r#"{"name":"예린","schema":1}"#.as_bytes(), true).unwrap(),
        ] {
            fs::write(&receipt, data).unwrap();
            assert!(verified(&path).is_none());
        }
        fs::remove_file(receipt).unwrap();
        fs::remove_dir(path).unwrap();
    }
}
