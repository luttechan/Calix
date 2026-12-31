"""iris delivery from Lutein Studio. Collection access stays on the Anki thread."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time

import requests
from bs4 import BeautifulSoup

if __package__:
    from .profiles import Problem, ensure, ordinary, require
else:
    from profiles import Problem, ensure, ordinary, require

SITE = "https://lutein-studio.org/iris/"
SOURCE = "https://api.github.com/repos/luttechan/luttechan.github.io/"
FILES = {"new":"iris.apkg", "public":"iris.exe", "personal":"iris-personal.exe"}
FLOOR = {"new":"5.2", "public":"5.2.1", "personal":"5.2.1"}
KNOWN = {
    "new":"09b65bbb6faff8e01f7718223f20ac4656c8029b216e250533e2eabcee5cdddc",
    "public":"9d9e9e2ebf67e06b1b784fcb3957b590f7e772e4f7bc7fc4bcc08f59ef0efe75",
    "personal":"f55dcf480e8f0d12ac972b134352f79885250f6fbaf1cf61ddef9f4d230d5a05",
}
TARGET = "Deck::2026::영어::TOEIC & TEPS"
FORMS = {
    "3c3a2fa9a4d7dc034a24fe6d5e51035ad8bba6b1bf253cee722edec2595e3df0":"hint",
    "89a814991e9abf4dbe4e2a3f56b9a002ef38b0e4b14638d325ec7a0b494eabdc":"plain",
}
REFRESH = "배포 파일이 바뀌었습니다. 업데이트를 다시 확인하세요."
UNAVAILABLE = "아이리스 배포처에 연결할 수 없습니다. 잠시 후 다시 시도하세요."
ACTIONS = {"irisInfo","irisCheck","irisAuto","irisStatus","irisGet","irisStop","irisApply","irisWait"}


def version(value):
    require(isinstance(value,str) and re.fullmatch(r"[1-9][0-9]{0,2}(?:\.[0-9]{1,4}){1,3}",value), REFRESH)
    digits = tuple(int(i) for i in value.split("."))
    return digits + (0,) * (4-len(digits))


def published(html, listing):
    keys = {v:k for k,v in FILES.items()}
    info = {row["name"]:row for row in listing if row.get("name") in keys and row.get("type")=="file"}
    result = {}
    for a in BeautifulSoup(html,"html.parser").find_all("a", href=True):
        name, sep, v = a["href"].partition("?v=")
        if name not in keys or not sep:
            continue
        kind = keys[name]
        record = info.get(name)
        require(record and kind not in result and version(v)>=version(FLOOR[kind]), REFRESH)
        size = record.get("size")
        require(isinstance(size,int) and 1024 <= size <= 250*1024*1024 and
                re.fullmatch("[a-f0-9]{40}",record["sha"]), REFRESH)
        result[kind] = dict(version=v, size=size, blob=record["sha"])
    require(set(result)==set(FILES), REFRESH)
    return result


def client():
    session=requests.Session()
    session.trust_env=False
    session.headers.update({"User-Agent":"Calix-Memoria/2 (iris installer)"})
    return session


def fetch(session,url,cap,cb=None,*,raw=False):
    headers={"Accept":"application/vnd.github.raw+json"} if raw else {}
    start=time.monotonic()
    with session.get(url,stream=True,timeout=(6,13),headers=headers,allow_redirects=False) as res:
        require(res.status_code==200, UNAVAILABLE)
        data=bytearray()
        for chunk in res.iter_content(chunk_size=128*1024):
            require(len(data)+len(chunk)<=cap, REFRESH)
            require(time.monotonic()-start < 240, UNAVAILABLE)
            data.extend(chunk)
            if cb:
                cb(len(data))
        return bytes(data)


def catalog():
    import json
    with client() as http:
        site=fetch(http,SITE,256*1024)
        files=json.loads(fetch(http,SOURCE+"contents/iris",512*1024))
        return published(site.decode("utf-8"), files)


def get_verified(kind, entry, cb):
    require(kind in FILES and re.fullmatch("[a-f0-9]{40}",entry["blob"]), REFRESH)
    with client() as http:
        payload=fetch(http,SITE+FILES[kind]+"?v="+entry["version"],entry["size"],cb)
        require(len(payload)==entry["size"],REFRESH)
        require(payload.startswith(b"PK" if kind=="new" else b"MZ"), REFRESH)
        sha=hashlib.sha256(payload).hexdigest()
        if sha!=KNOWN[kind]:
            # Changed assets, including same-version replacements, must also be
            # published byte-for-byte in the studio repository.
            peer=fetch(http,SOURCE+"git/blobs/"+entry["blob"],entry["size"],raw=True)
            require(payload==peer, REFRESH)
        return payload,sha


def identify(col, *, models_only=False):
    root = col.decks.id_for_name(TARGET)
    known, modern, modes, sources = set(), set(), set(), set()
    signatures=set()
    for item in col.models.all_names_and_ids():
        model=col.models.get(item.id)
        if not model or not model["tmpls"]:
            continue
        front=model["tmpls"][0]["qfmt"]
        if "iris-deck" not in front and "iris" not in item.name.casefold() and "cl-english" not in front:
            continue
        if not col.db.scalar("select 1 from notes where mid=? limit 1",item.id):
            continue
        key=hashlib.sha256(front.replace("\r","").strip().encode()).hexdigest()
        known.add(item.id)
        signatures.add(key)
        if key in FORMS:
            modern.add(item.id)
            modes.add(FORMS[key])
        if item.id in {1798295000110,1798295000111}:
            sources.add("public")
        elif item.id in {1798295000100,1798295000101}:
            sources.add("personal")
    if models_only:
        return known
    cards = len(col.decks.cids(root,children=True)) if root else 0
    signature=hashlib.sha256(" ".join(sorted(signatures)).encode()).hexdigest() if signatures else ""
    return dict(deck=str(root) if root else "", installed=bool(known or cards), cards=cards,
                edition=next(iter(sources)) if len(sources)==1 else "",
                variant=next(iter(modes)) if len(modes)==1 else "",
                signature=signature,version="5.2" if known and known==modern else "")


def run_installer(exe, path):
    require(os.name=="nt" and ordinary(exe) and ordinary(path), "설치기를 실행할 수 없습니다.")
    env=os.environ.copy()
    env["ANKI_BASE"]=str(path.parent)
    env["PYINSTALLER_RESET_ENVIRONMENT"]="1"
    # Avoid propagating PyInstaller's DLL search directory to the Tauri installer.
    import ctypes
    kernel=ctypes.WinDLL("kernel32",use_last_error=True)
    buf=ctypes.create_unicode_buffer(32768)
    saved=kernel.GetDllDirectoryW(len(buf),buf)
    kernel.SetDllDirectoryW(None)
    try:
        return subprocess.Popen([str(exe)],cwd=str(exe.parent),env=env,close_fds=True)
    finally:
        if saved and saved<len(buf):
            kernel.SetDllDirectoryW(buf.value)


class Delivery:
    def __init__(self):
        self.lock=threading.RLock()
        self.published={}
        self.checked=0.
        self.feed="idle"
        self.job=None
        self.process=None
        self.opened=None

    def refresh(self):
        try:
            found=catalog()
            with self.lock:
                for k in FILES:
                    if k in self.published:
                        require(version(found[k]["version"])>=version(self.published[k]["version"]),REFRESH)
                self.published=found
                self.checked=time.time()
                self.feed="ready"
        except Exception:
            with self.lock:
                self.feed="offline"

    def info(self, lib):
        detected=identify(lib.col)
        self.restore_edition(lib,detected)
        return dict(local=detected,auto=lib.libs.prefs.get("irisAuto",True) is True)

    def restore_edition(self, lib, item):
        receipt=lib.libs.prefs.get("irisReceipts",{})
        key=lib.libs.details(lib.path)["id"]
        row=receipt.get(key) if isinstance(receipt,dict) else None
        if (isinstance(row,dict) and item.get("signature") and row.get("signature")==item["signature"]
                and isinstance(row.get("version"),str) and re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,4}){1,3}",row["version"])):
            item.update(version=row["version"],blob=row.get("blob",""))

    def receipt(self,lib,profile,job):
        item=identify(lib.col)
        if not item["signature"]:
            return
        receipts=lib.libs.prefs.get("irisReceipts")
        receipts=dict(receipts) if isinstance(receipts,dict) else {}
        receipts[profile["id"]]=dict(signature=item["signature"],version=job["entry"]["version"],blob=job["entry"]["blob"])
        try:
            lib.libs.save(irisReceipts=receipts)
        except OSError:
            pass  # The package is already installed. Never retry the import for a cache failure.

    def begin(self, force=False):
        with self.lock:
            if not force and self.feed=="ready" and self.checked and 0<=time.time()-self.checked<6*3600:
                return
            if self.feed!="checking":
                self.feed="checking"
                threading.Thread(target=self.refresh,daemon=True).start()

    def download(self, job, directory):
        def progress(n):
            with self.lock:
                require(job is self.job,"취소했습니다.")
                job["loaded"]=n
        try:
            entry, kind=job["entry"], job["kind"]
            body, sha=get_verified(kind,entry,progress)
            with self.lock:
                if job is not self.job:
                    return
                cache=ensure(directory/"iris")
                root=ensure(cache/secrets.token_hex(12))
                path=root/FILES[kind]
                with path.open("xb") as out:
                    out.write(body)
                    out.flush()
                    os.fsync(out.fileno())
                job.update(state="ready", path=path, checksum=sha)
        except Exception as exc:
            with self.lock:
                if job is self.job:
                    job.update(state="error", message=str(exc) if isinstance(exc,Problem) else UNAVAILABLE)

    def status(self, session):
        with self.lock:
            job=self.job if self.job and self.job["session"]==session else None
            public={k:v for k,v in job.items() if k in ("state","loaded","kind","message","token","entry")} if job else None
            return dict(state=self.feed, checked=int(self.checked), versions=self.published, job=public)

    def clear(self):
        with self.lock:
            if self.job and (p:=self.job.get("path")):
                try:
                    if ordinary(p) and ordinary(p.parent,True):
                        p.unlink()
                        p.parent.rmdir()
                except OSError:
                    pass
            self.job=None

    def start(self, lib, data):
        kind=data.get("kind")
        with self.lock:
            require(not self.process and kind in FILES and self.feed=="ready" and
                    self.published.get(kind,{}).get("blob")==data.get("blob"), REFRESH)
            require(not self.job or self.job["state"]!="loading","이미 내려받는 중입니다.")
            self.clear()
            model=identify(lib.col)
            if kind=="new":
                require(not model["installed"], "기존 덱은 아이리스 설치기에서 업데이트하세요.")
            else:
                require(model["installed"], "업데이트할 아이리스 덱을 찾지 못했습니다.")
            self.job=dict(kind=kind,session=lib.session,entry=self.published[kind],state="loading",loaded=0,token=secrets.token_hex(16))
            threading.Thread(target=self.download,args=(self.job,lib.libs.root),daemon=True).start()

    def apply(self,lib,data):
        with self.lock:
            job=self.job
            require(job and job["state"]=="ready" and job["session"]==lib.session and
                    data.get("token")==job["token"] and data.get("kind")==job["kind"] and
                    job["entry"]==self.published.get(job["kind"]),REFRESH)
            path=job["path"]
            require(ordinary(path) and ordinary(path.parent, True) and ordinary(path.parent.parent,True)
                    and path.stat().st_size==job["entry"]["size"] and
                    hashlib.sha256(path.read_bytes()).hexdigest()==job["checksum"],REFRESH)
            profile=lib.libs.details(lib.path)
            if job["kind"]=="new":
                require(not identify(lib.col)["installed"],"이미 설치된 덱입니다.")
                try:
                    res=lib.package("importPackage",path)
                    self.receipt(lib,profile,job)
                    return dict(installed=True, added=res["count"], profile=profile)
                finally:
                    self.clear()
            require(data.get("launch") is True and identify(lib.col)["installed"])
            require(not self.process,"설치기가 실행 중입니다.")
            original=lib.path
            # Closing a profile normally cancels its pending downloads. Keep only the
            # validated installer until its child process has released the executable.
            self.job=None
            try:
                lib.close()
            finally:
                self.job=job
            self.opened=profile
            try:
                self.process=run_installer(path,original)
            except Exception:
                self.clear()
                return dict(launched=False, profile=profile)
            return dict(launched=True,profile=profile)

    def wait(self):
        require(self.opened, "실행 중인 설치기가 없습니다.")
        if self.process and self.process.poll() is not None:
            self.process=None
            self.clear()
        return dict(exit=self.process is None,profile=self.opened)

    def execute(self,lib,action,data):
        if action=="irisInfo":
            return self.info(lib)
        if action=="irisAuto":
            require(type(data.get("enabled")) is bool)
            lib.libs.save(irisAuto=data["enabled"])
        if action=="irisCheck":
            self.begin(data.get("force") is True)
        if action=="irisGet":
            self.start(lib,data)
        if action=="irisStop":
            with self.lock:
                if self.job and self.job["session"]==lib.session:
                    self.clear()
        if action=="irisApply":
            return self.apply(lib,data)
        return self.status(lib.session)
