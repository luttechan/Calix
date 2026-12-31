//! Only the local main webview may export a card or research file via a native save dialog.
use std::{fs::OpenOptions, io::Write, path::Path};
use tauri::Manager;
use tauri::ipc::{InvokeBody, Request};
use tauri_plugin_dialog::DialogExt;

fn check_png(bytes: &[u8]) -> Result<(), String> {
    if !(45..=12 * 1024 * 1024).contains(&bytes.len())
        || !bytes.starts_with(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR")
        || !bytes.ends_with(b"\0\0\0\0IEND\xaeB\x60\x82")
        || bytes[16..20] != 1080u32.to_be_bytes()
        || !matches!(u32::from_be_bytes(bytes[20..24].try_into().unwrap()), 1080 | 1350 | 1920)
    {
        return Err("Invalid study image.".into());
    }
    Ok(())
}

pub(crate) fn save(path: &Path, contents: &[u8]) -> std::io::Result<()> {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let staging = path.with_file_name(format!(".calix-export-{nonce}.tmp"));
    let mut stream = OpenOptions::new().write(true).create_new(true).open(&staging)?;
    let result = stream.write_all(contents).and_then(|_| stream.sync_all());
    drop(stream);
    let result = result.and_then(|_| std::fs::rename(&staging, path));
    if result.is_err() {
        let _ = std::fs::remove_file(staging);
    }
    result
}

#[tauri::command]
pub async fn save_study_image(
    app: tauri::AppHandle,
    webview: tauri::Webview,
    request: Request<'_>,
) -> Result<bool, String> {
    crate::auth::trusted(&webview, &["main"])?;
    let InvokeBody::Raw(png) = request.body() else {
        return Err("Expected a PNG image.".into());
    };
    check_png(png)?;
    let name = request.headers().get("x-calix-name")
        .and_then(|v| v.to_str().ok())
        .filter(|v| v.starts_with("Calix-") && v.len() <= 75 &&
            v.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
        .unwrap_or("Calix-Study");
    let parent = app.get_webview_window("main").ok_or("Main window unavailable.")?;
    let selected = app.dialog().file().set_parent(&parent)
        .add_filter("PNG", &["png"])
        .set_file_name(format!("{name}.png")).blocking_save_file();
    let Some(selected) = selected else { return Ok(false); };
    let mut path = selected.into_path().map_err(|_| "Invalid destination.")?;
    if path.extension().is_none() {
        path.set_extension("png");
        if path.exists() {
            return Err("Confirm replacement using the full file name.".into());
        }
    }
    if !path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("png")) {
        return Err("Choose a PNG file.".into());
    }
    save(&path, png).map_err(|_| "Cannot save this image.")?;
    Ok(true)
}

#[tauri::command]
pub async fn save_references(
    app: tauri::AppHandle, webview: tauri::Webview, format: String, contents: String,
) -> Result<bool, String> {
    crate::auth::trusted(&webview, &["main"])?;
    let description = match format.as_str() {
        "bib" => "BibTeX",
        "ris" => "RIS",
        "csv" => "CSV",
        "ics" => "iCalendar",
        "txt" => "Text",
        "md" => "Markdown",
        _ => return Err("파일 형식을 확인하세요.".into()),
    };
    if contents.is_empty() || contents.len() > 20 * 1024 * 1024 || contents.contains('\0') {
        return Err("내보낼 내용을 확인하세요.".into());
    }
    let parent = app.get_webview_window("main").ok_or("메인 창을 찾지 못했습니다.")?;
    let choice = app.dialog().file().set_parent(&parent)
        .add_filter(description, &[format.as_str()])
        .set_file_name(format!("Calix-Research.{format}")).blocking_save_file();
    let Some(file) = choice else { return Ok(false); };
    let mut path = file.into_path().map_err(|_| "저장할 폴더를 확인하세요.")?;
    if path.extension().is_none() {
        path.set_extension(&format);
        if path.exists() {
            return Err("같은 이름의 파일이 있습니다. 다른 이름을 지정하세요.".into());
        }
    }
    if !path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case(format.as_str())) {
        return Err("파일 형식을 확인하세요.".into());
    }
    save(&path, contents.as_bytes()).map_err(|_| "파일을 저장하지 못했습니다.")?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_expected_card_sizes_are_accepted() {
        let mut bytes = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        bytes.extend_from_slice(&1080u32.to_be_bytes());
        bytes.extend_from_slice(&[0; 13]);
        bytes.extend_from_slice(b"\0\0\0\0IEND\xaeB\x60\x82");
        for height in [1080u32, 1350, 1920, 1, 1919] {
            bytes[20..24].copy_from_slice(&height.to_be_bytes());
            assert_eq!(check_png(&bytes).is_ok(), matches!(height, 1080 | 1350 | 1920));
        }
        assert!(check_png(&bytes[..33]).is_err());
        assert!(check_png(b"").is_err());
        bytes[20..24].copy_from_slice(&1920u32.to_be_bytes());
        bytes[17] = 2;
        assert!(check_png(&bytes).is_err());
    }

    #[test]
    fn saves_the_rendered_bytes_and_replaces_an_existing_selection() {
        let file = std::env::temp_dir().join(format!("calix-test-{}-story.png", std::process::id()));
        let probe = OpenOptions::new().write(true).create_new(true).open(&file).unwrap();
        drop(probe);
        save(&file, b"rendered").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"rendered");
        std::fs::remove_file(file).unwrap();
    }
}
