//! Process-local presence worker. Only the foreground role can claim the
//! Windows publishing slot. Disabled clients sleep without polling.
use super::Card;
use serde::Serialize;
use std::{
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};
// Public application identifier only. An empty development ID disables IPC.
pub(super) const APPLICATION_ID: &str = "1587102209060114486";
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Status {
    Off,
    Connecting,
    Waiting,
    Standby,
    Active,
    Unavailable,
}

// An idle worker sleeps on the channel, performs no IPC and never polls
// Windows. We never create a second worker on quick off/on transitions.
struct Worker {
    request: mpsc::Sender<Option<Card>>,
    done: mpsc::Receiver<()>,
}
pub(crate) struct Service {
    allowed: bool,
    worker: Mutex<Option<Worker>>,
}

impl Service {
    pub fn new(allowed: bool) -> Self {
        Self {
            allowed: allowed && cfg!(windows) && valid_id(APPLICATION_ID),
            worker: Mutex::new(None),
        }
    }

    pub(crate) fn update(
        &self,
        card: Option<Card>,
        notify: impl Fn(Status) + Send + 'static,
    ) -> Result<(), ()> {
        if !self.allowed {
            notify(if card.is_some() {
                Status::Unavailable
            } else {
                Status::Off
            });
            return Ok(());
        }
        let mut handle = self.worker.lock().map_err(|_| ())?;
        if handle.is_none() {
            if card.is_none() {
                notify(Status::Off);
                return Ok(());
            }
            let (request, rx) = mpsc::channel();
            let (finish, done) = mpsc::channel();
            std::thread::Builder::new()
                .name("calix-presence".into())
                .spawn(move || {
                    #[cfg(windows)]
                    run(rx, || pipe::Client::open(APPLICATION_ID), notify);
                    #[cfg(not(windows))]
                    let _ = (rx, notify);
                    let _ = finish.send(());
                })
                .map_err(|_| ())?;
            *handle = Some(Worker { request, done });
        }
        if handle.as_ref().ok_or(())?.request.send(card).is_err() {
            *handle = None;
            return Err(());
        }
        Ok(())
    }

    #[cfg(test)]
    pub(super) fn is_idle(&self) -> bool {
        self.worker.lock().unwrap().is_none()
    }
    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.worker.lock() {
            if let Some(worker) = guard.take() {
                drop(worker.request);
                // Give CLEAR_ACTIVITY a bounded chance to leave on actual exit.
                let _ = worker.done.recv_timeout(Duration::from_millis(180));
            }
        }
    }
}

pub(super) fn valid_id(id: &str) -> bool {
    (17..=20).contains(&id.len())
        && id.bytes().all(|b| b.is_ascii_digit())
        && id.parse::<u64>().is_ok_and(|n| n > 0)
}
#[cfg(any(windows, test))]
pub(super) trait Client {
    // Return true only after the corresponding Discord acknowledgement.
    fn poll(&mut self) -> Result<bool, ()>;
    fn set(&mut self, card: &Card) -> Result<(), ()>;
    fn clear(&mut self);
    fn suspend(&mut self) -> Result<(), ()> {
        self.clear();
        Err(())
    }
}

#[cfg(any(windows, test))]
pub(super) const fn retry_delay(previous: u64) -> u64 {
    match previous {
        0 => 5,
        1..=29 => previous * 2,
        _ => 60,
    }
}

#[cfg(any(windows, test))]
pub(super) fn run<C: Client>(
    rx: mpsc::Receiver<Option<Card>>,
    open: impl Fn() -> Result<C, ()>,
    notify: impl Fn(Status),
) {
    use mpsc::RecvTimeoutError::{Disconnected, Timeout};
    #[cfg(all(windows, not(test)))]
    let mut lane = priority::Lane::new(super::PRIORITY);
    let mut desired = None;
    let mut sent = None;
    let mut client: Option<C> = None;
    let mut delay = 0;
    let mut wake = Duration::ZERO;
    let mut retry = Instant::now();
    let mut acknowledged = true;
    let mut previous = Status::Off;
    let mut report = |status| {
        if previous != status {
            if status == Status::Waiting {
                // Never include a Discord frame, account, IPC error or pipe path.
                eprintln!("Calix: Discord IPC unavailable, retry scheduled");
            }
            previous = status;
            notify(status);
        }
    };

    loop {
        let next = if desired.is_some() {
            rx.recv_timeout(wake)
        } else {
            rx.recv().map_err(|_| Disconnected)
        };
        match next {
            Ok(update) => {
                let enabling = desired.is_none() && update.is_some();
                desired = update;
                if enabling {
                    delay = 0;
                    retry = Instant::now();
                    report(Status::Connecting);
                }
                if desired.is_none() {
                    if let Some(mut active) = client.take() {
                        if sent.take().is_some() {
                            active.clear();
                        }
                    }
                    #[cfg(all(windows, not(test)))]
                    lane.release();
                    report(Status::Off);
                    continue;
                }
            }
            Err(Disconnected) => break,
            Err(Timeout) => (),
        }

        let Some(card) = desired.as_ref() else {
            continue;
        };
        if client.is_none() && Instant::now() < retry {
            wake = retry.saturating_duration_since(Instant::now());
            continue;
        }
        // Acquire the preferred slot only once Discord is ready. A delayed
        // handshake must not blank an existing, valid activity.
        let result = (|| {
            #[cfg(all(windows, not(test)))]
            if !super::PRIORITY && !lane.allowed() {
                return Ok(Status::Standby);
            }
            if client.is_none() {
                client = Some(open()?);
                sent = None;
                acknowledged = false;
            }
            let connection = client.as_mut().ok_or(())?;
            if !connection.poll()? {
                return Ok::<_, ()>(Status::Connecting);
            }
            #[cfg(all(windows, not(test)))]
            if super::PRIORITY && !lane.allowed() {
                return Ok(Status::Standby);
            }
            if sent.as_ref() != Some(card) {
                connection.set(card)?;
                sent = Some(card.clone());
                acknowledged = false;
                return Ok(Status::Connecting);
            }
            Ok(Status::Active)
        })();
        match result {
            Ok(Status::Standby) => {
                // Clear once. Hold the idle pipe for a fast hand-back,
                // answering pings but never reopening it in standby.
                if let Some(active) = client.as_mut() {
                    let cleared = sent.take().is_none() || active.suspend().is_ok();
                    if !cleared || active.poll().is_err() {
                        client = None;
                        #[cfg(all(windows, not(test)))]
                        lane.release();
                    }
                }
                #[cfg(all(windows, not(test)))]
                lane.yield_slot();
                report(Status::Standby);
                delay = 0;
                wake = Duration::from_millis(400);
            }
            Ok(Status::Active) => {
                if !acknowledged {
                    report(Status::Active);
                }
                acknowledged = true;
                delay = 0;
                // Only check pipe health. Discord advances its own timestamp.
                wake = Duration::from_millis(900);
            }
            Ok(_) => wake = Duration::from_millis(30),
            Err(()) => {
                if let Some(mut active) = client.take() {
                    if sent.take().is_some() {
                        active.clear();
                    }
                }
                #[cfg(all(windows, not(test)))]
                lane.release();
                delay = retry_delay(delay);
                wake = Duration::from_secs(delay);
                retry = Instant::now() + wake;
                report(Status::Waiting);
            }
        }
    }
    if let Some(mut active) = client {
        if sent.is_some() {
            active.clear();
        }
    }
}

// Adapt the library's DiscordIpc trait to a non-blocking local pipe. The
// bundled sync client can wait indefinitely for READY, and set_activity
// alone only confirms a write. Also validate frame sizes before recv().
#[cfg(windows)]
mod pipe {
    use super::{Card, Duration, Instant};
    use discord_rich_presence::{error::Error, DiscordIpc};
    use serde_json::{json, Value};
    use std::{
        fs::{File, OpenOptions},
        io::{Read, Write},
        os::windows::{fs::OpenOptionsExt, io::AsRawHandle},
    };
    use windows::Win32::{
        Foundation::HANDLE,
        Storage::FileSystem::SECURITY_IDENTIFICATION,
        System::Pipes::{PeekNamedPipe, SetNamedPipeHandleState, PIPE_NOWAIT},
    };

    pub(super) struct Client {
        pipe: Option<File>,
        id: &'static str,
        ready: bool,
        nonce: Option<String>,
        deadline: Instant,
    }

    impl Client {
        pub(super) fn open(id: &'static str) -> Result<Self, ()> {
            let mut client = Self {
                pipe: None,
                id,
                ready: false,
                nonce: None,
                deadline: Instant::now() + Duration::from_secs(8),
            };
            client.connect_ipc().map_err(|_| ())?;
            client
                .send(json!({"v":1, "client_id":id}), 0)
                .map_err(|_| ())?;
            Ok(client)
        }

        fn readable(&self) -> Result<bool, ()> {
            let file = self.pipe.as_ref().ok_or(())?;
            let mut available = 0;
            let mut header = [0u8; 8];
            let mut copied = 0;
            // SAFETY: file owns the handle for this call. Windows is given an
            // eight-byte output buffer with matching size and live counters.
            unsafe {
                PeekNamedPipe(
                    HANDLE(file.as_raw_handle()),
                    Some(header.as_mut_ptr().cast()),
                    8,
                    Some(&mut copied),
                    Some(&mut available),
                    None,
                )
            }
            .map_err(|_| ())?;
            if copied < 8 {
                return Ok(false);
            }
            let length = u32::from_le_bytes(header[4..8].try_into().map_err(|_| ())?);
            if length > 256 * 1024 {
                return Err(());
            }
            Ok(available >= 8 + length)
        }
    }

    impl DiscordIpc for Client {
        fn get_client_id(&self) -> &str {
            self.id
        }
        fn connect_ipc(&mut self) -> Result<(), Error> {
            for index in 0..10 {
                let name = format!(r"\\.\pipe\discord-ipc-{index}");
                if let Ok(pipe) = OpenOptions::new()
                    .read(true)
                    .write(true)
                    .security_qos_flags(SECURITY_IDENTIFICATION.0)
                    .open(name)
                {
                    // SAFETY: the file lives until after this nonblocking
                    // mode is set. A stalled server cannot block shutdown.
                    unsafe {
                        SetNamedPipeHandleState(
                            HANDLE(pipe.as_raw_handle()),
                            Some(&PIPE_NOWAIT),
                            None,
                            None,
                        )
                    }
                    .map_err(|_| Error::IPCConnectionFailed)?;
                    self.pipe = Some(pipe);
                    return Ok(());
                }
            }
            Err(Error::IPCNotFound)
        }

        fn write(&mut self, bytes: &[u8]) -> Result<(), Error> {
            // The pinned library writes an eight-byte header then the JSON.
            // Remember only our own outbound nonce, never a user or activity.
            if bytes.first() == Some(&b'{') {
                if let Ok(body) = serde_json::from_slice::<Value>(bytes) {
                    if body["cmd"] == "SET_ACTIVITY" {
                        self.nonce = body["nonce"].as_str().map(str::to_owned);
                    }
                }
            }
            self.pipe
                .as_mut()
                .ok_or(Error::NotConnected)?
                .write_all(bytes)
                .map_err(Error::WriteError)
        }

        fn read(&mut self, bytes: &mut [u8]) -> Result<(), Error> {
            self.pipe
                .as_mut()
                .ok_or(Error::NotConnected)?
                .read_exact(bytes)
                .map_err(Error::ReadError)
        }

        fn close(&mut self) -> Result<(), Error> {
            self.pipe = None;
            Ok(())
        }
    }

    impl super::Client for Client {
        fn poll(&mut self) -> Result<bool, ()> {
            // Bound work per poll even if a peer sends unexpected events.
            for _ in 0..8 {
                if !self.readable()? {
                    break;
                }
                let (op, frame) = self.recv().map_err(|_| ())?;
                match op {
                    3 => self.send(frame, 4).map_err(|_| ())?,
                    4 => continue,
                    1 if frame["evt"] == "ERROR" => return Err(()),
                    1 if frame["evt"] == "READY" && frame["cmd"] == "DISPATCH" => self.ready = true,
                    1 if frame["cmd"] == "SET_ACTIVITY"
                        && self.nonce.is_some()
                        && frame["nonce"].as_str() == self.nonce.as_deref() =>
                    {
                        self.nonce = None
                    }
                    1 => (),
                    _ => return Err(()),
                }
            }
            if self.ready && self.nonce.is_none() {
                Ok(true)
            } else if Instant::now() >= self.deadline {
                Err(())
            } else {
                Ok(false)
            }
        }
        fn set(&mut self, card: &Card) -> Result<(), ()> {
            self.deadline = Instant::now() + Duration::from_secs(8);
            self.set_activity(super::super::activity(card))
                .map_err(|_| ())
        }
        fn suspend(&mut self) -> Result<(), ()> {
            self.deadline = Instant::now() + Duration::from_secs(8);
            self.clear_activity().map_err(|_| ())
        }
        fn clear(&mut self) {
            let _ = self.clear_activity();
            let _ = self.close();
        }
    }
}

// A named mutex is tied to a live process and a Windows logon session.
// No flags in the user's study files and no stale ownership after a crash.
// The priority owner announces intent first, waits for the ordinary sender
// to clear, then takes the exclusive slot. The signalling path cannot set
// a message, select art, or turn on a disabled client.
#[cfg(windows)]
mod priority {
    use windows::{
        core::{w, PCWSTR},
        Win32::{
            Foundation::{CloseHandle, HANDLE, WAIT_ABANDONED, WAIT_OBJECT_0, WAIT_TIMEOUT},
            System::Threading::{CreateMutexW, ReleaseMutex, WaitForSingleObject},
        },
    };
    const PRIORITY: PCWSTR = w!("Local\\Calix.Aurora.Presence.Priority.v1");
    const SLOT: PCWSTR = w!("Local\\Calix.Aurora.Presence.Sender.v1");

    struct Held(HANDLE);
    impl Held {
        fn take(name: PCWSTR) -> Result<Option<Self>, ()> {
            // SAFETY: name points to a static NUL-terminated UTF-16 string.
            // Each successful handle is closed here or by Drop on this same worker.
            unsafe {
                let handle = CreateMutexW(None, false, name).map_err(|_| ())?;
                match WaitForSingleObject(handle, 0) {
                    WAIT_OBJECT_0 | WAIT_ABANDONED => Ok(Some(Self(handle))),
                    status => {
                        let _ = CloseHandle(handle);
                        if status == WAIT_TIMEOUT {
                            Ok(None)
                        } else {
                            Err(())
                        }
                    }
                }
            }
        }
    }
    impl Drop for Held {
        fn drop(&mut self) {
            // SAFETY: only created after acquisition. This type is not Send.
            unsafe {
                let _ = ReleaseMutex(self.0);
                let _ = CloseHandle(self.0);
            }
        }
    }
    pub(super) struct Lane {
        preferred: bool,
        request: Option<Held>,
        slot: Option<Held>,
        marker: PCWSTR,
        sender: PCWSTR,
    }
    impl Lane {
        pub(super) fn new(preferred: bool) -> Self {
            Self {
                preferred,
                request: None,
                slot: None,
                marker: PRIORITY,
                sender: SLOT,
            }
        }
        pub(super) fn allowed(&mut self) -> bool {
            if self.preferred {
                if self.request.is_none() {
                    self.request = Held::take(self.marker).ok().flatten();
                    if self.request.is_none() {
                        return false;
                    }
                }
            } else if !matches!(Held::take(self.marker), Ok(Some(_))) {
                return false;
            }
            if self.slot.is_none() {
                self.slot = Held::take(self.sender).ok().flatten();
            }
            self.slot.is_some()
        }
        pub(super) fn yield_slot(&mut self) {
            self.slot = None;
        }
        pub(super) fn release(&mut self) {
            self.yield_slot();
            self.request = None;
        }
    }
    #[cfg(test)]
    #[test]
    fn running_client_yields_and_resumes_with_no_shared_settings() {
        use std::sync::mpsc;
        fn isolated(preferred: bool) -> Lane {
            let mut lane = Lane::new(preferred);
            lane.marker = w!("Local\\Calix.Test.Priority.Handoff.Aurora20");
            lane.sender = w!("Local\\Calix.Test.Sender.Handoff.Aurora20");
            lane
        }
        let mut regular = isolated(false);
        assert!(regular.allowed());
        let (tx, rx) = mpsc::channel();
        let (answers, feed) = mpsc::channel();
        let actor = std::thread::spawn(move || {
            let mut preferred = isolated(true);
            while rx.recv().is_ok() {
                answers.send(preferred.allowed()).unwrap();
            }
            preferred.release();
        });
        tx.send(()).unwrap();
        assert!(!feed.recv().unwrap());
        assert!(!regular.allowed());
        regular.yield_slot();
        tx.send(()).unwrap();
        assert!(feed.recv().unwrap());
        assert!(!regular.allowed());
        drop(tx);
        actor.join().unwrap();
        assert!(regular.allowed());
        regular.release();
        assert!(regular.slot.is_none());
        assert_eq!(
            serde_json::to_value(super::Status::Standby).unwrap(),
            "standby"
        );
        let _ = super::super::PRIORITY;
    }
}
