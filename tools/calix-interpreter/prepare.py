"""Stage the local PDF.js distribution and build the Tauri PDF reader."""
import argparse
import base64
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import urllib.request

READER = Path(__file__).resolve().parent
ROOT = READER.parents[1]
DESKTOP = ROOT / "desktop"
BUILD = DESKTOP / ".build"
WEB = BUILD / "interpreter-ui"
PDFJS = "6.5.438"
INTEGRITY = "vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=="
FILE = f"pdfjs-dist-{PDFJS}.tgz"


def get_package():
    package = Path(os.environ.get("CALIX_PDFJS_PACKAGE", BUILD / FILE))
    if package.is_file():
        data = package.read_bytes()
    else:
        with urllib.request.urlopen("https://registry.npmjs.org/pdfjs-dist/-/" + FILE, timeout=60) as r:
            data = r.read(25_000_000)
    if hashlib.sha512(data).digest() != base64.b64decode(INTEGRITY):
        raise ValueError("PDF.js integrity check failed")
    if not package.is_file():
        with package.open("xb") as f:
            f.write(data)
    return package


def assets():
    WEB.mkdir(exist_ok=True, parents=True)
    for item in (READER / "web").iterdir():
        if item.is_file():
            shutil.copyfile(item, WEB / item.name)
    shutil.copyfile(ROOT / "asset/icons/calix.svg", WEB / "calix.svg")
    for name in ("CalixVariable.woff2", "Pretendard-OFL.txt"):
        shutil.copyfile(DESKTOP / "public/assets/fonts" / name, WEB / name)
    files = {
        "legacy/build/pdf.min.mjs": "pdf.js",
        "legacy/build/pdf.worker.min.mjs": "pdf.worker.js",
        "LICENSE": "PDFJS-LICENSE.txt",
    }
    with tarfile.open(get_package(), "r:gz") as tgz:
        for entry in tgz:
            if not entry.isfile() or not entry.name.startswith("package/"):
                continue
            key = entry.name[len("package/"):]
            if key in files:
                name = files[key]
            elif key.startswith(("cmaps/", "standard_fonts/", "wasm/", "iccs/")):
                if "quickjs" in key.lower():  # No PDF scripting engine
                    continue
                name = key
            else:
                continue
            dest = WEB / name
            if dest.resolve() != dest or WEB not in dest.parents:
                raise ValueError("Unexpected PDF.js asset")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(tgz.extractfile(entry).read())
    for name in (*files.values(), "cmaps/Adobe-Korea1-UCS2.bcmap", "wasm/openjpeg.wasm"):
        if not (WEB / name).is_file():
            raise FileNotFoundError(name)
    print(f"Prepared offline PDF.js {PDFJS}")


def build():
    assets()
    target = Path(os.environ.get("CARGO_TARGET_DIR", BUILD / "setup-target")).resolve()
    subprocess.run(["cargo", "build", "--release", "--locked", "--target-dir", str(target)],
                   cwd=READER, check=True)
    output = DESKTOP / "src-tauri/engine/Calix-Interpreter.exe"
    output.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(target / "release/calix-interpreter.exe", output)
    print("Calix Interpreter Tauri ready")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--assets-only", action="store_true")
    if parser.parse_args().assets_only:
        assets()
    else:
        build()
