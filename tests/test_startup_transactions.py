from learning_calendar import checklist_store
from learning_calendar.storage import Store
import pytest


def test_failed_first_run_can_reopen_with_no_partial_tables(tmp_path, monkeypatch):
    path = tmp_path / "learning.db"
    def fail(db):
        assert db.in_transaction and db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        db.execute("CREATE TABLE first_run_marker (n INTEGER)")
        raise RuntimeError("test failure")

    with monkeypatch.context() as patch:
        patch.setattr(checklist_store, "seed_defaults", fail)
        with pytest.raises(RuntimeError):
            Store(path)
    ready = Store(path)
    try:
        assert not ready.db.in_transaction
        assert not ready.db.execute("SELECT 1 FROM sqlite_master WHERE name='first_run_marker'").fetchone()
        assert ready.db.execute("SELECT count(*) FROM checklist_statuses").fetchone()[0] == 5
        ready.set_meta("test-persist", "original")
    finally:
        ready.close()
    reopened = Store(path)
    try:
        assert reopened.get_meta("test-persist") == "original"
        assert reopened.db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        assert reopened.db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert reopened.db.execute("SELECT count(*) FROM checklist_statuses").fetchone()[0] == 5
    finally:
        reopened.close()


def test_first_reward_markers_use_one_transaction(tmp_path):
    from learning_calendar.focus import FocusClock

    store = Store(tmp_path / "focus.db")
    try:
        clock = FocusClock(lambda: store)
        sql = []
        store.db.set_trace_callback(sql.append)
        initial = clock.rewards()
        assert sql.count("COMMIT") == 1
        sql.clear()
        assert clock.rewards() == initial
        assert "COMMIT" not in sql
    finally:
        store.close()


def test_reward_markers_respect_rollback(tmp_path, monkeypatch):
    from learning_calendar import focus

    store = Store(tmp_path / "focus.db")
    try:
        clock = focus.FocusClock(lambda: store)
        def fail(*args, **kwargs):
            raise ValueError("migration interrupted")

        with monkeypatch.context() as patch:
            patch.setattr(focus, "save_practice_anchor", fail)
            with pytest.raises(ValueError, match="migration interrupted"):
                clock.rewards()
        assert not store.db.in_transaction
        assert not store.get_meta("focus_stage")
        assert not store.get_meta("focus_growth_baseline")

        store.db.execute("BEGIN")
        store.set_meta("caller", "pending", _commit=False)
        clock.rewards()
        assert store.db.in_transaction
        store.db.rollback()
        assert not store.get_meta("caller")
        assert not store.get_meta(focus.CARRY_KEY)
        assert not store.get_meta(focus.PRACTICE_KEY)
    finally:
        store.close()


def test_aggregate_invalidation_and_profile_isolation(tmp_path):
    from learning_calendar import planner
    from learning_calendar.focus import FocusClock
    from datetime import date, timedelta

    path = tmp_path / "fixture.db"
    store = Store(path)
    other = Store(path)
    empty = Store(tmp_path / "other.db")
    today = planner.today_key()
    yesterday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
    try:
        clock = FocusClock(lambda: store)
        assert not clock.focus_days()
        uid = "a" * 32
        with store.db:
            for d, seconds in ((yesterday, 420), (today, 600)):
                store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (uid + d, d, seconds))
                store.db.execute("INSERT INTO focus_activities VALUES(?,?,?)", (uid + d, "course", 1))
        stats = clock.orchard_badges()
        assert stats["study_days"] == 1 and stats["review_days"] == 1
        p = planner.dispatch(store, "planner.read", {"day": today})
        assert p["days"][today]["sessions"] == 0
        assert p["days"][yesterday]["sessions"] == 1
        # Mutating a view returned to the client cannot modify cached SQL rows.
        p["days"][today]["seconds"] = 0
        sql = []
        store.db.set_trace_callback(sql.append)
        assert planner.dispatch(store, "planner.read", {"day": today})["days"][today]["seconds"] == 600
        assert clock.orchard_badges() == stats
        assert not any("ranked AS" in q or "WITH focus_days AS" in q for q in sql)
        store.db.execute("UPDATE focus_sessions SET seconds=120 WHERE day=?", (today,))
        assert clock.orchard_badges()["study_days"] == 0
        store.db.rollback()
        assert clock.orchard_badges()["study_days"] == 1
        with other.db:
            other.db.execute("UPDATE focus_sessions SET seconds=800 WHERE day=?", (yesterday,))
        assert clock.achievements()["total_seconds"] == 1400
        assert clock.orchard_badges()["study_days"] == 2
        assert planner.dispatch(store, "planner.read", {"day": today})["days"][yesterday]["review"] == 800
        assert not FocusClock(lambda: empty).focus_days()
        with store.db:
            store.db.execute("DELETE FROM focus_sessions")
        assert not clock.focus_days()
        assert clock.orchard_badges()["study_days"] == 0
    finally:
        other.close()
        empty.close()
        store.close()
