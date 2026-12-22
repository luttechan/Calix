//! Only an opaque, short-lived PKCE code can cross the Windows URL handler.
//! Never pass an arbitrary URL, an implicit session or extra CLI arguments to JS.
const PREFIX: &str = "calix-aurora://account/confirm?code=";

pub fn confirmation(args: &[String]) -> Option<&str> {
    let [_, uri] = args else { return None };
    let code = uri.strip_prefix(PREFIX)?;
    ((32..=128).contains(&code.len())
        && code.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-')))
    .then_some(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_confirmation_for_the_running_app() {
        let app = "C:\\Calix\\calix-desktop.exe".to_string();
        let code = "12345678-1234-4567-8abc-123456789abc";
        let uri = format!("{PREFIX}{code}");
        assert_eq!(confirmation(&[app.clone(), uri.clone()]), Some(code));
        assert_eq!(confirmation(&[app.clone()]), None);
        assert_eq!(confirmation(&[app.clone(), uri.clone(), "--campus-check".into()]), None);
        for invalid in [
            format!("{PREFIX}abc"),
            format!("{PREFIX}{}", "a".repeat(129)),
            format!("{uri}&code={code}"),
            format!("{uri}#access_token=dummy"),
            format!("{uri}%20"),
            format!("{uri}/path"),
            uri.replace("account/", "account.invalid/"),
            uri.replace("confirm?", "reset?"),
            uri.replace("calix-aurora:", "https:"),
            uri.replace("code=", "refresh_token="),
        ] {
            assert_eq!(confirmation(&[app.clone(), invalid]), None);
        }
    }
}
