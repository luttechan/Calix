from datetime import datetime, timedelta
import json
from types import SimpleNamespace

import pytest

from learning_calendar import focus_assistant, graduation, graduation_album as album, planner
from learning_calendar.models import KST
from learning_calendar.storage import Store


def test_journey_uses_real_passes_unpinned_growth_and_visible_memories(school, monkeypatch):
    from learning_calendar import grades, home_memories

    today = datetime.now(KST).date()
    store = school.store
    grades.initialize(store)
    with store.db:
        put(store, "journey", today.isoformat(), 300)
        for idx, grade in enumerate(["A+", "P", "NP", "F", "", "A", "D", "XX"]):
            store.db.execute("INSERT INTO grade_items VALUES(?,?,?,?,?,?,?)",
                             ("선택학기", str(idx), "PRIVATE", 3, grade, "기타", int(idx == 5)))
        store.db.execute("INSERT INTO grade_items VALUES(?,?,?,?,?,?,?)",
                         ("9999학년도 1학기", "99", "PREVIEW", 3, "A+", "기타", 0))
    store.set_meta("focus_stage", "12")
    store.set_meta("focus_admin_tier", "29")
    store.set_meta("focus_pet_appearance", "1")
    store.set_meta(home_memories.KEY, json.dumps({
        "clone": dict(home_memories._empty(), earned=["pencil","cup"], seen=["cup"]),
        "lisette": dict(home_memories._empty(), earned=["pencil"]),
        "gana": dict(home_memories._empty(), earned=["pencil","cup","jar"]),
    }))
    base = finish(school, today)
    actual = album.dispatch(school, "graduation.album", base)
    assert actual["completedCourses"] == 3 and actual["harvestedFruits"] == 12
    assert actual["collectedMemories"] == 3
    assert "journey" not in actual and "PRIVATE" not in str(actual)
    store.set_meta("focus_stage", "14")
    store.set_meta(home_memories.KEY, "{}")
    with store.db:
        store.db.execute("DELETE FROM grade_items")
    assert album.dispatch(school, "graduation.album", base) == actual
    monkeypatch.setattr(focus_assistant, "has_gana_patch", lambda _: True)
    assert album.dispatch(school, "graduation.album", base)["collectedMemories"] == 6
    for policy in ({"grades": True, "timetable": False}, {"timetable": True}):
        school.security = SimpleNamespace(material=True, policy=policy, scopes=set())
        assert album.dispatch(school, "graduation.album", base)["completedCourses"] is None


def test_legacy_journey_keeps_dates_and_discards_future_harvest(school):
    today = datetime.now(KST).date()
    before = today-timedelta(days=1)
    store = school.store
    with store.db:
        put(store, "archived", before.isoformat(), 300)
    store.set_meta("focus_stage", "3")
    album.capture(store, before.isoformat(), "harvest", commit=True)
    store.set_meta("focus_stage", "10")
    album.capture(store, today.isoformat(), "harvest", commit=True)
    base = finish(school, before)
    key = album.ARCHIVE + before.isoformat()
    actual = album.dispatch(school, "graduation.album", base)
    assert actual["harvestedFruits"] == 3
    legacy = json.loads(store.get_meta(key))
    legacy.pop("journey")
    legacy["days"] = 33
    for bad in [None, {"courses": "bad", "memories": {}, "fruit": "bad"}]:
        if bad is not None:
            legacy["journey"] = bad
        store.set_meta(key,json.dumps(legacy))
        restored = album.dispatch(school, "graduation.album", base)
        assert restored["dates"] == actual["dates"] and restored["days"] == 33
        assert restored["completedCourses"] == 0 and restored["harvestedFruits"] == 3


@pytest.fixture()
def school(tmp_path, monkeypatch):
    today = datetime.now(KST).date()
    store = Store(tmp_path / "album.db")
    settings = dict(graduation_year=today.year, graduation_month=today.month, nickname="QA",
                    onboarding_complete=True, theme="night")
    api = SimpleNamespace(store=store, security=SimpleNamespace(material=None),
                          settings=settings, device_folder=tmp_path)
    monkeypatch.setattr(focus_assistant, "has_gana_patch", lambda _: False)
    try:
        yield api
    finally:
        store.close()


def finish(api, when):
    grad = when.isoformat()
    graduation.dispatch(api.store, api.settings, "confirm", {"date": grad, "confirmed": True})
    return dict(day=grad, context=planner.context(api.store), resident="clone")


def put(store, ident, day, duration, subject=0, title=""):
    store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (ident, day, duration))
    store.db.execute("INSERT INTO focus_activities VALUES(?,?,?)", (ident, title, 0))
    store.db.execute("INSERT INTO focus_semesters VALUES(?,?,?)", (ident, "학기", subject))


def test_actual_days_last_course_duplicate_sessions_and_legacy_replay(school):
    store = school.store
    day = datetime.now(KST).date()
    first, second, last = ((day - timedelta(days=i)).isoformat() for i in (45, 44, 0))
    store.set_meta("onboarding_finished_on", first)
    store.set_meta("genesis_reader_v1", '{"form":"female"}')
    with store.db:
        store.db.execute("INSERT INTO courses VALUES(1,'해석학','')")
        archive = dict(courses=[dict(id=2, name="번역연습"), dict(id=1, name="해석학")])
        store.db.execute("INSERT INTO semester_archives VALUES(?,?,?)", ("전 학기", second, json.dumps(archive)))
        store.db.execute("""INSERT INTO timetable(course_id,day,start_time,end_time,title,semester)
            VALUES(0,2,'09:00','11:00','스페인어','이번 학기')""")
        for date_key in (first, second, last):
            album.capture(store, date_key, "visit")
        for date_key in (first, second):
            put(store, "a" * 32 + date_key, date_key, 600, 1)
        put(store, "b" * 32 + second, second, 10, title="Anki / do not expose")
        put(store, "zero", last, 0)
        put(store, "future", "2099-04-01", 240)
        store.db.execute("INSERT INTO focus_intervals VALUES(?,?,?)", ("a" * 32 + first, 85800, 86400))
        album.study(store, first, "pomodoro", datetime.now(KST), "a" * 32)
        album.capture(store, second, "harvest")
    base = finish(school, day)
    legacy = store.get_meta(graduation.KEY)
    result = album.dispatch(school, "graduation.album", base)
    assert len(result["dates"]) == 48
    assert result["dates"][10] == second
    assert result["dates"][11] == first and result["hour"] == 23
    assert result["dates"][-5:] == [last] * 5
    assert result["gap"] and result["dates"][23:25] == [second, last]
    assert set(result["courses"]) == {"해석학", "번역연습", "스페인어"}
    assert result["course"] == "해석학"
    assert "form" not in result and result["days"] == 46
    assert result["sessions"] == 2 and result["ankiSessions"] == 1
    assert "do not expose" not in str(result)
    with store.db:
        put(store, "changed", last, 1000, 2)
    assert album.dispatch(school, "graduation.album", base) == result
    assert legacy == store.get_meta(graduation.KEY)
    school.security = SimpleNamespace(material=True, policy={"timetable": True}, scopes=set())
    hidden = album.dispatch(school, "graduation.album", base)
    assert hidden["protected"] and not hidden["courses"] and not hidden["timetable"]
    assert "해석학" not in str(hidden)


def test_sparse_records_never_invent_an_absence_or_calendar_date(school):
    today = datetime.now(KST).date()
    with school.store.db:
        put(school.store, "r1", "2020-01-01", 60)
        put(school.store, "r2", "2020-05-16", 20)
    info = album.dispatch(school, "graduation.album", finish(school, today))
    assert not info["gap"] and not info["courses"]
    assert info["dates"][3] == info["dates"][10] == info["dates"][14] == info["dates"][29] == ""
    assert info["dates"][23:25] == ["2020-01-01", "2020-05-16"]
    assert set(info["dates"]) <= {"", "2020-01-01", "2020-05-16", today.isoformat()}


def test_restricted_routes_context_and_strict_bookmarks(school, monkeypatch):
    day = datetime.now(KST).date()
    store = school.store
    with store.db:
        put(store, "r1", day.isoformat(), 60)
    album.visit(store, school.settings, {"resident": "gana", "theme": "cottage"})
    base = finish(school, day)
    assert not album.dispatch(school, "graduation.album", base)["looks"]
    head = dict(line=15, answers=[1], elapsed=0, round=0, face=0, coda=0)
    update = dict(**base, head=head)
    for bad in (dict(resident="gana"), dict(day="2013-05-01"), dict(context="wrong"),
                dict(head=dict(head, line=True)), dict(head=dict(head, coda=7)),
                dict(head=dict(head, answers=[3])), dict(head=dict(head, answers=[0] * 12)),
                dict(head=dict(head, note="secret")), dict(form="female")):
        with pytest.raises(ValueError):
            album.dispatch(school, "graduation.bookmark", {**update, **bad})
    with pytest.raises(ValueError):
        album.dispatch(school, "graduation.album", {**base, "resident": "gana"})
    assert album.dispatch(school, "graduation.bookmark", update)
    assert album.dispatch(school, "graduation.album", base)["head"] == head
    for elapsed in (177_000, 181_500, 184_000):
        position = dict(head, elapsed=elapsed)
        assert album.dispatch(school, "graduation.bookmark", dict(update, head=position))
        assert album.dispatch(school, "graduation.album", base)["head"] == position
    with pytest.raises(ValueError):
        album.dispatch(school, "graduation.bookmark", dict(update, head=dict(head, elapsed=184_001)))
    assert not album.dispatch(school, "graduation.album", {**base, "resident": "lisette"})["head"]
    monkeypatch.setattr(focus_assistant, "has_gana_patch", lambda _: True)
    assert album.dispatch(school, "graduation.album", {**base, "resident": "gana"})["ganaUnlocked"]
    assert album.dispatch(school, "graduation.bookmark", dict(update, head=None))
    assert not album.dispatch(school, "graduation.album", base)["head"]


def test_visuals_are_bounded_take_first_record_and_obey_rollback(school):
    store = school.store
    today = datetime.now(KST).date().isoformat()
    store.set_meta("home_clock_scene_v1", json.dumps(dict(scene="moon", photoKey="PRIVATE")))
    store.set_meta("assistant_homes", json.dumps(dict(rooms={"lisette": {
        "desk": "tulip", "layout": {"desk": [1, 2]}, "note": "ignore"}}, owned=["SECRET"])))
    album.visit(store, school.settings, {"resident": "lisette", "theme": "cottage"})
    key = album.PHOTO + today + "/visit"
    before = store.get_meta(key)
    assert "tulip" in before and "moon" in before
    assert not any(word in before for word in ("PRIVATE", "SECRET", "ignore"))
    store.set_meta("focus_stage", "17")
    album.visit(store, school.settings)
    assert store.get_meta(key) == before
    with pytest.raises(RuntimeError), store.db:
        album.capture(store, today, "harvest")
        raise RuntimeError
    assert not store.get_meta(album.PHOTO + today + "/harvest")
    store.set_meta("assistant_homes", '{"rooms":12}')
    album.capture(store, today, "night")
    frame = json.loads(store.get_meta(album.PHOTO + today + "/night"))
    assert frame["room"] == {} and frame["stage"] == 17


def test_snapshot_strips_malformed_ids_and_restores_build_and_selected_skin(school):
    store = school.store
    store.set_meta("focus_stage", "14")
    store.set_meta("focus_pet_appearance", "1")
    room = dict(wall="../PRIVATE", desk="tulip", floor="https://PRIVATE", rug="\\PRIVATE",
                layout=dict(desk=[15, -8], wall=[23, 0], floor=[0, "PRIVATE"], extra=[1, 2]))
    store.set_meta("assistant_homes", json.dumps(dict(rooms={"clone": room}, fruit="PRIVATE")))
    plan = dict(plan="plan-gable", window="window-moon", width=-10, palette="walnut", reverse=True)
    store.set_meta("orchard_fusion", json.dumps(dict(interior=dict(
        rooms={"clone": dict(surface="honey", secret="PRIVATE")},
        building=dict(rooms={"clone": plan})))))
    result = album._visual(store)
    assert result["stage"] == 14 and result["appearance"] == ""
    assert result["room"] == {"desk": "tulip"} and result["layout"] == {"desk": [15, -8]}
    assert result["building"] == plan and result["interior"] == {"surface": "honey"}
    assert "PRIVATE" not in str(result)
    store.set_meta("focus_pet_pin", "1")
    assert album._visual(store)["appearance"] == "1"
    store.set_meta("orchard_fusion", '{"interior":null}')
    store.set_meta("focus_stage", "INVALID")
    assert album._visual(store)["building"] == {} and album._visual(store)["stage"] == 0


def test_prior_exams_timer_without_title_and_broken_album(school):
    store = school.store
    day = datetime.now(KST).date()
    today, exam = day.isoformat(), (day - timedelta(days=30)).isoformat()
    items = [dict(kind="quiz", due=exam, title="PRIVATE"), dict(kind="quiz", due="2099-12-01")]
    archive = dict(courses=[dict(id=2, name="역사학", items=items)])
    with store.db:
        put(store, "e" * 32 + today, today, 800)
        album.study(store, today, "anki", datetime.now(KST), "e" * 32)
        store.db.execute("INSERT INTO semester_archives VALUES(?,?,?)", ("이전 학기", today, json.dumps(archive)))
    base = finish(school, day)
    store.set_meta(album.ARCHIVE + today, json.dumps(dict(dates=[None] * 47 + [today], looks=None)))
    sample = album.dispatch(school, "graduation.album", base)
    assert sample["timer"] == "anki" and sample["ankiSessions"] == 1
    assert sample["exams"] == [exam] and sample["dates"][12] == exam
    assert "PRIVATE" not in str(sample)
