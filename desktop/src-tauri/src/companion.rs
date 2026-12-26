//! Optional Calix Companion content. Never trust a launch URL, a registry key or
//! the presence of a directory. The app pins all installed bytes at build time.
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    borrow::Cow,
    collections::BTreeMap,
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
};
use tauri::{
    utils::assets::{AssetKey, AssetsIter, CspHash},
    Assets, Runtime,
};

type Index = BTreeMap<String, (u64, String)>;
static INDEX: OnceLock<Index> = OnceLock::new();
static DEST: Mutex<Option<String>> = Mutex::new(None);

fn index() -> &'static Index {
    INDEX.get_or_init(|| {
        serde_json::from_str(include_str!(concat!(
            env!("OUT_DIR"),
            "/companion-index.json"
        )))
        .unwrap_or_default()
    })
}
fn root() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("Programs/Calix Companion"))
}
fn hex(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
fn file(folder: &Path, key: &str, manifest: &Index) -> Option<Vec<u8>> {
    let (size, hash) = manifest.get(key)?;
    if *size == 0
        || *size > 20 * 1024 * 1024
        || key.contains("..")
        || key.contains('\\')
        || key.contains(':')
        || key.starts_with('/')
    {
        return None;
    }
    let path = folder.join(key);
    let info = fs::symlink_metadata(&path).ok()?;
    if !info.is_file() || info.len() != *size {
        return None;
    }
    let data = fs::read(path).ok()?;
    if data.len() as u64 != *size || &hex(&data) != hash {
        return None;
    }
    Some(data)
}

#[derive(Serialize)]
pub struct Probe {
    state: &'static str,
    generation: String,
}
fn verify(directory: &Path, manifest: &Index) -> Probe {
    let failed = || Probe {
        state: "unavailable",
        generation: String::new(),
    };
    let missing = || Probe {
        state: "missing",
        generation: String::new(),
    };
    match fs::symlink_metadata(directory) {
        Err(e) if e.kind() == ErrorKind::NotFound => return missing(),
        Ok(info) if info.is_dir() && !info.file_type().is_symlink() => (),
        _ => return failed(),
    }
    // id is the install transaction's final commit. Partial files or a failed
    // update must not be interpreted as an uninstall.
    if directory.join("removed").is_file() {
        return missing();
    }
    if directory.join("updating").exists() {
        return failed();
    }
    let read_id = || {
        let p = directory.join("install.id");
        let info = fs::symlink_metadata(&p).ok()?;
        if !info.is_file() || info.len() > 80 {
            return None;
        }
        let s = fs::read_to_string(p)
            .ok()?
            .trim()
            .replace(['{', '}', '-'], "")
            .to_lowercase();
        (s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())).then_some(s)
    };
    let Some(generation) = read_id() else {
        return match fs::read_dir(directory) {
            Ok(mut it) => {
                if it.next().is_none() {
                    missing()
                } else {
                    failed()
                }
            }
            _ => failed(),
        };
    };
    const RECEIPT: &str = "companion.json";
    if !manifest.contains_key(RECEIPT) {
        return failed();
    }
    if file(directory, RECEIPT, manifest).is_none() {
        // A known older receipt is only a hint for the update button. Never
        // serve its scripts or clear this profile's saved assistant selection.
        const PREVIOUS: [&str; 2] = [
            "e0aaf83cc650f151779df3aba2ae844d02e3ce42b7eee09e999a2582c26d7e8d",
            "fc5d95a4c8945ff69b737f3cdaaafb38a56b8da2380b9468ce50d6f8b502ca62",
        ];
        let outdated = PREVIOUS.iter().any(|digest| {
            let prior = Index::from([(RECEIPT.to_owned(), (125, (*digest).to_owned()))]);
            file(directory, RECEIPT, &prior).is_some()
        });
        if outdated
            && read_id().as_deref() == Some(&generation)
            && !directory.join("updating").exists()
            && !directory.join("removed").exists()
        {
            return Probe {
                state: "outdated",
                generation: String::new(),
            };
        }
        return failed();
    }
    if manifest
        .keys()
        .any(|k| k != RECEIPT && file(directory, k, manifest).is_none())
        || read_id().as_deref() != Some(&generation)
        || directory.join("updating").exists()
        || directory.join("removed").exists()
    {
        return failed();
    }
    Probe {
        state: "verified",
        generation,
    }
}
#[tauri::command]
pub async fn companion_probe(webview: tauri::Webview) -> Result<Probe, ()> {
    if webview.label() != "main" {
        return Err(());
    }
    let path = root().ok_or(())?;
    tauri::async_runtime::spawn_blocking(move || verify(&path, index()))
        .await
        .map_err(|_| ())
}
pub fn destination(args: &[String]) -> Option<String> {
    args.iter().skip(1).find_map(|arg| {
        let v = arg.strip_prefix("--companion=")?;
        matches!(
            v,
            "home"
                | "story"
                | "gallery"
                | "archive"
                | "settings"
                | "room"
                | "bond"
                | "orchard"
                | "map"
                | "world-end"
                | "genesis"
                | "return-route"
                | "graduation"
        )
        .then(|| v.to_owned())
    })
}
#[tauri::command]
pub fn companion_launch(webview: tauri::Webview) -> Option<String> {
    if webview.label() != "main" {
        return None;
    }
    DEST.lock().ok()?.take()
}

// The Tauri webview keeps its original origin and CSP. Only bytes named and
// hashed in the compiled index are eligible for same-origin module loading.
struct Linked<R: Runtime>(Arc<OnceLock<Box<dyn Assets<R>>>>);
impl<R: Runtime> Assets<R> for Linked<R> {
    fn setup(&self, app: &tauri::App<R>) {
        self.0.get().expect("assets attached").setup(app)
    }
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        let k: &str = key.as_ref();
        if let Some(name) = k.strip_prefix("/companion/") {
            return file(&root()?, name, index()).map(Cow::Owned);
        }
        self.0.get()?.get(key)
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.0.get().expect("assets attached").iter()
    }
    fn csp_hashes(&self, key: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        self.0.get().expect("assets attached").csp_hashes(key)
    }
}
pub fn attach<R: Runtime>(ctx: &mut tauri::Context<R>, args: &[String]) {
    if let Ok(mut field) = DEST.lock() {
        *field = destination(args);
    }
    let previous = Arc::new(OnceLock::new());
    let original = ctx.set_assets(Box::new(Linked(previous.clone())));
    assert!(previous.set(original).is_ok());
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn protocol_is_an_intent_not_proof_of_installation() {
        assert_eq!(
            destination(&["app".into(), "--companion=story".into()]),
            Some("story".into())
        );
        assert!(destination(&["app".into(), "--companion=../story".into()]).is_none());
        assert!(destination(&["app".into(), "--companion=home;cmd".into()]).is_none());
    }
    #[test]
    fn require_exact_bytes_and_receipt() {
        let folder = std::env::temp_dir().join(format!(
            "calix-link-check-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let mut manifest = Index::new();
        manifest.insert("companion.json".to_string(), (2, hex(b"{}")));
        assert_eq!(verify(&folder, &manifest).state, "missing");
        fs::create_dir(&folder).unwrap();
        fs::write(
            folder.join("install.id"),
            "{12345678-1234-1234-1234-123456789ABC}",
        )
        .unwrap();
        assert_eq!(verify(&folder, &manifest).state, "unavailable");
        fs::write(folder.join("companion.json"), b"{}").unwrap();
        assert_eq!(verify(&folder, &manifest).state, "verified");
        assert!(file(&folder, "../companion.json", &manifest).is_none());
        for (marker, state) in [("updating", "unavailable"), ("removed", "missing")] {
            fs::write(folder.join(marker), b"").unwrap();
            assert_eq!(verify(&folder, &manifest).state, state);
            fs::remove_file(folder.join(marker)).unwrap();
        }
        let legacy = br#"{"manifest":"20a0fef05b18c7ac30701933e43c00311a1076b21adc7deec86a5c0ef57cd543","product":"Calix Companion","version":"1.0.0"}"#;
        fs::write(folder.join("companion.json"), legacy).unwrap();
        let old = verify(&folder, &manifest);
        assert_eq!(old.state, "outdated");
        assert!(old.generation.is_empty());
        assert!(file(&folder, "companion.json", &manifest).is_none());
        let prior = br#"{"manifest":"43d1f10528b3652db1b21deaa7f07a8ef3bc6c7a6315be0b5a21ff58311e5ae0","product":"Calix Companion","version":"1.0.1"}"#;
        fs::write(folder.join("companion.json"), prior).unwrap();
        assert_eq!(verify(&folder, &manifest).state, "outdated");
        assert!(file(&folder, "companion.json", &manifest).is_none());
        fs::write(folder.join("updating"), b"").unwrap();
        assert_eq!(verify(&folder, &manifest).state, "unavailable");
        fs::remove_file(folder.join("updating")).unwrap();
        fs::write(folder.join("companion.json"), b"[]").unwrap();
        assert_eq!(verify(&folder, &manifest).state, "unavailable");
        fs::remove_file(folder.join("companion.json")).unwrap();
        fs::remove_file(folder.join("install.id")).unwrap();
        fs::remove_dir(folder).unwrap();
    }
}
