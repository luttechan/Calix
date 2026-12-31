"""Profile discovery, single-writer handoff and pre-open recovery copies."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import pickle
import secrets
import sqlite3
import stat
import time


class Problem(Exception):
    def __init__(self, message: str, code="invalid"):
        self.code = code
        super().__init__(message)


def require(condition, message="선택한 항목을 확인하세요.", code="invalid"):
    if not condition:
        raise Problem(message, code)


def ordinary(path: Path, folder=False):
    try:
        info = path.lstat()
        return not (info.st_file_attributes & 0x400 if hasattr(info, "st_file_attributes")
                    else stat.S_ISLNK(info.st_mode)) and (
                        stat.S_ISDIR(info.st_mode) if folder else stat.S_ISREG(info.st_mode))
    except OSError:
        return False


def ensure(folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    require(ordinary(folder, True), "폴더를 확인할 수 없습니다.")
    return folder


def existing(path: Path):
    # Reject guessed paths. Anki otherwise creates an empty collection on a typo.
    return (path.is_absolute() and path.name.casefold() == "collection.anki2"
            and ordinary(path.parent, True) and ordinary(path) and path.stat().st_size > 0)


def identifier(path: Path):
    return hashlib.sha256(os.path.normcase(str(path)).encode()).hexdigest()[:24]


def sibling_media(path: Path):
    return path.parent / "collection.media"


def backup(path: Path, target: Path):
    """Read a consistent SQLite snapshot including committed WAL pages, without
    updating the source schema. Never rotate the user's own Anki backups."""
    require(existing(path), "Anki 컬렉션을 찾지 못했습니다.", "missing")
    require(path.stat().st_nlink == 1, "복제 링크로 연결된 파일입니다. 원본 폴더를 선택하세요.")
    for leaf in ["collection.media", "collection.media.db2", "collection.anki2-wal", "collection.anki2-shm"]:
        p = path.parent / leaf
        if os.path.lexists(p):
            require(ordinary(p, leaf == "collection.media"), "연결된 폴더 대신 원본 프로필을 선택하세요.")
    ensure(target)
    temp = target / (secrets.token_hex(12) + ".tmp")
    stamp = time.time_ns()
    done = target / f"before-{stamp}.anki2"
    try:
        start = time.monotonic()

        def progress(status, _left, _total):
            if status in (sqlite3.SQLITE_LOCKED, sqlite3.SQLITE_BUSY) and time.monotonic()-start > 1:
                raise Problem("Anki에서 같은 서재를 사용 중입니다. 동기화를 마친 뒤 Anki를 닫아 주세요.", "busy")

        source = sqlite3.connect(path.as_uri()+"?mode=ro", uri=True, timeout=0.35)
        try:
            source.execute("PRAGMA trusted_schema=OFF")
            tables = {x[0] for x in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            require({"col", "cards", "notes", "revlog"} <= tables, "Anki 컬렉션 형식이 아닙니다.")
            version = source.execute("select ver from col limit 1").fetchone()
            require(version and isinstance(version[0], int) and version[0] >= 11, "기존 Anki에서 먼저 업그레이드해 주세요.")
            dest = sqlite3.connect(temp)
            try:
                # Anki schemas name a Unicode collation. quick_check only checks
                # page and record integrity, not the sort order of its indices.
                dest.create_collation("unicase", lambda a,b: (a.casefold()>b.casefold())-(a.casefold()<b.casefold()))
                dest.execute("PRAGMA trusted_schema=OFF")
                source.backup(dest, pages=512, progress=progress, sleep=.04)
                require(dest.execute("pragma quick_check(1)").fetchone() == ("ok",),
                        "서재에 오류가 있습니다. Anki에서 데이터베이스 검사를 실행하세요.")
            finally:
                dest.close()
        finally:
            source.close()
        os.replace(temp, done)
        # Only our own rolling snapshots are rotated. The first remains available.
        owned = sorted(p for p in target.glob("before-*.anki2")
                       if p.stem[7:].isdigit() and ordinary(p))
        for older in owned[1:-2]:
            try:
                older.unlink()
            except OSError:
                pass
        return done
    except sqlite3.Error as exc:
        if "lock" in str(exc).lower() or "busy" in str(exc).lower():
            raise Problem("다른 앱에서 사용 중입니다. Anki를 닫은 뒤 다시 연결하세요.", "busy") from None
        raise Problem("서재를 읽지 못했습니다. 원본은 변경하지 않았습니다.", "backup") from None
    except OSError:
        raise Problem("복구용 사본을 만들지 못했습니다. 남은 공간과 권한을 확인하세요.", "backup") from None
    finally:
        temp.unlink(missing_ok=True)


def register_new_profile(folder: Path):
    """Only bootstrap a fresh, private Anki base. No data from prefs is ever
    unpickled here. Profile defaults adapted from aqt/profiles.py (26.11),
    Copyright Anki Software, LLC and contributors, AGPL-3.0-or-later."""
    database = folder.parent / "prefs21.db"
    require(not os.path.lexists(database), "이미 사용 중인 프로필입니다.")
    profile = dict(mainWindowGeom=None, mainWindowState=None, numBackups=50,
                   lastOptimize=int(time.time()), searchHistory=[], syncKey=None,
                   syncMedia=True, autoSync=True, allowHTML=False, importMode=1,
                   lastColour="#00f", stripHTML=True, deleteMedia=False)
    meta = dict(ver=0, updates=True, created=int(time.time()), id=secrets.randbits(63),
                lastMsg=0, suppressUpdate=False, firstRun=False, defaultLang="ko",
                last_loaded_profile_name=folder.name)
    with database.open("xb"):
        pass
    conn = sqlite3.connect(database)
    try:
        conn.execute("create table profiles (name text primary key collate nocase, data blob not null)")
        conn.execute("insert into profiles(name, data) values (?,?)",
                     (folder.name, pickle.dumps(profile, protocol=4)))
        conn.execute("insert into profiles(name, data) values ('_global',?)",
                     (pickle.dumps(meta, protocol=4),))
        conn.commit()
    finally:
        conn.close()


def profile_name(name):
    name = name.strip()
    require(0 < len(name) <= 48 and name.casefold() not in
            {"addons21", "addons", "backups", "logs", "_global", "prefs21.db"}
            and not name.endswith(".") and not any(c in '<>:"/\\|?*' or ord(c) < 32 for c in name)
            and not getattr(os.path,"isreserved",lambda _: False)(name), "서재 이름을 확인하세요.")
    return name


class Libraries:
    def __init__(self, local: Path, bases: list[Path]):
        self.root = ensure(local)
        self.bases = bases
        self.known: dict[str, Path] = {}
        self.settings = self.root / "preferences.json"
        try:
            self.prefs = json.loads(self.settings.read_text(encoding="utf-8"))
            if not isinstance(self.prefs, dict):
                self.prefs = {}
        except (OSError, UnicodeError, ValueError):
            self.prefs = {}

    def save(self, **props):
        prefs = {**self.prefs, **props}
        tmp = self.root / (secrets.token_hex(10) + ".tmp")
        with tmp.open("x", encoding="utf-8") as f:
            json.dump(prefs, f, ensure_ascii=False)
        os.replace(tmp, self.settings)
        self.prefs = prefs

    def register(self, path: Path):
        require(existing(path), "프로필의 collection.anki2 파일을 선택하세요.", "missing")
        key = identifier(path)
        self.known[key] = path
        return self.details(path)

    def details(self, path):
        return dict(id=identifier(path), name=path.parent.name, path=str(path.parent),
                    media=str(sibling_media(path)), managed=self.managed(path),
                    backup=str(self.recovery(path)))

    def managed(self, path):
        return path.parent.parent.parent == self.root / "libraries"

    def recovery(self, path):
        return self.root / "recovery" / identifier(path)

    def discover(self, folder: Path):
        require(folder.is_absolute() and ordinary(folder,True),"프로필 폴더를 선택하세요.")
        if folder.name.casefold()=="collection.media":
            folder=folder.parent
        if existing(folder/"collection.anki2"):
            return [self.register(folder/"collection.anki2")]
        roots=(folder,folder/"Anki2")
        matches={}
        for root in roots:
            if not ordinary(root,True):
                continue
            for child in root.iterdir():
                if not ordinary(child,True) or child.name.casefold() in {"addons21","addons","backups","logs"}:
                    continue
                path=child/"collection.anki2"
                if existing(path):
                    matches[identifier(path)]=self.register(path)
        return list(matches.values())

    def list(self):
        from anki.buildinfo import version
        recent = self.prefs.get("recent", [])
        paths = [Path(p) for p in recent[:16] if isinstance(p, str)] if isinstance(recent, list) else []
        local = self.root / "libraries"
        bases = self.bases.copy()
        if ordinary(local, True):
            bases.extend(sorted(d for d in local.iterdir() if ordinary(d, True)))
        for base in bases:
            try:
                if base.is_absolute() and ordinary(base, True):
                    if existing(base/"collection.anki2"):
                        paths.append(base/"collection.anki2")
                    paths.extend(d/"collection.anki2" for d in sorted(base.iterdir())
                                 if d.name not in ("addons21", "addons", "backups", "logs")
                                 and ordinary(d, True))
            except OSError:
                continue
        rows = {}
        for path in paths:
            try:
                if existing(path):
                    rows[identifier(path)] = self.register(path)
            except OSError:
                continue
        if __package__:
            from . import linking
        else:
            import linking
        linking.discover(self,rows)
        return dict(libraries=list(rows.values()), engine=version,
                    last=self.prefs.get("last"), theme=self.prefs.get("theme", "system"))

    def new_path(self, name: str):
        name=profile_name(name)
        base = ensure(self.root / "libraries" / secrets.token_hex(10))
        folder = ensure(base / name)
        register_new_profile(folder)
        return folder / "collection.anki2"

    def opened(self, path):
        self.register(path)
        old = self.prefs.get("recent")
        recent = [str(path)] + ([x for x in old if isinstance(x,str) and x != str(path)] if isinstance(old,list) else [])
        self.save(last=identifier(path), recent=recent[:16])

    def resolve(self, key):
        path = self.known.get(str(key))
        require(path and existing(path), "서재 위치가 바뀌었습니다. 다시 선택하세요.", "missing")
        return path
