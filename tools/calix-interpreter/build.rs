fn main() {
    println!("cargo:rerun-if-changed=web");
    const PALETTE: &str = "../../desktop/src/glass-colors.css";
    const LIGHTS: &str = "../../desktop/src/window-lights.css";
    println!("cargo:rerun-if-changed={PALETTE}");
    println!("cargo:rerun-if-changed={LIGHTS}");
    println!("cargo:rerun-if-changed=../../desktop/src/glassScenes.ts");
    println!("cargo:rerun-if-changed=../../desktop/src/starTrails.ts");
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        let stage = std::path::Path::new("../../desktop/.build/interpreter-ui");
        assert!(stage.join("calix-light.js").is_file(), "Prepare Interpreter assets before release.");
        for entry in std::fs::read_dir("web").expect("Interpreter sources") {
            let source = entry.expect("Interpreter source");
            if !source.path().is_file() {
                continue;
            }
            let mut expected = Vec::new();
            if source.file_name() == "appearance.css" {
                expected = std::fs::read(PALETTE).expect("Calix shared palette");
                expected.push(b'\n');
                expected.extend(std::fs::read(LIGHTS).expect("Calix window controls"));
                expected.push(b'\n');
            }
            expected.extend(std::fs::read(source.path()).expect("Interpreter source bytes"));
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
