//! Read-only capability for the active collection's flat media directory.
//! No absolute paths, links, alternate streams or HTML/JS content.
use percent_encoding::percent_decode_str;
use std::{
    fs::{self, OpenOptions},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::RwLock,
};
use tauri::http::{Request, Response};

#[derive(Clone)]
pub struct Permission {
    pub token: String,
    pub folder: PathBuf,
    pub backup: PathBuf,
}

#[derive(Default)]
pub struct Media(pub RwLock<Option<Permission>>);

const LIMIT: u64 = 128 * 1024 * 1024;

fn regular(md: &fs::Metadata, directory: bool) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if md.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    if directory {
        md.is_dir()
    } else {
        md.is_file()
    }
}

fn content_type(file: &str) -> Option<&'static str> {
    let ext = Path::new(file).extension()?.to_str()?.to_ascii_lowercase();
    Some(match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" | "apng" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "mp3" => "audio/mpeg",
        "m4a" => "audio/mp4",
        "opus" | "oga" | "ogg" => "audio/ogg",
        "aac" => "audio/aac",
        "wav" => "audio/wav",
        "flac" => "audio/flac",
        "weba" => "audio/webm",
        "webm" => "video/webm",
        "ogv" => "video/ogg",
        "mp4" | "m4v" => "video/mp4",
        "mov" => "video/quicktime",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "css" => "text/css",
        "json" if file == "_kanjilist.json" => "application/json",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        _ => return None,
    })
}

fn filename<'a>(token: &str, url: &'a str) -> Option<std::borrow::Cow<'a, str>> {
    let (key, raw) = url.strip_prefix('/')?.split_once('/')?;
    let name = percent_decode_str(raw).decode_utf8().ok()?;
    if key != token
        || token.is_empty()
        || name.is_empty()
        || name.len() > 1020
        || name.ends_with([' ', '.'])
        || name
            .chars()
            .any(|x| x.is_control() || r#"/\<>:"|?*"#.contains(x))
    {
        return None;
    }
    if Path::new(name.as_ref()).file_name()?.to_str()? != name {
        return None;
    }
    let device = name.split('.').next()?.trim().to_ascii_uppercase();
    if matches!(
        device.as_str(),
        "CON" | "AUX" | "NUL" | "PRN" | "CONIN$" | "CONOUT$"
    ) || ((device.starts_with("COM") || device.starts_with("LPT"))
        && device[3..].chars().count() == 1
        && device[3..].starts_with([
            '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '¹', '²', '³',
        ]))
    {
        return None;
    }
    content_type(&name)?;
    Some(name)
}

fn byte_range(header: Option<&str>, size: u64) -> Option<(u64, u64)> {
    if size == 0 || size > LIMIT {
        return None;
    }
    let end = size - 1;
    let Some(range) = header else {
        return Some((0, end));
    };
    let (a, b) = range.strip_prefix("bytes=")?.split_once('-')?;
    if a.is_empty() {
        let tail = b.parse::<u64>().ok()?;
        return (tail > 0).then_some((size.saturating_sub(tail), end));
    }
    let first = a.parse::<u64>().ok()?;
    let last = if b.is_empty() {
        end
    } else {
        b.parse::<u64>().ok()?.min(end)
    };
    (first <= last).then_some((first, last))
}

pub fn respond(
    permission: Option<Permission>,
    request: &Request<Vec<u8>>,
) -> Option<Response<Vec<u8>>> {
    let permission = permission?;
    if !matches!(request.method().as_str(), "GET" | "HEAD") {
        return None;
    }
    let name = filename(&permission.token, request.uri().path())?;
    let folder = permission.folder;
    if !regular(&fs::symlink_metadata(&folder).ok()?, true)
        || !regular(&fs::symlink_metadata(folder.parent()?).ok()?, true)
    {
        return None;
    }
    let path = folder.join(name.as_ref());
    if !regular(&fs::symlink_metadata(&path).ok()?, false) {
        return None;
    }
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x00200000);
    }
    let file = options.open(&path).ok()?;
    let md = file.metadata().ok()?;
    if !regular(&md, false) {
        return None;
    }
    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::Storage::FileSystem::{
            GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
        };
        let mut info: BY_HANDLE_FILE_INFORMATION = unsafe { std::mem::zeroed() };
        if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut info) } == 0
            || info.nNumberOfLinks != 1
        {
            return None;
        }
    }
    stream(request, &name, md.len(), file)
}

fn stream(
    request: &Request<Vec<u8>>,
    name: &str,
    size: u64,
    mut file: impl Read + Seek,
) -> Option<Response<Vec<u8>>> {
    let range = request.headers().get("range").and_then(|x| x.to_str().ok());
    let Some((start, end)) = byte_range(range, size) else {
        return Response::builder()
            .status(416)
            .header("Content-Range", format!("bytes */{size}"))
            .body(vec![])
            .ok();
    };
    let len = end - start + 1;
    let mut response = Response::builder()
        .header("Content-Type", content_type(name)?)
        .header("Content-Length", len)
        .header("Accept-Ranges", "bytes")
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff")
        .header(
            "Content-Security-Policy",
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        )
        .header("Access-Control-Allow-Origin", "*");
    if range.is_some() {
        response = response
            .status(206)
            .header("Content-Range", format!("bytes {start}-{end}/{size}"));
    }
    let mut data = Vec::new();
    if request.method() != "HEAD" {
        file.seek(SeekFrom::Start(start)).ok()?;
        data.try_reserve_exact(len as usize).ok()?;
        file.take(len).read_to_end(&mut data).ok()?;
        if data.len() != len as usize {
            return None;
        }
    }
    response.body(data).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_media_only() {
        assert_eq!(
            filename("k", "/k/%EC%8B%9C%ED%97%98%20%23.OGG").as_deref(),
            Some("시험 #.OGG")
        );
        for uri in [
            "/k/..%2Fz.jpg",
            "/k/x%5cy.png",
            "/stale/1.jpg",
            "/k/1.exe",
            "/k/file:abc.png",
            "/k/%00.png",
            "/k/AUX.jpg",
            "/k/lpt1.png",
            "/k/a.js",
            "/k/file.html",
            "/k/config.json",
            "/k/x.png.",
        ] {
            assert!(filename("k", uri).is_none(), "{uri}");
        }
    }
    #[test]
    fn fonts_come_only_from_the_selected_profile() {
        let root = std::env::temp_dir().join(format!("memoria-fonts-{}", std::process::id()));
        let folder = root.join("collection.media");
        fs::create_dir(&root).unwrap();
        fs::create_dir(&folder).unwrap();
        let permission = Permission {
            token: "local".to_string(),
            folder: folder.clone(),
            backup: root.clone(),
        };
        let get = |path: &str| {
            let request = Request::get(path).body(Vec::new()).unwrap();
            respond(Some(permission.clone()), &request)
        };
        for name in [
            "NotoSansJP-VF.ttf",
            "_Lora-Variable.ttf",
            "_사용자 글꼴.woff2",
        ] {
            let url = format!(
                "/local/{}",
                percent_encoding::utf8_percent_encode(name, percent_encoding::NON_ALPHANUMERIC)
            );
            assert!(get(&url).is_none());
            fs::write(folder.join(name), b"user-font").unwrap();
            assert_eq!(get(&url).unwrap().body(), b"user-font");
            fs::write(folder.join(name), b"changed").unwrap();
            assert_eq!(get(&url).unwrap().body(), b"changed");
            fs::remove_file(folder.join(name)).unwrap();
            assert!(get(&url).is_none());
        }
        assert!(get("/wrong/_Lora-Variable.ttf").is_none());
        fs::remove_dir(&folder).unwrap();
        fs::remove_dir(&root).unwrap();
    }

    #[test]
    fn seekable_audio() {
        assert_eq!(byte_range(Some("bytes=5-"), 20), Some((5, 19)));
        assert_eq!(byte_range(Some("bytes=10-100"), 20), Some((10, 19)));
        assert_eq!(byte_range(Some("bytes=-2"), 20), Some((18, 19)));
        assert_eq!(byte_range(Some("bytes=-0"), 20), None);
        assert_eq!(byte_range(Some("bytes=21-"), 20), None);
        assert_eq!(byte_range(Some("bytes=1-2,4-9"), 20), None);
    }
}
