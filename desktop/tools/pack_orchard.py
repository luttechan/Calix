"""Move the orchard art out of the installer and pin the release ZIP digest."""

import hashlib
import json
import os
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED


def package(desktop):
    from pack_companion import split
    dist = desktop / "dist"
    split(desktop)
    source = dist / "orchard-content"
    art = sorted(source.iterdir())
    if not art or any(not path.is_file() for path in art):
        raise ValueError("Missing orchard content")
    version = json.loads((desktop / "package.json").read_text(encoding="utf-8"))["version"]
    output = desktop / ".build/packages"
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"Calix-{version}-Orchard.zip"
    pending = archive.with_suffix(".tmp")
    try:
        with ZipFile(pending, "w", ZIP_DEFLATED, compresslevel=5) as bundle:
            for path in art:
                bundle.writestr(ZipInfo(path.name), path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=5)
        with pending.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        pending.replace(archive)
    finally:
        pending.unlink(missing_ok=True)
    (dist / "orchard-pack.json").write_text(json.dumps({
        "version": version, "sha256": digest, "size": archive.stat().st_size,
    }), encoding="utf-8")
    if os.environ.get("CALIX_ORCHARD_FULL") == "1":
        staged = desktop / "src-tauri/engine/calix-orchard.zip"
        staged.parent.mkdir(parents=True, exist_ok=True)
        copyfile(archive, staged)
    for path in art:
        path.unlink()
    source.rmdir()
    return archive


if __name__ == "__main__":
    print(package(Path(__file__).resolve().parents[1]))
