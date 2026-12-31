"""App-only WebView2 migration for Calix. No browser profile or session is imported.

The exam-audio store belongs to the Calix origin. Web Storage, on the other
hand, can contain other origins, so we extract an allowlist on a disposable
copy and never unlink a file from the mixed store.
"""
from __future__ import annotations

from collections import defaultdict
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from uuid import uuid4

APP = "io.github.luttechan.calix"
WEB = Path("EBWebView/Default")
AUDIO = "http_tauri.localhost_0.indexeddb"
LOCAL = Path("Local Storage/leveldb")
PROFILE_MARK = "view-profiles-v1"
DISPLAY = "display-1.x.json"
LDB = re.compile(r"(?:CURRENT|MANIFEST-\d+|\d+\.(?:log|sst|ldb))")


def active_location(relative):
    # The full hash is retained in the backup and owner file. Chromium can
    # fail to open IndexedDB for paths longer than MAX_PATH on Windows.
    if relative.parts[:2] != ("WebView", "account-profiles"):
        return relative
    _, _, account, *parts = relative.parts
    if not re.fullmatch("[a-f0-9]{64}", account):
        raise ValueError("Unexpected account")
    return Path("WebView", "u-" + account[:24], *parts)


def bind_accounts(stage, profiles):
    from learning_calendar import secure_db
    owners = {}
    for profile in profiles:
        if profile.parts:
            key = active_location(Path("WebView") / profile) / "owner.id"
            if key in owners:
                raise ValueError("Duplicate account location")
            owners[key] = profile.name.encode("ascii")
            (stage / key).parent.mkdir(parents=True, exist_ok=True)
            secure_db.atomic_write(stage / key, owners[key])
    return owners


def browser(profile):
    # Tauri's original relative window data_directory is rooted at
    # LocalAppData/<window label>. The primary profile uses app_local_data_dir.
    return (Path("main") / APP / profile / "web" if profile.parts else Path(APP)) / WEB


def _entries(root, *, blobs=False):
    from engine_upgrade import _safe, ImportFailure, UNSAFE
    if not root:
        return
    for path in root.iterdir():
        if not blobs and path.name in {"LOCK", "LOG", "LOG.old"}:
            continue
        if blobs:
            if not re.fullmatch("[0-9a-fA-F]+", path.name):
                raise ImportFailure(UNSAFE)
            if path.is_dir():
                _safe(path, folder=True)
                yield from _entries(path, blobs=True)
                continue
        elif not LDB.fullmatch(path.name):
            # In-progress compaction/rotation is not a valid snapshot.
            raise ImportFailure(UNSAFE)
        _safe(path)
        yield path


def _valid_index(folder):
    from engine_upgrade import _safe, ImportFailure, DAMAGED
    current = folder / "CURRENT"
    if not _safe(current, optional=True) or current.stat().st_size > 96:
        raise ImportFailure(DAMAGED)
    name = current.read_text(encoding="ascii").strip()
    if not re.fullmatch(r"MANIFEST-\d+", name):
        raise ImportFailure(DAMAGED)
    manifest = folder / name
    if not _safe(manifest, optional=True) or not manifest.stat().st_size:
        raise ImportFailure(DAMAGED)


def media_files(local, profile):
    from engine_upgrade import _directory, ImportFailure, DAMAGED
    source = browser(profile)
    databases = _directory(local, source / "IndexedDB")
    if not databases:
        return
    data = _directory(databases, AUDIO + ".leveldb")
    blobs = _directory(databases, AUDIO + ".blob")
    if data is None and blobs is None:
        return
    if data is None:
        raise ImportFailure(DAMAGED)
    from engine_upgrade import _safe
    if not _safe(data / "CURRENT", optional=True):
        raise ImportFailure(DAMAGED)
    for root, is_blob in ((data, False), (blobs, True)):
        for path in _entries(root, blobs=is_blob):
            yield path, Path("WebView") / profile / WEB / path.relative_to(local / source)


def validate_media(stage, files):
    for _, relative in files:
        if relative.name == "CURRENT" and relative.parent.name == AUDIO + ".leveldb":
            _valid_index((stage / active_location(relative)).parent)


def original_location(relative):
    parts = relative.parts
    if len(parts) < 6 or parts[0] != "WebView":
        return
    idx = 3 if parts[1] == "account-profiles" else 1
    if parts[idx:idx+3] != (*WEB.parts, "IndexedDB"):
        return
    profile = Path(*parts[1:idx])
    return Path("Local") / browser(profile) / Path(*parts[idx+2:])


def display_files(local, source):
    from engine_upgrade import _directory, _profiles
    for profile in _profiles(source):
        directory = _directory(local, browser(profile) / LOCAL)
        if not directory:
            continue
        files = list(_entries(directory))
        if files:
            _valid_index(directory)
        for file in files:
            yield file, profile / file.name


def _select(work):
    # Never launch a program from the old account or a user-provided path.
    if not getattr(sys, "frozen", False):
        raise OSError("A packaged Calix application is required")
    binary = Path(sys.executable).with_name("Calix.exe")
    from engine_upgrade import _safe
    _safe(binary)
    env = {k:v for k,v in os.environ.items() if not k.startswith("WEBVIEW2_")}
    env.update(WEBVIEW2_USER_DATA_FOLDER=str(work), LOCALAPPDATA=str(work / "Local"),
               APPDATA=str(work / "Roaming"), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--disable-background-networking --no-first-run")
    try:
        child = subprocess.run([str(binary), "--preview-read-display"], cwd=binary.parent, env=env,
                               creationflags=subprocess.CREATE_NO_WINDOW, timeout=32, check=False,
                               stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise OSError("Timed out") from None
    saved = work / "selected.json"
    if child.returncode or not _safe(saved, optional=True) or saved.stat().st_size > 2 * 1024**2:
        raise OSError("Could not read Calix preferences")
    values = json.loads(saved.read_bytes())
    if not isinstance(values, dict) or not all(
        isinstance(k, str) and k.startswith(("calix-", "calix:", "calix.")) and isinstance(v, str)
        for k, v in values.items()
    ):
        raise ValueError("Incorrect preference format")
    return values


def capture(base, files, closing):
    from engine_upgrade import _hash, ImportFailure, CHANGED
    groups = defaultdict(list)
    expected = {}
    result = {}
    for source, key in files:
        groups[key.parent].append(source)
    for profile, group in groups.items():
        work = base / ("view-" + uuid4().hex)
        work.mkdir()
        try:
            for source in group:
                if closing.is_set():
                    raise ImportFailure(CHANGED)
                expected[source] = _hash(source, work / WEB / LOCAL / source.name)
            _valid_index(work / WEB / LOCAL)
            values = _select(work)
            if values:
                key = Path("WebView") / profile / DISPLAY
                result[key] = json.dumps(values, ensure_ascii=False, sort_keys=True).encode("utf-8")
        finally:
            # WebView2 can retain files for a brief time after a graceful exit.
            for _ in range(50):
                try:
                    shutil.rmtree(work)
                    break
                except OSError as error:
                    if getattr(error, "winerror", None) not in (2, 3, 5, 32, 33, 145):
                        raise
                    if not work.exists():
                        break
                    time.sleep(.08)
            if work.exists():
                raise OSError("The temporary settings view is still in use")
    return result, expected
