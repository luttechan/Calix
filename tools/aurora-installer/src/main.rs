#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(feature = "preview")]
mod preview_launch;
#[cfg(feature = "preview")]
mod legacy;

use sha2::{Digest, Sha256};
use std::{
    collections::hash_map::RandomState,
    env,
    ffi::{c_void, OsString},
    fs::{self, File, OpenOptions},
    hash::{BuildHasher, Hasher},
    io::{self, Read, Seek, SeekFrom, Write},
    os::windows::{ffi::OsStringExt, process::CommandExt},
    path::{Path, PathBuf},
    process::{self, Command, ExitStatus},
    sync::atomic::{AtomicI32, AtomicU8, Ordering},
    thread,
    time::Duration,
};
use tauri::{Emitter, Manager, WindowEvent};
use windows_sys::Win32::System::Registry::{
    RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY,
};

const WORKER: &str = "calix-remove-core.exe";
#[cfg(not(feature = "preview"))]
const REMOVE_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Calix";
#[cfg(feature = "preview")]
const REMOVE_KEY: &str = concat!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\", env!("CALIX_PREVIEW_GROUP"));
#[cfg(not(feature = "preview"))]
const PRODUCT: &str = "Calix Aurora";
#[cfg(feature = "preview")]
const PRODUCT: &str = env!("CALIX_PREVIEW_GROUP");
const MAIN_EXE: &str = if cfg!(feature = "preview") { "Calix.exe" } else { "calix-desktop.exe" };
const APPLICATIONS: &[&str] = if cfg!(feature = "preview") {
    &[MAIN_EXE, "calix-engine.exe", "Calix-Interpreter.exe", "Calix-Memoria.exe", r"_internal\memoria\memoria-core.exe"]
} else {
    &[MAIN_EXE, "calix-engine.exe"]
};

const FOOTER: &[u8; 16] = b"CALIX-NSIS-BIN\0\0";
const FOOTER_SIZE: u64 = 56;
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[link(name = "kernel32")]
extern "system" {
    fn GetCommandLineW() -> *const u16;
    fn CreateMutexW(attributes: *mut c_void, owner: i32, name: *const u16) -> *mut c_void;
    fn GetLastError() -> u32;
    fn SetLastError(error: u32);
    fn CloseHandle(handle: *mut c_void) -> i32;
}

#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(window: *mut c_void, text: *const u16, title: *const u16, flags: u32) -> i32;
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(Some(0)).collect()
}

fn show_error(message: &str) {
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            wide(message).as_ptr(),
            wide(PRODUCT).as_ptr(),
            0x10,
        );
    }
}

struct SetupLock(*mut c_void);

impl SetupLock {
    fn acquire() -> io::Result<Option<Self>> {
        let name = wide(if cfg!(feature = "preview") {
            "Local\\LuteinStudio.Calix.Aurora.Preview.Setup"
        } else {
            "Local\\LuteinStudio.Calix.Aurora.Setup.WebView2"
        });
        let (handle, error) = unsafe {
            SetLastError(0);
            let handle = CreateMutexW(std::ptr::null_mut(), 0, name.as_ptr());
            (handle, GetLastError())
        };
        if handle.is_null() {
            return Err(io::Error::from_raw_os_error(error as i32));
        }
        let lock = Self(handle);
        if error == 183 {
            return Ok(None);
        }
        Ok(Some(lock))
    }
}

impl Drop for SetupLock {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

fn original_arguments() -> OsString {
    // The old setup requires an unquoted /D= value at the very end, even when it contains spaces.
    unsafe {
        let start = GetCommandLineW();
        let length = (0..).find(|&index| *start.add(index) == 0).unwrap_or(0);
        let line = std::slice::from_raw_parts(start, length);
        let end = if line.first() == Some(&34) {
            line[1..].iter().position(|&ch| ch == 34).map_or(length, |index| index + 2)
        } else {
            line.iter().position(|&ch| ch == 32 || ch == 9).unwrap_or(length)
        };
        let args = line[end..].iter().position(|&ch| ch != 32 && ch != 9);
        args.map_or_else(OsString::new, |index| OsString::from_wide(&line[end + index..]))
    }
}

struct Options {
    raw: OsString,
    silent: bool,
    passive: bool,
    advanced: bool,
    update: bool,
    removing: bool,
}

impl Options {
    fn read() -> Self {
        Self::parse(original_arguments(), env::args_os().skip(1))
    }
    fn parse(raw: OsString, args: impl Iterator<Item=OsString>) -> Self {
        let mut options = Self {
            raw,
            silent: false,
            passive: false,
            advanced: false,
            update: false,
            removing: false,
        };
        for arg in args {
            let arg = arg.to_string_lossy();
            if arg.starts_with("/D=") {
                break;
            }
            options.silent |= arg.eq_ignore_ascii_case("/S");
            options.update |= arg.eq_ignore_ascii_case("/UPDATE");
            options.passive |= arg.eq_ignore_ascii_case("/P") || arg.eq_ignore_ascii_case("/UPDATE");
            options.advanced |= arg.eq_ignore_ascii_case("/OPTIONS");
            options.removing |= arg.eq_ignore_ascii_case("/UNINSTALL");
        }
        options
    }
}

struct Workspace(PathBuf);

impl Workspace {
    fn new() -> io::Result<Self> {
        let nonce = RandomState::new().build_hasher().finish();
        let path = env::temp_dir().join(format!("Calix-Setup-{}-{nonce:016x}", process::id()));
        fs::create_dir(&path)?;
        Ok(Self(path))
    }

    fn unpack(&self) -> io::Result<PathBuf> {
        let mut bundle = File::open(env::current_exe()?)?;
        let size = bundle.metadata()?.len();
        if size < FOOTER_SIZE {
            return Err(invalid_payload());
        }
        bundle.seek(SeekFrom::End(-(FOOTER_SIZE as i64)))?;
        let mut footer = [0_u8; FOOTER_SIZE as usize];
        bundle.read_exact(&mut footer)?;
        let length = u64::from_le_bytes(footer[16..24].try_into().unwrap());
        if &footer[..16] != FOOTER || length < 4096 || length > size - FOOTER_SIZE {
            return Err(invalid_payload());
        }

        let offset = size - FOOTER_SIZE - length;
        let path = self.0.join("Calix-Install-Payload.exe");
        let mut output = OpenOptions::new().write(true).create_new(true).open(&path)?;
        bundle.seek(SeekFrom::Start(offset))?;
        let mut data = bundle.take(length);
        let mut hash = Sha256::new();
        let mut buffer = vec![0_u8; 128 * 1024];
        loop {
            let count = data.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            hash.update(&buffer[..count]);
            output.write_all(&buffer[..count])?;
        }
        if data.limit() != 0 || hash.finalize()[..] != footer[24..] {
            return Err(invalid_payload());
        }
        output.flush()?;
        Ok(path)
    }
}

impl Drop for Workspace {
    fn drop(&mut self) {
        let _ = fs::remove_file(self.0.join("status.txt"));
        let _ = fs::remove_file(self.0.join("Calix-Install-Payload.exe"));
        let _ = fs::remove_dir(&self.0);
    }
}

fn invalid_payload() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "설치 파일이 손상됐습니다. 다시 다운로드하세요.")
}

fn parse_phase(value: &str) -> Option<&str> {
    match value {
        "runtime" | "checking" | "installing" | "finishing" | "complete" | "removing" => Some(value),
        _ => {
            let percent = value.strip_prefix("copy:")?;
            if percent.len() <= 3 && percent.bytes().all(|b| b.is_ascii_digit())
                && percent.parse::<u8>().ok()? <= 100
            {
                Some(value)
            } else {
                None
            }
        }
    }
}

fn phase(path: &Path) -> Option<String> {
    let log = fs::read_to_string(path).ok()?;
    // Only completed lines are authoritative, including when polled mid-write.
    let (lines, _) = log.rsplit_once('\n')?;
    parse_phase(lines.lines().next_back()?.trim_end_matches('\r')).map(str::to_owned)
}

fn run_package(options: &Options, foreground: bool, report: impl Fn(&str)) -> io::Result<ExitStatus> {
    let workspace = Workspace::new()?;
    let payload = workspace.unpack()?;
    let status_path = workspace.0.join("status.txt");
    let mut command = Command::new(payload);
    command.creation_flags(CREATE_NO_WINDOW).env("CALIX_SETUP_STATUS", &status_path);
    if foreground && !options.silent {
        command.arg("/S");
    }
    if !cfg!(feature = "preview") && foreground && !options.passive {
        command.arg("/R");
    }
    if !options.raw.is_empty() {
        command.raw_arg(&options.raw);
    }
    let result = watch_package(command.spawn()?, &status_path, report)?;
    #[cfg(feature = "preview")]
    if result.success() && !options.removing && !preview_launch::automatic(options) {
        // Passive deployments have no interactive session to wait for.
        preview_launch::finish();
    }
    Ok(result)
}

fn watch_package(mut installer: process::Child, status_path: &Path, report: impl Fn(&str)) -> io::Result<ExitStatus> {
    let mut previous = None;
    loop {
        if let Some(status) = installer.try_wait()? {
            if status.success() && phase(status_path).as_deref() != Some("complete") {
                return Err(io::Error::other("작업이 끝나기 전에 종료됐습니다."));
            }
            return Ok(status);
        }
        if let Some(current) = phase(status_path) {
            if previous.as_ref() != Some(&current) {
                report(&current);
                previous = Some(current);
            }
        }
        thread::sleep(Duration::from_millis(90));
    }
}

fn invalid_location() -> io::Error {
    io::Error::other("등록된 Calix 설치 위치를 확인할 수 없습니다.")
}

// Do not trust a directory passed in from the environment or command line.
fn installed_at(root: &Path) -> io::Result<()> {
    if !root.is_absolute() || root.parent().is_none() {
        return Err(invalid_location());
    }
    let mut value = [0u16; 32768];
    let mut bytes = std::mem::size_of_val(&value) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER, wide(REMOVE_KEY).as_ptr(), wide("InstallLocation").as_ptr(),
            RRF_RT_REG_SZ | RRF_SUBKEY_WOW6464KEY, std::ptr::null_mut(),
            value.as_mut_ptr().cast(), &mut bytes,
        )
    };
    if status != 0 { return Err(invalid_location()); }
    let end = value.iter().position(|&c| c == 0).ok_or_else(invalid_location)?;
    let name = String::from_utf16(&value[..end]).map_err(|_| invalid_location())?;
    let path = name.strip_prefix('"').and_then(|v| v.strip_suffix('"')).ok_or_else(invalid_location)?;
    let registered = Path::new(path);
    if !registered.is_absolute() || fs::canonicalize(registered)? != fs::canonicalize(root)? {
        return Err(invalid_location());
    }
    for file in ["uninstall.exe", WORKER] {
        let path = root.join(file);
        if !fs::symlink_metadata(&path)?.is_file() || fs::canonicalize(path)?.parent() != Some(fs::canonicalize(root)?.as_path()) {
            return Err(invalid_location());
        }
    }
    Ok(())
}

fn fingerprint(path: &Path) -> io::Result<[u8; 32]> {
    let mut input = File::open(path)?;
    let mut digest = Sha256::new();
    let mut buf = [0_u8; 65536];
    loop {
        let n = input.read(&mut buf)?;
        if n == 0 { return Ok(digest.finalize().into()); }
        digest.update(&buf[..n]);
    }
}

fn run_removal(report: impl Fn(&str)) -> io::Result<ExitStatus> {
    let root = env::var_os("CALIX_UNINSTALL_DIR").map(PathBuf::from).ok_or_else(invalid_location)?;
    installed_at(&root)?;
    let exe = env::current_exe()?;
    let temporary = exe.parent().ok_or_else(invalid_location)?;
    let payload = temporary.join(WORKER);
    if fs::canonicalize(temporary)? == fs::canonicalize(&root)?
        || !fs::symlink_metadata(&payload)?.is_file()
        || fingerprint(&exe)? != fingerprint(&root.join("uninstall.exe"))?
        || fingerprint(&payload)? != fingerprint(&root.join(WORKER))?
    {
        return Err(io::Error::other("제거 파일이 일치하지 않습니다. 제거 창을 다시 여세요."));
    }
    for name in APPLICATIONS {
        let binary = root.join(name);
        if binary.exists() && OpenOptions::new().write(true).open(binary).is_err() {
            return Err(io::Error::other("Calix를 종료한 뒤 다시 시도하세요."));
        }
    }
    let workspace = Workspace::new()?;
    let status_path = workspace.0.join("status.txt");
    // NSIS requires _?= to be the last raw, unquoted argument, including spaces.
    let mut target = OsString::from("_?=");
    target.push(&root);
    let process = Command::new(payload).arg("/S").arg("/P").raw_arg(target)
        .creation_flags(CREATE_NO_WINDOW).env("CALIX_SETUP_STATUS", &status_path)
        .env_remove("CALIX_UNINSTALL_DIR").spawn()?;
    let status = watch_package(process, &status_path, report)?;
    if status.success() && APPLICATIONS.iter().copied().chain(["uninstall.exe", WORKER])
        .any(|name| root.join(name).exists())
    {
        return Err(io::Error::other("일부 파일을 제거하지 못했습니다. Calix를 종료한 뒤 다시 시도하세요."));
    }
    Ok(status)
}

fn launch_removal(exe: &Path, options: &Options) -> io::Result<()> {
    let root = exe.parent().ok_or_else(invalid_location)?;
    installed_at(root)?;
    // The first process exits before removal to release the installed shell.
    let mut stage = Command::new(root.join(WORKER));
    stage.current_dir(env::temp_dir()).creation_flags(CREATE_NO_WINDOW)
        .env_remove("CALIX_SETUP_STATUS").env_remove("CALIX_UNINSTALL_DIR");
    if options.update {
        // Compatibility with installers that still wait for uninstall.exe.
        let mut target = OsString::from("_?=");
        target.push(root);
        let result = stage.args(["/S", "/P", "/UPDATE"]).raw_arg(target).status()?;
        if !result.success() || root.join(MAIN_EXE).exists() {
            return Err(io::Error::other("이전 버전 정리에 실패했습니다."));
        }
        fs::remove_file(root.join(WORKER))?;
    } else {
        stage.arg(if options.silent { "/S" } else { "/CALIX-UI" }).spawn()?;
    }
    Ok(())
}

fn check_origin(view: &tauri::WebviewWindow) -> Result<(), String> {
    let url = view.url().map_err(|_| "창 주소를 확인하지 못했습니다.")?;
    if view.label() == "main" && url.port().is_none() && url.username().is_empty()
        && url.password().is_none() && matches!(url.path(), "/" | "/index.html")
        && matches!((url.scheme(), url.host_str()), ("tauri", Some("localhost"))
            | ("http" | "https", Some("tauri.localhost")))
    { Ok(()) } else { Err("허용되지 않는 창입니다.".to_owned()) }
}

struct Setup {
    options: Options,
    stage: AtomicU8,
    exit_code: AtomicI32,
}

#[tauri::command]
fn setup_mode(setup: tauri::State<'_, Setup>) -> (&'static str, &'static str) {
    (if setup.options.removing { "remove" } else { "install" }, PRODUCT)
}

#[tauri::command]
async fn perform_setup(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<bool, String> {
    check_origin(&window)?;
    let setup = app.state::<Setup>();
    setup.stage.compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "이미 작업이 진행 중입니다.".to_owned())?;
    let handle = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let setup = handle.state::<Setup>();
        let report = |phase: &str| { let _ = handle.emit("setup-phase", phase); };
        if setup.options.removing {
            run_removal(report)
        } else {
            run_package(&setup.options, true, report)
        }
    })
    .await;
    let status = result.map_err(|_| "작업을 시작하지 못했습니다.".to_owned())
        .and_then(|result| result.map_err(|error| error.to_string()));
    let code = status.as_ref().ok().and_then(ExitStatus::code).unwrap_or(2);
    setup.exit_code.store(code, Ordering::Release);
    let successful = matches!(&status, Ok(value) if value.success());
    setup.stage.store(if setup.options.removing && !successful { 0 } else { 2 }, Ordering::Release);
    let status = status?;
    if status.success() {
        #[cfg(feature = "preview")]
        return Ok(preview_launch::automatic(&setup.options));
        #[cfg(not(feature = "preview"))]
        return Ok(false);
    } else if cfg!(feature = "preview") {
        let message = match code {
            10 => "Windows 10 이상 64비트 환경이 필요합니다.",
            11 => "Microsoft Edge WebView2 런타임을 설치한 후 다시 시도하세요.",
            12 => "설치 위치에 다른 파일이 있습니다. 해당 폴더를 확인하세요.",
            13 => "Calix와 열려 있는 문서 도구를 닫고 다시 시도하세요.",
            14 => "설치 공간과 폴더 쓰기 권한을 확인하세요.",
            15 => "Windows에 프로그램을 등록하지 못했습니다.",
            16 => "Calix 설치 경로를 확인할 수 없습니다.",
            _ => "설치 파일과 실행 중인 프로그램을 확인하세요.",
        };
        Err(format!("{message} (오류 {code})"))
    } else {
        Err(format!("Calix를 종료한 뒤 다시 시도하세요. (오류 {code})"))
    }
}

#[tauri::command]
async fn launch_installed(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<&'static str, String> {
    check_origin(&window)?;
    #[cfg(feature = "preview")]
    {
        let setup = app.state::<Setup>();
        if !preview_launch::automatic(&setup.options) || setup.exit_code.load(Ordering::Acquire) != 0 {
            return Err("설치 상태를 확인하세요.".into());
        }
        // The app handles legacy retirement after its own profile checks.
        setup.stage.compare_exchange(2, 3, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| "설치 상태를 확인하세요.")?;
        let result = tauri::async_runtime::spawn_blocking(move || {
            preview_launch::launch()?;
            Ok(preview_launch::finish())
        }).await.unwrap_or_else(|_| Err("Calix 실행 상태를 확인하지 못했습니다.".into()));
        setup.stage.store(if result.is_ok() { 4 } else { 2 }, Ordering::Release);
        result
    }
    #[cfg(not(feature = "preview"))]
    { let _ = app; Err("지원하지 않는 작업입니다.".into()) }
}

#[tauri::command]
fn close_setup(app: tauri::AppHandle) {
    let setup = app.state::<Setup>();
    if !matches!(setup.stage.load(Ordering::Acquire), 1 | 3) {
        app.exit(setup.exit_code.load(Ordering::Acquire));
    }
}

fn main() {
    #[cfg(feature = "preview")]
    preview_launch::reset_environment();
    #[cfg(feature = "preview")]
    if env::args_os().nth(1).is_some_and(|s| s == "/CALIX-HANDOFF-V1") {
        // This mode never enters either the installer or the 2.0 uninstaller.
        process::exit(if preview_launch::handoff().is_ok() { 0 } else { 17 });
    }
    let options = Options::read();
    let entry = env::current_exe().unwrap_or_default();
    let installed = entry.file_name().is_some_and(|n| n.eq_ignore_ascii_case("uninstall.exe"));
    let staged = installed && options.removing && env::var_os("CALIX_UNINSTALL_DIR").is_some();
    if installed && !staged {
        if let Err(error) = launch_removal(&entry, &options) {
            if !options.silent && !options.update { show_error(&error.to_string()); }
            process::exit(2);
        }
        return;
    }
    let removing = options.removing;
    if removing && !staged { process::exit(2); }
    let _running = match SetupLock::acquire() {
        Ok(Some(lock)) => lock,
        Ok(None) => {
            if !options.silent {
                show_error("Calix 설치 또는 제거 진행 중");
            }
            process::exit(1);
        }
        Err(_) => {
            if !options.silent {
                show_error("설치기를 시작하지 못했습니다.");
            }
            process::exit(1);
        }
    };

    if !removing && (options.silent || options.advanced) {
        let code = run_package(&options, false, |_| {}).map_or(2, |status| status.code().unwrap_or(2));
        process::exit(code);
    }

    let app = tauri::Builder::default()
        .manage(Setup { options, stage: AtomicU8::new(0), exit_code: AtomicI32::new(0) })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if matches!(window.state::<Setup>().stage.load(Ordering::Acquire), 1 | 3) {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![setup_mode, perform_setup, launch_installed, close_setup])
        .build(tauri::generate_context!());

    match app {
        Ok(app) => {
            if let Some(window) = app.get_webview_window("main") {
                if removing {
                    let _ = window.set_title(&format!("{PRODUCT} 제거"));
                }
            }
            app.run(|_, _| {});
        }
        Err(_) if removing => {
            // An installed machine may have had WebView2 removed separately.
            let confirm = unsafe { MessageBoxW(
                std::ptr::null_mut(),
                wide(&format!("{PRODUCT}를 제거할까요? 일정, 학습 기록과 설정은 이 PC에 보관합니다.")).as_ptr(),
                wide(&format!("{PRODUCT} 제거")).as_ptr(),
                0x124,
            ) };
            if confirm == 6 {
                match run_removal(|_| {}) {
                    Ok(status) if status.success() => {}
                    _ => { show_error("제거 실패. Calix를 종료한 뒤 다시 시도하세요."); process::exit(2); }
                }
            }
        }
        Err(_) => {
            // The main channel can install the runtime. An offline preview checks it.
            let options = Options::read();
            let result = run_package(&options, true, |_| {});
            match result {
                Ok(status) if status.success() => {
                    #[cfg(feature = "preview")]
                    if preview_launch::automatic(&options) {
                        match preview_launch::launch() {
                            Ok(()) => { preview_launch::finish(); }
                            Err(message) => show_error(&message),
                        }
                    }
                }
                _ => {
                    show_error("설치 실패. WebView2 런타임과 설치 파일을 확인하세요.");
                    process::exit(2);
                }
            }
        }
    }
}
