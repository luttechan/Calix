"""Install verified orchard artwork without touching the user's records."""

import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
from tempfile import TemporaryDirectory, TemporaryFile
from threading import Event, Thread
from time import sleep
from zipfile import ZipFile

from learning_calendar.updates import RELEASES, version_key

MAX_BYTES = 200 * 1024 * 1024
ART_FILE = re.compile(r"[a-zA-Z0-9_-]+\.(?:png|webp|bin|svg|mp3)")
DIGEST = re.compile(r"[0-9a-f]{64}")


def manifest(raw):
    if (not isinstance(raw, dict) or not isinstance(raw.get("version"), str) or raw["version"].startswith("v")
        or not isinstance(raw.get("sha256"), str) or not DIGEST.fullmatch(raw["sha256"])
        or type(raw.get("size")) is not int or not 0 < raw["size"] <= MAX_BYTES):
        raise ValueError("과수원 콘텐츠의 버전을 확인하세요.")
    version_key(raw["version"])
    return raw


def _publish_artwork(source, target):
    # Windows may still have a just-extracted file or the active marker open.
    delays = iter((0.05, 0.1, 0.2, 0.4, 0.8))
    while True:
        try:
            source.replace(target)
            return
        except OSError as exc:
            delay = next(delays, None)
            if delay is None or getattr(exc, "winerror", None) not in (5, 32, 33):
                raise
            sleep(delay)


class OrchardPack:
    def __init__(self, folder, existing):
        self.root = folder / "orchard-content"
        self.mode = folder / "orchard-mode.json"
        self.worker = None
        self._closing = Event()
        self.error = False
        bundle = self.bundled()
        if not self.mode.exists():
            self.enable(existing or bool(bundle and bundle.is_file()))

    @staticmethod
    def bundled():
        return Path(sys.executable).parent / "calix-orchard.zip" if getattr(sys, "frozen", False) else None

    def enable(self, value):
        pending = self.mode.with_suffix(".tmp")
        pending.write_text(json.dumps(value), encoding="utf-8")
        pending.replace(self.mode)

    def status(self, spec):
        try:
            enabled = self.mode.read_text(encoding="utf-8") == "true"
        except OSError:
            enabled = False
        ready = spec is None
        if spec is not None:
            try:
                ready = (self.root / "active").read_text(encoding="ascii") == spec["sha256"] and (
                    self.root / spec["sha256"]).is_dir()
            except OSError:
                ready = False
        return {"enabled": enabled, "installed": ready,
                "busy": self.worker is not None and self.worker.is_alive(), "failed": self.error}

    def close(self):
        self._closing.set()
        if self.worker and self.worker.is_alive():
            # The HTTP peer may be idle. Do not block shutdown for a network timeout.
            self.worker.join(timeout=0.65)

    def _check_running(self):
        if self._closing.is_set():
            raise InterruptedError("Orchard install cancelled")

    def start(self, spec):
        status = self.status(spec)
        if status["installed"] or status["busy"] or self._closing.is_set():
            return status
        self.error = False
        self.worker = Thread(target=self._run, args=(spec,), daemon=True)
        self.worker.start()
        return self.status(spec)

    def _run(self, spec):
        try:
            self.root.mkdir(exist_ok=True)
            self._check_running()
            if self.root.is_symlink() or self.root.resolve().parent != self.root.parent.resolve():
                raise ValueError("Invalid orchard cache location")
            with TemporaryDirectory(prefix="download-", dir=self.root, ignore_cleanup_errors=True) as folder:
                scratch = Path(folder)
                bundled = self.bundled()
                if bundled and bundled.is_file() and bundled.stat().st_size == spec["size"]:
                    try:
                        # The archive is shared by every profile. Only explicit
                        # content removal should discard the offline installer.
                        self._install(bundled, scratch, spec)
                        return
                    except (OSError, ValueError):
                        pass
                self._check_running()
                # Windows marks this handle for deletion even if the app exits
                # during a blocked network read. It is outside the staging tree.
                with TemporaryFile(dir=self.root) as stream:
                    self._download(stream, spec)
                    self._unpack(stream, scratch, spec)
        except Exception:
            self.error = not self._closing.is_set()

    def _download(self, output, spec):
        import requests

        version = spec["version"]
        filename = f"Calix-{version}-Orchard.zip"
        for tag in (f"v{version}", version):
            self._check_running()
            with requests.get(f"{RELEASES}/download/{tag}/{filename}", stream=True, timeout=(8, 30)) as response:
                if response.status_code == 404:
                    continue
                response.raise_for_status()
                received = 0
                for block in response.iter_content(256 * 1024):
                    self._check_running()
                    received += len(block)
                    if received > spec["size"]:
                        raise ValueError("Unexpected orchard download size")
                    output.write(block)
                return
        raise ValueError("Orchard asset unavailable")

    def _install(self, archive, scratch, spec):
        with archive.open("rb") as stream:
            self._unpack(stream, scratch, spec)

    def _unpack(self, archive, scratch, spec):
        self._check_running()
        if archive.seek(0, 2) != spec["size"]:
            raise ValueError("Unexpected orchard ZIP size")
        archive.seek(0)
        if hashlib.file_digest(archive, "sha256").hexdigest() != spec["sha256"]:
            raise ValueError("Orchard ZIP failed verification")
        archive.seek(0)
        staging = scratch / "art"
        staging.mkdir()
        with ZipFile(archive) as bundle:
            files = bundle.infolist()
            if not 1 <= len(files) <= 256 or sum(file.file_size for file in files) > MAX_BYTES:
                raise ValueError("Invalid orchard archive")
            for file in files:
                self._check_running()
                if not ART_FILE.fullmatch(file.filename):
                    raise ValueError("Invalid orchard asset name")
                with bundle.open(file) as source, (staging / file.filename).open("xb") as output:
                    shutil.copyfileobj(source, output)
        version_dir = self.root / spec["sha256"]
        self._check_running()
        if not version_dir.exists():
            _publish_artwork(staging, version_dir)
        if not self._cache_directory(version_dir):
            raise ValueError("Invalid orchard cache directory")
        pending = scratch / "active"
        pending.write_text(spec["sha256"], encoding="ascii")
        _publish_artwork(pending, self.root / "active")
        for old in self.root.iterdir():
            if old != version_dir and self._cache_directory(old):
                shutil.rmtree(old, ignore_errors=True)

    def remove_art(self):
        self._remove_bundled()
        if not self.root.is_dir():
            return
        if self.root.is_symlink() or self.root.resolve().parent != self.root.parent.resolve():
            raise ValueError("Invalid orchard cache location")
        (self.root / "active").unlink(missing_ok=True)
        for directory in self.root.iterdir():
            if self._cache_directory(directory):
                shutil.rmtree(directory, ignore_errors=True)

    def _cache_directory(self, candidate):
        return (DIGEST.fullmatch(candidate.name) and candidate.is_dir() and not candidate.is_symlink()
                and candidate.resolve().parent == self.root.resolve())

    def _remove_bundled(self):
        bundled = self.bundled()
        if bundled is not None:
            try:
                bundled.unlink(missing_ok=True)
            except OSError:
                pass


def remove_records(api):
    from datetime import datetime
    from learning_calendar import assistant_bond, assistant_home, home_memories, home_fusion, home_stars
    from learning_calendar.focus_progression import PRACTICE_KEY, ROOM_BONUS_KEY
    from learning_calendar.local_backup import write_backup

    api.focus.tick()
    store = api.store
    recovery = api.folder / "recovery"
    recovery.mkdir(exist_ok=True)
    path = recovery / f"orchard-{datetime.now():%Y%m%d-%H%M%S-%f}.calix"
    write_backup(path, store, api.folder)
    with store.db:
        units = store.db.execute("SELECT COALESCE(SUM(seconds), 0) FROM focus_sessions").fetchone()[0] // 600
        for table in ("focus_feeding", "focus_petting"):
            store.db.execute(f"DELETE FROM {table}")
        keys = (home_stars.KEY, home_stars.PENDING_KEY, "focus_tier_credit",
                assistant_bond.KEY, home_memories.KEY, home_fusion.KEY, assistant_home.KEY, assistant_home.NAMES_KEY, assistant_home.CHEST_POINTS_KEY,
                assistant_home.CHEST_SLOTS_KEY, "genesis_reader_v1", "genesis_departed", PRACTICE_KEY, ROOM_BONUS_KEY, "focus_oath_baseline_seconds", "focus_care_growth",
                "focus_cheek_stress", "focus_watered_day", "focus_grape", "focus_pet_appearance", "focus_pet_pin", "focus_admin_tier",
                "focus_admin_tier_anchor", "focus_admin_pet", "focus_master_growth", "focus_test_point_adjustment", "focus_test_oath_hours")
        store.db.executemany("DELETE FROM meta WHERE key=?", [(key,) for key in keys])
        day = assistant_home.today_key()
        store.set_meta(assistant_home.KEY, json.dumps(assistant_home._fresh(day)), _commit=False)
        assistant_home.skip_existing_chest_slots(store, day)
        store.set_meta("focus_stage", "0", _commit=False)
        store.set_meta("focus_growth_baseline", json.dumps([units, 0, 0]), _commit=False)
    if hasattr(api.focus, "drops"):
        api.focus.drops = home_stars.StudyDrop(store)
    return path
