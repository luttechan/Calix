"""Calix Memoria Link for Anki Desktop. Runs only inside official Anki."""
from __future__ import annotations

import os
from pathlib import Path
import threading

import aqt
from aqt import gui_hooks
from aqt.qt import QApplication, QTimer
from aqt.utils import tr

from .linking import Service, Hosted, failed, revision
from .profiles import Libraries, Problem
from .sync_progress import SyncProgress, last_sync

class Host:
    alive=True

    def __init__(self,mw):
        self.mw=mw
        path=Path(mw.col.path)
        root=Path(os.environ["LOCALAPPDATA"])/"Lutein Studio"/"Calix Memoria"
        self.progress=SyncProgress()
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
                if req["action"]=="open":
                    data["syncMonitor"]=True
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
                if not self.progress.pending:
                    return
                self.progress.login=not bool(mw.pm.sync_auth())
                try:
                    mw.on_sync_button_clicked()
                except Exception:
                    self.progress.terminal="check"
                    self.progress.pending=False
            else:
                self.progress.terminal="check"
                self.progress.pending=False

        def submit():
            try:
                col=mw.col
                if not self.alive or ready.is_set():
                    return finish(failed())
                action=req["action"]
                if action=="syncProgress":
                    if not self.progress.ticket or req["args"].get("ticket")!=self.progress.ticket:
                        return finish(failed())
                    if col and Path(col.path)!=self.worker.path:
                        return finish(failed())
                    # A full download temporarily closes the collection. Do not touch the DB here.
                    status=self.progress.status(
                        busy=(not col or mw.progress.busy() or bool(QApplication.activeModalWidget())),
                        running=mw.media_syncer.is_syncing())
                    return finish(dict(ok=True,result=dict(status=status)))
                if not col or Path(col.path)!=self.worker.path:
                    return finish(failed())
                if mw.state not in ("deckBrowser","overview") or mw.progress.busy() or QApplication.activeModalWidget():
                    return finish(failed("Anki에서 작업을 마치고 덱 목록으로 돌아가세요.","inuse"))
                if action in ("syncInfo","sync"):
                    book=self.worker.book
                    if not book or book.col is not col or req.get("args",{}).get("session")!=book.session:
                        return finish(failed())
                    if action=="syncInfo":
                        return finish(dict(ok=True,result=dict(
                            connected=bool(mw.pm.sync_auth()),custom=bool(mw.pm.custom_sync_url()),
                            busy=mw.media_syncer.is_syncing(),**last_sync(col))))
                    if req["args"].get("ankiweb") and mw.pm.custom_sync_url():
                        return finish(failed("Anki에 별도 동기화 서버가 설정되어 있습니다.","manual"))
                    since=req["args"].get("since")
                    if mw.media_syncer.is_syncing() and not (type(since) is int and 0<since<=self.progress.started_at):
                        return finish(failed("Anki가 미디어를 동기화하고 있습니다.","inuse"))
                    if self.progress.claim(since):
                        QTimer.singleShot(0,lambda:sync(col))
                    return finish(dict(ok=True,result=dict(ticket=self.progress.ticket)))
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

def sync_begin():
    if _host:
        _host.progress.begin()


def sync_finish():
    if _host:
        _host.progress.finish()


def media_change(running):
    if _host:
        _host.progress.media_changed(running)


def media_result(message):
    if not _host or not _host.progress.media_started:
        return
    if message == tr.sync_media_complete():
        _host.progress.media_result_received("complete")
    elif message == tr.sync_media_aborted():
        _host.progress.media_result_received("cancelled")
    elif message == tr.sync_media_failed():
        _host.progress.media_result_received("check")


gui_hooks.sync_will_start.append(sync_begin)
gui_hooks.sync_did_finish.append(sync_finish)
gui_hooks.media_sync_did_start_or_stop.append(media_change)
gui_hooks.media_sync_did_progress.append(media_result)
gui_hooks.profile_will_close.append(close)
gui_hooks.profile_did_open.append(start)
