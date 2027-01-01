"""Anki 26.11 lifecycle replay on empty, offline test profiles."""
from pathlib import Path

import pytest
from test_memoria import book, local, Problem, identifier
from test_web_handoff import launcher

import handoff
import linking
from sync_progress import SyncProgress


def test_open_sync_installs_first_time_only(book, launcher):
    path, folder, calls = launcher
    assert not folder.exists()
    result = book("sync", autoLink=True, openDialog=True)
    assert result["auto"] and calls == [(path, True)]
    assert (folder/"__init__.py").read_bytes() == b"# test"
    before = (folder/"__init__.py").stat().st_mtime_ns
    book("open", id=identifier(path))
    assert book("syncInfo")["link"]
    book("sync", autoLink=True, openDialog=True)
    assert len(calls) == 2
    assert (folder/"__init__.py").stat().st_mtime_ns == before


@pytest.mark.parametrize("variant", ["disabled", "edited", "unknown", "user", "bad_meta"])
def test_original_addons_and_preferences_untouched(book, launcher, variant):
    path, folder, calls = launcher
    handoff.install_link(book.lib.libs, path)
    if variant == "disabled":
        (folder/"meta.json").write_text('{"disabled":true}')
    elif variant == "edited":
        (folder/"__init__.py").write_bytes(b"personal")
    elif variant == "unknown":
        (folder/"custom.py").write_bytes(b"# local")
    elif variant == "user":
        (folder/"user_files").mkdir()
        (folder/"user_files"/"personal").write_bytes(b"data")
    else:
        (folder/"meta.json").write_bytes(b"{")
    def snapshot():
        return {p: p.read_bytes() for p in folder.rglob("*") if p.is_file()}
    before = snapshot()
    assert book("syncInfo")["blocked"]
    assert not book("sync", openDialog=True, autoLink=True)["auto"]
    assert calls == [(path, True)] and snapshot() == before


def old_install(book, launcher, monkeypatch):
    path, folder, _ = launcher
    handoff.install_link(book.lib.libs, path)
    (folder/"__init__.py").write_bytes(b"released")
    (folder/"meta.json").write_text('{"disabled":false,"config":{"test":1}}')
    (folder/"__pycache__").mkdir()
    previous, _ = handoff.installed_link(folder)
    monkeypatch.setattr(handoff, "PREVIOUS_LINKS", {previous})
    assert book("syncInfo")["update"]
    return folder


def test_update_keeps_previous_package_and_preferences(book, launcher, monkeypatch):
    folder = old_install(book, launcher, monkeypatch)
    assert book("sync", autoLink=True, openDialog=True)["auto"]
    base = folder.parent.parent
    backup, = base.glob(".calix-link-backup-*")
    assert (backup/"__init__.py").read_bytes() == b"released"
    assert (folder/"__init__.py").read_bytes() == b"# test"
    assert (folder/"meta.json").read_bytes() == (backup/"meta.json").read_bytes()
    assert not (folder/"__pycache__").exists()


def test_update_rollback(book, launcher, monkeypatch):
    folder = old_install(book, launcher, monkeypatch)
    rename = Path.rename
    def locked(source, target):
        if target == folder and source.name == folder.name:
            raise OSError("test lock")
        return rename(source, target)
    monkeypatch.setattr(Path, "rename", locked)
    with pytest.raises(Problem):
        book("sync", autoLink=True)
    assert not launcher[2]
    assert (folder/"__init__.py").read_bytes() == b"released"
    assert book.lib.col and book("syncInfo")["update"]


def test_last_sync_in_milliseconds(book, launcher):
    assert "lastSync" not in book("syncInfo")
    book.lib.col.db.execute("update col set ls=1735790003456")
    assert book("syncInfo")["lastSync"] == 1735790003456


@pytest.mark.parametrize("result", ["complete", "check", "cancelled"])
def test_observed_native_media_outcome(result):
    progress=SyncProgress()
    assert progress.claim()
    progress.login=True
    assert progress.status(busy=True) == "login"
    ticket=progress.ticket
    progress.begin()
    assert not progress.claim()
    assert progress.ticket == ticket
    assert progress.status() == "syncing"
    progress.media_changed(True)
    progress.finish()
    assert progress.status(running=True) == "media"
    progress.media_changed(False)
    assert progress.status() == "media"
    progress.media_result_received(result)
    assert progress.status() == result


def test_login_cancel_and_collection_error_never_count_as_complete():
    progress=SyncProgress()
    assert progress.claim()
    progress.login=True
    assert progress.status() == "cancelled"
    first=progress.ticket
    assert progress.claim() and progress.ticket != first
    progress.begin()
    progress.finish()
    assert progress.status() == "check"
    progress.media_changed(True)
    progress.media_changed(False)
    progress.media_result_received("complete")
    assert progress.status() == "check"


def test_launch_auto_sync_not_repeated():
    p=SyncProgress()
    p.begin()
    start=p.started_at
    p.media_changed(True)
    p.finish()
    assert not p.claim(since=start-1)
    assert p.status(running=True) == "media"
    p.media_changed(False)
    p.media_result_received("complete")
    assert p.status() == "complete"
    assert p.claim(since=start+1) and p.status() == "syncing"


def test_matching_ticket_is_read_only_and_never_retries(book, launcher, monkeypatch):
    path, _, _ = launcher
    result=book("sync", autoLink=True, openDialog=True)
    token=result["token"]
    ticket="a"*32
    states=iter(["login","syncing","media","complete","unexpected"])
    commands=[]
    class Bridge:
        def call(self, action, params):
            commands.append(action)
            if action == "open":
                return dict(session="session", syncMonitor=True)
            if action == "sync":
                assert set(params)=={"ankiweb","session","since"} and params["ankiweb"]
                return dict(ticket=ticket)
            assert action=="syncProgress" and params==dict(ticket=ticket)
            return dict(status=next(states), other="omitted")
    monkeypatch.setattr(linking,"detect",lambda libs,p: p==path)
    monkeypatch.setattr(linking,"Link",lambda record: Bridge())
    for status in ["syncing","login","syncing","media","complete","check"]:
        assert book("syncWait",token=token)==dict(status=status)
    with pytest.raises(Problem):
        book("syncCheck",token=token)
    assert commands==["open","sync"]+["syncProgress"]*5
    book.lib.handoff["until"]=0
    assert book("syncWait",token=token)==dict(status="check")
