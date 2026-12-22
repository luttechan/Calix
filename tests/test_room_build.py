"""Room renovation, inventory isolation and pre-renovation save compatibility."""
import json
from copy import deepcopy

import pytest

from learning_calendar import assistant_home as home, home_fusion, home_interiors, room_build
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.storage import Store


@pytest.fixture
def db(tmp_path):
    store = Store(tmp_path / "renovation.sqlite")
    home.ensure_home(store)
    original = home.read_home(store)
    original.update(owned=["seedling", "ribbon-lamp", "peach-rug"], boxes=8, rooms={
        "clone": {"desk": "ribbon-lamp", "layout": {"desk": [1, -1]}, "wallpaper": "berry-milk"},
        "gana": {"rug": "peach-rug", "lighting": "night"},
    })
    store.set_meta(home.KEY, json.dumps(original))
    ledger = home_fusion.read(store, original["owned"])
    # Original format on disk, including an equipped frame and a stored preset.
    ledger["interior"] = dict(owned=["fern", "glass", "jade"], misses=3, presets={},
                              rooms={"clone": dict(paper="fern", structure="glass", surface="jade")})
    store.set_meta(home_fusion.KEY, json.dumps(ledger))
    yield store
    store.close()


def visit(db, action="read", item=None, assistant="clone"):
    return home.visit(db, assistant, 1, 0, action, item)


def build(db, after, before=None, assistant="clone"):
    return visit(db, "remodel", {"before": before, "after": after}, assistant)["interior"]["building"]


ROOM = dict(plan="plan-gable", window="window-moon", left="bay-books", right="bay-bench",
            sx=-37, sy=12, screen="screen-folding", zoom=14, palette="walnut", frame="glass")


def test_old_rooms_and_both_assistants(db):
    original = visit(db)
    old = original["interior"]
    assert old["until"] == 2 and old["building"]["selected"] is None
    assert len(old["building"]["owned"]) == 30 and old["building"]["total"] == 120
    assert "building" not in json.loads(db.get_meta(home_fusion.KEY))["interior"]
    assert build(db, ROOM)["selected"] == ROOM
    after = visit(db)
    assert after["interior"]["selected"] == old["selected"]
    for key in ("equipment", "owned", "boxes", "roomGrowth", "layout", "lighting"):
        assert after[key] == original[key]
    assert visit(db, assistant="gana")["interior"]["building"]["selected"] is None
    other = dict(plan="plan-tea", right="bay-door")
    build(db, other, assistant="gana")
    assert visit(db)["interior"]["building"]["selected"] == ROOM
    assert build(db, None, ROOM)["selected"] is None
    assert visit(db)["interior"] == old
    assert visit(db, assistant="gana")["interior"]["building"]["selected"] == other


def test_legacy_frame_and_preset_round_trip(db, tmp_path):
    visit(db, "save_preset", "1")
    build(db, ROOM)
    visit(db, "save_preset", "2")
    visit(db, "interior", "structure")
    state = visit(db)["interior"]
    assert "frame" not in state["building"]["selected"]
    assert state["selected"]["structure"] == "glass"
    assert visit(db, "interior", "glass")["interior"]["building"]["selected"] == ROOM
    assert visit(db, "apply_preset", "1")["interior"]["building"]["selected"] is None
    assert visit(db, "apply_preset", "2")["interior"]["building"]["selected"] == ROOM
    visit(db, "open_all")
    archive = tmp_path / "save.calix"
    snapshot = visit(db)["interior"]
    write_backup(archive, db, tmp_path)
    db.set_meta(home_fusion.KEY, "{}")
    restore_backup(read_backup(archive), db, tmp_path)
    assert visit(db)["interior"] == snapshot
    visit(db, "remove_preset", "2")
    assert not visit(db)["interior"]["building"]["presets"]
    visit(db, "save_preset", "1")
    build(db, None, ROOM)
    visit(db, "save_preset", "1")
    assert visit(db, "apply_preset", "1")["interior"]["building"]["selected"] is None


@pytest.mark.parametrize("patch", [
    {"window": "window-rose"}, {"window": "plan-gable"}, {"left": ["bay-door"]},
    {"zoom": 31}, {"width": False}, {"depth": -15}, {"reverse": 1}, {"palette": "black"},
    {"plan": "plan-manor"}, {"wall": True}, {"frame": "loft"}, {"frame": "fern"}, {"wx": 1.5},
])
def test_locked_or_invalid_parts_never_write(db, patch):
    before = db.get_meta(home_fusion.KEY)
    with pytest.raises(ValueError):
        build(db, {**ROOM, **patch})
    assert db.get_meta(home_fusion.KEY) == before


def test_draft_conflict_and_bad_backup(db):
    build(db, ROOM)
    before = db.get_meta(home_fusion.KEY)
    with pytest.raises(ValueError):
        build(db, None)
    assert db.get_meta(home_fusion.KEY) == before
    state = json.loads(before)["interior"]
    for patch in ({"count": 3}, {"owned": [room_build.STARTERS[0]]}, {"owned": [room_build.BONUS[0]]*2},
                  {"rooms": {"clone": {"plan": "plan-greenhouse"}}}, {"presets": {"gana": {"4": ROOM}}}):
        bad = deepcopy(state)
        bad["building"].update(patch)
        with pytest.raises(ValueError):
            home_interiors.validate(bad)


def test_bonus_batch_and_single_have_the_same_guarantee(db, monkeypatch):
    monkeypatch.setattr(room_build, "randbelow", lambda n: n-1)
    single = room_build.fresh()
    bulk = room_build.fresh()
    singles = [part for _ in range(13) for part in room_build.draw(single, 1)]
    assert room_build.draw(bulk, 13) == singles and single == bulk
    assert len(singles) == 4 and single["count"] == 1
    assert len(room_build.draw(single, 10**10)) == 86
    assert not room_build.draw(single, 10**10)
    assert len(set(single["owned"]).union(room_build.STARTERS)) == 120
    for i in (2, 1):
        drop = visit(db, "open")["interior"]["building"]
        assert drop["until"] == i and not drop["won"]
    loot = visit(db, "open_all")["interior"]["building"]
    assert len(loot["won"]) == 2 and len(loot["owned"]) == 32 and loot["until"] == 1
    assert set(loot["won"]).isdisjoint(room_build.STARTERS)
    assert not visit(db)["interior"]["building"]["won"]
    key = loot["won"][0]
    assert build(db, dict(plan="plan-tea", lamp=key))["selected"]["lamp"] == key
