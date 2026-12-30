//! Discord Rich Presence for the local Windows desktop client. No HTTP,
//! account access or reading of user messages. Only an explicitly applied
//! status and an opted-in course field can contain user text.
use serde::Deserialize;
use tauri::{Emitter, Manager};
#[cfg(windows)]
#[path = "discord_grant.rs"]
mod grant;
#[path = "discord_transport.rs"]
mod transport;

pub(crate) use transport::Service;
const PRIORITY: bool = false;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Picture {
    CalixLogo,
    Clone,
    Gana,
    Lisette,
    Orchard,
}

impl Picture {
    fn key(self) -> &'static str {
        match self {
            Self::CalixLogo => "calix_logo",
            Self::Clone => "clone",
            Self::Gana => "gana",
            Self::Lisette => "lisette",
            Self::Orchard => "orchard",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Message {
    Aurora,
    Study,
    Read,
    Clone,
    Lisette,
    Gana,
    Orchard,
    Custom,
}

impl Message {
    fn key(self) -> &'static str {
        match self {
            Self::Aurora | Self::Custom => "aurora",
            Self::Study => "study",
            Self::Read => "read",
            Self::Clone => "clone",
            Self::Lisette => "lisette",
            Self::Gana => "gana",
            Self::Orchard => "orchard",
        }
    }
}

// The preview and native sender use the same bundled presets.
// Locale affects only the label, never the published fields.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Language {
    #[default]
    Ko,
    En,
    Ja,
    #[serde(rename = "zh-Hans")]
    Hans,
    #[serde(rename = "zh-Hant")]
    Hant,
    De,
    Es,
    Fr,
    #[serde(rename = "pt-BR")]
    Pt,
    Vi,
    Ru,
    Ar,
}
impl Language {
    fn all() -> [Self; 12] {
        [Self::Ko, Self::En, Self::Ja, Self::Hans, Self::Hant, Self::De,
         Self::Es, Self::Fr, Self::Pt, Self::Vi, Self::Ru, Self::Ar]
    }
    fn dictionary(self) -> &'static serde_json::Value {
        use std::sync::OnceLock;
        static COPY: OnceLock<serde_json::Value> = OnceLock::new();
        let copy = COPY.get_or_init(|| {
            serde_json::from_str(include_str!("../../src/discordActivity.json")).unwrap_or_default()
        });
        let name = match self {
            Self::Ko => "ko",
            Self::En => "en",
            Self::Ja => "ja",
            Self::Hans => "zh-Hans",
            Self::Hant => "zh-Hant",
            Self::De => "de",
            Self::Es => "es",
            Self::Fr => "fr",
            Self::Pt => "pt-BR",
            Self::Vi => "vi",
            Self::Ru => "ru",
            Self::Ar => "ar",
        };
        &copy[name]
    }
    fn label(self, key: &str) -> &'static str {
        self.dictionary()[key].as_str().unwrap_or("Calix Aurora")
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Session {
    Pomodoro,
    Focus,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Study {
    Anki,
    Exam,
    Review,
    Reading,
    Research,
    Lecture,
    Assignment,
}
impl Study {
    fn key(self) -> &'static str {
        match self {
            Self::Anki => "anki",
            Self::Exam => "exam",
            Self::Review => "review",
            Self::Reading => "reading",
            Self::Research => "research",
            Self::Lecture => "lecture",
            Self::Assignment => "assignment",
        }
    }
}

#[derive(Clone, Deserialize, PartialEq, Eq)]
#[cfg_attr(test, derive(Debug))]
#[serde(deny_unknown_fields)]
pub(crate) struct Card {
    picture: Picture,
    message: Message,
    session: Option<Session>,
    #[serde(default)]
    language: Language,
    level: Option<u8>,
    since: Option<i64>,
    kind: Option<Study>,
    subject: Option<String>,
    custom: Option<String>,
}

impl Card {
    fn custom_details(&self) -> Option<&str> {
        // A draft or an inactive value must never be used as the activity.
        if self.message != Message::Custom {
            return None;
        }
        let raw = self.custom.as_deref()?;
        let text = raw.trim();
        if text.len() > 128 || text.chars().nth(1).is_none()
            || raw.chars().any(|c| c.is_control() || matches!(c,
                '\u{061c}'|'\u{180e}'|'\u{200b}'|'\u{200e}'|'\u{200f}'|
                '\u{2028}'..='\u{202e}'|'\u{2060}'..='\u{206f}'|'\u{feff}'))
            || !text.chars().any(|c| !c.is_whitespace() && !matches!(c,
                '\u{200c}'|'\u{200d}'|'\u{fe0e}'|'\u{fe0f}'))
            || text.contains(['@','\\']) || text.replace("<3","").contains(['<','>'])
            || text.contains("://")
        {
            return None;
        }
        let lower = text.to_lowercase();
        if lower.contains("www.") || lower.contains("discord.gg")
            || lower == "coding away at lutein studio ♡"
            || Language::all().iter().any(|lang| lang.label("gana").to_lowercase() == lower)
        {
            return None;
        }
        Some(text)
    }
    fn subject(&self) -> Option<&str> {
        // Never turn reading titles or Anki deck names into public activity.
        if self.session.is_none() || matches!(self.kind, Some(Study::Anki | Study::Reading)) {
            return None;
        }
        self.subject.as_deref().map(str::trim).filter(|s| {
            !s.is_empty() && s.len()<=48 && !s.contains(['@','\\','<','>','|'])
                && !s.contains("://") && !s.to_ascii_lowercase().contains("www.")
                && !s.to_ascii_lowercase().contains("discord.gg")
                && !s.chars().any(|c| c.is_control() || matches!(c,
                    '\u{200b}'..='\u{200f}'|'\u{2028}'..='\u{202e}'|'\u{2060}'..='\u{206f}'|'\u{feff}'))
        })
    }
    fn state_line(&self) -> Option<String> {
        let mut labels = Vec::with_capacity(2);
        if let Some(session) = self.session {
            let key = self.kind.map(Study::key).unwrap_or(match session {
                Session::Pomodoro => "pomodoro",
                Session::Focus => "focus",
            });
            let label = self.language.label(key);
            labels.push(match self.subject() {
                Some(subject) => format!("{subject} / {label}"),
                None => label.to_string(),
            });
        }
        if let Some(level) = self.level {
            if let Some(name) = self.language.dictionary()["ranks"]
                .get(level as usize)
                .and_then(|s| s.as_str())
            {
                labels.push(format!("Lv. {} {name}", level.max(1)));
            }
        }
        (!labels.is_empty()).then(|| labels.join("  |  "))
    }
}

#[cfg(windows)]
fn activity(card: &Card) -> discord_rich_presence::activity::Activity<'static> {
    let needs_grant = card.picture == Picture::Gana || card.message == Message::Gana;
    activity_for(card, needs_grant && grant::allowed())
}

#[cfg(windows)]
fn activity_for(card: &Card, unlocked: bool) -> discord_rich_presence::activity::Activity<'static> {
    use discord_rich_presence::activity::{Activity, Assets, Timestamps};
    let picture = if card.picture == Picture::Gana && !unlocked {
        Picture::CalixLogo
    } else {
        card.picture
    };
    let message = if card.message == Message::Gana && !unlocked {
        Message::Aurora
    } else {
        card.message
    };
    let mut payload = Activity::new()
        .details(card.custom_details().unwrap_or_else(|| card.language.label(message.key())).to_owned())
        .assets(
            Assets::new()
                .large_image(picture.key())
                .large_text("Calix Aurora"),
        );
    if let Some(line) = card.state_line() {
        payload = payload.state(line);
    }
    if let (Some(_), Some(start)) = (card.session, card.since) {
        if (1_000_000_000..=9_999_999_999).contains(&start) {
            payload = payload.timestamps(Timestamps::new().start(start));
        }
    }
    payload
}
#[tauri::command]
pub(crate) fn discord_presence(
    webview: tauri::Webview,
    service: tauri::State<'_, Service>,
    card: Option<Card>,
) -> Result<(), String> {
    crate::auth::trusted(&webview, &["main"])?;
    let app = webview.app_handle().clone();
    service
        .update(card, move |status| {
            let _ = app.emit_to("main", "discord:status", status);
        })
        .map_err(|_| "Discord 연결을 시작하지 못했습니다.".to_owned())
}
#[cfg(test)]
mod tests {
    use super::transport::{retry_delay, run, valid_id, Client, Status, APPLICATION_ID};
    use super::*;
    use std::sync::{
        atomic::{AtomicUsize, Ordering},
        Arc,
    };
    use std::{sync::mpsc, time::Duration};
    const FIRST: Card = Card {
        picture: Picture::CalixLogo,
        message: Message::Aurora,
        session: None,
        language: Language::Ko,
        level: None,
        kind: None,
        since: None,
        subject: None,
        custom: None,
    };
    #[test]
    fn ids_and_preferences_are_closed_sets() {
        assert!(valid_id(APPLICATION_ID));
        for id in [
            "",
            "0",
            "dev",
            "1234567890123456",
            "00000000000000000",
            "99999999999999999999",
        ] {
            assert!(!valid_id(id));
        }
        for payload in [
            r#"{"picture":"gana","message":"study","course":"private"}"#,
            r#"{"picture":"calix_logo","message":"user_input"}"#,
            r#"{"picture":"https://domain","message":"read"}"#,
            r#"{"picture":"clone","message":"clone","session":"break"}"#,
        ] {
            assert!(serde_json::from_str::<Card>(payload).is_err())
        }
        assert_eq!(
            serde_json::from_str::<Card>(r#"{"picture":"calix_logo","message":"aurora"}"#).unwrap(),
            FIRST
        );
    }
    #[cfg(windows)]
    #[test]
    fn whitelist_payloads_do_not_share_user_details_or_links() {
        use serde_json::{json, to_value};
        for name in ["calix_logo", "clone", "lisette", "gana", "orchard"] {
            let card: Card =
                serde_json::from_value(json!({"picture":name,"message":"aurora"})).unwrap();
            assert_eq!(
                to_value(activity_for(&card, true)).unwrap(),
                json!({"details":"Calix Aurora 사용 중",
                       "assets":{"large_image":name,"large_text":"Calix Aurora"}})
            );
        }
        let card = Card {
            session: Some(Session::Pomodoro),
            picture: Picture::Clone,
            message: Message::Clone,
            since: Some(1777777777),
            ..FIRST
        };
        for language in [
            Language::Ko,
            Language::En,
            Language::Ja,
            Language::Hans,
            Language::Hant,
            Language::De,
            Language::Es,
            Language::Fr,
            Language::Pt,
            Language::Vi,
            Language::Ru,
            Language::Ar,
        ] {
            for k in [
                "aurora", "study", "read", "clone", "lisette", "gana", "orchard", "pomodoro",
                "focus",
            ] {
                assert!((2..=128).contains(&language.label(k).len()));
                assert_ne!(language.label(k), "Calix Aurora");
            }
        }
        let data = to_value(activity(&card)).unwrap();
        assert_eq!(data["details"], "클로네 로랑과 함께 공부하는 중");
        assert_eq!(data["timestamps"]["start"], 1777777777);
        assert_eq!(data["state"], "뽀모도로 집중 세션");
        assert_eq!(data.as_object().unwrap().len(), 4);
    }
    #[cfg(windows)]
    #[test]
    fn missing_unlock_masks_each_field_independently_at_send_time() {
        for (picture, message, image, copy) in [
            (Picture::Gana, Message::Gana, "calix_logo", "aurora"),
            (Picture::Gana, Message::Study, "calix_logo", "study"),
            (Picture::Clone, Message::Gana, "clone", "aurora"),
        ] {
            let card = Card {
                picture,
                message,
                ..FIRST
            };
            let sent = serde_json::to_value(activity_for(&card, false)).unwrap();
            assert_eq!(sent["assets"]["large_image"], image);
            assert_eq!(sent["details"], card.language.label(copy));
            let unlocked = serde_json::to_value(activity_for(&card, true)).unwrap();
            assert_eq!(unlocked["assets"]["large_image"], picture.key());
            assert_eq!(unlocked["details"], card.language.label(message.key()));
        }
    }
    #[cfg(windows)]
    #[test]
    fn public_text_is_explicit_and_independent_of_session_and_picture() {
        let mut card = Card {
            message: Message::Custom,
            custom: Some("한 장 더! <3".into()),
            picture: Picture::Gana,
            session: Some(Session::Pomodoro),
            level: Some(2),
            ..FIRST
        };
        let sent = |card: &Card| serde_json::to_value(activity_for(card, false)).unwrap();
        assert_eq!(sent(&card)["details"], "한 장 더! <3");
        assert_eq!(sent(&card)["assets"]["large_image"], "calix_logo");
        assert_eq!(sent(&card)["state"], "뽀모도로 집중 세션  |  Lv. 2 바나나");
        card.message = Message::Read;
        assert_eq!(sent(&card)["details"], "책 읽는 중");
        card.message = Message::Custom;
        for language in Language::all() {
            card.custom = Some(language.label("gana").into());
            assert_eq!(sent(&card)["details"], Language::Ko.label("aurora"));
        }
        for unsafe_value in ["x", "\u{200d}\u{200d}", "날씨\n메모", "x@y", "<#1234>",
            "www.site", "foo://test", "discord.gg/path", "abc\u{202e}XY",
            "Coding away at Lutein Studio ♡", "Folder\\name"] {
            card.custom = Some(unsafe_value.into());
            assert!(card.custom_details().is_none());
            assert_eq!(sent(&card)["details"], Language::Ko.label("aurora"));
        }
        card.custom = Some("共".repeat(43));
        assert!(card.custom_details().is_none());
        card.custom = Some("📚".repeat(32));
        assert_eq!(card.custom_details().unwrap().len(), 128);
    }

    #[test]
    fn subject_and_elapsed_require_active_study_and_level_is_independent() {
        let mut card = Card {
            subject: Some("미적분학".into()),
            level: Some(2),
            kind: Some(Study::Review),
            since: Some(1777777777),
            ..FIRST
        };
        assert_eq!(card.state_line().as_deref(), Some("Lv. 2 바나나"));
        #[cfg(windows)]
        assert!(serde_json::to_value(activity(&card))
            .unwrap()
            .get("timestamps")
            .is_none());
        card.session = Some(Session::Focus);
        assert_eq!(
            card.state_line().as_deref(),
            Some("미적분학 / 복습  |  Lv. 2 바나나")
        );
        for kind in [Study::Anki, Study::Reading] {
            card.kind = Some(kind);
            assert!(!card.state_line().unwrap().contains("미적분학"));
        }
        card.kind = Some(Study::Review);
        for private in [
            "a@b.com",
            "ftp://aa",
            "folder\\file",
            "x\nmemo",
            "discord.gg/invite",
            "a\u{202e}b",
        ] {
            card.subject = Some(private.into());
            assert!(card.subject().is_none());
        }
        card.subject = Some("계".repeat(16));
        for lang in [
            Language::Ko,
            Language::En,
            Language::Ja,
            Language::Hans,
            Language::Hant,
            Language::De,
            Language::Es,
            Language::Fr,
            Language::Pt,
            Language::Vi,
            Language::Ru,
            Language::Ar,
        ] {
            card.language = lang;
            for stage in 0..=30 {
                card.level = Some(stage);
                for kind in [
                    None,
                    Some(Study::Assignment),
                    Some(Study::Lecture),
                    Some(Study::Exam),
                ] {
                    card.kind = kind;
                    card.session = Some(Session::Pomodoro);
                    let line = card.state_line().unwrap();
                    assert!(line.contains("Lv.") && line.len() <= 128);
                }
            }
        }
    }

    #[test]
    fn disabled_checks_never_create_connections() {
        let service = Service::new(false);
        service
            .update(Some(FIRST), |s| assert_eq!(s, Status::Unavailable))
            .unwrap();
        assert!(service.is_idle());
        Service::new(true)
            .update(None, |s| assert_eq!(s, Status::Off))
            .unwrap();
    }
    struct Mock(mpsc::Sender<Option<Card>>);
    impl Client for Mock {
        fn set(&mut self, card: &Card) -> Result<(), ()> {
            self.0.send(Some(card.clone())).map_err(|_| ())
        }
        fn poll(&mut self) -> Result<bool, ()> {
            Ok(true)
        }
        fn clear(&mut self) {
            let _ = self.0.send(None);
        }
    }
    #[test]
    fn no_duplicate_activity_and_off_then_exit_clear() {
        let (tx, rx) = mpsc::channel();
        let (send, receive) = mpsc::channel();
        let job = std::thread::spawn(move || run(rx, || Ok(Mock(send.clone())), |_| {}));
        let next = || receive.recv_timeout(Duration::from_secs(2)).unwrap();
        tx.send(Some(FIRST)).unwrap();
        assert_eq!(next(), Some(FIRST));
        for _ in 0..15 {
            tx.send(Some(FIRST)).unwrap();
        }
        let updated = Card {
            session: Some(Session::Focus),
            ..FIRST
        };
        tx.send(Some(updated.clone())).unwrap();
        assert_eq!(next(), Some(updated));
        tx.send(None).unwrap();
        assert_eq!(next(), None);
        tx.send(Some(FIRST)).unwrap();
        assert_eq!(next(), Some(FIRST));
        drop(tx);
        job.join().unwrap();
        assert_eq!(next(), None);
        assert!(receive.try_recv().is_err());
    }
    #[test]
    fn missing_client_backs_off_even_on_changed_cards_and_off_interrupts_wait() {
        let mut delay = 0;
        for seconds in [5, 10, 20, 40, 60, 60] {
            delay = retry_delay(delay);
            assert_eq!(delay, seconds);
        }
        let counter = Arc::new(AtomicUsize::new(0));
        let observed = counter.clone();
        let (tx, rx) = mpsc::channel();
        let (report, status) = mpsc::channel();
        let job = std::thread::spawn(move || {
            run(
                rx,
                || {
                    observed.fetch_add(1, Ordering::Relaxed);
                    Err::<Mock, _>(())
                },
                move |value| report.send(value).unwrap(),
            )
        });
        tx.send(Some(FIRST)).unwrap();
        let next = || status.recv_timeout(Duration::from_secs(1)).unwrap();
        assert_eq!(next(), Status::Connecting);
        assert_eq!(next(), Status::Waiting);
        tx.send(Some(Card {
            message: Message::Read,
            ..FIRST
        }))
        .unwrap();
        tx.send(None).unwrap();
        assert_eq!(next(), Status::Off);
        drop(tx);
        job.join().unwrap();
        assert_eq!(counter.load(Ordering::Relaxed), 1);
    }
}
