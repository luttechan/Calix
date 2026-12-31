//! A separate, opaque origin for the reviewed interactions in a deck.
//! The document has no native IPC, root window, disk or network permissions.
use tauri::http::{Request, Response};

pub fn shell(request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() != "GET" || request.uri().path() != "/card" {
        return Response::builder().status(404).body(Vec::new()).unwrap();
    }
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    let policy = format!("sandbox allow-scripts; default-src 'none'; base-uri http://memoria-media.localhost; \
        script-src 'nonce-{nonce}'; style-src 'unsafe-inline' http://memoria-media.localhost; \
        img-src http://memoria-media.localhost data:; font-src http://memoria-media.localhost data:; \
        media-src http://memoria-media.localhost data:; connect-src http://memoria-media.localhost; \
        frame-ancestors http://tauri.localhost; frame-src 'none'; form-action 'none'; object-src 'none'; worker-src 'none'");
    let runtime = include_str!("../review/isolated.js");
    let body = format!("<!doctype html><html lang=\"ko\"><head><meta charset=utf-8><meta name=\"referrer\" content=\"no-referrer\"></head>\
                        <body><script nonce=\"{nonce}\">{runtime}</script></body></html>");
    Response::builder()
        .header("Content-Type", "text/html; charset=utf-8")
        .header("Cache-Control", "no-store")
        .header("Content-Security-Policy", policy)
        .header("X-Content-Type-Options", "nosniff")
        .header("Permissions-Policy", "geolocation=(),camera=(),microphone=(),clipboard-read=(),clipboard-write=(),usb=(),payment=()")
        .body(body.into_bytes())
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn static_isolated_shell() {
        let make = || shell(&Request::get("/card").body(vec![]).unwrap());
        let a = make();
        let b = make();
        let csp = a.headers()["Content-Security-Policy"].to_str().unwrap();
        assert!(csp.contains("sandbox allow-scripts;"));
        assert!(!csp.contains("allow-same-origin"));
        assert!(!csp.contains("ipc.localhost"));
        assert_ne!(a.body(), b.body());
        assert_eq!(
            shell(&Request::get("/other").body(vec![]).unwrap()).status(),
            404
        );
    }
}
