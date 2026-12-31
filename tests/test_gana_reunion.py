"""The Gana coda is offline, profile scoped and never deletes the selected actor."""
from datetime import date, datetime, timedelta
from itertools import product
import json
from pathlib import Path
import sqlite3
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar import (
    assistant_bond, assistant_home, cloud_merge, cloud_portable, companion, focus_assistant,
    gana_reunion as story, graduation, graduation_album as album, home_memories, planner,
)
from learning_calendar.calix_cloud_client import CloudError
from learning_calendar.gana_dialogue import dates, letter
from learning_calendar.models import KST

DAY = "2025-02-15"
NOW = datetime(2025, 2, 15, 22, 30, tzinfo=KST)


@pytest.fixture
def game(tmp_path, monkeypatch):
    monkeypatch.setattr(focus_assistant, "has_gana_patch", lambda _: True)
    monkeypatch.setattr(story, "_today", lambda: NOW)
    api = EngineAPI(tmp_path)
    api.settings.update(graduation_year=2025, graduation_month=2)
    api.store.set_meta("onboarding_finished_on", (NOW.date() - timedelta(days=1446)).isoformat())
    with api.store.db:
        api.store.db.execute("INSERT INTO focus_sessions VALUES('saved',?,600)", (DAY,))
        api.store.db.execute("INSERT INTO focus_activities VALUES('saved','Private',1)")
    api.dispatch("graduation.confirm", dict(date=DAY, confirmed=True))
    companion.update(api.folder, api.store, 0, dict(resident="gana", assistant="gana", migrated=True))
    try:
        yield api
    finally:
        api.close()


def binding(api):
    return dict(context=planner.context(api.store), day=DAY)


def call(api, action, **extra):
    return api.dispatch("graduation.gana." + action, {**binding(api), **extra})


def finish(api):
    head = dict(line=story.FINAL_CARD, answers=[0]*16, round=0, face=0, coda=0, elapsed=0)
    api.dispatch("graduation.bookmark", dict(**binding(api), resident="gana", head=head))
    return call(api, "finish")


def play(api, pair, view=None, capture=None):
    view = view or call(api, "approve")
    history, choices = [], iter(pair)
    while view["phase"] == "reunion":
        if capture:
            capture(view)
        beat = view["beat"]
        history.append(beat)
        args = {"reply": next(choices)} if "options" in beat else {}
        view = call(api, "advance", step=view["step"], **args)
        assert len(history) < 80
    assert view["phase"] == "complete"
    return history, view


@pytest.mark.parametrize("pair", list(product(range(3), repeat=2)))
def test_all_choices_commit_before_render(game, pair):
    assert finish(game)["phase"] == "absent"
    req = call(game, "request")
    assert req == call(game, "request") and req["letter"] == letter()
    start = call(game, "approve")
    assert start == call(game, "approve")
    assert start["beat"] == dict(text="……", face="voice")
    def resume(view):
        assert story.bootstrap(game) == view
        if "options" in view["beat"]:
            with pytest.raises(ValueError):
                call(game, "advance", step=view["step"])
    beats, done = play(game, pair, start, resume)
    assert done["together"] == 1447
    assert call(game, "finish") == call(game, "approve") == call(game, "request") == done
    assert all(b["face"] == "voice" for b in beats[:6]) and beats[6]["face"] == "found"
    questions = [i for i, b in enumerate(beats) if "options" in b]
    assert len(questions) == 2
    first, second = questions
    assert beats[first]["options"][0] == "아직 실감이 안 나."
    assert beats[first+1]["text"] == ("……저도 그래요.", "……저한테요?", "……")[pair[0]]
    assert beats[second+1]["text"] == ("……정말?", "……너도?", "……응.")[pair[1]]
    lines = [b.get("text") for b in beats]
    assert "……아직 오늘이에요?" in lines and "아까 제가 마지막에 하려던 말 있잖아요." in lines
    assert "졸업하고 나니까 어떠세요?" in lines and not any("부모님" in (s or "") for s in lines)
    assert "아까 캘릭스 끄려고 하셨죠?" in lines
    if pair == (2, 0):
        assert lines[first+1:first+4] == ["……", "……저도요.", "……저도 정말……"]
        assert lines[second+1:second+5] == ["……정말?", "……", "……응.", "……고마워."]
        assert lines[second-8:second] == ["……있잖아.", "나 있잖아……", "……", "졸업하고 나서도……",
            "……네 옆에 있고 싶어.", "공부 안 해도 좋으니까……", "……아무것도 안 해도 좋으니까……", "……그냥 같이 있으면 안 될까?"]


@pytest.mark.parametrize("delta,expected", [
    (0,"오늘"), (1,"어제"), (2,"십칠 일이에요?"), (3,"사흘이나"), (4,"나흘이나"),
    (5,"닷새나"), (6,"엿새나"), (7,"그동안"), (29,"그동안"), (30,"오랜만"), (-1,"오랜만"),
])
def test_calendar(delta, expected):
    other = (NOW + timedelta(days=delta)).date().isoformat()
    assert expected in " ".join(dates(DAY, other))
    assert "오랜만" in dates(None, other)[0]


def test_midnight_offline_facts_and_frozen_approval(game, monkeypatch):
    game.store.set_meta("graduation_confirmed_facts/"+DAY, json.dumps(
        dict(language=True, commute=True, attended=True, family=True)))
    finish(game)
    assert call(game, "request")["letter"] == letter(True, True)
    monkeypatch.setattr(story, "_today", lambda: NOW + timedelta(days=2, hours=1))
    now = call(game, "approve")
    monkeypatch.setattr(story, "_today", lambda: NOW + timedelta(days=40, hours=1))
    beats, done = play(game, (0, 1), now)
    lines = [b.get("text") for b in beats]
    assert "오늘이…… 십칠 일이에요?" in lines and "……이틀이나 지났네요." in lines
    assert "그날 제가 마지막에 하려던 말 있잖아요." in lines
    assert "……다행이다." in lines and any("부모님" in (s or "") for s in lines)
    assert "왜 아직도 안 주무시고 계세요?" in lines
    assert done["together"] == 1449


def test_bedtime_and_day_rollover(game):
    for h, expected in ((0, True), (4, True), (5, False), (22, False), (23, True)):
        assert story.late(game.store, NOW.replace(hour=h, minute=0)) is expected
    with game.store.db:
        game.store.db.execute("INSERT INTO planner_items(kind,id,data) VALUES('day',?,?)",
                              (DAY, json.dumps(dict(bed="21:30", wake="07:00"))))
    assert story.late(game.store, NOW)
    assert not story.late(game.store, NOW.replace(hour=20))
    assert story.late(game.store, NOW.replace(hour=6))


def test_no_missing_or_inferred_date(game):
    store = game.store
    ending = story._read(store)
    ending["snapshot"].update(first_use=None, first_record=None)
    store.set_meta("onboarding_finished_on", "")
    assert story._met(store, ending, DAY) is None
    store.set_meta(album.ARCHIVE+DAY, '{"days":1447}')
    assert story._met(store, ending, DAY) == (NOW.date() - timedelta(days=1446)).isoformat()
    store.set_meta("gana_first_met_on", DAY)
    assert story._met(store, ending, DAY) == DAY
    assert album.days_together(DAY, DAY) == 1


def test_only_positive_evidence_migrates(game):
    store = game.store
    key = album.BOOK + DAY + "/gana"
    assert story.bootstrap(game) is None
    with pytest.raises(ValueError):
        call(game, "finish")
    game.dispatch("graduation.progress", dict(scene=6, complete=True))
    companion.update(game.folder, store, 1, dict(assistant="off"))
    store.set_meta(album.BOOK + DAY + "/clone", '{"head":null}')
    for old in ("", "broken", "{}", '{"head":{"line":1300}}', '{"head":null,"version":2}'):
        store.set_meta(key, old)
        assert story.bootstrap(game) is None
    store.set_meta(key, '{"head":null}')
    assert story.bootstrap(game)["phase"] == "absent"
    call(game, "request")
    assert story.bootstrap(game)["phase"] == "requested"
    play(game, (1, 1))
    assert story.bootstrap(game)["phase"] == "complete"
    assert companion.read(game.folder, store)["assistant"] == "off"


def test_actions_are_atomic_and_guarded(game, monkeypatch):
    original = game.store.set_meta
    finish(game)
    call(game, "request")
    def broken(key, value, **opts):
        original(key, value, **opts)
        raise sqlite3.OperationalError("disk full")
    monkeypatch.setattr(game.store, "set_meta", broken)
    with pytest.raises(sqlite3.OperationalError):
        call(game, "approve")
    assert story.bootstrap(game)["phase"] == "requested"
    monkeypatch.setattr(game.store, "set_meta", original)
    begin = call(game, "approve")
    again = call(game, "advance", step=begin["step"])
    assert again == call(game, "advance", step=begin["step"])
    assert again == call(game, "approve")
    for fields in [dict(day="2023-01-02"), dict(context="another"), dict(step=79), dict(step=True), dict(reply=0)]:
        with pytest.raises(ValueError):
            call(game, "advance", **{"step": again["step"], **fields})
    assert story.bootstrap(game) == again
    monkeypatch.setattr(focus_assistant, "has_gana_patch", lambda _: False)
    with pytest.raises(ValueError):
        call(game, "approve")


def test_absence_is_a_view_not_an_uninstall(game):
    store = game.store
    ctx = dict(context=planner.context(store))
    pref = companion.read(game.folder, store)
    before = game.dispatch("focus.home.read", dict(assistant="gana"))
    records = (assistant_bond.KEY, assistant_home.KEY, home_memories.KEY, "onboarding_finished_on")
    def saved():
        return ([store.get_meta(key) for key in records], list(store.db.execute("SELECT * FROM focus_sessions")),
                list(store.db.execute("SELECT * FROM focus_activities")))
    baseline = saved()
    finish(game)
    assert story.away(store)
    visible = game.dispatch("companion.read", ctx)
    assert visible["vacant"] and not visible["ganaUnlocked"] and visible["assistant"] == "off"
    assert "gana" not in (visible["resident"], visible["assistant"])
    for method in ("focus.home.read","focus.home.memories","focus.home.interact","focus.bond.read","focus.bond.interact"):
        with pytest.raises(ValueError):
            game.dispatch(method, dict(assistant="gana", **ctx))
    with pytest.raises(ValueError):
        game.dispatch("companion.save",dict(revision=1,patch={"resident":"gana"}, **ctx))
    assert game.dispatch("focus.assistant", {}) is None
    assert game.dispatch("focus.assistant.art", {}) is None
    assert game.dispatch("focus.home.read", dict(assistant="vacant", **ctx))["layout"] == before["layout"]
    with pytest.raises(ValueError):
        game.dispatch("focus.home.interact", dict(assistant="vacant", action="world_end", **ctx))
    assert game.dispatch("focus.bond.read", dict(assistant="clone"))["assistant"] == "clone"
    assert companion.read(game.folder, store) == pref
    call(game, "request")
    play(game, (2, 0))
    assert not story.away(store) and game.dispatch("companion.read", ctx)["resident"] == "gana"
    assert game.dispatch("focus.home.read", dict(assistant="gana"))["layout"] == before["layout"]
    assert saved() == baseline


def test_sync_complete_is_absorbing(game):
    finish(game)
    initial = cloud_portable.capture(game, {})
    call(game, "request")
    play(game,(2,0))
    done = cloud_portable.capture(game, {})
    goal = done["graduation"]
    cloud_portable.validate_ending(goal)
    for a,b,old in [(initial, done, done), (done, initial, done), (initial, done, {}), (done, initial, {})]:
        assert cloud_merge._portable(a,b,old)["graduation"] == goal
    with game.store.db:
        cloud_portable.restore(game.store, initial, {"courses": [], "events": []})
    assert story.bootstrap(game)["phase"] == "complete"
    for patch in ({"step":100}, {"answers":[False,2]}, {"phase":"absent"}, {"note":"unsafe"}):
        with pytest.raises(CloudError):
            cloud_portable.validate_ending({**goal, story.FIELD:{**goal[story.FIELD], **patch}})
