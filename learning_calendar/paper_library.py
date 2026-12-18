"""Read-only local paper index. The engine thread alone commits completed scans."""
from datetime import datetime, timedelta
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import threading
import time
from uuid import uuid4

from .models import KST
from .research import _id, _need, STALE

FORMATS = {".pdf", ".docx", ".hwpx", ".hwp", ".doc", ".epub", ".djvu"}
MAX_FILES = 20000
MAX_FILE = 512 * 1024 * 1024
MISSING = "파일 위치가 바뀌었습니다. 폴더를 다시 읽어 주세요."
BAD_ROOT = "이 PC에서 읽을 수 있는 논문 폴더를 선택하세요."
BUSY = "논문 폴더를 읽고 있습니다."
SCAN_ERROR = "폴더를 모두 읽지 못했습니다. 기존 목록은 유지됩니다."
NO_PREVIEW = "이 문서는 미리 볼 수 없습니다. 원문을 열어 주세요."


def _safe_segments(path):
    # Avoid junctions, cloud placeholders, symlinks and alias components.
    for part in (path, *path.parents):
        attrs = part.lstat()
        if stat.S_ISLNK(attrs.st_mode) or getattr(attrs, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400):
            raise ValueError(BAD_ROOT)


def _directory(value):
    _need(isinstance(value, str) and len(value) <= 4096 and value.isprintable(), BAD_ROOT)
    p = Path(value)
    _need(p.is_absolute() and p != p.parent and ".." not in p.parts and
          not value.startswith(("\\\\", "//")) and ":" not in value[len(p.drive):], BAD_ROOT)
    if sys.platform == "win32":
        import ctypes
        _need(ctypes.windll.kernel32.GetDriveTypeW(p.anchor) in (2, 3, 5, 6), BAD_ROOT)
    _safe_segments(p)
    _need(p.is_dir() and p.resolve(strict=True) == p and p != Path.home(), BAD_ROOT)
    return p


def _allowed(p):
    # Reject misleading filenames and directional overrides. Never follow a shortcut.
    return (p.suffix.lower() in FORMATS and p.name.isprintable() and
            not p.name.startswith((".", "~$", "$")) and not p.name.endswith((".", " "))
            and ":" not in p.name and len(p.name) <= 255)


def _safe_file(directory, name):
    child = Path(name)
    _need(not child.is_absolute() and not child.drive and _allowed(child)
          and ".." not in child.parts and ":" not in name, MISSING)
    path = directory / child
    _safe_segments(path)
    _need(path.resolve(strict=True).is_relative_to(directory) and path.is_file(), MISSING)
    return path


def _header(path):
    with path.open("rb") as f:
        data = f.read(1024)
    ext = path.suffix.lower()
    if ext == ".pdf":
        return b"%PDF-" in data and not data.startswith(b"MZ")
    if ext in (".docx", ".hwpx", ".epub"):
        return data.startswith(b"PK\x03\x04")
    if ext == ".djvu":
        return data.startswith(b"AT&TFORM")
    return data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")


def _clean(s):
    return " ".join("".join(c if c.isprintable() else " " for c in str(s)[:512]).split())[:300]


def _metadata(path, reader):
    result = reader.read(path) if path.suffix.lower() == ".pdf" else {}
    title = _clean(result.get("title", ""))
    if not title or title.lower() in ("untitled", "document", "default", "제목 없음") or any(ch in title for ch in "\\/"):
        title = path.stem
    year = re.search(r"(?<![0-9])((?:19|20)[0-9]{2})(?![0-9])", path.stem)
    pages = result.get("pages")
    return dict(title=title, author=_clean(result.get("author", "")), keywords=_clean(result.get("keywords", "")),
                pages=pages if type(pages) is int and 1 <= pages <= 1_000_000 else 0,
                yearHint=year.group() if year else "")


class _Reader:
    """Reuse a reader during a scan, replace it if a particular PDF stalls."""
    def __init__(self):
        self.process = None

    def close(self):
        proc, self.process = self.process, None
        if proc:
            try:
                proc.stdin.close()
                proc.wait(timeout=.8)
            except (OSError, subprocess.TimeoutExpired):
                proc.kill()
                proc.wait(timeout=2)
            finally:
                proc.stdout.close()

    def read(self, path, page=0, term=""):
        try:
            if not self.process or self.process.poll() is not None:
                self.close()
                args = [sys.executable]
                if not getattr(sys, "frozen", False):
                    args.extend(["-B", str(Path(__file__).resolve().parents[1]/"desktop"/"engine_main.py")])
                environment = {k:v for k,v in os.environ.items() if not k.upper().startswith("CALIX_")}
                self.process = subprocess.Popen(args + ["--paper-reader"], env=environment, stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            proc = self.process
            timeout = threading.Timer(18 if term else 10 if page else 5, proc.kill)
            timeout.daemon = True
            timeout.start()
            try:
                proc.stdin.write(json.dumps([str(path), page, term]).encode("ascii") + b"\n")
                proc.stdin.flush()
                line = proc.stdout.readline(7*1024*1024 if page else 300000 if term else 32768)
                if not line.endswith(b"\n"):
                    raise ValueError()
                value = json.loads(line)
                return value if isinstance(value, dict) else {}
            finally:
                timeout.cancel()
        except (ValueError, OSError, subprocess.SubprocessError):
            self.close()
            return {}


def _fingerprint(path, cancelled):
    digest = hashlib.sha256()
    with path.open("rb") as data:
        while not cancelled.is_set():
            chunk = data.read(1024*512)
            if not chunk:
                return digest.hexdigest()
            digest.update(chunk)
    raise ValueError(SCAN_ERROR)


class Scan:
    def __init__(self, context, targets, cache):
        self.context, self.targets, self.cache = context, targets, cache
        self.id = uuid4().hex
        self.cancelled = threading.Event()
        self.progress = 0
        self.skipped = 0
        self.done = False
        self.error = ""
        self.rows = []
        self.thread = threading.Thread(target=self._run, daemon=True, name="calix-papers")

    def cancel(self):
        self.cancelled.set()

    def _scan(self, source, root, reader):
        stack = [root]
        walked = 0
        while stack:
            if self.cancelled.is_set():
                return
            folder = stack.pop()
            _safe_segments(folder)
            with os.scandir(folder) as entries:
                for entry in entries:
                    if self.cancelled.is_set():
                        return
                    walked += 1
                    if walked > 500000:
                        raise ValueError(SCAN_ERROR)
                    p = Path(entry.path)
                    if p.name.startswith((".", "$")) or not p.name.isprintable():
                        continue
                    try:
                        s = entry.stat(follow_symlinks=False)
                        attr = getattr(s, "st_file_attributes", 0)
                        if stat.S_ISLNK(s.st_mode) or attr & (stat.FILE_ATTRIBUTE_REPARSE_POINT |
                                stat.FILE_ATTRIBUTE_HIDDEN | stat.FILE_ATTRIBUTE_SYSTEM | stat.FILE_ATTRIBUTE_OFFLINE):
                            continue
                        if stat.S_ISDIR(s.st_mode):
                            stack.append(p)
                            continue
                        if not stat.S_ISREG(s.st_mode) or not _allowed(p):
                            continue
                        self.progress += 1
                        _need(self.progress <= MAX_FILES, SCAN_ERROR)
                        if not 0 < s.st_size <= MAX_FILE:
                            self.skipped += 1
                            continue
                        name = p.relative_to(root).as_posix()
                        old = self.cache.get((source, name))
                        if old and old[1:3] == (s.st_size, s.st_mtime_ns):
                            self.rows.append((source, name, *old))
                            continue
                        path = _safe_file(root, name)
                        if not _header(path):
                            self.skipped += 1
                            continue
                        ident = _fingerprint(path, self.cancelled)
                        info = _metadata(path, reader)
                        final = path.stat()
                        if s.st_size != final.st_size or s.st_mtime_ns != final.st_mtime_ns:
                            raise ValueError(SCAN_ERROR)
                        self.rows.append((source, name, ident, s.st_size, s.st_mtime_ns,
                                          json.dumps(info, ensure_ascii=False)))
                    except (OSError, ValueError, UnicodeError):
                        # An inaccessible subfolder must not erase previously indexed records.
                        if (self.progress > MAX_FILES or (source, p.relative_to(root).as_posix()) in self.cache
                                or entry.is_dir(follow_symlinks=False)):
                            raise
                        self.skipped += 1

    def _run(self):
        reader = _Reader()
        try:
            for ident, root in self.targets:
                self._scan(ident, _directory(root), reader)
        except Exception:
            self.error = SCAN_ERROR
        finally:
            try:
                reader.close()
            finally:
                self.done = True

    def commit(self, store):
        _need(self.done and not self.cancelled.is_set() and not self.error, SCAN_ERROR)
        stamp = datetime.now(KST).isoformat(timespec="seconds")
        with store.db:
            store.db.execute("BEGIN IMMEDIATE")
            for ident, path in self.targets:
                _directory(path)
                store.db.execute("""INSERT INTO research_folders VALUES(?,?,?)
                    ON CONFLICT(id) DO UPDATE SET scanned=excluded.scanned""", (ident, path, stamp))
                store.db.execute("DELETE FROM research_files WHERE root=?", (ident,))
            _need(store.db.execute("SELECT count(*) FROM research_files").fetchone()[0]+len(self.rows) <= MAX_FILES,
                  "서재에는 파일 20,000개까지 연결할 수 있습니다.")
            store.db.executemany("INSERT INTO research_files VALUES(?,?,?,?,?,?)", self.rows)



def _choose(api, ticket, context):
    from .secure_session import _protect
    _need(isinstance(ticket, str) and 1 < len(ticket) <= 64000)
    try:
        kind, owner, stamp, path = json.loads(_protect(bytes.fromhex(ticket), decrypt=True))
        _need(kind == "calix.research.folder.1" and owner == context and type(stamp) is int
              and -2 <= time.time() - stamp <= 120)
        folder = _directory(path)
        data = Path(api.folder).resolve()
        _need(not (folder.is_relative_to(data) or data.is_relative_to(folder)), BAD_ROOT)
        return folder
    except (ValueError, RuntimeError, TypeError, OSError):
        raise ValueError(BAD_ROOT) from None


def _job(api, name, p):
    job = getattr(api, name, None)
    _need(job and job.context == p["context"] and job.id == p.get("job"), STALE)
    return job


def _begin(api, p):
    db = api.store.db
    _need(not getattr(api, "paper_job", None), BUSY)
    folders = [(row[0], row[1]) for row in db.execute("SELECT id,path FROM research_folders")]
    if p.get("ticket"):
        _need(len(folders) < 24, "폴더는 24개까지 연결할 수 있습니다.")
        path = _choose(api, p["ticket"], p["context"])
        for _, current in folders:
            _need(not (path.is_relative_to(current) or Path(current).is_relative_to(path)),
                  "이미 연결된 폴더가 포함되어 있습니다.")
        folders = [(uuid4().hex, str(path))]
    elif p.get("id"):
        key = _id(p["id"])
        folders = [(i, name) for i, name in folders if i == key]
    else:
        _need(p.get("all") is True)
    _need(folders, STALE)
    ids = {x[0] for x in folders}
    cache = {(row[0], row[1]): tuple(row[2:]) for row in db.execute("SELECT * FROM research_files") if row[0] in ids}
    job = Scan(p["context"], folders, cache)
    api.paper_job = job
    job.thread.start()
    return dict(job=job.id)


def overview(store, api):
    folders = [dict(id=row[0], path=row[1], name=Path(row[1]).name, scanned=row[2], count=row[3])
               for row in store.db.execute("""SELECT f.id,f.path,f.scanned,count(p.name)
                   FROM research_folders f LEFT JOIN research_files p ON f.id=p.root
                   GROUP BY f.id ORDER BY f.path COLLATE NOCASE""")]
    today = datetime.now(KST).date()
    usage = {row[0]: tuple(row[1:]) for row in store.db.execute(
        """SELECT digest,MAX(opened),sum(hits),sum(CASE WHEN day BETWEEN ? AND ? THEN hits ELSE 0 END)
           FROM research_reads GROUP BY digest""", ((today - timedelta(days=29)).isoformat(), today.isoformat()))}
    files = {}
    for root, name, digest, size, info in store.db.execute(
            "SELECT root,name,digest,size,info FROM research_files ORDER BY root,name"):
        if digest not in files:
            last, hits, recent = usage.get(digest, ("", 0, 0))
            files[digest] = dict(id=digest, locations=[], hits=hits, last=last, recentHits=recent, **json.loads(info))
        files[digest]["locations"].append(dict(root=root, name=name, size=size))
    job = getattr(api, "paper_job", None)
    return dict(folders=folders, files=list(files.values()), job=job.id if job else "")


def _resolve(store, p):
    ident = _id(p.get("id"), paper=True)
    chosen = p.get("location")
    _need(not chosen or isinstance(chosen, dict))
    for folder, name, size, changed, root in store.db.execute(
            """SELECT f.path,p.name,p.size,p.modified,p.root FROM research_files p
               JOIN research_folders f ON p.root=f.id WHERE p.digest=? ORDER BY p.root,p.name""", (ident,)):
        if chosen and (root != chosen.get("root") or name != chosen.get("name")):
            continue
        try:
            path = _safe_file(_directory(folder), name)
            current = path.stat()
            if current.st_size == size and current.st_mtime_ns == changed and _header(path):
                return path
        except (ValueError, OSError):
            continue
    raise ValueError(MISSING)


def _interpreter(path=None, page=None):
    # The engine looks up the indexed file. Never accept a command or path from the WebView.
    if getattr(sys, "frozen", False):
        command = [str(Path(sys.executable).with_name("Calix-Interpreter.exe"))]
    else:
        engine = Path(__file__).resolve().parents[1] / "desktop/src-tauri/engine"
        command = [str(engine / "Calix-Interpreter.exe")]
    if page is not None:
        command.extend(["--page", str(page)])
    if path:
        command.append(str(path))
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("CALIX_", "_PYI_", "PYINSTALLER_"))}
    subprocess.Popen(command, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                     stderr=subprocess.DEVNULL, close_fds=True,
                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def _open(path):
    os.startfile(str(path), "open")


class Preview:
    def __init__(self, context, path, page, digest, term=""):
        self.context, self.id, self.digest = context, uuid4().hex, digest
        self.done, self.result = False, {}
        self.thread = threading.Thread(target=self._read, args=(path, page, term), daemon=True, name="calix-preview")

    def _read(self, path, page, term):
        reader = _Reader()
        try:
            value = reader.read(path, page, term)
            if term:
                matches = value.get("matches")
                if isinstance(matches, list) and len(matches) <= 100 and all(
                    isinstance(x, dict) and type(x.get("page")) is int and 1 <= x["page"] <= 4000
                    and isinstance(x.get("excerpt"), str) and len(x["excerpt"]) <= 300 for x in matches
                ):
                    self.result = dict(matches=[dict(page=x["page"], excerpt=x["excerpt"]) for x in matches],
                                       truncated=value.get("truncated") is True)
                return
            if (isinstance(value.get("png"), str) and value["png"].startswith("iVBORw0KGgo")
                    and type(value.get("pages")) is int and page <= value["pages"] <= 1_000_000):
                self.result = dict(page=page, png=value["png"], pages=value["pages"],
                                   text=value["text"][:90000] if isinstance(value.get("text"), str) else "")
        finally:
            try:
                reader.close()
            finally:
                self.done = True


def _remember(store, ident):
    now = datetime.now(KST)
    with store.db:
        store.db.execute("""INSERT INTO research_reads VALUES(?,?,?,1)
            ON CONFLICT(digest,day) DO UPDATE SET opened=excluded.opened,hits=hits+1""",
            (ident, now.date().isoformat(), now.isoformat(timespec="microseconds")))

def dispatch(api, method, p):
    store = api.store
    if method == "research.scan":
        return _begin(api, p)
    if method == "research.cancel":
        job = _job(api, "paper_job", p)
        job.cancel()
        api.paper_job = None
        return True
    if method == "research.poll":
        job = _job(api, "paper_job", p)
        done = job.done
        if done:
            api.paper_job = None
            if job.error:
                raise ValueError(SCAN_ERROR)
            try:
                job.commit(store)
            except OSError:
                raise ValueError(SCAN_ERROR) from None
        return dict(done=done, count=job.progress, skipped=job.skipped)
    if method == "research.detach":
        _need(not getattr(api, "paper_job", None), BUSY)
        key = _id(p.get("id"))
        with store.db:
            store.db.execute("DELETE FROM research_files WHERE root=?", (key,))
            _need(store.db.execute("DELETE FROM research_folders WHERE id=?", (key,)).rowcount, STALE)
        return True
    if method == "research.interpreter":
        _need(set(p) <= {"id", "page", "context"})
        path = _resolve(store, p) if "id" in p else None
        page = p.get("page")
        _need(path is None or path.suffix.lower() == ".pdf")
        _need(page is None or (path and type(page) is int and 1 <= page <= 20000))
        try:
            _interpreter(path, page)
        except OSError:
            raise ValueError("Calix Interpreter를 열 수 없습니다. 설치 파일을 확인하세요.") from None
        if path:
            _remember(store, p["id"])
        return True
    if method in ("research.open", "research.reveal"):
        path = _resolve(store, p)
        try:
            _open(path if method == "research.open" else path.parent)
        except (AttributeError, OSError):
            raise ValueError("연결된 앱을 확인하세요.") from None
        if method == "research.open":
            _remember(store, p["id"])
        return True
    if method in ("research.preview", "research.search_text"):
        search = method == "research.search_text"
        key = "paper_search" if search else "paper_preview"
        existing = getattr(api, key, None)
        _need(not existing or existing.done, "미리보기를 준비하고 있습니다.")
        page = 1 if search else p.get("page", 1)
        term = p.get("term") if search else ""
        _need(not search or (isinstance(term, str) and term.strip() and len(term)<=120 and term.isprintable()))
        path = _resolve(store, p)
        _need(type(page) is int and 1 <= page <= 1_000_000 and path.suffix.lower() == ".pdf", NO_PREVIEW)
        preview = Preview(p["context"], path, 0 if search else page, p["id"], term)
        setattr(api, key, preview)
        preview.thread.start()
        return dict(job=preview.id)
    if method in ("research.page", "research.matches"):
        search = method == "research.matches"
        key = "paper_search" if search else "paper_preview"
        job = _job(api, key, p)
        if not job.done:
            return dict(done=False)
        setattr(api, key, None)
        _need(job.result, "본문을 검색하지 못했습니다." if search else NO_PREVIEW)
        if not search and p.get("visit"):
            visit = (job.context, job.digest, _id(p["visit"]))
            if getattr(api, "paper_last_visit", None) != visit:
                _remember(store, job.digest)
                api.paper_last_visit = visit
        return dict(done=True, **job.result)
    raise ValueError("연구실 메뉴를 확인하세요.")
