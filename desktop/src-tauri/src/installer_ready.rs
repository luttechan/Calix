//! Tell the Windows setup shell when the real main WebView accepts input.
//! Only a 32-digit nonce in a fixed, session-local event namespace is valid.
//! A second invocation can reach the running instance before its first paint.
use std::sync::Mutex;

#[derive(Default)]
struct Startup {
    ready: bool,
    waiting: Vec<String>,
}
static STATE: Mutex<Startup> = Mutex::new(Startup { ready: false, waiting: Vec::new() });

fn requested(args: &[String]) -> Option<&str> {
    let [_, arg] = args else { return None };
    arg.strip_prefix("--calix-installed=")
        .filter(|value| value.len() == 32 && value.bytes().all(|c| c.is_ascii_hexdigit()))
}

pub fn register(args: &[String]) {
    let Some(nonce) = requested(args) else { return };
    let mut state = STATE.lock().unwrap_or_else(|e| e.into_inner());
    if state.ready {
        drop(state);
        signal(nonce);
    } else if state.waiting.len() < 8 {
        state.waiting.push(nonce.to_owned());
    }
}

pub fn painted() {
    let queued = {
        let mut state = STATE.lock().unwrap_or_else(|e| e.into_inner());
        state.ready = true;
        std::mem::take(&mut state.waiting)
    };
    for nonce in queued { signal(&nonce); }
}

fn signal(nonce: &str) {
    use std::ffi::c_void;
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenEventW(access: u32, inherit: i32, name: *const u16) -> *mut c_void;
        fn SetEvent(handle: *mut c_void) -> i32;
        fn CloseHandle(handle: *mut c_void) -> i32;
    }
    const EVENT_MODIFY_STATE: u32 = 0x0002;
    let name: Vec<_> = format!(r"Local\Calix.Aurora.Ready.{nonce}").encode_utf16().chain([0]).collect();
    // SAFETY: name is NUL-terminated. The handle belongs to this invocation.
    unsafe {
        let event = OpenEventW(EVENT_MODIFY_STATE, 0, name.as_ptr());
        if !event.is_null() {
            SetEvent(event);
            CloseHandle(event);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_a_single_setup_nonce() {
        let token = "0123456789abcdef0123456789abcdef";
        let invocation = |s: &str| vec!["Calix.exe".to_owned(), format!("--calix-installed={s}")];
        assert_eq!(requested(&invocation(token)), Some(token));
        for s in ["", "abcd", "abcdefghij0123456789abcdef012345", r"..\Local\Other", "abcdef0123456789abcdef01234567890"] {
            assert_eq!(requested(&invocation(s)), None);
        }
        let mut extra = invocation(token);
        extra.push("another".into());
        assert_eq!(requested(&extra), None);
    }
}
