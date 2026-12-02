from datetime import datetime, timedelta

import pytest

from learning_calendar import focus
from learning_calendar.models import KST
from learning_calendar.storage import Store


@pytest.fixture
def clock(tmp_path, monkeypatch):
    class Time(datetime):
        actual = datetime(2026, 12, 2, 10, tzinfo=KST)

        @classmethod
        def now(cls, tz=None):
            return cls.actual.astimezone(tz)

    monkeypatch.setattr(focus, "datetime", Time)
    store = Store(tmp_path / "focus.sqlite")
    yield focus.FocusClock(lambda: store), Time, store
    store.db.close()


def test_food_only_growth_and_free_daily_points(clock, monkeypatch):
    timer, time, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 0)
    assert timer.rewards()["free"] == 1
    assert timer.feed()["grape"] is True
    with pytest.raises(ValueError):
        timer.feed()
    assert focus.FocusClock(lambda: store).rewards()["grape"] is True

    for _ in range(6):
        time.actual += timedelta(days=1)
        assert timer.rewards()["free"] == 1
        result = timer.feed()
    assert (result["tier"], result["points"], result["growth"], result["balance"]) == (1, 0, 14, 0)
    for _ in range(358):
        time.actual += timedelta(days=1)
        result = timer.feed()
    assert (result["tier"], result["points"], result["growth"], result["days"]) == (7, 0, 730, 365)


def test_focus_only_growth_review_and_spending(clock):
    timer, time, store = clock
    with store.db:
        for i in range(7):
            day = (time.actual.date() - timedelta(days=i)).isoformat()
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (str(i), day, 1200))
            store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (str(i), "Final exam", 1))
    before = timer.rewards()
    assert before["tier"] == 1 and before["fed"] == 0 and before["fire"]
    assert timer.feed()["balance"] == 14
    assert timer.feed()["balance"] == 13


def test_activity_tracks_wall_date_across_midnight(clock, monkeypatch):
    timer, time, _ = clock
    monotonic = [0.]
    monkeypatch.setattr(focus.time, "monotonic", lambda: monotonic[0])
    time.actual = datetime(2026, 12, 2, 23, 59, 50, tzinfo=KST)
    timer.command(dict(action="configure", mode="free", work=25, short=5, long=15, activity="期末試験", review=False))
    timer.command({"action": "start"})
    time.actual += timedelta(seconds=30)
    monotonic[0] += 30
    timer.command({"action": "pause"})
    assert timer.history() == [
        {"day": "2026-12-03", "title": "期末試験", "seconds": 20},
        {"day": "2026-12-02", "title": "期末試験", "seconds": 10},
    ]


def test_growth_levels_require_both_cumulative_points_and_days(clock):
    timer, time, store = clock
    assert timer.rewards()["tier"] == 0
    for index, (points, days) in enumerate(focus.FRUIT_TIERS[1:], 1):
        with store.db:
            store.db.execute("DELETE FROM focus_sessions")
            for offset in range(days):
                date = (time.actual.date() - timedelta(days=offset)).isoformat()
                daily = points // days + int(offset < points % days)
                seconds = (daily - int(offset == 0)) * 600
                store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (date, date, seconds))
        result = timer.rewards()
        assert result["days"] == days and result["growth"] == points - 1
        assert result["tier"] == index - 1
        with store.db:
            store.db.execute("UPDATE focus_sessions SET seconds=seconds+600 WHERE day=?", (time.actual.date().isoformat(),))
        result = timer.rewards()
        assert result["growth"] == points and result["tier"] == index
    assert result["days"] == 365 and result["growth"] == 730 and result["next"] is None
