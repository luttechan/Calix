//! Single live connection per reader. The engine owns the clock and all rewards.
use super::{Library, Outcome, State};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize, Debug)]
pub(super) struct Status {
    status: String,
    session: String,
    elapsed: u64,
    mode: String,
    owned: bool,
}

const UNAVAILABLE: &str = "Calix Aurora를 실행한 뒤 다시 시도하세요.";

#[cfg(windows)]
use tokio::{net::windows::named_pipe::NamedPipeClient, sync::Mutex};

#[derive(Default)]
pub(super) struct Session {
    #[cfg(windows)]
    pipe: Mutex<Option<NamedPipeClient>>,
}

#[cfg(windows)]
async fn query(
    library: &Library,
    slot: &mut Option<NamedPipeClient>,
    action: &str,
) -> Result<Status, ()> {
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::windows::named_pipe::ClientOptions,
    };
    let request = match action {
        "start" => "start\n",
        "status" => "status\n",
        "stop" => "stop\n",
        _ => return Err(()),
    };
    if slot.is_none() {
        if action != "start" {
            return Err(());
        }
        let directory = library.library.join("aurora-link");
        let meta = std::fs::symlink_metadata(&directory).map_err(|_| ())?;
        if !meta.is_file() || meta.len() != 64 {
            return Err(());
        }
        let suffix = std::fs::read_to_string(directory).map_err(|_| ())?;
        if suffix.len() != 64 || !suffix.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(());
        }
        let name = format!(r"\\.\pipe\CalixReader-{}", suffix);
        *slot = Some(ClientOptions::new().open(name).map_err(|_| ())?);
    }
    let pipe = slot.as_mut().ok_or(())?;
    pipe.write_all(request.as_bytes()).await.map_err(|_| ())?;
    let mut buf = [0; 384];
    let mut used = 0;
    while used < buf.len() {
        let n = pipe.read(&mut buf[used..]).await.map_err(|_| ())?;
        if n == 0 {
            return Err(());
        }
        used += n;
        if buf[used - 1] == b'\n' {
            let result: Status = serde_json::from_slice(&buf[..used]).map_err(|_| ())?;
            if result.session.len() > 32
                || !result.session.bytes().all(|b| b.is_ascii_hexdigit())
                || !matches!(result.mode.as_str(), "" | "free" | "pomodoro")
                || !matches!(
                    result.status.as_str(),
                    "running" | "paused" | "ended" | "locked" | "busy" | "unavailable"
                )
            {
                return Err(());
            }
            return Ok(result);
        }
    }
    Err(())
}
#[tauri::command]
pub(super) async fn study_session(
    state: State<'_, Library>,
    session: State<'_, Session>,
    action: String,
) -> Outcome<Status> {
    #[cfg(windows)]
    {
        if action == "start" && state.current.lock().map_err(|_| UNAVAILABLE)?.is_none() {
            return Err(UNAVAILABLE);
        }
        let mut slot = session.pipe.lock().await;
        match tokio::time::timeout(
            std::time::Duration::from_millis(3200),
            query(&state, &mut slot, &action),
        )
        .await
        {
            Ok(Ok(value)) => {
                if matches!(value.status.as_str(), "busy" | "ended" | "unavailable")
                    || action == "stop"
                {
                    *slot = None;
                }
                return Ok(value);
            }
            _ => {
                *slot = None;
                return Err(UNAVAILABLE);
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (state, session, action);
        Err(UNAVAILABLE)
    }
}

#[cfg(all(test, windows))]
#[test]
#[ignore = "Run with tests/live_timer.py and a fresh test profile"]
fn live_pomodoro() {
    use super::Reader;
    let root = std::path::PathBuf::from(std::env::var_os("CALIX_QA_LIBRARY").unwrap());
    assert!(root.join("qa-only").is_file());
    let library = std::sync::Arc::new(Reader {
        library: root,
        ..Default::default()
    });
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async move {
            let mut slot = None;
            let get = query(&library, &mut slot, "start");
            let first = tokio::time::timeout(std::time::Duration::from_secs(8), get)
                .await
                .unwrap()
                .unwrap();
            assert!(first.status == "running" && first.mode == "pomodoro" && !first.owned);
            let id = first.session;
            assert_eq!(
                query(&library, &mut slot, "start").await.unwrap().session,
                id
            );
            for t in 0..630 {
                let response = tokio::time::timeout(
                    std::time::Duration::from_secs(5),
                    query(&library, &mut slot, "status"),
                )
                .await
                .unwrap()
                .unwrap();
                assert_eq!(response.session, id);
                if t % 60 == 0 {
                    println!("{} {}", response.status, response.elapsed);
                }
                if response.status == "ended" {
                    assert_eq!(response.elapsed, 600);
                    break;
                }
                tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            }
            for _ in 0..2 {
                let r = query(&library, &mut slot, "stop").await.unwrap();
                assert_eq!(r.session, id);
                assert_eq!(r.elapsed, 600);
            }
        });
}
