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
        for (original, copy) in [
            ("../../asset/icons/interpreter.svg", "calix.svg"),
            ("../../desktop/src/tool-intro.css", "tool-intro.css"),
            ("../../asset/style/CalixWordmark.woff2", "CalixWordmark.woff2"),
            ("../../asset/style/OFL-WantedSans.txt", "OFL-WantedSans.txt"),
            ("../../LICENSE", "Calix-AGPL-3.0-only.txt"),
            ("../../LICENSES/MIT.txt", "Calix-earlier-MIT.txt"),
            ("../../THIRD_PARTY_NOTICES.md", "Calix-components.txt"),
        ] {
            println!("cargo:rerun-if-changed={original}");
            assert_eq!(
                std::fs::read(stage.join(copy)).expect("Prepare Interpreter assets"),
                std::fs::read(original).expect("Missing license source"),
                "Refresh Interpreter assets with prepare.py --assets-only"
            );
        }
        println!("cargo:rerun-if-changed=../../docs/licensing.md");
        let about = std::fs::read_to_string(stage.join("Calix-source.txt")).expect("Source notice").replace("\r\n", "\n");
        let version = env!("CARGO_PKG_VERSION");
        assert!(about.contains(&format!("/archive/refs/tags/v{version}.zip"))
            && about.ends_with(&std::fs::read_to_string("../../docs/licensing.md")
                .expect("License scope").replace("\r\n", "\n")),
            "Refresh the source link and license scope with prepare.py --assets-only");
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
