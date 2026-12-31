use super::*;

#[test]
fn package_handoff_keeps_personal_files_and_other_apps() {
    let _apartment = Apartment::start().unwrap();
    for retired in [false, true] {
        let (old, current, pins) = fixture("handoff");
        let root = old.exe.parent().unwrap();
        if retired { fs::remove_file(&old.exe).unwrap(); }
        let real = std::env::var_os("CALIX_TEST_V1_COMPONENTS").map(PathBuf::from);
        for name in ["calix-engine.exe","Calix-Interpreter.exe","uninstall.exe","calix-desktop.exe"] {
            if retired && name == "calix-desktop.exe" { continue; }
            if let Some(ref original) = real {
                fs::copy(original.join(name), root.join(name)).unwrap();
            } else {
                fs::write(root.join(name), b"MZ").unwrap();
            }
        }
        let inventory = include_str!("legacy_payload.txt");
        for name in inventory.lines().filter(|s| !s.is_empty()) {
            assert!(name.starts_with("_internal/") && !name.contains("..") && !name.contains(':'));
            let path = root.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, b"runtime").unwrap();
        }
        fs::write(root.join("_internal/mine.pdf"), b"file").unwrap();
        fs::write(root.join("notes.md"), b"notes").unwrap();
        fs::write(root.join("calix-remove-core.exe"), b"MZ").unwrap();
        fs::write(root.join("calix-orchard.zip"), b"PK").unwrap();
        let start = current.with_file_name("Start");
        fs::create_dir(&start).unwrap();
        link(&old.exe, &pins.join("1.x.lnk"));
        link(&root.join("Calix-Interpreter.exe"), &start.join("reader.lnk"));
        link(&current, &start.join("Aurora.lnk"));
        let remove = || remove_package(&old, &current, &pins, std::slice::from_ref(&start),
            inventory, |p,v| real.is_none() || is_matching_product(p,v), |_| Ok(()));
        let busy = OpenOptions::new().read(true).share_mode(FILE_SHARE_READ.0)
            .open(root.join("Calix-Interpreter.exe")).unwrap();
        assert!(remove().is_err());
        assert!(pins.join("1.x.lnk").exists() && root.join("calix-engine.exe").exists());
        drop(busy);
        remove().unwrap();
        assert!(!pins.join("1.x.lnk").exists() && !start.join("reader.lnk").exists());
        assert!(!old.exe.exists() && !root.join("calix-engine.exe").exists());
        assert!(inventory.lines().filter(|s| !s.is_empty()).all(|name| !root.join(name).exists()));
        assert!(!root.join("uninstall.exe").exists() && !root.join("calix-remove-core.exe").exists());
        assert_eq!(fs::read(root.join("notes.md")).unwrap(), b"notes");
        assert_eq!(fs::read(root.join("_internal/mine.pdf")).unwrap(), b"file");
        assert!(current.is_file() && start.join("Aurora.lnk").is_file());
    }
}

#[test]
fn rejects_unknown_installations_and_escaped_inventory_before_any_removal() {
    let (old, current, _) = fixture("unknown");
    assert!(package_files(&old,&current,"",|_,_| false).is_err());
    for entry in ["_internal/../notes.md","notes.md","_internal/C:/file","_internal/..\\x"] {
        assert!(package_files(&old,&current,entry,|_,_| true).is_err());
    }
    assert!(old.exe.is_file() && current.is_file());
}
use std::time::{SystemTime, UNIX_EPOCH};

fn test_root(name: &str) -> PathBuf {
    let serial = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let root = std::env::temp_dir().join(format!("Calix-test-{name}-{serial}"));
    fs::create_dir(&root).unwrap();
    root
}

fn fixture(name: &str) -> (Legacy, PathBuf, PathBuf) {
    let path = test_root(name);
    let current = path.join("Current").join("Calix.exe");
    let exe = path.join("Previous").join("calix-desktop.exe");
    let pins = path.join("TaskBar");
    for folder in [current.parent().unwrap(), exe.parent().unwrap(), &pins] {
        fs::create_dir(folder).unwrap();
    }
    fs::write(&current, b"app-2").unwrap();
    fs::write(&exe, b"app-1").unwrap();
    (
        Legacy {
            exe,
            version: "1.10.7".into(),
        },
        current,
        pins,
    )
}

fn link(target: &Path, path: &Path) {
    // SAFETY: these links exist only in the temporary directory. No system pin is created.
    unsafe {
        let shortcut: IShellLinkW =
            CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
        shortcut.SetPath(PCWSTR(path16(target).as_ptr())).unwrap();
        shortcut
            .cast::<IPersistFile>()
            .unwrap()
            .Save(PCWSTR(path16(path).as_ptr()), true)
            .unwrap();
    }
}

#[test]
fn registration_checks_all_identities_and_never_accepts_a_supplied_path_as_binary_name() {
    let parse = |field: &str, value: &str| {
        registration(|key| {
            if key == field {
                return Some(value.to_owned());
            }
            Some(
                match key {
                    "DisplayVersion" => "1.10.7",
                    "DisplayName" => "Calix (1.10.7)",
                    "Publisher" => "Lutein Studio",
                    "MainBinaryName" => "calix-desktop.exe",
                    "InstallLocation" => r#""C:\Apps\Calix""#,
                    "DisplayIcon" => r#""C:\Apps\Calix\calix-desktop.exe""#,
                    "UninstallString" => r#""C:\Apps\Calix\uninstall.exe""#,
                    _ => return None,
                }
                .to_owned(),
            )
        })
    };
    assert!(parse("", "").is_some());
    for (field, value) in [
        ("Publisher", "Different publisher"),
        ("DisplayVersion", "2.0.0"),
        ("DisplayName", "Calix Interpreter"),
        ("DisplayVersion", "1.10.6"),
        ("InstallLocation", r"C:\"),
        ("InstallLocation", r"..\Calix"),
        ("InstallLocation", r"\\server\Calix"),
        ("MainBinaryName", r"..\calix-desktop.exe"),
        ("MainBinaryName", "calix-engine.exe"),
        ("MainBinaryName", "Calix-Interpreter.exe"),
        ("DisplayIcon", r"C:\Apps\Personal\calix-desktop.exe"),
        ("UninstallString", "uninstall.exe"),
    ] {
        assert!(parse(field, value).is_none(), "{field}: {value}");
    }
    assert!(valid_version("1.10.5-beta.4"));
    assert!(!valid_version("10.0.1"));
    assert!(!valid_version("1.0.foo"));
}

fn try_cleanup(
    old: &Legacy, current: &Path, pins: &Path,
    verify: impl Fn(&Path, &str) -> bool,
    remove: impl FnMut(&Path) -> io::Result<()>,
) -> io::Result<()> {
    remove_package(old, current, pins, &[], "", verify, remove)
}

#[test]
fn renamed_pin_matches_by_target_and_preserves_new_interpreter() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("valid");
    let sibling = current.with_file_name("Calix-Interpreter.exe");
    fs::write(&sibling, b"reader").unwrap();
    let profile = old.exe.with_file_name("record.db");
    fs::write(&profile, b"my record").unwrap();
    let stale_name = pins.join("Calix (1.7.3).lnk");
    let misleading = pins.join("Calix (1.10.7).lnk");
    let other = pins.join("Interpreter.lnk");
    link(&old.exe, &stale_name);
    link(&current, &misleading);
    link(&sibling, &other);
    fs::write(pins.join("broken.lnk"), b"not a link").unwrap();
    let mut removed = vec![];
    try_cleanup(
        &old,
        &current,
        &pins,
        |_, _| true,
        |p| {
            removed.push(p.to_owned());
            Ok(())
        }
    )
    .unwrap();
    assert_eq!(removed, [stale_name.clone()]);
    assert!(!old.exe.exists() && !stale_name.exists());
    assert!(misleading.is_file() && other.is_file() && sibling.is_file());
    assert_eq!(fs::read(profile).unwrap(), b"my record");
    assert_eq!(fs::read(&current).unwrap(), b"app-2");
    assert!(try_cleanup(&old, &current, &pins, |_, _| panic!(), |_| panic!()).is_err());
}

#[test]
fn wrong_product_same_folder_and_hard_links_cannot_be_retired() {
    let (old, current, pins) = fixture("protection");
    assert!(try_cleanup(&old, &current, &pins, is_matching_product, |_| panic!()).is_err());
    assert!(try_cleanup(
        &old,
        &old.exe.with_file_name("Calix.exe"),
        &pins,
        |_, _| panic!(),
        |_| panic!()
    )
    .is_err());
    let alias = old.exe.with_file_name("linked.exe");
    fs::hard_link(&old.exe, &alias).unwrap();
    assert!(try_cleanup(&old, &current, &pins, |_, _| true, |_| panic!()).is_err());
    assert_eq!(fs::read(&old.exe).unwrap(), b"app-1");
}

#[test]
fn locked_executable_keeps_pins_and_the_package_until_retry() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("sharing");
    let pin = pins.join("renamed.lnk");
    link(&old.exe, &pin);
    let guard = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ.0)
        .open(&old.exe)
        .unwrap();
    assert!(try_cleanup(&old, &current, &pins, |_, _| true, |_| panic!()).is_err());
    assert!(pin.exists() && old.exe.exists());
    drop(guard);
    assert!(try_cleanup(
        &old,
        &current,
        &pins,
        |_, _| true,
        |_| Err(io::Error::other("test failure"))
    )
    .is_err());
    assert!(pin.exists() && old.exe.exists());
    try_cleanup(&old, &current, &pins, |_, _| true, |_| Ok(())).unwrap();
    assert!(current.exists());
}

#[test]
fn changed_target_is_never_deleted_after_a_shell_notification() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("replacement");
    let pin = pins.join("old.lnk");
    link(&old.exe, &pin);
    let result = try_cleanup(
        &old,
        &current,
        &pins,
        |_, _| true,
        |file| {
            fs::rename(file, pins.join("saved")).unwrap();
            link(&current, file);
            Ok(())
        },
    );
    assert!(result.is_err());
    assert!(same_path(&shortcut_target(&pin).unwrap(), &current));
    assert!(old.exe.exists() && current.exists());
}

#[test]
fn only_read_optional_existing_pin_for_comparison() {
    // No mutation, no interaction with pinned items unless a link is supplied explicitly.
    let Some(pin) = std::env::var_os("CALIX_TEST_READ_PIN") else {
        return;
    };
    let _sta = Apartment::start().unwrap();
    let registered = registration(read_value).expect("not an eligible registered Calix 1.x");
    normal_directory(registered.exe.parent().unwrap()).unwrap();
    let _guard = opened(&registered.exe, false).unwrap();
    assert!(is_matching_product(&registered.exe, &registered.version));
    let target = shortcut_target(Path::new(&pin)).unwrap();
    assert!(same_path(&target, &registered.exe));
}

#[test]
fn windows_version_resources_must_match_before_deletion() {
    // An optional version-resource-only executable exercises the real Windows reader.
    // The fixture is only read, never launched, linked into the shell or removed.
    assert!(!is_matching_product(
        &std::env::current_exe().unwrap(),
        "1.10.7"
    ));
    if let Some(fixture) = std::env::var_os("CALIX_TEST_V1_VERSION_RESOURCE") {
        let path = PathBuf::from(fixture);
        let _guard = opened(&path, false).unwrap();
        assert!(is_matching_product(&path, "1.10.7"));
        assert!(!is_matching_product(&path, "1.10.6"));
    }
}
