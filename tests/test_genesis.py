"""The reader never grants a reward or edits a personal detail."""
from json import dumps, loads

import pytest

from learning_calendar import assistant_home as home, genesis, planner
from learning_calendar.orchard_space import SPACE_DESTINATIONS
from learning_calendar.storage import Store


@pytest.fixture
def profile(tmp_path, monkeypatch):
    monkeypatch.setattr(home, "today_key", lambda: "2026-12-26")
    store = Store(tmp_path / "calix-story.sqlite")
    home.ensure_home(store)
    yield store
    store.close()


def unlock(store, count):
    p = home.read_home(store)
    p.update(route_done=count, route_verified=count, world_end=count >= 4,
             return_stops=list(SPACE_DESTINATIONS)[:3] if count >= 7 else [])
    store.set_meta(home.KEY, dumps(p))


def send(store, action="open", stage=0, **params):
    return genesis.dispatch(store, {"nickname": "  Ray  "}, None, action,
                            {"stage": stage, "context": planner.context(store), **params})


def test_cast_persists_without_changing_credits_dates_health_or_place(profile):
    unlock(profile, 8)
    current = profile.get_meta(home.KEY)
    profile.set_meta("onboarding_finished_on", "2024-01-15")
    profile.set_meta("genesis_departed", "2025-01-30")
    profile.set_meta("planner_health", "untouched")
    opening = send(profile)
    assert opening["form"] is None and opening["player"] == "Ray"
    assert opening["position"] is None and "days" not in opening
    assert (opening["firstUse"], opening["departure"]) == ("2024-01-15", "2025-01-30")
    assert send(profile, "cast", form="male") == "male"
    position = dict(chapter=6, line=5)
    send(profile, "save", 4, position=position)
    assert send(profile, stage=4)["position"] == position
    assert send(profile, "cast", 4, form="female") == "female"
    assert send(profile, stage=4)["position"] == position
    assert send(profile, stage=7)["form"] == "female"
    assert send(profile, stage=7)["position"] is None
    assert profile.get_meta("planner_health") == "untouched"
    assert profile.get_meta(home.KEY) == current
    assert set(loads(profile.get_meta(genesis.KEY))) == {"form", "4", "version"}


def test_never_writes_into_the_next_account(profile, tmp_path):
    other = Store(tmp_path / "other.sqlite")
    try:
        for store in profile, other:
            unlock(store, 5)
        send(profile, "cast", form="male")
        send(other, "cast", form="female")
        old = planner.context(profile)
        for action in ("cast", "save", "clear"):
            with pytest.raises(ValueError, match=planner.STALE):
                send(other, action, context=old, form="male", position={"chapter": 1, "line": 11})
        assert send(other)["form"] == "female" and send(other)["position"] is None
        assert send(profile)["form"] == "male"
    finally:
        other.close()


@pytest.mark.parametrize("value", ["", None, True, 1, "unknown", ["female"], {"value": "female"}])
def test_reject_unconfirmed_or_malformed_cast(profile, value):
    unlock(profile, 1)
    send(profile, "cast", form="female")
    with pytest.raises(ValueError):
        send(profile, "cast", form=value)
    assert send(profile)["form"] == "female"


def test_separate_legacy_completion_and_verified_scenes(profile):
    unlock(profile, 8)
    send(profile, "clear", 7)
    assert send(profile,"pending")["scene"] == "home"
    state = home.read_home(profile)
    state["route_verified"] = 1
    profile.set_meta(home.KEY, dumps(state))
    assert send(profile,"pending") is None
    assert send(profile)["form"] is None
    for stage in [1, 2, 7, 8, -1, True, 2.0]:
        with pytest.raises(ValueError):
            send(profile, stage=stage)
    with pytest.raises(ValueError):
        send(profile, "clear", 1)
    assert home.read_home(profile) == state


@pytest.mark.parametrize("value", [
    {"chapter": -1, "line": 0}, {"chapter": 1, "line": -1}, {"chapter": True, "line": 1},
    {"chapter": 1, "line": False}, {"chapter": 2, "line": 0}, {"chapter": 1,"line":1000},
    {"chapter": 1, "line": 1, "text": "private"}, {}, [], 1, None,
])
def test_only_positions_in_a_chapter_in_the_given_slot_can_be_saved(profile, value):
    unlock(profile, 1)
    with pytest.raises(ValueError):
        send(profile, "save", position=value)
    assert send(profile)["position"] is None


def test_first_exit_once_cancel_reopen_replay(profile):
    unlock(profile, 8)
    initial = profile.get_meta(home.KEY)
    send(profile, "cast", form="female")
    send(profile, "save", 7, position={"chapter": 10, "line": 52})
    assert send(profile, "pending") is None
    send(profile, "clear", 7)
    assert send(profile, stage=7)["position"] is None
    assert send(profile, "pending")["scene"] == "home"
    assert send(profile, "goodnight", 7) is False
    assert send(profile, "home", 7)
    assert not send(profile, "home", 7)
    send(profile, "clear", 7)
    assert send(profile, "pending")["scene"] == "goodnight"
    assert send(profile, "goodnight", 7)
    assert not send(profile, "goodnight", 7)
    send(profile, "clear", 7)
    assert send(profile, "pending") is None
    assert send(profile)["form"] == "female"
    assert profile.get_meta(home.KEY) == initial


def test_title_uses_only_real_past_and_current_focus_totals(profile):
    unlock(profile, 8)
    with profile.db:
        profile.db.executemany("INSERT INTO focus_sessions(id,day,seconds) VALUES(?,?,?)", [
            ("1", "2026-12-26", 59), ("2", "2026-12-26", 61),
            ("3", "2026-12-22", 864), ("4", "2026-12-20", 0),
            ("5", "2025-02-29", 600), ("6", "2026-12-27", 160),
        ])
    profile.set_meta("onboarding_finished_on", "2025-02-29")
    profile.set_meta("genesis_departed", "oops")
    info = send(profile, stage=7)
    assert info["firstUse"] is None and info["departure"] is None
    assert info["days"] == [{"day": "2026-12-22", "seconds": 864},
                            {"day": "2026-12-26", "seconds": 120}]
    assert "days" not in send(profile, stage=6)


def test_ending_is_not_opened_just_by_caller_supplying_stage_zero(profile):
    class Empty:
        @staticmethod
        def tier_override():
            return None
        @staticmethod
        def growth_preview():
            return None
        @staticmethod
        def rewards():
            return {"earnedTier": 0, "growth": 0}
    with pytest.raises(ValueError, match="항로 진입"):
        genesis.dispatch(profile, {}, Empty(), "open", {"stage": 0})
    assert profile.get_meta(genesis.KEY, None) is None

def test_story_positions_merge_without_replaying_endings(profile):
    from learning_calendar.cloud_merge import _story
    a = {genesis.KEY: {"version": 1, "after": "done", "form": "female", "0": {"chapter": 1, "line": 0},
                        "4": {"chapter": 5, "line": 30}}, genesis.DEPARTURE: "2026-12-24"}
    b = {genesis.KEY: {"version": 1, "after": "home", "4": {"chapter": 6, "line": 1},
                        "7": {"chapter": 11, "line": 11}}, genesis.DEPARTURE: "2026-12-25"}
    x, y = {}, {}
    _story(x, a, b, {})
    _story(y, b, a, {})
    assert x == y
    assert x[genesis.DEPARTURE] == "2026-12-24"
    reader = x[genesis.KEY]
    assert reader == {**a[genesis.KEY], "4": b[genesis.KEY]["4"], "7": b[genesis.KEY]["7"]}
    for old in ({}, x):
        merged = {}
        _story(merged, x, {}, old)
        assert merged == x
    replay = {genesis.KEY: {**reader, "4": {"chapter": 5, "line": 3}}}
    del replay[genesis.KEY]["0"]
    merged = {}
    _story(merged, x, replay, x)
    assert merged[genesis.KEY] == replay[genesis.KEY]
    profile.set_meta(genesis.KEY, dumps(reader))
    profile.set_meta(genesis.DEPARTURE, x[genesis.DEPARTURE])
    assert genesis.portable(profile) == x
    assert send(profile, "library")["after"] is None
    unlock(profile, 8)
    assert send(profile, "library")["after"] == "done"


@pytest.mark.parametrize("bad", [{"version": True}, {"form": "other"}, {"after": ["done"]},
                                  {"2": {"chapter": 8, "line": 0}}, {"file": "private"},
                                  {"4": {"chapter": 5, "line": 0, "path": "not-for-cloud"}}])
def test_story_import_strictly_limited(bad):
    with pytest.raises(ValueError):
        genesis.validate({"version": 1, **bad})
