import json
from collections import Counter
from copy import deepcopy
import pytest

from learning_calendar import assistant_home as home, home_fusion as craft
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.storage import Store


@pytest.fixture
def db(tmp_path):
    store = Store(tmp_path / "studio.sqlite")
    home.ensure_home(store)
    state = home.read_home(store)
    state.update(owned=["ribbon-lamp", "seedling", "peach-rug", "postcard", "paper-clock"],
                 rooms={"clone": {"desk": "ribbon-lamp", "layout": {"desk": [1, 1]}}})
    store.set_meta(home.KEY, json.dumps(state))
    yield store
    store.close()


def visit(db, op="read", data=None):
    return home.visit(db, "clone", 1, 0, op, data)


def request():
    return dict(ids=["ribbon-lamp", "seedling", "peach-rug"], theme="bakery", revision=0)


@pytest.mark.parametrize("roll,kind,loss", [(0, "success", 3), (31, "success", 3), (32, "stay", 1),
                                         (91, "stay", 1), (92, "break", 3), (99, "break", 3)])
def test_draw_is_atomic(db, monkeypatch, roll, kind, loss):
    old = visit(db)
    monkeypatch.setattr(craft, "randbelow", lambda n: roll if n == 100 else 0)
    data = visit(db, "fuse", request())
    bag = data["fusion"]
    assert bag["result"]["kind"] == kind
    assert bag["result"]["spent"] == loss
    assert data["owned"][:5] == old["owned"]
    assert old["equipment"] == data["equipment"] and old["layout"] == data["layout"]
    assert old["boxes"] == data["boxes"]
    assert bag["revision"] == 1 and bag["misses"][0] == int(kind != "success")
    if kind == "success":
        assert bag["result"]["item"] == "craft-bakery-desk"
        assert bag["stock"]["craft-bakery-desk"] == 1
        assert data["catalog"][0]["id"] == "craft-bakery-desk"
    assert sum(bag["stock"].values()) == 5 - loss + int(kind == "success")
    with pytest.raises(ValueError):
        visit(db, "fuse", request())
    fresh = visit(db)
    assert fresh["fusion"]["stock"] == bag["stock"]
    assert fresh["owned"] == data["owned"]


@pytest.mark.parametrize("bad", [None, {}, {"revision": False}, {"ids": ["seedling"] * 3},
                                 {"ids": ["seedling"]}, {"ids": [None, "x", {}]}, {"theme": "express"}])
def test_untrusted_inputs(db, bad):
    before = visit(db)
    with pytest.raises(ValueError):
        visit(db, "fuse", bad if not bad else {**request(), **bad})
    assert visit(db) == before


def test_full_set_and_repeat_materials(db, monkeypatch):
    monkeypatch.setattr(craft, "randbelow", lambda n: 0)
    entry = craft.read(db, ["seedling"])
    owned = ["seedling"]
    entry["stock"]["seedling"] = 15
    for attempt in range(5):
        result = craft.combine(entry, owned, dict(request(), ids=["seedling"] * 3))
        assert result["patternOnly"] == (attempt == 4)
    assert len(owned) == len(set(owned)) == 5
    assert sum(entry["stock"].values()) == 5
    items = {home.BY_ID[k]["slot"]: k for k in owned[1:]}
    assert home._score_room(items, Counter())["matching"] == 8
    assert len(craft.ITEMS) == len({x["name"] for x in craft.ITEMS}) == 36


@pytest.mark.parametrize("tier", [0, 1, 2])
def test_all_rolls_and_guarantees(db, tier, monkeypatch):
    keys = [item["id"] for item in home.CATALOG if item["rarity"] == craft.TIERS[tier]][:3]
    theme = craft.THEMES[tier][0]
    for misses in range(craft.RULES[tier][2]):
        rule = craft.odds(tier, misses)
        counts = Counter()
        for roll in range(100):
            monkeypatch.setattr(craft, "randbelow", lambda n: roll if n == 100 else 0)
            entry = craft.read(db, keys)
            entry["misses"][tier] = misses
            owned = keys[:]
            result = craft.combine(entry, owned, dict(request(), theme=theme, ids=keys))
            counts[result["kind"]] += 1
            if result["kind"] == "downgrade":
                assert result["spent"] == 3
                assert home.BY_ID[result["item"]]["rarity"] == craft.TIERS[tier-1]
                assert entry["stock"] == {result["item"]: 1}
            elif result["kind"] == "break":
                assert not entry["stock"]
            elif result["kind"] == "stay":
                assert entry["stock"] == dict.fromkeys(keys[1:], 1)
            assert owned[:3] == keys
            craft.validate(entry, owned)
        assert counts == Counter(success=rule["success"], stay=rule["stay"],
                                 downgrade=rule["downgrade"], **{"break": rule["breakage"]})
        assert sum(counts.values()) == 100
    assert counts["success"] == 100


def test_backup_and_restore(db, tmp_path, monkeypatch):
    monkeypatch.setattr(craft, "randbelow", lambda n: 0)
    visit(db, "fuse", request())
    visit(db, "equip", "craft-bakery-desk")
    archive = tmp_path / "house.calix"
    write_backup(archive, db, tmp_path)
    state = read_backup(archive)
    stock = deepcopy(state["orchard_fusion"])
    db.set_meta(craft.KEY, "{}")
    restore_backup(state, db, tmp_path)
    assert visit(db)["fusion"]["stock"] == stock["stock"]
    assert visit(db)["equipment"]["rooms"]["clone"]["desk"]["id"] == "craft-bakery-desk"
    del state["orchard_fusion"]
    restore_backup(state, db, tmp_path)
    assert visit(db)["fusion"]["revision"] == 0


def test_bulk_points_and_duplicates(db):
    state = home.read_home(db)
    state.update(owned=[x["id"] for x in home.CATALOG if x["condition"] != "craft"], boxes=99999)
    db.set_meta(home.KEY, json.dumps(state))
    before = visit(db)
    opened = visit(db, "open_all")
    assert opened["patterns_earned"] == 99999
    assert opened["points_earned"] == 99999 and not opened["draws"]
    assert sum(opened["fusion"]["stock"].values()) == sum(before["fusion"]["stock"].values()) + 99999
    assert visit(db)["fusion"]["stock"] == opened["fusion"]["stock"]


def test_clear_forgets_only_the_removed_offset(db):
    visit(db, "clear", "ribbon-lamp")
    assert visit(db, "equip", "seedling")["layout"] == {}


def test_preview_series_and_undo(db):
    original = home.read_home(db)
    with pytest.raises(ValueError):
        visit(db, "suggest", "shower")
    original["owned"].extend(item["id"] for item in craft.ITEMS if item["target"] == "shower")
    db.set_meta(home.KEY, json.dumps(original))
    plan = visit(db, "suggest", "shower")["suggestion"]
    assert home.read_home(db)["rooms"] == original["rooms"]
    assert plan["series"] == "shower" and len(plan["items"]) == 4
    installed = visit(db, "arrange", plan["items"])
    assert installed["roomGrowth"]["rooms"]["clone"]["percent"] == plan["percent"]
    visit(db, "arrange", {"desk": "ribbon-lamp"})
    assert home.read_home(db)["rooms"] == original["rooms"]


def test_corrupted_workshop_isolated(db):
    db.set_meta(craft.KEY, "not-json")
    assert visit(db)["fusion"] is None
    assert visit(db,"equip","seedling")["equipment"]["rooms"]["clone"]["desk"]["id"] == "seedling"
    before = home.read_home(db)
    for op in ("open", "open_ten", "open_all", "fuse"):
        with pytest.raises(ValueError):
            visit(db, op, request())
        assert home.read_home(db) == before
    assert db.get_meta(craft.KEY) == "not-json"


def test_final_set_cannot_consume_more_patterns(db):
    keys = [i["id"] for i in craft.ITEMS if i["target"] in ("post", "express")]
    entry = craft.read(db, keys)
    original = deepcopy(entry)
    with pytest.raises(ValueError):
        craft.combine(entry, keys, dict(ids=keys[:3], theme="express", revision=0))
    assert entry == original

def test_interior_pity_and_unique_pool(monkeypatch):
    from learning_calendar import home_interiors as rooms
    monkeypatch.setattr(rooms, "randbelow", lambda n: n-1)
    state = rooms.fresh()
    assert not rooms.draw(state, 4)
    assert len(rooms.draw(state, 1)) == 1
    assert len(rooms.draw(state, 10**9)) == len(rooms.POOL)-1
    assert not rooms.draw(state, 10)
    assert set(state["owned"]) == set(rooms.POOL)
    rooms.validate(state)


def test_interior_presets_and_backup(db, tmp_path, monkeypatch):
    from learning_calendar import home_interiors as rooms
    monkeypatch.setattr(rooms, "randbelow", lambda n: 0)
    with pytest.raises(ValueError):
        visit(db, "interior", "glass")
    state = home.read_home(db)
    state["boxes"] = 50
    db.set_meta(home.KEY, json.dumps(state))
    drops = visit(db, "open_all")
    assert len(drops["interior"]["won"]) == 48 and drops["patterns_earned"] == 50
    for name in ("glass", "fern", "jade"):
        visit(db, "interior", name)
    visit(db, "save_preset", "1")
    assert "paper" not in visit(db, "wallpaper", "berry-milk")["interior"]["selected"]
    visit(db, "interior", "structure")
    visit(db, "interior", "surface")
    assert not visit(db)["interior"]["selected"]
    assert home.visit(db, "gana", 1, 0)["interior"]["selected"] == {}
    restored = visit(db, "apply_preset", "1")["interior"]
    assert restored["selected"] == dict(structure="glass", paper="fern", surface="jade")
    archive = tmp_path/"room.calix"
    write_backup(archive, db, tmp_path)
    db.set_meta(craft.KEY, "{}")
    restore_backup(read_backup(archive), db, tmp_path)
    assert visit(db)["interior"] == restored
    assert visit(db, "remove_preset", "1")["interior"]["presets"] == {}

def test_existing_interiors_and_presets_carry_forward(db, monkeypatch):
    from learning_calendar import home_interiors as rooms
    original = ["loft", "glass", "study", "lodge", "fern", "peony", "tide", "linen",
                "orbit", "citrus", "snow", "honey", "walnut", "birch", "jade", "dusk", "chess", "petal"]
    assert list(map(len, rooms.PARTS.values())) == [14, 17, 17]
    assert len(rooms.POOL) == 48
    state = rooms.fresh()
    state.update(owned=original.copy(), misses=4)
    for key in ("loft", "orbit", "birch"):
        rooms.change(state, "clone", "interior", key)
    rooms.change(state, "clone", "save_preset", "1")
    selection = state["rooms"]["clone"].copy()
    ledger = craft.read(db, home.read_home(db)["owned"])
    ledger["interior"] = state
    db.set_meta(craft.KEY, json.dumps(ledger))
    assert visit(db)["interior"]["until"] == 1
    monkeypatch.setattr(rooms, "randbelow", lambda n: n-1)
    record = home.read_home(db)
    record["boxes"] = 150
    db.set_meta(home.KEY, json.dumps(record))
    data = visit(db, "open_all")["interior"]
    assert len(data["won"]) == 30 and set(data["won"]).isdisjoint(original)
    assert data["selected"] == selection == data["presets"]["1"]
    for key in data["won"]:
        assert visit(db, "interior", key)["interior"]["selected"][rooms.POOL[key]] == key
