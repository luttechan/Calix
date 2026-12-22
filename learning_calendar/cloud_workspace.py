"""Interpreter study data and Scholar projects share Aurora's account boundary."""
from contextlib import contextmanager, ExitStack
from datetime import datetime
import json
import os
from pathlib import Path
import re
from uuid import uuid4

from . import reader_progress as positions, secure_session
from .calix_cloud_client import canonical, fingerprint, CloudError

READER = "study-v1.bin"
SCHOLAR = "workspace.bin"
FORMAT = "calix.scholar.v1"
TOOLS = {"graph", "calculator", "mathematics", "statistics", "physics", "engineering", "linguistics"}
DIGEST = re.compile("[a-f0-9]{64}")
IDENT = re.compile(r"[a-zA-Z0-9._-]{1,100}")
CAPS = {"reader": 64 * 1024**2, "positions": 1024**2, "scholar": 24 * 1024**2}
EMPTY = {"reader": {}, "positions": {}, "scholar": None}


def bind(api, isolated=None):
    # Mirror account_profile::scoped, including the isolated WebView2 test root.
    root = Path(os.environ.get("WEBVIEW2_USER_DATA_FOLDER", ""))
    if not root.is_absolute():
        root = isolated
    if root:
        reader, scholar = Path(root) / "CalixInterpreter", Path(root) / "CalixScholar"
    else:
        appdata = Path(os.environ["LOCALAPPDATA"])
        reader = appdata / "io.github.luttechan.calix.interpreter"
        scholar = appdata / "io.github.luttechan.calix.scholar"
    if api.folder != api.device_folder:
        suffix = Path("account-profiles") / api.folder.name
        reader, scholar = reader / suffix, scholar / suffix
    api.reader_library = reader / "library"
    api.scholar_directory = scholar / "projects"


def prepare_reader(library):
    """Import an existing primary WebView store once, without opening documents."""
    import subprocess
    import sys

    if not library or not getattr(sys, "frozen", False) or sys.platform != "win32":
        return
    marker = library / "study-migrated-v1"
    if marker.is_file() or not library.parent.is_dir():
        return
    executable = Path(sys.executable).with_name("Calix-Interpreter.exe")
    if not executable.is_file():
        raise CloudError("readerUnavailable")
    try:
        subprocess.run([str(executable), "--prepare-study-records"], check=True, timeout=60,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       creationflags=subprocess.CREATE_NO_WINDOW,
                       env={k: v for k, v in os.environ.items()
                            if not k.upper().startswith(("CALIX_", "_PYI_", "PYINSTALLER_"))})
    except (subprocess.SubprocessError, OSError):
        raise CloudError("readerUnavailable") from None
    if not marker.is_file():
        raise CloudError("readerUnavailable")


def _require(ok):
    if not ok:
        raise CloudError("invalid")


def _graph(obj, depth=0):
    _require(depth <= 14)
    if isinstance(obj, dict):
        for key, value in obj.items():
            _require(len(key) <= 160 and key not in ("constructor", "__proto__", "prototype"))
            _graph(value, depth + 1)
    elif isinstance(obj, list):
        _require(len(obj) <= 100000)
        for item in obj:
            _graph(item, depth + 1)
    elif isinstance(obj, str):
        # A user may paste data in a note. Never send an embedded file.
        _require(not re.match(r"^data:[^,]{0,200};base64,", obj, re.I))


def _validate_scholar(doc):
    _graph(doc)
    _require(set(doc) == {"format", "enabled", "theme", "current", "projects"} and doc["format"] == FORMAT)
    tools = doc["enabled"]
    _require(isinstance(tools, list) and tools and len(tools) == len(set(tools)) and set(tools) <= TOOLS)
    _require(doc["theme"] in ("light", "dark", "system") and isinstance(doc["projects"], list))
    ids = set()
    for p in doc["projects"]:
        _require(IDENT.fullmatch(p["id"]) and p["id"] not in ids and p["tool"] in TOOLS)
        ids.add(p["id"])
        _require(isinstance(p["title"], str) and p["title"].strip() and len(p["title"]) <= 120)
        _require(isinstance(p["memo"], str) and isinstance(p["tabs"], dict) and isinstance(p["data"], dict))
        _require(all(IDENT.fullmatch(v) for v in p["tabs"].values()))
        _require(isinstance(p["notes"], list) and len(p["notes"]) <= 1000)
        for field in ("created", "updated"):
            datetime.fromisoformat(p[field])
        notes, sources = set(), [set(p["data"])]
        for n in p["notes"]:
            _require(IDENT.fullmatch(n["id"]) and n["id"] not in notes and n["tool"] in TOOLS)
            notes.add(n["id"])
            _require(IDENT.fullmatch(n["tab"]) and isinstance(n["input"], dict))
            _require(all(isinstance(n[k], str) for k in ("title", "memo", "summary")))
            datetime.fromisoformat(n["at"])
            fields = set(n["input"])
            for name, ix in n.get("inputRefs", {}).items():
                _require(type(ix) is int and 0 <= ix < len(sources) and name.startswith(n["tool"] + ".")
                         and name not in fields and name in sources[ix])
                fields.add(name)
            sources.append(fields)
    _require(doc["current"] in ids)


def _validate_reader(values):
    _require(isinstance(values, dict))
    _graph(values)
    for digest, item in values.items():
        _require(isinstance(item, dict))
        if digest == "@lexicon":
            _require(set(item) == {"entries"} and isinstance(item["entries"], list))
            seen = set()
            for entry in item["entries"]:
                _require(all(isinstance(entry[k], str) for k in ("key", "word", "meaning")))
                _require(entry["key"] not in seen and isinstance(entry["examples"], list))
                seen.add(entry["key"])
                for example in entry["examples"]:
                    _require(DIGEST.fullmatch(example["id"]) and isinstance(example["text"], str))
                    _require(not any(k in example for k in ("bytes", "path", "file", "image", "data")))
            continue
        _require(DIGEST.fullmatch(digest) and set(item) <= {
            "version", "position", "marks", "ocr", "sessions", "title"
        })
        if "title" in item:
            _require(isinstance(item["title"], str) and not any(c in item["title"] for c in "/\\"))
        for key, limit in (("marks", 2000), ("sessions", 1000)):
            rows = item.get(key, [])
            _require(isinstance(rows, list) and len(rows) <= limit)
            for row in rows:
                _require(isinstance(row, dict) and row.get("documentId", digest) == digest)
                _require(not any(k in row for k in ("bytes", "path", "file", "image", "data")))
        _require(item.get("position") is None or isinstance(item["position"], dict))
        _require(isinstance(item.get("ocr", {}), dict))


def validate(value):
    _require(isinstance(value, dict) and set(value) == set(CAPS))
    for key, cap in CAPS.items():
        if len(canonical(value[key])) > cap:
            raise CloudError("size")
    positions.validate(value["positions"])
    _validate_reader(value["reader"])
    if value["scholar"] is not None:
        _validate_scholar(value["scholar"])
    return value


def _paths(api):
    reader = getattr(api, "reader_library", None)
    scholar = getattr(api, "scholar_directory", None)
    return {"reader": reader and reader / READER, "positions": reader and reader / positions.FILE,
            "scholar": scholar and scholar / SCHOLAR}


def _load(files):
    result = dict(EMPTY)
    for key, path in files.items():
        if not path:
            continue
        try:
            stat = path.lstat()
        except FileNotFoundError:
            if key == "scholar" and (path.parent / "previous.bin").exists():
                raise CloudError("local")
            continue
        if (not path.is_file() or getattr(stat, "st_file_attributes", 0) & 0x400 or path.is_symlink()
                or stat.st_size > CAPS[key] + 16384):
            raise CloudError("local")
        raw = path.read_bytes() if key == "positions" else secure_session.load_session(path)
        if not raw:
            raise CloudError("local")
        result[key] = json.loads(raw)
    return validate(result)


def capture(api):
    files = _paths(api)
    with ExitStack() as locks:
        for folder in dict.fromkeys(p.parent for p in files.values() if p and p.parent.exists()):
            locks.enter_context(positions._lock(folder))
        return _load(files)


def _atomic(path, data):
    if data is None:
        path.unlink(missing_ok=True)
        return
    temp = path.with_name(uuid4().hex + ".tmp")
    try:
        with temp.open("xb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


@contextmanager
def restoring(api, local, target):
    if not target:
        yield
        return
    before = local["workspace"]
    after = validate(target["workspace"])
    files = _paths(api)
    changed = [k for k in files if after[k] != before[k]]
    if not changed:
        yield
        return
    if any(not files[k] for k in changed):
        raise CloudError("local")
    with ExitStack() as locks:
        for folder in dict.fromkeys(p.parent for p in files.values() if p):
            locks.enter_context(positions._lock(folder))
        if _load(files) != before:
            raise CloudError("stale")
        rollback = {}
        try:
            for key in changed:
                path = files[key]
                rollback[path] = path.read_bytes() if path.exists() else None
                raw = canonical(after[key])
                if key == "scholar" and rollback[path]:
                    prior = path.with_name("previous.bin")
                    rollback[prior] = prior.read_bytes() if prior.exists() else None
                    _atomic(prior, rollback[path])
                _atomic(path, raw if key == "positions" else secure_session._protect(raw))
            if _load(files) != after:
                raise CloudError("local")
            yield
        except BaseException:
            for path, previous in reversed(list(rollback.items())):
                _atomic(path, previous)
            raise


def _office(a, b, old):
    """Packed Scholar notes use indices into the project's previous inputs.
    Keep both versions together if two PCs changed the same project.
    """
    from .cloud_merge import _rows, _fields
    if not a or not b:
        return a or b
    saved = []

    def conflict(x, y, previous):
        if fingerprint(x) != fingerprint(y):
            saved.append(dict(x, id=fingerprint(x)[:32], title=x["title"][:108] + " (다른 PC)"))
        return y

    value = _fields(a, b, old)
    projects = _rows(a["projects"], b["projects"], (old or {}).get("projects"), conflict=conflict)
    ids = {p["id"] for p in projects}
    for row in saved:
        if row["id"] not in ids:
            projects.append(row)
            ids.add(row["id"])
    if not projects:
        raise CloudError("conflict")
    value["projects"] = projects
    if value["current"] not in ids:
        value["current"] = projects[0]["id"]
    return value


def _paper(x, y, old):
    from .cloud_merge import _rows, _fields
    previous = old or {}
    result = _fields(x, y, previous)

    def recent(a, b, _prior):
        return a if a.get("updatedAt", 0) > b.get("updatedAt", 0) else b

    def mark(a, b, prior):
        value = dict(recent(a, b, prior))
        left, right = a.get("note"), b.get("note")
        if left and right and left != right and (prior or {}).get("note") not in (left, right):
            value["note"] = right if left in right else left if right in left else right + "\n\n" + left
            if len(value["note"]) > 8000:
                raise CloudError("conflict")
        return value

    def mark_id(row):
        return row.get("id") or (row.get("pageIndex", row.get("page", 1)-1), row["from"], row["to"])

    for key, combine in (("marks", mark), ("sessions", recent)):
        if key in x or key in y:
            result[key] = _rows(x.get(key, []), y.get(key, []), previous.get(key),
                                key=mark_id if key == "marks" else "id", conflict=combine)
    if "ocr" in x or "ocr" in y:
        result["ocr"] = _fields(x.get("ocr", {}), y.get("ocr", {}), previous.get("ocr"))
    return result


def _lexicon(x, y, old):
    from .cloud_merge import _rows

    def word(a, b, prior):
        result = dict(max((b, a), key=lambda r: r.get("updatedAt", 0)))
        result["examples"] = _rows(a["examples"], b["examples"], (prior or {}).get("examples"),
                                    key=lambda r: (r["id"], r.get("pageIndex"), r.get("from"), r.get("to"), r["text"]))
        if (prior or {}).get("meaning") not in (a["meaning"], b["meaning"]):
            text = (b["meaning"] + "\n" + a["meaning"]).splitlines()
            result["meaning"] = "\n".join(dict.fromkeys(text))
        return result

    return {"entries": _rows(x["entries"], y["entries"], (old or {}).get("entries"), key="key", conflict=word)}


def merge(a, b, previous):
    from .cloud_merge import _fields
    old = previous or EMPTY
    overrides = {}
    for key in a["reader"].keys() & b["reader"].keys():
        fn = _lexicon if key == "@lexicon" else _paper
        overrides[key] = lambda x, y, fn=fn, prior=old["reader"].get(key): fn(x, y, prior)
    history = _fields(a["reader"], b["reader"], old["reader"], overrides)
    progress = _fields(a["positions"], b["positions"], old["positions"], {
        key: lambda x, y: positions.merge_rows(x + y) for key in a["positions"].keys() & b["positions"].keys()
    })
    return validate({"reader": history, "positions": progress,
                     "scholar": _office(a["scholar"], b["scholar"], old.get("scholar"))})
