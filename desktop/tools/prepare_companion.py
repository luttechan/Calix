"""Restore Aurora's pinned Companion media inputs without importing any external code."""

from __future__ import annotations

import argparse
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import re
import ssl
from shutil import copyfileobj
from tempfile import TemporaryDirectory, TemporaryFile
from urllib.request import urlopen
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
DEST = HERE.parent / "src" / "assets"
MEDIA = re.compile(r"orchard-(?:companion|genesis|film|memo)-[A-Za-z0-9_-]+\.(?:mp3|png|webp|json)")


# Only replace an unmodified, previously pinned input in an existing checkout.
PREVIOUS_MENU = (148869, "2ce4acc2ee9cf345262e27e22cbad0e378506f5bf501cf65a63c911eb6a9c7ca")
MENU = "orchard-companion-menu.mp3"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check(path, expected):
    if path.is_symlink() or not path.is_file() or path.stat().st_size != expected[0] or digest(path) != expected[1]:
        raise ValueError(f"Companion input differs from the pinned source: {path.name}")


def fetch(version, target):
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid Companion version")
    url = f"https://github.com/luttechan/Calix-Companion/archive/refs/tags/v{version}.zip"
    # Match the CA bundle used by the desktop updater, including on Windows
    # hosts with an expired intermediate in their local trust store.
    try:
        from certifi import where
    except ImportError:
        context = ssl.create_default_context()
    else:
        context = ssl.create_default_context(cafile=where())
    with closing(urlopen(url, timeout=90, context=context)) as response:
        while chunk := response.read(1024 * 1024):
            if target.tell() + len(chunk) > 1024 ** 3:
                raise ValueError("Companion archive too large")
            target.write(chunk)
    target.seek(0)


def restore(source=None, dest=DEST, lock=HERE / "companion-media.json"):
    spec = json.loads(lock.read_bytes())
    files = spec["files"]
    if not files or not all(MEDIA.fullmatch(name) and (not name.endswith(".json") or
            name == "orchard-companion-poses.json") for name in files):
        raise ValueError("Invalid media list")
    if len(set(name.lower() for name in files)) != len(files):
        raise ValueError("Ambiguous media list")
    missing = {}
    refresh_menu = False
    dest.mkdir(parents=True, exist_ok=True)
    for name, expected in files.items():
        path = dest / name
        if (name == MENU and spec["version"] == "1.0.4" and not path.is_symlink()
                and path.is_file() and path.stat().st_size == PREVIOUS_MENU[0]):
            check(path, PREVIOUS_MENU)
            refresh_menu = True
            missing[name] = expected
        elif path.exists() or path.is_symlink():
            check(path, expected)
        else:
            missing[name] = expected
    if not missing:
        return
    with TemporaryDirectory(dir=dest.parent) as temp:
        stage = Path(temp)
        if source is not None:
            for name, expected in missing.items():
                path = source / "assets" / name
                check(path, expected)
                with path.open("rb") as inp, (stage / name).open("xb") as out:
                    copyfileobj(inp, out)
        else:
            with TemporaryFile() as archive:
                fetch(spec["version"], archive)
                with ZipFile(archive) as z:
                    prefix = f'Calix-Companion-{spec["version"]}/assets/'
                    for name, expected in missing.items():
                        member = z.getinfo(prefix + name)
                        if member.file_size != expected[0]:
                            raise ValueError(f"Incorrect archived length: {name}")
                        with z.open(member) as inp, (stage / name).open("xb") as out:
                            copyfileobj(inp, out)
        # Nothing is published until the entire input set is verified.
        for name, expected in missing.items():
            check(stage / name, expected)
        for name in missing:
            if refresh_menu and name == MENU:
                check(dest / name, PREVIOUS_MENU)
                os.replace(stage / name, dest / name)
                continue
            try:
                os.link(stage / name, dest / name)
            except FileExistsError:
                check(dest / name, missing[name])
    print(f'Companion {spec["version"]}: restored {len(missing)} files')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=os.environ.get("CALIX_COMPANION_SOURCE"),
                        help="Local checkout of luttechan/Calix-Companion at the pinned release tag")
    restore(parser.parse_args().source)
