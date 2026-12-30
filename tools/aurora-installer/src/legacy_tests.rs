use super::*;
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

#[test]
fn renamed_pin_matches_by_target_not_title_and_only_the_old_launcher_is_retired() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("valid");
    let sibling = old.exe.with_file_name("Calix-Interpreter.exe");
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
    assert!(cleanup(
        &old,
        &current,
        &pins,
        |_, _| true,
        |p| {
            removed.push(p.to_owned());
            Ok(())
        }
    )
    .unwrap());
    assert_eq!(removed, [stale_name.clone()]);
    assert!(!old.exe.exists() && !stale_name.exists());
    assert!(misleading.is_file() && other.is_file() && sibling.is_file());
    assert_eq!(fs::read(profile).unwrap(), b"my record");
    assert_eq!(fs::read(&current).unwrap(), b"app-2");
    assert!(!cleanup(&old, &current, &pins, |_, _| panic!(), |_| panic!()).unwrap());
}

#[test]
fn wrong_product_same_folder_and_hard_links_cannot_be_retired() {
    let (old, current, pins) = fixture("protection");
    assert!(!cleanup(&old, &current, &pins, is_matching_product, |_| panic!()).unwrap());
    assert!(!cleanup(
        &old,
        &old.exe.with_file_name("Calix.exe"),
        &pins,
        |_, _| panic!(),
        |_| panic!()
    )
    .unwrap());
    let alias = old.exe.with_file_name("linked.exe");
    fs::hard_link(&old.exe, &alias).unwrap();
    assert!(cleanup(&old, &current, &pins, |_, _| true, |_| panic!()).is_err());
    assert_eq!(fs::read(&old.exe).unwrap(), b"app-1");
}

#[test]
fn locked_executable_does_not_change_pins_and_retry_only_retires_that_executable() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("sharing");
    let pin = pins.join("renamed.lnk");
    link(&old.exe, &pin);
    let guard = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ.0)
        .open(&old.exe)
        .unwrap();
    assert!(cleanup(&old, &current, &pins, |_, _| true, |_| panic!()).is_err());
    assert!(pin.exists() && old.exe.exists());
    drop(guard);
    assert!(cleanup(
        &old,
        &current,
        &pins,
        |_, _| true,
        |_| Err(io::Error::other("test failure"))
    )
    .is_err());
    assert!(pin.exists() && old.exe.exists());
    assert!(cleanup(&old, &current, &pins, |_, _| true, |_| Ok(())).unwrap());
    assert!(current.exists());
}

#[test]
fn changed_target_is_never_deleted_after_a_shell_notification() {
    let _apartment = Apartment::start().unwrap();
    let (old, current, pins) = fixture("replacement");
    let pin = pins.join("old.lnk");
    link(&old.exe, &pin);
    let result = cleanup(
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
