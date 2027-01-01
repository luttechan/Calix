"""AnkiWeb handoff. Only the official desktop client connects to AnkiWeb."""
from __future__ import annotations

from http.client import HTTPConnection
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time
import zipfile

from profiles import Problem, existing, identifier, ordinary, require, sibling_media


def official_app():
    if sys.platform != "win32":
        return None
    paths = []
    import winreg
    for hive in [winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER]:
        try:
            with winreg.OpenKey(hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\anki.exe") as reg:
                paths.append(Path(winreg.QueryValue(reg,None).strip('"')))
        except OSError:
            continue
    for var in ["ProgramW6432", "ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]:
        if os.environ.get(var):
            paths.extend(Path(os.environ[var])/name for name in
                         ("Anki/Anki.exe","Programs/Anki/Anki.exe"))
    for candidate in paths:
        if (candidate.name.casefold()=="anki.exe" and candidate.is_absolute()
                and ordinary(candidate) and ordinary(candidate.parent, True)):
            return candidate
    return None


def ready_for_anki(libs, path):
    # Never launch an unknown base (it may contain executable add-ons and
    # serialized Python preferences). Use an explicit manual handoff there.
    base = path.parent.parent
    require(existing(path) and (libs.managed(path) or base in libs.bases) and ordinary(base, True),
            "이 경로는 직접 연결한 서재입니다. 서재를 닫고 Anki에서 같은 프로필로 동기화하세요.", "manual")
    prefs = base/"prefs21.db"
    require(ordinary(prefs), "Anki 프로필 등록 정보가 없습니다. Anki에서 프로필을 먼저 확인하세요.", "manual")
    try:
        con = sqlite3.connect(prefs.as_uri()+"?mode=ro", uri=True, timeout=.4)
        try:
            con.execute("pragma trusted_schema=off")
            require(con.execute("select 1 from profiles where name=? collate binary",
                                (path.parent.name,)).fetchone(),
                    "Anki에 등록된 프로필 이름과 다릅니다. Anki에서 확인하세요.", "manual")
        finally:
            con.close()
    except sqlite3.Error:
        raise Problem("프로필을 확인하지 못했습니다. Anki에서 직접 동기화하세요.", "manual") from None


LINK_NAME = "calix_memoria_link"


def link_archive():
    """Use only the matching add-on packaged with this exact engine build."""
    if not getattr(sys, "frozen", False):
        return None
    from _memoria_link_bundle import DIGEST
    archive = Path(sys.executable).with_name("Memoria-Link.ankiaddon")
    if not ordinary(archive) or archive.stat().st_size > 8 * 1024 * 1024:
        return None
    content = archive.read_bytes()
    return content if hashlib.sha256(content).hexdigest() == DIGEST else None


# Released 2.0.0 add-on. Fingerprint the installed files, independent of zip timestamps.
PREVIOUS_LINKS = {"38c85f2354c518965cf3ec0e5eb805e4ca8c6d67b5c33edebb5459db4ce07598"}


def fingerprint(files):
    digest = hashlib.sha256()
    for name, data in sorted(files.items()):
        digest.update(name.encode("utf8") + b"\0" + hashlib.sha256(data).digest())
    return digest.hexdigest()


def link_files(content):
    with zipfile.ZipFile(io.BytesIO(content)) as bundle:
        files = {}
        for item in bundle.infolist():
            name = item.filename
            require(name not in files and (name in {"LICENSE.txt", "manifest.json"} or
                    (name.endswith(".py") and name[:-3].isascii() and name[:-3].isidentifier())))
            files[name] = bundle.read(item)
    require("__init__.py" in files and "manifest.json" in files and
            json.loads(files["manifest.json"]).get("package") == LINK_NAME)
    return files


def installed_link(target):
    require(ordinary(target, True))
    files = {}
    meta = None
    size = 0
    for file in target.iterdir():
        if file.name == "__pycache__" and ordinary(file, True):
            continue
        if file.name == "user_files" and ordinary(file, True) and not any(file.iterdir()):
            continue
        require(ordinary(file))
        size += file.stat().st_size
        require(size <= 8 * 1024 * 1024)
        if file.name == "meta.json":
            meta = file.read_bytes()
            settings = json.loads(meta)
            require(isinstance(settings, dict) and not settings.get("disabled"))
        else:
            files[file.name] = file.read_bytes()
    return fingerprint(files), meta


def sync_info(libs, path):
    info = dict(available=bool(official_app()), link=False, install=False)
    try:
        ready_for_anki(libs, path)
    except Problem:
        return dict(info, manual=True)
    folder = path.parent.parent / "addons21"
    if os.path.lexists(folder) and not ordinary(folder, True):
        return dict(info, blocked=True)
    target = folder / LINK_NAME
    try:
        content = link_archive()
        if not os.path.lexists(target):
            return dict(info, install=bool(info["available"] and content))
        installed, _ = installed_link(target)
        if content and installed == fingerprint(link_files(content)):
            return dict(info, link=True)
        if installed in PREVIOUS_LINKS:
            return dict(info, link=True, update=bool(info["available"] and content))
    except (OSError, Problem, ValueError, zipfile.BadZipFile):
        pass
    return dict(info, blocked=True)


def install_link(libs, path, *, upgrade=False):
    """Only run for an explicit sync/install action on a registered Anki base."""
    ready_for_anki(libs, path)
    content = link_archive()
    require(content, "현재 버전의 Memoria Link 파일을 확인할 수 없습니다.")
    files = link_files(content)
    folder = path.parent.parent / "addons21"
    folder.mkdir(exist_ok=True)
    target = folder / LINK_NAME
    conflict = "기존 확장 프로그램을 유지했습니다. Anki의 확장 프로그램 목록을 확인하세요."
    require(ordinary(folder, True) and os.path.lexists(target) == upgrade, conflict)
    if upgrade:
        previous, meta = installed_link(target)
        require(previous in PREVIOUS_LINKS, conflict)
        if meta is not None:
            files["meta.json"] = meta
    # Move a complete folder into place. Preserve the verified previous build outside addons21.
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix=".memoria-link-") as tmp:
        staging = Path(tmp)/LINK_NAME
        staging.mkdir()
        for name, data in files.items():
            with (staging/name).open("xb") as stream:
                stream.write(data)
        require(ordinary(folder, True) and os.path.lexists(target) == upgrade, conflict)
        if upgrade:
            require(installed_link(target) == (previous, meta), conflict)
            backup = folder.parent / f".calix-link-backup-{time.time_ns()}"
            target.rename(backup)
        try:
            staging.rename(target)
        except OSError:
            if upgrade and not os.path.lexists(target):
                backup.rename(target)
            raise


def start_request(path, nonce, link):
    return dict(token=nonce, path=path, sent=False, link=link, until=time.monotonic()+30,
                since=int(time.time()*1000))


def monitor(pending, link, reply):
    pending["sent"] = True
    ticket = reply.get("ticket") if isinstance(reply, dict) else None
    if not isinstance(ticket, str) or len(ticket) != 32:
        return False
    pending.update(bridge=link, ticket=ticket, until=time.monotonic()+900)
    return True


def poll(pending):
    if time.monotonic() >= pending["until"]:
        return dict(status="check")
    try:
        result = pending["bridge"].call("syncProgress", {"ticket": pending["ticket"]})
        state = result.get("status") if isinstance(result, dict) else None
        if state in ("login", "syncing", "media", "complete", "cancelled", "check"):
            return dict(status=state)
    except Problem:
        pass
    return dict(status="check")


def continue_request(libs, pending, token, *, anki_connect=False):
    """Wait for the requested profile only. A missing response is not permission to retry sync."""
    import linking
    require(pending and pending["token"]==token, "서재를 다시 여세요.", "closed")
    if pending.get("ticket") and not anki_connect:
        return poll(pending)
    require(not pending["sent"], "이미 요청했습니다. Anki에서 진행 상황을 확인하세요.")
    path = pending["path"]
    if anki_connect:
        status = request_sync(path)
        pending["sent"] = status in {"sent","check"}
        return dict(status=status)
    if not pending["link"] or time.monotonic()>=pending["until"]:
        return dict(status="manual")
    record = linking.detect(libs,path)
    if not record:
        return dict(status="waiting")
    link = linking.Link(record)
    try:
        book = link.call("open",dict(id=identifier(path)))
        require(isinstance(book,dict) and isinstance(book.get("session"),str) and book["session"])
        args = dict(session=book["session"],ankiweb=True)
        if book.get("syncMonitor") is True:
            args["since"] = pending["since"]
        if time.monotonic()>=pending["until"]:
            return dict(status="manual")
        pending["sent"] = True
        if monitor(pending, link, link.call("sync", args)):
            return dict(status="syncing")
    except Problem as exc:
        if exc.code=="inuse" and not pending["sent"]:
            return dict(status="busy")
        return dict(status="check" if pending["sent"] else "manual")
    return dict(status="sent")


def launch(exe, path=None):
    # The PyInstaller runtime's DLL directory must not leak into Anki.
    clean = {k:v for k,v in os.environ.items() if not k.upper().startswith(
             ("_PYI", "PYTHON", "QT_", "QML_", "WEBVIEW2_", "CALIX_"))}
    clean["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    if os.name=="nt" and getattr(sys, "frozen", False):
        import ctypes
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    try:
        args = [str(exe)]
        if path is not None:
            args.extend(["--base="+str(path.parent.parent), "--profile="+path.parent.name])
        subprocess.Popen(args,
                         cwd=exe.parent, close_fds=True, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=clean)
    finally:
        if os.name=="nt" and getattr(sys, "frozen", False):
            ctypes.windll.kernel32.SetDllDirectoryW(sys._MEIPASS)


def call_addon(action):
    # No web requests, proxies or credentials. The optional add-on is local.
    conn = HTTPConnection("127.0.0.1", 8765, timeout=2.8 if action=="sync" else .85)
    try:
        body = json.dumps({"action":action, "version":6, "params":{}}).encode()
        conn.request("POST", "/", body, {"Content-Type":"application/json"})
        resp = conn.getresponse()
        if resp.status != 200:
            raise ValueError()
        result = json.loads(resp.read(32768))
        if not isinstance(result, dict) or result.get("error") or "result" not in result:
            raise ValueError()
        return result["result"]
    finally:
        conn.close()


def request_sync(path, call=call_addon):
    try:
        if call("getActiveProfile") != path.parent.name:
            return "mismatch"
        folder = call("getMediaDirPath")
        if not isinstance(folder, str) or Path(folder) != sibling_media(path):
            return "mismatch"
        if call("getActiveProfile") != path.parent.name:
            return "mismatch"
    except Exception:
        return "manual"
    try:
        call("sync")
        return "sent"
    except Exception:
        # A timeout may mean Anki is already working. Never auto-retry.
        return "check"
