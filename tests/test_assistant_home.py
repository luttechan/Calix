from collections import Counter
from json import dumps

import pytest

from learning_calendar import assistant_home as home
from learning_calendar.orchard_space import SPACE_CHART, SPACE_DESTINATIONS, SPACE_LEVEL, earned_space_title
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.storage import Store


def test_collection_read_only_reveals_discovered_items(orchard):
    assert home.visit(orchard, "clone", 3, 0)["catalog"] == []
    state = home.read_home(orchard)
    state["boxes"] = 1
    state["owned"] = ["moon-mug"]
    orchard.set_meta(home.KEY, dumps(state))
    result = home.visit(orchard, "clone", 3, 0, "open")
    assert result["boxes"] == 0
    assert [item["id"] for item in result["catalog"]] == [result["new"]["id"], "moon-mug"]
    reopened = home.visit(orchard, "clone", 3, 0)
    assert reopened["new"] is None
    assert reopened["catalog"] == result["catalog"]


def test_room_layout_preview_settings_stay_separate_and_restore(orchard, tmp_path):
    record = home.read_home(orchard)
    record["owned"] = ["ribbon-lamp"]
    orchard.set_meta(home.KEY, dumps(record))
    home.visit(orchard, "clone", 1, 0, "equip", "ribbon-lamp")
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", 1, 0, "layout", {"slot": "desk", "offset": [30, 0]})
    home.visit(orchard, "clone", 1, 0, "layout", {"slot": "desk", "offset": [12, -3]})
    current = home.visit(orchard, "clone", 1, 0, "lighting", "night")
    assert (current["layout"], current["lighting"]) == ({"desk": [12, -3]}, "night")
    assert home.visit(orchard, "gana", 1, 0)["layout"] == {}
    path = tmp_path / "layout.calix"
    write_backup(path, orchard, tmp_path)
    home.visit(orchard, "clone", 1, 0, "layout_reset")
    restore_backup(read_backup(path), orchard, tmp_path)
    loaded = home.visit(orchard, "clone", 1, 0)
    assert (loaded["layout"], loaded["lighting"]) == ({"desk": [12, -3]}, "night")
    assert loaded["equipment"]["rooms"]["clone"]["desk"]["id"] == "ribbon-lamp"


def test_space_background_uses_discovered_destinations(orchard):
    legacy = home.read_home(orchard)
    del legacy["space_background"]
    orchard.set_meta(home.KEY, dumps(legacy))
    first, second = "rima-caeli", "via-cineris"
    entry_score = SPACE_DESTINATIONS[first]["points"]
    assert home.orchard_background(orchard, SPACE_LEVEL, entry_score - 1, catalog=True) == {"active": None, "chapters": ()}
    discovered = home.orchard_background(orchard, SPACE_LEVEL, entry_score, catalog=True)
    assert len(discovered["chapters"]) == 1
    assert [entry["id"] for entry in discovered["chapters"][0]["destinations"]] == [first]
    with pytest.raises(ValueError):
        home.orchard_background(orchard, SPACE_LEVEL, entry_score, change=True, item=second)
    selected = home.orchard_background(orchard, SPACE_LEVEL, entry_score, change=True, item=first)
    assert selected["active"]["id"] == first
    assert home.orchard_background(orchard, SPACE_LEVEL, entry_score) == selected
    assert home.orchard_background(orchard, SPACE_LEVEL, entry_score - 1)["active"] is None
    assert all(not room.get("space") for room in home.read_home(orchard)["rooms"].values())
    assert home.orchard_background(orchard, SPACE_LEVEL, entry_score, change=True)["active"] is None


def test_every_destination_awards_a_distinct_korean_title():
    destinations = list(SPACE_DESTINATIONS.values())
    assert len(destinations) == len({destination["epithet"] for destination in destinations}) == 30
    assert earned_space_title(SPACE_LEVEL - 1, destinations[-1]["points"]) is None
    previous = None
    for destination in destinations:
        title = destination["epithet"]
        assert all("가" <= letter <= "힣" or letter == " " for letter in title)
        assert earned_space_title(SPACE_LEVEL, destination["points"] - 0.01) == previous
        previous = {"name": title, "chapter": destination["chapter"]}
        assert earned_space_title(SPACE_LEVEL, destination["points"]) == previous


@pytest.fixture
def orchard(tmp_path, monkeypatch):
    start = "2026-12-07"
    monkeypatch.setattr(home, "today_key", lambda: start)
    store = Store(tmp_path / "orchard.sqlite")
    home.ensure_home(store)
    yield store
    store.close()


def test_each_thirty_minutes_awards_a_box_even_after_a_day_off(orchard, monkeypatch):
    with orchard.db:
        orchard.db.executemany("INSERT INTO focus_sessions VALUES (?, ?, ?)", [
            ("before-launch", "2026-12-06", 8 * 3600),
            ("first", "2026-12-07", 8 * 3600),
            ("second", "2026-12-08", 1200),
            ("third", "2026-12-09", 1800),
        ])
    monday = home.visit(orchard, "clone", 1, 1)
    assert (monday["boxes"], monday["rolls"], monday["drop_percent"]) == (32, 16, 100)
    assert home.visit(orchard, "clone", 1, 1) == monday

    monkeypatch.setattr(home, "today_key", lambda: "2026-12-09")
    wednesday = home.visit(orchard, "gana", 1, 3)
    assert (wednesday["boxes"], wednesday["rolls"]) == (33, 1)
    assert wednesday["next_roll"] == 600
    assert home.visit(orchard, "gana", 1, 3) == wednesday


def test_chest_credit_carries_across_midnight_and_preserves_legacy_items(orchard, monkeypatch):
    from learning_calendar.assistant_home import read_home

    record = read_home(orchard)
    del record["carry"]
    del record["credited_seconds"]
    record["rolls"] = 1
    record["owned"] = ["ribbon-lamp"]
    record["misses"] = 2
    record["boxes"] = 3
    orchard.set_meta(home.KEY, dumps(record))
    with orchard.db:
        orchard.db.executemany("INSERT INTO focus_sessions VALUES (?, ?, ?)", [
            ("first", "2026-12-07", 1_399), ("second", "2026-12-08", 100),
        ])
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-08")
    result = home.visit(orchard, "clone", 1, 1)
    assert (result["boxes"], result["next_roll"], result["owned"]) == (3, 1501, ["ribbon-lamp"])
    with orchard.db:
        orchard.db.execute("UPDATE focus_sessions SET seconds=1601 WHERE id='second'")
    assert home.visit(orchard, "gana", 1, 1)["boxes"] == 4
    assert home.visit(orchard, "clone", 1, 1)["boxes"] == 4


def test_backfill_and_kit_changes_preserve_box_checkpoint_across_restore(orchard, tmp_path):
    record = home.read_home(orchard)
    record.update(boxes=2, owned=["ribbon-lamp"], rolls=1)
    orchard.set_meta(home.KEY, dumps(record))
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", ("a" * 32, "2026-12-05", 8100))
    assert home.chest_status(orchard) == 6  # Two unopened plus four after subtracting fifteen paid minutes.
    assert home.read_chest_seconds(orchard) == 8100
    assert home.chest_status(orchard, "add", 7) == 13
    path = tmp_path / "chest.calix"
    write_backup(path, orchard, tmp_path)
    assert home.chest_status(orchard, "set", 0) == 0
    restore_backup(read_backup(path), orchard, tmp_path)
    assert home.chest_status(orchard, "remove", 2) == 11
    assert home.chest_status(orchard) == 11
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", ("b" * 32, "2026-12-07", 1800))
    assert home.chest_status(orchard) == 12


def test_five_minute_checkpoint_converts_to_seconds_without_reclaiming_boxes(orchard):
    orchard.set_meta(home.CHEST_SLOTS_KEY, "5")
    state = home.read_home(orchard)
    state["boxes"] = 2
    orchard.set_meta(home.KEY, dumps(state))
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", ("previous", "2026-12-06", 1700))
    early = home.visit(orchard, "clone", 1, 1)
    assert (early["boxes"], early["next_roll"]) == (2, 1600)
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", ("today", "2026-12-07", 1600))
    updated = home.visit(orchard, "gana", 1, 1)
    assert (updated["boxes"], updated["next_roll"], home.read_chest_seconds(orchard)) == (3, 1800, 3300)


def test_outfits_keep_their_collection_ids_as_furniture(orchard):
    state = home.read_home(orchard)
    state["owned"] = ["pink-bow", "cocoa-beret", "ribbon-lamp", "city-berry-glasses"]
    state["rooms"]["clone"] = {"head": "pink-bow", "desk": "ribbon-lamp"}
    state["rooms"]["gana"] = {"head": "cocoa-beret", "floor": "cocoa-beret"}
    orchard.set_meta(home.KEY, dumps(state))
    result = home.visit(orchard, "clone", 3, 0)
    assert set(result["owned"]) == set(state["owned"])
    assert result["equipment"]["rooms"]["clone"]["wall"]["id"] == "pink-bow"
    assert result["equipment"]["rooms"]["clone"]["desk"]["id"] == "ribbon-lamp"
    assert result["equipment"]["rooms"]["gana"]["floor"]["name"] == "초코송이 스툴"
    assert all(item["slot"] in home.SLOTS for item in result["catalog"])
    assert len(home.ROOM_COLLECTIONS) == 500


def test_open_all_spends_the_balance_once_and_lists_every_reward(orchard, monkeypatch):
    remaining = {"atelier-apple-blossom-pennant", "atelier-apple-blossom-rug"}
    record = home.read_home(orchard)
    record.update(boxes=5, owned=[item["id"] for item in home.CATALOG if item["id"] not in remaining])
    orchard.set_meta(home.KEY, dumps(record))
    monkeypatch.setattr(home, "randbelow", lambda bound: 0)
    monkeypatch.setattr(home.CHEST_RANDOM, "binomialvariate", lambda count, chance: 2)
    result = home.visit(orchard, "clone", 1, 0, "open_all")
    assert result["opened_count"] == 5 and result["boxes"] == 0
    assert {item["id"] for item in result["draws"]} == remaining
    assert len(result["draws"]) == 2
    assert result["points_earned"] == 3 and result["rename_tickets_earned"] == 2
    assert result["rename_tickets"] == 2 and home.chest_points(orchard) == 3
    repeat = home.visit(orchard, "clone", 1, 0, "open_all")
    assert repeat["opened_count"] == 0 and repeat["draws"] == []
    assert repeat["rename_tickets"] == 2 and home.chest_points(orchard) == 3


def test_open_all_converts_large_balances_when_collectibles_are_exhausted(orchard, monkeypatch):
    record = home.read_home(orchard)
    record.update(boxes=home.MAX_BOXES, owned=list(home.BY_ID))
    orchard.set_meta(home.KEY, dumps(record))
    rolls = []
    monkeypatch.setattr(home.CHEST_RANDOM, "binomialvariate", lambda count, chance: rolls.append((count, chance)) or 0)
    result = home.visit(orchard, "clone", 1, 0, "open_all")
    assert rolls == [(home.MAX_BOXES, .02)]
    assert result["draws"] == [] and result["boxes"] == 0
    assert result["points_earned"] == home.MAX_BOXES == home.chest_points(orchard)


def test_box_draws_are_unique_and_include_only_eligible_items(orchard, monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda bound: 0)
    record = home.read_home(orchard)
    record["boxes"] = 500
    orchard.set_meta(home.KEY, dumps(record))
    available = {item["id"] for item in home.CATALOG if item["condition"] == "start"
                 or (item["condition"], item["target"]) == ("region", "orchard")}
    for _ in available:
        result = home.visit(orchard, "clone", 1, 0, "open")
        assert result["new"]["id"] in available
    assert set(result["owned"]) == available
    assert len(result["owned"]) == len(available)
    empty = home.visit(orchard, "clone", 1, 0, "open")
    assert empty["new"] is None
    assert (empty["boxes"], empty["points_earned"], home.chest_points(orchard)) == (499 - len(available), 1, 1)
    assert len(home.CATALOG) == len(home.BY_ID) == 828
    assert len({item["name"] for item in home.CATALOG}) == 828
    assert {item["furniture"] for item in home.ROOM_FURNITURE} == set(range(50))
    assert {item["slot"] for item in home.ROOM_FURNITURE} == set(home.DECOR_SLOTS)
    new_regions = Counter(item["target"] for item in home.ROOM_FURNITURE + home.ROOM_COLLECTIONS if item["condition"] == "region")
    assert Counter(item["target"] for item in home.CATALOG if item["condition"] == "region") == {
        region: 27 + new_regions[region] for region in home.REGIONS
    }


def test_space_finds_use_destination_and_rarity_and_can_be_equipped(orchard, monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda ceiling: ceiling - 1)
    record = home.read_home(orchard)
    record["boxes"] = 5
    orchard.set_meta(home.KEY, dumps(record))
    earth = home.visit(orchard, "clone", 20, 400, "open", growth=300_000)
    assert earth["new"]["condition"] != "space"
    for room, name, tier, draw in [
        ("clone", "rima-caeli", "rare", 905), ("gana", "atrium-omnium", "transcendent", 999),
    ]:
        monkeypatch.setattr(home, "randbelow", lambda ceiling: draw if ceiling == home.DRAW_SCALE else ceiling - 1)
        moved = home.visit(orchard, room, 20, 400, "space", name, growth=300_000)
        assert not any(item["id"] == f"find-{name}" for item in moved["catalog"])
        assert list(moved["eligible_rarities"]) == list(home.RARITY_CHANCES)
        result = home.visit(orchard, room, 20, 400, "open", growth=300_000)
        relic = result["new"]
        assert (relic["id"], relic["rarity"], relic["target"]) == (f"find-{name}", tier, name)
        assert home.visit(orchard, room, 20, 400, "equip", relic["id"], growth=300_000)["equipment"]["fruit"]["trinket"] == relic
        assert home.visit(orchard, room, 20, 400, "open", growth=300_000)["new"]["id"] != relic["id"]


def test_room_equipment_is_separate_and_survives_backup(orchard, tmp_path):
    record = home.read_home(orchard)
    record["owned"] = ["ribbon-lamp", "cocoa-stove", "berry-saber", "peach-rug"]
    record["rooms"]["gana"] = {"floor": "peach-rug"}
    orchard.set_meta(home.KEY, dumps(record))
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", 1, 0, "equip", "paper-star")
    home.visit(orchard, "clone", 1, 0, "equip", "ribbon-lamp")
    home.visit(orchard, "gana", 1, 0, "equip", "cocoa-stove")
    home.visit(orchard, "gana", 1, 0, "equip", "berry-saber")
    home.visit(orchard, "gana", 1, 0, "clear", "ribbon-lamp")
    assert home.visit(orchard, "clone", 1, 0)["equipment"]["wallpapers"] == {}
    home.visit(orchard, "clone", 1, 0, "wallpaper", "pear-blossom")
    home.visit(orchard, "gana", 1, 0, "wallpaper", "blueberry-stars")
    home.visit(orchard, "clone", 4, 0, "region", "river")
    with pytest.raises(ValueError):
        home.visit(orchard, "gana", 1, 0, "wallpaper", "wrong-pattern")

    path = tmp_path / "homes.calix"
    write_backup(path, orchard, tmp_path)
    restored = Store(tmp_path / "restore.sqlite")
    try:
        restore_backup(read_backup(path), restored, tmp_path)
        gear = home.visit(restored, "clone", 1, 0)["equipment"]
        assert gear["rooms"]["clone"]["desk"]["id"] == "ribbon-lamp"
        assert gear["rooms"]["gana"]["floor"]["id"] == "cocoa-stove"
        assert gear["rooms"]["gana"]["rug"]["id"] == "peach-rug"
        assert gear["fruit"]["weapon"]["id"] == "berry-saber"
        assert gear["wallpapers"] == {"clone": "pear-blossom", "gana": "blueberry-stars"}
        assert home.visit(restored, "clone", 4, 0)["region"] == "river"
        assert home.visit(restored, "gana", 4, 0)["region"] == "orchard"
        assert home.visit(restored, "clone", 1, 0, "wallpaper", "original")["equipment"]["wallpapers"] == {
            "clone": "original", "gana": "blueberry-stars",
        }
    finally:
        restored.close()


def test_box_picks_rarity_before_items_regardless_of_group_size(monkeypatch):
    chances = Counter()
    for roll in range(home.DRAW_SCALE):
        monkeypatch.setattr(home, "randbelow", lambda ceiling: roll if ceiling == home.DRAW_SCALE else 0)
        groups = {rarity: [rarity] * count for rarity, count in
                  zip(home.RARITY_CHANCES, [12, 7, 5, 1])}
        chances[home._draw_item(groups)] += 1
    assert chances == {"common": 887, "rare": 90, "legendary": 20, "transcendent": 3}

    chances.clear()
    for roll in range(home.DRAW_SCALE):
        monkeypatch.setattr(home, "randbelow", lambda ceiling: roll if ceiling == home.DRAW_SCALE else 0)
        chances[home._draw_item({"transcendent": ["star"], "legendary": ["moon"]})] += 1
    assert chances == {None: 977, "moon": 20, "star": 3}

    monkeypatch.setattr(home, "randbelow", lambda ceiling: ceiling - 1)
    assert home._draw_item({"common": ["lamp"], "transcendent": ["carpet"]}) == "carpet"


def test_regions_unlock_at_earned_level_and_control_box_pool(orchard, monkeypatch):
    record = home.read_home(orchard)
    region_counts = Counter(item["target"] for item in home.CATALOG if item["condition"] == "region")
    record["boxes"] = region_counts["river"]
    record["owned"] = [item["id"] for item in home.CATALOG if item["condition"] != "region"]
    orchard.set_meta(home.KEY, dumps(record))
    monkeypatch.setattr(home, "randbelow", lambda ceiling: ceiling - 1)
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", 3, 0, "region", "river")
    assert home.visit(orchard, "clone", 3, 0)["region"] == "orchard"
    assert home.visit(orchard, "clone", 4, 0, "region", "river")["region"] == "river"
    assert home.visit(orchard, "gana", 4, 0)["region"] == "orchard"
    for _ in range(region_counts["river"]):
        result = home.visit(orchard, "clone", 4, 0, "open")
        assert result["new"]["target"] == "river"
    assert result["pool"] == 0
    assert "river-wish-star" in result["owned"]
    assert home.visit(orchard, "clone", 3, 0)["region"] == "orchard"
    assert home.visit(orchard, "clone", 4, 0)["region"] == "river"
    assert home.visit(orchard, "clone", 4, 0, "region", "orchard")["pool"] == region_counts["orchard"]


def test_space_progress_uses_earned_growth_and_first_departure_is_per_house(orchard):
    assert len(SPACE_DESTINATIONS) == 30
    assert len(SPACE_CHART) == 5
    points = [item["points"] for item in SPACE_DESTINATIONS.values()]
    assert points == sorted(set(points))
    entry = "rima-caeli"
    final = "atrium-omnium"
    entry_score = SPACE_DESTINATIONS[entry]["points"]
    final_score = SPACE_DESTINATIONS[final]["points"]
    home.visit(orchard, "clone", 8, 0, "region", "river")
    assert home.visit(orchard, "clone", 8, 0, growth=400_000)["space"]["chapters"] == ()
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", SPACE_LEVEL - 1, 0, "space", entry, growth=400_000)
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", SPACE_LEVEL, 0, "space", entry, growth=entry_score - 0.01)
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", SPACE_LEVEL, 0, "space", final, growth=final_score - 1)
    result = home.visit(orchard, "clone", SPACE_LEVEL, 0, "space", entry, growth=entry_score)
    assert result["region"] == "river"
    assert result["space"]["current"] == entry
    assert result["space"]["departurePending"] is True
    assert home.visit(orchard, "clone", SPACE_LEVEL, 0, growth=entry_score)["space"] == result["space"]
    done = home.visit(orchard, "clone", SPACE_LEVEL, 0, "space_departure", growth=entry_score)
    assert done["space"]["departurePending"] is False
    assert done["space"]["departureWatched"] is True
    assert done["space"]["points"] == entry_score
    assert home.visit(orchard, "clone", 20, 0, "space", final, growth=final_score)["space"]["departurePending"] is False
    assert home.visit(orchard, "gana", SPACE_LEVEL, 0, "space", entry, growth=entry_score)["space"]["departurePending"] is True
    earth = home.visit(orchard, "clone", 20, 0, "region", "river", growth=final_score)["space"]
    assert earth["current"] is None
    assert earth["departureWatched"] is True


def test_departure_completion_follows_main_assistant_while_visiting_another_house(orchard):
    def at_gana_house(main, action, destination=None):
        return home.visit(orchard, "gana", 9, 0, action, destination, growth=2600,
                          departure_assistant=main)["space"]

    assert at_gana_house("clone", "space", "rima-caeli")["departurePending"] is True
    assert at_gana_house("clone", "space_departure")["departurePending"] is False
    assert at_gana_house("gana", "read")["departurePending"] is True
    assert at_gana_house("gana", "read")["departureWatched"] is False
    rooms = home.read_home(orchard)["rooms"]
    assert rooms["clone"]["space_departed"] is True
    assert "space_departed" not in rooms["gana"]
    assert rooms["gana"]["space"] == "rima-caeli"


def test_room_name_and_ticket_are_saved_atomically(orchard, tmp_path, monkeypatch):
    assert home.visit(orchard, "clone", 1, 0, "name", "  저녁 정원  ")["name"] == "저녁 정원"
    assert home.visit(orchard, "gana", 1, 0)["name"] is None
    with pytest.raises(ValueError, match="이름 변경권"):
        home.visit(orchard, "clone", 1, 0, "name", "이른 아침")

    record = home.read_home(orchard)
    record["boxes"] = 2
    orchard.set_meta(home.KEY, dumps(record))
    monkeypatch.setattr(home, "randbelow", lambda bound: 2 if bound == 100 else 0)
    assert not home.visit(orchard, "clone", 1, 0, "open")["rename_ticket_earned"]
    monkeypatch.setattr(home, "randbelow", lambda bound: 1 if bound == 100 else 0)
    won = home.visit(orchard, "clone", 1, 0, "open")
    assert won["new"] and won["rename_ticket_earned"] and won["rename_tickets"] == 1
    assert home.visit(orchard, "clone", 1, 0, "name", "저녁 정원")["rename_tickets"] == 1

    path = tmp_path / "nook-name.calix"
    write_backup(path, orchard, tmp_path)
    changed = home.visit(orchard, "clone", 1, 0, "name", "이른 아침")
    assert (changed["name"], changed["rename_tickets"]) == ("이른 아침", 0)
    restore_backup(read_backup(path), orchard, tmp_path)
    restored = home.visit(orchard, "clone", 1, 0)
    assert (restored["name"], restored["rename_tickets"]) == ("저녁 정원", 1)
    assert "rename_tickets" not in orchard.get_meta(home.KEY)
    assert "저녁 정원" not in str(home.read_home(orchard))


def test_early_home_metadata_migrates_without_losing_decor(orchard):
    record = home.read_home(orchard)
    record["rooms"]["gana"] = {"name": "가나의 방", "lighting": "night"}
    record["rename_tickets"] = 1
    orchard.set_meta(home.KEY, dumps(record))

    assert home.visit(orchard, "gana", 1, 0)["name"] == "가나의 방"
    renamed = home.visit(orchard, "gana", 1, 0, "name", "밤의 정원")
    assert (renamed["name"], renamed["rename_tickets"], renamed["lighting"]) == ("밤의 정원", 0, "night")
    assert home.read_home(orchard)["rooms"]["gana"] == {"lighting": "night"}
def test_world_end_requires_both_milestones_and_preserves_first_sky(orchard, tmp_path):
    old = home.read_home(orchard)
    del old["world_end"]
    orchard.set_meta(home.KEY, dumps(old))
    for level, growth in [(29, 59500), (30, 59499)]:
        with pytest.raises(ValueError):
            home.visit(orchard, "clone", level, 0, "world_end", growth=growth)
    state = home.visit(orchard, "clone", 30, 0, growth=59500)["space"]
    assert state["worldEndAvailable"] and not state["worldEndCompleted"]
    assert sum(len(c["destinations"]) for c in state["chapters"]) == 30
    with pytest.raises(ValueError):
        home.orchard_background(orchard, 30, 59500, change=True, item="first-sky")
    # An existing first-light reward migrates past the two red stages.
    with pytest.raises(ValueError):
        home.visit(orchard, "clone", 30, 0, "world_end", growth=59500)
    old.pop("route_version", None)
    old.pop("route_done", None)
    old.pop("return_stops", None)
    old["world_end"] = True
    orchard.set_meta(home.KEY, dumps(old))
    route = home.visit(orchard, "clone", 30, 0)["space"]["finalRoute"]
    assert (route["done"], route["recorded"]) == (0, 4)
    completed = home.read_home(orchard)
    with pytest.raises(ValueError):
        home.visit(orchard, "gana", 30, 0, "world_end", growth=59500)
    assert home.read_home(orchard) == completed
    home.orchard_background(orchard, 30, 59500, change=True, item="first-sky")
    backup = tmp_path / "end.calix"
    write_backup(backup, orchard, tmp_path)
    orchard.set_meta(home.KEY, dumps(old))
    restore_backup(read_backup(backup), orchard, tmp_path)
    assert home.orchard_background(orchard, 1, 0)["active"]["id"] == "first-sky"
    assert home.visit(orchard, "clone", 1, 0)["space"]["worldEndCompleted"]



def _route_setup(orchard, *, done=0):
    from learning_calendar import assistant_bond, timetable_terms
    state = home.read_home(orchard)
    state.update(route_done=done, route_verified=done, world_end=done >= 4)
    room = dict(zip(("wall", "desk", "floor", "rug"), ("postcard", "ribbon-lamp", "cocoa-stove", "peach-rug")))
    finds = {v["target"]: k for k, v in home.BY_ID.items() if v["condition"] == "space"}
    state["owned"] = list(dict.fromkeys([*room.values(), *finds.values(), *home.BY_ID]))[:200]
    state["rooms"]["clone"] = room
    orchard.set_meta(home.KEY, dumps(state))
    orchard.set_meta(assistant_bond.KEY, dumps({"study_day": "", "companions": {
        "clone": {"points": 185, "day": "", "used": []}}}))
    with orchard.db:
        orchard.db.executemany("INSERT INTO checklist_tasks(id, section_id, title, category, professor, status_id) "
                               "VALUES(?, 1, ?, '', '', 4)", [(f"{i:032x}", f"학습 {i}") for i in range(85)])
    for i, op in enumerate(("configure", "add"), 1):
        name = f"2025학년도 {i}학기"
        timetable_terms.update(orchard, op, name)
        orchard.add_timetable(0, 0, "10:00", "11:00", semester=name, title="독서")
    return state


def test_all_fifty_requirements_individually_block_entry():
    from learning_calendar import route_finale as route
    assert [len(c) for c in route.STAGES] == [4, 5, 6, 7, 6, 7, 9, 6]
    optimum = {}
    for criteria in route.STAGES:
        for key, target in criteria:
            optimum[key] = max(optimum.get(key, 0), target)
    for stage, criteria in enumerate(route.STAGES):
        exact = {**optimum, **dict(criteria)}
        leg = route._entry_requirements(exact)[stage]
        assert leg["ready"] and leg["required"] == len(criteria)
        for key, target in criteria:
            legs = route._entry_requirements({**exact, key: target-1})
            assert not legs[stage]["ready"], (stage, key)
            state = {"route_done": stage, "route_verified": stage}
            with pytest.raises(ValueError):
                route.complete(state, {"legs": legs}, stage, None)
            assert state == {"route_done": stage, "route_verified": stage}


def test_legacy_partial_clear_is_not_an_entry_ticket(orchard):
    state = home.read_home(orchard)
    state.update(owned=list(home.BY_ID)[:222], route_done=2)
    state.pop("route_verified", None)
    orchard.set_meta(home.KEY, dumps(state))
    with orchard.db:
        for d in range(1, 8):
            orchard.db.execute("INSERT INTO focus_petting VALUES(?,1)", (f"2025-01-{d:02d}",))
    route = home.visit(orchard, "clone", 30, 1, growth=59500)["space"]["finalRoute"]
    assert [g["value"] for g in route["legs"][0]["goals"]] == [1, 7, 222, 1]
    assert not route["legs"][0]["ready"] and (route["done"], route["recorded"]) == (0, 2)
    for n in (0, 1, 2):
        with pytest.raises(ValueError):
            home.visit(orchard, "clone", 30, 1, "world_end", {"stage": n}, growth=59500)
    saved = home.read_home(orchard)
    assert saved["route_done"] == 2 and saved["owned"] == state["owned"]
    with pytest.raises(ValueError):
        home.orchard_background(orchard, 30, 59500, change=True, item="final-redshift")


def test_final_route_all_goals_have_an_attainable_offline_path(orchard):
    from datetime import date, timedelta

    # Manual terms and a local checklist work without a campus account or a second assistant.
    start = date(2025, 1, 1)
    def add_day(n, rest=0):
        day = (start + timedelta(days=n)).isoformat()
        with orchard.db:
            orchard.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (str(n), day, 7200))
            orchard.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", (str(n), str(n % 8)))
            orchard.db.execute("INSERT INTO focus_petting VALUES(?,1)", (day,))
            if rest:
                orchard.db.execute("INSERT INTO focus_rest VALUES(?,?)", (day, rest))

    def legs(days):
        return home.visit(orchard, "clone", 30, days, growth=59500)["space"]["finalRoute"]["legs"]

    _route_setup(orchard)
    with orchard.db:
        for n in range(250):
            add_day(n, 60 if n < 23 else 59)
    before = legs(250)
    assert [leg["ready"] for leg in before] == [True]*4 + [False, True, False, True]
    assert next(g["value"] for g in before[6]["goals"] if g["key"] == "balanced") == 23
    # Two five-minute sessions on one day count once. Rest alone cannot count.
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_rest VALUES('2025-12-30',60)")
        orchard.db.execute("INSERT INTO focus_rest VALUES('2025-12-31',60)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('a','2025-12-31',300)")
    assert not legs(250)[6]["ready"]
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES('b','2025-12-31',300)")
    assert legs(251)[6]["ready"]
    assert all(leg["ready"] for leg in legs(251))


@pytest.mark.parametrize("missing", ["lock", "key"])
def test_seed_relics_block_return_independently_and_survive_restart(orchard, missing):
    from datetime import date, timedelta
    from learning_calendar.orchard_space import SPACE_DESTINATIONS
    record = _route_setup(orchard, done=6)
    record.pop("route_relics", None)  # pre-upgrade house
    orchard.set_meta(home.KEY, dumps(record))
    def visit(action="read"):
        return home.visit(orchard, "clone", 30, 150, action,
                          {"stage": 6, "stops": list(SPACE_DESTINATIONS)[:3]},
                          growth=59500)["space"]["finalRoute"]

    with orchard.db:
        for n in range(150):
            day = (date(2025, 1, 1) + timedelta(days=n)).isoformat()
            orchard.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (str(n), day, 7200))
            orchard.db.execute("INSERT INTO focus_activities VALUES(?,?,?)",
                               (str(n), str(n % 8), int(n < 90 - (missing == "key"))))
            if n < 120 - (missing == "lock"):
                orchard.db.execute("INSERT INTO focus_petting VALUES(?,1)", (day,))
            orchard.db.execute("INSERT INTO focus_rest VALUES(?,60)", (day,))
    route = visit()
    gate = route["legs"][6]
    assert all(g["value"] >= g["target"] for g in gate["goals"])
    assert not gate["ready"]
    assert [r["id"] for r in route["relics"] if not r["owned"]] == [missing]
    with pytest.raises(ValueError):
        visit("world_end")
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_petting VALUES('2025-12-31',1)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('extra','2025-12-31',?)",
                           ((1800 if missing == "lock" else 2700) - 1,))
        orchard.db.execute("INSERT INTO focus_activities VALUES('extra','review',1)")
    assert not visit()["legs"][6]["ready"]
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES('second','2025-12-31',1)")
    assert visit()["legs"][6]["ready"]
    with orchard.db:
        orchard.db.execute("DELETE FROM focus_sessions WHERE id='second'")
    assert home.read_home(orchard)["route_relics"] == ["lock", "key"]
    assert visit("world_end")["done"] == 7
    assert visit("world_end")["done"] == 7
    assert home.read_home(orchard)["owned"] == record["owned"]


def test_return_notebook_uses_only_real_days_and_sums_split_sessions(orchard):
    from learning_calendar.route_finale import _notebook_days
    assert _notebook_days(orchard) == []
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES('a','2026-01-03',42)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('b','2026-01-03',33)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('c','2026-01-02',0)")
    assert _notebook_days(orchard) == [{"day": "2026-01-03", "seconds": 75}]
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_sessions VALUES('d','2026-01-04',3600)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('e','2026-01-05',21)")
        orchard.db.execute("INSERT INTO focus_sessions VALUES('f','2026-01-06',1800)")
    assert _notebook_days(orchard) == [
        {"day": "2026-01-03", "seconds": 75},
        {"day": "2026-01-04", "seconds": 3600},
        {"day": "2026-01-05", "seconds": 21},
    ]


def test_final_route_nothingness_needs_variety(orchard):
    from datetime import date, timedelta
    _route_setup(orchard)
    with orchard.db:
        for n in range(135):
            day = (date(2025, 1, 1) + timedelta(days=n)).isoformat()
            orchard.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (str(n), day, 7200))
            orchard.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", (str(n), str(n % 5)))
            orchard.db.execute("INSERT INTO focus_petting VALUES(?,1)", (day,))
            if n < 11:
                orchard.db.execute("INSERT INTO focus_rest VALUES(?,60)", (day,))
    def entry():
        route = home.visit(orchard, "clone", 30, 135, growth=59500)["space"]["finalRoute"]
        return [leg["ready"] for leg in route["legs"][:3]]
    assert entry() == [True, True, False]
    with orchard.db:
        orchard.db.execute("INSERT INTO focus_rest VALUES('2025-01-12',60)")
    assert entry() == [True, True, True]


def test_eight_final_stages_in_order_and_return_reward(orchard, tmp_path):
    from datetime import date, timedelta
    from learning_calendar.orchard_space import SPACE_DESTINATIONS

    record = _route_setup(orchard)
    with orchard.db:
        for n in range(300):
            day = (date(2025, 1, 1) + timedelta(days=n)).isoformat()
            orchard.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (f"{n:032x}", day, 7200))
            orchard.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", (f"{n:032x}", str(n % 8)))
            orchard.db.execute("INSERT INTO focus_petting VALUES(?,1)", (day,))
            orchard.db.execute("INSERT INTO focus_rest VALUES(?,60)", (day,))
    def finish(stage, stops=None):
        return home.visit(orchard, "clone", 30, 300, "world_end",
                          {"stage": stage, "stops": stops}, growth=59500)["space"]["finalRoute"]
    with pytest.raises(ValueError):
        finish(1)
    assert finish(0)["done"] == 1
    assert home.orchard_background(orchard, 30, 59500, change=True, item="final-redshift")["active"]["chapter"] == 5
    with pytest.raises(ValueError):
        home.orchard_background(orchard, 30, 59500, change=True, item="final-horizon")
    assert finish(1)["done"] == 2
    assert finish(2)["done"] == 3
    assert finish(3)["done"] == 4
    assert finish(4)["done"] == 5
    assert finish(5)["done"] == 6
    with pytest.raises(ValueError):
        finish(6, ["bad"] * 3)
    stops = list(SPACE_DESTINATIONS)[::10]
    assert finish(6, stops)["stops"] == stops
    assert finish(7)["done"] == finish(7)["done"] == 8
    assert home.orchard_background(orchard,30,59500,change=True,item="returned-orchard")["active"]["name"]=="돌아온 과수원"
    chapters = home.orchard_background(orchard, 30, 59500, catalog=True)["chapters"]
    assert [c["name"] for c in chapters[5:]] == ["적색종말", "창세", "귀환"]
    assert [len(c["destinations"]) for c in chapters] == [6,6,6,6,6,4,3,2]
    for c in chapters[5:]:
        for picture in c["destinations"]:
            assert home.orchard_background(orchard, 30, 59500, change=True, item=picture["id"])["active"] == picture
    home.orchard_background(orchard, 30, 59500, change=True, item="final-garden")
    backup = tmp_path / "voyage.calix"
    write_backup(backup, orchard, tmp_path)
    orchard.set_meta(home.KEY, dumps(record))
    restore_backup(read_backup(backup), orchard, tmp_path)
    restored = home.visit(orchard, "gana", 1, 0)["space"]["finalRoute"]
    assert home.orchard_background(orchard, 1, 0)["active"]["id"] == "final-garden"
    assert all(item["owned"] for item in restored["relics"])
    assert [item["seconds"] for item in restored["notebook"]] == [7200, 7200]
    assert (restored["done"],restored["stops"],restored["totalMinutes"]) == (8,stops,36000)


@pytest.mark.parametrize("version,old,new", [
    (1,0,0),(1,1,1),(1,2,4),(1,3,7),(1,4,8),
    (2,0,0),(2,1,1),(2,2,2),(2,3,4),(2,4,5),(2,5,6),(2,6,7),(2,7,8),
])
def test_final_route_migrates_each_legacy_checkpoint(orchard, version, old, new):
    from learning_calendar.orchard_space import SPACE_DESTINATIONS

    record = home.read_home(orchard)
    record.pop("route_version")
    if version == 2:
        record["route_version"] = 2
    stops = list(SPACE_DESTINATIONS)[:3] if new >= 7 else []
    record.update(route_done=old, world_end=new >= 4, return_stops=stops)
    if new == 8:
        record["space_background"] = "returned-orchard"
    orchard.set_meta(home.KEY, dumps(record))
    migrated = home.read_home(orchard)
    assert migrated["route_done"] == new
    assert migrated["return_stops"] == stops
    if new == 8:
        assert home.orchard_background(orchard, 1, 0)["active"]["id"] == "returned-orchard"


def test_each_available_tier_has_the_same_odds_in_single_and_bulk_draws(monkeypatch):
    for mask in range(16):
        groups = {key: [key] for i, key in enumerate(home.RARITY_CHANCES) if mask & (1 << i)}
        weights = home._drop_weights(groups)
        assert set(weights) == set(groups)
        expected = {k: n for k, n in home.RARITY_WEIGHTS.items() if k in groups and k != "common"}
        expected["common" if "common" in groups else None] = home.DRAW_SCALE - sum(expected.values())
        single = Counter()
        for roll in range(home.DRAW_SCALE):
            monkeypatch.setattr(home, "randbelow", lambda n: roll if n == home.DRAW_SCALE else 0)
            single[home._draw_item(groups)] += 1
        assert single == expected
        ceiling = sum(weights.values())
        bulk = Counter({None: home.DRAW_SCALE - ceiling})
        for roll in range(ceiling):
            monkeypatch.setattr(home, "randbelow", lambda n: roll if n == ceiling else 0)
            bulk[home._draw_item(groups, ceiling)] += 1
        assert bulk == single


def test_no_sprouts_left_does_not_promote_buds_to_a_guarantee(monkeypatch):
    groups = {"rare": ["flower"]}
    assert home._drop_weights(groups) == {"rare": 90}
    monkeypatch.setattr(home, "randbelow", lambda n: min(90, n - 1))
    assert home._draw_item(groups) is None
    assert home._unseal(3, [], groups, {}, None, None) == ([], 3, groups)


@pytest.mark.parametrize("kind", ["house", "name", "bond"])
def test_unreadable_progress_cannot_be_replaced_by_empty_defaults(orchard, tmp_path, kind):
    from learning_calendar import assistant_bond as bond
    record = home.read_home(orchard)
    record.update(owned=["moon-mug"], boxes=15)
    orchard.set_meta(home.KEY, dumps(record))
    key, broken = {
        "house": (home.KEY, dumps(dict(record, route_version=999))),
        "name": (home.NAMES_KEY, '{"tickets":7,'),
        "bond": (bond.KEY, '{"companions":'),
    }[kind]
    orchard.set_meta(key, broken)
    with pytest.raises(ValueError):
        if kind == "bond":
            bond.interact(orchard, "clone", "greet")
        else:
            home.visit(orchard, "clone", 3, 0, "open")
    assert orchard.get_meta(key) == broken
    assert orchard.get_meta(home.CHEST_TIME_KEY, None) is None
    if kind == "house":
        with pytest.raises(ValueError):
            home.chest_status(orchard, "set", 10)
    path = tmp_path / "previous.calix"
    path.write_bytes(b"previous backup")
    with pytest.raises(ValueError):
        write_backup(path, orchard, tmp_path)
    assert path.read_bytes() == b"previous backup"


def test_current_final_chapter_is_visible_but_not_an_unlocked_backdrop(orchard):
    visible = home.orchard_background(orchard, 30, 59500, catalog=True)
    assert visible["chapters"][-1] == {"name":"적색종말", "destinations":(), "pending":5}
    assert visible["active"] is None
    with pytest.raises(ValueError):
        home.orchard_background(orchard, 30, 59500, item="final-redshift", change=True)
