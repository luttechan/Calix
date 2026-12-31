use std::{fs, path::Path};
fn main() {
    let stage = Path::new("../../desktop/.build/memoria-ui");
    fs::create_dir_all(stage).expect("Memoria web folder");
    println!("cargo:rerun-if-changed=frontend");
    for (source, file) in [
        ("frontend/index.html", "index.html"),
        ("frontend/anki-styles.js", "anki-styles.js"),
        (
            "../../desktop/node_modules/katex/dist/katex.min.js",
            "katex.min.js",
        ),
        ("frontend/cards.js", "cards.js"),
        ("frontend/iris.js", "iris.js"),
        ("frontend/exam.js", "exam.js"),
        ("frontend/study.css", "study.css"),
        ("frontend/study-tools.js", "study-tools.js"),
        ("frontend/exchange.js", "exchange.js"),
        ("frontend/editor.js", "editor.js"),
        ("frontend/batch.js", "batch.js"),
        ("frontend/study-options.js", "study-options.js"),
        ("frontend/memoria.css", "memoria.css"),
        ("frontend/memoria.js", "memoria.js"),
        ("frontend/icons.js", "icons.js"),
        ("../../desktop/src/tool-intro.css", "tool-intro.css"),
        ("../../desktop/src/window-lights.css", "window-lights.css"),
        ("../../asset/icons/memoria.svg", "memoria.svg"),
        (
            "../../asset/style/CalixWordmark.woff2",
            "CalixWordmark.woff2",
        ),
        (
            "../../asset/style/PretendardVariable.ttf",
            "PretendardVariable.ttf",
        ),
    ] {
        println!("cargo:rerun-if-changed={source}");
        fs::copy(source, stage.join(file))
            .unwrap_or_else(|e| panic!("Memoria asset {source}: {e}"));
    }
    println!("cargo:rerun-if-changed=../../asset/icons/memoria.ico");
    println!("cargo:rerun-if-changed=../../desktop/package.json");
    tauri_build::build();
}
