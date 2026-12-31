"""Opt-in 1.x transfer to an isolated profile, with reversible selection.

Never open the old database through SQLite (even a read can recover a journal).
Only create/open databases under an exclusive, new local staging directory.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import threading
import time
from uuid import uuid4

from learning_calendar import secure_db
from engine_upgrade_files import PinnedRecords
import engine_upgrade_views as views

DATA = Path("LutteLaurent/Calix")
PREVIEW = Path("LutteLaurent/Calix-2-Local")
PRIOR = Path("BUFS-LearningTools/BUFS Learning Calendar")
PROFILES = "account-profiles"
RECOVERY = "recovery-1.x"
PENDING = "cleanup-pending"
SEAL = "manifest.json"
SKIP = frozenset({
    "calix-cloud.dpapi", "canvas_session.dpapi", "account-switch.dpapi", "aurora-link",
    "orchard-content", "browser", "logs", "cache", "webview", "webview2", "ebwebview",
    "crashpad", "updates", "temp", "tmp", "qa-badge-issuer.dpapi", "qa-tester-local.dpapi",
})
# Import the local data only. In particular, don't clone cookies, sessions,
# machine identity, executable content, or a stale legacy migration flag.
TOOLS = (
    ("io.github.luttechan.calix.interpreter", "CalixInterpreter", "library"),
    ("io.github.luttechan.calix.scholar", "CalixScholar", "projects"),
    ("io.github.luttechan.calix", "io.github.luttechan.calix", "appearance"),
)
CHANGED = "이전 기록이 변경됐습니다. Calix 1.x를 종료한 뒤 다시 시도하세요."
DAMAGED = "기록을 확인하지 못했습니다. 원본을 보존하고 가져오기를 중단했습니다."
UNSAFE = "기록 폴더에 연결된 경로나 잘못된 파일이 있습니다."
UNAVAILABLE = "이전 기록의 위치를 확인하세요."
BUSY = "진행 중인 작업을 마친 뒤 다시 시도하세요."
SPACE = "저장 공간이 부족합니다. 여유 공간을 확보한 뒤 다시 시도하세요."
BLOCKED = "기록을 읽지 못했습니다. Calix 1.x와 문서 도구를 종료하고 저장 공간과 접근 권한을 확인하세요."


class ImportFailure(ValueError):
    pass


def _safe(path: Path, *, folder=False, optional=False):
    try:
        item = path.lstat()
    except FileNotFoundError:
        if optional:
            return False
        raise ImportFailure(CHANGED) from None
    if (getattr(item, "st_file_attributes", 0) & 0x400
            or not (stat.S_ISDIR if folder else stat.S_ISREG)(item.st_mode)):
        raise ImportFailure(UNSAFE)
    return True


def _directory(parent: Path, name: Path | str):
    for part in Path(name).parts:
        parent = parent / part
        if not _safe(parent, folder=True, optional=True):
            return None
    return parent


def _choice(base: Path):
    path = base / "profile-v2"
    if not _safe(path, optional=True):
        return "", ""
    if path.stat().st_size > 42:
        raise ImportFailure(DAMAGED)
    value = path.read_text(encoding="ascii")
    if value == "fresh":
        return value, ""
    match = re.fullmatch(r"(local|copy):([0-9a-f]{32})", value)
    if not match:
        raise ImportFailure(DAMAGED)
    return match.groups()


def _entries(folder: Path):
    with os.scandir(folder) as listing:
        for entry in listing:
            name = entry.name.lower()
            if (name in SKIP or name.endswith(("-shm", ".tmp", ".part", ".log", ".lock", ".exe", ".dll", ".lnk"))
                    or ".pending-" in name or ".cipher-" in name):
                continue
            child = Path(entry.path)
            if entry.is_dir(follow_symlinks=False):
                _safe(child, folder=True)
                yield from _entries(child)
            else:
                _safe(child)
                yield child


def _profiles(source: Path):
    yield Path()
    children = _directory(source, PROFILES)
    if children:
        for name in children.iterdir():
            if re.fullmatch(r"[a-f0-9]{64}", name.name):
                _safe(name, folder=True)
                yield Path(PROFILES) / name.name


def _files(source: Path, local: Path, transfer=False):
    _safe(source, folder=True)
    for file in _entries(source):
        yield file, Path("Roaming") / DATA / file.relative_to(source)
    for profile in _profiles(source):
        if transfer:
            yield from views.media_files(local, profile)
        for old, new, leaf in TOOLS:
            root = _directory(local, Path(old) / profile / leaf)
            if root:
                for file in _entries(root):
                    if file.name in ("study-migrated-v1", "lock"):
                        continue
                    yield file, Path("WebView") / new / profile / leaf / file.relative_to(root)


def _hash(path: Path, dest: Path | None = None):
    _safe(path)
    digest = hashlib.sha256()
    with path.open("rb") as src:
        before = os.fstat(src.fileno())
        if dest:
            dest.parent.mkdir(exist_ok=True, parents=True)
            with dest.open("xb") as out:
                while chunk := src.read(1024 * 1024):
                    out.write(chunk)
                    digest.update(chunk)
                out.flush()
                os.fsync(out.fileno())
        else:
            while chunk := src.read(1024 * 1024):
                digest.update(chunk)
        after = os.fstat(src.fileno())
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise ImportFailure(CHANGED)
    return digest.digest()


def _check_closed(path: Path):
    """Refuse an active Windows writer. Don't create a lock in the old app."""
    if os.name != "nt" or not path.name.lower().endswith((".db", "-wal", "-journal")):
        return
    import ctypes
    from ctypes import wintypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create = kernel.CreateFileW
    create.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                       wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    create.restype = wintypes.HANDLE
    close = kernel.CloseHandle
    close.argtypes = [wintypes.HANDLE]
    close.restype = wintypes.BOOL
    handle = create(str(path), 0x80000000, 1, None, 3, 0x80, None)
    if handle == wintypes.HANDLE(-1).value:
        raise ImportFailure(BLOCKED)
    close(handle)


def _validate(folder: Path, password: str):
    from engine_profiles import current
    from learning_calendar.app_security import AppSecurity
    from learning_calendar.preferences import read_settings

    active = current(folder)
    for profile in _profiles(folder):
        root = folder / profile
        prefs = root / "settings.json"
        raw = {}
        if prefs.is_file():
            raw = json.loads(prefs.read_text(encoding="utf-8-sig"))
            if not isinstance(raw, dict):
                raise ImportFailure(DAMAGED)
        name = read_settings(prefs)["active_db"]
        if raw.get("active_db", name) != name:
            raise ImportFailure(DAMAGED)
        if root == active and not (root / name).is_file():
            raise ImportFailure(DAMAGED)
        security = AppSecurity(root)
        try:
            if security.material:
                if root != active:
                    # This account has an independent password. Its ciphertext
                    # is byte-checked; only its own unlock may open it later.
                    continue
                try:
                    security.unlock(password)
                except ValueError as error:
                    if "비밀번호를 확인" in str(error):
                        raise ImportFailure("1.x 앱 잠금 비밀번호를 확인하세요.") from None
                    raise ImportFailure(DAMAGED) from None
            for path in root.glob("*.db"):
                if path.stat().st_size == 0:
                    raise ImportFailure(DAMAGED)
                db = secure_db.connect(path, timeout=2)
                try:
                    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                        raise ImportFailure(DAMAGED)
                    if path.name == name and not db.execute(
                        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='events'"
                    ).fetchone():
                        raise ImportFailure(DAMAGED)
                finally:
                    db.close()
        finally:
            security.close()


def _probe(folder: Path, password: str):
    """Test the actual 2.0 stores on the copy. Never unlock the live source."""
    from engine_api import EngineAPI

    opened = EngineAPI(folder)
    try:
        if opened.security.material:
            opened.security.unlock(password)
            opened._resume_stores()
        if opened._placeholder or opened.store.path.resolve().parent != opened.folder.resolve():
            raise ImportFailure(DAMAGED)
        opened.store.events()
        # Check again after the normal 2.0 schema upgrades.
        if [row[0] for row in opened.store.db.execute("PRAGMA integrity_check")] != ["ok"]:
            raise ImportFailure(DAMAGED)
    finally:
        opened.close()


def _backup_path(relative):
    # Mirror the original 1.x layout, including per-account sidecar libraries.
    if relative.is_relative_to(Path("Roaming") / DATA):
        return relative
    browser_item = views.original_location(relative)
    if browser_item:
        return browser_item
    for old, new, _ in TOOLS:
        prefix = Path("WebView") / new
        if relative.is_relative_to(prefix):
            return Path("Local") / old / relative.relative_to(prefix)
    raise ImportFailure(UNSAFE)


def _guard(api):
    from learning_calendar import practice
    if (api.profile_restart or api.focus.active or practice.counting(api.store)
            or getattr(getattr(api, "cloud", None), "job", None)
            or getattr(api, "paper_job", None)):
        raise ImportFailure(BUSY)


def _stamp(path: Path):
    info = path.stat()
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def _fingerprint(files):
    return {relative: _stamp(path) for path, relative in files}


def _inventory(stage: Path):
    _safe(stage, folder=True)
    return _fingerprint((p, p.relative_to(stage)) for p in _entries(stage))


class Upgrade:
    @classmethod
    def for_device(cls, folder):
        raw = [os.environ.get(k) for k in ("CALIX_PREVIEW_ROOT", "CALIX_V1_ROAMING", "CALIX_V1_LOCAL")]
        if not all(x and Path(x).is_absolute() for x in raw):
            return None
        base, roaming, local = map(Path, raw)
        if (base != local / PREVIEW or roaming.is_relative_to(base)
                or base.is_relative_to(roaming / DATA) or base.is_relative_to(roaming / PRIOR)):
            return None
        if Path(folder) != Path(os.environ["APPDATA"]) / DATA:
            return None
        instance = cls(base, roaming, local, Path(folder))
        # The main WebView has a separate folder per account. The library
        # and Scholar already scope their own storage by account.
        # Aurora passes an explicit browser folder to each of its windows.
        # Keep the original library location in this sidecar and Interpreter.
        if not os.environ.get("WEBVIEW2_USER_DATA_FOLDER"):
            os.environ["WEBVIEW2_USER_DATA_FOLDER"] = str(Path(os.environ["APPDATA"]).with_name("WebView"))
        elif instance.kind == "copy":
            web = base / "imports" / instance.ident / "WebView"
            scoped = Path(os.environ.get("WEBVIEW2_USER_DATA_FOLDER", ""))
            if scoped.parent == web and re.fullmatch("u-[a-f0-9]{24}", scoped.name):
                os.environ["WEBVIEW2_USER_DATA_FOLDER"] = str(web)
        return instance

    def __init__(self, base, roaming, local, folder):
        self.base, self.local, self.roaming = base, local, roaming
        self.marker = base / "profile-v2"
        self.kind, self.ident = _choice(base)
        self.stage = None
        self.pins = None
        self.transferring = False
        self.view_input = {}
        self.original = self.copied = {}
        self.closing = threading.Event()
        self.thread = None
        self.progress = {"state": "idle"}
        self.source = None
        self.lock_mode = ""
        self.error = False
        self.prompt = not self.kind
        self.program_status = ""
        self.next_retry = 0.0
        intended = base / "imports" / self.ident if self.kind == "copy" else base
        if folder != intended / "Roaming" / DATA:
            raise ImportFailure(CHANGED)
        if self.ident:
            saved = self._recovery()
            self.prompt = bool(saved and (saved.parent / PENDING).is_file()
                               and not (saved.parent / "cleanup-acknowledged").exists())
            return
        try:
            from engine_profiles import current
            from learning_calendar.app_security import AppSecurity
            for name in (DATA, PRIOR):
                path = _directory(roaming, name)
                if not path:
                    continue
                if not (any(path.glob("learning*.db")) or any(
                    (path / k).exists() for k in ("app-lock.json", "account-active", "journals.db", "settings.json")
                )):
                    continue
                self.source = path
                if (name == DATA and self.kind == "fresh"
                        and not (base / "keep-local-v2").exists()):
                    self.prompt = True
                _safe(path / "account-active", optional=True)
                _directory(path, PROFILES)
                active = current(path)
                if active != path:
                    _safe(active, folder=True)
                if _safe(active / "app-lock.json", optional=True):
                    self.lock_mode = AppSecurity(active).mode
                break
        except Exception:
            self.error = True

    def status(self):
        if self.source is None and not self.ident and not self.error:
            return None
        saved = self._recovery() if self.ident else None
        return dict(offer=self.prompt, mode=self.kind or "new", locked=bool(self.lock_mode),
                    credential=self.lock_mode, error=self.error,
                    transferable=os.name == "nt" and self.source == self.roaming / DATA,
                    recovery=bool(saved), cleanupPending=bool(saved and (saved.parent / PENDING).exists()))

    def _recovery(self):
        if not self.ident:
            return None
        try:
            path = _directory(self.base, Path("imports") / self.ident / RECOVERY)
            if path and _safe(path / SEAL, optional=True):
                return path
        except (OSError, ImportFailure):
            pass
        return None

    def handoff_proof(self):
        """Prove the handoff from disk again after restart, never from a UI flag."""
        if self.error or self.prompt and self.source or self.transferring:
            return None
        self._still_current()
        directories = [_directory(self.roaming, path) for path in (DATA, PRIOR)]
        if any(folder and next(_entries(folder), None) is not None for folder in directories):
            return None
        if not self.ident:
            if self.source or self.kind not in ("", "fresh"):
                return None
            # A stand-alone legacy library is not evidence of an empty install.
            if any((root := _directory(self.local, Path(old) / leaf)) and next(_entries(root), None)
                   for old, _, leaf in TOOLS):
                return None
            return "empty"
        archive = self._recovery()
        if not archive or (archive.parent / PENDING).exists():
            return None
        root = archive.parent
        for marker in ("verified", views.PROFILE_MARK):
            _safe(root / marker)
            if (root / marker).read_bytes() != self.ident.encode("ascii"):
                return None
        active = _directory(root, Path("Roaming") / DATA)
        if not active or not next(_entries(active), None):
            return None
        manifest = json.loads((archive / SEAL).read_bytes())
        if (not isinstance(manifest, dict) or manifest.get("version") != 1
                or manifest.get("id") != self.ident or not isinstance(manifest.get("sha256"), dict)):
            return None
        hashes = manifest["sha256"]
        if not hashes or not any(key.startswith("Roaming/" + DATA.as_posix() + "/") for key in hashes):
            return None
        # Enumerate only the verified recovery folder. A manifest cannot name
        # another file for reading or deletion, even if it has been tampered with.
        count = 0
        for file in _entries(archive):
            if file == archive / SEAL:
                continue
            if self.closing.is_set() or hashes.get(file.relative_to(archive).as_posix()) != _hash(file).hex():
                return None
            count += 1
        self._still_current()
        if count != len(hashes) or (root / PENDING).exists():
            return None
        if any(folder and next(_entries(folder), None) is not None for folder in directories):
            return None
        return self.kind + ":" + self.ident

    def _still_current(self):
        if _choice(self.base) != (self.kind, self.ident):
            raise ImportFailure(CHANGED)

    def _sources(self):
        if not self.source or not _directory(self.roaming, self.source.relative_to(self.roaming)):
            raise ImportFailure(CHANGED)
        return list(_files(self.source, self.local, self.transferring))

    def _view_entries(self):
        return list(views.display_files(self.local, self.source)) if self.transferring else []

    def _check_views(self):
        if _fingerprint(self._view_entries()) != self.view_input:
            raise ImportFailure(CHANGED)

    def _discard(self):
        # Ownership ends at activation. Never clean a previous import, a
        # different process's staging area, or a directory that has changed.
        stage, self.stage = self.stage, None
        if self.pins is not None:
            self.pins.close()
            self.pins = None
        if not stage:
            return
        self.progress = {"state": "idle"}
        try:
            self._still_current()
            if (_directory(self.base, "imports") and self.copied == _inventory(stage)
                    and _choice(self.base)[1] != stage.name):
                shutil.rmtree(stage, ignore_errors=True)
        except (ValueError, OSError):
            pass
        self.original = self.copied = {}

    def close(self):
        self.closing.set()
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=1)
        self._discard()

    def _unchanged(self):
        try:
            if not _directory(self.base, "imports") or self.copied != _inventory(self.stage):
                raise ImportFailure(DAMAGED)
            files = self._sources()
            if self.pins is None:
                for path, _ in files:
                    _check_closed(path)
            self._check_views()
            if self.original != _fingerprint(files):
                raise ImportFailure(CHANGED)
        except (ValueError, OSError) as err:
            self._discard()
            if isinstance(err, ImportFailure):
                raise
            raise ImportFailure(CHANGED) from None

    def _seal_transfer(self, stage, hashes, files, choices, view_hashes):
        # Recovery is deliberately outside both the active profile and WebView.
        # Keep the source's byte-for-byte copy even when SQLite checkpointed the
        # working database or 2.0 applied schema changes during the test open.
        archive = stage / RECOVERY
        index = {_backup_path(rel).as_posix(): digest.hex() for rel, digest in hashes.items()}
        owners = views.bind_accounts(stage, _profiles(self.source))
        for rel, saved in choices.items():
            recovery = Path("Display", *rel.parts[1:])
            target = stage / views.active_location(rel)
            target.parent.mkdir(parents=True, exist_ok=True)
            (archive / recovery).parent.mkdir(parents=True, exist_ok=True)
            secure_db.atomic_write(target, saved)
            secure_db.atomic_write(archive / recovery, saved)
            index[recovery.as_posix()] = hashlib.sha256(saved).hexdigest()
        secure_db.atomic_write(stage / views.PROFILE_MARK, stage.name.encode("ascii"))
        manifest = json.dumps({"version": 1, "id": stage.name, "sha256": index},
                              sort_keys=True, ensure_ascii=False).encode("utf-8")
        secure_db.atomic_write(archive / SEAL, manifest)
        secure_db.atomic_write(stage / PENDING, stage.name.encode("ascii"))
        pins = PinnedRecords()
        try:
            pins.pin(archive / SEAL, hashlib.sha256(manifest).digest())
            pins.pin(stage / "verified", hashlib.sha256(stage.name.encode("ascii")).digest())
            pins.pin(stage / views.PROFILE_MARK, hashlib.sha256(stage.name.encode("ascii")).digest())
            for rel, owner in owners.items():
                pins.pin(stage / rel, hashlib.sha256(owner).digest())
            for path, expected in view_hashes.items():
                # Shared storage is a read-only input, never retired.
                pins.pin(path, expected)
            for rel, saved in choices.items():
                expected = hashlib.sha256(saved).digest()
                pins.pin(archive / Path("Display", *rel.parts[1:]), expected)
                pins.pin(stage / views.active_location(rel), expected)
            self._check_views()
            for i, (source, rel) in enumerate(files):
                if self.closing.is_set():
                    raise ImportFailure(CHANGED)
                self.progress = dict(state="sealing", done=i, total=len(files))
                expected = hashes[rel]
                pins.pin(archive / _backup_path(rel), expected)
                target = stage / views.active_location(rel)
                # Only database files can change legitimately on a test open.
                if target.name.lower().endswith(("-journal", "-wal")) and not target.exists():
                    pass
                elif target.name.lower().endswith((".db", "-journal", "-wal")):
                    pins.pin(target, _hash(target))
                else:
                    pins.pin(target, expected)
                pins.pin(source, expected, original=True)
            self._still_current()
            if _fingerprint(self._sources()) != self.original:
                raise ImportFailure(CHANGED)
            return pins
        except BaseException:
            pins.close()
            raise

    def _snapshot(self, password):
        stage = None
        pins = None
        try:
            self._still_current()
            if not self.source or self.error:
                raise ImportFailure(UNAVAILABLE)
            imports = self.base / "imports"
            imports.mkdir(exist_ok=True)
            _safe(imports, folder=True)
            candidate = imports / uuid4().hex
            candidate.mkdir()
            stage = candidate
            files = self._sources()
            if not files or len({rel for _, rel in files}) != len(files):
                raise ImportFailure(UNAVAILABLE)
            view_files = self._view_entries()
            self.view_input = _fingerprint(view_files)
            required = sum(f.stat().st_size for f, _ in files) + sum(f.stat().st_size for f, _ in view_files)
            if shutil.disk_usage(imports).free < required * 2 + 16 * 1024**2:
                raise ImportFailure(SPACE)
            for path, _ in files:
                _check_closed(path)
            hashes = {}
            for i, (path, relative) in enumerate(files):
                if self.closing.is_set():
                    raise ImportFailure(CHANGED)
                self.progress = dict(state="copying", done=i, total=len(files))
                copy = stage / views.active_location(relative)
                if self.transferring:
                    original = stage / RECOVERY / _backup_path(relative)
                    hashes[relative] = _hash(path, original)
                    if _hash(original, copy) != hashes[relative]:
                        raise ImportFailure(DAMAGED)
                else:
                    hashes[relative] = _hash(path, copy)
                if _hash(copy) != hashes[relative]:
                    raise ImportFailure(DAMAGED)
            self.progress = dict(state="checking", done=len(files), total=len(files))
            _validate(stage / "Roaming" / DATA, password)
            if self.transferring:
                views.validate_media(stage, files)
                _probe(stage / "Roaming" / DATA, password)
            repeated = self._sources()
            if len(repeated) != len(files):
                raise ImportFailure(CHANGED)
            self.original = _fingerprint(repeated)
            for file, relative in repeated:
                if self.closing.is_set():
                    raise ImportFailure(CHANGED)
                _check_closed(file)
                if hashes.get(relative) != _hash(file):
                    raise ImportFailure(CHANGED)
            secure_db.atomic_write(stage / "verified", stage.name.encode("ascii"))
            if self.transferring:
                choices, view_hashes = views.capture(self.base, view_files, self.closing)
                self._check_views()
                pins = self._seal_transfer(stage, hashes, repeated, choices, view_hashes)
            self.copied = _inventory(stage)
            if self.closing.is_set():
                raise ImportFailure(CHANGED)
            self.stage, self.pins = stage, pins
            stage = pins = None
            self.progress = dict(state="verified", total=len(files), transfer=self.transferring)
            return
        except ImportFailure as error:
            message = str(error)
        except OSError:
            message = BLOCKED
        except Exception:
            message = DAMAGED
        finally:
            if pins is not None:
                pins.close()
            if stage is not None:
                # Only the unused unique directory this invocation created.
                shutil.rmtree(stage, ignore_errors=True)
        self.next_retry = time.monotonic() + 1
        self.progress = dict(state="error", message=message)

    def dispatch(self, api, action, params):
        if action == "poll":
            return self.progress
        if self.thread and self.thread.is_alive() and self.progress["state"] in ("copying", "checking", "sealing"):
            raise ImportFailure(BUSY)
        self._still_current()
        if action == "recovery":
            path = self._recovery()
            if path and os.name == "nt":
                try:
                    os.startfile(path)
                except OSError:
                    raise ImportFailure(UNAVAILABLE) from None
                return True
            raise ImportFailure(UNAVAILABLE)
        if action == "later":
            self._discard()
            saved = self._recovery()
            if self.prompt and saved and (saved.parent / PENDING).is_file():
                secure_db.atomic_write(saved.parent / "cleanup-acknowledged", self.ident.encode("ascii"))
            self.prompt = False
            return self.status()
        if action == "fresh" and not self.ident:
            self._discard()
            secure_db.atomic_write(self.marker, b"fresh")
            secure_db.atomic_write(self.base / "keep-local-v2", b"fresh")
            self.kind, self.prompt = "fresh", False
            return self.status()
        _guard(api)
        transfer = params.get("transfer") is True
        if transfer and (self.ident or self.source != self.roaming / DATA or os.name != "nt"):
            raise ImportFailure(UNAVAILABLE)
        if action == "begin" and self.stage and not self.ident:
            if transfer != self.transferring:
                raise ImportFailure(UNAVAILABLE)
            self._unchanged()
            return self.progress
        if action == "begin" and not self.ident and not self.stage:
            if time.monotonic() < self.next_retry:
                raise ImportFailure("잠시 후 다시 시도하세요.")
            password = params.get("password", "")
            if not isinstance(password, str) or len(password) > 1024 or (self.lock_mode and not password):
                raise ImportFailure("1.x 앱 잠금 비밀번호를 입력하세요.")
            self.transferring = transfer
            self.progress = dict(state="copying", done=0, total=0)
            self.thread = threading.Thread(target=self._snapshot, args=(password,), daemon=True)
            self.thread.start()
            return self.progress
        if action != "switch" or params.get("confirm") is not True:
            raise ImportFailure(UNAVAILABLE)
        if self.stage and (transfer != self.transferring or transfer != (self.pins is not None)):
            raise ImportFailure(UNAVAILABLE)
        if self.kind == "copy":
            next_kind, ident, root = "local", self.ident, self.base
        else:
            if self.ident:
                root = self.base / "imports" / self.ident
            elif self.stage and self.progress["state"] == "verified":
                self._unchanged()
                root = self.stage
            else:
                raise ImportFailure(UNAVAILABLE)
            next_kind, ident = "copy", root.name
            _safe(root, folder=True)
            _safe(root / "verified")
            if (root / "verified").read_text(encoding="ascii") != ident:
                raise ImportFailure(DAMAGED)
        if not _directory(root, Path("Roaming") / DATA):
            raise ImportFailure(DAMAGED)
        self._still_current()
        # An interrupted process can never boot into an empty profile: publish
        # the verified destination first. The old locations are still live until
        # this succeeds. No path from the UI or a disk manifest is ever removed.
        try:
            secure_db.atomic_write(self.marker, f"{next_kind}:{ident}".encode("ascii"))
        except OSError:
            self._discard()
            raise ImportFailure(BLOCKED) from None
        self.stage = None
        api.profile_restart = True
        if transfer:
            pins, self.pins = self.pins, None
            try:
                with pins:
                    pins.retire()
                (root / PENDING).unlink()
            except OSError:
                # Both new stores are valid. Leave the notice for next boot,
                # never retry destructive actions using an on-disk file list.
                return {"state": "restart", "cleanupPending": True}
        return {"state": "restart"}
