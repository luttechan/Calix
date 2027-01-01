from datetime import datetime, timedelta
import json

import pytest

from learning_calendar import assistant_home, focus, focus_assistant
from learning_calendar.models import KST
from learning_calendar.orchard_space import SPACE_DESTINATIONS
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


@pytest.mark.parametrize("enabled,locked,mode,expected", [
    (False, False, "free", 0),
    (True, False, "free", 180),
    (True, True, "free", 180),
    (True, False, "pomodoro", 60),
])
def test_focus_sleep_setting_credits_recorded_suspension_once(clock, monkeypatch, enabled, locked, mode, expected):
    _, time, store = clock
    now = 100.0
    sleeping = 0.0
    is_locked = False
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    store.set_meta(focus.COUNT_SLEEP_KEY, "1" if enabled else "0")
    timer = focus.FocusClock(lambda: store, session_locked=lambda: is_locked, sleep_clock=lambda: sleeping)
    assert timer.state()["count_sleep"] is enabled
    timer.command({"action": "begin", "mode": mode, "work": 1, "short": 1, "long": 1})
    time.actual = time.actual.replace(hour=23, minute=59)
    now += 180
    sleeping += 180
    time.actual += timedelta(seconds=180)
    is_locked = locked
    state = timer.state()
    assert state["elapsed"] == expected
    assert state["running"] is (enabled and not locked and mode == "free")
    assert sum(day["seconds"] for day in timer.totals()) == expected
    assert len(timer.totals()) == (2 if expected == 180 else 1 if expected else 0)


@pytest.mark.parametrize("locked", [True, False])
def test_focus_sleep_setting_keeps_windows_lock_and_awake_stalls_paused(clock, monkeypatch, locked):
    _, time, store = clock
    now = 100.0
    is_locked = False
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer = focus.FocusClock(lambda: store, session_locked=lambda: is_locked)
    timer.command({"action": "comments", "comments": focus.DEFAULT_COMMENTS, "count_sleep": True})
    assert focus.FocusClock(lambda: store).state()["count_sleep"] is True
    timer.command({"action": "begin", "mode": "free", "work": 1, "short": 1, "long": 1})
    elapsed = 1 if locked else 180
    is_locked = locked
    now += elapsed
    time.actual += timedelta(seconds=elapsed)
    state = timer.state()
    assert not state["running"] and state["elapsed"] == 0
    assert timer.totals() == []


@pytest.mark.parametrize("installed_name", ["예린", "가나"])
def test_gana_name_preserves_installed_arrival_art(tmp_path, monkeypatch, installed_name):
    pack = {"schema": 1, "name": installed_name, "style": "longhair", "arrival": True,
            **dict.fromkeys(("hair", "shade", "highlight", "eyes", "jacket", "accent"), "#000000")}
    (tmp_path / "orchard-assistant.dpapi").write_bytes(b"test")
    arrival = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR" + (1280).to_bytes(4, "big") + (720).to_bytes(4, "big")
    (tmp_path / focus_assistant.ARRIVAL_NAME).write_bytes(arrival)
    monkeypatch.setattr(focus_assistant, "load_session", lambda _: json.dumps(pack))
    loaded = focus_assistant.load_assistant(tmp_path)
    assert loaded["name"] == "가나"
    assert loaded["arrivalBytes"] == len(arrival)
    assert focus_assistant.read_assistant_art(tmp_path, 0, "arrival") is not None


def test_pet_appearance_follows_earned_level_and_persists_in_backup(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    timer, _, store = clock
    store.set_meta("focus_stage", "7")
    store.set_meta("focus_admin_tier", "29")
    before = timer.rewards()
    assert (before["tier"], before["earnedTier"], before["appearance"]) == (29, 7, None)
    with pytest.raises(ValueError, match="해금한 펫"):
        timer.set_pet_appearance("29")
    with pytest.raises(ValueError, match="해금한 펫"):
        timer.set_pet_appearance("grape")
    assert timer.set_pet_appearance("0") == {**before, "appearance": "0"}
    assert timer.rewards()["appearance"] == "0"
    assert timer.set_pet_appearance("7")["appearance"] == "7"
    assert timer.feed()["earnedTier"] == 7
    assert timer.rewards()["appearance"] == "7"
    timer.set_pet_appearance("0")
    path = tmp_path / "appearance.calix"
    write_backup(path, store, tmp_path)
    restored = Store(tmp_path / "appearance-restore.sqlite")
    try:
        restore_backup(read_backup(path), restored, tmp_path)
        restored_clock = focus.FocusClock(lambda: restored)
        assert restored_clock.rewards()["appearance"] == "0"
        restored.set_meta("focus_grape", "1")
        assert restored_clock.set_pet_appearance("grape")["appearance"] == "grape"
        assert restored_clock.set_pet_appearance(None)["appearance"] is None
    finally:
        restored.close()


def test_petting_is_capped_per_korean_day_and_does_not_spend_points(clock, tmp_path):
    timer, time, _ = clock
    before = timer.rewards()
    assert before["pets_left"] == 3
    for remaining in (2, 1, 0):
        assert timer.command({"action": "pet"})["pets_left"] == remaining
    with pytest.raises(ValueError, match="쓰다듬기"):
        timer.command({"action": "pet"})

    reopened = Store(tmp_path / "focus.sqlite")
    try:
        restarted = focus.FocusClock(lambda: reopened)
        after = restarted.rewards()
        assert after["pets_left"] == 0
        assert (after["points"], after["growth"], after["balance"]) == (
            before["points"], before["growth"] + 6, before["balance"]
        )
        time.actual = datetime(2026, 12, 3, 0, 0, tzinfo=KST)
        assert restarted.rewards()["pets_left"] == 3
    finally:
        reopened.close()


def test_cheek_stress_only_reduces_daily_growth_and_does_not_spend_points(clock, monkeypatch):
    timer, time, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    assert timer.feed()["growth"] == 2
    before = timer.rewards()
    for count in range(1, 10):
        after = timer.command({"action": "stretch_cheek"})
        assert after["stress"] == min(count, focus.CHEEK_STRESS_LIMIT)
        assert after["balance"] == before["balance"]
        assert after["growth"] == (2 if count < focus.CHEEK_STRESS_LIMIT else 1.75)
        assert after["pets_left"] == before["pets_left"]
    restarted = focus.FocusClock(lambda: store)
    assert restarted.rewards()["growth_penalty"] == 0.25
    time.actual += timedelta(days=1)
    assert restarted.rewards()["growth"] == 2
    assert restarted.rewards()["stress"] == 0


def test_water_relaxes_stress_once_per_korean_day(clock, monkeypatch):
    timer, time, _ = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    timer.feed()
    for _ in range(focus.CHEEK_STRESS_LIMIT):
        timer.stretch_cheek()
    before = timer.rewards()
    assert before["growth_penalty"] == 0.25 and not before["watered_today"]
    after = timer.command({"action": "water"})
    assert after["watered_today"] and after["stress"] == before["stress"] - 2
    assert after["growth_penalty"] == 0 and after["balance"] == before["balance"]
    assert after["growth"] == 6
    assert timer.water()["stress"] == after["stress"]
    assert timer.water()["growth"] == after["growth"]
    time.actual += timedelta(days=1)
    assert not timer.rewards()["watered_today"]


def test_food_only_growth_and_free_daily_points(clock, monkeypatch):
    timer, time, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 0)
    assert timer.rewards()["free"] == 1
    assert timer.feed()["grape"] is True
    with pytest.raises(ValueError):
        timer.feed()
    assert focus.FocusClock(lambda: store).rewards()["grape"] is True

    for _ in range(11):
        time.actual += timedelta(days=1)
        assert timer.rewards()["free"] == 1
        result = timer.feed()
    assert (result["tier"], result["points"], result["growth"], result["balance"]) == (1, 0, 24, 0)
    for _ in range(353):
        time.actual += timedelta(days=1)
        result = timer.feed()
    assert (result["tier"], result["points"], result["growth"], result["fed"]) == (7, 0, 730, 365)


def test_focus_only_growth_review_and_spending(clock):
    timer, time, store = clock
    with store.db:
        for i in range(7):
            day = (time.actual.date() - timedelta(days=i)).isoformat()
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (str(i), day, 1200))
            store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (str(i), "Final exam", 1))
    before = timer.rewards()
    assert before["tier"] == 0 and before["fed"] == 0 and before["fire"]
    assert timer.feed()["balance"] == 14
    assert timer.feed()["balance"] == 13


def test_batch_feeding_spends_free_points_first_and_preserves_tomato_odds(clock, monkeypatch):
    timer, time, store = clock
    rolls = []
    monkeypatch.setattr(focus, "randbelow", lambda limit: rolls.append(limit) or 1)
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("study", "2026-12-02", 10_800))
    before = timer.rewards()
    assert (before["growth"], before["balance"], before["free"]) == (22.5, 19, 1)

    for invalid in (True, 0, 1.5, 20):
        with pytest.raises(ValueError):
            timer.command({"action": "feed", "count": invalid})
    assert timer.rewards() == before

    after = timer.command({"action": "feed", "count": 19})
    assert (after["growth"], after["balance"], after["fed"]) == (60.5, 0, 19)
    assert rolls == [100]
    assert tuple(store.db.execute("SELECT free_used, paid FROM focus_feeding").fetchone()) == (1, 18)
    assert focus.FocusClock(lambda: store).rewards() == after

    time.actual += timedelta(days=1)
    assert timer.feed()["balance"] == 0
    assert rolls == [100]


def test_batch_feeding_passes_tester_level_and_restores_earned_progress_on_restart(clock):
    timer, _, store = clock
    assert timer.set_tier_override(1)["tier"] == 1
    timer.adjust_test_points("set", 80)

    fed = timer.command({"action": "feed", "count": 81})
    assert (fed["growth"], fed["tier"], fed["current"], fed["next"], fed["balance"]) == (162, 3, 150, 276, 0)

    restarted = focus.FocusClock(lambda: store)
    assert restarted.tier_override() is None
    assert restarted.rewards() == fed
    assert restarted.set_tier_override(None) == fed


def test_tester_can_display_level_one_over_earned_level_fourteen(clock, monkeypatch):
    timer, _, store = clock
    levels = focus.FRUIT_TIERS
    previous = levels[13] // 2
    with store.db:
        store.db.execute("INSERT INTO focus_feeding VALUES (?,?,?)", ("2026-12-01", 0, previous))
    assert timer.rewards()["tier"] == 13
    assert timer.set_tier_override(0)["tier"] == 0
    assert focus.FocusClock(lambda: store).rewards()["tier"] == 0
    assert timer.set_tier_override(None)["tier"] == 13
    assert timer.set_tier_override(0)["tier"] == 0

    def unexpected_roll(_):
        pytest.fail("previewing a tomato cannot unlock a grape at level fourteen")

    monkeypatch.setattr(focus, "randbelow", unexpected_roll)
    after = timer.feed()
    assert (after["growth"], after["tier"], after["fed"]) == (levels[13] + 2, 13, previous + 1)
    assert timer.tier_override() is None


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
    assert timer.history("2026-11-26", "2026-12-02") == [
        {"day": "2026-12-02", "title": "期末試験", "seconds": 10},
    ]
    assert timer.history("2026-12-04", "2026-12-10") == []


@pytest.mark.parametrize("phase", ["focus", "break"])
def test_pomodoro_ends_on_previous_day_when_polled_after_midnight(clock, monkeypatch, phase):
    timer, time, store = clock
    monotonic = [0.0]
    monkeypatch.setattr(focus.time, "monotonic", lambda: monotonic[0])
    time.actual = datetime(2026, 12, 2, 23, 58, 59, tzinfo=KST)
    timer.command(dict(action="configure", mode="pomodoro", work=1, short=1, long=15))
    if phase == "break":
        timer.command({"action": "next"})
    else:
        with store.db:
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("earlier", "2026-12-02", 540))
    timer.command({"action": "start"})
    time.actual += timedelta(seconds=62)
    monotonic[0] += 62
    assert timer.state()["finished"]
    if phase == "focus":
        assert timer.totals() == [{"day": "2026-12-02", "seconds": 600}]
        assert timer.achievements()["scenery_days"] == 1
    else:
        assert [dict(row) for row in store.db.execute("SELECT day, seconds FROM focus_rest ORDER BY day")] == [{"day": "2026-12-02", "seconds": 60}]


@pytest.mark.parametrize("resting", [False, True])
def test_fractional_ticks_credit_one_whole_second(clock, monkeypatch, resting):
    timer, time, store = clock
    origin = time.actual
    monotonic = [0.0]
    monkeypatch.setattr(focus.time, "monotonic", lambda: monotonic[0])
    timer.command({"action": "nap_start" if resting else "start"})
    for index in range(1, 11):
        monotonic[0] = index / 10
        time.actual = origin + timedelta(milliseconds=index * 100)
        timer.tick()
    rows = [dict(row) for row in store.db.execute("SELECT day, seconds FROM focus_rest ORDER BY day")] if resting else timer.totals()
    assert rows == [{"day": origin.date().isoformat(), "seconds": 1}]


def test_growth_levels_use_cumulative_score(clock):
    timer, _, store = clock
    assert timer.rewards()["tier"] == 0
    for index, points in enumerate(focus.FRUIT_TIERS[1:], 1):
        timer.adjust_test_points("set", points)
        result = timer.feed((points - 2 - int(timer.rewards()["growth"])) // 2)
        assert result["growth"] == points - 2 and result["tier"] == index - 1
        result = timer.feed()
        assert result["growth"] == points and result["tier"] == index
        assert result["current"] == points
    assert result["growth"] == focus.FRUIT_TIERS[-1] and result["next"] is None


def test_upgrade_at_calix_keeps_its_level_until_next_meal(clock):
    timer, _, store = clock
    lotus_cut = focus.FRUIT_TIERS[focus.CALIX_STAGE + 1]
    store.set_meta("focus_growth_baseline", json.dumps([0, 0, lotus_cut * 100]))
    assert timer.rewards()["earnedTier"] == focus.CALIX_STAGE
    assert timer.rewards()["next"] == lotus_cut
    timer.adjust_test_points("set", 1)
    result = timer.feed()
    assert result["earnedTier"] == 20
    assert result["next"] == focus.FRUIT_TIERS[21]


def test_weekday_pacing_reaches_calix_genesis_and_last_space_destination(clock):
    timer, time, store = clock
    start = datetime(2026, 1, 5, 10, tzinfo=KST)
    time.actual = start
    timer.rewards()
    furniture = {
        7: ("postcard", "ribbon-lamp", "cocoa-stove", "peach-rug"),
        25: ("orchard-bunny-portrait", "orchard-teacup-garden", "orchard-puff-stool", "orchard-sleepy-cat-rug"),
    }
    checkpoints = {}
    study_days = 0
    final_destination = SPACE_DESTINATIONS["atrium-omnium"]["points"]
    for elapsed in range(730):
        week, weekday = divmod(elapsed, 7)
        if weekday >= 5 or week % 52 >= 46:
            continue
        time.actual = start + timedelta(days=elapsed)
        day = time.actual.date().isoformat()
        with store.db:
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (day, day, 10_800))
        if study_days in furniture:
            fittings = furniture[study_days]
            room = assistant_home.read_home(store)
            room["owned"] = sorted(set(room["owned"]).union(fittings))
            room["rooms"]["clone"] = dict(zip(("wall", "desk", "floor", "rug"), fittings))
            store.set_meta(assistant_home.KEY, json.dumps(room))
            assert timer.rewards()["roomGrowthPercent"] == (14 if study_days == 7 else 24)
        study_days += 1
        timer.pet()
        timer.water()
        state = timer.feed(timer.rewards()["balance"])
        checkpoints.setdefault(state["earnedTier"] + 1, elapsed + 1)
        if state["growth"] >= final_destination:
            checkpoints.setdefault("space", elapsed + 1)
        if study_days == 450:
            break

    assert 350 <= checkpoints[20] <= 380, checkpoints
    assert 155 <= checkpoints[30] - checkpoints[21] <= 189, checkpoints
    assert 615 <= checkpoints["space"] <= 650, checkpoints
    progress = timer.achievements()
    assert progress["hyper_days"] == 0
    assert all(trial["unlocked"] for trial in progress["hyper_trials"])
    assert progress["oath"]["rank"] == 3


def test_furnished_rooms_reward_care_once_and_restore_from_backup(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    timer, _, store = clock
    room = assistant_home.read_home(store)
    fittings = dict(wall="postcard", desk="ribbon-lamp", floor="cocoa-stove", rug="peach-rug")
    room["owned"] = list(fittings.values())
    room["rooms"] = {"clone": fittings, "gana": fittings}
    store.set_meta(assistant_home.KEY, json.dumps(room))
    assert timer.rewards()["roomGrowthPercent"] == 14
    assert timer.feed()["growth"] == 2.28
    assert timer.water()["growth"] == 6.84
    assert timer.pet()["growth"] == 9.12
    room["rooms"] = {}
    store.set_meta(assistant_home.KEY, json.dumps(room))
    after = timer.rewards()
    assert after["roomGrowthPercent"] == 0 and after["roomGrowthEarned"] == 1.12
    path = tmp_path / "room.calix"
    write_backup(path, store, tmp_path)
    restored = Store(tmp_path / "room-restore.sqlite")
    try:
        restore_backup(read_backup(path), restored, tmp_path)
        assert focus.FocusClock(lambda: restored).rewards() == after
    finally:
        restored.db.close()


def test_growth_migration_keeps_existing_score_then_uses_cumulative_time(clock):
    timer, _, store = clock
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            ("first", "2026-11-29", 600),
            ("second", "2026-11-30", 1800),
            ("gap", "2026-12-02", 600),
        ])
    after_gap = timer.rewards()
    assert after_gap["points"] == 5 and after_gap["streak"] == 1
    assert after_gap["growth"] == 5.9
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("filled", "2026-12-01", 600))
    continued = timer.rewards()
    assert continued["points"] == 6 and continued["streak"] == 4
    assert continued["growth"] == 6.9
    marginal = lambda units: focus.cumulative_focus_growth(units + 100) - focus.cumulative_focus_growth(units)
    assert marginal(0) < marginal(3000) < marginal(6000) == marginal(16_000)


def test_locked_windows_session_pauses_without_crediting_locked_time(clock, monkeypatch):
    timer, time, _ = clock
    monotonic = [100.]
    locked = [False]
    monkeypatch.setattr(focus.time, "monotonic", lambda: monotonic[0])
    timer.session_locked = lambda: locked[0]
    timer.command({"action": "start"})
    monotonic[0] += 10
    time.actual += timedelta(seconds=10)
    assert timer.state()["elapsed"] == 10
    locked[0] = True
    monotonic[0] += 1
    time.actual += timedelta(seconds=1)
    assert not timer.state()["running"]
    with pytest.raises(ValueError, match="Windows 잠금"):
        timer.command({"action": "start"})
    locked[0] = False
    monotonic[0] += 90
    time.actual += timedelta(seconds=90)
    assert timer.state()["elapsed"] == 10
    assert timer.totals()[0]["seconds"] == 10


def test_custom_subjects_and_tasks_survive_reload_and_backup(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    timer, _, store = clock
    assert timer.add_subject("日本語会話") == (["日本語会話"], "日本語会話")
    assert timer.add_subject(" English ") == (["日本語会話", "English"], "English")
    assert timer.add_subject("english") == (["日本語会話", "English"], "English")
    with pytest.raises(ValueError):
        timer.add_subject("invalid\nname")
    assert timer.add_task(" 독서 과제 ") == (["독서 과제"], "독서 과제")
    assert timer.add_task("독서 과제") == (["독서 과제"], "독서 과제")
    with pytest.raises(ValueError):
        timer.add_task("invalid\nname")
    assert focus.FocusClock(lambda: store).subjects() == ["日本語会話", "English"]
    assert focus.FocusClock(lambda: store).tasks() == ["독서 과제"]
    archive = tmp_path / "subject.calix"
    write_backup(archive, store, tmp_path)
    restore_folder = tmp_path / "restore"
    restored = Store(restore_folder / "learning.db")
    try:
        restore_backup(read_backup(archive), restored, restore_folder)
        assert focus.read_subjects(restored) == ["日本語会話", "English"]
        assert focus.FocusClock(lambda: restored).tasks() == ["독서 과제"]
    finally:
        restored.db.close()


def test_achievements_add_sessions_and_keep_personal_daily_best(clock):
    timer, _, store = clock
    def counters():
        summary = timer.achievements()
        assert not any(trial["unlocked"] for trial in summary.pop("hyper_trials"))
        return summary

    assert counters() == {"total_seconds": 0, "active_days": 0, "scenery_days": 0, "hyper_days": 0, "best_day_seconds": 0}
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            ("study", "2026-12-02", 600),
            ("review", "2026-12-02", 120),
            ("older", "2025-01-01", 140),
            ("empty", "2026-12-01", 0),
        ])
    assert counters() == {"total_seconds": 860, "active_days": 2, "scenery_days": 1, "hyper_days": 0, "best_day_seconds": 720}


def test_scenery_days_sum_sessions_per_date_without_a_streak(clock):
    timer, _, store = clock
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            ("start", "2026-11-26", 350),
            ("finish", "2026-11-26", 250),
            ("short", "2026-11-30", 599),
            ("before-midnight", "2026-12-01", 600),
            ("after-midnight", "2026-12-02", 600),
        ])
    assert timer.achievements()["scenery_days"] == 3
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            ("near-four-hours", "2026-11-28", 14_399),
            ("four-hours-part-one", "2026-11-29", 7_200),
            ("four-hours-part-two", "2026-11-29", 7_200),
            ("another-four-hours", "2026-12-03", 14_400),
        ])
    assert timer.achievements()["hyper_days"] == 2


def test_orchard_log_keeps_recent_care_and_rolls_over_without_spending(clock, monkeypatch):
    timer, time, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES(?,?,?)", [
            ("old", "2026-11-18", 600),
            ("part-one", "2026-12-02", 350),
            ("part-two", "2026-12-02", 250),
        ])
    timer.feed()
    timer.pet()
    before = timer.water()

    log = timer.orchard_log()
    assert len(log["days"]) == 14 and log["days"][0]["day"] == "2026-11-19"
    assert log["watered_today"]
    assert log["days"][-1] == {"day": "2026-12-02", "seconds": 600, "meals": 1, "pets": 1}
    assert timer.rewards() == before

    time.actual += timedelta(days=1)
    log = timer.orchard_log()
    assert not log["watered_today"]
    assert log["days"][-1] == {"day": "2026-12-03", "seconds": 0, "meals": 0, "pets": 0}
    assert log["days"][-2]["meals"] == 1


def test_orchard_badges_use_distinct_days_and_real_level_without_writes(clock):
    timer, _, store = clock
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES(?,?,?)", [
            ("one", "2026-11-29", 600),
            ("two", "2026-11-30", 350),
            ("three", "2026-11-30", 250),
            ("four", "2026-12-01", 600),
            ("five", "2026-12-03", 14400),
        ])
        store.db.executemany("INSERT INTO focus_activities VALUES(?,?,?)", [
            ("one", " 試験 ", 1), ("two", " 試験 ", 1), ("three", "Exam", 1),
            ("four", "exam", 0), ("five", "", 0),
        ])
        store.db.execute("INSERT INTO focus_feeding VALUES(?,?,?)", ("2026-11-30", 1, 9))
        store.db.executemany("INSERT INTO focus_petting VALUES(?,?)", [("2026-11-30", 2), ("2026-12-02", 1)])
        store.db.executemany("INSERT INTO focus_rest VALUES(?,?)", [("2026-11-30", 60), ("2026-12-01", 59)])
    store.set_meta("focus_stage", "7")
    timer.set_tier_override(19)
    timer.set_test_days("scenery", 365)
    before = timer.rewards()
    assert timer.orchard_badges() == {
        "meals": 10, "biggest_meal_day": 10, "pets": 3, "pet_days": 2,
        "study_days": 4, "review_days": 2, "activities": 2, "focused_seconds": 16200,
        "best_day_seconds": 14400, "hyper_days": 1, "rest_days": 1, "shared_days": 1,
        "longest_streak": 3, "deep_days": 0, "steady_days": 1, "longest_endurance_streak": 1,
        "longest_hyper_weeks": 0, "level": 8,
    }
    assert timer.rewards() == before


def test_study_history_paginates_all_records(clock):
    timer, time, store = clock
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            (str(i), (time.actual.date() - timedelta(days=i)).isoformat(), 600) for i in range(43)
        ])
    first = timer.history_page(1)
    last = timer.history_page(55)
    assert first["page"] == 1 and first["pages"] == 3 and len(first["rows"]) == 20
    assert last["page"] == 3 and len(last["rows"]) == 3
    assert first["rows"][-1]["day"] > last["rows"][0]["day"]


def test_oath_requires_natural_calix_and_counts_existing_focus_and_earned_hyper(clock):
    timer, time, store = clock
    timer.set_tier_override(19)
    timer.set_test_days("hyper", 300)
    assert "oath" not in timer.achievements()
    timer.set_tier_override(None)
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("prior", "2026-11-29", 600))
    timer.adjust_test_points("set", 41344)
    timer.feed(41345)
    assert timer.rewards()["tier"] == 19
    assert timer.achievements()["oath"]["seconds"] == 600
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("hours", "2026-12-02", 3_600_000))
    assert timer.achievements()["oath"]["rank"] == 0
    with store.db:
        store.db.execute("UPDATE focus_sessions SET seconds = 14400 WHERE id = 'hours'")
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            (str(index), (time.actual.date() + timedelta(days=index)).isoformat(), 14_400)
            for index in range(1, 100)
        ])
    assert timer.achievements()["oath"]["rank"] == 1
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES (?,?,?)", [
            (str(index), (time.actual.date() + timedelta(days=index)).isoformat(), 14_400)
            for index in range(100, 300)
        ])
    assert timer.achievements()["oath"]["hyper_days"] == 300
    assert timer.achievements()["oath"]["rank"] == 3


def test_backup_preserves_focus_records_petting_and_oath_baseline(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    timer, _, store = clock
    day = "2026-12-02"
    key = "a" * 32
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (key, day, 14_400))
        store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (key, "복습", 1))
        store.db.execute("INSERT INTO focus_feeding VALUES (?,?,?)", (day, 1, 4))
    timer.pet()
    timer.water()
    store.set_meta("focus_oath_baseline_seconds", "7200")
    archive = tmp_path / "study.calix"
    write_backup(archive, store, tmp_path)
    destination = tmp_path / "restored"
    destination.mkdir()
    restored = Store(destination / "learning.db")
    try:
        restore_backup(read_backup(archive), restored, destination)
        result = focus.FocusClock(lambda: restored)
        assert result.history() == [{"day": day, "title": "복습", "seconds": 14_400}]
        assert result.rewards()["fed"] == 5
        assert result.rewards()["pets_left"] == 2
        assert result.rewards()["watered_today"]
        assert result.rewards()["growth"] == timer.rewards()["growth"]
        assert result.achievements()["oath"]["seconds"] == 14_400
    finally:
        restored.db.close()


@pytest.mark.parametrize("tier", range(1, focus.CALIX_STAGE + 1))
def test_growth_threshold_to_cent_and_restart(clock, tier):
    timer, _, store = clock
    target = focus.FRUIT_TIERS[tier] * 100
    for delta in (-1, 0, 1):
        store.set_meta("focus_stage", "")  # Simulate migration at each historical score.
        store.set_meta("focus_growth_baseline", f"[0,0,{target + delta}]")
        state = timer.rewards()
        assert state["tier"] == (tier - 1 if delta < 0 else tier)
        assert state == focus.FocusClock(lambda: store).rewards()
        assert state["current"] <= state["growth"]
        assert state["next"] is None or state["growth"] < state["next"]


def test_batch_crossing_all_stages_and_stress_recovery(clock, monkeypatch):
    timer, _, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    timer.adjust_test_points("set", 50000)
    timer.feed(11)
    for _ in range(6):
        timer.stretch_cheek()
    assert timer.rewards()["growth"] == 21.75
    banana = timer.feed()
    assert (banana["tier"], banana["growth"], banana["stress"]) == (1, 24, 0)
    final = timer.feed(banana["balance"])
    assert (final["tier"], final["growth"], final["balance"]) == (19, 100002, 0)
    assert final == focus.FocusClock(lambda: store).rewards()


def test_backup_preserves_daily_stress(clock, tmp_path, monkeypatch):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup
    timer, _, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    timer.feed()
    for _ in range(6):
        timer.stretch_cheek()
    before = timer.rewards()
    archive = tmp_path / "stress.calix"
    write_backup(archive, store, tmp_path)
    timer.water()
    restore_backup(read_backup(archive), store, tmp_path)
    assert timer.rewards() == before

def test_advance_only_on_successful_manual_feed(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup
    timer, time, store = clock
    store.set_meta("focus_growth_baseline", "[0,0,2200]")
    assert timer.pet()["tier"] == 0
    assert timer.water()["tier"] == 0
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("a"*32, "2026-12-02", 36000))
    assert timer.rewards()["growth"] > 70
    assert timer.rewards()["tier"] == 0
    with pytest.raises(ValueError):
        timer.feed(1000)
    time.actual += timedelta(days=1)
    assert focus.FocusClock(lambda: store).rewards()["tier"] == 0
    archive = tmp_path / "pending.calix"
    write_backup(archive, store, tmp_path)
    assert timer.feed()["tier"] == 2
    restore_backup(read_backup(archive), store, tmp_path)
    assert timer.rewards()["tier"] == 0
    assert timer.feed()["tier"] == 2


def test_oath_waits_for_feeding(clock):
    timer, _, store = clock
    calix_cut = focus.FRUIT_TIERS[focus.CALIX_STAGE]
    store.set_meta("focus_growth_baseline", json.dumps([0, 0, (calix_cut - 1) * 100]))
    assert timer.water()["tier"] == 18
    assert "oath" not in timer.achievements()
    assert timer.feed()["tier"] == 19
    assert "oath" in timer.achievements()


def test_single_meal_visible_above_natural_level(clock):
    timer, _, store = clock
    start = timer.set_tier_override(7)
    after = timer.feed()
    assert after["stageGrowth"] == start["current"] + 2
    assert after["growth"] == start["growth"] + 2
    assert focus.FocusClock(lambda: store).rewards() == after


def test_begin_preserves_a_session_paused_before_one_second(clock, monkeypatch):
    timer, _, _ = clock
    monotonic = 100.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: monotonic)
    monkeypatch.setattr(timer, "session_locked", lambda: False)
    config = {"action": "begin", "mode": "free", "preset": "task",
              "work": 25, "short": 5, "long": 15, "activity": "발표 초안"}
    started = timer.command(config)
    assert started["running"] and started["activity"] == "발표 초안"
    monotonic += 0.25
    paused = timer.command({"action": "pause"})
    assert paused["elapsed"] == 0 and paused["session_id"] == started["session_id"]
    with pytest.raises(ValueError):
        timer.command({**config, "activity": "다른 과제"})
    resumed = timer.command({"action": "start"})
    assert resumed["session_id"] == started["session_id"]
    assert resumed["activity"] == "발표 초안"


def test_focus_keeps_course_and_kind_separate_from_the_private_title(clock):
    timer, _, _ = clock
    params = dict(action="begin", mode="pomodoro", work=25, short=5, long=15,
                  activity="비공개 과제, 연구 메모", study_subject="법학, 경제학", study_kind="review")
    for unsafe in ({"study_kind": "메모"}, {"study_subject": "비밀\n메모"}, {"study_subject": 1}):
        with pytest.raises(ValueError):
            timer.command({**params, **unsafe})
    result = timer.command(params)
    assert result["study_subject"] == "법학, 경제학" and result["study_kind"] == "review"
    timer.command({"action": "pause"})
    assert timer.command({"action": "start"})["study_subject"] == "법학, 경제학"
    rest = timer.command({"action": "next"})
    assert rest["study_subject"] == rest["study_kind"] == ""
    timer.command({"action": "next"})
    assert timer.command({"action": "start"})["study_kind"] == "review"
    stopped = timer.command({"action": "reset"})
    assert stopped["study_subject"] == stopped["study_kind"] == ""
    result = timer.command(dict(action="begin", mode="free", work=25, short=5, long=15,
                                activity="숨길 제목, 비고"))
    assert result["study_subject"] == result["study_kind"] == ""


def test_nap_stops_focus_credit_then_resumes(clock, monkeypatch):
    timer, clock_date, _ = clock
    ticks = [100.]
    monkeypatch.setattr(focus.time, "monotonic", lambda: ticks[0])
    def advance(seconds):
        ticks[0] += seconds
        clock_date.actual += timedelta(seconds=seconds)

    timer.command({"action": "start"})
    advance(12)
    asleep = timer.command({"action": "nap_start"})
    assert asleep["napping"] and not asleep["running"] and asleep["elapsed"] == 12
    advance(20)
    assert timer.state()["nap_elapsed_ms"] == 20000
    assert timer.totals()[0]["seconds"] == 12
    assert timer.command({"action": "nap_end"})["running"]
    advance(5)
    assert timer.state()["elapsed"] == 17
    assert timer.state()["nap_elapsed_ms"] == 20000
    assert timer.totals()[0]["seconds"] == 17
    assert timer.command({"action": "reset"})["nap_elapsed_ms"] == 0


def test_nap_can_start_without_focus_and_pauses_when_windows_locks(clock, monkeypatch):
    timer, _, _ = clock
    ticks, locked = [100.], [False]
    monkeypatch.setattr(focus.time, "monotonic", lambda: ticks[0])
    timer.session_locked = lambda: locked[0]
    timer.command({"action": "nap_start"})
    ticks[0] += 4
    assert timer.state()["nap_elapsed_ms"] == 4000
    locked[0] = True
    ticks[0] += 10
    locked_state = timer.state()
    assert not locked_state["napping"] and locked_state["nap_elapsed_ms"] == 4000
    assert not timer.totals()


def test_goal_limit_cost_and_korean_midnight(clock):
    timer, current_date, store = clock
    def save(minutes, allow=False):
        return timer.save_goal({"amount": minutes, "unit": "minutes"}, allow)
    assert save(10)["free"] == 3
    for amount, remaining in [(11,2),(12,1),(13,0)]:
        assert save(amount)["free"] == remaining
    with pytest.raises(ValueError, match=r"^목표를 바꾸려면 2P가 필요합니다\.$"):
        save(14)
    with pytest.raises(ValueError, match="부족"):
        save(14, True)
    assert timer.goal_state()["goal"]["amount"] == 13
    timer.adjust_test_points("set", 5)
    assert save(14, True)["free"] == 0
    assert timer.rewards()["paidBalance"] == 3
    assert timer.rewards()["free"] == 1
    timer.save_goal({"amount": 840, "unit": "seconds"}, True)
    assert timer.rewards()["paidBalance"] == 3
    assert focus.FocusClock(lambda: store).goal_state()["free"] == 0
    current_date.actual += timedelta(days=1)
    assert save(15)["free"] == 2
    assert timer.rewards()["paidBalance"] == 3
    assert timer.adjust_test_points("set", 1)["paidBalance"] == 1

def test_rest_reminder_counts_each_continuous_break(clock, monkeypatch):
    timer, fake_calendar, store = clock
    now = timer.mark
    locked = False
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer.session_locked = lambda: locked

    def advance(seconds):
        nonlocal now
        now += seconds
        fake_calendar.actual += timedelta(seconds=seconds)
        timer.tick()

    assert timer.state()["rest_alert_minutes"] == 10
    data = {"action": "comments", "comments": focus.DEFAULT_COMMENTS, "rest_alert_minutes": 1}
    for invalid in (True, -1, 181, 2.5):
        with pytest.raises(ValueError, match="휴식 알림"):
            timer.command({**data, "rest_alert_minutes": invalid})
    timer.command(data)
    assert focus.FocusClock(lambda: store).state()["rest_alert_minutes"] == 1

    timer.command({"action": "nap_start"})
    advance(59)
    assert timer.take_rest_alert() is None
    advance(1)
    assert timer.take_rest_alert() == 1
    advance(90)
    assert timer.take_rest_alert() is None
    timer.command({"action": "nap_end"})
    timer.command({"action": "nap_start"})
    advance(60)
    assert timer.take_rest_alert() == 1
    timer.command({"action": "nap_end"})

    timer.command({"action": "next"})
    timer.command({"action": "start"})
    advance(30)
    timer.command({"action": "nap_start"})
    advance(29)
    assert timer.take_rest_alert() is None
    timer.command({"action": "nap_end"})
    advance(1)
    assert timer.take_rest_alert() == 1

    timer.command({"action": "pause"})
    timer.command({"action": "start"})
    advance(45)
    locked = True
    advance(20)
    assert timer.take_rest_alert() is None
    locked = False
    timer.command({"action": "start"})
    advance(59)
    assert timer.take_rest_alert() is None
    advance(1)
    assert timer.take_rest_alert() == 1

    timer.command({**data, "rest_alert_minutes": 0})
    timer.command({"action": "pause"})
    timer.command({"action": "start"})
    advance(90)
    assert timer.take_rest_alert() is None


@pytest.mark.parametrize("mode", ["focus", "break", "nap"])
@pytest.mark.parametrize("midnight", [False, True])
def test_whole_minute_survives_fractional_polling(clock, monkeypatch, mode, midnight):
    timer, wall, store = clock
    now = 0.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    origin = datetime(2026, 12, 2, 23, 59, 30, 500000, tzinfo=KST) if midnight else wall.actual
    wall.actual = origin
    timer.command(dict(action="configure", mode="pomodoro", work=1, short=1, long=1))
    timer.command(dict(action="comments", comments=focus.DEFAULT_COMMENTS, rest_alert_minutes=1))
    if mode == "break":
        timer.command({"action": "next"})
    timer.command({"action": "nap_start" if mode == "nap" else "start"})
    for i in range(1, 181):
        now = i / 3
        wall.actual = origin + timedelta(seconds=now)
        timer.tick()
    if mode == "focus":
        totals = timer.totals()
    else:
        totals = [dict(row) for row in store.db.execute("SELECT day, seconds FROM focus_rest ORDER BY day DESC")]
        assert timer.take_rest_alert() == 1
    assert sum(row["seconds"] for row in totals) == 60
    if midnight:
        assert [row["seconds"] for row in totals] == [31, 29]
    if mode != "nap":
        assert timer.state()["finished"]


def test_cancelled_break_cannot_deliver_an_old_reminder(clock, monkeypatch):
    timer, wall, _ = clock
    now = 0.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer.command(dict(action="comments", comments=focus.DEFAULT_COMMENTS, rest_alert_minutes=1))
    timer.command({"action": "nap_start"})
    now = 60.1
    wall.actual += timedelta(seconds=now)
    timer.command({"action": "nap_end"})
    assert timer.take_rest_alert() is None


def test_restore_large_feeding_and_timer_settings(clock, tmp_path):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    timer, _, store = clock
    timer.command(dict(action="configure", mode="free", preset="task", work=45, short=3, long=19))
    timer.command(dict(action="comments", comments=focus.DEFAULT_COMMENTS, rest_alert_minutes=0, count_sleep=True))
    timer.adjust_test_points("set", 100_001)
    timer.feed(100_002)
    path = tmp_path / "timer.calix"
    write_backup(path, store, tmp_path)
    saved = read_backup(path)
    assert saved["focus_feeding"][0]["paid"] == 100_001
    timer.command(dict(action="configure", mode="pomodoro", work=25, short=5, long=15))
    timer.command(dict(action="comments", comments=focus.DEFAULT_COMMENTS, rest_alert_minutes=10, count_sleep=False))
    restore_backup(saved, store, tmp_path)
    restored = focus.FocusClock(lambda: store)
    assert restored.rewards()["fed"] == 100_002
    state = restored.state()
    assert state["count_sleep"] and state["rest_alert_minutes"] == 0
    assert [state[k] for k in ("preset", "work", "short", "long")] == ["task", 45, 3, 19]
    for key in ("focus_config", "focus_count_sleep", "focus_rest_alert"):
        saved.pop(key)
    restore_backup(saved, store, tmp_path)
    assert focus.FocusClock(lambda: store).state()["preset"] == "task"


def test_history_search_filters_before_paging_and_totals(clock):
    timer, time, store = clock
    with store.db:
        for i in range(48):
            key = f"search-{i}"
            day = (time.actual.date() - timedelta(days=i)).isoformat()
            title = "Final Exam / 자료 구조" if i % 2 == 0 else "과제 10%_완료"
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (key, day, 120))
            store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (key, title, 1))
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("second", day, 30))
        store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", ("second", title, 1))
        store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", ("blank", day, 5))
    result = timer.history_page(2, "자료구조 fINaL")
    assert (result["count"], result["pages"], len(result["rows"])) == (24, 2, 4)
    assert result["totalSeconds"] == 24 * 120
    matched = timer.history_page(8, day.replace("-", "/") + " %_")
    assert matched == {"page": 1, "pages": 1, "count": 1, "totalSeconds": 150,
                       "rows": [{"day": day, "title": title, "seconds": 150}]}
    assert timer.history_page(1, day)["totalSeconds"] == 155
    assert timer.history_page(1, "   ") == timer.history_page(1)
    assert timer.history_page(1, "' OR 1=1 --")["count"] == 0
    assert timer.history_page(1, "missing")["totalSeconds"] == 0
    for invalid in (None, 12, ["과제"], "가" * 161):
        with pytest.raises(ValueError):
            timer.history_page(1, invalid)


def test_anki_switch_exit_and_restore(clock, monkeypatch):
    timer, time, store = clock
    now = 100.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer.command(dict(action="configure", mode="pomodoro", activity="계획", work=32, short=7, long=20))
    config = store.get_meta("focus_config")
    assert not timer.observe_anki(None)
    assert timer.observe_anki("영어::독해")
    assert timer.state()["activity"] == "Anki / 영어::독해"
    first = timer.key
    for _ in range(3):
        now += 1
        time.actual += timedelta(seconds=1)
        assert not timer.observe_anki("영어::독해")
        timer.tick()
    assert timer.observe_anki("단어")
    assert timer.key != first and timer.state()["elapsed"] == 0
    now += 2
    time.actual += timedelta(seconds=2)
    assert timer.observe_anki(None)
    assert not timer.active and not timer.key and not timer.state()["anki"]
    assert (timer.mode, timer.work, timer.activity, timer.review) == ("pomodoro", 32 * 60, "계획", False)
    assert timer.totals()[0]["seconds"] == 5
    assert [(r["title"], r["seconds"]) for r in timer.history()] == [("Anki / 영어::독해", 3), ("Anki / 단어", 2)]
    assert store.db.execute("SELECT COUNT(*) FROM focus_activities WHERE review=1").fetchone()[0] == 2
    assert store.get_meta("focus_config") == config


def test_anki_manual_priority_pause_reset_and_rest(clock):
    timer, _, _store = clock
    timer.command({"action": "start"})
    manual_key = timer.key
    assert not timer.observe_anki("A")
    timer.command({"action": "pause"})
    assert not timer.observe_anki("A") and timer.key == manual_key
    timer.command({"action": "reset"})
    assert timer.observe_anki("A")
    timer.command({"action": "pause"})
    assert not timer.observe_anki("A") and not timer.running
    timer.command({"action": "start"})
    assert timer.running and timer.state()["anki"]
    timer.command({"action": "reset"})
    assert not timer.observe_anki("A") and not timer.running
    timer.observe_anki(None)
    assert timer.observe_anki("A")
    timer.command({"action": "nap_start"})
    assert not timer.observe_anki("A") and timer.napping
    timer.observe_anki(None)
    assert timer.napping and not timer.anki_deck


def test_anki_sleep_and_lock_do_not_add_time(clock, monkeypatch):
    timer, time, _store = clock
    now, sleeping, locked = 10.0, 0, False
    timer.session_locked = lambda: locked
    timer.sleep_clock = lambda: sleeping
    timer.count_sleep = True
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    assert timer.observe_anki("A")
    now += 1
    time.actual += timedelta(seconds=1)
    timer.tick()
    sleeping = 180
    now += 180
    time.actual += timedelta(seconds=180)
    assert timer.observe_anki("A")
    locked = True
    now += 1
    time.actual += timedelta(seconds=1)
    assert timer.observe_anki("A")
    assert not timer.active and not timer.observe_anki("A")
    assert timer.totals()[0]["seconds"] == 1


def test_anki_history_week_shares_current_tick_across_search_and_pages(clock, monkeypatch):
    timer, time, store = clock
    elapsed = 16.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: elapsed)
    time.actual = datetime(2026, 12, 7, 0, 0, 1, tzinfo=KST)
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", ("prior", "2026-12-06", 100))
        for i in range(22):
            store.db.execute("INSERT INTO focus_sessions VALUES (?, ?, ?)", (str(i), "2026-12-07", 2))
            subject = f"subject {i}" if i else "Anki 입문"
            store.db.execute("INSERT INTO focus_activities VALUES (?, ?, ?)", (str(i), subject, 0))
    assert timer.observe_anki("일본어::단어")
    elapsed += 3
    time.actual += timedelta(seconds=3)
    page = timer.history_page(2, include_week=True)
    assert page["page"] == 2 and page["count"] == 24
    assert page["currentWeek"] == {"start": "2026-12-07", "seconds": 47}
    assert page["totalSeconds"] == 147
    for _ in range(5):
        elapsed += 1
        time.actual += timedelta(seconds=1)
        assert not timer.observe_anki("일본어::단어")
    assert timer.history_page(1, "anki")["count"] == 2
    filtered = timer.history_page(1, "Anki /", include_week=True)
    assert filtered["totalSeconds"] == 8 and filtered["currentWeek"]["seconds"] == 52
    assert timer.history_page(1, "anki / 일본어")["totalSeconds"] == 8
    assert timer.history_page(1, "Anki / 입문")["count"] == 0
    assert timer.history_page(1, "2026/12/07")["totalSeconds"] == 52
    assert timer.history_page(1, "2026.12.07")["totalSeconds"] == 52
    assert timer.history_page(1, "missing", include_week=True)["currentWeek"] == filtered["currentWeek"]
    assert "currentWeek" not in timer.history_page(1)
    assert timer.observe_anki(None)
    elapsed += 45
    assert timer.history_page(1, include_week=True)["currentWeek"] == filtered["currentWeek"]


def test_anki_history_does_not_credit_time_after_lost_reviewer(clock, monkeypatch):
    timer, time, _ = clock
    elapsed = 8.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: elapsed)
    assert timer.observe_anki("카드 복습")
    elapsed += 2
    time.actual += timedelta(seconds=2)
    page = timer.history_page(1, include_week=True)
    assert page["currentWeek"]["seconds"] == page["totalSeconds"] == 2
    elapsed += 6
    time.actual += timedelta(seconds=6)
    assert timer.history_page(1, include_week=True) == page
    assert not timer.running and timer.anki_deck is None
    assert not timer.key and not timer.elapsed and timer.activity == ""
    assert not timer.observe_anki(None)
    assert timer.observe_anki("영어")
    elapsed += 9
    assert timer.observe_anki(None)
    assert timer.history_page(1, include_week=True) == page
    assert not timer.anki_deck and not timer.key
    assert timer.command({"action": "start"})["running"]


@pytest.fixture
def anki_rewards(clock):
    timer, time, store = clock
    # The house was created on the real KST day before the timer fixture's
    # simulated study. Keep both on that day, away from midnight.
    time.actual = datetime.now(KST).replace(hour=10, minute=0, second=0, microsecond=0)
    # This disposable database receives 1,800 ticks in a single test.
    store.db.execute("PRAGMA synchronous = OFF")
    return timer, time, store


@pytest.mark.parametrize("poll_first", [False, True])
def test_anki_recovers_one_session_across_confirmed_awake_stalls(anki_rewards, monkeypatch, poll_first):
    timer, time, store = anki_rewards
    start = time.actual
    now = 0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    assert timer.observe_anki("단어")
    key = timer.key
    # A blackout in the main event loop can delay both Qt timers. Either can wake first.
    for step in [1] * 185 + [9, 3, 8, 17] + [1] * 916 + [18, 4, 20] + [1] * 620:
        now += step
        time.actual = start + timedelta(seconds=now)
        if not poll_first:
            timer.tick()
        timer.observe_anki("단어")
        timer.tick()
        assert timer.key == key
    assert timer.observe_anki(None)
    assert now == 1800
    assert timer.history_page(1)["totalSeconds"] == now
    assert store.db.execute("SELECT COUNT(*) FROM focus_sessions").fetchone()[0] == 1
    for _ in range(2):
        assert timer.rewards()["points"] == 3
        assert assistant_home.chest_status(store) == 1


def test_anki_pause_persists_through_delayed_poll(clock, monkeypatch):
    timer, time, _ = clock
    now = 0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer.observe_anki("덱")
    key = timer.key
    now += 2
    time.actual += timedelta(seconds=2)
    timer.command({"action": "pause"})
    now += 9
    time.actual += timedelta(seconds=9)
    timer.observe_anki("덱")
    assert (timer.running, timer.key, timer.elapsed) == (False, key, 2)
    timer.command({"action": "start"})
    now += 1
    time.actual += timedelta(seconds=1)
    timer.observe_anki(None)
    assert timer.history_page(1)["totalSeconds"] == 3


def test_anki_switch_fraction_reaches_rewards_without_rounding_each_deck(anki_rewards, monkeypatch):
    timer, time, store = anki_rewards
    now = 0.0
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    timer.observe_anki("영어")
    for n in range(12):
        for _ in range(149):
            now += 1
            time.actual += timedelta(seconds=1)
            timer.observe_anki("영어" if n % 2 == 0 else "일본어")
            timer.tick()
        step = 0.75 if n % 2 == 0 else 1.25
        now += step
        time.actual += timedelta(seconds=step)
        timer.observe_anki("일본어" if n % 2 == 0 else "영어")
    timer.observe_anki(None)
    assert timer.history_page(1)["totalSeconds"] == 1800
    assert timer.rewards()["points"] == 3
    assert assistant_home.chest_status(store) == 1


def test_history_search_matches_display_dates_initials_and_width(clock):
    timer, _, store = clock
    with store.db:
        for i, day in enumerate(["2026-12-02", "2026-12-22", "2026-02-12"]):
            key = f"review-{i}"
            store.db.execute("INSERT INTO focus_sessions VALUES (?,?,?)", (key, day, 100 + i))
            store.db.execute("INSERT INTO focus_activities VALUES (?,?,?)", (key, "Anki / 자료 구조 A-1", 1))
    for term in ("2026. 12. 2.", "2026년 12월 2일", "2026年12月2日", "20261202", "12/2", "１２／０２", "1202"):
        for name in (" ㅈㄹㄱㅈ", " ＡＮＫＩ / 자료구조"):
            assert timer.history_page(1, term + name)["totalSeconds"] == 100, term + name
    assert timer.history_page(1, "A1")["count"] == 0
    assert timer.history_page(1, "A-1")["count"] == 3
    assert timer.history_page(1, "2026-12-2")["count"] == 1


def test_anki_subdeck_change_while_paused_waits_for_resume(clock, monkeypatch):
    timer, time, _ = clock
    now = 10.
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    assert timer.observe_anki("외국어::문법")
    first = timer.key
    now += 2.75
    time.actual += timedelta(seconds=2.75)
    timer.command({"action": "pause"})
    drop = timer.drops.key
    assert first == drop
    assert timer.observe_anki("외국어::회화")
    assert not timer.running and first != timer.key and timer.key
    assert timer.drops.key == drop
    now += 9
    time.actual += timedelta(seconds=9)
    assert not timer.observe_anki("외국어::회화")
    assert timer.history_page(1)["totalSeconds"] == 2
    timer.command({"action": "start"})
    now += .5
    time.actual += timedelta(seconds=.5)
    timer.observe_anki(None)
    assert timer.history_page(1)["totalSeconds"] == 3
    assert timer.history_page(1, "회화")["totalSeconds"] == 1


@pytest.mark.parametrize("cap", [7, 19, 20, 29])
def test_wardrobe_all_reached_forms_and_no_growth_change(clock, cap):
    timer, _, store = clock
    store.set_meta("focus_stage", str(cap))
    before = timer.rewards()
    assert before["appearanceTier"] == cap
    for idx in range(cap + 1):
        assert timer.set_pet_appearance(str(idx)) == {**before, "appearance": str(idx)}
        saved = timer.rewards()
        assert saved["appearance"] == str(idx)
        assert saved["earnedTier"] == cap and saved["growth"] == before["growth"]
    with pytest.raises(ValueError):
        timer.set_pet_appearance(str(cap + 1))
    assert timer.set_pet_appearance(None)["appearance"] is None


@pytest.mark.parametrize("mode", ["level", "growth-score", "growth-rate"])
def test_wardrobe_lower_preview_limits_choices_without_changing_real_pin(clock, mode):
    timer, _, store = clock
    store.set_meta("focus_stage", "29")
    real = timer.set_pet_appearance("19")
    if mode == "growth-score":
        timer.set_growth_preview(mode, focus.FRUIT_TIERS[8])
    else:
        timer.set_tier_override(8)
        if mode == "growth-rate":
            timer.set_growth_preview(mode, 30)
    restart = focus.FocusClock(lambda: store)
    for instance in (timer, restart):
        r = instance.rewards()
        assert (r["tier"], r["appearanceTier"], r["earnedTier"], r["appearance"]) == (8, 8, 29, None)
        for invalid in ("9", "19", "29", "30", "grape", "08", 8, True):
            with pytest.raises(ValueError):
                instance.set_pet_appearance(invalid)
        for idx in range(9):
            assert instance.set_pet_appearance(str(idx))["appearance"] == str(idx)
            assert instance.rewards()["appearance"] == str(idx)
        assert instance.set_pet_appearance(None)["appearance"] is None
        assert store.get_meta("focus_pet_appearance") == store.get_meta("focus_pet_pin") == "19"
    assert restart.set_tier_override(None) == real


def test_preview_auto_form_and_unlocked_grape_are_local(clock):
    timer, _, store = clock
    store.set_meta("focus_stage", "29")
    store.set_meta("focus_grape", "1")
    real = timer.set_pet_appearance("0")
    assert timer.set_tier_override(0)["appearance"] == "0"
    with pytest.raises(ValueError):
        timer.set_pet_appearance("1")
    assert timer.set_pet_appearance("grape")["appearance"] == "grape"
    assert focus.FocusClock(lambda: store).rewards()["appearance"] == "grape"
    timer.set_pet_appearance(None)
    assert focus.FocusClock(lambda: store).rewards()["appearance"] is None
    assert timer.set_tier_override(None) == real


def test_wardrobe_preview_caps_all_30_levels(clock):
    timer, _, store = clock
    store.set_meta("focus_stage", "29")
    real = timer.set_pet_appearance("19")
    for stage in reversed(range(len(focus.FRUIT_TIERS))):
        r = timer.set_tier_override(stage)
        assert (r["tier"], r["appearanceTier"], r["earnedTier"]) == (stage, stage, 29)
        assert r["appearance"] == ("19" if stage >= 19 else None)
        assert timer.set_pet_appearance(str(stage))["appearance"] == str(stage)
        with pytest.raises(ValueError):
            timer.set_pet_appearance(str(stage + 1))
        assert timer.rewards()["appearance"] == str(stage)
    assert timer.set_tier_override(None) == real


def test_wardrobe_preview_never_overwrites_genuine_pet(clock):
    timer, _, store = clock
    store.set_meta("focus_stage", "7")
    timer.set_pet_appearance("5")
    real = timer.rewards()
    for cap in (19, 29):
        assert timer.set_tier_override(cap)["appearanceTier"] == cap
        for i in range(8, cap + 1):
            timer.set_pet_appearance(str(i))
            assert timer.rewards()["appearance"] == str(i)
        assert store.get_meta("focus_pet_appearance") == "5"
        with pytest.raises(ValueError):
            timer.set_pet_appearance(str(cap + 1))
        assert timer.set_tier_override(None) == real
    timer.set_growth_preview("growth", focus.FRUIT_TIERS[19])
    assert timer.rewards()["appearanceTier"] == 19
    timer.set_pet_appearance("19")
    timer.set_growth_preview("growth", None)
    assert timer.rewards() == real


@pytest.mark.parametrize("target", range(1,len(focus.FRUIT_TIERS)))
def test_feed_switches_equipped_current_form_at_every_boundary(clock,target,monkeypatch):
    timer,_,store=clock
    monkeypatch.setattr(focus,"randbelow",lambda _: 1)
    start=focus.FRUIT_TIERS[target]*100-focus.FEED_GROWTH
    store.set_meta("focus_stage",str(target-1))
    store.set_meta("focus_growth_baseline",json.dumps([0,0,start]))
    store.set_meta(focus.CARRY_KEY,"0")
    timer.set_pet_appearance(str(target-1))
    after=timer.feed()
    assert after["tier"]==after["earnedTier"]==target
    assert after["appearance"] is None
    assert after["current"]==focus.FRUIT_TIERS[target]
    photo = json.loads(store.get_meta("grad.photo/2026-12-02/harvest"))
    assert photo["stage"] == target and not photo["appearance"]
    assert focus.FocusClock(lambda:store).rewards()["appearance"] is None


def test_selected_previous_skin_survives_but_current_skin_follows_batch_feed(clock, monkeypatch):
    timer, _, store = clock
    monkeypatch.setattr(focus, "randbelow", lambda _: 1)
    timer.adjust_test_points("set", 90)
    timer.set_pet_appearance("0")
    assert timer.feed(36)["appearance"] is None
    assert timer.rewards()["earnedTier"] == 2
    timer.set_pet_appearance("0")
    assert timer.feed(40)["earnedTier"] == 3
    assert timer.rewards()["appearance"] == "0"
    assert timer.set_pet_appearance(None)["tier"] == 3


@pytest.mark.parametrize("stage", range(1, len(focus.FRUIT_TIERS)))
def test_reopened_legacy_appearance_uses_earned_stage_without_a_meal(clock, stage):
    timer, _, store = clock
    store.set_meta("focus_stage", str(stage))
    store.set_meta("focus_growth_baseline", json.dumps([0, 0, focus.FRUIT_TIERS[stage] * 100]))
    store.set_meta(focus.CARRY_KEY, "0")
    # Old clients stored the form without saying when it was selected.
    for stale in {str(stage - 1), "0"}:
        store.set_meta("focus_pet_appearance", stale)
        state = timer.rewards()
        assert state["appearance"] is None
        assert state["earnedTier"] == state["tier"] == stage
        assert state["growth"] == focus.FRUIT_TIERS[stage]
        assert state["fed"] == 0
        assert focus.FocusClock(lambda: store).rewards() == state
    # Choosing the same sprite deliberately after repair is still supported.
    assert timer.set_pet_appearance("0")["appearance"] == "0"
    assert focus.FocusClock(lambda: store).rewards()["appearance"] == "0"
    assert timer.set_pet_appearance(None)["appearance"] is None


def test_grape_is_current_only_at_first_stage_and_can_be_selected_later(clock):
    timer, _, store = clock
    store.set_meta("focus_stage", "0")
    store.set_meta("focus_growth_baseline", "[0,0,2200]")
    store.set_meta(focus.CARRY_KEY, "0")
    store.set_meta("focus_grape", "1")
    assert timer.set_pet_appearance("grape")["appearance"] == "grape"
    assert timer.feed()["tier"] == 1
    assert timer.rewards()["appearance"] is None
    store.set_meta("focus_pet_appearance", "grape")
    assert timer.rewards()["appearance"] is None
    timer.set_pet_appearance("grape")
    assert focus.FocusClock(lambda: store).rewards()["appearance"] == "grape"
    assert timer.set_pet_appearance(None)["appearance"] is None
    assert timer.rewards()["grape"]


def test_restore_legacy_backup_does_not_reuse_local_pet_pin(clock, tmp_path):
    from learning_calendar import local_backup

    timer, _, store = clock
    store.set_meta("focus_stage", "1")
    store.set_meta("focus_pet_appearance", "0")
    store.set_meta("focus_growth_baseline", "[0,0,3400]")
    old = local_backup._personal_records(store)
    assert "focus_pet_pin" not in old
    assert old["focus_pet_appearance"] == ""
    old["focus_pet_appearance"] = "0"  # Raw, pre-patch backup.
    timer.set_pet_appearance("0")
    assert store.get_meta("focus_pet_pin") == "0"
    local_backup.restore_backup(old, store, tmp_path)
    assert not store.get_meta("focus_pet_pin")
    assert timer.rewards()["appearance"] is None
    assert timer.rewards()["growth"] == 34


@pytest.mark.parametrize("choice,pin", [("0", "1"), ("0", ""), ("0", 0), ("1", "1"), ("14", "14"), ("grape", "grape")])
def test_invalid_pet_pins_cannot_override_or_unlock(clock, choice, pin):
    from learning_calendar import cloud_snapshot as snap

    timer, _, store = clock
    store.set_meta("focus_stage", "1")
    snapshot = snap.capture(store)
    snapshot["records"].update(focus_pet_appearance=choice, focus_pet_pin=pin)
    with pytest.raises(snap.CloudError):
        snap.validated(snapshot, store)
    assert timer.rewards()["appearance"] is None
