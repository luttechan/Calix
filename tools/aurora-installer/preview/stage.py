"""Collect a Windows beta build into a new directory without using a local profile."""
# SPDX-License-Identifier: AGPL-3.0-only
from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil
import zipfile

from build import ROOT, check_configuration, check_files, check_notices, digest

DESKTOP = ROOT / "desktop"
TAURI = DESKTOP / "src-tauri"


def sources(binary: Path, version: str):
    yield "Calix.exe", binary
    yield "calix-engine.exe", TAURI / "binaries/calix-engine-x86_64-pc-windows-msvc.exe"
    yield "Calix-Interpreter.exe", TAURI / "engine/Calix-Interpreter.exe"
    yield "Calix-Memoria.exe", TAURI / "engine/Calix-Memoria.exe"
    memoria = TAURI / "engine/memoria"
    if memoria.is_symlink() or memoria.is_junction():
        raise ValueError("Unexpected Memoria engine link")
    for entry in sorted(memoria.rglob("*")):
        if entry.is_symlink() or entry.is_junction() or not entry.resolve().is_relative_to(memoria.resolve()):
            raise ValueError("Unexpected link in Memoria")
        if entry.is_file():
            if (entry.suffix.lower() in {".db", ".sqlite", ".sqlite3", ".anki2", ".key", ".pdb", ".har", ".dpapi"}
                    or entry.name.lower() in {"settings.json","preferences.json","session.json"}):
                raise ValueError("Unexpected private file in Memoria")
            yield "_internal/memoria/" + entry.relative_to(memoria).as_posix(), entry
    orchard = TAURI / "engine/calix-orchard.zip"
    pack = json.loads((DESKTOP / "dist/orchard-pack.json").read_text(encoding="utf-8"))
    if (pack["version"] != version or pack["sha256"] != digest(orchard)
            or pack["size"] != orchard.stat().st_size):
        raise ValueError("Orchard and app do not match")
    with zipfile.ZipFile(orchard) as archive:
        names = archive.namelist()
        if (not names or archive.testzip() or len(names) != len(set(names))
                or any("/" in n or "\\" in n or n in (".", "..") for n in names)):
            raise ValueError("Unexpected Orchard ZIP content")
    yield "calix-orchard.zip", orchard
    for name in ("LICENSE", "LICENSES/MIT.txt", "docs/licensing.md", "THIRD_PARTY_NOTICES.md"):
        yield name, ROOT / name
    for name in ("Pretendard-OFL.txt", "PretendardJP-OFL.txt"):
        yield name, ROOT / "asset/style" / name
    internal = TAURI / "engine/_internal"
    for entry in sorted(internal.rglob("*")):
        if entry.is_symlink() or entry.is_junction() or not entry.resolve().is_relative_to(internal.resolve()):
            raise ValueError("Unexpected link in engine")
        if not entry.is_file():
            continue
        if (entry.suffix.lower() in {".db", ".sqlite", ".sqlite3", ".dpapi", ".har", ".key", ".pdb"}
                or entry.name.lower() in {"qtwebengineprocess.exe", "settings.json", "session.json"}):
            raise ValueError("Unexpected private file or debug component")
        yield "_internal/" + entry.relative_to(internal).as_posix(), entry


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path, required=True, help="Built calix-desktop.exe")
    parser.add_argument("--output", type=Path, required=True, help="New staging folder")
    args = parser.parse_args()
    config = json.loads((DESKTOP / "preview.local.json").read_text(encoding="utf-8"))
    check_configuration(config)
    check_notices(ROOT, config["version"])
    directory = args.output.resolve()
    if directory.is_relative_to(TAURI.resolve()):
        raise ValueError("Stage outside src-tauri")
    directory.mkdir(parents=True, exist_ok=False)
    app = directory / "Aurora"
    rows = []
    for name, source in sources(args.binary, config["version"]):
        if source.is_symlink() or not source.is_file():
            raise ValueError("Missing release input " + name)
        dest = app / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(source, dest)
        rows.append(f"{digest(source)}  Aurora/{name}\n")
    manifest = directory / "SHA256SUMS.txt"
    manifest.write_text("".join(rows), encoding="utf-8", newline="\n")
    files = check_files(app, manifest)
    check_notices(app, config["version"])
    print(f"Verified {len(files)} files for {config['version']}")


if __name__ == "__main__":
    main()
