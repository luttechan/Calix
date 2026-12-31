use std::{collections::BTreeMap, env, fs, path::{Path, PathBuf}};

type Index = BTreeMap<String, (u64, String)>;

fn main() {
    let index = "../.build/companion-index.json";
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    println!("cargo:rerun-if-changed={index}");
    println!("cargo:rerun-if-changed=src/companion-1.0.2.json");
    println!("cargo:rerun-if-changed=src/companion-lisette-1.0.2.json");
    println!("cargo:rerun-if-changed=src/companion-polish-1.0.2.json");
    let spec=fs::read_to_string(index).unwrap_or_else(|_| "{}".into());
    fs::write(out.join("companion-index.json"), &spec).unwrap();

    // Aurora's chunk names depend on the rest of its JS graph. A change in
    // Aurora must not make the separately published Companion unusable.
    let current:Index=serde_json::from_str(&spec).unwrap();
    let published:Index=serde_json::from_str(include_str!("src/companion-1.0.2.json")).unwrap();
    let lisette: Index = serde_json::from_str(include_str!("src/companion-lisette-1.0.2.json")).unwrap();
    let polish: Index = serde_json::from_str(include_str!("src/companion-polish-1.0.2.json")).unwrap();
    let mut source=String::from("fn patch_asset(name: &str) -> Option<&'static [u8]> { match name {\n");
    for (name,digest) in current {
        // A local asset is sufficient only if every supported build contains those exact bytes.
        if name == "companion.json"
            || [&published, &lisette, &polish].iter().all(|manifest| manifest.get(&name) == Some(&digest)) {
            continue;
        }
        assert!(!name.starts_with('.') && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b)));
        let file=Path::new("../.build/companion").join(&name);
        println!("cargo:rerun-if-changed={}", file.display());
        let path=fs::canonicalize(file).expect("Stage the Companion files before building Aurora");
        source.push_str(&format!("    {name:?} => Some(include_bytes!({path:?})),\n"));
    }
    source.push_str("    _ => None,\n} }\n");
    fs::write(out.join("companion_patch.rs"), source).unwrap();
    tauri_build::build();
}
