"""Stage the optional, immutable story/character content for the desktop build."""
import hashlib
import json
from pathlib import Path
import re
from shutil import copyfile

VERSION = "1.0.1"
ASSET = re.compile(r"[a-zA-Z0-9_-]{1,180}\.(?:js|css|bin|png|webp|svg|mp3)")


def describe(path):
    with path.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
    size = path.stat().st_size
    if not 0 < size <= 20 * 1024 * 1024:
        raise ValueError(path.name)
    return [size, digest]


def encoded(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode("ascii")


def stage_index(desktop, data):
    # build_desktop prepares the sidecar first. In CI it can also be frozen last.
    # Pin exactly the same WebView bundle in the native host and frozen engine.
    targets = [desktop / ".build"]
    internal = desktop / "src-tauri/engine/_internal"
    if internal.is_dir():
        targets.append(internal)
    for folder in targets:
        target = folder / "companion-index.json"
        pending = target.with_suffix(".tmp")
        try:
            pending.write_bytes(data)
            pending.replace(target)
        finally:
            pending.unlink(missing_ok=True)


def split(desktop):
    source = desktop / "dist/companion"
    paths = sorted(source.iterdir())
    if any(not p.is_file() or p.is_symlink() or not ASSET.fullmatch(p.name) for p in paths):
        raise ValueError("Unexpected file in companion")
    table = {p.name: describe(p) for p in paths}
    if len({k.lower() for k in table}) != len(paths):
        raise ValueError("Duplicate path")
    for group in ("Reader-", "CompanionStage-", "Graduation-"):
        if not any(k.startswith(group) and k.endswith(".js") for k in table):
            raise ValueError("Missing module " + group)
    for group in ("orchard-genesis-", "orchard-film-", "orchard-companion-"):
        for original in (desktop / "src/assets").glob(group + "*"):
            if not any(k.startswith(original.stem+"-") for k in table):
                raise ValueError("Missing artwork: " + original.name)
    build = desktop / ".build"
    stage = build / "companion"
    stage.mkdir(parents=True, exist_ok=True)
    for path in paths:
        copyfile(path, stage / path.name)
    metadata = stage / "companion.json"
    metadata.write_bytes(encoded(dict(product="Calix Companion", version=VERSION,
                                      manifest=hashlib.sha256(encoded(table)).hexdigest())))
    table[metadata.name] = describe(metadata)
    stage_index(desktop, encoded(table))
    for path in paths:
        path.unlink()
    source.rmdir()
    print("Companion", VERSION, len(table), sum(row[0] for row in table.values()))
    return stage
