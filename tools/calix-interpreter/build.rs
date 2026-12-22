fn main() {
    println!("cargo:rerun-if-changed=web");
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        let stage = std::path::Path::new("../../desktop/.build/interpreter-ui");
        for entry in std::fs::read_dir("web").expect("Interpreter sources") {
            let source = entry.expect("Interpreter source");
            if !source.path().is_file() {
                continue;
            }
            let expected = std::fs::read(source.path()).expect("Interpreter source bytes");
            let asset = stage.join(source.file_name());
            if std::fs::read(&asset).ok().as_deref() != Some(expected.as_slice()) {
                panic!(
                    "Missing or stale {}. Run tools/calix-interpreter/prepare.py --assets-only first.",
                    asset.display()
                );
            }
        }
    }
    tauri_build::build()
}
