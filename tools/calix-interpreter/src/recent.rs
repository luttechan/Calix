//! The renderer only sees the title and content ID. Private paths stay here.
use super::*;
use serde::Deserialize;
use std::io::Write;

const STORAGE: &str = "최근 문서를 저장할 수 없습니다.";
const MISSING: &str = "파일을 찾을 수 없습니다. 새 위치를 지정하세요.";
#[derive(Serialize, Deserialize, Clone)]
struct Record {
    id: String,
    path: PathBuf,
}

#[derive(Serialize)]
pub(super) struct Row {
    id: String,
    name: String,
}

pub(super) fn valid_key(id: &str) -> bool {
    id.len() == 64 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

pub(super) fn atomic(dir: &Path, key: &str, data: &[u8]) -> Outcome<()> {
    let stage = dir.join(format!(".{}-{}.tmp", key, std::process::id()));
    let result = (|| {
        let mut f = File::create_new(&stage).map_err(|_| STORAGE)?;
        f.write_all(data).map_err(|_| STORAGE)?;
        f.sync_all().map_err(|_| STORAGE)?;
        drop(f);
        fs::rename(&stage, dir.join(key)).map_err(|_| STORAGE)
    })();
    if result.is_err() {
        let _ = fs::remove_file(stage);
    }
    result
}

pub(super) fn lock(dir: &Path) -> Outcome<File> {
    fs::create_dir_all(dir).map_err(|_| STORAGE)?;
    let f = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join(".lock"))
        .map_err(|_| STORAGE)?;
    f.lock().map_err(|_| STORAGE)?;
    Ok(f)
}

impl Reader {
    fn catalogue(&self, edit: Option<Record>) -> Outcome<Vec<Record>> {
        let _guard = lock(&self.library)?;
        let mut items: Vec<Record> = match fs::read(self.library.join("recent.json")) {
            Ok(data) if data.len() < 2048 * 1024 => {
                serde_json::from_slice(&data).map_err(|_| STORAGE)?
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
            _ => return Err(STORAGE),
        };
        items.retain(|m| valid_key(&m.id) && validate_path(&m.path).is_ok());
        if let Some(row) = edit {
            if !valid_key(&row.id) {
                return Err(INTERNAL);
            }
            let remove = row.path.as_os_str().is_empty();
            items.retain(|m| m.id != row.id);
            // A different book may have replaced a file at its former path.
            // Keep the original entry; it can still be relocated by content.
            if !remove {
                items.insert(0, row);
            }
            items.truncate(20);
            atomic(
                &self.library,
                "recent.json",
                &serde_json::to_vec(&items).map_err(|_| STORAGE)?,
            )?;
        }
        Ok(items)
    }

    fn identify(&self) -> Outcome<String> {
        let mut pos = 0;
        let mut digest = Sha256::new();
        loop {
            let bytes = {
                let mut handle = self.current.lock().map_err(|_| INTERNAL)?;
                let doc = handle.as_mut().ok_or(INTERNAL)?;
                if !doc.id.is_empty() {
                    return Ok(doc.id.clone());
                }
                if pos == doc.length {
                    doc.id = digest
                        .finalize()
                        .iter()
                        .map(|b| format!("{b:02x}"))
                        .collect();
                    return Ok(doc.id.clone());
                }
                doc.chunk(pos, (pos + 512 * 1024).min(doc.length))?
            };
            pos += bytes.len() as u64;
            digest.update(&bytes);
        }
    }
}

#[tauri::command]
pub(super) async fn identify_document(state: State<'_, Library>) -> Outcome<String> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || reader.identify())
        .await
        .map_err(|_| INTERNAL)?
}

#[tauri::command]
pub(super) async fn remember_document(state: State<'_, Library>) -> Outcome<()> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let row = {
            let handle = reader.current.lock().map_err(|_| INTERNAL)?;
            let doc = handle.as_ref().ok_or(INTERNAL)?;
            Record {
                id: doc.id.clone(),
                path: doc.path.clone(),
            }
        };
        reader.catalogue(Some(row)).map(|_| ())
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
pub(super) async fn list_recent(state: State<'_, Library>) -> Outcome<Vec<Row>> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        Ok(reader
            .catalogue(None)?
            .into_iter()
            .filter_map(|r| {
                Some(Row {
                    name: r.path.file_name()?.to_string_lossy().into_owned(),
                    id: r.id,
                })
            })
            .collect())
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
pub(super) async fn remove_recent(state: State<'_, Library>, id: String) -> Outcome<()> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        reader
            .catalogue(Some(Record {
                id,
                path: PathBuf::new(),
            }))
            .map(|_| ())
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
pub(super) async fn open_recent(state: State<'_, Library>, id: String) -> Outcome<Option<Info>> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let row = reader
            .catalogue(None)?
            .into_iter()
            .find(|r| r.id == id)
            .ok_or(MISSING)?;
        reader
            .open(Request {
                path: row.path,
                page: None,
            })
            .map_err(|_| MISSING)
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn relink_and_replace() {
        let root = std::env::temp_dir().join(format!(
            "recent-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let reader = Reader {
            library: root.clone(),
            ..Default::default()
        };
        fs::create_dir_all(&root).unwrap();
        let path = root.join("원문.pdf");
        let mut data = vec![0u8; MAX_CHUNK as usize + 10];
        data[..5].copy_from_slice(b"%PDF-");
        fs::write(&path, &data).unwrap();
        let open = |path: &Path| {
            reader
                .open(Request {
                    path: path.to_owned(),
                    page: None,
                })
                .unwrap()
                .unwrap()
        };
        assert!(open(&path).id.is_empty());
        let key = reader.identify().unwrap();
        assert_eq!(
            key,
            Sha256::digest(&data)
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>()
        );
        let save = |p: &Path| {
            reader
                .catalogue(Some(Record {
                    id: key.clone(),
                    path: p.into(),
                }))
                .unwrap()
        };
        save(&path);
        let new = root.join("이동.pdf");
        fs::rename(&path, &new).unwrap();
        assert!(open_local(&path).is_err());
        reader.current.lock().unwrap().take();
        open(&new);
        assert_eq!(reader.identify().unwrap(), key);
        assert_eq!(save(&new).len(), 1);
        assert_eq!(reader.catalogue(None).unwrap()[0].path, new);
        reader.current.lock().unwrap().take();
        fs::write(&new, b"%PDF-changed").unwrap();
        assert_ne!(open(&new).id, key);
        reader.current.lock().unwrap().take();
        for p in [new, root.join("recent.json"), root.join(".lock")] {
            fs::remove_file(p).unwrap();
        }
        fs::remove_dir(root).unwrap();
    }
}
