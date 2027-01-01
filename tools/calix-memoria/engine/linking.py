"""Local communication between Memoria and the optional official Anki add-on.

Per-profile endpoints exist only for the current Windows user. No HTTP listener,
web credentials, serialized Python objects or unsolicited sync are involved.
"""
from __future__ import annotations

import json
from multiprocessing import AuthenticationError
from multiprocessing.connection import Client, Listener
import os
from pathlib import Path
import re
import secrets
import threading
import time

if __package__:
    from .profiles import Problem, ensure, existing, identifier, ordinary, require, sibling_media
else:
    from profiles import Problem, ensure, existing, identifier, ordinary, require, sibling_media

PROTOCOL = 1
RECEIVE = 48 * 1024 * 1024
PIPE = "\\\\.\\pipe\\calix-memoria-"
LOST = "Anki 연결이 끊겼습니다. 서재를 다시 열고 마지막 변경 사항을 확인하세요."
RELOAD = "Anki에서 서재가 변경되었습니다. 새로 고친 뒤 다시 시도하세요."


def pack(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"),allow_nan=False).encode("utf8")


def failed(text=LOST,code="link"):
    return {"ok":False,"code":code,"error":text}


def endpoint(root,path):
    return root/"link"/(identifier(path)+".json")


def read_record(file):
    if not ordinary(file) or not ordinary(file.parent,True):
        return None
    try:
        if file.stat().st_size>8192 or file.stat().st_nlink!=1:
            return None
        r=json.loads(file.read_bytes())
        if (r["protocol"]==PROTOCOL and re.fullmatch("[0-9a-f]{32}",r["name"])
                and re.fullmatch("[0-9a-f]{64}",r["secret"]) and isinstance(r["file"],str)):
            path=Path(r["file"])
            if path.drive and not str(path).startswith("\\\\") and file.stem==identifier(path):
                return r
    except (OSError,KeyError,ValueError,TypeError):
        pass
    return None


def listening(record):
    if not record or os.name!="nt":
        return False
    import ctypes
    api=ctypes.WinDLL("kernel32",use_last_error=True)
    return bool(api.WaitNamedPipeW(PIPE+record["name"],1) or ctypes.get_last_error()==121)


def detect(libs,path):
    record=read_record(endpoint(libs.root,path))
    if record and Path(record["file"])==path and listening(record):
        return record
    return None


def discover(libs,rows):
    directory=libs.root/"link"
    if not ordinary(directory,True):
        return
    try:
        for file in directory.glob("*.json"):
            record=read_record(file)
            if record and listening(record):
                path=Path(record["file"])
                if existing(path):
                    rows[file.stem]={**libs.register(path),"live":True}
    except OSError:
        pass


class Link:
    def __init__(self,record):
        self.record=record

    def call(self,action,args,selected=None):
        packet=pack({"action":action,"args":args,"selected":str(selected) if selected else None})
        require(len(packet)<RECEIVE,"요청이 너무 큽니다. 미디어 파일을 별도로 첨부하세요.")
        r=self.record
        try:
            if not listening(r):
                raise EOFError()
            with Client(PIPE+r["name"],family="AF_PIPE",authkey=bytes.fromhex(r["secret"])) as conn:
                conn.send_bytes(packet)
                if not conn.poll(280):
                    raise TimeoutError()
                response=json.loads(conn.recv_bytes(RECEIVE))
                require(isinstance(response,dict),LOST,"link")
        except (OSError,AuthenticationError,ValueError,EOFError):
            raise Problem(LOST,"link") from None
        if not response.get("ok"):
            raise Problem(response.get("error",LOST),response.get("code","link"))
        return response["result"]


class Service:
    """One listener in Anki. Collection access is delegated to its task manager."""
    def __init__(self,root,path,dispatch):
        self.file=endpoint(root,path)
        ensure(self.file.parent)
        self.name=secrets.token_hex(16)
        self.active=True
        self.dispatch=dispatch
        token=secrets.token_bytes(32)
        self.listener=Listener(PIPE+self.name,family="AF_PIPE",authkey=token)
        tmp=self.file.with_suffix("."+self.name+".tmp")
        try:
            with tmp.open("xb") as out:
                out.write(pack(dict(file=str(path),protocol=PROTOCOL,name=self.name,secret=token.hex())))
            os.replace(tmp,self.file)
        except BaseException:
            self.listener.close()
            raise
        self.thread=threading.Thread(target=self.serve,daemon=True,name="Memoria Link")
        self.thread.start()

    def serve(self):
        while self.active:
            try:
                with self.listener.accept() as client:
                    if not self.active or not client.poll(8):
                        continue
                    req=json.loads(client.recv_bytes(RECEIVE))
                    if not isinstance(req,dict) or not isinstance(req.get("args"),dict):
                        continue
                    data=pack(self.dispatch(req))
                    if len(data)>=RECEIVE:
                        data=pack(failed("표시할 카드가 너무 큽니다.","size"))
                    client.send_bytes(data)
            except (OSError,AuthenticationError,ValueError,EOFError,TypeError):
                if self.active:
                    time.sleep(.04)

    def stop(self):
        self.active=False
        try:
            if (read_record(self.file) or {}).get("name")==self.name:
                self.file.unlink(missing_ok=True)
        except OSError:
            pass
        self.listener.close()


def revision(col):
    undo=col.undo_status()
    return [int(col.mod),int(undo.last_step),int(col.decks.get_current_id()),int(col.sched.today)]


class Hosted:
    """Only called with Anki's collection executor held."""
    def __init__(self,libs,path):
        self.libs,self.path=libs,path
        self.book=None
        self.last=None
        self.generation=0
        self.backed=None

    def process(self,req,col):
        if __package__:
            from .library import Library, key, decktools, memoryplan, study_options
        else:
            from library import Library, key, decktools, memoryplan, study_options
        require(col and Path(col.path)==self.path and Path(col.media.dir())==sibling_media(self.path)
                and ordinary(sibling_media(self.path),True),LOST,"link")
        action,args=req["action"],req["args"]
        if action=="open":
            require(args.get("id")==identifier(self.path),LOST,"link")
            if self.backed!=revision(col):
                folder=ensure(self.libs.recovery(self.path)/"Anki")
                col.create_backup(backup_folder=str(folder),force=True,wait_for_completion=True)
                self.backed=revision(col)
            book=Library(self.libs,hosted=True)
            book.col,book.path,book.session=col,self.path,key()
            self.last=revision(col)
            self.book=book
            self.generation+=1
            return dict(book.overview(),live=True,generation=self.generation)
        b=self.book
        require(b and b.col is col and b.session==args.get("session"),LOST,"link")
        allow={"csvPreview","csvRemap","csvApply","exportCsv","exportSelection","pasteImage","pasteRich","maskModel","duplicates","overview","statistics","search","preview","mark","flag","deckCreate","deckRename",
               "collapse","edit","save","plan","apply","start","answer","undo","redo","styleFiles",
               "mediaPlan","mediaApply","attach","exportPackage","importPackage","liveRevision","irisInfo",
               "examList","examStart","examEnd","examAgain","examUndo","examGrade","examResume"}
        require(action in allow or action in decktools.DECK_ACTIONS|decktools.NOTE_ACTIONS|memoryplan.OPERATIONS|study_options.ACTIONS,
                "Anki를 닫고 Memoria에서 실행하세요.","manual")
        if revision(col)!=self.last:
            self.last=revision(col)
            self.generation+=1
            b.reset_views()
        if action=="liveRevision":
            return self.generation
        if action=="overview":
            return dict(b.overview(),live=True,generation=self.generation)
        if action=="irisInfo":
            return b.iris.info(b)
        require(args.get("_generation")==self.generation,RELOAD,"changed")
        selected=Path(req["selected"]) if req.get("selected") else None
        if selected:
            require(action in {"csvPreview","exportCsv","exportSelection","mediaPlan","attach","exportPackage","importPackage"} and
                    selected.is_absolute() and not str(selected).startswith("\\\\"))
        result=b.execute(action,args,selected)
        self.last=revision(col)
        return result


def connect(lib,record,path):
    link=Link(record)
    result=link.call("open",{"id":identifier(path)})
    require(isinstance(result,dict) and re.fullmatch("[a-f0-9]{32}",result.get("session","")), LOST,"link")
    result.update(profile=lib.libs.details(path),live=True)
    lib.libs.opened(path)
    lib.bridge=link
    lib.path,lib.session=path,result["session"]
    lib.handoff=None
    lib.reset_views()
    return result


def forward(lib,action,args,selected):
    require(lib.bridge and lib.session==args.get("session"),"서재를 다시 열어 주세요.","closed")
    if action=="close":
        lib.close()
        return lib.libs.list()
    if action=="syncInfo":
        try:
            info=lib.bridge.call("syncInfo",{"session":lib.session})
        except Problem as exc:
            # Older Memoria Link builds can still open the official sync UI.
            if exc.code!="manual":
                raise
            info={}
        out=dict(live=True,available=True,link=True,connected=info.get("connected"),
                 busy=bool(info.get("busy")),custom=bool(info.get("custom")))
        if type(info.get("lastSync")) is int:
            out["lastSync"]=info["lastSync"]
        return out
    if action=="sync":
        from handoff import monitor, start_request
        profile=lib.libs.details(lib.path)
        pending=start_request(lib.path,secrets.token_hex(16),True)
        reply=lib.bridge.call("sync",{"session":lib.session,"ankiweb":True})
        result=dict(profile=profile,launched=True,live=True)
        if monitor(pending,lib.bridge,reply):
            lib.handoff=pending
            result.update(auto=True,token=pending["token"])
        lib.close()
        return result
    if action in {"irisAuto","irisCheck","irisStatus","irisStop"}:
        return lib.iris.execute(lib,action,args)
    if action in {"irisGet","irisApply"}:
        raise Problem("아이리스 설치 전 Anki를 닫고 Memoria에서 서재를 다시 열어 주세요.")
    out=lib.bridge.call(action,args,selected)
    if action=="irisInfo":
        lib.iris.restore_edition(lib,out["local"])
        return dict(local=out["local"],auto=lib.libs.prefs.get("irisAuto",True) is True)
    if action=="overview":
        out.update(profile=lib.libs.details(lib.path),live=True)
    return out
