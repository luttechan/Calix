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
    assert len(home.CATALOG) == len(home.BY_ID) == 780
    assert len({item["name"] for item in home.CATALOG}) == 780
    assert {item["furniture"] for item in home.ROOM_FURNITURE} == set(range(50))
    assert {item["slot"] for item in home.ROOM_FURNITURE} == set(home.DECOR_SLOTS)
    new_regions = Counter(item["target"] for item in home.ROOM_FURNITURE + home.ROOM_COLLECTIONS if item["condition"] == "region")
    assert Counter(item["target"] for item in home.CATALOG if item["condition"] == "region") == {
        region: 25 + new_regions[region] for region in home.REGIONS
    }


def test_space_finds_use_destination_and_rarity_and_can_be_equipped(orchard, monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda ceiling: ceiling - 1)
    record = home.read_home(orchard)
    record["boxes"] = 5
    orchard.set_meta(home.KEY, dumps(record))
    earth = home.visit(orchard, "clone", 20, 400, "open", growth=300_000)
    assert earth["new"]["condition"] != "space"
    for room, name, tier, draw in [
        ("clone", "rima-caeli", "rare", 61), ("gana", "atrium-omnium", "transcendent", 99),
    ]:
        monkeypatch.setattr(home, "randbelow", lambda ceiling: draw if ceiling == 100 else ceiling - 1)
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
    for roll in range(100):
        monkeypatch.setattr(home, "randbelow", lambda ceiling: roll if ceiling == 100 else 0)
        groups = {rarity: [rarity] * count for rarity, count in
                  zip(home.RARITY_CHANCES, [12, 7, 5, 1])}
        chances[home._draw_item(groups)] += 1
    assert chances == {"common": 60, "rare": 30, "legendary": 9, "transcendent": 1}

    chances.clear()
    for roll in range(100):
        monkeypatch.setattr(home, "randbelow", lambda ceiling: roll if ceiling == 100 else 0)
        chances[home._draw_item({"transcendent": ["star"], "legendary": ["moon"]})] += 1
    assert chances == {None: 90, "moon": 9, "star": 1}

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
