// Validate exactly the static SVG vocabulary emitted by the local chart and
// tree renderers. No linked resources, CSS, scripting, DTD, external fonts,
// processing instructions or foreign namespaces are necessary for figures.
use quick_xml::{
    events::{BytesStart, Event},
    Reader,
};

fn local_id(s: &str) -> bool {
    s.starts_with("clip") && s.len() <= 96 && s.bytes().all(|b| b.is_ascii_alphanumeric())
}
fn permitted_attr(k: &[u8], v: &str, tag: &[u8]) -> bool {
    match k {
        b"xmlns" => tag == b"svg" && v == "http://www.w3.org/2000/svg",
        b"stroke" | b"fill" => {
            matches!(v, "none" | "white" | "black" | "transparent")
                || (matches!(v.len(), 4 | 7 | 9)
                    && v.starts_with('#')
                    && v[1..].bytes().all(|b| b.is_ascii_hexdigit()))
        }
        b"clip-path" => v
            .strip_prefix("url(#")
            .and_then(|t| t.strip_suffix(")"))
            .is_some_and(local_id),
        b"id" => tag == b"clipPath" && local_id(v),
        b"font-family" => v
            .bytes()
            .all(|c| c.is_ascii_alphabetic() || matches!(c, b',' | b' ' | b'-')),
        b"font-weight" => v == "bold" || v.bytes().all(|c| c.is_ascii_digit()),
        b"text-anchor" => matches!(v, "end" | "middle" | "start"),
        b"stroke-linejoin" | b"stroke-linecap" => {
            matches!(v, "round" | "butt" | "square" | "bevel" | "miter")
        }
        b"d" => v
            .bytes()
            .all(|c| c.is_ascii_digit() || b"MmZzLlHhVvCcSsQqTtAaEe. +,-".contains(&c)),
        b"width" | b"height" | b"viewBox" | b"rx" | b"ry" | b"x" | b"y" | b"x1" | b"x2" | b"y1"
        | b"y2" | b"cx" | b"cy" | b"r" | b"stroke-width" | b"stroke-opacity" | b"fill-opacity"
        | b"opacity" | b"points" | b"stroke-dasharray" | b"font-size" => v
            .bytes()
            .all(|b| b.is_ascii_digit() || b"Ee. +,-".contains(&b)),
        _ => false,
    }
}
fn permitted_start(e: &BytesStart<'_>, root: bool) -> bool {
    let binding = e.name();
    let tag = binding.as_ref().as_bytes();
    if root {
        if tag != b"svg" {
            return false;
        }
    } else if !matches!(
        tag,
        b"g" | b"defs"
            | b"clipPath"
            | b"rect"
            | b"line"
            | b"circle"
            | b"path"
            | b"text"
            | b"polyline"
            | b"polygon"
            | b"title"
            | b"desc"
    ) {
        return false;
    }
    let mut has_xml = false;
    for opt in e.attributes() {
        let Ok(a) = opt else { return false };
        let s = a.value.as_ref();
        if !permitted_attr(a.key.as_ref().as_bytes(), s, tag) {
            return false;
        }
        if a.key.as_ref() == "xmlns" {
            has_xml = true;
        }
    }
    !root || has_xml
}
pub fn valid(data: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(data) else {
        return false;
    };
    if !text.starts_with("<svg ") || text.contains('\0') {
        return false;
    }
    let mut reader = Reader::from_str(text);
    let mut level = 0;
    let mut closed = false;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) if !closed && level < 32 && permitted_start(&e, level == 0) => {
                level += 1
            }
            Ok(Event::Empty(e)) if level > 0 && permitted_start(&e, false) => (),
            Ok(Event::End(_)) if level > 0 => {
                level -= 1;
                if level == 0 {
                    closed = true;
                }
            }
            Ok(Event::Text(t))
                if level > 0
                    || t.as_ref()
                        .as_bytes()
                        .iter()
                        .all(|b| b.is_ascii_whitespace()) =>
            {
                ()
            }
            Ok(Event::GeneralRef(r))
                if level > 0
                    && matches!(
                        r.as_ref().as_bytes(),
                        b"gt" | b"lt" | b"amp" | b"apos" | b"quot"
                    ) =>
            {
                ()
            }
            Ok(Event::Eof) => return closed,
            _ => return false,
        }
    }
}
#[cfg(test)]
mod tests {
    use super::valid;
    #[test]
    fn figures() {
        let wrap = |s: &str| {
            valid(
                format!(
                    r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 640">{s}</svg>"#
                )
                .as_bytes(),
            )
        };
        assert!(wrap(
            r##"<defs><clipPath id="clip1"><rect x="5" y="0.1" width="12" height="8"/></clipPath></defs><g clip-path="url(#clip1)"><text fill="#111">그림 &amp; 순서 &lt;x&gt;</text></g>"##
        ));
        assert!(!wrap("<image/>"));
        assert!(!wrap("<script/>"));
        assert!(!wrap("<g onload=\"\"/>"));
        assert!(!wrap("<rect fill=\"url(notlocal)\"/>"));
        assert!(!wrap("<g style=\"\"/>"));
        assert!(!wrap("<g><rect/></text>"));
        assert!(!wrap("<?xml version=\"1.0\"?>"));
        assert!(!wrap("</svg><svg>"));
        assert!(!wrap("<!DOCTYPE x>"));
    }
    #[test]
    fn exported_fixtures() {
        if let Some(dir) = std::env::var_os("SCHOLAR_FIGURES") {
            for item in std::fs::read_dir(dir).unwrap() {
                let path = item.unwrap().path();
                if path.extension().is_some_and(|e| e == "svg") {
                    assert!(valid(&std::fs::read(&path).unwrap()), "{}", path.display())
                }
            }
        }
    }
}
