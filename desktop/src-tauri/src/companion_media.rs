//! Stable logical asset names and signed, content-only Companion installations.
use super::{file, Index};
use serde::Deserialize;
use std::{fs, path::Path, sync::{Arc, Mutex}};

#[derive(Deserialize)]
struct Envelope {
    signed: String,
    signature: String,
}

#[derive(Deserialize)]
pub(super) struct Catalogue {
    product: String,
    kind: String,
    schema: u16,
    pub version: String,
    pub files: Index,
}

fn stable(version: &str) -> bool {
    let mut values = [0u32; 3];
    let mut parts = version.split('.');
    for value in &mut values {
        let Some(part) = parts.next() else { return false };
        if part.len() > 5 || part.is_empty() || part.len() > 1 && part.starts_with('0') ||
            !part.bytes().all(|b| b.is_ascii_digit()) {
            return false;
        }
        let Ok(n) = part.parse() else { return false };
        *value = n;
    }
    parts.next().is_none() && values >= [1, 0, 3]
}

fn media(name: &str) -> bool {
    let Some((stem, ext)) = name.rsplit_once('.') else {return false};
    (matches!(ext, "png" | "webp" | "mp3") || name == "orchard-companion-poses.json") &&
        ["orchard-companion-", "orchard-genesis-", "orchard-memo-", "orchard-film-"].iter()
            .any(|p| stem.starts_with(p)) &&
        stem.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

// Only reference a media key already requested by the compiled application.
// Vite hashes are eight URL-safe characters, some of which may be '-'.
fn logical_name(name: &str) -> Option<String> {
    let (stem, ext) = name.rsplit_once('.')?;
    let (source, suffix) = stem.split_at_checked(stem.len().checked_sub(9)?)?;
    if !suffix.starts_with('-') || !suffix.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-'| b'_')) {
        return None;
    }
    let key = format!("{source}.{ext}");
    media(&key).then_some(key)
}

#[cfg(windows)]
fn verify_signature(data: &[u8], signature: &str) -> bool {
    use sha2::{Digest, Sha256};
    use windows::Win32::Security::Cryptography::*;
    // Public P-256 point (X || Y), corresponding to companion_protocol.PUBLIC_KEY.
    const POINT: [u8;64] = [0x9c, 0x42, 0x3c, 0xad, 0xf6, 0x15, 0x7d, 0x24, 0xde, 0xd1, 0xa2, 0xa3, 0x34, 0x38, 0x27, 0xe9, 0x28, 0x35, 0xec, 0xa2, 0x3d, 0xc9, 0xb8, 0x35, 0xd7, 0xf6, 0x35, 0xe7, 0x4c, 0x05, 0xd6, 0x17, 0x72, 0x77, 0xf6, 0x83, 0xfb, 0xc3, 0x3e, 0x41, 0x49, 0xcc, 0x85, 0x49, 0xa6, 0xe0, 0x5e, 0xb0, 0x47, 0xbb, 0x54, 0x36, 0x5a, 0x72, 0xc5, 0x68, 0x99, 0x4a, 0x42, 0xea, 0x72, 0x2e, 0x68, 0xdb];
    if signature.len() != 128 || !signature.is_ascii() {
        return false;
    }
    let mut raw = [0; 64];
    for (i, byte) in raw.iter_mut().enumerate() {
        let Ok(n) = u8::from_str_radix(&signature[2*i..2*i+2], 16) else {return false};
        *byte = n;
    }
    let mut blob = Vec::with_capacity(72);
    blob.extend(BCRYPT_ECDSA_PUBLIC_P256_MAGIC.to_le_bytes());
    blob.extend(32u32.to_le_bytes());
    blob.extend(POINT);
    let hash = Sha256::digest(data);
    let mut provider = BCRYPT_ALG_HANDLE::default();
    let mut key = BCRYPT_KEY_HANDLE::default();
    // SAFETY: All byte slices outlive the calls, handles are destroyed once
    // and only after their respective provider calls have succeeded.
    unsafe {
        if BCryptOpenAlgorithmProvider(&mut provider, BCRYPT_ECDSA_P256_ALGORITHM, None,
                                      BCRYPT_OPEN_ALGORITHM_PROVIDER_FLAGS(0)).is_err() {
            return false;
        }
        let imported = BCryptImportKeyPair(provider, None, BCRYPT_ECCPUBLIC_BLOB, &mut key, &blob, 0).is_ok();
        let valid = imported && BCryptVerifySignature(key, None, &hash, &raw, BCRYPT_FLAGS(0)).is_ok();
        if imported { let _ = BCryptDestroyKey(key); }
        let _ = BCryptCloseAlgorithmProvider(provider, 0);
        valid
    }
}

#[cfg(not(windows))]
fn verify_signature(_: &[u8], _: &str) -> bool {
    false
}

fn decode(raw: &[u8]) -> Option<Catalogue> {
    let env: Envelope = serde_json::from_slice(raw).ok()?;
    if !env.signed.is_ascii() || !verify_signature(env.signed.as_bytes(), &env.signature) {
        return None;
    }
    let doc: Catalogue = serde_json::from_str(&env.signed).ok()?;
    if doc.product != "Calix Companion" || doc.kind != "content" || doc.schema != 1 ||
        !stable(&doc.version) || doc.files.is_empty() || !doc.files.keys().all(|k| media(k)) {
        return None;
    }
    Some(doc)
}

fn ordinary_dir(path: &Path) -> bool {
    let Ok(info) = fs::symlink_metadata(path) else { return false };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if info.file_attributes() & 0x400 != 0 { return false; }
    }
    info.is_dir() && !info.file_type().is_symlink()
}

pub(super) fn receipt(root: &Path) -> Option<Arc<Catalogue>> {
    type Last = Option<(Vec<u8>, Arc<Catalogue>)>;
    static CACHE: Mutex<Last> = Mutex::new(None);
    let content = root.join("content");
    if !ordinary_dir(root) || !ordinary_dir(&content) { return None; }
    let path = content.join("companion.json");
    let info = fs::symlink_metadata(&path).ok()?;
    if !info.is_file() || info.len() > 131072 { return None; }
    let raw = fs::read(path).ok()?;
    if raw.len() as u64 != info.len() {return None;}
    let mut cache = CACHE.lock().ok()?;
    if let Some((known, catalogue)) = cache.as_ref() {
        if &raw == known { return Some(catalogue.clone()); }
    }
    let catalogue = Arc::new(decode(&raw)?);
    *cache = Some((raw, catalogue.clone()));
    Some(catalogue)
}

impl Catalogue {
    pub(super) fn read(&self, root: &Path, key: &str) -> Option<Vec<u8>> {
        file(&root.join("content"), &logical_name(key)?, &self.files)
    }

    pub(super) fn supports(&self, root: &Path, required: &Index) -> bool {
        required.keys().filter(|k| *k != "companion.json").all(|k| self.read(root, k).is_some())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_and_canonical_media_only() {
        for name in ["1.0.3", "1.11.0", "2.0.0"] {assert!(stable(name));}
        for name in ["1.0.2","01.0.4","1.0.3-rc1", "2", "+2.0.0", "1.1.1.0"] {assert!(!stable(name));}
        assert_eq!(logical_name("orchard-companion-gana-pose5-a_b-c--2.webp").as_deref(),
                   Some("orchard-companion-gana-pose5.webp"));
        assert_eq!(logical_name("orchard-companion-poses-01234567.json").as_deref(),
                   Some("orchard-companion-poses.json"));
        for name in ["../orchard-companion-foo-01234567.png", "orchard-companion-foo-01234567.js",
            "orchard-companion-foo-01234567.json", "app-01234567.webp", "companion.json", "orchard-memo-z-12.png"] {
            assert!(logical_name(name).is_none(), "{name}");
        }
        assert!(decode(br#"{"signed":"{}","signature":"bad"}"#).is_none());
        assert!(!verify_signature(b"{}", &"0".repeat(128)));
    }

    #[cfg(windows)]
    #[test]
    fn release_installation_matches_the_host_when_staged() {
        let Some(root) = std::env::var_os("CALIX_COMPANION_TEST_DIR") else { return };
        let path = Path::new(&root);
        let doc = receipt(path).expect("valid staged production signature");
        assert!(!super::super::index().is_empty());
        assert!(doc.supports(path, super::super::index()));
        assert_eq!(super::super::compatible_probe(path).state, "verified");
        let raw = fs::read(path.join("content/companion.json")).unwrap();
        let mut tampered: serde_json::Value = serde_json::from_slice(&raw).unwrap();
        tampered["signed"] = serde_json::Value::String(format!("{} ", tampered["signed"].as_str().unwrap()));
        assert!(decode(&serde_json::to_vec(&tampered).unwrap()).is_none());
    }
}
