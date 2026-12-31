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


def sync_info(libs, path):
    info = dict(available=bool(official_app()), link=False, install=False)
    try:
        ready_for_anki(libs, path)
    except Problem:
        return dict(info, manual=True)
    folder = path.parent.parent / "addons21"
    if os.path.lexists(folder) and not ordinary(folder, True):
        return info
    link = folder / LINK_NAME
    if os.path.lexists(link):
        return dict(info, link=ordinary(link, True) and ordinary(link/"__init__.py"))
    return dict(info, install=bool(info["available"] and link_archive()))


def install_link(libs, path):
    """Called only via the separate install-and-open button; never upgrade in place."""
    ready_for_anki(libs, path)
    content = link_archive()
    require(content, "현재 버전의 Memoria Link 파일을 확인할 수 없습니다.")
    folder = path.parent.parent / "addons21"
    folder.mkdir(exist_ok=True)
    target = folder / LINK_NAME
    require(ordinary(folder, True) and not os.path.lexists(target),
            "기존 확장 프로그램을 유지했습니다. Anki의 확장 프로그램 목록을 확인하세요.")
    # Stage outside addons21 so Anki never loads a partial package.
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix=".memoria-link-") as tmp:
        staging = Path(tmp)/LINK_NAME
        staging.mkdir()
        with zipfile.ZipFile(io.BytesIO(content)) as bundle:
            for item in bundle.infolist():
                name = item.filename
                require(name in {"LICENSE.txt", "manifest.json"} or
                        (name.endswith(".py") and name[:-3].isascii() and name[:-3].isidentifier()))
                with (staging/name).open("xb") as stream:
                    stream.write(bundle.read(item))
        require(ordinary(staging/"__init__.py") and
                json.loads((staging/"manifest.json").read_bytes()).get("package")==LINK_NAME)
        require(ordinary(folder, True) and not os.path.lexists(target))
        staging.rename(target)


def start_request(path, nonce, link):
    return dict(token=nonce, path=path, sent=False, link=link, until=time.monotonic()+30)


def continue_request(libs, pending, token, *, anki_connect=False):
    """Wait for the requested profile only. A missing response is not permission to retry sync."""
    import linking
    require(pending and pending["token"]==token, "서재를 다시 여세요.", "closed")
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
        if time.monotonic()>=pending["until"]:
            return dict(status="manual")
        pending["sent"] = True
        link.call("sync",args)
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
