"""Opt-in, offline check with official Anki Desktop 26.11 in an isolated process.
Requires the same aqt version in the test environment. No account or real profile.
"""
from __future__ import annotations

import json
from pathlib import Path
import os
import secrets
import subprocess
import sys
import tempfile
import time
import traceback
import zipfile

HERE=Path(__file__).resolve().parents[1]


def client():
    sys.path.insert(0,str(HERE/"engine"))
    from memoria_core import local
    lib=local()
    profiles=lib.execute("libraries",{})["libraries"]
    assert len(profiles)==1 and profiles[0]["live"] and profiles[0]["name"]=="Memoria QA"
    book=lib.execute("open",dict(id=profiles[0]["id"]))
    assert book["live"] and not lib.col
    def run(action,**args):
        return lib.execute(action,dict(session=book["session"],_generation=book["generation"],**args))
    deck=run("deckCreate",name="새로운 과목::어휘")
    assert len(run("overview")["decks"])>=2
    run("save",model=book["models"][0]["id"],deck=deck["id"],fields=["新年","새해"],tags="")
    row=run("search")["items"][0]
    assert row["first"]=="新年" and row["second"]=="새해"
    run("mark",ids=[row["id"]],enable=True)
    assert run("search",filter="unknown")["total"]==1
    assert "新年" in run("preview",id=row["id"])["front"]["html"]
    q=run("start",deck=deck["id"])
    run("answer",token=q["token"],rating=3)
    assert run("search")["items"][0]["reps"]==1
    target=run("deckCreate",name="새로운 과목::다른 덱")["id"]
    form=run("edit", id=row["id"],model=book["models"][3]["id"])
    run("save",id=row["id"],deck=target,model=form["model"],version=form["version"],
        fields=["新年","새해 첫날"],tags=form["tags"],**form["conversion"])
    fresh=run("edit",id=row["id"])
    assert fresh["deck"]==target and fresh["model"]==form["model"]
    assert fresh["fields"][1]["value"]=="새해 첫날"
    state=run("syncInfo")
    assert state==dict(live=True,available=True,link=True,connected=False,custom=False,busy=False)
    if os.environ.get("MEMORIA_COLD_TEST"):
        import handoff
        path=lib.path
        run("close")
        lib.handoff=handoff.start_request(path,"test-token",True)
        token="test-token"
        assert lib.execute("syncWait",dict(token=token))=={"status":"syncing"}
    else:
        reply=run("sync")
        assert reply["live"] and reply["launched"] and reply["auto"] and not lib.bridge
        token=reply["token"]
    seen=[]
    for _ in range(100):
        state=lib.execute("syncWait",dict(token=token))["status"]
        seen.append(state)
        if state=="cancelled":
            break
        time.sleep(.05)
    assert "login" in seen and seen[-1]=="cancelled",seen
    assert lib.execute("open",dict(id=profiles[0]["id"]))["live"]
    lib.close()
    print("anki link: complete",flush=True)


def app():
    work=Path(tempfile.mkdtemp(prefix="official-anki-isolated-"))
    os.environ.update(HOME=str(work),USERPROFILE=str(work),APPDATA=str(work/"Roaming"),
                      LOCALAPPDATA=str(work/"Local"),ANKI_SINGLE_INSTANCE_KEY=secrets.token_hex(16),
                      QT_QPA_PLATFORM="offscreen",QT_OPENGL="software",ANKI_SOFTWAREOPENGL="1",
                      QTWEBENGINE_CHROMIUM_FLAGS="--disable-gpu --disable-background-networking")
    base=work/"Roaming"/"Anki2"
    os.environ["ANKI_BASE"]=str(base)
    (work/"Local").mkdir()
    sys.path.insert(0,str(HERE))
    sys.path.insert(0,str(HERE/"engine"))
    from profiles import Libraries, register_new_profile
    from anki.collection import Collection
    import handoff
    from build import link_addon
    profile=base/"Memoria QA"
    profile.mkdir(parents=True)
    register_new_profile(profile)
    path=profile/"collection.anki2"
    Collection(str(path)).close()
    bundle=work/"Memoria-Link.ankiaddon"
    link_addon(bundle)
    with zipfile.ZipFile(bundle) as archive:
        name=json.loads(archive.read("manifest.json"))["package"]
        assert name=="calix_memoria_link"
    handoff.link_archive=bundle.read_bytes
    handoff.install_link(Libraries(work/"Memoria", [base]),path)
    os.chdir(work)
    import aqt
    from aqt.qt import QTimer, QLineEdit, QDialog
    from aqt.profiles import ProfileManager
    ProfileManager.check_for_updates=lambda self:False
    qt=aqt._run(["anki","-b",str(base),"-p",profile.name],exec=False)
    assert qt is not None
    target=aqt.mw
    login_seen=False
    done=False
    proc=None
    ticks=0
    def check():
        nonlocal done,proc,ticks,login_seen
        ticks+=1
        try:
            if ticks>400:
                raise TimeoutError(str((target.state,bool(target.col),qt.activeModalWidget())))
            if ticks%20==0:
                print("state",target.state,bool(target.col),bool(qt.activeModalWidget()),flush=True)
            if target.col and target.state in ["deckBrowser","overview"] and not proc and not target.progress.busy():
                assert Path(target.col.path)==profile/"collection.anki2"
                with zipfile.ZipFile(bundle) as z:
                    assert target.addonManager.readManifestFile(z)["package"]==name
                proc=subprocess.Popen([sys.executable,"-B",str(Path(__file__).resolve()),"client"],
                                      stdin=subprocess.DEVNULL,env=os.environ.copy())
            modal=qt.activeModalWidget()
            if proc and modal and isinstance(modal,QDialog):
                inputs=modal.findChildren(QLineEdit)
                if len(inputs)==2 and inputs[1].echoMode()==QLineEdit.EchoMode.Password:
                    assert not target.pm.sync_auth()
                    if login_seen:
                        QTimer.singleShot(190,check)
                        return
                    login_seen=True
                    QTimer.singleShot(600,modal.reject)  # No credentials or submission.
            if proc and proc.poll() is not None and (proc.returncode!=0 or login_seen):
                assert proc.returncode==0
                c=target.col
                assert c.decks.id_for_name("새로운 과목::어휘")
                assert len(c.find_cards("tag:Memoria::모름"))==1
                assert c.get_card(c.find_cards("")[0]).reps==1
                print("PASS: Anki 26.11 and Memoria separate processes, live profile, subdeck, note, tag, review, native AnkiWeb login dialog and cancel",flush=True)
                done=True
                target.close()
                QTimer.singleShot(7000,qt.quit)
                return
        except BaseException:
            traceback.print_exc()
            qt.quit()
            return
        QTimer.singleShot(190,check)
    QTimer.singleShot(1050,check)
    qt.exec()
    assert done


if __name__=="__main__":
    if len(sys.argv)==2 and sys.argv[1]=="client":
        client()
    else:
        app()
