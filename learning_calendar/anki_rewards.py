"""Anki daily chest ledger. Persist the KST date, numeric deck ID and paid amount only."""

from datetime import date
import json

from . import assistant_home as home

KEY = "anki_chest_days"
BOXES_PER_DECK = 3
CARDS_PER_BOX = 100
INVALID = "Anki 상자 지급 기록을 확인하세요."


def deck_boxes(cards):
    if type(cards) is not int or not 0 < cards < 2**32:
        raise ValueError(INVALID)
    return BOXES_PER_DECK + cards // CARDS_PER_BOX


def validate(days):
    if not isinstance(days, dict):
        raise ValueError(INVALID)
    normalized = {}
    count = 0
    for day, decks in days.items():
        if (not isinstance(day, str) or date.fromisoformat(day).isoformat() != day
                or not isinstance(decks, (dict, list)) or not decks):
            raise ValueError(INVALID)
        count += len(decks)
        if count > 100_000:
            raise ValueError(INVALID)
        # Earlier builds recorded just the IDs for the flat three-box reward.
        if isinstance(decks, list):
            if (any(type(d) is not int or not 0 < d < 2**53 for d in decks)
                    or len(set(decks)) != len(decks)):
                raise ValueError(INVALID)
            decks = {str(d): BOXES_PER_DECK for d in decks}
        for key, amount in decks.items():
            if (not isinstance(key, str) or not key.isascii() or not key.isdecimal()
                    or key.startswith("0") or len(key) > 16 or int(key) >= 2**53
                    or type(amount) is not int or not BOXES_PER_DECK <= amount <= deck_boxes(2**32 - 1)):
                raise ValueError(INVALID)
        normalized[day] = decks
    return normalized


def read(store):
    # Never silently erase an invalid ledger and reissue every reward.
    return validate(json.loads(store.get_meta(KEY, "{}")))


def paid_for_day(store, day):
    return {int(key): amount for key, amount in read(store).get(day, {}).items()}


def grant(store, day, completed):
    """Credit time and newly completed decks in a single transaction."""
    if not completed or day != home.today_key():
        return {}
    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        days = read(store)
        paid = days.setdefault(day, {})
        fresh = {deck: deck_boxes(cards) for deck, cards in sorted(completed.items())
                 if str(deck) not in paid}
        if not fresh:
            return {}
        house = home.read_home(store, day, strict=True)
        home.settle_study_boxes(store, house, day)
        # Never mark a partial payout as a completed grant.
        for deck, amount in list(fresh.items()):
            if house["boxes"] + amount > home.MAX_BOXES:
                del fresh[deck]
                continue
            paid[str(deck)] = amount
            house["boxes"] += amount
        if fresh:
            store.set_meta(KEY, json.dumps(validate(days), separators=(",", ":")), _commit=False)
        home._save_home(store, house, home.read_home_names(store, strict=True))
        return fresh


def merge(left, right, prior):
    """Keep prior payments frozen. Concurrent first claims earn the larger amount once."""
    def pairs(ledger):
        return {(day, key): amount for day, decks in validate(ledger).items()
                for key, amount in decks.items()}

    x, y, base = map(pairs, (left, right, prior))
    union = {key: max(x.get(key, 0), y.get(key, 0)) for key in x.keys() | y.keys()}
    union.update(base)
    merged = {}
    for (day, key), amount in sorted(union.items()):
        merged.setdefault(day, {})[key] = amount
    gains = tuple(sum(amount for key, amount in part.items() if key not in base)
                  for part in (x, y, union))
    return validate(merged), gains
