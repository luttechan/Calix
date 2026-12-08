use serde::Serialize;
use tauri::Webview;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalMedia {
    title: String,
    artist: String,
    source: &'static str,
    playing: bool,
}

#[tauri::command]
pub async fn external_media_session(webview: Webview) -> Option<ExternalMedia> {
    if webview.label() != "main" {
        return None;
    }
    #[cfg(windows)]
    return tokio::time::timeout(std::time::Duration::from_secs(2), windows_session::read())
        .await
        .ok()
        .flatten();
    #[cfg(not(windows))]
    None
}

#[cfg(windows)]
mod windows_session {
    use super::ExternalMedia;
    use std::{collections::HashSet, path::Path, sync::OnceLock};
    use tokio::sync::OnceCell;
    use windows::core::{w, PWSTR};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Win32::Foundation::{ERROR_MORE_DATA, ERROR_SUCCESS};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE,
        KEY_QUERY_VALUE, KEY_WOW64_32KEY, KEY_WOW64_64KEY, REG_SZ,
    };

    static MANAGER: OnceCell<Manager> = OnceCell::const_new();
    static FIREFOX_IDS: OnceLock<HashSet<String>> = OnceLock::new();

    struct RegistryKey(HKEY);

    impl Drop for RegistryKey {
        fn drop(&mut self) {
            unsafe { let _ = RegCloseKey(self.0); }
        }
    }

    fn installed_firefox_ids() -> HashSet<String> {
        // Classic Firefox installs use an installation hash as the Windows app ID.
        let mut ids = HashSet::new();
        for hive in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
            for view in [KEY_WOW64_32KEY, KEY_WOW64_64KEY] {
                let mut handle = HKEY::default();
                let status = unsafe {
                    RegOpenKeyExW(hive, w!("Software\\Mozilla\\Firefox\\TaskBarIDs"), Some(0),
                        KEY_QUERY_VALUE | view, &mut handle)
                };
                if status != ERROR_SUCCESS {
                    continue;
                }
                let key = RegistryKey(handle);
                for index in 0.. {
                    let mut path = [0u16; 1024];
                    let mut value = [0u16; 128];
                    let mut path_len = path.len() as u32;
                    let mut byte_len = std::mem::size_of_val(&value) as u32;
                    let mut value_type = 0;
                    let status = unsafe {
                        RegEnumValueW(key.0, index, Some(PWSTR(path.as_mut_ptr())), &mut path_len,
                            None, Some(&mut value_type), Some(value.as_mut_ptr().cast()), Some(&mut byte_len))
                    };
                    if status == ERROR_MORE_DATA {
                        continue;
                    }
                    if status != ERROR_SUCCESS {
                        break;
                    }
                    if value_type == REG_SZ.0 {
                        let path = String::from_utf16_lossy(&path[..path_len as usize]);
                        let id = String::from_utf16_lossy(&value[..byte_len as usize / 2]);
                        let id = id.trim_end_matches('\0');
                        if !id.is_empty() && Path::new(&path).join("firefox.exe").is_file() {
                            ids.insert(id.to_ascii_lowercase());
                        }
                    }
                }
            }
        }
        ids
    }

    fn is_firefox(id: &str) -> bool {
        id.contains("firefox") ||
            (id.len() == 16 && id.bytes().all(|byte| byte.is_ascii_hexdigit()) &&
                FIREFOX_IDS.get_or_init(installed_firefox_ids).contains(id))
    }

    fn source(id: &str) -> Option<&'static str> {
        let id = id.to_ascii_lowercase();
        if id.starts_with("chrome") || id.contains("googlechrome") {
            Some("Chrome")
        } else if is_firefox(&id) {
            Some("Firefox")
        } else if id.starts_with("spotify") {
            Some("Spotify")
        } else {
            None
        }
    }

    fn spotify_embed_title(title: &str) -> Option<(&str, &str)> {
        let page_title = title.strip_suffix(" | Spotify")?;
        let (track, artist) = page_title.rsplit_once(" - song and lyrics by ")
            .or_else(|| page_title.rsplit_once(" - "))?;
        let (track, artist) = (track.trim(), artist.trim());
        (!track.is_empty() && !artist.is_empty()).then_some((track, artist))
    }

    struct Candidate {
        session: Session,
        source: &'static str,
        playing: bool,
    }

    impl Candidate {
        fn from(session: Session) -> Option<Self> {
            let source = source(&session.SourceAppUserModelId().ok()?.to_string_lossy())?;
            let status = session.GetPlaybackInfo().ok()?.PlaybackStatus().ok()?;
            if !matches!(status, Status::Playing | Status::Paused) {
                return None;
            }
            Some(Self {
                session,
                source,
                playing: status == Status::Playing,
            })
        }

        async fn metadata(self) -> Option<ExternalMedia> {
            let info = self.session.TryGetMediaPropertiesAsync().ok()?.await.ok()?;
            let mut title = info.Title().ok()?.to_string_lossy().trim().to_owned();
            if title.is_empty() {
                return None;
            }
            let mut artist = [info.Artist(), info.AlbumArtist()]
                .into_iter()
                .flatten()
                .map(|text| text.to_string_lossy().trim().to_owned())
                .find(|text| !text.is_empty() && *text != title)
                .unwrap_or_default();
            if artist.is_empty() && matches!(self.source, "Chrome" | "Firefox") {
                // Some Spotify previews publish only the browser tab title to Windows.
                if let Some((track, performer)) = spotify_embed_title(&title) {
                    artist = performer.to_owned();
                    title = track.to_owned();
                }
            }
            Some(ExternalMedia {
                title,
                artist,
                source: self.source,
                playing: self.playing,
            })
        }
    }

    pub async fn read() -> Option<ExternalMedia> {
        let manager = MANAGER
            .get_or_try_init(|| async { Manager::RequestAsync()?.await })
            .await
            .ok()?;
        let current = manager.GetCurrentSession().ok();
        let mut candidates: Vec<_> = current.clone().and_then(Candidate::from).into_iter().collect();
        if let Ok(sessions) = manager.GetSessions() {
            candidates.extend(
                sessions.into_iter()
                    .filter(|session| current.as_ref() != Some(session))
                    .filter_map(Candidate::from),
            );
        }
        candidates.sort_by_key(|entry| !entry.playing);
        for candidate in candidates {
            if let Some(media) = candidate.metadata().await {
                return Some(media);
            }
        }
        None
    }

    #[cfg(test)]
    mod tests {
        use super::spotify_embed_title;

        #[test]
        fn spotify_fallback_keeps_remaster_suffix_and_extracts_performer() {
            assert_eq!(spotify_embed_title("Never Gonna Give You Up - Rick Astley | Spotify"),
                Some(("Never Gonna Give You Up", "Rick Astley")));
            assert_eq!(spotify_embed_title("Song - 2024 Remaster - song and lyrics by Artist - Duo | Spotify"),
                Some(("Song - 2024 Remaster", "Artist - Duo")));
            assert_eq!(spotify_embed_title("Song - Channel - YouTube"), None);
            assert_eq!(spotify_embed_title("Spotify"), None);
        }
    }
}
