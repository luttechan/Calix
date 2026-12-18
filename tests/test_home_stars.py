"""Regional study, upgrades and stage migration on disposable personal databases."""
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace
import json

import pytest

from learning_calendar import assistant_home as home, focus, home_stars as stars, star_catalog as cat
from learning_calendar import local_backup, planner, practice
from learning_calendar.models import KST
from learning_calendar.route_finale import STAGES
from learning_calendar.storage import Store


@pytest.fixture
def db():
    store = Store(":memory:")
    home.ensure_home(store)
    try:
        yield store
    finally:
        store.close()


@pytest.fixture
def clock(db, monkeypatch):
    origin = datetime(2026, 12, 14, 23, 50, tzinfo=KST)
    mono = [0]

    class Time(datetime):
        @classmethod
        def now(cls, tz=None):
            return (origin + timedelta(seconds=mono[0])).astimezone(tz)

    monkeypatch.setattr(focus, "datetime", Time)
    monkeypatch.setattr(focus, "time", SimpleNamespace(monotonic=lambda: mono[0]))
    timer = focus.FocusClock(lambda: db)

    def advance(seconds, *, review=None):
        while seconds > 0:
            interval = min(seconds, 4 if review else 60)
            mono[0] += interval
            if review:
                timer.observe_anki(review)
            timer.tick()
            seconds -= interval
    return timer, advance


def own(db, *keys, equip=False):
    room = home.read_home(db)
    room["owned"] = list(keys)
    if equip:
        for key in keys:
            slot = home.BY_ID[key]["slot"]
            if slot in home.FRUIT_SLOTS:
                room["fruit"][slot] = key
            else:
                room["rooms"].setdefault("clone", {})[slot] = key
    db.set_meta(home.KEY, json.dumps(room))
    return room


def visit(db, action="read", **data):
    return home.visit(db, "clone", 8, 5, action, data or None)


def begin(clock, mode="free", work=45):
    clock.command(dict(action="begin", mode=mode, work=work, short=5, long=15))


def rolls(db, code, site="orchard", blocks=1):
    with db.db:
        return stars.settle(db, code, site, blocks * 1800)


def test_catalog_completeness_and_economy():
    assert len(cat.SITES) == len(home.REGIONS) + len(home.SPACE_DESTINATIONS) + len(STAGES) == 44
    assert len({row[2] for row in cat.MATERIALS.values()}) == len(cat.MATERIALS) == 204
    assert set(home.DECOR_SLOTS + home.FRUIT_SLOTS) == set(cat.SLOTS)
    for a, b in zip(cat.BANDS, cat.BANDS[1:]):
        assert len(a) <= len(b)
        assert all(rate > next_rate and cap <= next_cap for (rate, cap), (next_rate, next_cap) in zip(a, b))
    used = set()
    for item in home.BY_ID.values():
        previous = 0
        for step in range(1, 11):
            cost = cat.recipe(item, step)
            sites = {identifier.split("/")[0] for identifier in cost}
            assert len(sites) == 1 and all(n > 0 for n in cost.values())
            band = cat.SITES[sites.pop()][1]
            assert band == step - 1 and band >= previous
            previous = band
            used.update(cost)
    assert used == cat.MATERIALS.keys()
    assert sum(cat.SLOTS.values()) == 50
    assert cat.BANDS[-1][-1] == (3, 32)
    assert cat.BANDS[-1][3] == (3, 30)


def test_no_unearned_progress_or_retroactive_drops(db, clock):
    timer, advance = clock
    db.db.execute("INSERT INTO focus_sessions VALUES('archive','2026-12-01',86400)")
    db.db.commit()
    assert visit(db)["stars"]["recent"] is None
    begin(timer)
    advance(1799)
    timer.command({"action": "reset"})
    begin(timer)
    advance(1)
    timer.close()
    assert stars.read(db) == stars.fresh()
    assert home.chest_status(db) == 49  # Regular time chests still accumulate across sessions.


def test_bonus_settles_only_at_end_across_midnight_and_uses_starting_region(db, clock, monkeypatch):
    timer, advance = clock
    db.set_meta("focus_stage", "7")
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    view = visit(db, "star_site", rev=0, id="city")["stars"]
    assert view["site"] == "city"
    begin(timer)
    advance(900)
    timer.command({"action": "pause"})
    advance(300)
    timer.command({"action": "start"})
    advance(900)
    assert not stars.read(db)["runs"]
    home.visit(db, "clone", 8, 5, "region", "library")
    advance(1800)
    timer.command({"action": "reset"})
    recent = visit(db)["stars"]
    assert recent["site"] == "library" and recent["recent"]["site"] == "city"
    assert recent["recent"]["rolls"] == 2 and recent["recent"]["wins"] == [2, 2, 2]
    assert timer.drops.take_event()["place"] == "별빛 도시"
    assert timer.drops.take_event() is None
    assert sum(r["seconds"] for r in timer.totals()) == 3600
    timer.close()
    assert len(stars.read(db)["runs"]) == 1 and not db.get_meta(stars.PENDING_KEY)


def test_pomodoro_completion_and_break_do_not_double_grant(db, clock):
    timer, advance = clock
    begin(timer, "pomodoro", 30)
    advance(1800)
    assert timer.state()["finished"] and len(stars.read(db)["runs"]) == 1
    timer.command({"action": "next"})
    timer.command({"action": "start"})
    advance(300)
    timer.command({"action": "next"})
    assert len(stars.read(db)["runs"]) == 1
    timer.command({"action": "start"})
    advance(1600)
    timer.command({"action": "nap_start"})
    advance(300)
    timer.command({"action": "nap_end"})
    advance(199)
    timer.command({"action": "reset"})
    assert len(stars.read(db)["runs"]) == 1


def test_review_switch_and_temporary_disconnect_preserve_one_drop_and_time_box(db, clock):
    timer, advance = clock
    assert timer.observe_anki("root::a")
    advance(1200, review="root::a")
    timer.miss_anki_review()
    advance(6)
    assert not timer.active and not stars.read(db)["runs"]
    assert timer.observe_anki("root::a")
    assert timer.observe_anki("root::b")
    advance(594, review="root::b")
    assert timer.observe_anki(None)
    assert not timer.active
    assert sum(row["seconds"] for row in timer.totals()) == 1800
    assert timer.rewards()["points"] == 3 and home.chest_status(db) == 1
    assert len(stars.read(db)["runs"]) == 1
    assert not timer.observe_anki(None)
    timer.close()
    assert len(stars.read(db)["runs"]) == 1


def test_paused_review_changes_decks_without_time_or_reward_leaks(db, clock):
    timer, advance = clock
    a, b = "복습::독해", "복습::작문"
    timer.observe_anki(a)
    advance(1200, review=a)
    timer.command({"action": "pause"})
    advance(600, review=b)
    assert not timer.running and timer.drops.seconds == 1200
    assert timer.rewards()["points"] == 2 and home.chest_status(db) == 0
    timer.command({"action": "start"})
    advance(599, review=b)
    assert not db.get_meta(stars.PENDING_KEY) and home.chest_status(db) == 0
    advance(1, review=b)
    timer.observe_anki(None)
    assert timer.history_page(1)["totalSeconds"] == 1800
    assert timer.history_page(1, "독해")["totalSeconds"] == 1200
    assert timer.history_page(1, "작문")["totalSeconds"] == 600
    assert timer.rewards()["points"] == 3 and home.chest_status(db) == 1
    assert timer.drops.take_event()["rolls"] == 1
    assert not timer.observe_anki(None)
    timer.close()
    assert len(stars.read(db)["runs"]) == 1 and home.chest_status(db) == 1


def test_crash_checkpoint_replays_once(db, clock):
    timer, advance = clock
    begin(timer)
    advance(3630)
    pending = db.get_meta(stars.PENDING_KEY)
    assert pending and not stars.read(db)["runs"]
    recovered = focus.FocusClock(lambda: db)
    event = recovered.drops.take_event()
    assert event["rolls"] == 2 and not db.get_meta(stars.PENDING_KEY)
    saved = stars.read(db)
    db.set_meta(stars.PENDING_KEY, pending)
    again = focus.FocusClock(lambda: db)
    assert not again.drops.take_event() and saved == stars.read(db)
    assert not db.get_meta(stars.PENDING_KEY)


@pytest.mark.parametrize("time,blocks", [(1799, 0), (1800, 1), (3600, 2)])
def test_practice_credits_only_actual_exam_sections(db, monkeypatch, time, blocks):
    now = [1797188400000]
    monkeypatch.setattr(practice, "_now", lambda: now[0])
    context = planner.context(db)
    paper = dict(code="custom", title="연습 시험", rule="sum",
                 fields=[dict(name="전체", full=100, count=4, method="equal")],
                 stages=[dict(name="1교시", minutes=15, rest=30), dict(name="2교시", minutes=60)])
    run = practice.dispatch(db, "practice.start", dict(context=context, paper=paper),
                            study_site="orchard")["active"]
    now[0] += (time + 1800) * 1000
    practice.checkpoint(db)
    assert not stars.read(db)["runs"]
    params = dict(context=context, id=run["id"], rev=run["rev"], action="finish")
    result = practice.dispatch(db, "practice.control", params)
    assert result["finished"]["spent"] == time * 1000
    assert result.get("materials", {}).get("rolls", 0) == blocks
    with pytest.raises(ValueError):
        practice.dispatch(db, "practice.control", params)
    assert len(stars.read(db)["runs"]) == bool(blocks)


def test_misses_and_pity_are_regional_and_persistent(db, monkeypatch):
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    assert rolls(db, "a", "end-8", 29)["wins"] == [4, 1, 1, 0, 1, 0]
    before = stars.read(db)
    assert not rolls(db, "a", "end-8", 30)
    assert before == stars.read(db)
    assert rolls(db, "other", "orchard")["wins"] == [0, 0, 0]
    assert rolls(db, "b", "end-8")["wins"] == [0, 1, 0, 1, 0, 0]
    assert "end-8/3" not in stars.read(db)["misses"]
    state = json.loads(json.dumps(stars.read(db), sort_keys=True))
    assert stars.view(state, home.read_home(db), 30, 60000)["recent"]["id"] == stars._code("b")


def test_preview_never_opens_a_locked_drop_site_or_changes_inventory(db, clock):
    timer, _ = clock
    timer.set_tier_override(29)
    timer.set_growth_preview("set", 65000)
    params = {"earned_progress": (1, 0)}
    with pytest.raises(ValueError):
        home.visit(db, "clone", 30, 0, "star_site", {"rev": 0, "id": "city"}, **params)
    read = home.visit(db, "clone", 30, 0, "read", **params)
    assert [site["id"] for site in read["stars"]["sites"]] == ["orchard"]
    assert not stars.site_open("end-2", 30, 99999, 1)
    assert stars.site_open("end-2", 30, 99999, 2)
    assert not stars.site_open("atrium-omnium", 30, 59499, 0)
    assert stars.site_open("atrium-omnium", 30, 59500, 0)


def test_upgrade_atomic_replay_damaged_optional_save_and_half_percent(db, monkeypatch):
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    own(db, "ribbon-lamp", equip=True)
    timer = focus.FocusClock(lambda: db)
    before = timer.rewards()
    assert before["roomGrowthPercent"] == 2
    with pytest.raises(ValueError):
        visit(db, "star_up", rev=0, id="ribbon-lamp", star=1)
    rolls(db, "new")
    payload = dict(rev=1, id="ribbon-lamp", star=1)
    for invalid in [dict(id="postcard"), dict(star=True), dict(star=2), dict(rev=False)]:
        with pytest.raises(ValueError):
            visit(db, "star_up", **(payload | invalid))
    view = visit(db, "star_up", **payload)
    assert view["stars"]["result"]["spent"] == {"orchard/0": 1}
    assert view["roomGrowth"]["percent"] == 2.5
    saved = stars.read(db)
    with pytest.raises(ValueError):
        visit(db, "star_up", **payload)
    assert saved == stars.read(db)
    assert timer.rewards()["growth"] == before["growth"]
    assert timer.feed()["growth"] == 2.05
    assert timer.water()["growth"] == 6.15
    assert timer.pet()["growth"] == 8.2
    assert db.get_meta("focus_room_growth_bonus") == "20"
    assert home.visit(db, "clone", 8, 5, "clear", "ribbon-lamp")["roomGrowth"]["percent"] == 0
    assert timer.rewards()["roomGrowthEarned"] == 0.2
    assert stars.read(db)["levels"]["ribbon-lamp"] == 1
    db.set_meta(stars.KEY, "malformed")
    assert visit(db)["stars"] is None
    with pytest.raises(ValueError):
        visit(db, "star_up", **payload)
    assert db.get_meta(stars.KEY) == "malformed"
    assert timer.rewards()["growth"] == 8.2


def test_maximum_equipped_six_slots_no_double_count_and_unequip(db, monkeypatch):
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    keys = [next(it for it, row in home.BY_ID.items() if row["slot"] == slot and row["rarity"] == "transcendent")
            for slot in cat.SLOTS]
    room = own(db, *keys, equip=True)
    room["rooms"]["gana"] = room["rooms"]["clone"].copy()
    db.set_meta(home.KEY, json.dumps(room))
    for site in cat.SITES:
        rolls(db, site, site, 60)
    state = stars.read(db)
    with db.db:
        for key in keys:
            for level in range(1, 11):
                stars.act(db, room, state, "star_up", dict(id=key, star=level, rev=state["rev"]), 30, 60000)
        with pytest.raises(ValueError):
            stars.act(db, room, state, "star_up", dict(id=keys[0], star=11, rev=state["rev"]), 30, 60000)
    result = visit(db)
    assert not result["stars"]["plans"]
    by_slot = result["roomGrowth"]["bySlot"]
    assert by_slot == cat.SLOTS and result["roomGrowth"]["starBonus"] == 50
    assert result["roomGrowth"]["percent"] <= 90
    assert result["roomGrowth"]["percent"] == home.room_growth(room)["percent"] + 50
    for key in keys:
        slot = home.BY_ID[key]["slot"]
        if slot in home.FRUIT_SLOTS:
            old = result["roomGrowth"]["percent"]
            result = home.visit(db, "clone", 8, 5, "clear", key)
            assert result["roomGrowth"]["percent"] == old - cat.SLOTS[slot]
    assert stars.read(db)["levels"] == {k: 10 for k in keys}


def test_account_migration_preserves_every_bar_and_applies_credit_only_to_levels(db):
    timer = focus.FocusClock(lambda: db)
    assert all(a < b for a, b in zip(focus.FRUIT_TIERS, focus.FRUIT_TIERS[1:]))
    assert focus.FRUIT_TIERS[:9] == focus.OLD_TIERS[:9]
    for i, (old, new) in enumerate(zip(focus.OLD_TIERS, focus.FRUIT_TIERS, strict=True)):
        start = old * 100
        span = (focus.OLD_TIERS[i + 1] - old) * 100 if i < 29 else 0
        for delta in {0, span // 3, max(0, span-1)}:
            gross = start + delta
            db.set_meta("focus_growth_baseline", json.dumps([0, 0, gross]))
            db.set_meta("focus_stage", str(i))
            db.set_meta(focus.CARRY_KEY, "")
            result = timer.rewards()
            assert result["earnedTier"] == i and result["growth"] == gross / 100
            assert result["stageGrowth"] >= result["current"] == new
            if span:
                ratio = (result["stageGrowth"] - new) / (result["next"] - new)
                assert ratio + 1e-9 >= delta / span
            assert result == timer.rewards() and result["paidBalance"] == 0
    db.set_meta("focus_growth_baseline", "[0,0,3199999]")
    db.set_meta("focus_stage", "19")
    db.set_meta(focus.CARRY_KEY, "")
    assert timer.rewards()["tier"] == 19
    assert timer.water()["tier"] == 19
    assert timer.feed()["tier"] == 20


def test_new_save_never_gets_migration_credit(db):
    timer = focus.FocusClock(lambda: db)
    timer.rewards()
    timer.adjust_test_points("set", 40000)
    assert timer.feed(15750)["tier"] == 18
    assert timer.rewards()["tierCredit"] == 0
    assert timer.feed(650)["tier"] == 19
    assert timer.feed(700)["tier"] == 20
    assert timer.feed(8850)["tier"] == 29


def test_backup_round_trip_and_conflicting_offline_spend(db, tmp_path, monkeypatch):
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    own(db, "postcard", "ribbon-lamp", equip=True)
    rolls(db, "once")
    original = stars.read(db)
    visit(db, "star_up", rev=1, id="postcard", star=1)
    upgraded = stars.read(db)
    db.set_meta("focus_stage", "19")
    db.set_meta("focus_growth_baseline", "[0,0,3175000]")
    reward = focus.FocusClock(lambda: db).rewards()
    assert reward["tierCredit"] > 0
    path = tmp_path / "studio.calix"
    local_backup.write_backup(path, db, tmp_path)
    saved = local_backup.read_backup(path)
    target = Store(":memory:")
    try:
        local_backup.restore_backup(saved, target, tmp_path)
        assert stars.read(target) == upgraded
        assert focus.FocusClock(lambda: target).rewards() == reward
    finally:
        target.close()
    other = deepcopy(upgraded)
    other["levels"] = {"ribbon-lamp": 1}
    with pytest.raises(ValueError):
        stars.merge(upgraded, other, original, ("ribbon-lamp", "postcard"))
    assert stars.merge(upgraded, None, original, ("postcard",)) == upgraded
    before = deepcopy(upgraded)
    before["levels"]["postcard"] = 11
    with pytest.raises(ValueError):
        stars.validate(before)
    with pytest.raises(ValueError):
        stars.validate(upgraded, [])


def stocked(db, current=0):
    keys = ("ribbon-lamp", "postcard")
    own(db, *keys, equip=True)
    state = stars.fresh()
    for i, (site, (_, _, parts)) in enumerate(cat.SITES.items()):
        sid = f"{i:024x}"
        state["runs"][sid] = [site, 128, *[128] * len(parts)]
        state["last"] = sid
    if current:
        state["levels"][keys[0]] = current
    with db.db:
        stars.save(db, state)
    return keys[0]


def test_base_rates_guarantee_and_roll_boundary(db, monkeypatch):
    assert cat.UPGRADE_RATES == (95, 90, 85, 80, 70, 55, 35, 15, 5, 1)
    key = stocked(db)
    before = stars.read(db)
    assert "failures" not in before
    for target, chance in enumerate(cat.UPGRADE_RATES, 1):
        panel = visit(db)["stars"]
        quote = panel["plans"][key]
        assert (quote["chance"], quote["attempt"]) == (chance, 1)
        assert quote["until"] == (2, 2, 3, 3, 4, 6, 8, 12, 24, 50)[target-1]
        monkeypatch.setattr(stars, "randbelow", lambda n: chance - 1)
        result = visit(db, "star_up", id=key, star=target, rev=panel["rev"])["stars"]["result"]
        assert result == dict(id=key, target=target, star=target, success=True, chance=chance,
                              attempt=1, spent=quote["costs"])
    assert "failures" not in stars.read(db)
    for values in [(0, 0), (11, 0), (True, 0), (1, True), (1, 2), (10, -1), (10, 50)]:
        with pytest.raises(ValueError):
            cat.upgrade_odds(*values)


def test_tenth_star_misses_then_guarantee_no_reroll_or_growth_loss(db, monkeypatch):
    key = stocked(db, 9)
    original = visit(db)
    calls = []
    for attempt in range(1, 51):
        chance = 100 if attempt == 50 else 1 + (attempt - 1) // 4
        panel = visit(db)["stars"]
        quote = panel["plans"][key]
        assert (quote["chance"], quote["attempt"], quote["until"]) == (chance, attempt, 51-attempt)
        assert panel["plans"]["postcard"]["chance"] == 95
        before = stars._balance(stars.read(db))
        payload = dict(id=key, star=10, rev=panel["rev"])

        def boundary(n):
            calls.append(n)
            assert n == 100 and chance < n
            return chance

        monkeypatch.setattr(stars, "randbelow", boundary)
        view = visit(db, "star_up", **payload)
        result = view["stars"]["result"]
        won = attempt == 50
        spent = quote["costs"] if won else {quote["basic"]: 1}
        assert result == dict(id=key, target=10, star=10 if won else 9, success=won, chance=chance,
                              attempt=attempt, spent=spent)
        after = stars.read(db)
        assert before - stars._balance(after) == spent
        assert after["rev"] == panel["rev"] + 1
        assert visit(db)["stars"]["result"] is None
        with pytest.raises(ValueError):
            visit(db, "star_up", **payload)
        assert stars.read(db) == after
        if not won:
            assert view["roomGrowth"] == original["roomGrowth"]
    assert calls == [100] * 49
    assert key not in visit(db)["stars"]["plans"]
    assert stars.read(db)["failures"] == {key: {"10": {"v": 2, "count": 49}}}
    assert view["roomGrowth"]["starBonus"] > original["roomGrowth"]["starBonus"]


def test_first_miss_backup_low_stock_and_per_item_reset(db, tmp_path, monkeypatch):
    key = "postcard"
    own(db, key, "ribbon-lamp", equip=True)
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    rolls(db, "a")
    monkeypatch.setattr(stars, "randbelow", lambda _: 95)
    failure = visit(db, "star_up", rev=1, id=key, star=1)["stars"]
    assert not failure["result"]["success"] and failure["result"]["star"] == 0
    assert failure["plans"][key]["chance"] == 100
    assert failure["plans"]["ribbon-lamp"]["chance"] == 95
    state = stars.read(db)
    monkeypatch.setattr(stars, "randbelow", lambda _: pytest.fail("unexpected roll"))
    with pytest.raises(ValueError):
        visit(db, "star_up", rev=2, id=key, star=1)
    assert stars.read(db) == state
    path = tmp_path / "retry.calix"
    local_backup.write_backup(path, db, tmp_path)
    target = Store(":memory:")
    try:
        local_backup.restore_backup(local_backup.read_backup(path), target, tmp_path)
        assert stars.read(target) == state
        monkeypatch.setattr(stars, "randbelow", lambda _: 0)
        rolls(target, "b")
        monkeypatch.setattr(stars, "randbelow", lambda _: pytest.fail("guarantee used RNG"))
        success = visit(target, "star_up", id=key, rev=3, star=1)["stars"]
        assert success["result"]["success"] and success["result"]["attempt"] == 2
        assert success["plans"][key]["chance"] == 90 and success["plans"][key]["attempt"] == 1
        assert stars.read(target)["failures"] == {key: {"1": {"v": 2, "count": 1}}}
    finally:
        target.close()


def test_retry_merge_no_duplicate_debit_or_forged_pity(db):
    key = stocked(db, 9)
    owned = [key, "postcard"]
    old = stars.read(db)
    base = dict(old, failures={key: {"10": 1}}, rev=2)
    left = dict(old, failures={key: {"10": 2}}, rev=3)
    right = dict(old, failures={key: {"10": 3}, "postcard": {"1": 1}}, rev=5)
    joined = stars.merge(left, right, base, owned)
    assert joined["failures"] == right["failures"]
    assert stars.merge(right, left, base, owned) == joined
    assert stars.merge(joined, joined, base, owned) == joined
    won = dict(base, levels={key: 10}, rev=3)
    synced = stars.merge(right, won, base, owned)
    assert synced["levels"] == won["levels"]
    assert synced["failures"] == {key: {"10": 1}, "postcard": {"1": 1}}
    assert stars.merge(won, right, base, owned) == synced
    assert stars.merge(left, None, old, owned) == left
    with pytest.raises(ValueError):
        stars.validate(right, [key])
    for bad in (None, [], {}, {"1": 2}, {"10": 6}, {"10": -1}, {"09": 1}, {"10": True}, {"11": 1}):
        with pytest.raises(ValueError):
            stars.validate(dict(old, failures={key: bad}))
    with pytest.raises(ValueError):
        stars.validate(dict(old, failures={"postcard": {"2": 1}}))
    with pytest.raises(ValueError):
        stars.validate(dict(stars.fresh(), failures={"postcard": {"1": 1}}))


def test_curve_previews_every_boost_and_the_actual_guarantee():
    expected = (
        (95, 100), (90, 100), (85, 95, 100), (80, 90, 100), (70, 80, 90, 100),
        (55, 60, 65, 70, 75, 100), (35, 40, 45, 50, 55, 60, 65, 100),
        (*range(15, 36, 2), 100), (*range(5, 28), 100),
        (*(1 + i // 4 for i in range(49)), 100),
    )
    efforts = []
    for n, sequence in enumerate(expected, 1):
        effort, probability = 0, 1
        for i, rate in enumerate(sequence):
            quote = cat.upgrade_odds(n, i)
            assert quote["chance"] == rate
            assert quote["attempt"] == i + 1 and quote["until"] == len(sequence) - i
            next_step = next((j for j in range(i+1, len(sequence)) if sequence[j] > rate), i)
            assert quote["raiseIn"] == next_step-i and quote["nextChance"] == sequence[next_step]
            effort += probability
            probability *= 1 - rate/100
        assert probability == 0
        efforts.append(effort)
        with pytest.raises(ValueError):
            cat.upgrade_odds(n, len(sequence))
    assert all(a < b for a, b in zip(efforts, efforts[1:]))
    assert efforts[-1] > 2 * efforts[-2] > 3 * efforts[-3]


@pytest.mark.parametrize("losses, chance", [(1, 35), (2, 45), (3, 55), (4, 65), (5, 100)])
def test_pre_patch_tenth_star_retry_keeps_paid_odds_and_due_guarantee(db, monkeypatch, losses, chance):
    key = stocked(db, 9)
    state = stars.read(db)
    state["failures"] = {key: {"10": losses}}
    with db.db:
        stars.save(db, state)
    original = db.get_meta(stars.KEY)
    panel = visit(db)["stars"]
    quote = panel["plans"][key]
    assert (quote["chance"], quote["until"], quote["previous"]) == (chance, 6-losses, True)
    assert original == db.get_meta(stars.KEY)
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    for i in range(losses, 6):
        current = panel["plans"][key]
        assert current["chance"] == (100 if i == 5 else 25+i*10)
        panel = visit(db, "star_up", id=key, star=10, rev=panel["rev"])["stars"]
        assert panel["result"]["success"] == (i == 5)
    assert panel["levels"][key] == 10
    assert stars.read(db)["failures"] == {key: {"10": 5}}


def test_mixed_history_merge_and_legacy_retry_expires_after_one_star(db, monkeypatch):
    key = stocked(db, 8)
    old = stars.read(db)
    legacy = dict(old, failures={key: {"9": 5}}, rev=2)
    later = dict(old, failures={key: {"9": {"v": 2, "count": 5}}}, rev=2)
    for a, b in [(legacy, later), (later, legacy)]:
        merged = stars.merge(a, b, old, [key])
        assert merged["failures"] == legacy["failures"]
        assert stars._balance(merged) == stars._balance(later)
    with db.db:
        stars.save(db, merged)
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    panel = visit(db, "star_up", id=key, star=9, rev=merged["rev"])["stars"]
    assert panel["result"]["chance"] == 100 and panel["levels"][key] == 9
    assert panel["plans"][key]["chance"] == 1 and not panel["plans"][key]["previous"]
    panel = visit(db, "star_up", id=key, star=10, rev=panel["rev"])["stars"]
    assert panel["plans"][key]["until"] == 49 and panel["plans"][key]["raiseIn"] == 3
    assert stars.read(db)["failures"][key] == {"9": 5, "10": {"v": 2, "count": 1}}


def test_invalid_retry_versions_and_cap_rejected(db):
    key = stocked(db, 9)
    s = stars.read(db)
    for attempt in ({"v": 0, "count": 1}, {"v": 2.0, "count": 1}, {"v": 2},
                    {"v": 2, "count": True}, {"v": 2, "count": 50}, {"v": 2, "count": -1},
                    {"v": 2, "count": 2, "override": True}, 6, [], "2", None):
        with pytest.raises(ValueError):
            stars.validate(dict(s, failures={key: {"10": attempt}}))


def test_site_specialties_are_additive_and_even_late_drops_are_used():
    assert len(cat.SPECIALTIES) == 44
    assert sum(map(len, cat.SPECIALTIES.values())) == 70
    assert {k for k, parts in cat.SPECIALTIES.items() if len(parts) == 2} == {
        k for k, (_, b, _) in cat.SITES.items() if b >= 5}
    for site, (_, band, parts) in cat.SITES.items():
        start = len(cat.CLASSIC_DROPS[band])
        assert parts[start:] == list(cat.SPECIALTIES[site])
        assert cat.BANDS[band][:start] == cat.CLASSIC_DROPS[band]
    for rarity in home.RARITY_WEIGHTS:
        item = next(row for row in home.BY_ID.values() if row["rarity"] == rarity)
        for target in range(2, 11):
            choices = cat.BUNDLES[f"{target}/{rarity}"]
            assert len(choices) == target - 1
            for band, pair in enumerate(choices):
                assert pair[0] > pair[1] > 0
                if band:
                    assert all(x <= y for x, y in zip(pair, choices[band - 1]))
                if target < 10:
                    later = cat.BUNDLES[f"{target + 1}/{rarity}"][band]
                    assert all(x < y for x, y in zip(pair, later))
                for site in cat.REGION_BANDS[band]:
                    assert list(cat.recipe(item, target, site).values()) == list(pair)
            direct = cat.recipe(item, target)
            assert sum(choices[0]) > sum(direct.values())
            assert len(direct) == (3 if target < 6 else 4)
    assert cat.BUNDLES["10/common"][0] == (272, 119)


def test_pre_expansion_receipts_keep_every_old_price_and_quantity(db, monkeypatch):
    # Independent of both new pricing and site tables.
    from collections import Counter
    from hashlib import sha256

    paths = {
        "common":       (0, 0, 1, 1, 2, 2, 2, 3, 3, 4),
        "rare":         (0, 1, 1, 2, 2, 3, 3, 4, 5, 6),
        "legendary":    (0, 1, 2, 2, 3, 4, 5, 6, 6, 7),
        "transcendent": (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    }
    state = stars.fresh()
    required = Counter()
    for key, item in home.BY_ID.items():
        state["levels"][key] = 10
        for n, band in enumerate(paths[item["rarity"]], 1):
            seed = sha256(f"star:{key}:{n}".encode()).digest()
            pool = cat.REGION_BANDS[band]
            preferred = item["target"] if item["condition"] in ("region", "space") else None
            site = preferred if preferred in pool else pool[seed[0] % len(pool)]
            required[f"{site}/0"] += 1 + (n >= 3) + (n >= 7)
            if n > 1:
                last = 1 if band < 4 else 2 if band < 7 else 3
                required[f"{site}/{1 + seed[1] % last}"] += 1
    for i, (site, (_, band, _)) in enumerate(cat.SITES.items()):
        values = [required[f"{site}/{j}"] for j in range(2 if band < 4 else 3 if band < 7 else 4)]
        state["last"] = f"{i:024x}"
        state["runs"][state["last"]] = [site, max(1, *values), *values]
    ledger = json.dumps(state)
    db.set_meta(stars.KEY, ledger)
    assert not any(stars._balance(stars.read(db, list(home.BY_ID))).values())
    assert db.get_meta(stars.KEY) == ledger
    assert len(stars.describe({"site": "end-8", "rolls": 1, "wins": [1]*4})["items"]) == 4
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    assert rolls(db, "next-day", "end-8")["wins"] == [1]*6
    final = stars.read(db)
    assert final["levels"] == state["levels"]
    assert all(final["runs"][k] == v for k, v in state["runs"].items())
    assert sum(stars._balance(final).values()) == 6


def test_late_drops_are_site_specific_and_never_retroactive(db, monkeypatch):
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    assert rolls(db, "first", "end-8", 31)["wins"][-1] == 0
    old = stars.read(db)
    assert old["misses"]["end-8/5"] == 31
    assert not rolls(db, "first", "end-8", 31)
    assert rolls(db, "nearby", "end-7")["wins"][-1] == 0
    assert rolls(db, "second", "end-8")["wins"][-1] == 1
    assert stars._balance(stars.read(db))["end-8/5"] == 1
    assert stars._balance(stars.read(db))["end-7/5"] == 0
    assert "end-8/5" not in stars.read(db)["misses"]


def test_locked_destinations_can_be_replaced_explicitly_from_the_orchard(db, monkeypatch):
    key = "ribbon-lamp"
    own(db, key)
    state = stars.fresh()
    state["last"] = "1" * 24
    # The two-slot format is an actual legacy receipt.
    state["runs"][state["last"]] = ["orchard", 2000, 2000, 2000]
    with db.db:
        stars.save(db, state)
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    for target in range(1, 11):
        panel = home.visit(db, "clone", 1, 0)["stars"]
        assert [s["id"] for s in panel["sites"]] == ["orchard"]
        recipe = panel["plans"][key]
        args = dict(id=key, rev=panel["rev"], star=target)
        if target > 1:
            snapshot = db.get_meta(stars.KEY)
            with pytest.raises(ValueError):
                home.visit(db, "clone", 1, 0, "star_up", args)
            assert db.get_meta(stars.KEY) == snapshot
            args["substitute"] = "orchard"
            assert tuple(panel["bundles"][recipe["bundle"]][0]) == cat.BUNDLES[f"{target}/common"][0]
        before = stars._balance(stars.read(db))
        next_view = home.visit(db, "clone", 1, 0, "star_up", args)["stars"]
        after = stars._balance(stars.read(db))
        assert before - after == next_view["result"]["spent"]
        assert next_view["levels"][key] == target
        assert next_view["result"]["chance"] == cat.UPGRADE_RATES[target - 1]
        with pytest.raises(ValueError):
            home.visit(db, "clone", 1, 0, "star_up", args)
    assert stars.read(db)["orders"][key]["10"] == ["orchard"]
    assert all(not site["id"].startswith("end-") for site in home.visit(db, "clone", 1, 0)["stars"]["sites"])


@pytest.mark.parametrize("choice", [False, [], {}, "", "$", "../city", "end-5", "end-8", "orchard/1"])
def test_invalid_alternative_cannot_roll_or_debit(db, monkeypatch, choice):
    key = stocked(db, 9)
    before = db.get_meta(stars.KEY)
    monkeypatch.setattr(stars, "randbelow", lambda _: pytest.fail("rolled an invalid order"))
    with pytest.raises(ValueError):
        visit(db, "star_up", rev=stars.read(db)["rev"], id=key, star=10, substitute=choice)
    assert db.get_meta(stars.KEY) == before


def test_sources_can_change_without_resetting_the_retry_bonus(db, monkeypatch):
    key = stocked(db, 9)
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    before = stars._balance(stars.read(db))
    for i, choice in enumerate(["end-2", None, "atra-corona", "end-1"]):
        view = visit(db)["stars"]
        plan = view["plans"][key]
        outcome = visit(db, "star_up", rev=view["rev"], id=key, star=10, substitute=choice)["stars"]
        assert outcome["result"]["spent"] == {choice + "/0" if choice else plan["basic"]: 1}
        assert outcome["plans"][key]["attempt"] == i + 2
    assert outcome["plans"][key]["chance"] == 2
    assert sum((before - stars._balance(stars.read(db))).values()) == 4
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    result = visit(db, "star_up", rev=outcome["rev"], id=key, star=10, substitute="end-3")["stars"]["result"]
    assert result["spent"] == {"end-3/0": 50, "end-3/1": 21}
    assert result["chance"] == 2
    final = stars.read(db)
    assert final["orders"][key]["10"] == ["end-2", None, "atra-corona", "end-1", "end-3"]
    assert sum((before - stars._balance(final)).values()) == 75
    assert stars.validate(json.loads(json.dumps(final))) == final


def test_legacy_paid_attempts_can_finish_with_a_lower_tier_bundle(db, monkeypatch):
    key = stocked(db, 9)
    state = stars.read(db)
    state["failures"] = {key: {"10": 5}}
    with db.db:
        stars.save(db, state)
    panel = visit(db)["stars"]
    quote = panel["plans"][key]
    assert quote["classic"] and quote["previous"] and quote["chance"] == 100
    assert quote["costs"] == cat.classic_recipe(home.BY_ID[key], 10)
    before = stars._balance(state)
    monkeypatch.setattr(stars, "randbelow", lambda _: pytest.fail("guaranteed"))
    outcome = visit(db, "star_up", rev=state["rev"], id=key, star=10, substitute="end-3")["stars"]
    assert outcome["result"]["success"]
    assert before - stars._balance(stars.read(db)) == {"end-3/0": 50, "end-3/1": 21}


def test_spending_history_is_validated_and_cloud_decisions_do_not_mix_prices(db, monkeypatch):
    from copy import deepcopy
    key = stocked(db, 9)
    base = stars.read(db)
    room = home.read_home(db)

    def branch(*sites):
        ledger = deepcopy(base)
        with db.db:
            for i, site in enumerate(sites):
                monkeypatch.setattr(stars, "randbelow", lambda _: 0 if i == len(sites)-1 else 99)
                stars.act(db, room, ledger, "star_up",
                          dict(rev=ledger["rev"], id=key, star=10, substitute=site), 30, 60000)
        return ledger

    a, b = branch(None, "end-2"), branch("end-1", None, "end-3")
    for left, right in [(a, b), (b, a)]:
        merged = stars.merge(left, right, base, room["owned"])
        assert merged["orders"] == b["orders"]
        assert stars._balance(merged) == stars._balance(b)
    c = branch(None, "end-4")
    assert stars.merge(a, c, base, room["owned"]) == stars.merge(c, a, base, room["owned"])
    for bad in [[], "city", {}, [None], [None, None, None], [True, False], ["end-6", None], [None, "$"]]:
        invalid = deepcopy(a)
        invalid["orders"][key]["10"] = bad
        with pytest.raises(ValueError):
            stars.validate(invalid)
