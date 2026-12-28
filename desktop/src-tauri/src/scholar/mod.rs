// Calix Scholar owns only its own per-user workspace. No path or shell RPC.
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    ipc::{InvokeBody, Request},
    Manager, State,
};
type Answer<T> = Result<T, String>;
const LIMIT: usize = 24 * 1024 * 1024;
const ERR: &str = "연구 자료를 처리하지 못했습니다. 저장 공간과 폴더 권한을 확인하세요.";
const RECOVER: &str =
    "저장 파일을 읽지 못했습니다. 현재 Windows 사용자와 이전 저장본을 확인하세요.";
const CONFLICT: &str = "다른 창에서 연구 자료를 수정했습니다. 먼저 현재 작업을 파일로 내보내세요.";

#[cfg(windows)]
pub(crate) fn protect(bytes: &[u8], wrap: bool) -> Answer<Vec<u8>> {
    use windows::{
        core::PCWSTR,
        Win32::{
            Foundation::{LocalFree, HLOCAL},
            Security::Cryptography::{
                CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
            },
        },
    };
    if bytes.len() > LIMIT + 16384 || bytes.is_empty() {
        return Err(RECOVER.into());
    }
    let mut own = bytes.to_vec();
    let input = CRYPT_INTEGER_BLOB {
        cbData: own.len() as u32,
        pbData: own.as_mut_ptr(),
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // A user-scoped blob. Do not prompt in the background or grant machine scope.
    unsafe {
        let ok = if wrap {
            CryptProtectData(
                &input,
                PCWSTR::null(),
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        ok.map_err(|_| if wrap { ERR } else { RECOVER })?;
        if out.pbData.is_null() {
            return Err(RECOVER.into());
        }
        let data = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
        Ok(data)
    }
}
#[cfg(not(windows))]
fn protect(_: &[u8], _: bool) -> Answer<Vec<u8>> {
    Err("이 빌드에서는 Windows 사용자 저장소만 지원합니다.".into())
}

fn safe(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    meta.is_file() && !meta.is_symlink()
}
fn read(path: &Path) -> Answer<Option<Vec<u8>>> {
    match fs::symlink_metadata(path) {
        Ok(m) if safe(&m) && m.len() <= LIMIT as u64 + 16384 => {
            fs::read(path).map(Some).map_err(|_| RECOVER.into())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        _ => Err(RECOVER.into()),
    }
}
fn atomic(path: &Path, data: &[u8]) -> Answer<()> {
    if let Ok(m) = fs::symlink_metadata(path) {
        if !safe(&m) {
            return Err(ERR.into());
        }
    }
    let suffix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let tmp = path.with_file_name(format!(".scholar-{}-{suffix}.tmp", std::process::id()));
    let mut w = OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&tmp)
        .map_err(|_| ERR)?;
    let ok = w.write_all(data).and_then(|_| w.sync_all());
    drop(w);
    if ok.and_then(|_| fs::rename(&tmp, path)).is_err() {
        let _ = fs::remove_file(&tmp);
        return Err(ERR.into());
    }
    Ok(())
}
fn digest(bytes: Option<&[u8]>) -> String {
    bytes
        .map(|x| {
            Sha256::digest(x)
                .iter()
                .map(|b| format!("{:02x}", b))
                .collect::<String>()
        })
        .unwrap_or_default()
}
fn validate(text: &str) -> Answer<()> {
    if text.is_empty() || text.len() > LIMIT {
        return Err(
            "연구 자료의 저장 한도는 24 MiB입니다. 일부 프로젝트를 내보낸 뒤 정리하세요.".into(),
        );
    }
    let v: serde_json::Value = serde_json::from_str(text).map_err(|_| RECOVER)?;
    if v["format"] != "calix.scholar.v1" || !v["projects"].as_array().is_some_and(|p| !p.is_empty())
    {
        return Err(RECOVER.into());
    }
    Ok(())
}
#[derive(Serialize)]
pub(crate) struct Snapshot {
    data: Option<String>,
    revision: String,
}
pub(crate) struct Vault(PathBuf, Mutex<()>);
impl Vault {
    fn current(&self) -> PathBuf {
        self.0.join("workspace.bin")
    }
    fn prior(&self) -> PathBuf {
        self.0.join("previous.bin")
    }
    fn load(&self, previous: bool) -> Answer<Snapshot> {
        let _guard = self.1.lock().map_err(|_| ERR)?;
        let _disk = self.disk_lock()?;
        let raw = read(&self.current())?;
        let revision = digest(raw.as_deref());
        let backup = if previous {
            Some(read(&self.prior())?.ok_or("이전 저장본이 없습니다.")?)
        } else {
            None
        };
        if !previous && raw.is_none() && self.prior().exists() {
            return Err(RECOVER.into());
        }
        let data = if let Some(bytes) = backup.or(raw) {
            let text = String::from_utf8(protect(&bytes, false)?).map_err(|_| RECOVER)?;
            validate(&text)?;
            Some(text)
        } else {
            None
        };
        Ok(Snapshot { data, revision })
    }
    fn disk_lock(&self) -> Answer<fs::File> {
        fs::create_dir_all(&self.0).map_err(|_| ERR)?;
        let file = fs::OpenOptions::new().read(true).write(true).create(true).truncate(false)
            .open(self.0.join(".lock")).map_err(|_| ERR)?;
        file.lock().map_err(|_| ERR)?;
        Ok(file)
    }
    fn save(&self, text: &str, rev: &str, recovery: bool) -> Answer<String> {
        let _guard = self.1.lock().map_err(|_| ERR)?;
        validate(text)?;
        let _disk = self.disk_lock()?;
        let old = read(&self.current())?;
        if digest(old.as_deref()) != rev {
            return Err(CONFLICT.into());
        }
        let packed = protect(text.as_bytes(), true)?;
        if protect(&packed, false)? != text.as_bytes() {
            return Err(ERR.into());
        }
        if let Some(old) = old {
            if !recovery {
                validate(std::str::from_utf8(&protect(&old, false)?).map_err(|_| RECOVER)?)?;
                atomic(&self.prior(), &old)?
            } else {
                atomic(
                    &self
                        .0
                        .join(format!("unreadable-{}.bin", digest(Some(&old)))),
                    &old,
                )?
            }
        }
        atomic(&self.current(), &packed)?;
        Ok(digest(Some(&packed)))
    }
}
#[tauri::command]
pub(crate) async fn read_scholar(view: tauri::Webview, vault: State<'_, Vault>, previous: bool) -> Answer<Snapshot> {
    trusted_host(&view)?;
    vault.load(previous)
}
#[tauri::command]
pub(crate) async fn save_scholar(
    view: tauri::Webview,
    vault: State<'_, Vault>,
    data: String,
    revision: String,
    recovery: bool,
) -> Answer<String> {
    trusted_host(&view)?;
    vault.save(&data, &revision, recovery)
}

mod svg;
fn check_export(kind: &str, data: &[u8]) -> Answer<()> {
    if data.is_empty() || data.len() > 64 * 1024 * 1024 {
        return Err("내보낼 자료의 크기를 확인하세요. 한 파일당 64 MiB까지 지원합니다.".into());
    }
    let valid = match kind {
        "svg" => svg::valid(data),
        "png" => data.starts_with(b"\x89PNG\r\n\x1a\n") && data.ends_with(b"IEND\xaeB\x60\x82"),
        "wav" => data.starts_with(b"RIFF") && data.get(8..12) == Some(&b"WAVE"[..]),
        "txt" | "csv" | "tsv" | "json" | "conllu" | "TextGrid" | "srt" | "md" => {
            std::str::from_utf8(data).is_ok() && !data.contains(&0)
        }
        _ => false,
    };
    if valid {
        Ok(())
    } else {
        Err("내보내는 파일 형식을 확인하세요.".into())
    }
}
fn export_stem(hex: &str) -> Option<String> {
    if hex.is_empty() || hex.len() > 384 || hex.len() % 2 != 0 || !hex.is_ascii() {
        return None;
    }
    let bytes: Option<Vec<u8>> = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).ok())
        .collect();
    let stem = String::from_utf8(bytes?).ok()?;
    if stem.chars().count() > 48
        || !stem
            .chars()
            .all(|c| c.is_alphanumeric() || c == '-' || c == '_')
    {
        return None;
    }
    Some(stem)
}
#[tauri::command]
pub(crate) async fn export_scholar(view: tauri::Webview, request: Request<'_>) -> Answer<bool> {
    trusted_host(&view)?;
    let window = view.get_webview_window("main").ok_or(ERR)?;
    let kind = request
        .headers()
        .get("x-extension")
        .and_then(|v| v.to_str().ok())
        .ok_or(ERR)?;
    let stem = request
        .headers()
        .get("x-name-utf8")
        .and_then(|v| v.to_str().ok())
        .and_then(export_stem)
        .unwrap_or_else(|| "results".to_owned());
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(ERR.into());
    };
    check_export(kind, bytes)?;
    let name = format!("Scholar-{stem}.{kind}");
    let Some(out) = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter(kind, &[kind])
        .set_file_name(name)
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = out.path();
    if !path
        .extension()
        .and_then(|v| v.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case(kind))
    {
        return Err(format!("확장자는 .{kind}로 지정하세요."));
    }
    #[cfg(windows)]
    if path
        .components()
        .skip(1)
        .any(|p| p.as_os_str().to_string_lossy().contains(':'))
    {
        return Err(ERR.into());
    }
    atomic(path, bytes)?;
    Ok(true)
}
// Reuse the same Windows user vault and revision checks as the preview.
// No project data is read, written, or migrated at Calix startup.
pub(crate) fn register(app: &tauri::App) -> tauri::Result<()> {
    // A valid custom WebView root is sufficient on a redirected Windows profile.
    // Do not resolve the system known folder eagerly when it is unavailable.
    let root = match crate::account_profile::tool_root().filter(|p| p.is_absolute())
    {
        Some(path) => path.join("CalixScholar"),
        None => app.path().local_data_dir()?.join("io.github.luttechan.calix.scholar"),
    };
    app.manage(Vault(crate::account_profile::scoped(root).join("projects"), Mutex::new(())));
    Ok(())
}

fn trusted_host(view: &tauri::Webview) -> Answer<()> {
    crate::auth::trusted(view, &["main"])?;
    let url = view.url().map_err(|_| ERR)?;
    if !matches!(url.path(), "/" | "/index.html") {
        return Err("Calix 연구실에서만 사용할 수 있습니다.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn formats() {
        assert_eq!(export_stem("ed959ceab880").as_deref(), Some("한글"));
        for invalid in ["", "FF", "2e2e", "2f", "5c", "3a", "00", "1", "XX"] {
            assert!(export_stem(invalid).is_none());
        }
        assert!(check_export("exe", b"abc").is_err());
        assert!(check_export("csv", b"hello").is_ok());
        assert!(check_export("png", b"hello").is_err());
        assert!(check_export("json", b"\0x").is_err());
        assert!(check_export("TextGrid", b"ok").is_ok());
    }
    #[cfg(windows)]
    #[test]
    fn saved_workspace() {
        let dir = std::env::temp_dir().join(format!(
            "scholar-vault-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        let db = Vault(dir.clone(), Mutex::new(()));
        let a = r#"{"format":"calix.scholar.v1","projects":[{"name":"sample-entry-private"}]}"#;
        let b = a.replace("private", "updated");
        assert!(db.load(false).unwrap().data.is_none());
        let r = db.save(a, "", false).unwrap();
        assert!(!fs::read(db.current())
            .unwrap()
            .windows(12)
            .any(|x| x == b"sample-entry"));
        assert_eq!(db.load(false).unwrap().data.unwrap(), a);
        assert!(db.save(&b, "", false).is_err());
        db.save(&b, &r, false).unwrap();
        assert_eq!(db.load(true).unwrap().data.unwrap(), a);
        atomic(&db.current(), b"damaged").unwrap();
        assert!(db.load(false).is_err());
        let old = db.load(true).unwrap();
        assert_eq!(old.data.unwrap(), a);
        db.save(a, &old.revision, true).unwrap();
        assert_eq!(db.load(false).unwrap().data.unwrap(), a);
        for p in [
            db.prior(),
            db.current(),
            dir.join(".lock"),
            dir.join(format!("unreadable-{}.bin", digest(Some(b"damaged")))),
        ] {
            fs::remove_file(p).unwrap()
        }
        fs::remove_dir(dir).unwrap();
    }
}
