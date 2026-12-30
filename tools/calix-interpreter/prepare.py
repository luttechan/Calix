"""Stage the local PDF.js distribution and build the Tauri PDF reader."""
import argparse
import base64
import hashlib
import os
import json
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


def tools():
    # No CDN requests at runtime. Only explicitly named files from integrity-
    # checked archives are staged, and no npm install or lifecycle hooks run.
    packages = json.loads((READER / "packages.json").read_text("utf-8"))
    cache = Path(os.environ.get("INTERPRETER_VENDOR", BUILD / "interpreter-packages"))
    cache.mkdir(exist_ok=True, parents=True)
    files = {
        "pdf-lib": {"dist/pdf-lib.esm.min.js": "pdf-lib.js", "LICENSE.md": "pdf-lib-LICENSE.txt"},
        "@pdf-lib/fontkit": {"dist/fontkit.umd.min.js": "fontkit.js"},
        "fflate": {"esm/browser.js": "fflate.js", "LICENSE": "fflate-LICENSE.txt"},
        "tesseract.js": {
            "dist/tesseract.esm.min.js": "tesseract.js",
            "dist/worker.min.js": "ocr/worker.min.js",
            "dist/worker.min.js.LICENSE.txt": "ocr/worker-LICENSE.txt",
            "dist/tesseract.min.js.LICENSE.txt": "ocr/runtime-LICENSE.txt",
            "LICENSE.md":"ocr/tesseract-LICENSE.txt"
        },
        "tesseract.js-core": {
            "tesseract-core-lstm.wasm.js":"ocr/tesseract-core-lstm.wasm.js",
            "LICENSE":"ocr/core-LICENSE.txt"
        },
    }
    for lang in ("eng", "kor", "jpn", "jpn_vert"):
        name = f"{lang}.traineddata.gz"
        files[f"@tesseract.js-data/{lang}"] = {f"4.0.0_best_int/{name}": f"ocr/{name}"}
    for name, targets in files.items():
        meta = packages[name]
        package=cache/meta["file"]
        if not meta["url"].startswith("https://registry.npmjs.org/") or package.parent != cache:
            raise ValueError(name)
        if package.is_file():
            data=package.read_bytes()
        else:
            with urllib.request.urlopen(meta["url"], timeout=120) as r:
                data=r.read(27000000)
        if hashlib.sha512(data).digest() != base64.b64decode(meta["sha512"]):
            raise ValueError(f"{name} package integrity check failed")
        if not package.exists():
            with package.open("xb") as out:
                out.write(data)
        with tarfile.open(package, "r:gz") as tar:
            for member, target in targets.items():
                entry=tar.getmember("package/"+member)
                if not entry.isfile() or entry.size>24000000:
                    raise ValueError(member)
                dest=WEB/target
                if dest.resolve()!=dest or WEB not in dest.parents:
                    raise ValueError(target)
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_bytes(tar.extractfile(entry).read())
    notices = []
    for name, meta in packages.items():
        notices.append(f"{name} {meta['version']} ({meta['license']})  {meta['url']}")
    notices.append("Tesseract traineddata: tessdata / tessdata_fast, Apache 2.0, https://github.com/tesseract-ocr/tessdata_fast")
    (WEB/"THIRD-PARTY.txt").write_text("\n".join(notices),encoding="utf-8")


def assets():
    WEB.mkdir(exist_ok=True, parents=True)
    for item in (READER / "web").iterdir():
        if item.is_file():
            shutil.copyfile(item, WEB / item.name)
    shutil.copyfile(ROOT / "asset/icons/interpreter.svg", WEB / "calix.svg")
    shutil.copyfile(DESKTOP / "src/tool-intro.css", WEB / "tool-intro.css")
    for name in ("CalixWordmark.woff2", "OFL-WantedSans.txt"):
        shutil.copyfile(ROOT / "asset/style" / name, WEB / name)
    version = json.loads((DESKTOP / "package.json").read_text(encoding="utf-8"))["version"]
    (WEB / "Calix-source.txt").write_text(
        f"Calix Aurora {version} / AGPL-3.0-only\n"
        f"https://github.com/luttechan/Calix/archive/refs/tags/v{version}.zip\n\n"
        + (ROOT / "docs/licensing.md").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    shutil.copyfile(ROOT / "LICENSE", WEB / "Calix-AGPL-3.0-only.txt")
    shutil.copyfile(ROOT / "LICENSES/MIT.txt", WEB / "Calix-earlier-MIT.txt")
    shutil.copyfile(ROOT / "THIRD_PARTY_NOTICES.md", WEB / "Calix-components.txt")
    # Ship the desktop palette in the screen-only stylesheet. The source
    # document remains readable offline even before the bundle is prepared.
    # Preserve source line endings so build.rs can verify both inputs byte-for-byte.
    palette = (DESKTOP / "src/glass-colors.css").read_bytes()
    appearance = (READER / "web/appearance.css").read_bytes()
    lights = (DESKTOP / "src/window-lights.css").read_bytes()
    (WEB / "appearance.css").write_bytes(palette + b"\n" + lights + b"\n" + appearance)
    # Fontkit can switch from long loca to short loca during subsetting.
    # A short offset addresses two-byte words. Align the staged glyphs first
    # so that an odd original offset cannot shift the next outline by a byte.
    from fontTools.ttLib import TTFont

    with TTFont(ROOT / "asset/style/CalixSans-Medium.ttf", recalcTimestamp=False) as face:
        face["glyf"].padding = 2
        face.save(WEB / "CalixSans-Medium.ttf")
    with TTFont(WEB / "CalixSans-Medium.ttf") as face:
        if any(offset % 2 for offset in face["loca"].locations):
            raise ValueError("Unaligned PDF glyph offsets")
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
    tools()
    for module in sorted((Path(__file__).parent / "web").glob("*.js")):
        try:
            subprocess.run(["node", "--input-type=module", "--check"], input=module.read_bytes(), check=True)
        except subprocess.CalledProcessError as exc:
            raise ValueError(f"Invalid browser module: {module.name}") from exc
    subprocess.run(["node", "tools/prepare_writer.mjs"], cwd=DESKTOP, check=True)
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
