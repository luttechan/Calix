from datetime import datetime
from json import dumps

import pytest

from learning_calendar import assistant_bond as bond
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.models import KST
from learning_calendar.storage import Store


@pytest.fixture
def orchard(tmp_path, monkeypatch):
    class Clock(datetime):
        day = 7

        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, cls.day, tzinfo=KST).astimezone(tz)

    monkeypatch.setattr(bond, "datetime", Clock)
    store = Store(tmp_path / "orchard.sqlite")
    yield store, Clock
    store.close()


def test_daily_interactions_are_independent_of_fruit_and_other_assistant(orchard):
    store, calendar = orchard
    assert bond.bond_state(store, "clone")["points"] == 0
    assert bond.interact(store, "clone", "greet")["earned"] == 2
    assert bond.interact(store, "clone", "greet")["earned"] == 0
    assert bond.interact(store, "clone", "walk")["earned"] == 3
    assert bond.interact(store, "clone", "gift", "ribbon")["favorite"] is True
    assert bond.interact(store, "clone", "gift", "chocolate")["earned"] == 0
    assert bond.bond_state(store, "clone")["points"] == 8
    assert bond.interact(store, "gana", "gift", "bookmark")["earned"] == 2
    assert bond.bond_state(store, "clone")["points"] == 8
    assert store.get_meta("focus_stage") == store.get_meta("focus_care_growth") == ""
    assert store.db.execute("SELECT COUNT(*) FROM focus_feeding").fetchone()[0] == 0

    calendar.day = 8
    assert bond.bond_state(store, "clone")["used"] == []
    assert bond.interact(store, "gana", "gift", "chocolate")["earned"] == 3
    assert bond.interact(store, "clone", "greet")["earned"] == 2
    calendar.day = 7
    assert bond.interact(store, "clone", "greet")["earned"] == 0


def test_study_bonus_claimed_once_per_day_and_rank_is_capped(orchard):
    store, _ = orchard
    assert bond.interact(store, "clone", "study")["earned"] == 0
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?, ?, ?)",
                             [("old", "2026-12-06", 1200), ("one", "2026-12-07", 319), ("two", "2026-12-07", 281)])
    assert bond.interact(store, "gana", "study")["earned"] == 4
    assert bond.interact(store, "clone", "study")["earned"] == 0

    data = bond.read_bonds(store)
    data["companions"]["clone"] = {"points": 19, "day": "", "used": []}
    store.set_meta(bond.KEY, dumps(data))
    middle = bond.interact(store, "clone", "greet")
    assert (middle["points"], middle["rank"], middle["start"], middle["next"]) == (21, 2, 20, 55)
    data["companions"]["clone"] = {"points": 184, "day": "", "used": []}
    store.set_meta(bond.KEY, dumps(data))
    last = bond.interact(store, "clone", "walk")
    assert (last["earned"], last["points"], last["rank"], last["next"]) == (1, 185, 5, None)
    assert bond.interact(store, "clone", "gift", "ribbon")["earned"] == 0


def test_bond_backup_restores_points_and_claims(orchard, tmp_path):
    store, _ = orchard
    bond.interact(store, "clone", "greet")
    bond.interact(store, "gana", "gift", "chocolate")
    path = tmp_path / "affinity.calix"
    write_backup(path, store, tmp_path)
    backup = read_backup(path)
    restored = Store(tmp_path / "restore.sqlite")
    try:
        restore_backup(backup, restored, tmp_path)
        assert bond.read_bonds(restored) == bond.read_bonds(store)
        assert bond.interact(restored, "clone", "greet")["earned"] == 0
    finally:
        restored.close()


def test_rejects_unknown_actions_and_invalid_backups(orchard):
    store, _ = orchard
    with pytest.raises(ValueError):
        bond.interact(store, "unknown", "greet")
    with pytest.raises(ValueError):
        bond.interact(store, "clone", "gift", "invalid")
    with pytest.raises(ValueError):
        bond.validate_bonds({"study_day": "", "companions": {
            "clone": {"points": 999, "day": "2026-12-07", "used": ["greet", "greet"]},
        }})
