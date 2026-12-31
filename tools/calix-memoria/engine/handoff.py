"""AnkiWeb handoff. Only the official desktop client connects to AnkiWeb."""
from __future__ import annotations

from http.client import HTTPConnection
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys

from profiles import Problem, ordinary, require, sibling_media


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
    require(libs.managed(path) or base in libs.bases,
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
