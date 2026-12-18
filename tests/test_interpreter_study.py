"""T09: only the Aurora FocusClock is permitted to credit time."""
from pathlib import Path
import sys
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from engine_reader import StudyLink
from learning_calendar import focus


@pytest.fixture
def study(tmp_path, monkeypatch):
    now = [1000]
    monkeypatch.setattr(focus, "time", SimpleNamespace(monotonic=lambda: now[0]))
    locked = [False]
    api = EngineAPI(tmp_path, session_locked=lambda: locked[0])
    link = StudyLink(api, lambda: None)
    def advance(n):
        for _ in range(n):
            now[0] += 1
            api.focus.tick()
    try:
        yield api,link,advance,locked
    finally:
        api.close()


def test_pomodoro_and_document_credit_once(study):
    api,link,advance,_ = study
    clock=api.focus
    start=clock.rewards()["points"]
    session=api.dispatch("focus.command",dict(action="begin", mode="pomodoro", work=10,short=5,long=15,activity="번역"))["session_id"]
    for _ in range(2):
        assert link.request("pdf","start")["session"]==session
    advance(580)
    assert link.request("pdf","stop")["elapsed"]==580
    assert clock.running
    assert link.request("pdf","start")["session"]==session
    advance(20)
    done=link.request("pdf","status")
    assert done["status"]=="ended" and done["elapsed"]==600
    assert link.request("pdf","stop")==link.request("pdf","stop")==done
    assert clock.rewards()["points"]==start+1
    assert sum(s["seconds"] for s in clock.totals())==600
    assert clock.history()[0]["title"]=="번역"


def test_two_windows_share_and_last_one_stops_reader_study(study):
    api,link,advance,_=study
    clock=api.focus
    clock.command(dict(action="configure",mode="pomodoro", work=30,short=3,long=15,activity="영어"))
    original=api.store.get_meta("focus_config")
    a=link.request("a","start")
    assert a["owned"] and a["mode"]=="free"
    advance(28)
    assert link.request("b","start")["session"]==a["session"]
    link.detach("a")
    advance(32)
    assert link.request("b","status")["elapsed"]==60
    link.detach("b")
    assert not clock.active and not clock.key and clock.activity=="영어"
    assert api.store.get_meta("focus_config")==original
    assert sum(s["seconds"] for s in clock.totals())==60
    assert clock.history()[0]["title"]=="문서 학습"


def test_no_resume_lock_or_replacement(study):
    api,link,advance,locked=study
    locked[0]=True
    assert link.request(1,"start")["status"]=="locked"
    locked[0]=False
    assert link.request(1,"start")["status"]=="running"
    advance(20)
    api.focus.command({"action":"pause"})
    assert link.request(1,"status")["status"]=="paused"
    assert link.request(2,"start")["status"]=="busy"
    advance(50)
    api.focus.command({"action":"reset"})
    newer=api.focus.command(dict(action="begin",mode="pomodoro", work=30,short=3,long=15,activity="다른 과목"))
    link.detach(1)
    assert api.focus.key==newer["session_id"] and api.focus.running
    assert sum(s["seconds"] for s in api.focus.totals())==20
    assert link.request(2,"give 42 points")["status"]=="invalid"
