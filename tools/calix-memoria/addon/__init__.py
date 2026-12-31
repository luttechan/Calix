"""Calix Memoria Link for Anki Desktop. Runs only inside official Anki."""
from __future__ import annotations

import os
from pathlib import Path
import threading

import aqt
from aqt import gui_hooks
from aqt.qt import QApplication, QTimer

from .linking import Service, Hosted, failed, revision
from .profiles import Libraries, Problem

class Host:
    alive=True

    def __init__(self,mw):
        self.mw=mw
        path=Path(mw.col.path)
        root=Path(os.environ["LOCALAPPDATA"])/"Lutein Studio"/"Calix Memoria"
        self.worker=Hosted(Libraries(root,[path.parent.parent]),path)
        self.service=Service(root,path,self.schedule)

    def stop(self):
        self.alive=False
        self.service.stop()

    def schedule(self,req):
        # Only the pipe thread waits. Each operation is serialized with Anki
        # operations through the same executor Anki uses for its collection.
        result=[]
        ready=threading.Event()
        mw=self.mw
        def finish(message):
            if not ready.is_set():
                result.append(message)
                ready.set()

        def run(col):
            if not self.alive or col is not mw.col:
                return (failed(),False)
            before=revision(col)
            try:
                data=self.worker.process(req,col)
                message=dict(ok=True,result=data)
            except Problem as exc:
                message=failed(str(exc),exc.code)
            except Exception:
                message=failed("Anki에서 처리하지 못했습니다. 마지막 변경 사항을 확인하세요.","ankiOperation")
            return message,(before!=revision(col) or req["action"]=="collapse")

        def complete(future):
            try:
                message,changed=future.result()
                if changed and self.alive and mw.col and Path(mw.col.path)==self.worker.path:
                    mw.reset()
                finish(message)
            except Exception:
                finish(failed())

        def sync(col):
            # Keep the account dialog and sync decisions entirely inside Anki.
            # Anki opens its login window when this profile has no account yet.
            if (self.alive and mw.col is col and Path(col.path)==self.worker.path
                    and mw.state in ("deckBrowser","overview") and not mw.progress.busy()
                    and not QApplication.activeModalWidget() and not mw.media_syncer.is_syncing()):
                if mw.isMinimized():
                    mw.showNormal()
                mw.raise_()
                mw.activateWindow()
                mw.on_sync_button_clicked()

        def submit():
            try:
                col=mw.col
                if not self.alive or not col or Path(col.path)!=self.worker.path or ready.is_set():
                    return finish(failed())
                if mw.state not in ("deckBrowser","overview") or mw.progress.busy() or QApplication.activeModalWidget():
                    return finish(failed("Anki에서 작업을 마치고 덱 목록으로 돌아가세요.","inuse"))
                action=req["action"]
                if action in ("syncInfo","sync"):
                    book=self.worker.book
                    if not book or book.col is not col or req.get("args",{}).get("session")!=book.session:
                        return finish(failed())
                    if action=="syncInfo":
                        return finish(dict(ok=True,result=dict(
                            connected=bool(mw.pm.sync_auth()),custom=bool(mw.pm.custom_sync_url()),
                            busy=mw.media_syncer.is_syncing())))
                    if mw.media_syncer.is_syncing():
                        return finish(failed("Anki가 미디어를 동기화하고 있습니다.","inuse"))
                    if req["args"].get("ankiweb") and mw.pm.custom_sync_url():
                        return finish(failed("Anki에 별도 동기화 서버가 설정되어 있습니다.","manual"))
                    QTimer.singleShot(0,lambda:sync(col))
                    return finish(dict(ok=True,result={}))
                mw.taskman.run_in_background(lambda:run(col),complete,uses_collection=True)
            except Exception:
                finish(failed())
        mw.taskman.run_on_main(submit)
        if not ready.wait(250):
            ready.set()
            return failed()
        return result[0]


_host=None

def close():
    global _host
    if _host:
        _host.stop()
        _host=None

def start():
    global _host
    close()
    mw=aqt.mw
    if not mw or not mw.col or os.name!="nt":
        return
    try:
        from anki.buildinfo import version
        if version=="26.11" or version.startswith("26.11."):
            _host=Host(mw)
    except (OSError,Problem):
        return

gui_hooks.profile_will_close.append(close)
gui_hooks.profile_did_open.append(start)
