use std::{fs, path::PathBuf};
use tauri::http::{Request, Response};

pub fn asset(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let found = (|| {
        if request.method().as_str() != "GET" {
            return None;
        }
        let name = request.uri().path().strip_prefix('/')?;
        let (stem, ext) = name.rsplit_once('.')?;
        if stem.is_empty() || stem.len() > 180
            || !stem.bytes().all(|ch| ch.is_ascii_alphanumeric() || ch == b'-' || ch == b'_')
        {
            return None;
        }
        let mime = match ext {
            "png" => "image/png",
            "webp" => "image/webp",
            "svg" => "image/svg+xml",
            "bin" => "application/octet-stream",
            "mp3" => "audio/mpeg",
            _ => return None,
        };
        let root = PathBuf::from(std::env::var_os("APPDATA")?).join("LutteLaurent/Calix/orchard-content")
            .canonicalize().ok()?;
        let digest = fs::read_to_string(root.join("active")).ok()?;
        if digest.len() != 64 || !digest.bytes().all(|ch| ch.is_ascii_hexdigit()) {
            return None;
        }
        let chapter = root.join(digest).canonicalize().ok()?;
        if chapter.parent()? != root {
            return None;
        }
        let path = chapter.join(name);
        let metadata = fs::symlink_metadata(&path).ok()?;
        if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() > 12 * 1024 * 1024 {
            return None;
        }
        Some((mime, fs::read(path).ok()?))
    })();
    let response = Response::builder().header("Access-Control-Allow-Origin", "*")
        .header("X-Content-Type-Options", "nosniff");
    if let Some((mime, bytes)) = found {
        response.header("Content-Type", mime).header("Cache-Control", "public, max-age=31536000, immutable")
            .body(bytes).unwrap()
    } else {
        response.status(404).header("Cache-Control", "no-store").body(Vec::new()).unwrap()
    }
}
