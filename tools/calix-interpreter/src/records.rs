//! Per-profile study rows. Only explicitly supported record IDs are addressable.
use super::*;
use serde_json::{Map, Value};

const LIMIT: usize = 64 * 1024 * 1024;
const DATA: &str = "study-v1.bin";
// A word-book jump opens a second reader process. These transient coordinates
// are local to one profile and must never enter the synced annotation store.
const JUMPS: &str = "word-jumps-v1.bin";
const ERR: &str = "학습 기록을 저장하지 못했습니다.";
const RECOVER: &str = "기존 학습 기록을 열지 못했습니다. Windows 계정을 확인하세요.";
#[cfg(windows)]
fn protect(bytes: &[u8], wrap: bool) -> Outcome<Vec<u8>> {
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
        return Err(RECOVER);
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
            return Err(RECOVER);
        }
        let data = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
        Ok(data)
    }
}
#[cfg(not(windows))]
fn protect(_: &[u8], _: bool) -> Outcome<Vec<u8>> {
    Err("이 빌드에서는 Windows 사용자 저장소만 지원합니다.")
}

fn destination(key: &str) -> Outcome<&'static str> {
    if key == "@lexicon" {
        return Ok(DATA);
    }
    let (id, file) = match key.strip_prefix("@word:") {
        Some(digest) => (digest, JUMPS),
        None => (key, DATA),
    };
    if !recent::valid_key(id) || id.bytes().any(|ch| ch.is_ascii_uppercase()) {
        return Err(ERR);
    }
    Ok(file)
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn read(dir: &Path, file: &str) -> Outcome<Map<String, Value>> {
    let path = dir.join(file);
    match fs::symlink_metadata(&path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Map::new()),
        Ok(meta) if meta.is_file() && meta.len() <= LIMIT as u64 + 16384 => {}
        _ => return Err(RECOVER),
    }
    let raw = protect(&fs::read(path).map_err(|_| RECOVER)?, false)?;
    let mut rows: Map<String, Value> = serde_json::from_slice(&raw).map_err(|_| RECOVER)?;
    if rows
        .iter()
        .any(|(k, v)| destination(k) != Ok(file) || !v.is_object())
    {
        return Err(RECOVER);
    }
    if file == JUMPS {
        let now = now_ms();
        rows.retain(|_, v| {
            v.get("at")
                .and_then(Value::as_u64)
                .is_some_and(|at| now >= at && now - at < 90_000)
        });
    }
    Ok(rows)
}

fn save(dir: &Path, file: &str, records: &Map<String, Value>) -> Outcome<()> {
    let bytes = serde_json::to_vec(records).map_err(|_| ERR)?;
    if bytes.len() > LIMIT {
        return Err(ERR);
    }
    let packed = protect(&bytes, true)?;
    if protect(&packed, false)? != bytes {
        return Err(ERR);
    }
    recent::atomic(dir, file, &packed)
}

fn rev(value: Option<&Value>) -> Outcome<String> {
    let hash = Sha256::digest(serde_json::to_vec(&value).map_err(|_| ERR)?);
    Ok(hash.iter().map(|b| format!("{b:02x}")).collect())
}

#[derive(Serialize)]
pub(super) struct Row {
    record: Option<Value>,
    version: String,
}

fn change(dir: &Path, key: String, version: &str, edit: Option<Value>) -> Outcome<bool> {
    let file = destination(&key)?;
    if edit.as_ref().is_some_and(|v| !v.is_object()) {
        return Err(ERR);
    }
    let _guard = recent::lock(dir)?;
    let mut records = read(dir, file)?;
    if rev(records.get(&key))? != version {
        return Ok(false);
    }
    if let Some(data) = edit {
        records.insert(key, data);
    } else {
        records.remove(&key);
    }
    save(dir, file, &records)?;
    Ok(true)
}

#[tauri::command]
pub(super) async fn reader_record(state: State<'_, Library>, key: String) -> Outcome<Row> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let file = destination(&key)?;
        let _guard = recent::lock(&reader.library)?;
        let mut records = read(&reader.library, file)?;
        let record = records.remove(&key);
        Ok(Row {
            version: rev(record.as_ref())?,
            record,
        })
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
pub(super) async fn save_reader_record(
    state: State<'_, Library>,
    key: String,
    version: String,
    edit: Option<Value>,
) -> Outcome<bool> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || change(&reader.library, key, &version, edit))
        .await
        .map_err(|_| INTERNAL)?
}

fn migrating() -> bool {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    args.len() == 1 && args[0] == "--prepare-study-records"
}

#[derive(Serialize)]
pub(super) struct Status {
    hidden: bool,
    migrate: bool,
}

#[tauri::command]
pub(super) fn reader_study_status(state: State<'_, Library>) -> Status {
    Status {
        hidden: migrating(),
        migrate: account_profile::main_data().is_none()
            && !state.library.join("study-migrated-v1").exists(),
    }
}

#[tauri::command]
pub(super) fn reader_study_ready(app: tauri::AppHandle, state: State<'_, Library>) -> Outcome<()> {
    if account_profile::main_data().is_none() {
        let _guard = recent::lock(&state.library)?;
        recent::atomic(&state.library, "study-migrated-v1", b"1")?;
    }
    if migrating() {
        app.exit(0);
    }
    Ok(())
}

#[tauri::command]
pub(super) fn reader_migration_failed(app: tauri::AppHandle) -> bool {
    if migrating() {
        app.exit(1);
        true
    } else {
        false
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn edits_check_revision_decrypt_and_reject_paths() {
        let dir = std::env::temp_dir().join(format!(
            "reader-study-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let id = "ae".repeat(32);
        let value = json!({"version":2,"marks":[{"id":"sensitive-note"}]});
        let tag = rev(None).unwrap();
        for bad in [
            "",
            "../other",
            "recent.json",
            "@files",
            "@word:../other",
            "@word:",
        ] {
            assert!(change(&dir, bad.to_string(), &tag, Some(value.clone())).is_err());
        }
        assert!(change(&dir, id.clone(), &tag, Some(value.clone())).unwrap());
        assert!(!change(&dir, id.clone(), &tag, None).unwrap());
        assert!(change(&dir, "@lexicon".into(), &tag, Some(json!({"entries":[]}))).unwrap());
        let data = fs::read(dir.join(DATA)).unwrap();
        let jump = format!("@word:{id}");
        let row = json!({"at": now_ms(), "example": {"id":id, "pageIndex":6}});
        assert!(change(&dir, jump.clone(), &tag, Some(row.clone())).unwrap());
        assert_eq!(read(&dir, JUMPS).unwrap().get(&jump), Some(&row));
        assert_eq!(data, fs::read(dir.join(DATA)).unwrap());
        assert!(change(&dir, jump.clone(), &rev(Some(&row)).unwrap(), None).unwrap());
        assert!(change(&dir, jump, &tag, Some(json!({"at":1}))).unwrap());
        assert!(read(&dir, JUMPS).unwrap().is_empty());
        fs::remove_file(dir.join(JUMPS)).unwrap();
        assert!(!String::from_utf8_lossy(&data).contains("sensitive-note"));
        assert_eq!(read(&dir, DATA).unwrap().get(&id), Some(&value));
        assert!(change(&dir, id.clone(), &rev(Some(&value)).unwrap(), None).unwrap());
        assert_eq!(read(&dir, DATA).unwrap().len(), 1);
        fs::write(dir.join(DATA), b"bad").unwrap();
        assert!(change(&dir, id, &tag, Some(value)).is_err());
        assert_eq!(fs::read(dir.join(DATA)).unwrap(), b"bad");
        fs::remove_file(dir.join(DATA)).unwrap();
        fs::remove_file(dir.join(".lock")).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
