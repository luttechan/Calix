from copy import deepcopy
from pathlib import Path

import pytest

from learning_calendar import planner
from learning_calendar.storage import Store


@pytest.fixture
def store(monkeypatch):
    monkeypatch.setattr(planner, "today_key", lambda: "2028-03-01")
    db = Store(":memory:")
    try:
        yield db
    finally:
        db.close()


def read(store, **p):
    return planner.dispatch(store, "planner.read", p)


def save(store, kind, **row):
    return planner.dispatch(store, "planner.save", dict(rev=planner._rev(store), kind=kind, item=row))


def remove(store, kind, ident):
    return planner.dispatch(store, "planner.delete", dict(rev=planner._rev(store), kind=kind, id=ident))


def goal(store, metric, **fields):
    result = save(store, "goal", **dict({"title": "방학 계획", "metric": metric, "target": 10,
                                        "start": "2028-02-01", "end": "2028-03-31"}, **fields))
    return next(g for g in result["goals"] if g["id"] == result["changed"])


def partial(store, kind, item, *, day="2028-03-01", **metadata):
    return planner.dispatch(store, "planner.save", {
        "rev": planner._rev(store), "kind": kind, "item": item, "day": day,
        "partial": "planner-v1", "today": planner.today_key(), **metadata,
    })


def test_water_patch_never_scans_unrelated_planner_tables(store, monkeypatch):
    day = planner.today_key()
    full = read(store)
    with monkeypatch.context() as guard:
        for name in ("_read", "_focus_days", "_shelf", "_subjects", "_schedule"):
            guard.setattr(planner, name, lambda *args: pytest.fail("unrelated planner scan"))
        patch = partial(store, "day", {"id": day, "water": 1})
        assert patch["partial"] == "planner-v1" and patch["fields"] == {}
        assert set(patch["journalRows"]) == {day}
        assert patch["rev"] != full["rev"]
        with pytest.raises(ValueError, match=planner.STALE):
            partial(store, "day", {"id": day, "water": 5}, rev=full["rev"])
        with pytest.raises(ValueError):
            partial(store, "day", {"id": day, "water": 100})
        assert planner._rev(store) == patch["rev"]
    assert patch["journalRows"] == read(store)["journal"]
    emptied = partial(store, "day", {"id": day, "water": 0})
    assert emptied["journalRows"] == {day: None}
    assert not read(store)["journal"]


def test_day_patches_preserve_other_entries_and_handle_midnight(store):
    today, yesterday = planner.today_key(), "2028-02-29"
    save(store, "day", id=yesterday, water=1, night="23:05", note="kept")
    result = partial(store, "day", {"id": yesterday, "water": 2}, day=yesterday)
    assert result["journalRows"][yesterday]["note"] == "kept"
    wake = planner.dispatch(store, "planner.wake", dict(
        day=today, origin=yesterday, wake="07:00", rev=result["rev"], today=today, partial="planner-v1"))
    assert wake["journalRows"] == read(store)["journal"]
    assert wake["journalRows"][yesterday]["water"] == 2
    assert wake["journalRows"][today]["bed"] == "23:05"
    for extra in ({"today": yesterday}, {"partial": None}, {"partial": "future-client"}, {"day": yesterday}):
        reply = partial(store, "day", {"id": today, "water": 3}, **extra)
        assert "partial" not in reply and reply["journal"] == read(store)["journal"]


@pytest.mark.parametrize(("kind", "item", "fields"), [
    ("memo", {"text": "focus"}, set()),
    ("habit", {"title": "walk", "weekdays": [2], "start": "2028-02-28"}, {"habits"}),
    ("medicine", {"name": "test", "times": ["12:00"], "start": "2028-03-01"}, {"medicines"}),
    ("block", {"day": "2028-03-01", "title": "practice", "duration": 30},
     {"blocks", "upcomingExams", "backlog", "recentSubjects"}),
])
def test_scalar_writes_only_refresh_affected_planner_sections(store, kind, item, fields):
    before = read(store)
    after = partial(store, kind, item)
    assert set(after["fields"]) == fields
    assert {**before, **after["fields"], "rev": after["rev"]} == read(store)
    deleted = planner.dispatch(store, "planner.delete", {
        "rev": after["rev"], "kind": kind, "id": after["changed"], "partial": "planner-v1", "today": after["today"]})
    assert ("partial" in deleted) == (kind != "habit")
    assert {**before, "rev": deleted["rev"]} == read(store)


def test_months_are_unbounded_by_recent_timer_history_and_focus_is_read_only(store):
    days = [("a", "2024-06-06", 1000, 0), ("b", "2028-02-01", 58, 1),
            ("c", "2028-02-29", 600, 0), ("c", "2028-03-01", 300, 0), ("d", "2028-03-01", 550, 1)]
    with store.db:
        for key, day, seconds, review in days:
            ident = key * 32 + day
            store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (ident, day, seconds))
            store.db.execute("INSERT INTO focus_activities VALUES(?,?,?)", (ident, "수학" if review else "일본어", review))
        store.db.execute("INSERT INTO focus_rest VALUES('2028-03-01',700)")
    snapshot = read(store)
    assert snapshot["days"]["2028-03-01"] == {"seconds": 850, "sessions": 1, "review": 550, "rest": 700}
    assert snapshot["days"]["2028-02-29"]["sessions"] == 1
    assert snapshot["daySubjects"] == snapshot["subjects"] == [
        {"title": "수학", "seconds": 550}, {"title": "일본어", "seconds": 300}]
    assert read(store, day="2024-06-30")["days"]["2024-06-06"]["seconds"] == 1000
    assert goal(store, "focus")["value"] == 25
    assert goal(store, "review")["value"] == 10
    assert goal(store, "studyDays")["value"] == 2
    assert goal(store, "focus", start="2028-03-02")["value"] == 0
    assert store.db.execute("SELECT SUM(seconds) FROM focus_sessions").fetchone()[0] == 2508
    assert not store.get_meta("focus_stage")


def test_targets_are_mutable_and_preserve_progress_across_archive(store):
    checklist = goal(store, "steps", steps=[{"text": "자료 읽기", "done": True}, {"text": "정리", "done": False}])
    assert checklist["target"] == 2 and checklist["value"] == 1
    count = goal(store, "count", count=4, unit="문제", pinned=True)
    assert goal(store, "pages", pinned=True)["pinned"]
    assert sum(row["pinned"] for row in read(store)["goals"]) == 1
    save(store, "goal", id=count["id"], count=14, archived=True)
    assert any(g["archived"] and g["value"] == 14 and not g["pinned"] for g in read(store)["goals"])
    save(store, "goal", id=count["id"], archived=False)
    assert all(not g["archived"] for g in read(store)["goals"])
    assert len(remove(store, "goal", checklist["id"])["goals"]) == 2


def test_routine_and_meal_states_are_independent_of_timer(store):
    habit = save(store, "habit", title="산책", weekdays=[0, 2, 4], start="2028-02-28")["changed"]
    save(store, "day", id="2028-02-28", bed="23:15", wake="06:30", meals=[1, 2, 0], checks=[habit])
    changed = save(store, "day", id="2028-02-28", meals=[1, 2, 1])
    assert changed["journal"]["2028-02-28"]["checks"] == [habit]
    assert changed["journal"]["2028-02-28"]["wake"] == "06:30" and not changed["days"]
    with pytest.raises(ValueError):
        save(store, "day", id="2028-02-29", checks=[habit])
    save(store, "habit", id=habit, archived=True)
    assert read(store)["journal"]["2028-02-28"]["checks"] == [habit]
    remove(store, "habit", habit)
    assert read(store)["journal"]["2028-02-28"]["checks"] == []
    assert remove(store, "day", "2028-02-28")["journal"] == {}


def test_shelf_progress_quotes_and_book_completion(store, monkeypatch):
    book = save(store, "book", state="reading", title="바다", page=72, total=300, pinned=True)["changed"]
    assert read(store)["days"] == {}
    quote = save(store, "quote", book=book, text="다시 읽고 싶은 문장\n두 번째 줄", star=True)["changed"]
    save(store, "quote", book=book, text="세 번째 줄")
    assert read(store)["favorite"]["id"] == quote
    assert len(planner.dispatch(store, "planner.quotes", dict(book=book, rev=planner._rev(store)))) == 2
    save(store, "book", id=book, page=105)
    save(store, "book", id=book, page=100)
    assert read(store)["days"]["2028-03-01"]["pages"] == 28
    monkeypatch.setattr(planner, "today_key", lambda: "2028-03-02")
    save(store, "book", id=book, page=92)
    assert read(store)["days"]["2028-03-01"]["pages"] == 20
    second = save(store, "book", state="reading", title="두 번째 책", pinned=True)["changed"]
    assert read(store)["books"][0]["id"] == second and read(store)["favorite"] is None
    save(store, "book", id=book, state="finished")
    assert goal(store, "pages")["value"] == 228
    assert goal(store, "books")["value"] == 1
    assert goal(store, "books", start="2028-03-03")["value"] == 0
    remove(store, "book", book)
    assert planner.export_records(store)["quote"] == []


def test_snapshot_compares_revision_and_rejects_other_workspace(store):
    rev = read(store)["rev"]
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.save", {"rev": rev, "kind": "day", "item": {"id": "2028-03-01", "bed": "26:30"}})
    assert read(store)["rev"] == rev
    goal(store, "focus")
    with pytest.raises(ValueError, match="새로고침"):
        planner.dispatch(store, "planner.delete", dict(rev=rev, kind="goal", id=read(store)["goals"][0]["id"]))
    other = Store(":memory:")
    try:
        with pytest.raises(ValueError, match="새로고침"):
            planner.dispatch(other, "planner.save", dict(rev=read(store)["rev"], kind="day", item={"id": "2028-02-28"}))
    finally:
        other.close()
    assert len(read(store)["goals"]) == 1


@pytest.mark.parametrize("kind,row", [
    ("day", {"id": "2028-02-30"}), ("day", {"id": "2028-03-02"}),
    ("day", {"id": "2028-03-01", "meals": [True, 1, 0]}),
    ("day", {"id": "2028-03-01", "meals": [1, 2]}),
    ("day", {"id": "2028-03-01", "bed": "25:00", "wake": "11:00"}),
    ("day", {"id": "2028-03-01", "bed": "11:00", "wake": "11:00"}),
    ("day", {"id": "2028-03-01", "wake": "09:60"}),
    ("habit", {"title": "운동", "start": "2028-02-29", "weekdays": []}),
    ("book", {"state": "reading", "title": " ", "total": 1, "page": 0}),
    ("book", {"state": "reading", "title": "책", "total": 1, "page": 2}),
    ("book", {"state": "reading", "title": "책", "total": True}),
    ("quote", {"book": "0"*32, "text": "기억"}),
    ("goal", {"metric": "focus", "start": "2028-03-01", "end": "2028-02-29", "title": "계획", "target": 10}),
    ("goal", {"metric": "count", "start": "2028-03-01", "end": "2028-03-02", "title": "계획", "target": 0}),
    ("goal", {"metric": "studyDays", "start": "2028-03-01", "end": "2028-03-02", "title": "계획", "target": 3}),
])
def test_invalid_payloads_are_rejected_without_changes(store, kind, row):
    before = planner.export_records(store)
    with pytest.raises(ValueError):
        save(store, kind, **row)
    assert before == planner.export_records(store)


def memos(store, **params):
    return planner.dispatch(store, "planner.memos", dict(rev=planner._rev(store), **params))


def test_stickies_are_independent_of_date_searchable_and_paginated(store):
    ids = [save(store, "memo", text=f"Read {i}\n연습", color="sky", pinned=i % 2 == 0)["changed"]
           for i in range(14)]
    rev = planner._rev(store)
    assert "memo" not in read(store, day="2027-01-01")
    preview = memos(store, preview=True)
    assert preview["total"] == 7 and len(preview["items"]) == 3
    assert all(m["pinned"] for m in preview["items"])
    assert len(memos(store)["items"]) == 12
    result = memos(store, page=100)
    assert (result["page"], result["pages"], len(result["items"])) == (2, 2, 2)
    assert memos(store, query="ＲＥＡＤ 1")["total"] == 5
    assert memos(store, query="ㅇㅕㄴ")["total"] == 0
    assert memos(store, query="연습")["total"] == 14
    assert memos(store, query="%_")["total"] == 0
    assert planner._rev(store) == rev
    save(store, "memo", id=ids[0], text="8권 31화까지")
    assert memos(store, query="31화")["items"][0]["color"] == "sky"
    save(store, "memo", id=ids[0], pinned=False)
    assert memos(store, preview=True)["total"] == 6
    assert memos(store, query="31화")["total"] == 1
    remove(store, "memo", ids[0])
    assert memos(store, query="31화") == dict(items=[], total=0, page=1, pages=1)
    with pytest.raises(ValueError, match="새로고침"):
        planner.dispatch(store, "planner.memos", dict(rev=rev))


def test_one_line_preserves_other_fields_and_past_dates(store):
    day = "2028-02-29"
    save(store, "day", id=day, note="원래 메모", water=3)
    save(store, "day", id=day, oneLine=" 어제의 한 줄 ")
    save(store, "day", id="2028-03-01", oneLine="오늘")
    days = read(store)["journal"]
    assert days[day]["oneLine"] == "어제의 한 줄"
    assert days["2028-03-01"]["oneLine"] == "오늘"
    save(store, "day", id=day, oneLine="")
    save(store, "day", id="2028-03-01", oneLine="")
    days = read(store)["journal"]
    assert "2028-03-01" not in days
    assert days[day]["note"] == "원래 메모" and days[day]["water"] == 3


@pytest.mark.parametrize("kind, row", [
    ("memo", dict(text=" \n")), ("memo", dict(text="x" * 2001)),
    ("memo", dict(text="abc", color="red")), ("memo", dict(text="abc", pinned=1)),
    ("day", dict(id="2028-03-01", oneLine="two\nlines")),
    ("day", dict(id="2028-03-01", oneLine="two\u2028lines")),
    ("day", dict(id="2028-03-01", oneLine="가" * 81)),
    ("day", dict(id="2028-03-02", oneLine="future")),
])
def test_invalid_note_has_no_side_effects(store, kind, row):
    rev = planner._rev(store)
    with pytest.raises(ValueError):
        save(store, kind, **row)
    assert rev == planner._rev(store) and not any(planner.export_records(store).values())


def test_older_planner_backup_preserves_notes_but_explicit_deletion_wins(store):
    day = "2028-02-29"
    save(store, "day", id=day, note="old")
    old = planner.export_records(store)
    del old["memo"], old["day"][0]["oneLine"]
    save(store, "memo", text="책갈피")
    save(store, "day", id=day, oneLine="어제", note="new")
    save(store, "day", id="2028-03-01", oneLine="오늘")
    with store.db:
        planner.restore_records(store, old)
    days = read(store)["journal"]
    assert days[day]["note"] == "old" and days[day]["oneLine"] == "어제"
    assert days["2028-03-01"]["oneLine"] == "오늘"
    assert memos(store)["total"] == 1
    with store.db:
        planner.restore_records(store, dict(old, memo=[]), study_only=True)
    assert memos(store)["total"] == 0 and read(store)["journal"] == days


def test_backup_is_account_local_and_validated(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / 'desktop'))
    from engine_api import EngineAPI
    from learning_calendar.local_backup import read_backup, restore_backup
    monkeypatch.setattr(planner, "today_key", lambda: "2028-03-01")
    api = EngineAPI(tmp_path)
    try:
        db = api.store
        book = save(db, "book", title="기억", state="reading")["changed"]
        save(db, "quote", book=book, text="나의 문장")
        goal(db, "studyDays")
        medicine = save(db, "medicine", name="비공개", start="2028-02-01", times=["17:00"])["changed"]
        save(db, "day", id="2028-02-29", note="저녁 산책", meals=[0, 1, 2], alcohol="no",
             doses=[dict(medicine=medicine, name="비공개", slot="17:00", state="taken")],
             readings=[dict(kind="glucose", unit="mmol/L", value=5.5),
                       dict(kind="pressure", systolic=118, diastolic=70, pulse=80)])
        memo = save(db, "memo", text="서재", color="mint")["changed"]
        save(db, "memo", text="다음에 읽을 책")
        save(db, "day", id="2028-02-29", oneLine="퇴근길은 산책")
        expected = planner.export_records(db)
        original = api.dispatch("planner.read", {})
        path = tmp_path / "test.calix"
        api.dispatch("backup.export", {"path": str(path)})
        backup = read_backup(path)
        assert backup["planner"] == expected
        bad = deepcopy(backup)
        bad["planner"]["quote"][0]["book"] = "1"*32
        with pytest.raises(ValueError):
            restore_backup(bad, db, tmp_path)
        assert planner.export_records(db) == expected
        remove(db, "book", book)
        remove(db, "memo", memo)
        remove(db, "medicine", medicine)
        remove(db, "day", "2028-02-29")
        api.dispatch("backup.restore", {"path": str(path)})
        assert planner.export_records(db) == expected and read(db)["rev"] != original["rev"]
        del backup["planner"]
        restore_backup(backup, db, tmp_path)
        assert planner.export_records(db) == expected
        api.switch_store(tmp_path / "other.db")
        other = api.dispatch("planner.read", {})
        assert api.dispatch("planner.memos", {"rev": other["rev"]})["total"] == 0
        with pytest.raises(ValueError):
            api.dispatch("planner.memos", {"rev": original["rev"]})
        assert other["books"] == [] and not other["medicines"] and not other["journal"]
        api.switch_store(tmp_path / "learning.db")
        assert planner.export_records(api.store) == expected
    finally:
        api.close()


def test_clock_theme_preferences_round_trip(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / 'desktop'))
    from engine_api import EngineAPI
    from learning_calendar.preferences import HOME_CLOCKS, read_settings
    assert len(set(HOME_CLOCKS)) == 24
    api = EngineAPI(tmp_path)
    try:
        assert api.dispatch("bootstrap", {})["preferences"]["home_clock"] == "plain"
        for theme in HOME_CLOCKS:
            api.dispatch("preferences.save", {"home_clock": theme})
            assert api.dispatch("bootstrap", {})["preferences"]["home_clock"] == theme
            assert read_settings(tmp_path / "settings.json")["home_clock"] == theme
        with pytest.raises(ValueError):
            api.dispatch("preferences.save", {"home_clock": "unknown"})
    finally:
        api.close()



def test_detailed_meals_weather_and_partial_edits(store):
    day = "2028-03-01"
    food = [dict(menu="잡곡밥, 된장국", at="08:02"), {}, {}]
    save(store, "day", id=day, meals=[1, 2, 0], foods=food, snacks=[dict(menu="요거트", at="16:00")],
         weather="snow", temperature=-3, mood=2, water=3, win="강의 3개", tomorrow="4강 복습")
    snapshot = save(store, "day", id=day, bed="23:50", wake="06:30", quality=3)
    entry = snapshot["journal"][day]
    assert entry["foods"][0] == food[0] and entry["snacks"][0]["at"] == "16:00"
    assert entry["weather"] == "snow" and entry["temperature"] == -3
    assert entry["mood"] == 2 and entry["water"] == 3 and entry["quality"] == 3
    assert save(store, "day", id=day, water=4)["journal"][day]["win"] == "강의 3개"
    assert not snapshot["days"]
    with pytest.raises(ValueError):
        save(store, "day", id=day, meals=[0, 2, 0])
    assert save(store, "day", id=day, meals=[0, 0, 0], foods=[{}, {}, {}])["journal"][day]["snacks"]


def test_week_rollover_backlog_schedule_and_restore(store):
    rows = [dict(title="오답 정리", subject="통계", category="review", day=day, at="08:30", duration=25)
            for day in ("2028-02-28", "2028-02-29", "2028-03-01", "2028-03-04")]
    rows += [dict(title="중간고사", category="exam", day="2028-04-10")]
    snapshot = planner.dispatch(store, "planner.schedule", dict(items=rows + rows, rev=read(store)["rev"]))
    assert len(snapshot["created"]) == 5 and len(snapshot["blocks"]) == 4 and len(snapshot["backlog"]) == 2
    assert snapshot["recentSubjects"] == ["통계"]
    assert snapshot["upcomingExams"][0]["title"] == "중간고사"
    assert not snapshot["days"]
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.schedule", dict(items=rows, rev=snapshot["rev"]))
    assert read(store)["rev"] == snapshot["rev"]
    with pytest.raises(ValueError):
        save(store, "block", id=snapshot["created"][3], done=True)
    save(store, "block", id=snapshot["created"][0], done=True)
    after = save(store, "block", id=snapshot["created"][1], day="2028-04-11")
    assert after["backlog"] == [] and len(after["blocks"]) == 3
    assert len(read(store, day="2028-04-11")["blocks"]) == 2
    saved = planner.export_records(store)
    remove(store, "block", snapshot["created"][4])
    assert not read(store)["upcomingExams"]
    with store.db:
        planner.restore_records(store, saved)
    assert planner.export_records(store) == saved
    assert read(store)["upcomingExams"] == snapshot["upcomingExams"]


def test_batch_is_atomic_and_does_not_create_fake_study_records(store):
    original = read(store)
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.schedule", dict(rev=original["rev"], items=[
            dict(title="자료 정리", day="2028-03-01"),
            dict(title="오답 관리", day="2028-03-02", at="23:59", duration=10),
        ]))
    assert original == read(store)
    save(store, "block", day="2028-03-01", title="복습", duration=110, done=True)
    assert not read(store)["days"] and not read(store)["daySubjects"]


@pytest.mark.parametrize("item", [
    dict(foods=[{}, {}, "밥"]), dict(weather="hot"), dict(temperature="5"), dict(mood=7),
    dict(temperature=True), dict(temperature=-100.1), dict(temperature=70.1), dict(temperature=3.75),
    dict(snacks=[dict(menu="단팥빵", at="08:60")]), dict(snacks=[dict(menu="")]), dict(water=-1),
])
def test_invalid_diary_values(store, item):
    with pytest.raises(ValueError):
        save(store, "day", id="2028-03-01", **item)
    assert read(store)["journal"] == {}


def test_daily_temperature_accepts_tenths(store):
    day = "2028-03-01"
    save(store, "day", id=day, temperature=-3.6)
    updated = save(store, "day", id=day, water=1)
    assert updated["journal"][day]["temperature"] == -3.6
    assert save(store, "day", id=day, temperature=None)["journal"][day]["temperature"] is None


def test_nutrition_survives_day_edits_and_reload(store):
    day = "2028-02-29"
    meal = dict(menu="밥", at="", nutrition={"carbs": 55.15, "protein": 6, "fat": 0, "servings": 0.75})
    snack = dict(menu="우유", at="16:00", nutrition={"kcal": 0, "sodium": 120.012})
    save(store, "day", id=day, meals=[1, 1, 2], foods=[meal, {"menu": "국"}, {}], snacks=[snack])
    save(store, "day", id=day, water=4)
    row = read(store, day=day)["journal"][day]
    assert row["foods"] == [meal, dict(menu="국", at=""), dict(menu="", at="")]
    assert row["snacks"] == [snack]
    assert "nutrition" not in planner._meal({"nutrition": {}})
    with pytest.raises(ValueError):
        save(store, "day", id=day, foods=[meal, {}, {"nutrition": {"kcal": 1}}])
    assert read(store, day=day)["journal"][day] == row


@pytest.mark.parametrize("bad", [
    {}, {"servings": 0}, {"kcal": -1}, {"kcal": True}, {"carbs": "1"}, {"fiber": 0.1234},
    {"fat": float("nan")}, {"sodium": float("inf")}, {"servings": 101}, {"weight": 70}, [],
])
def test_meal_nutrition_input_limits(bad):
    with pytest.raises(ValueError):
        if bad == {}:
            planner._meal({"nutrition": {"protein": 5}}, snack=True)
        else:
            planner._meal({"nutrition": bad})


def test_cloud_merges_nutrients_and_meal_time_independently():
    from learning_calendar.cloud_merge import _day

    old = planner._daily({"meals": [1, 0, 0], "foods": [{"menu": "국"}, {}, {}]})
    left, right = deepcopy(old), deepcopy(old)
    left["foods"][0].update(nutrition={"sodium": 750, "sugars": 0})
    right["foods"][0].update(at="07:55", nutrition={"kcal": 230})
    merged = _day(left, right, old)
    assert merged["foods"][0] == {
        "at": "07:55", "menu": "국", "nutrition": {"sodium": 750, "sugars": 0, "kcal": 230},
    }
    assert planner._daily(merged) == merged
    cleared = deepcopy(merged)
    cleared["foods"][0].pop("nutrition")
    assert "nutrition" not in _day(cleared, merged, merged)["foods"][0]


@pytest.mark.parametrize("identity", [{}, {"id": "1" * 32}])
def test_cloud_one_snack_edited_on_two_devices(identity):
    from learning_calendar.cloud_merge import _day

    old = planner._daily({"snacks": [dict(identity, menu="사과", at="11:00", nutrition={"kcal": 120})]})
    left, right = deepcopy(old), deepcopy(old)
    left["snacks"][0]["at"] = "10:30"
    right["snacks"][0]["nutrition"]["sodium"] = 12
    for a, b in ((left, right), (right, left)):
        merged = _day(a, b, old)
        assert merged["snacks"] == [dict(identity, menu="사과", at="10:30", nutrition={"kcal": 120, "sodium": 12})]
        assert planner._daily(merged) == merged
        assert _day(merged, merged, old) == merged


@pytest.mark.parametrize("identity", [{}, {"id": "9" * 32}])
def test_cloud_old_client_snack_rename_and_retime(identity):
    from learning_calendar.cloud_merge import _day

    first = dict(identity, menu="우유", at="13:30", nutrition={"kcal": 125})
    second = dict(menu="우유", at="09:00", nutrition={"kcal": 140})
    base = planner._daily({"snacks": [first, second]})
    left, right = deepcopy(base), deepcopy(base)
    left["snacks"][0]["menu"] = "저지방 우유"
    right["snacks"][0].pop("id", None)
    right["snacks"][0]["at"] = "14:30"
    for a, b in ((left, right), (right, left)):
        merged = _day(a, b, base)
        assert merged["snacks"] == [dict(first, menu="저지방 우유", at="14:30"), second]
        assert planner._daily(merged) == merged
    assert _day(base, right, base)["snacks"] == [dict(first, at="14:30"), second]
    assert base["snacks"] == [first, second]


@pytest.mark.parametrize("count", [2, 12])
def test_cloud_old_client_repeated_menu_keeps_ids_and_totals(count):
    from learning_calendar.cloud_merge import _day

    old = planner._daily({"snacks": [
        dict(id=f"{i + 1:032x}", menu="커피", at=f"{i + 8:02}:00", nutrition={"kcal": 75})
        for i in range(count)
    ]})
    pc, legacy = deepcopy(old), deepcopy(old)
    pc["snacks"][0]["at"] = "08:10"
    for i, row in enumerate(legacy["snacks"]):
        row.pop("id")
        row["nutrition"]["sodium"] = 10 + i
    legacy["snacks"].reverse()
    for a, b in ((pc, legacy), (legacy, pc)):
        merged = _day(a, b, old)
        assert planner._daily(merged) == merged
        assert sum(row["nutrition"]["kcal"] for row in merged["snacks"]) == count * 75
        expected = [dict(row, nutrition={"kcal": 75, "sodium": 10 + i})
                    for i, row in enumerate(pc["snacks"])]
        assert sorted(merged["snacks"], key=lambda row: row["id"]) == expected


def test_cloud_snack_added_twice_is_not_one_renamed_record():
    from learning_calendar.cloud_merge import _day

    prior = dict(menu="사과", at="12:00", nutrition={"kcal": 65})
    base = planner._daily({"snacks": [prior]})
    a, b = deepcopy(base), deepcopy(base)
    a["snacks"].append(dict(prior, id="c" * 32))
    b["snacks"][0]["at"] = "11:20"
    assert _day(a, b, base)["snacks"] == [dict(prior, at="11:20"), dict(prior, id="c" * 32)]


def test_snack_ids_preserve_distinct_meals_and_survive_reload(store):
    from learning_calendar.cloud_merge import _day

    day = "2028-02-29"
    first, second = [dict(id=c * 32, menu="우유", at="08:00", nutrition={"kcal": 100}) for c in "ab"]
    empty = planner._daily({})
    left, right = [planner._daily({"snacks": [meal]}) for meal in (first, second)]
    result = _day(left, right, empty)
    assert result["snacks"] == [second, first]
    save(store, "day", id=day, snacks=result["snacks"])
    assert save(store, "day", id=day, note="아침")["journal"][day]["snacks"] == [second, first]
    a, b = deepcopy(result), deepcopy(result)
    a["snacks"][1].update(menu="딸기우유", at="11:00")
    b["snacks"][1]["nutrition"].update(sugars=8)
    merged = _day(a, b, result)
    assert merged["snacks"] == [second, dict(first, menu="딸기우유", at="11:00", nutrition={"kcal": 100, "sugars": 8})]
    assert _day(left, right, result)["snacks"] == []
    with pytest.raises(ValueError):
        planner._daily({"snacks": [first, first]})
    with pytest.raises(ValueError):
        planner._daily({"snacks": [dict(first, id="not-an-id")]})


def test_cloud_nutrition_delete_and_concurrent_add_are_independent():
    from learning_calendar.cloud_merge import _day

    old = planner._daily({"meals": [1, 0, 0], "foods": [{"nutrition": {"kcal": 1}}, {}, {}]})
    a, b = deepcopy(old), deepcopy(old)
    del a["foods"][0]["nutrition"]
    b["foods"][0]["nutrition"]["sodium"] = 0
    assert _day(a, b, old)["foods"][0]["nutrition"] == {"sodium": 0}
    snack = dict(menu="쿠키", at="12:00")
    legacy = planner._daily({"snacks": [snack, snack, snack]})
    assert _day(legacy, legacy, None)["snacks"] == [snack] * 3


def test_garden_focus_additions_are_optional_and_keep_material_on_old_saves(store):
    basic = goal(store, "studyDays", target=5)
    assert "why" not in basic and "icon" not in basic
    saved = save(store, "goal", id=basic["id"], icon="book", why="봄까지 완독")
    assert saved["goals"][0]["icon"] == "book"
    assert saved["goals"][0]["why"] == "봄까지 완독"
    assert save(store, "goal", id=basic["id"], pinned=True)["goals"][0]["why"] == "봄까지 완독"
    for data in [{"icon": "file:///anything"}, {"why": "x" * 241}]:
        with pytest.raises(ValueError):
            save(store, "goal", id=basic["id"], **data)
    assert "why" not in save(store, "goal", id=basic["id"], why="")["goals"][0]


def test_week_review_is_atomic_idempotent_and_does_not_replace_diary(store):
    g = goal(store, "count", target=1)
    mon = "2028-02-28"
    before = save(store, "day", id=mon, water=2, note="그대로", win="그날의 성취")
    entry = {"highlight": "처음으로", "thoughts": "한 주\n마무리", "goal": g["id"]}
    row = {"day": "2028-03-06", "title": "다음 주", "at": "11:20", "duration": 25}
    def commit(rev, rows, monday=mon, reflection=entry):
        return planner.dispatch(store, "planner.review", dict(
            rev=rev, day="2028-03-01", monday=monday, reflection=reflection, items=rows))
    for rows in [[row, {**row, "day": mon}], [row, {**row, "duration": -3}]]:
        with pytest.raises(ValueError):
            commit(before["rev"], rows)
        assert before["rev"] == read(store)["rev"]
        assert read(store, day=row["day"])["blocks"] == []
        assert "reflection" not in read(store)["journal"][mon]
    with pytest.raises(ValueError):
        commit(before["rev"], [], monday="2028-02-29")
    with pytest.raises(ValueError):
        commit(before["rev"], [], reflection={"goal": "a" * 32})
    saved = commit(before["rev"], [row, row])
    assert len(saved["created"]) == 1
    assert saved["journal"][mon]["reflection"] == entry
    assert saved["journal"][mon]["win"] == "그날의 성취"
    with pytest.raises(ValueError, match=planner.STALE):
        commit(before["rev"], [row])
    twice = commit(saved["rev"], [row])
    assert twice["created"] == []
    adjacent = {**row, "at": "11:45", "title": "복습"}
    collision = {**row, "at": "11:10", "title": "다른 과목"}
    with pytest.raises(ValueError, match="기존 계획과 시간이 겹칩니다"):
        commit(twice["rev"], [adjacent, collision], reflection={**entry, "highlight": "미저장"})
    assert read(store)["rev"] == twice["rev"]
    assert read(store)["journal"][mon]["reflection"] == entry
    assert len(read(store, day=row["day"])["blocks"]) == 1
    assert len(commit(twice["rev"], [adjacent])["created"]) == 1
    assert save(store, "day", id=mon, water=3)["journal"][mon]["reflection"] == entry
    cleared = save(store, "day", id=mon, reflection=None)["journal"][mon]
    assert "reflection" not in cleared and cleared["note"] == "그대로"


def test_mood_energy_journal_is_optional_and_survives_partial_writes(store):
    first = "2028-03-01"
    item = {"energy": 3, "gratitude": ["늦잠", "", "저녁 산책"], "mood": 5}
    save(store, "day", id=first, **item)
    after = save(store, "day", id=first, bed="23:10", wake="07:11")
    assert all(after["journal"][first][k] == v for k, v in item.items())
    assert read(store, day="2028-02-29")["journal"][first]["energy"] == 3
    for bad in (dict(energy=True), dict(energy=6), dict(gratitude=[""]*4), dict(gratitude=["x"*121])):
        with pytest.raises(ValueError):
            save(store, "day", id=first, **bad)
    assert read(store)["rev"] == after["rev"]
    record = save(store, "day", id=first, gratitude=[], energy=0)["journal"][first]
    assert "gratitude" not in record and "energy" not in record and record["wake"] == "07:11"


def test_planner_project_board_uses_month_edges_and_does_not_duplicate_data(store):
    fields = dict(title="실험", project="생물", urgent=True, color="iris", day="2028-02-29")
    first = save(store, "block", **fields)
    later = save(store, "block", title="발표", day="2028-03-25", project="학회", color="sky")
    save(store, "block", title="자료 읽기", day="2028-05-02", project="학회", color="sky")
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.board", {"rev": later["rev"]})
    def board():
        return planner.dispatch(store, "planner.board", {"rev": read(store)["rev"]})
    assert {b["title"] for b in board()["blocks"]} == {"실험", "발표"}
    assert {p["name"] for p in board()["projects"]} == {"생물", "학회"}
    save(store, "block", id=first["changed"], priority=True)
    b = board()["blocks"][0]
    assert b["priority"] and b["urgent"] and b["project"] == "생물"
    save(store, "block", id=first["changed"], urgent=False, project="")
    assert all(k not in board()["blocks"][0] for k in ("urgent", "project"))
    assert len(planner.export_records(store)["block"]) == 3
    assert len(read(store)["blocks"]) == 1
