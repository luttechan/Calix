fn main() {
    let index = "../.build/companion-index.json";
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("companion-index.json");
    println!("cargo:rerun-if-changed={index}");
    std::fs::write(out, std::fs::read_to_string(index).unwrap_or_else(|_| "{}".into())).unwrap();
    tauri_build::build();
}
