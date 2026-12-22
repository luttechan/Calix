"""Program switches retain course history, planner records and the reward ledger."""
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from engine_cloud import Cloud, CloudError
from learning_calendar import focus, grades, planner
from learning_calendar.models import Course, Event


@pytest.fixture
def app(tmp_path):
    api = EngineAPI(tmp_path)
    try:
        yield api
    finally:
        api.close()


def switch(app, program="graduate", **extra):
    return app.dispatch("semester.main", dict(previous=app.bootstrap()["mainTerm"],
        year=2026, term=2, program=program, create=True, **extra))


def test_same_year_across_programs_no_leaks_or_duplicate_reward(app, monkeypatch, tmp_path):
    now = [500.]
    monkeypatch.setattr(focus.time, "monotonic", lambda: now[0])
    def study(cid, mins):
        app.focus.command(dict(action="begin", mode="free", work=25, short=5, long=15, activity="방법론", course_id=cid))
        for _ in range(mins*6):
            now[0] += 10
            app.focus.tick()
        app.focus.command(dict(action="reset"))
    def enroll(cid):
        app.store.apply_batch([Course(cid,"방법론")], {(cid,"assignment"):[
            Event("a:" + str(cid),cid,"방법론","assignment","제출",None,False)]})
        app.store.add_timetable(cid,1,"11:00","12:00",semester=app.bootstrap()["mainTerm"])
        app.dispatch("grades.save",dict(title="논문",credits=3,grade="A+"))
    old=app.dispatch("semester.configure", dict(year=2026,term=2))
    enroll(51)
    app.focus.add_subject("학부 실습")
    study(51,20)
    grad=switch(app)
    assert grad=="대학원 2026학년도 2학기"
    view=app.bootstrap()
    assert view["otherProgramTerm"]==old
    assert not view["courses"] and not app.focus.subjects() and not view["events"]
    assert not app.store.timetable()
    enroll(66)
    study(66,10)
    assert app.focus.achievements()["total_seconds"]==1800
    assert app.focus.rewards()["points"]==3
    assert app.dispatch("focus.home.read",dict(assistant="clone"))["boxes"]==1
    more=app.dispatch("semester.add", dict(year=2027,term=1))
    assert more=="대학원 2027학년도 1학기"
    app.dispatch("semester.main",dict(previous=grad,name=old))
    assert app.bootstrap()["otherProgramTerm"]==grad
    assert app.focus.subjects()==["학부 실습"]
    assert [a["id"] for a in app.bootstrap()["courses"]]==[51]
    assert grades.read(app.store,old)["summary"]["earned_credits"]==3
    assert [row["seconds"] for row in app.dispatch("semester.archive",dict(name=grad))["study"]]==[600]
    app.close()
    again=EngineAPI(tmp_path)
    try:
        assert again.bootstrap()["otherProgramTerm"]==grad
        again.dispatch("semester.main",dict(previous=old,name=grad))
        assert [r["course_id"] for r in again.store.timetable()]==[66]
        assert again.dispatch("focus.home.read",dict(assistant="clone"))["boxes"]==1
    finally:
        again.close()


def test_unconfigured_legacy_courses_remain_undergraduate(app):
    old=app.bootstrap()["mainTerm"]
    app.store.apply_batch([Course(77,"학부 강좌")],{(77,"assignment"):[]})
    with pytest.raises(ValueError):
        app.dispatch("semester.main",dict(create=True,program="graduate",year=2026,term=2,previous="stale"))
    grad=switch(app)
    assert not app.bootstrap()["courses"] and app.bootstrap()["timetableConfigured"]
    assert app.dispatch("semester.archive",dict(name=old))["courses"][0]["id"]==77
    app.dispatch("semester.main",dict(previous=grad,name=old))
    assert app.bootstrap()["courses"][0]["id"]==77


def test_first_graduate_and_other_terms_keep_program(app):
    grad=app.dispatch("semester.configure",dict(year=2026,term=1,program="graduate"))
    assert grad=="대학원 2026학년도 1학기"
    assert app.dispatch("semester.add",dict(year=2026,term="여름"))=="대학원 2026학년도 여름 계절학기"
    old=switch(app,"undergraduate")
    assert old=="2026학년도 2학기"
    with pytest.raises(ValueError):
        app.dispatch("semester.add",dict(year=2029,term=1,program="foo"))


def test_other_degree_grades_survive_program_reset(app):
    old=app.dispatch("semester.configure",dict(year=2026,term=1))
    app.dispatch("grades.save",dict(title="학부",credits=3,grade="B"))
    grad=switch(app)
    app.dispatch("grades.save",dict(title="대학원",credits=3,grade="A"))
    app.dispatch("grades.reset",dict(semester=grad,scope="all",revision=grades.read(app.store,grad)["revision"]))
    assert not grades.read(app.store,grad)["items"]
    assert grades.read(app.store,old)["items"][0]["title"]=="학부"


def test_cloud_does_not_reset_zero_second_paused_clock(app,monkeypatch):
    monkeypatch.setattr(focus.time,"monotonic",lambda:800.)
    app.focus.command(dict(action="start"))
    app.focus.command(dict(action="pause"))
    with pytest.raises(CloudError):
        Cloud(app).guard(app)


def test_finished_round_can_sync_without_reset(app,monkeypatch):
    now = [100.]
    monkeypatch.setattr(focus.time,"monotonic",lambda:now[0])
    app.focus.command(dict(action="begin",mode="pomodoro",work=1,short=1,long=1))
    for _ in range(6):
        now[0] += 10
        app.focus.tick()
    assert app.focus.state()["finished"]
    Cloud(app).guard(app)
    assert app.focus.achievements()["total_seconds"] == 60
