"""Adversarial chest, pity, progression and save compatibility checks."""
import json

import pytest

from learning_calendar import assistant_home as home, home_fusion as craft
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.storage import Store


@pytest.fixture
def db(tmp_path):
    profile = Store(tmp_path / "loot.sqlite")
    home.ensure_home(profile)
    state = home.read_home(profile)
    state["boxes"] = 40
    profile.set_meta(home.KEY, json.dumps(state))
    yield profile
    profile.close()


def visit(db, action="read", payload=None):
    return home.visit(db, "clone", 20, 365, action, payload, growth=300_000)


def expected(data):
    return dict(boxes=data["boxes"], revision=data["fusion"]["revision"])


def test_ten_costs_exactly_ten_and_a_retried_click_costs_nothing(db, monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda n: 0)
    before = visit(db)
    opened = visit(db, "open_ten", expected(before))
    assert (opened["opened_count"], opened["boxes"], opened["patterns_earned"]) == (10, 30, 10)
    assert len({item["id"] for item in opened["draws"]}) == 10
    assert opened["star_until"] == craft.STAR_CAP - 10
    for action in home.OPEN_ACTIONS:
        for invalid in (expected(before), dict(expected(opened), boxes=31),
                        dict(expected(opened), revision=True), {}, 1):
            with pytest.raises(ValueError):
                visit(db, action, invalid)
    assert visit(db)["boxes"] == 30
    assert visit(db)["fusion"]["revision"] == 1
    state = home.read_home(db)
    state["boxes"] = 9
    db.set_meta(home.KEY, json.dumps(state))
    with pytest.raises(ValueError):
        visit(db, "open_ten")
    assert visit(db)["boxes"] == 9


def test_old_save_preserves_remaining_promises_and_backs_up_new_meter(db, tmp_path, monkeypatch):
    legacy = dict(stock={}, misses=[2, 2, 0], revision=46)
    db.set_meta(craft.KEY, json.dumps(legacy))
    odds = visit(db)["fusion"]["odds"]
    assert [row["cap"] - row["misses"] for row in odds] == [1, 2, 28]
    assert json.loads(db.get_meta(craft.KEY)) == legacy
    ledger = craft.read(db, [])
    ledger["star_misses"] = craft.STAR_CAP - 2
    db.set_meta(craft.KEY, json.dumps(ledger))
    monkeypatch.setattr(home, "randbelow", lambda n: 0)
    ready = visit(db, "open")
    assert ready["star_until"] == 1
    assert ready["rarity_chances"] == {"transcendent": 100}
    assert ready["points_chance"] == 0
    archive = tmp_path / "guarantee.calix"
    write_backup(archive, db, tmp_path)
    db.set_meta(craft.KEY, "{}")
    restore_backup(read_backup(archive), db, tmp_path)
    assert visit(db)["star_until"] == 1
    win = visit(db, "open", expected(ready))
    assert win["new"]["rarity"] == "transcendent"
    assert win["star_until"] == craft.STAR_CAP
    assert win["fusion"]["odds"] == odds


@pytest.mark.parametrize("first,count,won,after", [(0, 299, 0, 299), (0, 300, 1, 0), (0, 301, 1, 1),
                                                  (298, 10, 1, 8), (299, 10, 1, 9), (0, 600, 2, 0)])
def test_points_only_runs_stop_at_exact_guarantee(monkeypatch, first, count, won, after):
    # No natural pulls. Force a moon at each collection guarantee right up
    # to the exact star guarantee, for both short and very long runs.
    monkeypatch.setattr(home, "randbelow", lambda n: 90 if n == home.DRAW_SCALE else 0)
    stats = dict(start=0, bond=4, days=365, fruit=20)
    owned = [i["id"] for i in home.CATALOG if i["rarity"] in ("common", "rare")]
    groups = home._drop_groups(set(owned), stats, "orchard", None)
    assert len(groups["transcendent"]) > 2
    ledger = dict(star_misses=first)
    items, points, _ = home._unseal(count, owned, groups, stats, "orchard", None, ledger)
    assert len({i["id"] for i in items if i["rarity"] == "transcendent"}) == won
    assert len({i["id"] for i in items}) == len(items)
    assert points == count - len(items) and ledger["star_misses"] == after
    assert 0 <= ledger["item_misses"] < craft.COLLECTION_CAP


def test_only_stars_left_and_empty_area_pauses_both_counters(monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda n: n-1)
    stats = dict(start=0, bond=4, days=365, fruit=20)
    owned = [i["id"] for i in home.CATALOG if i["rarity"] != "transcendent"]
    groups = home._drop_groups(set(owned), stats, "orchard", None)
    ledger = dict(star_misses=0)
    cap = craft.COLLECTION_CAP
    assert home._unseal(cap-1, owned, groups, stats, "orchard", None, ledger)[:2] == ([], cap-1)
    assert home.chest_odds(groups, ledger)["rarity_chances"] == {"transcendent": 100}
    assert home.chest_odds(groups, ledger)["item_until"] == 1
    empty = {key: [] for key in groups}
    assert home.chest_odds(empty, ledger)["item_until"] is None
    assert home._unseal(home.MAX_BOXES, owned, empty, stats, "city", None, ledger)[1] == home.MAX_BOXES
    assert ledger == dict(star_misses=cap-1, item_misses=cap-1)
    wins, points, _ = home._unseal(1 + 2*cap, owned, groups, stats, "orchard", None, ledger)
    assert len(wins) == 3 and points == 2*cap-2
    assert ledger == dict(star_misses=0, item_misses=0)


def test_collection_odds_and_actual_tickets_match_every_subpool(monkeypatch):
    from collections import Counter
    for mask in range(1, 16):
        groups = {key: [key] for i, key in enumerate(craft.TIERS) if mask & (1 << i)}
        ledger = dict(star_misses=12, item_misses=craft.COLLECTION_CAP-1)
        view = home.chest_odds(groups, ledger)
        assert view["points_chance"] == 0
        results = Counter()
        for ticket in range(home.DRAW_SCALE):
            monkeypatch.setattr(home, "randbelow", lambda n: ticket if n == home.DRAW_SCALE else 0)
            results[home._draw_item(groups, misses=12, item_misses=ledger["item_misses"])] += 1
        assert {k: n / 10 for k, n in results.items()} == view["rarity_chances"]
        assert set(results) == set(groups)
    both = dict(star_misses=craft.STAR_CAP-1, item_misses=craft.COLLECTION_CAP-1)
    assert home.chest_odds(groups, both)["rarity_chances"] == {"transcendent": 100}


def test_collection_meter_persists_across_backup_and_resets_on_drop(db, tmp_path, monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda n: n-1)
    state = home.read_home(db)
    state["owned"] = [i["id"] for i in home.CATALOG if i["rarity"] == "common"]
    db.set_meta(home.KEY, json.dumps(state))
    data = visit(db, "open_ten")
    assert data["points_earned"] == 10 and data["item_until"] == craft.COLLECTION_CAP-10
    old = json.loads(db.get_meta(craft.KEY))
    assert old["item_misses"] == 10
    old.pop("item_misses")
    assert craft.current(craft.validate(old, state["owned"]))["item_misses"] == 0
    for n in (None, -1, True, 0.5, 24):
        with pytest.raises(ValueError):
            craft.validate(dict(old, item_misses=n), state["owned"])
    archive = tmp_path / "collection.calix"
    write_backup(archive, db, tmp_path)
    db.set_meta(craft.KEY, json.dumps(old))
    restore_backup(read_backup(archive), db, tmp_path)
    assert visit(db)["item_until"] == craft.COLLECTION_CAP-10
    monkeypatch.setattr(home, "randbelow", lambda n: 0)
    assert visit(db, "open")["item_until"] == craft.COLLECTION_CAP


def test_batch_equals_single_chests_with_crossing_guarantees(monkeypatch):
    from random import Random
    def scenario(batches):
        monkeypatch.setattr(home, "randbelow", Random(33).randrange)
        stats = dict(start=0, bond=4, days=365, fruit=20)
        owned = [i["id"] for i in home.CATALOG if i["rarity"] == "common"]
        groups = home._drop_groups(set(owned), stats, "orchard", None)
        ledger = dict(star_misses=craft.STAR_CAP-4, item_misses=craft.COLLECTION_CAP-4)
        hits, points = [], 0
        for n in batches:
            items, amount, groups = home._unseal(n, owned, groups, stats, "orchard", None, ledger)
            hits.extend(i["id"] for i in items)
            points += amount
        return hits, ledger, points, home.chest_odds(groups, ledger)
    assert scenario([1500]) == scenario([10]*150) == scenario([1]*1500)


def test_pauses_when_ineligible_and_resumes_without_free_roll(monkeypatch):
    stats = dict(start=0, bond=4, days=365, fruit=20)
    owned = [i["id"] for i in home.CATALOG if i["rarity"] == "transcendent"]
    ledger = dict(star_misses=499)
    groups = home._drop_groups(set(owned), stats, "city", None)
    assert home.chest_odds(groups, ledger)["star_until"] is None
    monkeypatch.setattr(home, "randbelow", lambda n: 0)
    home._unseal(10, owned, groups, stats, "city", None, ledger)
    assert ledger["star_misses"] == 499
    owned.remove("star-compass")
    groups = home._drop_groups(set(owned), stats, "city", None)
    prizes, _, _ = home._unseal(1, owned, groups, stats, "city", None, ledger)
    assert prizes[0]["id"] == "star-compass" and ledger["star_misses"] == 0


def test_earlier_rarity_not_blocked_and_local_collectible_has_priority():
    groups = home._drop_groups(set(), dict(start=0, bond=5, days=365, fruit=20), "orchard",
                               home.SPACE_DESTINATIONS["corona-polaris"])
    assert {i["id"] for i in groups["legendary"]} == {"find-corona-polaris"}
    assert len(groups["rare"]) == 4 and all(i["condition"] == "space" for i in groups["rare"])
    assert sum(home._drop_weights(groups).values()) == home.DRAW_SCALE


def test_demotion_prefers_known_matching_slot_and_never_damages_furnishings(db, monkeypatch):
    house = home.read_home(db)
    house.update(owned=["seedling", "peach-rug", "tiny-aquarium"],
                 rooms={"clone": {"desk": "tiny-aquarium"}})
    db.set_meta(home.KEY, json.dumps(house))
    ledger = craft.read(db, house["owned"])
    ledger["stock"] = {"tiny-aquarium": 3}
    db.set_meta(craft.KEY, json.dumps(ledger))
    monkeypatch.setattr(craft, "randbelow", lambda n: 80 if n == 100 else 0)
    result = visit(db, "fuse", dict(ids=["tiny-aquarium"] * 3, theme="reef", revision=0))
    assert result["fusion"]["result"] == dict(kind="downgrade", spent=3, item="seedling", patternOnly=True)
    assert result["fusion"]["stock"] == {"seedling": 1}
    assert result["equipment"]["rooms"]["clone"]["desk"]["id"] == "tiny-aquarium"
    assert result["owned"] == house["owned"]


def test_downgrade_does_not_unlock_unearned_sets_or_locked_areas(db, monkeypatch):
    owned = ["time-mirror"]
    ledger = craft.read(db, owned)
    ledger["stock"]["time-mirror"] = 3
    monkeypatch.setattr(craft, "randbelow", lambda n: 82 if n == 100 else 0)
    roll = craft.combine(ledger, owned, dict(ids=["time-mirror"] * 3, theme="moonmill", revision=0))
    assert roll["kind"] == "downgrade"
    item = home.BY_ID[roll["item"]]
    assert item["rarity"] == "rare"
    assert (item["condition"], item["target"]) == ("region", home.START_REGION)
    assert ledger["stock"] == {roll["item"]: 1}


def test_first_lighting_response_is_current(db):
    light = next(k for k in home.LIGHTING if k != "day")
    assert visit(db, "lighting", light)["lighting"] == visit(db)["lighting"] == light


def test_new_sets_are_reachable_and_every_gear_slot_can_be_worn(db):
    assert len(home.REGIONAL_GEAR) == 12
    all_ids = [item["id"] for item in home.REGIONAL_GEAR]
    house = home.read_home(db)
    house["owned"] = all_ids
    db.set_meta(home.KEY, json.dumps(house))
    for region in home.REGIONS:
        here = [i for i in home.REGIONAL_GEAR if i["target"] == region]
        assert {i["slot"] for i in here} == {"weapon", "trinket"}
        eligible = home._drop_groups(set(), dict(start=0, bond=5, days=365, fruit=20), region, None)
        for item in here:
            assert item in eligible[item["rarity"]]
            assert visit(db, "equip", item["id"])["equipment"]["fruit"][item["slot"]] == item
    series = visit(db)["fusion"]["sets"]
    for tier, themes in enumerate(craft.THEMES):
        assert [r["theme"] for r in series if r["tier"] == tier] == list(themes)
        for theme in themes:
            assert {x["slot"] for x in craft.ITEMS if x["target"] == theme} == set(home.DECOR_SLOTS)


def test_adjusted_rates_and_guarantee_boundaries():
    assert home.RARITY_CHANCES == {"common": 88.7, "rare": 9, "legendary": 2, "transcendent": 0.3}
    assert (craft.STAR_CAP, craft.COLLECTION_CAP) == (300, 16)
    assert craft.STAR_CAP <= craft.V2_STAR_LIMIT and craft.COLLECTION_CAP <= craft.V2_COLLECTION_LIMIT
    expected = [(32, 60, 0, 8, 8), (16, 64, 12, 8, 14), (7, 65, 18, 10, 28)]
    for tier, (success, stay, down, broken, cap) in enumerate(expected):
        assert cap <= craft.V2_CAPS[tier]
        assert craft.odds(tier, cap - 2) == dict(success=success, stay=stay, downgrade=down,
                                                breakage=broken, misses=cap - 2, cap=cap)
        assert craft.odds(tier, cap - 1)["success"] == 100


@pytest.mark.parametrize("misses", [299, 300, 499])
def test_pre_balance_progress_survives_restore_and_grants_once(db, tmp_path, monkeypatch, misses):
    # Old saves can exceed the new caps. The recorded counters stay intact
    # until the player actually opens a qualifying box or uses the workshop.
    state = home.read_home(db)
    state["owned"] = [i["id"] for i in home.CATALOG if i["rarity"] == "common"] + ["time-mirror"]
    db.set_meta(home.KEY, json.dumps(state))
    ledger = dict(version=2, stock={"time-mirror": 6}, revision=92, misses=[7, 15, 39],
                  star_misses=misses, item_misses=23)
    db.set_meta(craft.KEY, json.dumps(ledger))
    path = tmp_path / "pre-balance.calix"
    write_backup(path, db, tmp_path)
    restore_backup(read_backup(path), db, tmp_path)
    ready = visit(db)
    assert ready["item_until"] == ready["star_until"] == 1
    assert ready["rarity_chances"] == {"transcendent": 100}
    assert ready["star_misses"] == ready["star_cap"] - 1
    assert all(r["success"] == 100 and r["cap"] - r["misses"] == 1 for r in ready["fusion"]["odds"])
    assert json.loads(db.get_meta(craft.KEY)) == ledger
    monkeypatch.setattr(home, "randbelow", lambda n: 0)
    first = visit(db, "open", expected(ready))
    assert first["new"]["rarity"] == "transcendent"
    assert first["star_until"] == 300 and first["item_until"] == 16
    assert first["boxes"] == ready["boxes"] - 1
    monkeypatch.setattr(craft, "randbelow", lambda n: n - 1)
    data = dict(ids=["time-mirror"] * 3, theme="weather", revision=first["fusion"]["revision"])
    fused = visit(db, "fuse", data)
    assert fused["fusion"]["result"]["kind"] == "success"
    assert fused["fusion"]["odds"][2]["success"] == 7
    assert json.loads(db.get_meta(craft.KEY))["misses"] == [7, 15, 0]
    assert set(state["owned"]).issubset(fused["owned"])
    with pytest.raises(ValueError):
        visit(db, "fuse", data)
    assert visit(db)["fusion"]["stock"] == fused["fusion"]["stock"]


def test_points_streak_without_star_gets_an_item_on_16th_box(monkeypatch):
    monkeypatch.setattr(home, "randbelow", lambda n: n - 1)
    stats = dict(start=0, bond=4, days=365, fruit=20)
    owned = [i["id"] for i in home.CATALOG if i["rarity"] in ("common", "transcendent")]
    groups = home._drop_groups(set(owned), stats, "orchard", None)
    ledger = dict(star_misses=450, item_misses=0)
    items, points, groups = home._unseal(15, owned, groups, stats, "orchard", None, ledger)
    assert not items and points == 15
    assert home.chest_odds(groups, ledger)["item_until"] == 1
    assert home.chest_odds(groups, ledger)["star_until"] is None
    items, points, groups = home._unseal(1, owned, groups, stats, "orchard", None, ledger)
    assert len(items) == 1 and points == 0
    assert ledger == dict(star_misses=450, item_misses=0)
