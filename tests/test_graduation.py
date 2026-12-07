from datetime import datetime

import pytest

from learning_calendar import focus, graduation
from learning_calendar.models import KST
from learning_calendar.storage import Store


def test_ending_requires_record_and_self_confirmation_and_keeps_snapshot(tmp_path):
    path = tmp_path / "learning.db"
    store = Store(path)
    today = datetime.now(KST).date()
    settings = {"nickname": "Calix QA", "graduation_year": today.year, "graduation_month": today.month}
    assert graduation.status(store, today.year, today.month, today) is None
    store.db.execute("INSERT INTO focus_sessions VALUES (?, ?, 3600)", ("study", today.isoformat()))
    store.db.execute("INSERT INTO focus_rest VALUES (?, 400)", (today.isoformat(),))
    store.db.commit()
    assert graduation.status(store, today.year + 1, today.month, today) is None
    assert graduation.status(store, today.year, None, today) is None
    assert graduation.status(store, today.year, 2, today.replace(month=1, day=1)) is None
    assert graduation.status(store, today.year, today.month, today) == {"state": "available"}
    with pytest.raises(ValueError):
        graduation.dispatch(store, settings, "confirm", {"date": today.isoformat()})
    pending = graduation.dispatch(store, settings, "confirm", {"date": today.isoformat(), "confirmed": True})
    assert pending["snapshot"]["focus_seconds"] == 3600
    assert pending["snapshot"]["rest_seconds"] == 400
    graduation.dispatch(store, settings, "progress", {"scene": 2})
    store.close()
    store = Store(path)
    try:
        future = {**settings, "graduation_year": today.year + 1}
        assert graduation.status(store, future["graduation_year"], future["graduation_month"], today) is None
        assert graduation.status(store, today.year, today.month, today)["scene"] == 2
        with pytest.raises(ValueError, match="졸업 여부를"):
            graduation.dispatch(store, future, "progress", {"scene": graduation.SCENE_COUNT - 1, "complete": True})
        done = graduation.dispatch(store, settings, "progress", {"scene": graduation.SCENE_COUNT - 1, "complete": True})
        assert done["state"] == "completed"
        assert graduation.dispatch(store, settings, "progress", {"scene": 0}) == done
        assert done["snapshot"] == pending["snapshot"]
        assert graduation.status(store, future["graduation_year"], future["graduation_month"], today) is None
        assert graduation.status(store, today.year, None, today) is None
        assert graduation.status(store, today.year, today.month, today) == done
    finally:
        store.close()


def test_timer_persists_real_rest_separately_from_focus(tmp_path, monkeypatch):
    clock = 0
    store = Store(tmp_path / "learning.db")
    monkeypatch.setattr(focus.time, "monotonic", lambda: clock)
    timer = focus.FocusClock(lambda: store)
    try:
        timer.command({"action": "nap_start"})
        clock = 45
        timer.command({"action": "nap_end"})
        timer.command({"action": "next"})
        timer.command({"action": "start"})
        clock = 55
        timer.tick()
        timer.tick()
        rest = store.db.execute("SELECT SUM(seconds) FROM focus_rest").fetchone()[0]
        assert rest == 55
        assert store.db.execute("SELECT COUNT(*) FROM focus_sessions").fetchone()[0] == 0
    finally:
        timer.close()
        store.close()
