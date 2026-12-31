#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod media;
mod review;

use media::{Media, Permission};
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex},
};

type Result<T> = std::result::Result<T, String>;
type Core = Arc<Mutex<Option<Process>>>;
const RESTART: &str = "학습 엔진과 연결이 끊겼습니다. 서재를 다시 열고 마지막 작업을 확인하세요.";
const MISSING: &str = "Memoria 실행 파일이 없습니다. 설치 폴더를 확인하세요.";

fn folder() -> Result<PathBuf> {
    let exe = std::env::current_exe().map_err(|_| MISSING)?;
    let home = exe.parent().ok_or(MISSING)?;
    let root = home.join("_internal").join("memoria");
    #[cfg(debug_assertions)]
    if !root.join("memoria-core.exe").is_file() {
        return Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../desktop/src-tauri/engine/memoria"));
    }
    Ok(root)
}

struct Process {
    child: Child,
    out: BufReader<ChildStdout>,
}
impl Process {
    fn start() -> Result<Self> {
        let root = folder()?;
        let exe = root.join("memoria-core.exe");
        if !exe.is_file() {
            return Err(MISSING.to_owned());
        }
        let mut cmd = Command::new(exe);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let mut child = cmd
            .current_dir(root)
            .env("PYINSTALLER_RESET_ENVIRONMENT", "1")
            .env_remove("PYTHONHOME")
            .env_remove("PYTHONPATH")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| MISSING)?;
        let out = BufReader::new(child.stdout.take().ok_or(RESTART)?);
        Ok(Self { child, out })
    }
    fn send(&mut self, msg: &Value) -> Result<Value> {
        let input = self.child.stdin.as_mut().ok_or(RESTART)?;
        let data = serde_json::to_vec(msg).map_err(|_| RESTART)?;
        input
            .write_all(&data)
            .and_then(|_| input.write_all(b"\n"))
            .and_then(|_| input.flush())
            .map_err(|_| RESTART)?;
        let mut line = Vec::new();
        (&mut self.out)
            .take(64 * 1024 * 1024)
            .read_until(b'\n', &mut line)
            .map_err(|_| RESTART)?;
        if line.last() != Some(&b'\n') {
            return Err(RESTART.to_owned());
        }
        serde_json::from_slice(&line).map_err(|_| RESTART.to_owned())
    }
}
impl Drop for Process {
    fn drop(&mut self) {
        // EOF lets Anki finish the transaction and release the profile lock.
        drop(self.child.stdin.take());
        // Drain any last response so a saturated pipe cannot deadlock close.
        let _ = std::io::copy(&mut self.out, &mut std::io::sink());
        let _ = self.child.wait();
    }
}

fn send(
    core: &Core,
    permit: &Media,
    action: &str,
    args: &Value,
    selected: Option<PathBuf>,
) -> Result<Value> {
    let mut lock = core.lock().map_err(|_| RESTART)?;
    if lock.is_none() {
        *lock = Some(Process::start()?)
    }
    let packet = json!({"action":action,"args":args,"selected":selected});
    let response = match lock.as_mut().ok_or(RESTART)?.send(&packet) {
        Ok(v) => v,
        Err(e) => {
            lock.take();
            *permit.0.write().map_err(|_| RESTART)? = None;
            return Err(e);
        }
    };
    if response["code"] == "link" || response["code"] == "closed" {
        *permit.0.write().map_err(|_| RESTART)? = None;
    }
    if response["ok"] == true {
        if matches!(action, "open" | "create" | "importCollection") {
            let v = &response["result"];
            let folder = PathBuf::from(v["profile"]["media"].as_str().ok_or(RESTART)?);
            let backup = PathBuf::from(v["profile"]["backup"].as_str().ok_or(RESTART)?);
            let token = v["session"].as_str().ok_or(RESTART)?.to_owned();
            if !folder.is_absolute()
                || folder.file_name() != Some("collection.media".as_ref())
                || token.len() != 32
            {
                return Err(RESTART.to_owned());
            }
            *permit.0.write().map_err(|_| RESTART)? = Some(Permission {
                folder,
                backup,
                token,
            });
        } else if matches!(action, "close" | "sync")
            || (action == "irisApply" && response["result"]["installed"] != true)
        {
            *permit.0.write().map_err(|_| RESTART)? = None;
        }
    }
    Ok(response)
}

fn external(path: &Path) -> Result<Value> {
    if !path.is_file() && !path.is_dir() {
        return Err("파일을 찾을 수 없습니다.".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let exe = if path.is_file() {
            "notepad.exe"
        } else {
            "explorer.exe"
        };
        let mut cmd = Command::new(
            PathBuf::from(std::env::var_os("SystemRoot").ok_or(MISSING)?)
                .join(if path.is_file() { "System32" } else { "" })
                .join(exe),
        );
        cmd.arg(path)
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|_| "파일을 열지 못했습니다.")?;
    }
    Ok(json!({"ok":true, "result":{}}))
}

fn dispatch(
    core: Core,
    permit: Arc<Media>,
    action: &str,
    args: Value,
    window: tauri::WebviewWindow,
) -> Result<Value> {
    if !args.is_object() {
        return Err("작업을 확인하세요.".into());
    }
    if action == "linkFolder" {
        let dir = folder()?;
        if !dir.join("Memoria-Link.ankiaddon").is_file() {
            return Err(MISSING.to_owned());
        }
        return external(&dir);
    }
    if action == "notices" || action == "license" {
        return external(&folder()?.join(if action == "license" {
            "LICENSE.txt"
        } else {
            "NOTICES.txt"
        }));
    }
    if action == "reveal" || action == "recovery" {
        let grant = permit.0.read().map_err(|_| RESTART)?;
        let grant = grant
            .as_ref()
            .filter(|x| Some(x.token.as_str()) == args["session"].as_str())
            .ok_or(RESTART)?;
        let folder = if action == "recovery" {
            &grant.backup
        } else {
            &grant.folder
        };
        return external(folder);
    }
    let dialog = || rfd::FileDialog::new().set_parent(&window);
    let picked = match action {
        "chooseFile" => dialog()
            .set_title("Anki 컬렉션 열기")
            .add_filter("Anki", &["anki2"])
            .pick_file(),
        "chooseFolder" => dialog()
            .set_title("Anki 프로필 또는 collection.media 선택")
            .pick_folder(),
        "mediaPlan" => dialog().set_title("가져올 미디어 폴더").pick_folder(),
        "attach" if args["imageOnly"] == true => dialog()
            .set_title("그림 선택")
            .add_filter(
                "그림",
                &["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "svg"],
            )
            .pick_file(),
        "attach" => dialog()
            .set_title("사진, 음성, 동영상 첨부")
            .add_filter(
                "미디어",
                &[
                    "jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "svg", "mp3", "wav",
                    "flac", "ogg", "m4a", "opus", "aac", "mp4", "webm", "mov",
                ],
            )
            .pick_file(),
        "importCollection" => dialog()
            .set_title("백업을 새 서재로 열기")
            .add_filter("Anki 전체 백업", &["colpkg"])
            .pick_file(),
        "exportCollection" => dialog()
            .set_title("서재 전체 백업")
            .set_file_name("Memoria.colpkg")
            .add_filter("Anki 전체 백업", &["colpkg"])
            .save_file(),
        "csvPreview" => dialog()
            .set_title("표 가져오기")
            .add_filter("텍스트 파일", &["csv", "tsv", "txt"])
            .pick_file(),
        "exportCsv" => dialog()
            .set_title("표로 내보내기")
            .set_file_name("Memoria.tsv")
            .add_filter("탭으로 구분한 표", &["tsv", "txt"])
            .save_file(),
        "importPackage" => dialog()
            .set_title("덱 가져오기")
            .add_filter("Anki 덱", &["apkg"])
            .pick_file(),
        "exportPackage" | "exportSelection" => dialog()
            .set_title("덱과 미디어 내보내기")
            .set_file_name("Memoria.apkg")
            .add_filter("Anki 덱", &["apkg"])
            .save_file(),
        "choose" => return Err("프로필을 다시 선택하세요.".to_owned()),
        _ => return send(&core, &permit, action, &args, None),
    };
    match picked {
        None => Ok(json!({"ok":true,"result":null})),
        Some(path) => send(
            &core,
            &permit,
            if matches!(action, "chooseFile" | "chooseFolder") {
                "choose"
            } else {
                action
            },
            &args,
            Some(path),
        ),
    }
}

#[tauri::command]
async fn memoria(
    window: tauri::WebviewWindow,
    core: tauri::State<'_, Core>,
    permit: tauri::State<'_, Arc<Media>>,
    action: String,
    args: Value,
) -> Result<Value> {
    if window.label() != "main" {
        return Err(MISSING.into());
    }
    let core = core.inner().clone();
    let permit = permit.inner().clone();
    tauri::async_runtime::spawn_blocking(move || dispatch(core, permit, &action, args, window))
        .await
        .map_err(|_| RESTART.to_string())?
}

#[cfg(windows)]
fn already_running() -> bool {
    use windows_sys::Win32::{
        Foundation::{GetLastError, ERROR_ALREADY_EXISTS},
        System::Threading::CreateMutexW,
        UI::WindowsAndMessaging::{
            FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE,
        },
    };
    let key = "Local\\Lutein.Calix.Memoria.App.2\0"
        .encode_utf16()
        .collect::<Vec<_>>();
    let title = "Calix Memoria\0".encode_utf16().collect::<Vec<_>>();
    unsafe {
        let handle = CreateMutexW(std::ptr::null(), 0, key.as_ptr());
        if !handle.is_null() && GetLastError() == ERROR_ALREADY_EXISTS {
            let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
            if !hwnd.is_null() {
                if IsIconic(hwnd) != 0 {
                    ShowWindow(hwnd, SW_RESTORE);
                }
                SetForegroundWindow(hwnd);
            }
            return true;
        }
    }
    false
}

fn main() {
    #[cfg(windows)]
    if already_running() {
        return;
    }
    let core: Core = Arc::default();
    let media = Arc::new(Media::default());
    let handler = media.clone();
    let desktop = tauri::Builder::default()
        .manage(core.clone())
        .manage(media)
        .register_uri_scheme_protocol("memoria-review", |_context, req| review::shell(&req))
        .register_asynchronous_uri_scheme_protocol(
            "memoria-media",
            move |_context, req, responder| {
                let grant = handler.0.read().ok().and_then(|m| m.clone());
                tauri::async_runtime::spawn_blocking(move || {
                    let response = media::respond(grant, &req).unwrap_or_else(|| {
                        tauri::http::Response::builder()
                            .status(404)
                            .body(Vec::<u8>::new())
                            .unwrap()
                    });
                    responder.respond(response);
                });
            },
        )
        .invoke_handler(tauri::generate_handler![memoria])
        .build(tauri::generate_context!())
        .expect("Calix Memoria");
    desktop.run(move |_, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            if let Ok(mut guard) = core.lock() {
                guard.take();
            }
        }
    });
}
