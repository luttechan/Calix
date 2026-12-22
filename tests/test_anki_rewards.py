"""Deck completion proof, time rewards and atomic daily claims."""

from datetime import date, datetime, time, timedelta
import json

import pytest

from learning_calendar import anki, anki_rewards, assistant_home, focus
from learning_calendar import secure_db as sqlite3
from learning_calendar.models import KST
from learning_calendar.storage import Store


@pytest.fixture
def store(tmp_path):
    db = Store(tmp_path / "deck-rewards.db")
    assistant_home.ensure_home(db)
    yield db
    db.db.close()


def test_anki_only_graded_finished_direct_decks_count(monkeypatch):
    day = "2026-12-15"
    first_ms = int(datetime.combine(date.fromisoformat(day), time.min, tzinfo=KST).timestamp()) * 1000
    names = {"부모": 1, "부모::끝": 2, "부모::빈 덱": 3, "새 카드": 4, "학습 중": 5,
             "복습 중": 6, "누락": 7, "유효하지 않음": 8, "어제": 9, "기타": 10,
             "끝난 덱": 11, "이미 받음": 12, "내일": 13}
    cards = {n: [100 + i] for n, i in names.items() if i not in (1, 3)}
    stats = {str(i): dict(new_count=0, learn_count=0, review_count=0, total_in_deck=99) for i in names.values() if i != 7}
    for i, key in enumerate(("new_count", "learn_count", "review_count"), 4):
        stats[str(i)][key] = 1
    stats["2"]["total_in_deck"] = 1000
    stats["8"]["learn_count"] = False
    received = set()

    def request(action, params=None):
        if action == "findCards":
            assert params["query"] == "rated:2"
            return [c for ids in cards.values() for c in ids]
        if action == "deckNamesAndIds":
            return names
        if action == "getDecks":
            return cards
        if action == "getDeckStats":
            assert not set(params["decks"]) & {"부모", "부모::빈 덱", "이미 받음"}
            return stats
        if action == "cardReviews":
            raise ValueError("Older add-on")
        assert action == "getReviewsOfCards"
        received.update(params["cards"])
        return {str(c): [dict(id=first_ms + {109: -1, 113: 86400000}.get(c, 0),
                              ease=0 if c == 110 else 4)] for c in params["cards"]}

    monkeypatch.setattr(anki, "_request", request)
    assert anki.completed_decks(day, {12}) == {2: 1, 11: 1}
    assert received == {102, 109, 110, 111, 113}


def test_anki_empty_collection_or_unanswered_deck_never_earns(monkeypatch):
    def request(action, params):
        assert action == "findCards"
        return []

    monkeypatch.setattr(anki, "_request", request)
    assert not anki.completed_decks("2026-12-15", set())


def test_anki_two_decks_plus_thirty_minutes_survive_restart_and_spending(store):
    day = assistant_home.today_key()
    timer = focus.FocusClock(lambda: store)
    assert timer.rewards()["points"] == 0
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", ("a", day, 1799))
        store.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", ("a", "Anki / A"))
    assert anki_rewards.grant(store, day, {7: 99}) == {7: 3}
    assert assistant_home.chest_status(store) == 3
    assert anki_rewards.grant(store, day, {7: 1000}) == {}
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", ("b", day, 1))
        store.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", ("b", "Anki / B"))
    assert anki_rewards.grant(store, day, {7: 99, 8: 1}) == {8: 3}
    assert assistant_home.chest_status(store) == 7
    assert timer.rewards()["points"] == 3
    assert assistant_home.read_chest_seconds(store) == 1800
    assert assistant_home.chest_status(store, "remove", 1) == 6
    with store.db:
        store.db.execute("UPDATE focus_activities SET title='Anki / 바뀐 이름' WHERE id='a'")
    again = Store(store.path)
    try:
        assert anki_rewards.grant(again, day, {8: 1, 7: 2000}) == {}
        assert assistant_home.chest_status(again) == 6
        assert anki_rewards.read(again) == {day: {"7": 3, "8": 3}}
    finally:
        again.db.close()


def test_anki_on_next_day_same_deck_can_earn_again(store, monkeypatch):
    day = assistant_home.today_key()
    tomorrow = (date.fromisoformat(day) + timedelta(days=1)).isoformat()
    assert anki_rewards.grant(store, day, {1: 30}) == {1: 3}
    monkeypatch.setattr(assistant_home, "today_key", lambda: tomorrow)
    assert anki_rewards.grant(store, day, {2: 1}) == {}  # yesterday's slow response
    assert anki_rewards.grant(store, tomorrow, {1: 1000}) == {1: 13}
    assert assistant_home.chest_status(store) == 16


def test_anki_ledger_and_house_rollback_together(store):
    day = assistant_home.today_key()
    before = store.get_meta(assistant_home.KEY)
    store.db.execute("""
        CREATE TRIGGER fail_save BEFORE INSERT ON meta
        WHEN new.key='assistant_homes' BEGIN SELECT RAISE(ABORT, 'write failed'); END
    """)
    with pytest.raises(sqlite3.IntegrityError):
        anki_rewards.grant(store, day, {9: 300})
    assert store.get_meta(assistant_home.KEY) == before
    assert anki_rewards.read(store) == {}
    assert assistant_home.read_chest_seconds(store) is None


@pytest.mark.parametrize("bad", [[], {"bad": [9]}, {"2026-01-01": [True]}, {"2026-01-01": [1, 1]}])
def test_anki_corrupt_claims_are_not_reissued(store, bad):
    day = assistant_home.today_key()
    store.set_meta(anki_rewards.KEY, json.dumps(bad))
    before = store.get_meta(assistant_home.KEY)
    with pytest.raises(ValueError):
        anki_rewards.grant(store, day, {9: 300})
    assert store.get_meta(assistant_home.KEY) == before
    assert json.loads(store.get_meta(anki_rewards.KEY)) == bad


def test_anki_backup_retains_claims_and_spent_boxes(store, tmp_path):
    from learning_calendar.local_backup import write_backup, read_backup, restore_backup

    day = assistant_home.today_key()
    assert anki_rewards.grant(store, day, {11: 1000, 12: 100}) == {11: 13, 12: 4}
    assert assistant_home.chest_status(store, "remove", 2) == 15
    archive = tmp_path / "anki.calix"
    write_backup(archive, store, tmp_path)
    folder = tmp_path / "restored"
    folder.mkdir()
    dest = Store(folder / "learning.db")
    try:
        value = read_backup(archive)
        restore_backup(value, dest, folder)
        assert anki_rewards.read(dest) == {day: {"11": 13, "12": 4}}
        assert anki_rewards.grant(dest, day, {11: 2000, 12: 1}) == {}
        assert assistant_home.chest_status(dest) == 15
        assert anki_rewards.grant(dest, day, {13: 10}) == {13: 3}
        assert assistant_home.chest_status(dest) == 18
    finally:
        dest.db.close()


@pytest.mark.parametrize("size, boxes", [
    (1, 3), (99, 3), (100, 4), (199, 4), (200, 5), (999, 12), (1000, 13), (12000, 123),
])
def test_anki_each_hundred_completed_once_in_this_deck(store, size, boxes):
    day = assistant_home.today_key()
    assert anki_rewards.grant(store, day, {777: size}) == {777: boxes}
    assert anki_rewards.paid_for_day(store, day) == {777: boxes}
    assert anki_rewards.grant(store, day, {777: size + 200}) == {}
    assert assistant_home.chest_status(store) == boxes


@pytest.mark.parametrize("legacy", [False, True])
@pytest.mark.parametrize("count, boxes", [(99, 3), (100, 4), (199, 4), (200, 5), (1000, 13)])
def test_anki_pays_for_cards_completed_today_not_cards_owned(store, monkeypatch, legacy, count, boxes):
    day = assistant_home.today_key()
    stamp = int(datetime.combine(date.fromisoformat(day), time.min, tzinfo=KST).timestamp()) * 1000
    graded = list(range(1, count + 1))
    logs = [[stamp + i, i, 0, 4] for i in graded]
    # Same-day repeats, failures, an adjacent deck, last night, tomorrow and
    # manual rescheduling must never push a 99-card result across the boundary.
    logs += [[stamp + 3000, 1, 0, 2], [stamp + 4000, 1, 0, 3],
             [stamp + 100, 1111, 0, 3], [stamp + 200, 1111, 0, 1],
             [stamp - 1, 1112, 0, 2], [stamp + 86_400_000, 1113, 0, 4],
             [stamp + 3, 1114, 0, 0], [stamp + 1, 2222, 0, 4]]
    rated = graded + [1111, 1112, 1113, 1114]
    row = dict(new_count=0, review_count=0, learn_count=0, total_in_deck=1000)

    def request(action, params=None):
        if action == "findCards":
            assert params["query"] == "rated:2"
            return rated
        if action == "deckNamesAndIds":
            return {"A": 87, "A::B": 88}
        if action == "getDecks":
            return {"A::B": params["cards"]}
        if action == "getDeckStats":
            return {"88": row}
        if action == "cardReviews":
            assert params == {"deck": "A::B", "startID": stamp - 1}
            if legacy:
                raise ValueError("unsupported action")
            return logs[::-1]
        assert legacy and action == "getReviewsOfCards"
        assert len(params["cards"]) <= 100
        return {str(cid): [dict(id=t, ease=e) for t, i, _, e in logs if i == cid]
                for cid in params["cards"]}

    monkeypatch.setattr(anki, "_request", request)
    completed = anki.completed_decks(day, set())
    assert completed == {88: count}
    assert anki_rewards.grant(store, day, completed) == {88: boxes}
    assert not anki.completed_decks(day, {88})
    assert assistant_home.chest_status(store) == boxes


def test_anki_incomplete_log_is_not_silently_paid_as_a_smaller_reward(monkeypatch):
    stamp = 1000

    def request(action, params):
        if action == "cardReviews":
            raise ValueError("unsupported")
        return {str(i): [dict(id=stamp, ease=4)] for i in params["cards"] if i != 101}

    monkeypatch.setattr(anki, "_request", request)
    with pytest.raises(ValueError):
        anki._completed_today("direct", set(range(1, 102)), stamp)


def test_anki_time_and_per_deck_incentives_remain_independent(store):
    day = assistant_home.today_key()
    with store.db:
        store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", ("b", day, 1800))
        store.db.execute("INSERT INTO focus_activities VALUES(?,?,1)", ("b", "Anki / B"))
    # Unused partial hundreds in two different decks are not pooled.
    assert anki_rewards.grant(store, day, {8: 200, 9: 50, 10: 50}) == {8: 5, 9: 3, 10: 3}
    assert assistant_home.chest_status(store) == 12
    assert not anki_rewards.grant(store, day, {8: 200, 9: 50, 10: 50})


@pytest.mark.parametrize("size", [0, -1, None, True, "100", 100.0, 2**32])
def test_anki_refuses_invalid_deck_totals(store, size):
    day = assistant_home.today_key()
    with pytest.raises(ValueError):
        anki_rewards.grant(store, day, {9: size})
    assert anki_rewards.read(store) == {}
    assert assistant_home.chest_status(store) == 0


def test_anki_previous_fixed_amount_stays_paid(store):
    day = assistant_home.today_key()
    store.set_meta(anki_rewards.KEY, json.dumps({day: [56]}))
    assert anki_rewards.paid_for_day(store, day) == {56: 3}
    assert not anki_rewards.grant(store, day, {56: 1000})
    assert anki_rewards.grant(store, day, {57: 1000}) == {57: 13}
    assert anki_rewards.paid_for_day(store, day) == {56: 3, 57: 13}
    assert assistant_home.chest_status(store) == 13


def test_anki_partial_grant_does_not_consume_claim(store, monkeypatch):
    day = assistant_home.today_key()
    monkeypatch.setattr(assistant_home, "MAX_BOXES", 15)
    assert anki_rewards.grant(store, day, {11: 1000, 12: 10}) == {11: 13}
    assert assistant_home.chest_status(store, "remove", 1) == 12
    assert anki_rewards.grant(store, day, {11: 1000, 12: 10}) == {12: 3}
    assert assistant_home.chest_status(store) == 15


def test_anki_merge_is_symmetric_and_daily_grants_are_not_revalued():
    day = "2026-12-15"
    old = {day: {"1": 3}}
    a = {day: {"1": 3, "2": 13, "3": 4}}
    b = {day: {"1": 3, "2": 12, "4": 3}}
    expected = {day: {"1": 3, "2": 13, "3": 4, "4": 3}}
    assert anki_rewards.merge(a, b, old) == (expected, (17, 15, 20))
    assert anki_rewards.merge(b, a, old) == (expected, (15, 17, 20))
    assert anki_rewards.merge(expected, expected, expected) == (expected, (0, 0, 0))
