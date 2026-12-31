#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! A standalone Tauri reader. A webview can request bytes from the current
//! handle, never submit a filesystem path for the native process to open.
mod analysis;
mod dialog_labels;
mod language;
mod output;
mod progress;
mod recent;
mod records;
#[path = "../../../desktop/src-tauri/src/account_profile.rs"]
mod account_profile;
#[cfg(windows)]
#[path = "../../../desktop/src-tauri/src/preview_location.rs"]
mod preview_location;
#[path = "../../../desktop/src-tauri/src/glass_settings.rs"]
mod glass_settings;
mod study;

#[tauri::command]
fn window_theme() -> Option<glass_settings::Glass> {
    glass_settings::read()
}
fn interface_code(name: &str) -> Option<String> {
    let path = glass_settings::path()?.with_file_name(name);
    let meta = std::fs::symlink_metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > 12 { return None; }
    std::fs::read_to_string(&path).ok()
}

fn window_language() -> Option<String> {
    let code = interface_code("interface-language.txt")?;
    if !matches!(code.as_str(), "ko" | "en" | "ja" | "zh-Hans" | "zh-Hant" |
        "de" | "es" | "fr" | "pt-BR" | "vi" | "ru" | "ar") { return None; }
    Some(code)
}

#[tauri::command]
fn window_locale() -> (Option<String>, Option<String>) {
    let era = interface_code("date-era.txt").filter(|s| {
        matches!(s.as_str(), "gregorian" | "japanese" | "buddhist" | "dangi")
    });
    (window_language(), era)
}

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    ffi::OsString,
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom},
    path::{Component, Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::{DragDropEvent, Emitter, Manager, State, WebviewWindow, WindowEvent};

const MAX_FILE: u64 = 512 * 1024 * 1024;
const MAX_CHUNK: u64 = 2 * 1024 * 1024;
const BAD_PATH: &str = "이 PC에 저장된 PDF, EPUB, TXT, MD, DOCX 파일을 선택하세요.";
const NO_ACCESS: &str = "파일 위치와 읽기 권한을 확인하세요.";
const BAD_TYPE: &str = "확장자와 문서 형식을 확인하세요.";
const INTERNAL: &str = "문서를 다시 여세요.";

type Outcome<T> = Result<T, &'static str>;

#[derive(Debug)]
struct Request {
    path: PathBuf,
    page: Option<u32>,
}

fn arguments(args: &[OsString]) -> Outcome<Option<Request>> {
    let (path, page) = match args {
        [] => return Ok(None),
        [file] => (file, None),
        [option, page, file] if option == "--page" => {
            let n = page
                .to_str()
                .filter(|p| !p.is_empty() && p.len() <= 5 && p.bytes().all(|v| v.is_ascii_digit()))
                .and_then(|v| v.parse::<u32>().ok())
                .filter(|v| (1..=20_000).contains(v))
                .ok_or("쪽 번호를 확인하세요.")?;
            (file, Some(n))
        }
        _ => return Err("한 번에 한 파일만 여세요."),
    };
    Ok(Some(Request {
        path: path.into(),
        page,
    }))
}

fn format_of(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?;
    ["pdf", "epub", "txt", "docx", "md", "markdown"]
        .into_iter()
        .find(|e| ext.eq_ignore_ascii_case(e))
}

fn validate_path(path: &Path) -> Outcome<()> {
    if format_of(path).is_none() {
        return Err(BAD_PATH);
    }
    validate_location(path)
}

fn validate_location(path: &Path) -> Outcome<()> {
    if !path.is_absolute()
        || path.components().any(|x| x == Component::ParentDir)
        || path.to_string_lossy().chars().any(char::is_control)
    {
        return Err(BAD_PATH);
    }
    #[cfg(windows)]
    {
        use std::path::Prefix;
        let Some(Component::Prefix(prefix)) = path.components().next() else {
            return Err(BAD_PATH);
        };
        let Prefix::Disk(letter) = prefix.kind() else {
            return Err(BAD_PATH);
        };
        if path
            .to_string_lossy()
            .get(2..)
            .is_none_or(|s| s.contains(':'))
        {
            return Err(BAD_PATH);
        }
        let root = [letter as u16, 58, 92, 0];
        // The root buffer is a NUL-terminated drive root. Reject mapped
        // network drives before querying any metadata on the selected file.
        let kind = unsafe { windows_sys::Win32::Storage::FileSystem::GetDriveTypeW(root.as_ptr()) };
        if !matches!(kind, 2 | 3 | 5 | 6) {
            return Err(BAD_PATH);
        }
    }
    Ok(())
}

fn no_links(path: &Path) -> Outcome<()> {
    for part in path.ancestors().collect::<Vec<_>>().into_iter().rev() {
        let meta = fs::symlink_metadata(part).map_err(|_| NO_ACCESS)?;
        if meta.is_symlink() {
            return Err(BAD_PATH);
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err("이 PC에 내려받은 원본 문서를 선택하세요.");
            }
        }
    }
    Ok(())
}

fn open_local(path: &Path) -> Outcome<File> {
    validate_path(path)?;
    no_links(path)?;
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        // Share read and delete. A rename is safe because we keep the open handle.
        options.share_mode(1 | 4).custom_flags(0x00200000);
    }
    let mut file = options.open(path).map_err(|_| NO_ACCESS)?;
    let meta = file.metadata().map_err(|_| NO_ACCESS)?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Err(BAD_PATH);
        }
    }
    let format = format_of(path).ok_or(BAD_TYPE)?;
    if !meta.is_file() || meta.len() == 0 {
        return Err(BAD_TYPE);
    }
    if meta.len() > MAX_FILE {
        return Err("PDF 파일당 최대 512MB입니다.");
    }
    if format != "pdf" && meta.len() > 64 * 1024 * 1024 {
        return Err("EPUB, TXT, MD, DOCX 파일당 최대 64MB입니다.");
    }
    let mut head = [0u8; 1024];
    let n = file.read(&mut head).map_err(|_| NO_ACCESS)?;
    let bytes = &head[..n];
    let supported = match format {
        "pdf" => !bytes.starts_with(b"MZ") && bytes.windows(5).any(|w| w == b"%PDF-"),
        "epub" | "docx" => bytes.starts_with(b"PK\x03\x04"),
        "txt" | "md" | "markdown" => {
            bytes.starts_with(b"\xff\xfe")
                || bytes.starts_with(b"\xfe\xff")
                || (!bytes.contains(&0)
                    && !bytes.starts_with(b"%PDF-")
                    && !bytes.starts_with(b"PK\x03\x04"))
        }
        _ => false,
    };
    if !supported {
        return Err(BAD_TYPE);
    }
    file.rewind().map_err(|_| NO_ACCESS)?;
    Ok(file)
}

#[derive(Serialize)]
struct Info {
    name: String,
    length: u64,
    id: String,
    page: Option<u32>,
}

struct Document {
    path: PathBuf,
    id: String,
    file: File,
    length: u64,
}

impl Document {
    fn chunk(&mut self, start: u64, end: u64) -> Outcome<Vec<u8>> {
        if start >= end || end > self.length || end - start > MAX_CHUNK {
            return Err("페이지 범위를 벗어났습니다.");
        }
        let mut data = vec![0; (end - start) as usize];
        self.file
            .seek(SeekFrom::Start(start))
            .map_err(|_| NO_ACCESS)?;
        self.file.read_exact(&mut data).map_err(|_| NO_ACCESS)?;
        Ok(data)
    }
}

#[derive(Default)]
struct Reader {
    pending: Mutex<Option<Outcome<Option<Request>>>>,
    current: Mutex<Option<Document>>,
    library: PathBuf,
}

impl Reader {
    fn open(&self, request: Request) -> Outcome<Option<Info>> {
        let mut file = open_local(&request.path)?;
        let mut guard = self.current.lock().map_err(|_| INTERNAL)?;
        if guard.is_some() {
            // The current selection, scroll and annotations stay in this window.
            std::process::Command::new(std::env::current_exe().map_err(|_| INTERNAL)?)
                .arg(&request.path)
                .spawn()
                .map_err(|_| NO_ACCESS)?;
            return Ok(None);
        }
        let length = file.metadata().map_err(|_| NO_ACCESS)?.len();
        // Small files get a stable key immediately. Hash large files concurrently
        // with PDF.js range loading using bounded, interleaved reads of this handle.
        let id = if length <= MAX_CHUNK {
            let mut digest = Sha256::new();
            let mut data = vec![0; length as usize];
            file.read_exact(&mut data).map_err(|_| NO_ACCESS)?;
            digest.update(data);
            digest
                .finalize()
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect()
        } else {
            String::new()
        };
        let name = request
            .path
            .file_name()
            .ok_or(BAD_PATH)?
            .to_string_lossy()
            .into_owned();
        *guard = Some(Document {
            path: request.path,
            id: id.clone(),
            file,
            length,
        });
        Ok(Some(Info {
            name,
            length,
            id,
            page: request.page,
        }))
    }
}

type Library = Arc<Reader>;

#[tauri::command]
async fn open_pending(state: State<'_, Library>) -> Outcome<Option<Info>> {
    let next = state
        .pending
        .lock()
        .map_err(|_| INTERNAL)?
        .take()
        .unwrap_or(Ok(None))?;
    if let Some(request) = next {
        let state = Arc::clone(&state);
        tauri::async_runtime::spawn_blocking(move || state.open(request))
            .await
            .map_err(|_| INTERNAL)?
    } else {
        Ok(None)
    }
}

#[tauri::command]
async fn pick_pdf(window: WebviewWindow, state: State<'_, Library>) -> Outcome<Option<Info>> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let labels = dialog_labels::titles();
        let selected = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(labels.open)
            .add_filter(labels.documents, &["pdf", "epub", "txt", "docx", "md", "markdown"])
            .add_filter(labels.books, &["epub", "txt", "docx", "md", "markdown"])
            .add_filter("PDF", &["pdf"])
            .pick_file();
        match selected {
            Some(path) => reader.open(Request { path, page: None }),
            None => Ok(None),
        }
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
async fn read_range(
    state: State<'_, Library>,
    start: u64,
    end: u64,
) -> Outcome<tauri::ipc::Response> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let data = reader
            .current
            .lock()
            .map_err(|_| INTERNAL)?
            .as_mut()
            .ok_or(INTERNAL)?
            .chunk(start, end)?;
        Ok(tauri::ipc::Response::new(data))
    })
    .await
    .map_err(|_| INTERNAL)?
}

#[tauri::command]
fn forget_handle(state: State<'_, Library>) -> Outcome<()> {
    *state.current.lock().map_err(|_| INTERNAL)? = None;
    Ok(())
}

// An Explorer launch does not inherit the Aurora sidecar's isolated profile.
// Resolve the same verified copy before Tauri, WebView2 or account caches start.
#[cfg(windows)]
fn prepare_explorer_profile() -> std::io::Result<()> {
    let exe = std::env::current_exe()?;
    let channel = exe.with_file_name("aurora-preview.id");
    match std::fs::read_to_string(channel) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
        Ok(id) if id == "io.github.luttechan.calix.aurorapreview" => {},
        Ok(_) => return Ok(()),
    }
    let (local, old, base, active) = preview_location::locations()?;
    for sub in ["Local", "Roaming", "WebView"] {
        let folder = active.join(sub);
        std::fs::create_dir_all(&folder)?;
        preview_location::directory(&folder)?;
    }
    std::env::set_var("CALIX_V1_LOCAL", local);
    std::env::set_var("CALIX_V1_ROAMING", old);
    std::env::set_var("CALIX_PREVIEW_ROOT", base);
    std::env::set_var("LOCALAPPDATA", active.join("Local"));
    std::env::set_var("APPDATA", active.join("Roaming"));
    std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", active.join("WebView"));
    Ok(())
}

fn main() {
    #[cfg(windows)]
    if prepare_explorer_profile().is_err() {
        rfd::MessageDialog::new().set_title("Calix Interpreter")
            .set_description("Calix 2.0 기록 폴더를 확인할 수 없습니다. Calix에서 이관 상태를 확인하세요.")
            .set_level(rfd::MessageLevel::Error).show();
        return;
    }
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let mut config = tauri::generate_context!();
    if args.len() == 1 && args[0] == "--prepare-study-records" {
        for window in &mut config.config_mut().app.windows {
            window.visible = false;
            window.focus = false;
        }
    }
    tauri::Builder::default()
        .manage(language::Live::default())
        .manage(study::Session::default())
        .manage(output::Files::default())
        .setup(move |app| {
            let reader = Arc::new(Reader {
                // Keep the native history with an explicitly isolated WebView2 profile too.
                library: account_profile::scoped(std::env::var_os("WEBVIEW2_USER_DATA_FOLDER")
                    .map(PathBuf::from)
                    .filter(|p| p.is_absolute())
                    .map(|p| p.join("CalixInterpreter"))
                    .unwrap_or(app.path().app_local_data_dir()?))
                    .join("library"),
                ..Default::default()
            });
            *reader.pending.lock().expect("startup") = Some(arguments(&args));
            app.manage(reader);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            window_theme,
            window_locale,
            open_pending,
            pick_pdf,
            read_range,
            forget_handle,
            records::reader_study_status,
            records::reader_study_ready,
            records::reader_migration_failed,
            records::reader_record,
            records::save_reader_record,
            recent::identify_document,
            recent::remember_document,
            recent::list_recent,
            recent::open_recent,
            recent::remove_recent,
            progress::reading_position,
            progress::reading_inbox,
            study::study_session,
            analysis::analyze_excerpt,
            language::translate,
            language::cancel_language,
            output::pick_source,
            output::source_range,
            output::source_close,
            output::export_start,
            output::export_append,
            output::export_finish,
            output::export_cancel
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(event) = event {
                match event {
                    DragDropEvent::Enter { .. } => {
                        let _ = window.emit("reader-drag", true);
                    }
                    DragDropEvent::Leave => {
                        let _ = window.emit("reader-drag", false);
                    }
                    DragDropEvent::Drop { paths, .. } => {
                        let _ = window.emit("reader-drag", false);
                        let state = window.state::<Library>();
                        if let Ok(mut pending) = state.pending.lock() {
                            *pending = Some(match paths.as_slice() {
                                [path] => Ok(Some(Request {
                                    path: path.clone(),
                                    page: None,
                                })),
                                _ => Err("한 번에 한 파일만 여세요."),
                            });
                        }
                        let _ = window.emit("reader-drop", ());
                    }
                    _ => {}
                }
            }
        })
        .run(config)
        .expect("Calix Interpreter");
}

#[cfg(test)]
mod tests {
    use super::*;
    // Aurora and Interpreter share the profile containing legacy study records.
    // WebView2 rejects a second environment with different options (0x8007139F).
    #[test]
    fn packaged_webview_matches_both_aurora_profiles() {
        fn browser_args(config: &str) -> String {
            let config: serde_json::Value = serde_json::from_str(config).unwrap();
            let main = config["app"]["windows"].as_array().unwrap().iter()
                .find(|w| w["label"] == "main").unwrap();
            main["additionalBrowserArgs"].as_str().unwrap().to_owned()
        }
        let reader = browser_args(include_str!("../tauri.conf.json"));
        assert_eq!(reader, browser_args(include_str!("../../../desktop/src-tauri/tauri.conf.json")));
        assert_eq!(reader, browser_args(include_str!("../../../desktop/preview.local.json")));
    }

    fn args(a: &[&str]) -> Outcome<Option<Request>> {
        arguments(&a.iter().map(OsString::from).collect::<Vec<_>>())
    }

    #[test]
    fn direct_shell_and_library_page() {
        assert!(args(&[]).unwrap().is_none());
        let doc = args(&[r"C:\Users\공부 자료\2 학기 메모.md"]).unwrap().unwrap();
        assert_eq!(format_of(&doc.path), Some("md"));
        assert_eq!(doc.path, std::path::PathBuf::from(r"C:\Users\공부 자료\2 학기 메모.md"));
        assert!(args(&["논문.pdf"]).unwrap().unwrap().page.is_none());
        assert_eq!(
            args(&["--page", "328", "메모 & 원문.pdf"])
                .unwrap()
                .unwrap()
                .page,
            Some(328)
        );
        for n in ["+2", "0", "20001", "1234567", "-5", "bad"] {
            assert!(args(&["--page", n, "a.pdf"]).is_err());
        }
        assert!(args(&["-c", "a.pdf"]).is_err());
    }

    #[test]
    fn local_text_and_archives_are_checked() {
        let root = std::env::temp_dir().join(format!("calix-read-formats-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let txt = root.join("sample.TXT");
        for data in [&b"a"[..], &b"\xff\xfeA\x00"[..], "한글".as_bytes()] {
            std::fs::write(&txt, data).unwrap();
            assert!(open_local(&txt).is_ok());
        }
        for name in ["회의록.MD", "notes.markdown"] {
            let path = root.join(name);
            std::fs::write(&path, "# 계획\n\n- [ ] 자료 정리").unwrap();
            assert!(open_local(&path).is_ok());
            for bytes in [&b"%PDF-1.5"[..], b"PK\x03\x04", b"abc\x00def"] {
                std::fs::write(&path, bytes).unwrap();
                assert!(open_local(&path).is_err());
            }
            std::fs::remove_file(path).unwrap();
        }
        for name in ["sample.epub", "book.docx"] {
            let path = root.join(name);
            std::fs::write(&path, b"%PDF-1.5").unwrap();
            assert!(open_local(&path).is_err());
            std::fs::write(&path, b"PK\x03\x04").unwrap();
            assert!(open_local(&path).is_ok());
            std::fs::remove_file(path).unwrap();
        }
        std::fs::write(&txt, b"MZ\x00\x00").unwrap();
        assert!(open_local(&txt).is_err());
        std::fs::remove_file(txt).unwrap();
        std::fs::remove_dir(root).unwrap();
    }

    #[test]
    fn reject_unselected_and_remote_inputs() {
        for raw in [
            r"folder\paper.pdf",
            r"\\host\share\paper.pdf",
            r"\\?\C:\fake.pdf",
            r"C:\test\..\example.pdf",
            r"C:\folder\paper.exe",
            r"C:\folder\a:other.pdf",
            "https://host/example.pdf",
            "file:///C:/paper.pdf",
            "C:\\bad\nname.pdf",
        ] {
            assert!(validate_path(Path::new(raw)).is_err(), "{raw}");
        }
    }

    #[test]
    fn verified_handle_only() {
        let path = std::env::temp_dir().join(format!(
            "calix-pdf-test-{}-{}.PDF",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let raw = b"%PDF-1.6\nExample\n%%EOF";
        let mut f = File::create_new(&path).unwrap();
        use std::io::Write;
        f.write_all(raw).unwrap();
        drop(f);
        let r = Reader::default();
        let info = r
            .open(Request {
                path: path.clone(),
                page: Some(3),
            })
            .unwrap()
            .unwrap();
        assert_eq!(info.length, raw.len() as u64);
        assert_eq!(
            info.id,
            Sha256::digest(raw)
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>()
        );
        let mut doc = r.current.lock().unwrap().take().unwrap();
        assert_eq!(doc.chunk(0, 5).unwrap(), b"%PDF-");
        for (a, b) in [(1, 0), (2, 2), (0, u64::MAX), (u64::MAX, 0)] {
            assert!(doc.chunk(a, b).is_err());
        }
        drop(doc);
        fs::write(&path, b"MZ%PDF-1.7").unwrap();
        assert!(open_local(&path).is_err());
        fs::remove_file(path).unwrap();
    }
}
