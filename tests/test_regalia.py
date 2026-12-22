import json
from datetime import date, timedelta

import pytest

from learning_calendar import assistant_home as home, focus, home_memories, regalia, route_finale
from learning_calendar.orchard_space import SPACE_DESTINATIONS
from learning_calendar.storage import Store


@pytest.fixture
def account(tmp_path):
    db = Store(tmp_path / "wardrobe.sqlite")
    try:
        yield db, focus.FocusClock(lambda: db)
    finally:
        db.db.close()


def test_collector_keeps_first_edition_credit_by_id(account):
    store, clock = account
    house = home.read_home(store)
    assert len(home.ORIGINAL_COLLECTION) == 804
    house["owned"] = sorted(home.ORIGINAL_COLLECTION)
    store.set_meta(home.KEY, json.dumps(house))
    result = regalia.progress(clock)
    assert result["originalCollection"] == result["collection"] == 804
    assert result["collectionSize"] == 828
    house["owned"][-1] = "gear-carrot"
    store.set_meta(home.KEY, json.dumps(house))
    result = regalia.progress(clock)
    assert result["collection"] == 804 and not result["originalCollection"]


def test_empty_and_legacy_profile(account):
    store, clock = account
    result = regalia.progress(clock)
    assert result["level"] == 1 and result["regions"] == ["orchard"]
    assert result["route"] == 0 and not result["destinations"]
    assert not result["memories"] and not result["grape"]
    store.set_meta("focus_admin_tier", "29")
    assert regalia.progress(clock)["level"] == 1
    store.set_meta("focus_grape", "1")
    assert regalia.progress(clock)["grape"]


def test_retroactive_days_and_combinations(account):
    store, clock = account
    with store.db:
        for n in range(730):
            day = (date(2024, 1, 1) + timedelta(days=n)).isoformat()
            key = f"{n:032x}"
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (key, day, 25200))
            store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (key, "연습", int(n < 365)))
            store.db.execute("INSERT INTO focus_petting VALUES (?,1)", (day,))
            store.db.execute("INSERT INTO focus_feeding VALUES (?,1,0)", (day,))
    store.set_meta("focus_stage", "29")
    first = regalia.progress(clock)
    assert first["shared_days"] == first["hyper_days"] == 730
    assert first["review_days"] == 365 and first["focused_seconds"] == 5110 * 3600
    assert first == regalia.progress(clock)
    assert store.db.execute("SELECT COUNT(*) FROM focus_sessions").fetchone()[0] == 730


@pytest.mark.parametrize("done", range(9))
def test_each_final_stage_and_region(account, done):
    store, clock = account
    store.set_meta("focus_stage", "29")
    record = home.read_home(store)
    record.update(route_done=done, world_end=done > route_finale.BIG_BANG_STAGE,
                  return_stops=list(SPACE_DESTINATIONS)[:3] if done > route_finale.RETURN_SIGNAL_STAGE else [],
                  owned=list(home.BY_ID))
    store.set_meta(home.KEY, json.dumps(record))
    page = home_memories._empty()
    page["spring"] = {"start": "2025-01-01", "stop": next(iter(SPACE_DESTINATIONS)), "done": 1}
    page["earned"] = ["stamp"]
    store.set_meta(home_memories.KEY, json.dumps({"clone": page, "gana": home_memories._empty()}))
    saved = store.get_meta(home.KEY)
    result = regalia.progress(clock)
    assert result["route"] == done and result["routeLength"] == 8
    assert result["regions"] == list(home.REGIONS)
    assert result["afterword"] == int(done == 8)
    assert result["relics"] == (["lock", "key"] if done > 6 else [])
    assert result["finds"] == 30 and result["craft"] == 36
    if done:
        assert [row["id"] for row in result["destinations"]] == list(SPACE_DESTINATIONS)
    assert store.get_meta(home.KEY) == saved


def test_merged_souvenirs_and_corrupt_optional_data(account):
    store, clock = account
    drawer = {name: home_memories._empty() for name in ("clone", "gana")}
    drawer["clone"]["earned"] = ["cup"]
    drawer["gana"]["earned"] = ["cup", "umbrella"]
    store.set_meta(home_memories.KEY, json.dumps(drawer))
    store.set_meta("orchard_fusion", "{")
    result = regalia.progress(clock)
    assert result["memories"] == ["cup", "umbrella"]
    assert not any(result["interiors"].values())
    assert store.get_meta("orchard_fusion") == "{"
