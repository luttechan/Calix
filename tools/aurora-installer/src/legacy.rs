//! Retire the registered 1.x launcher only after a verified 2.x install.
//! Never run an old uninstaller, close a process, follow a link, or delete a directory.
use super::{
    invalid_location, wide, RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY,
};
use std::{
    ffi::{c_void, OsString},
    fs::{self, File, OpenOptions},
    io, mem,
    os::windows::{
        ffi::{OsStrExt, OsStringExt},
        fs::{MetadataExt, OpenOptionsExt},
        io::AsRawHandle,
    },
    path::{Component, Path, PathBuf, Prefix},
    ptr,
};
use windows::{
    core::{Interface, PCWSTR},
    Win32::{
        Foundation::{GENERIC_READ, HANDLE},
        Storage::FileSystem::{
            FileDispositionInfo, GetFileInformationByHandle, GetFileVersionInfoSizeW,
            GetFileVersionInfoW, SetFileInformationByHandle, VerQueryValueW,
            BY_HANDLE_FILE_INFORMATION, DELETE, FILE_ATTRIBUTE_REPARSE_POINT,
            FILE_DISPOSITION_INFO, FILE_FLAG_OPEN_REPARSE_POINT, FILE_SHARE_READ,
        },
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
            COINIT_APARTMENTTHREADED, STGM_READ,
        },
        UI::Shell::{
            IShellItem, IShellLinkW, IStartMenuPinnedList, SHChangeNotify,
            SHCreateItemFromParsingName, ShellLink, StartMenuPin, SHCNE_DELETE, SHCNF_PATHW,
            SLGP_RAWPATH,
        },
    },
};

const KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Calix";
const PINS: &str = r"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar";

struct Legacy {
    exe: PathBuf,
    version: String,
}

fn read_value(name: &str) -> Option<String> {
    let mut buffer = vec![0u16; 32768];
    let mut size = mem::size_of_val(buffer.as_slice()) as u32;
    // SAFETY: owned UTF-16 buffers, size points to the capacity in bytes.
    let rc = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            wide(KEY).as_ptr(),
            wide(name).as_ptr(),
            RRF_RT_REG_SZ | RRF_SUBKEY_WOW6464KEY,
            ptr::null_mut(),
            buffer.as_mut_ptr().cast(),
            &mut size,
        )
    };
    let n = (size as usize).checked_div(2)?.checked_sub(1)?;
    if rc != 0 || n >= buffer.len() || buffer[n] != 0 || buffer[..n].contains(&0) {
        return None;
    }
    String::from_utf16(&buffer[..n]).ok()
}

fn valid_version(version: &str) -> bool {
    let (numbers, suffix) = version.split_once('-').unwrap_or((version, "stable"));
    let mut fields = numbers.split('.');
    let number = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    fields.next() == Some("1")
        && fields.next().is_some_and(number)
        && fields.next().is_some_and(number)
        && fields.next().is_none()
        && (suffix == "stable"
            || suffix.strip_prefix("beta.").is_some_and(number)
            || suffix.strip_prefix("rc.").is_some_and(number))
}

fn calix_name(name: &str, version: &str) -> bool {
    ["Calix", "Calix Aurora"]
        .into_iter()
        .any(|product| name == product || name == format!("{product} ({version})"))
}

fn unquote(value: &str) -> &str {
    value
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .unwrap_or(value)
}

fn registration(get: impl Fn(&str) -> Option<String>) -> Option<Legacy> {
    let version = get("DisplayVersion")?;
    if !valid_version(&version)
        || get("Publisher")? != "Lutein Studio"
        || !calix_name(&get("DisplayName")?, &version)
    {
        return None;
    }
    let location = get("InstallLocation")?;
    let root = Path::new(unquote(&location));
    if !root.is_absolute()
        || root.parent().is_none()
        || !matches!(root.components().next(),
        Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)))
        || root
            .components()
            .skip(2)
            .any(|part| !matches!(part, Component::Normal(_)))
        || root.to_str()?.get(2..)?.contains([':', '"'])
    {
        return None;
    }

    // Early installers used Calix.exe. Never accept a path or a different binary name.
    let icon = get("DisplayIcon")?;
    let icon = Path::new(unquote(icon.strip_suffix(",0").unwrap_or(&icon)));
    let main = get("MainBinaryName").unwrap_or_else(|| {
        icon.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    });
    if !["Calix.exe", "calix-desktop.exe"]
        .iter()
        .any(|n| main.eq_ignore_ascii_case(n))
    {
        return None;
    }
    let exe = root.join(main);
    if !same_path(icon, &exe)
        || !same_path(
            Path::new(unquote(&get("UninstallString")?)),
            &root.join("uninstall.exe"),
        )
    {
        return None;
    }
    Some(Legacy { exe, version })
}

fn same_path(a: &Path, b: &Path) -> bool {
    matches!((a.to_str(), b.to_str()), (Some(a),Some(b)) if a.eq_ignore_ascii_case(b))
}

fn normal_directory(dir: &Path) -> io::Result<()> {
    for path in dir.ancestors() {
        let info = fs::symlink_metadata(path)?;
        if !info.is_dir() || info.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0 {
            return Err(invalid_location());
        }
    }
    Ok(())
}

fn path16(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

// Query only bounded, read-only version resources. Never load code from 1.x.
fn is_matching_product(path: &Path, expected: &str) -> bool {
    let filename = path16(path);
    let file = PCWSTR(filename.as_ptr());
    // SAFETY: filename is NUL-terminated and the buffer below holds size bytes.
    let size = unsafe { GetFileVersionInfoSizeW(file, None) };
    if !(16..=1_048_576).contains(&size) {
        return false;
    }
    let mut block = vec![0u32; (size as usize).div_ceil(4)];
    let base = block.as_mut_ptr().cast::<c_void>();
    if unsafe { GetFileVersionInfoW(file, None, size, base) }.is_err() {
        return false;
    }
    let query = |key: &str, unit: usize| -> Option<&[u8]> {
        let mut location = ptr::null_mut();
        let mut len = 0u32;
        // SAFETY: base remains allocated, both outputs are checked against its bounds.
        if !unsafe { VerQueryValueW(base, PCWSTR(wide(key).as_ptr()), &mut location, &mut len) }
            .as_bool()
        {
            return None;
        }
        let offset = (location as usize).checked_sub(base as usize)?;
        let length = (len as usize).checked_mul(unit)?;
        if length == 0 || offset.checked_add(length)? > size as usize {
            return None;
        }
        Some(unsafe { std::slice::from_raw_parts(base.cast::<u8>().add(offset), length) })
    };
    let Some(pages) = query(r"\VarFileInfo\Translation", 1) else {
        return false;
    };
    pages.chunks_exact(4).take(16).any(|p| {
        let language = u16::from_le_bytes([p[0], p[1]]);
        let encoding = u16::from_le_bytes([p[2], p[3]]);
        let field = |name: &str| -> Option<String> {
            let bytes = query(
                &format!(r"\StringFileInfo\{language:04x}{encoding:04x}\{name}"),
                2,
            )?;
            let text: Vec<u16> = bytes
                .chunks_exact(2)
                .map(|a| u16::from_le_bytes([a[0], a[1]]))
                .collect();
            String::from_utf16(text.strip_suffix(&[0])?).ok()
        };
        field("CompanyName").as_deref() == Some("Lutein Studio")
            && field("ProductVersion").as_deref() == Some(expected)
            && field("ProductName").is_some_and(|name| calix_name(&name, expected))
    })
}

// Re-open with DELETE only after identification. A switch of path, file,
// content, or link count between verification and removal cancels the change.
#[derive(PartialEq, Debug)]
struct FileId {
    volume: u32,
    index: u64,
    size: u64,
    modified: u64,
}

fn opened(path: &Path, delete: bool) -> io::Result<(File, FileId)> {
    let file = OpenOptions::new()
        .read(true)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT.0)
        .share_mode(FILE_SHARE_READ.0)
        .access_mode(GENERIC_READ.0 | if delete { DELETE.0 } else { 0 })
        .open(path)?;
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    let handle = HANDLE(file.as_raw_handle());
    let mut destination = vec![0u16; 32768];
    // SAFETY: the file owns a live handle; both output buffers belong to this stack frame.
    unsafe { GetFileInformationByHandle(handle, &mut info) }?;
    let len = unsafe {
        windows::Win32::Storage::FileSystem::GetFinalPathNameByHandleW(
            handle,
            &mut destination,
            Default::default(),
        )
    } as usize;
    if len == 0 || len >= destination.len() {
        return Err(invalid_location());
    }
    let physical = String::from_utf16(&destination[..len]).map_err(|_| invalid_location())?;
    if !same_path(
        Path::new(
            physical
                .strip_prefix(r"\\?\")
                .ok_or_else(invalid_location)?,
        ),
        path,
    ) || !file.metadata()?.is_file()
        || info.nNumberOfLinks != 1
        || info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0
    {
        return Err(invalid_location());
    }
    let pair = |a: u32, b: u32| (u64::from(a) << 32) | u64::from(b);
    let id = FileId {
        volume: info.dwVolumeSerialNumber,
        index: pair(info.nFileIndexHigh, info.nFileIndexLow),
        size: pair(info.nFileSizeHigh, info.nFileSizeLow),
        modified: pair(
            info.ftLastWriteTime.dwHighDateTime,
            info.ftLastWriteTime.dwLowDateTime,
        ),
    };
    if id.index == 0 {
        return Err(invalid_location());
    }
    Ok((file, id))
}

fn identified_file(path: &Path, id: &FileId) -> io::Result<File> {
    let (file, actual) = opened(path, true)?;
    if id != &actual {
        return Err(invalid_location());
    }
    Ok(file)
}

fn retire(file: File) -> io::Result<()> {
    let change = FILE_DISPOSITION_INFO { DeleteFile: true };
    // SAFETY: applies to this one non-reparse file, never a path looked up after validation.
    unsafe {
        SetFileInformationByHandle(
            HANDLE(file.as_raw_handle()),
            FileDispositionInfo,
            (&change as *const FILE_DISPOSITION_INFO).cast(),
            mem::size_of_val(&change) as u32,
        )?;
    }
    Ok(())
}

struct Apartment;
impl Apartment {
    fn start() -> io::Result<Self> {
        // SAFETY: called on a fresh thread. Drop balances even S_FALSE on that thread.
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok() }?;
        Ok(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() }
    }
}

fn shortcut_target(link: &Path) -> io::Result<PathBuf> {
    let mut buf = vec![0u16; 32768];
    // SAFETY: this STA only reads the stored path. No Resolve, command, or icon extraction.
    unsafe {
        let shortcut: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        shortcut
            .cast::<IPersistFile>()?
            .Load(PCWSTR(path16(link).as_ptr()), STGM_READ)?;
        shortcut.GetPath(&mut buf, ptr::null_mut(), SLGP_RAWPATH.0 as u32)?;
    }
    let end = buf
        .iter()
        .position(|&n| n == 0)
        .ok_or_else(invalid_location)?;
    let target = PathBuf::from(OsString::from_wide(&buf[..end]));
    let mut parts = target.components();
    if let Some(Component::Normal(var)) = parts.next() {
        if var.eq_ignore_ascii_case("%LOCALAPPDATA%") {
            return Ok(dirs::data_local_dir()
                .ok_or_else(invalid_location)?
                .join(parts.as_path()));
        }
    }
    Ok(target)
}

fn unpin(link: &Path) -> io::Result<()> {
    // SAFETY: a checked .lnk in the current user's TaskBar folder, on this STA.
    unsafe {
        let item: IShellItem = SHCreateItemFromParsingName(PCWSTR(path16(link).as_ptr()), None)?;
        let pins: IStartMenuPinnedList =
            CoCreateInstance(&StartMenuPin, None, CLSCTX_INPROC_SERVER)?;
        pins.RemoveFromList(&item)?;
    }
    Ok(())
}

fn clear_pins(
    exe: &Path,
    folder: &Path,
    mut remove: impl FnMut(&Path) -> io::Result<()>,
) -> io::Result<()> {
    if !folder.try_exists()? {
        return Ok(());
    }
    normal_directory(folder)?;
    for entry in fs::read_dir(folder)? {
        let link = entry?.path();
        if !link
            .extension()
            .is_some_and(|x| x.eq_ignore_ascii_case("lnk"))
        {
            continue;
        }
        let Ok((guard, id)) = opened(&link, false) else {
            continue;
        };
        if id.size > 1_048_576 || !shortcut_target(&link).is_ok_and(|t| same_path(&t, exe)) {
            continue;
        }
        drop(guard);
        remove(&link)?;
        // Some shells remove the original shortcut themselves.
        if link.try_exists()? {
            retire(identified_file(&link, &id)?)?;
        }
    }
    Ok(())
}

fn cleanup(
    old: &Legacy,
    new_exe: &Path,
    pins: &Path,
    verify: impl FnOnce(&Path, &str) -> bool,
    remove: impl FnMut(&Path) -> io::Result<()>,
) -> io::Result<bool> {
    let root = old.exe.parent().ok_or_else(invalid_location)?;
    if same_path(root, new_exe.parent().ok_or_else(invalid_location)?) || !old.exe.try_exists()? {
        return Ok(false);
    }
    normal_directory(root)?;
    let (guard, id) = opened(&old.exe, false)?;
    if !verify(&old.exe, &old.version) {
        return Ok(false);
    }
    drop(guard);
    // An open 1.x program that does not share DELETE stops us before touching pins.
    let owned = identified_file(&old.exe, &id)?;
    clear_pins(&old.exe, pins, remove)?;
    retire(owned)?;
    Ok(true)
}

pub fn run(new_exe: &Path) -> io::Result<bool> {
    let Some(old) = registration(read_value) else {
        return Ok(false);
    };
    let pins = dirs::data_dir().ok_or_else(invalid_location)?.join(PINS);
    let _com = Apartment::start()?;
    let changed = cleanup(&old, new_exe, &pins, is_matching_product, unpin)?;
    if changed {
        // SAFETY: both paths are UTF-16 strings valid for the duration of SHChangeNotify.
        unsafe {
            SHChangeNotify(
                SHCNE_DELETE,
                SHCNF_PATHW,
                Some(path16(&old.exe).as_ptr().cast()),
                None,
            );
            SHChangeNotify(
                windows::Win32::UI::Shell::SHCNE_UPDATEDIR,
                SHCNF_PATHW,
                Some(path16(&pins).as_ptr().cast()),
                None,
            );
        }
    }
    Ok(changed)
}

#[cfg(test)]
#[path = "legacy_tests.rs"]
mod tests;
