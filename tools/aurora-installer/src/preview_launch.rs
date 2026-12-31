//! A preview install is complete only after the verified main UI has opened.
//! Keep the copy and launch stages separate so retry never reinstalls files.
use super::{fingerprint, installed_at, invalid_location, wide, Options, MAIN_EXE, PRODUCT};
use std::{
    collections::hash_map::RandomState,
    env,
    ffi::c_void,
    fs,
    hash::{BuildHasher, Hasher},
    io,
    os::windows::{fs::MetadataExt, io::{AsRawHandle, FromRawHandle, OwnedHandle}},
    path::{Path, PathBuf},
    process::Command,
    time::{Duration, Instant},
};

const CHANNEL: &str = "io.github.luttechan.calix.aurorapreview";
const TARGET: &str = "Calix Aurora 2.0";
const BETA_FOLDER: &str = "Calix Aurora 2.0 Beta";

#[link(name = "kernel32")]
extern "system" {
    fn CreateEventW(attrs: *const c_void, manual: i32, initial: i32, name: *const u16) -> *mut c_void;
    fn WaitForSingleObject(handle: *mut c_void, millis: u32) -> u32;
}

pub fn automatic(options: &Options) -> bool {
    // The installed updater invokes /P /UPDATE. A plain passive install,
    // a deployment or removal must not open a user session.
    PRODUCT == TARGET && should_open(options)
}

fn should_open(options: &Options) -> bool {
    !options.removing && !options.silent && !options.advanced && (!options.passive || options.update)
}

// An update initiated inside a preview can inherit its isolated WebView and
// profile environment. Start setup and the new copy in normal Windows folders.
pub fn reset_environment() {
    if let Some(path) = dirs::data_local_dir() { env::set_var("LOCALAPPDATA", path); }
    if let Some(path) = dirs::data_dir() { env::set_var("APPDATA", path); }
    for name in ["WEBVIEW2_USER_DATA_FOLDER", "CALIX_PREVIEW_ROOT", "CALIX_V1_LOCAL", "CALIX_V1_ROAMING"] {
        env::remove_var(name);
    }
}

fn check_path(path: &Path, dir: bool) -> io::Result<()> {
    let meta = fs::symlink_metadata(path)?;
    if meta.file_attributes() & 0x400 != 0 || (if dir { !meta.is_dir() } else { !meta.is_file() }) {
        return Err(invalid_location());
    }
    Ok(())
}

fn verified_exe() -> io::Result<PathBuf> {
    let programs = dirs::data_local_dir().ok_or_else(invalid_location)?.join("Programs");
    check_path(&programs, true)?;
    let root = [programs.join(PRODUCT), programs.join(BETA_FOLDER)].into_iter()
        .find(|path| check_path(path, true).is_ok() && installed_at(path).is_ok())
        .ok_or_else(invalid_location)?;
    let marker = root.join("aurora-preview.id");
    check_path(&marker, false)?;
    if PRODUCT != TARGET || fs::metadata(&marker)?.len() != CHANNEL.len() as u64 ||
        fs::read_to_string(marker)? != CHANNEL { return Err(invalid_location()); }
    let exe = root.join(MAIN_EXE);
    check_path(&exe, false)?;
    let expected = option_env!("CALIX_PREVIEW_SHA256").ok_or_else(invalid_location)?;
    let digest: String = fingerprint(&exe)?.iter().map(|b| format!("{b:02x}")).collect();
    if digest != expected { return Err(invalid_location()); }
    Ok(exe)
}

// Opening a new window is not proof of a successful data migration.
pub fn finish() -> &'static str {
    if PRODUCT != TARGET || verified_exe().is_ok() { "none" } else { "unverified" }
}

fn check_handoff(base: &Path, legacy: &Path, proof: &str) -> io::Result<()> {
    check_path(base, true)?;
    let marker = match fs::read_to_string(base.join("profile-v2")) {
        Ok(value) => value,
        Err(e) if e.kind() == io::ErrorKind::NotFound => String::new(),
        Err(e) => return Err(e),
    };
    if legacy.try_exists()? {
        check_path(legacy, true)?;
        for entry in fs::read_dir(legacy)? {
            let name = entry?.file_name().to_string_lossy().to_lowercase();
            if name.ends_with(".db") || matches!(name.as_str(),
                "app-lock.json" | "account-active" | "settings.json") {
                return Err(invalid_location());
            }
        }
    }
    if proof == "empty" && (marker.is_empty() || marker == "fresh") { return Ok(()); }
    let (mode, id) = proof.split_once(':').ok_or_else(invalid_location)?;
    if proof != marker || !matches!(mode, "copy" | "local") || id.len() != 32
        || !id.bytes().all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
    { return Err(invalid_location()); }
    let root = base.join("imports").join(id);
    check_path(&base.join("imports"), true)?;
    check_path(&root, true)?;
    for file in ["verified", "view-profiles-v1"] {
        check_path(&root.join(file), false)?;
        if fs::read_to_string(root.join(file))? != id { return Err(invalid_location()); }
    }
    check_path(&root.join("recovery-1.x"), true)?;
    check_path(&root.join("recovery-1.x/manifest.json"), false)?;
    check_path(&root.join("Roaming/LutteLaurent/Calix"), true)?;
    if root.join("cleanup-pending").try_exists()? { return Err(invalid_location()); }
    Ok(())
}

pub fn handoff() -> io::Result<()> {
    use std::io::Read;
    if PRODUCT != TARGET || env::args_os().count() != 2 { return Err(invalid_location()); }
    let exe = verified_exe()?;
    if env::current_exe()? != exe.with_file_name("uninstall.exe") { return Err(invalid_location()); }
    let mut proof = String::new();
    io::stdin().take(64).read_to_string(&mut proof)?;
    let base = dirs::data_local_dir().ok_or_else(invalid_location)?.join("LutteLaurent/Calix-2-Local");
    let legacy = dirs::data_dir().ok_or_else(invalid_location)?.join("LutteLaurent/Calix");
    check_handoff(&base, &legacy, &proof)?;
    if !super::legacy::run(&exe)? { return Err(invalid_location()); }
    Ok(())
}

fn signal() -> io::Result<(String, OwnedHandle)> {
    let random = || RandomState::new().build_hasher().finish();
    let nonce = format!("{:016x}{:016x}", random(), random());
    let name = wide(&format!(r"Local\Calix.Aurora.Ready.{nonce}"));
    // SAFETY: name is NUL-terminated and is valid throughout the system call.
    let event = unsafe { CreateEventW(std::ptr::null(), 1, 0, name.as_ptr()) };
    if event.is_null() { return Err(io::Error::last_os_error()); }
    // SAFETY: CreateEventW returned a valid, uniquely owned handle.
    Ok((nonce, unsafe { OwnedHandle::from_raw_handle(event) }))
}

pub fn launch() -> Result<(), String> {
    let exe = verified_exe().map_err(|_| "설치한 Calix 실행 파일을 확인하지 못했습니다.")?;
    let (nonce, event) = signal().map_err(|_| "Calix 실행 상태를 확인하지 못했습니다.")?;
    let mut process = Command::new(&exe)
        .arg(format!("--calix-installed={nonce}"))
        .current_dir(exe.parent().ok_or("설치 경로를 확인하세요.")?)
        .spawn().map_err(|_| "Calix를 열지 못했습니다. 다시 시도하세요.")?;
    let start = Instant::now();
    let mut forwarded = false;
    loop {
        // SAFETY: 'event' owns this live event throughout the wait.
        match unsafe { WaitForSingleObject(event.as_raw_handle(), 125) } {
            0 => return Ok(()),
            258 => {}
            _ => return Err("Calix 실행 상태를 확인하지 못했습니다.".into()),
        }
        if !forwarded {
            if let Ok(Some(status)) = process.try_wait() {
                if !status.success() { return Err("Calix 시작 중 오류가 발생했습니다.".into()); }
                // A second launch forwards the request to the first window.
                forwarded = true;
            }
        }
        if start.elapsed() > Duration::from_secs(30) {
            return Err("시작이 지연되고 있습니다. Calix 창을 확인하세요.".into());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn visible_install_and_app_update_only() {
        for (args, expected) in [
            ("", true), ("/P /UPDATE", true), ("/update", true),
            ("/P", false), ("/S", false), ("/OPTIONS", false),
            ("/UNINSTALL", false), ("/S /P /UPDATE", false),
            ("/P /UPDATE /UNINSTALL", false), ("/p /D=C:\\dir /UPDATE", false),
        ] {
            let options = Options::parse(Default::default(), args.split_whitespace().map(Into::into));
            assert_eq!(should_open(&options), expected, "{args}");
        }
    }

    #[test]
    fn qa_setup_cannot_retire_a_launcher() {
        if PRODUCT != TARGET {
            assert_eq!(finish(), "none");
        }
    }

    #[test]
    fn handoff_is_blocked_until_profile_and_recovery_are_present() {
        let root = env::temp_dir().join(format!("calix-proof-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let legacy = root.join("old");
        fs::create_dir(&legacy).unwrap();
        assert!(check_handoff(&root,&legacy,"empty").is_ok());
        fs::write(legacy.join("learning.db"),b"records").unwrap();
        assert!(check_handoff(&root,&legacy,"empty").is_err());
        fs::remove_file(legacy.join("learning.db")).unwrap();
        let id = "a6".repeat(16);
        let proof = format!("copy:{id}");
        fs::write(root.join("profile-v2"), &proof).unwrap();
        assert!(check_handoff(&root,&legacy,"empty").is_err());
        let copy = root.join("imports").join(&id);
        fs::create_dir_all(copy.join("Roaming/LutteLaurent/Calix")).unwrap();
        fs::create_dir(copy.join("recovery-1.x")).unwrap();
        for marker in ["verified", "view-profiles-v1"] { fs::write(copy.join(marker), &id).unwrap(); }
        assert!(check_handoff(&root,&legacy,&proof).is_err());
        fs::write(copy.join("recovery-1.x/manifest.json"), b"test").unwrap();
        assert!(check_handoff(&root,&legacy,&proof).is_ok());
        fs::write(copy.join("cleanup-pending"), b"1").unwrap();
        assert!(check_handoff(&root,&legacy,&proof).is_err());
    }

    #[test]
    fn signal_starts_unset_and_is_not_shared() {
        let (first, event) = signal().unwrap();
        let (second, _other) = signal().unwrap();
        assert_ne!(first, second);
        assert_eq!(first.len(), 32);
        assert_eq!(unsafe { WaitForSingleObject(event.as_raw_handle(), 0) }, 258);
    }
}
