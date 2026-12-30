"""Device preferences. This is deliberately outside the portable study database."""

from hashlib import sha256
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from . import focus_assistant, gana_reunion, planner


DEFAULTS = {
    "revision": 0, "assistant": "fruit", "buddy": "0", "theme": "orchard",
    "resident": "clone", "companionTheme": "", "publicMode": False,
    "autoTime": False, "start": "09:00", "end": "18:00", "external": False,
    "plain": False, "voice": False, "generation": "", "disconnected": False,
    "migrated": False, "destination": "", "followPet": True,
}
OPTIONS = {
    "assistant": ("fruit", "clone", "lisette", "gana", "off"),
    "resident": ("clone", "lisette", "gana"), "theme": ("orchard", "cottage"),
    "companionTheme": ("", "orchard", "cottage"),
    "destination": ("", "home", "story", "gallery", "archive", "settings", "room", "bond", "orchard", "map", "world-end", "genesis", "return-route", "graduation", "comedy"),
}
ERROR = "이 기기의 어시스턴트 설정을 확인하세요."


def _path(folder, store):
    account = store.get_meta("canvas_user_id") or ""
    key = sha256(str(account).encode("utf8")).hexdigest()[:24]
    return Path(folder) / "device-preferences" / ("companion-" + key + ".json")


def _check(fields, store=None):
    if not isinstance(fields, dict):
        raise ValueError(ERROR)
    for key, value in fields.items():
        if key == "revision" and store is None:
            valid = type(value) is int and value >= 0
        elif key in OPTIONS:
            valid = value in OPTIONS[key]
        elif key in ("start", "end"):
            valid = isinstance(value, str) and re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value)
        elif key == "generation":
            valid = isinstance(value, str) and (not value or re.fullmatch(r"[a-f0-9]{32}", value))
        elif key == "buddy":
            stage = min(29, int(store.get_meta("focus_stage") or "0")) if store is not None else 29
            valid = value in {str(x) for x in range(max(0, stage) + 1)}
            if value == "grape":
                valid = store is None or store.get_meta("focus_grape") == "1"
        else:
            valid = type(DEFAULTS.get(key)) is bool and type(value) is bool
        if not valid:
            raise ValueError(ERROR)


def read(folder, store):
    path = _path(folder, store)
    try:
        with path.open("rb") as stream:
            raw = stream.read(4097)
            if len(raw) > 4096:
                raise ValueError(ERROR)
        saved = json.loads(raw)
        _check(saved)
        # Preserve pre-existing fixed buddies. Earlier builds wrote 0 on first run.
        saved.setdefault("followPet", saved.get("buddy", "0") == "0")
        return {**DEFAULTS, **saved}
    except FileNotFoundError:
        return DEFAULTS.copy()
    except (ValueError, OSError):
        raise ValueError(ERROR) from None


def update(folder, store, revision, fields, *, device_folder=None):
    current = read(folder, store)
    if type(revision) is not int or current["revision"] != revision:
        raise ValueError(planner.STALE)
    _check(fields, store)
    if "buddy" in fields and "followPet" not in fields:
        fields = {**fields, "followPet": False}
    if fields.get("assistant") == "gana" or fields.get("resident") == "gana":
        if not gana_reunion.available(store, device_folder or folder):
            raise ValueError("설치된 어시스턴트를 확인하세요.")
    if all(current[key] == value for key, value in fields.items()):
        return current
    result = {**current, **fields, "revision": revision + 1}
    path = _path(folder, store)
    pending = None
    try:
        path.parent.mkdir(exist_ok=True, parents=True)
        with NamedTemporaryFile(dir=path.parent, suffix=".tmp", delete=False) as stream:
            pending = Path(stream.name)
            stream.write(json.dumps(result, separators=(",", ":")).encode("utf-8"))
            stream.flush()
            os.fsync(stream.fileno())
        pending.replace(path)
    except OSError:
        raise ValueError(ERROR) from None
    finally:
        if pending:
            pending.unlink(missing_ok=True)
    return result


def dispatch(folder, store, method, request, *, device_folder=None):
    if request.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    if method == "companion.read":
        saved = read(folder, store)
    elif method == "companion.save":
        saved = update(folder, store, request.get("revision"), request.get("patch"), device_folder=device_folder)
    else:
        raise ValueError(ERROR)
    # A different device may still have this resident selected. Keep that choice on disk.
    vacant = gana_reunion.away(store)
    unlocked = not vacant and focus_assistant.has_gana_patch(device_folder or folder)
    # A new planner context is issued on every launch. Namespace local story
    # bookmarks by the same profile/account boundary as device preferences.
    namespace = os.path.normcase(os.path.abspath(_path(folder, store)))
    story_key = sha256(("episodes-v1\0" + namespace).encode("utf8")).hexdigest()[:32]
    visible = {**saved, "ganaUnlocked": unlocked, "storyKey": story_key}
    if vacant:
        # The room is still hers. Do not assign another resident or change
        # the saved assistant when returning the non-interactive view.
        if saved["assistant"] == "gana":
            visible["assistant"] = "off"
        if saved["resident"] == "gana":
            visible["resident"] = "clone"
            visible["vacant"] = True
    elif not unlocked:
        for key in ("assistant", "resident"):
            if saved[key] == "gana":
                visible[key] = "lisette"
    return visible


def installation_folder():
    base = os.environ.get("LOCALAPPDATA")
    if not base or os.name != "nt":
        return None
    folder = Path(base) / "Programs" / "Calix Companion"
    original = Path(os.environ.get("CALIX_V1_LOCAL", ""))
    preview = original / "LutteLaurent" / "Calix-2-Local"
    if (original.is_absolute() and Path(os.environ.get("CALIX_PREVIEW_ROOT", "")) == preview
            and Path(base).is_relative_to(preview) and not folder.exists()):
        shared = original / "Programs" / "Calix Companion"
        if shared.is_dir():
            folder = shared
    return folder


def installation_index():
    import sys
    root = getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1] / "desktop" / ".build")
    return Path(root) / "companion-index.json"


def installed():
    """Check the local installation only. This never grants a private assistant."""
    folder = installation_folder()
    return folder is not None and _registered(folder, installation_index())


def _registered(folder, index):
    return bool(registered_version(folder, index))


def registered_version(folder=None, index=None, *, include_outdated=False):
    """Identify a local receipt. Unusable historic versions are update hints only."""
    from .companion_protocol import verify
    folder = folder if folder is not None else installation_folder()
    if folder is None:
        return ""
    try:
        marker = folder / "install.id"
        if ((folder / "updating").exists() or (folder / "removed").exists() or folder.is_symlink()
                or (hasattr(folder, "is_junction") and folder.is_junction())):
            return ""
        if marker.is_symlink() or not marker.is_file() or marker.stat().st_size > 80:
            return ""
        token = re.sub(r"[{}-]", "", marker.read_text(encoding="ascii").strip())
        if not re.fullmatch(r"[A-Fa-f0-9]{32}", token):
            return ""
        content = folder / "content"
        if content.is_symlink() or (hasattr(content, "is_junction") and content.is_junction()):
            return ""
        if content.exists():
            receipt = content / "companion.json"
            if receipt.is_symlink() or not receipt.is_file():
                return ""
            with receipt.open("rb") as src:
                return verify(src.read(131073), "content")["version"]

        target = folder / "companion.json"
        if target.is_symlink() or not target.is_file() or target.stat().st_size > 65536:
            return ""
        raw = target.read_bytes()
        stamp = (len(raw), sha256(raw).hexdigest())
        if include_outdated and stamp in (
            (125, "e0aaf83cc650f151779df3aba2ae844d02e3ce42b7eee09e999a2582c26d7e8d"),
            (125, "fc5d95a4c8945ff69b737f3cdaaafb38a56b8da2380b9468ce50d6f8b502ca62"),
        ):
            return json.loads(raw)["version"]
        if stamp in (
            (125, "2f874f8d6472da3149880336ed3349f9c808cf3c86e66cfa8d576234438dc10e"),
            (125, "0399d70641d55f0164320c2b88d3b810f785d616786011cfaa5d6a6f22f50e67"),
            (125, "91206931494b73d75cc9c495de86428b6d69eaf0008d6f1bcc665dd5b7538c53"),
        ):
            return "1.0.2"
        size, expected = json.loads((index or installation_index()).read_text(encoding="utf-8"))[target.name]
        if stamp == (size, expected):
            doc = json.loads(raw)
            return doc.get("version") or "1.0.2"
    except (KeyError, TypeError, ValueError, AttributeError, OSError):
        pass
    return ""
