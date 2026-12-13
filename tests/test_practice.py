from copy import deepcopy
from pathlib import Path

import pytest

from learning_calendar import planner, practice
from learning_calendar.storage import Store


def example():
    return dict(code="custom", title="연습 시험", rule="sum",
                fields=[dict(name="전체", full=100, count=4, method="equal")],
                stages=[dict(name="1교시", minutes=2, rest=3, prep=1), dict(name="2교시", minutes=4, rest=5)])


@pytest.fixture
def desk(monkeypatch):
    clock = [1797188400000]
    monkeypatch.setattr(practice, "_now", lambda: clock[0])
    store = Store(":memory:")
    try:
        def call(method, **p):
            return practice.dispatch(store, "practice." + method, dict(context=planner.context(store), **p))

        yield store, clock, call
    finally:
        store.close()


def rid(row):
    return dict(id=row["id"], rev=row["rev"])


def test_timer_deadlines_before_and_after_restart(desk):
    store, now, call = desk
    paper = example()
    active = call("start", paper=paper, label="3회")["active"]
    assert practice.total(active["paper"]) == 600_000
    assert call("active")["active"] == active
    with pytest.raises(ValueError):
        call("start", paper=paper)
    now[0] += 25000
    paused = call("control", action="pause", **rid(active))["active"]
    with pytest.raises(ValueError):
        call("control", action="finish", **rid(active))
    now[0] += 250000
    assert practice.elapsed(paused, now[0]) == 25000
    current = call("control", action="resume", **rid(paused))["active"]
    now[0] += 95000
    # A click arriving across a deadline cannot skip the following break.
    current = call("control", action="next", index=0, **rid(current))["active"]
    assert current["offset"] == 120000 and current["omitted"] == 0
    current = call("control", action="next", index=1, **rid(current))["active"]
    assert current["offset"] == 300000 and current["omitted"] == 0
    now[0] += 76000
    result = call("control", action="next", index=3, **rid(current))["finished"]
    assert result["spent"] == 136000 and result["label"] == "3회"
    assert not call("active")["active"]
    assert call("read", kind="record")["count"] == 1
    assert store.db.execute("SELECT COUNT(*) AS n FROM focus_sessions").fetchone()["n"] == 0
    assert call("audioKey") == call("audioKey")
    with pytest.raises(ValueError):
        practice.dispatch(store, "practice.read", dict(kind="record", context="old"))


def test_skip_while_paused_complete_after_long_gap_once(desk):
    _, now, call = desk
    plan = dict(example(), code="csat-2027", intro=35)
    run = call("start", paper=plan)["active"]
    run = call("control", action="next", index=0, **rid(run))["active"]
    assert run["omitted"] == 0
    now[0] += 90000
    run = call("control", action="pause", **rid(run))["active"]
    run = call("control", action="next", index=1, **rid(run))["active"]
    assert run["omitted"] == 30000 and run["since"] == 0
    now[0] += 9000000
    assert call("control", action="complete", **rid(run))["active"] == run
    run = call("control", action="resume", **rid(run))["active"]
    now[0] += 9000000
    done = call("control", action="complete", **rid(run))["finished"]
    assert done["spent"] == 330000
    with pytest.raises(ValueError):
        call("control", action="complete", **rid(run))
    assert call("read", kind="record")["count"] == 1


def test_record_edit_delete_and_pagination(desk):
    _, now, call = desk
    plan = call("save", kind="plan", paper=example())
    assert call("read", kind="plan")["items"] == [plan]
    assert call("delete", kind="plan", **rid(plan))
    grade = dict(stars=4, overall=75, marks=[dict(value=None, hits=3, answers="1324", key="1322")])
    for n in range(8):
        record = call("save", kind="record", assessment=grade, paper=example(), stamp=now[0]-8+n)
    res = call("read", kind="record", page=1, code="custom")
    assert res["items"][0] == record and res["pages"] == 2
    assert len(call("read", kind="record", page=9)["items"]) == 2
    assert not call("read", kind="record", code="ielts")["items"]
    changes = dict(kind="record", **rid(record), stamp=now[0], assessment=dict(grade, stars=5))
    edited = call("save", **changes)
    assert edited["rev"] != record["rev"]
    with pytest.raises(ValueError):
        call("save", **changes)
    assert call("delete", kind="record", **rid(edited))
    assert call("read", kind="record")["count"] == 7


@pytest.mark.parametrize("patch", [
    {"code": "../bad"}, {"title": ""}, {"intro": 5}, {"stages": []}, {"fields": []}, {"stages": [None]},
    {"stages": [dict(name="A", minutes=-1)]}, {"stages": [dict(name="A", minutes=2, sound="slot0")]},
    {"stages": [dict(name="A", minutes=720)]*3}, {"target": float("nan")}, {"fields":[{}]}
])
def test_corrupt_papers_rejected(desk, patch):
    _, _, call = desk
    with pytest.raises(ValueError):
        call("start", paper=dict(example(), **patch))
    assert not call("active")["active"]


def test_practice_backup_is_transactional_and_optional(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "desktop"))
    from engine_api import EngineAPI
    from learning_calendar.local_backup import read_backup, restore_backup
    api = EngineAPI(tmp_path)
    try:
        db = api.store
        context = planner.context(db)
        api.dispatch("practice.save", dict(context=context, kind="plan", paper=example()))
        api.dispatch("practice.start", dict(context=context, paper=example()))
        path = tmp_path / "practice.calix"
        api.dispatch("backup.export", {"path": str(path)})
        backup = read_backup(path)
        assert not backup["practice"]["active"][0]["since"]
        before = practice.export_records(db)["plan"]
        bad = deepcopy(backup)
        bad["practice"]["active"][0]["paper"]["stages"][0]["minutes"] = 0
        with pytest.raises(ValueError):
            restore_backup(bad, db, tmp_path)
        assert practice.export_records(db)["plan"] == before
        api.dispatch("backup.restore", {"path": str(path)})
        assert practice.export_records(api.store) == backup["practice"]
        del backup["practice"]
        restore_backup(backup, api.store, tmp_path)
        assert practice.export_records(api.store)["plan"] == before
        api.switch_store(tmp_path / "second.db")
        assert not practice.export_records(api.store)["plan"]
    finally:
        api.close()


def test_only_running_practice_holds_idle_lock(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "desktop"))
    from engine_api import EngineAPI
    api = EngineAPI(tmp_path)
    try:
        pwd = "Calix exam lifecycle fixture!"
        api.dispatch("security.setup", dict(password=pwd, policy=dict(main=True, timetable=True, grades=True, idle_minutes=5)))
        context = planner.context(api.store)
        run = api.dispatch("practice.start", dict(context=context, paper=example()))["active"]
        assert api.bootstrap()["hasPractice"]
        api.security.activity -= 400
        assert not api.dispatch("security.state", {})["locked"]
        assert not api.dispatch("security.lock", dict(scope="main", idle=True))["locked"]
        assert api.dispatch("security.lock", dict(scope="main"))["locked"]
        with pytest.raises(ValueError):
            api.dispatch("practice.active", dict(context=context))
        api.dispatch("security.unlock", dict(scope="main", password=pwd))
        api.dispatch("practice.control", dict(context=context, **rid(run), action="pause"))
        api.security.activity -= 400
        assert api.dispatch("security.state", {})["locked"]
        api.dispatch("security.unlock", dict(scope="main", password=pwd))
        assert api.dispatch("practice.active", dict(context=context))["active"]["since"] == 0
    finally:
        api.close()


def test_expired_papers_do_not_keep_the_app_awake(desk):
    store, now, call = desk
    call("start", paper=example())
    assert practice.counting(store)
    now[0] += practice.DAY
    assert not practice.counting(store)
    assert practice.has_active(store)
