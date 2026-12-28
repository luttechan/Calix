"""Planner positions must not create, erase, or double-count study time."""
from datetime import datetime, timedelta
from zipfile import ZipFile
import json

import pytest

from learning_calendar import focus, focus_timeline, local_backup, planner
from learning_calendar.models import KST
from learning_calendar.storage import Store


@pytest.fixture
def session(tmp_path, monkeypatch):
    class Time(datetime):
        actual = datetime(2026, 12, 23, 7, 30, tzinfo=KST)

        @classmethod
        def now(cls, tz=None):
            return cls.actual.astimezone(tz)

    mono = 0

    def advance(seconds, wall=None):
        nonlocal mono
        mono += seconds
        Time.actual += timedelta(seconds=seconds if wall is None else wall)
        timer.tick()

    monkeypatch.setattr(focus, "datetime", Time)
    monkeypatch.setattr(planner, "today_key", lambda: Time.actual.date().isoformat())
    monkeypatch.setattr(focus.time, "monotonic", lambda: mono)
    store = Store(tmp_path / "plan.sqlite")
    timer = focus.FocusClock(lambda: store)
    try:
        yield timer, store, advance, Time
    finally:
        store.close()


def begin(timer, mode="free"):
    timer.command(dict(action="begin", mode=mode, work=1, short=1, long=5, activity="논문 읽기", review=True))


def read(store, day="2026-12-23"):
    return planner.dispatch(store, "planner.read", {"day": day})


def spans(store, day="2026-12-23"):
    return [(r["start"], r["end"]) for r in read(store, day)["focusIntervals"]]


def test_daily_positions_compact_fractional_polls_and_skip_breaks(session):
    timer, store, advance, time = session
    begin(timer)
    for _ in range(200):
        advance(.27)
    timer.command({"action": "pause"})
    advance(20 * 60)
    timer.command({"action": "start"})
    advance(25)
    timer.command({"action": "nap_start"})
    advance(80)
    timer.command({"action": "nap_end"})
    advance(90)
    timer.command({"action": "pause"})
    view = read(store)
    assert spans(store) == [(27000, 27054), (28254, 28279), (28359, 28449)]
    assert {s["title"] for s in view["focusIntervals"]} == {"논문 읽기"}
    assert view["days"]["2026-12-23"] == {"seconds": 169, "review": 169, "sessions": 1, "rest": 80}
    assert view["daySubjects"] == [dict(title="논문 읽기", seconds=169)]
    assert not spans(store, "2026-12-22")
    assert timer.state()["elapsed"] == 169


def test_midnight_and_pomodoro_end_do_not_shift_when_polled_late(session):
    timer, store, advance, time = session
    time.actual = time.actual.replace(hour=23, minute=59, second=48)
    begin(timer, "pomodoro")
    advance(75)
    assert timer.state()["finished"]
    assert spans(store) == [(86388, 86400)]
    assert spans(store, "2026-12-24") == [(0, 48)]
    timer.command({"action": "next"})
    timer.command({"action": "start"})
    advance(65)
    assert spans(store, "2026-12-24") == [(0, 48)]


def test_wall_clock_backwards_never_overlaps_or_alters_seconds(session):
    timer, store, advance, _ = session
    begin(timer)
    advance(60)
    advance(60, wall=-120)
    assert spans(store) == [(27000, 27060)]
    assert read(store)["days"]["2026-12-23"]["seconds"] == 120
    assert timer.state()["elapsed"] == 120


def test_old_database_and_backup_round_trip_without_fabricated_times(session, tmp_path):
    timer, store, advance, time = session
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", ("a" * 32, "2026-12-23", 90))
    assert spans(store) == []
    assert read(store)["days"]["2026-12-23"]["seconds"] == 90
    begin(timer)
    advance(42)
    timer.command({"action": "pause"})
    path = tmp_path / "planner.calix"
    local_backup.write_backup(path, store, tmp_path)
    archive = local_backup.read_backup(path)
    rows = archive["focus_sessions"]
    assert len(rows) == 2
    assert "spans" not in rows[0] and rows[1]["spans"] == [[27000, 27042]]
    restored = Store(tmp_path / "restored.sqlite")
    try:
        local_backup.restore_backup(archive, restored, tmp_path)
        assert spans(restored) == spans(store)
        assert read(restored)["days"]["2026-12-23"]["seconds"] == 132
        rows[1].pop("spans")
        local_backup.restore_backup(archive, restored, tmp_path)
        assert spans(restored) == []
        assert read(restored)["days"]["2026-12-23"]["seconds"] == 132
    finally:
        restored.close()


@pytest.mark.parametrize("bad", [None, [10], [[True, 7]], [[0, 0]], [[-1, 5]], [[0, 6]],
                                 [[86400, 86401]], [[0, 3], [2, 4]], [[1, 2], [0, 1]]])
def test_reject_invalid_positions_before_import(session, tmp_path, bad):
    timer, store, advance, _ = session
    begin(timer)
    advance(5)
    payload = local_backup._personal_records(store)
    payload["focus_sessions"][0]["spans"] = bad
    path = tmp_path / "malformed.calix"
    with ZipFile(path, "w") as archive:
        archive.writestr("calix.json", json.dumps(payload))
    with pytest.raises(ValueError, match="집중 시간대"):
        local_backup.read_backup(path)
    assert spans(store) == [(27000, 27005)]


def test_merging_an_older_client_preserves_total_and_known_positions():
    old = dict(id="a" * 32, day="2026-12-23", seconds=900)
    new = dict(old, seconds=600, spans=[[7200, 7800]])
    merged = dict(old, spans=new["spans"])
    assert focus_timeline.merge_session(old, new, None) == merged
    assert focus_timeline.merge_session(new, old, None) == merged
    assert focus_timeline.merge_session(merged, new, None) == merged


def test_poll_jitter_near_rounding_boundary_does_not_drop_seconds(session):
    timer, store, advance, time = session
    time.actual = time.actual.replace(microsecond=499900)
    begin(timer)
    for _ in range(30):
        advance(1, wall=1.0002)
        advance(1, wall=.9998)
    assert read(store)["days"]["2026-12-23"]["seconds"] == 60
    assert spans(store) == [(27001, 27061)]


def test_fractional_midnight_carry_credits_whole_seconds_on_new_day(session):
    timer, store, advance, time = session
    time.actual = time.actual.replace(hour=23, minute=59, second=59, microsecond=200000)
    begin(timer)
    advance(.8)
    for _ in range(3):
        advance(1)
    assert spans(store) == []
    assert read(store, "2026-12-24")["days"]["2026-12-24"]["seconds"] == 3
    assert spans(store, "2026-12-24") == [(0, 3)]


def test_pause_keeps_even_a_one_second_gap(session):
    timer, store, advance, _ = session
    begin(timer)
    advance(1)
    timer.command({"action": "pause"})
    advance(1)
    timer.command({"action": "start"})
    advance(1)
    assert spans(store) == [(27000, 27001), (27002, 27003)]


@pytest.mark.parametrize("source,label", focus.FOCUS_SOURCES.items())
def test_menu_study_uses_one_clock_and_restores_personal_configuration(session, source, label):
    timer, store, advance, _ = session
    timer.command(dict(action="configure", mode="pomodoro", activity="시험 준비", work=32, short=6, long=13))
    preset = store.get_meta("focus_config")
    args = dict(action="begin", mode="free", source=source, source_id="book:42", activity="원서 읽기",
                work=25, short=5, long=15)
    timer.command(args)
    view = timer.state()
    assert view["source"] == source and view["source_id"] == "book:42"
    assert view["running"] and view["mode"] == "free"
    advance(90)
    with pytest.raises(ValueError):
        timer.command(args)
    timer.command({"action": "pause"})
    advance(30)
    timer.command({"action": "start"})
    assert view["session_id"] == timer.state()["session_id"]
    advance(40)
    timer.command({"action": "reset"})
    timer.command({"action": "reset"})
    daily = read(store)
    assert daily["days"]["2026-12-23"]["seconds"] == 130
    assert daily["days"]["2026-12-23"]["sessions"] == 1
    assert daily["daySubjects"] == [dict(title=label + " / 원서 읽기", seconds=130)]
    assert store.get_meta("focus_config") == preset
    restored = timer.state()
    assert not restored["source"] and not restored["source_id"]
    assert restored["mode"] == "pomodoro" and restored["work"] == 32 and restored["activity"] == "시험 준비"


@pytest.mark.parametrize("patch", [dict(source="arbitrary"), dict(mode="pomodoro"),
                                    dict(source_id="a" * 513), dict(source_id="x\ny"),
                                    dict(action="configure"), dict(activity="  ")])
def test_bad_activity_does_not_change_the_clock(session, patch):
    timer, store, advance, _ = session
    args = dict(action="begin", mode="free", source="planner", source_id="b", activity="계획",
                work=25, short=5, long=15)
    with pytest.raises(ValueError):
        timer.command({**args, **patch})
    advance(5)
    assert not timer.state()["session_id"]
    assert not spans(store)
