//! Each output starts with a user-initiated Save As. All chunks are written
//! alongside the destination. A verified transfer can only create a NEW file.
use super::*;
use std::io::Write;
use tauri::ipc::{InvokeBody, Request as IpcRequest, Response};

const SAVE: &str = "저장 실패. 저장 위치와 여유 공간을 확인하세요.";
const EXISTS: &str = "같은 이름의 파일이 있습니다. 다른 이름을 지정하세요.";
const BAD_OUTPUT: &str = "사본이 올바르게 저장되지 않았습니다. 새 이름으로 다시 시도하세요.";

#[derive(Default)]
pub(super) struct Files {
    other: Mutex<Option<Document>>,
    writing: Mutex<Option<Output>>,
}
struct Output {
    file: Option<File>,
    dest: PathBuf,
    temp: PathBuf,
    expected: u64,
    remaining: u64,
    sha: Sha256,
}
impl Drop for Output {
    fn drop(&mut self) {
        drop(self.file.take());
        if !self.temp.as_os_str().is_empty() {
            let _ = fs::remove_file(&self.temp);
        }
    }
}

fn verify(path: &Path, expected: u64, digest: &[u8]) -> Outcome<()> {
    let mut input = File::open(path).map_err(|_| BAD_OUTPUT)?;
    if input.metadata().map_err(|_| BAD_OUTPUT)?.len() != expected {
        return Err(BAD_OUTPUT);
    }
    let mut sha = Sha256::new();
    let mut chunk = vec![0; 512 * 1024];
    loop {
        let n = input.read(&mut chunk).map_err(|_| BAD_OUTPUT)?;
        if n == 0 {
            break;
        }
        sha.update(&chunk[..n]);
    }
    if &sha.finalize()[..] != digest {
        return Err(BAD_OUTPUT);
    }
    Ok(())
}

#[cfg(windows)]
fn publish(temp: &Path, dest: &Path) -> Outcome<()> {
    use std::os::windows::ffi::OsStrExt;
    let wide = |p: &Path| {
        p.as_os_str()
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<_>>()
    };
    let from = wide(temp);
    let to = wide(dest);
    // MoveFileW never replaces an existing destination (including a file
    // created while the save dialog or compression operation was open).
    if unsafe { windows_sys::Win32::Storage::FileSystem::MoveFileW(from.as_ptr(), to.as_ptr()) }
        == 0
    {
        return Err(if dest.exists() { EXISTS } else { SAVE });
    }
    Ok(())
}

#[cfg(not(windows))]
fn publish(temp: &Path, dest: &Path) -> Outcome<()> {
    fs::hard_link(temp, dest).map_err(|_| if dest.exists() { EXISTS } else { SAVE })?;
    fs::remove_file(temp).map_err(|_| SAVE)
}

impl Output {
    fn begin(dest: PathBuf, ext: &str, length: u64) -> Outcome<Self> {
        if !matches!(ext, "pdf" | "png" | "txt" | "jpg" | "tsv" | "zip" | "jp2" | "md" | "docx" | "epub")
            || !dest
                .extension()
                .is_some_and(|x| x.eq_ignore_ascii_case(ext))
            || length == 0
            || length > MAX_FILE
        {
            return Err("파일 형식과 용량을 확인하세요. 최대 512MB입니다.");
        }
        validate_location(&dest)?;
        let folder = dest.parent().ok_or(SAVE)?;
        no_links(folder)?;
        if fs::symlink_metadata(&dest).is_ok() {
            return Err(EXISTS);
        }
        let temp = folder.join(format!(
            ".calix-{}-{}.partial",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(|_| SAVE)?
                .as_nanos()
        ));
        let file = File::create_new(&temp).map_err(|_| SAVE)?;
        Ok(Self {
            file: Some(file),
            dest,
            temp,
            expected: length,
            remaining: length,
            sha: Sha256::new(),
        })
    }
    fn append(&mut self, bytes: &[u8]) -> Outcome<()> {
        let count = bytes.len() as u64;
        if count == 0 || count > MAX_CHUNK || count > self.remaining {
            return Err(BAD_OUTPUT);
        }
        self.file
            .as_mut()
            .ok_or(SAVE)?
            .write_all(bytes)
            .map_err(|_| SAVE)?;
        self.sha.update(bytes);
        self.remaining -= count;
        Ok(())
    }
    fn finish(mut self) -> Outcome<String> {
        if self.remaining != 0 {
            return Err(BAD_OUTPUT);
        }
        self.file.take().ok_or(SAVE)?.sync_all().map_err(|_| SAVE)?;
        let expected = self.sha.clone().finalize();
        verify(&self.temp, self.expected, &expected)?;
        no_links(self.dest.parent().ok_or(SAVE)?)?;
        publish(&self.temp, &self.dest)?;
        self.temp.clear();
        verify(&self.dest, self.expected, &expected)?;
        Ok(self
            .dest
            .file_name()
            .ok_or(SAVE)?
            .to_string_lossy()
            .into_owned())
    }
}

#[tauri::command]
pub(super) async fn export_start(
    window: WebviewWindow,
    state: State<'_, Files>,
    name: String,
    extension: String,
    length: u64,
) -> Outcome<bool> {
    if name.is_empty()
        || name.len() > 510
        || name
            .chars()
            .any(|c| c.is_control() || "/\\:*?\"<>|".contains(c))
        || !matches!(
            extension.as_str(),
            "pdf" | "png" | "txt" | "jpg" | "tsv" | "zip" | "jp2" | "md" | "docx" | "epub"
        )
    {
        return Err(SAVE);
    }
    let selected = tauri::async_runtime::spawn_blocking(move || {
        rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(dialog_labels::titles().save)
            .set_file_name(name)
            .save_file()
    })
    .await
    .map_err(|_| SAVE)?;
    if let Some(mut dest) = selected {
        if dest.extension().is_none() {
            dest.set_extension(&extension);
        }
        let mut stage = state.writing.lock().map_err(|_| SAVE)?;
        if stage.is_some() {
            return Err("다른 파일 저장 중");
        }
        *stage = Some(Output::begin(dest, &extension, length)?);
        Ok(true)
    } else {
        Ok(false)
    }
}
#[tauri::command]
pub(super) fn export_append(state: State<'_, Files>, request: IpcRequest<'_>) -> Outcome<()> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err(SAVE);
    };
    state
        .writing
        .lock()
        .map_err(|_| SAVE)?
        .as_mut()
        .ok_or(SAVE)?
        .append(data)
}
#[tauri::command]
pub(super) async fn export_finish(state: State<'_, Files>) -> Outcome<String> {
    let job = state.writing.lock().map_err(|_| SAVE)?.take().ok_or(SAVE)?;
    tauri::async_runtime::spawn_blocking(move || job.finish())
        .await
        .map_err(|_| SAVE)?
}
#[tauri::command]
pub(super) fn export_cancel(state: State<'_, Files>) {
    if let Ok(mut pending) = state.writing.lock() {
        pending.take();
    }
}
#[tauri::command]
pub(super) async fn pick_source(
    window: WebviewWindow,
    state: State<'_, Files>,
) -> Outcome<Option<Info>> {
    let file = tauri::async_runtime::spawn_blocking(move || {
        let path = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(dialog_labels::titles().merge)
            .add_filter("PDF", &["pdf"])
            .pick_file();
        let Some(path) = path else {
            return Ok(None);
        };
        validate_path(&path)?;
        if format_of(&path) != Some("pdf") {
            return Err("병합에는 PDF를 선택하세요.");
        }
        if !path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
        {
            return Err(BAD_TYPE);
        }
        let file = open_local(&path)?;
        let length = file.metadata().map_err(|_| NO_ACCESS)?.len();
        Ok::<_, &'static str>(Some(Document {
            path,
            file,
            length,
            id: String::new(),
        }))
    })
    .await
    .map_err(|_| NO_ACCESS)??;
    let Some(doc) = file else {
        return Ok(None);
    };
    let info = Info {
        name: doc
            .path
            .file_name()
            .ok_or(BAD_PATH)?
            .to_string_lossy()
            .into_owned(),
        id: String::new(),
        length: doc.length,
        page: None,
    };
    *state.other.lock().map_err(|_| INTERNAL)? = Some(doc);
    Ok(Some(info))
}
#[tauri::command]
pub(super) async fn source_range(
    state: State<'_, Files>,
    start: u64,
    end: u64,
) -> Outcome<Response> {
    let bytes = state
        .other
        .lock()
        .map_err(|_| INTERNAL)?
        .as_mut()
        .ok_or(INTERNAL)?
        .chunk(start, end)?;
    Ok(Response::new(bytes))
}
#[tauri::command]
pub(super) fn source_close(state: State<'_, Files>) {
    if let Ok(mut slot) = state.other.lock() {
        slot.take();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn new_file_only_and_cancelled_stream() {
        let path = std::env::temp_dir().join(format!(
            "export-calix-{}-{}.pdf",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let mut a = Output::begin(path.clone(), "pdf", 6).unwrap();
        a.append(b"abc").unwrap();
        let temp = a.temp.clone();
        assert!(a.finish().is_err());
        assert!(!temp.exists() && !path.exists());
        let mut b = Output::begin(path.clone(), "pdf", 6).unwrap();
        b.append(b"abcdef").unwrap();
        fs::write(&path, b"original").unwrap();
        assert!(b.finish().is_err());
        assert_eq!(fs::read(&path).unwrap(), b"original");
        assert!(Output::begin(path.clone(), "pdf", 6).is_err());
        fs::remove_file(&path).unwrap();
        let mut c = Output::begin(path.clone(), "pdf", 6).unwrap();
        c.append(b"abc").unwrap();
        c.append(b"def").unwrap();
        c.finish().unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"abcdef");
        fs::remove_file(path).unwrap();
    }
}
