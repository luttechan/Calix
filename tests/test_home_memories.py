import json

import pytest

from learning_calendar import assistant_bond as bond, assistant_home as home, home_memories as memories
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.storage import Store


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-07")
    store = Store(tmp_path / "orchard.sqlite")
    home.ensure_home(store)
    yield store
    store.close()


def insert_day(db, day, seconds=600, *, review=False):
    with db.db:
        key = "d" * 32 + day
        db.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", (key, day, seconds))
        db.db.execute("INSERT INTO focus_activities VALUES (?, ?, ?)", (key, "수학", int(review)))


def visit(db, action="read", item=None, *, actor="clone", days=0):
    return home.visit(db, actor, 1, days, action, item)["memories"]


def released(drawer):
    return [slot["id"] for slot in drawer["tray"] if slot.get("id")]


def finish_voyage(db):
    state = home.read_home(db)
    state.update(world_end=True, route_done=8, return_stops=["rima-caeli", "via-cineris", "atrium-omnium"])
    db.set_meta(home.KEY, json.dumps(state))


def test_retroactive_without_inflating_economy(db):
    for day in ("01", "02", "04"):
        insert_day(db, "2026-12-"+day, review=True)
    session = home.visit(db, "clone", 1, 3)
    assert session["boxes"] == 1
    assert session["memories"]["firstDay"] == "2026-12-01"
    assert released(session["memories"]) == ["pencil", "cup", "umbrella", "fish"]
    assert "chalice" not in json.dumps(session["memories"])
    before = db.get_meta(home.KEY)
    assert visit(db, "read_page", "cup", days=3)["seen"] == ["cup"]
    assert visit(db, "read_page", "cup", days=3)["seen"] == ["cup"]
    assert visit(db, "pin", "umbrella", days=3)["pin"] == "umbrella"
    assert db.get_meta(home.KEY) == before
    assert visit(db, "pin", None, days=3)["pin"] is None
    assert "umbrella" in released(visit(db, days=0))


def test_split_by_assistant_and_held_at_max_affinity(db):
    db.set_meta(bond.KEY, json.dumps({"study_day": "", "companions": {
        "gana": {"points": bond.RANKS[-1], "day": "", "used": []}}}))
    assert "camera" in released(visit(db, actor="gana"))
    assert "blossom" not in released(visit(db))
    visit(db, "pin", "blossom", actor="gana")
    assert visit(db)["pin"] is None
    assert visit(db, actor="gana")["pin"] == "blossom"
    with pytest.raises(ValueError):
        visit(db, "pin", "blossom")


@pytest.mark.parametrize(("action", "item"), [
    ("pin", "chalice"), ("read_page", "blossom"), ("read_page", "pencil"),
    ("spring", {"chapter": 0}), ("apply_preset", "1"), ("remove_preset", "4"),
    ("save_preset", ["1"]), ("pin", {"field": "fake"}),
])
def test_reject_invalid_changes(db, action, item):
    visit(db)
    before = [db.get_meta(k) for k in (home.KEY, memories.KEY)]
    with pytest.raises(ValueError):
        visit(db, action, item)
    assert before == [db.get_meta(k) for k in (home.KEY, memories.KEY)]


def test_save_and_load_exact_furniture_without_moving_or_changing_gear(db, tmp_path):
    state = home.read_home(db)
    state.update(owned=["ribbon-lamp", "berry-saber"], fruit={"weapon":"berry-saber"})
    db.set_meta(home.KEY, json.dumps(state))
    visit(db, "equip", "ribbon-lamp")
    visit(db, "layout", {"slot":"desk", "offset":[-8, 9]})
    visit(db, "lighting", "dusk")
    visit(db, "wallpaper", "pear-blossom")
    visit(db, "pin", "pencil")
    preset = visit(db, "save_preset", "1")["presets"]["1"]
    visit(db, "clear", "ribbon-lamp")
    visit(db, "lighting", "night")
    visit(db, "layout_reset")
    home.visit(db, "clone", 8, 0, "region", "city")
    assert not visit(db, actor="gana")["presets"]
    assert visit(db, "apply_preset", "1")["current"] == preset
    now = home.read_home(db)
    assert now["fruit"] == state["fruit"]
    assert now["rooms"]["clone"]["region"] == "city"
    assert now["rooms"]["clone"]["layout"] == {"desk":[-8, 9]}
    assert home.visit(db, "clone", 8, 0)["roomGrowth"]["percent"] == 2
    archive = tmp_path / "album.calix"
    write_backup(archive, db, tmp_path)
    visit(db, "remove_preset", "1")
    visit(db, "pin", None)
    restore_backup(read_backup(archive), db, tmp_path)
    restored = visit(db)
    assert restored["presets"] == {"1":preset} and restored["pin"] == "pencil"
    now["owned"].remove("ribbon-lamp")
    now["rooms"] = {}
    db.set_meta(home.KEY, json.dumps(now))
    with pytest.raises(ValueError):
        visit(db, "apply_preset", "1")
    assert "ribbon-lamp" not in home.read_home(db)["owned"]


def test_spring_uses_actual_stops_and_kst_days_idempotently(db, monkeypatch, tmp_path):
    finish_voyage(db)
    before = home.read_home(db)
    insert_day(db, "2026-12-06")
    assert visit(db)["spring"]["done"] == 0
    for payload in [{"chapter":True}, {"chapter":2}, {"chapter":0, "stop":"illegal"}, {}]:
        with pytest.raises(ValueError):
            visit(db, "spring", payload)
    stamp = {"chapter":0, "stop":"via-cineris"}
    ep = visit(db, "spring", stamp)
    assert ep["spring"]["days"] == 0 and "stamp" in released(ep)
    assert ep == visit(db, "spring", {"chapter":0,"stop":"rima-caeli"})
    assert visit(db, actor="gana")["spring"]["done"] == 0
    next_page = {"chapter":1}
    with pytest.raises(ValueError):
        visit(db, "spring", next_page)
    insert_day(db, "2026-12-07", 600)
    assert "negative" in released(visit(db, "spring", next_page))
    insert_day(db, "2026-12-08", 599)
    insert_day(db, "2026-12-10", 1200)
    insert_day(db, "2026-12-15", 600)
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-14")
    assert visit(db)["spring"]["days"] == 2
    with pytest.raises(ValueError):
        visit(db, "spring", {"chapter":2})
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-15")
    end = visit(db, "spring", {"chapter":2})
    assert end["spring"]["done"] == 3 and "frame" in released(end)
    assert visit(db, "spring", {"chapter":2}) == end
    assert home.read_home(db)["route_done"] == before["route_done"]
    assert home.read_home(db)["return_stops"] == before["return_stops"]
    archive = tmp_path / "spring.calix"
    write_backup(archive, db, tmp_path)
    db.set_meta(memories.KEY, "{}")
    restore_backup(read_backup(archive), db, tmp_path)
    assert visit(db) == end


def test_damaged_optional_state_does_not_reset_the_house(db):
    old = home.read_home(db)
    old.update(owned=["ribbon-lamp"], rooms={"clone":{"desk":"ribbon-lamp"}}, boxes=123)
    db.set_meta(home.KEY, json.dumps(old))
    db.set_meta(memories.KEY, '{"clone":{"presets": 1}}')
    assert visit(db)["current"]["items"] == {"desk":"ribbon-lamp"}
    assert home.read_home(db)["boxes"] == 123
    with pytest.raises(ValueError):
        memories.validate({"clone":{"pin":"secret"}})


def test_farewell_keeps_the_original_pin_across_replay_and_room_changes(db):
    state = home.read_home(db)
    state.update(owned=list(home.BY_ID)[:100], route_done=1, route_verified=1)
    from datetime import date, timedelta
    with db.db:
        for n in range(65):
            day = (date(2025, 1, 1) + timedelta(days=n)).isoformat()
            db.db.execute("INSERT INTO focus_petting VALUES(?,1)", (day,))
            insert_day(db, day, review=True)
            db.db.execute("INSERT INTO checklist_tasks(id,section_id,title,status_id) VALUES(?,1,'과제',4)", (f"{n:032x}",))
    db.set_meta(home.KEY, json.dumps(state))
    visit(db, "pin", "umbrella", days=135)
    sent = home.visit(db, "clone", 30, 135, "world_end", {"stage":1}, growth=59500)
    assert sent["space"]["finalRoute"]["bookmark"] == "umbrella"
    assert sent["memories"]["pressed"] == "umbrella"
    arranged = visit(db, "pin", "pencil")
    assert arranged["pin"] == "pencil"
    assert arranged["pressed"] == "umbrella"
    replay = home.visit(db, "clone", 30, 135, "world_end", {"stage":1}, growth=59500)
    assert replay["space"]["finalRoute"]["bookmark"] == "umbrella"
    assert replay["memories"]["pin"] == "pencil"
    replay2 = home.visit(db, "gana", 30, 135, "world_end", {"stage":1}, growth=59500)
    assert replay2["memories"]["pressed"] is None
    assert "journal" in released(replay2["memories"])


def test_claiming_souvenirs_and_restoring_layout_never_reissues_spent_boxes(db):
    insert_day(db, "2026-12-01", 17 * home.ROLL_SECONDS + 14)
    opened = home.visit(db, "clone", 1, 1, "open_all")
    assert len(opened["draws"]) + opened["points_earned"] == opened["opened_count"] == 17
    assert not opened["boxes"]
    for _ in range(3):
        visit(db, "read_page", "cup", days=1)
        visit(db, "pin", "cup", days=1)
        visit(db, "save_preset", "1", days=1)
        visit(db, "apply_preset", "1", days=1)
        retry = home.visit(db, "clone", 1, 1, "open_all")
        assert retry["owned"] == opened["owned"]
        assert retry["opened_count"] == retry["boxes"] == 0
        assert retry["next_roll"] == opened["next_roll"]
        assert retry["rename_tickets"] == opened["rename_tickets"]
        assert home.chest_points(db) == opened["points_earned"]


def test_one_damaged_drawer_spares_the_other_companion(db):
    visit(db, "pin", "pencil", actor="gana")
    state = memories.read(db)
    state["clone"] = {"bad": True}
    db.set_meta(memories.KEY, json.dumps(state))
    assert visit(db)["pin"] is None
    assert visit(db, actor="gana")["pin"] == "pencil"
    visit(db, "pin", None, actor="gana")
    assert json.loads(db.get_meta(memories.KEY))["clone"] == {"bad": True}
    with pytest.raises(ValueError):
        visit(db, "pin", "pencil")


def test_pre_drawer_saves_keep_the_postmark_when_changing_the_display(db):
    finish_voyage(db)
    insert_day(db, "2026-12-07")
    assert visit(db, "pin", "cup", days=1)["pressed"] is None
    assert visit(db, "spring", {"chapter": 0, "stop": "rima-caeli"})["pressed"] == "cup"
    visit(db, "pin", "pencil")
    assert visit(db, "spring", {"chapter": 1})["pressed"] == "cup"
    assert visit(db, actor="gana")["pressed"] is None


def test_postmark_date_is_permanent_and_cannot_be_advanced_by_replay(db, monkeypatch):
    finish_voyage(db)
    initial = visit(db, "spring", {"chapter":0,"stop":"via-cineris"})
    assert [p["id"] for p in initial["spring"]["places"]] == initial["spring"]["stops"]
    assert not initial["spring"]["photo"]
    insert_day(db, "2026-12-07", 300)
    db.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", ("1"*32, "2026-12-07", 300))
    db.db.commit()
    assert visit(db, "spring", {"chapter":1})["spring"]["days"] == 1
    insert_day(db, "2026-12-08")
    insert_day(db, "2026-12-14")
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-14")
    assert visit(db, "spring", {"chapter":2})["spring"]["photo"] == "2026-12-14"
    monkeypatch.setattr(home, "today_key", lambda: "2027-03-01")
    assert visit(db, "spring", {"chapter":2})["spring"]["photo"] == "2026-12-14"
    assert visit(db, actor="gana")["spring"]["done"] == 0
