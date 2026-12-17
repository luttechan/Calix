"""Read study counts and reviewer state from the local AnkiConnect add-on."""

import json
from http.client import HTTPConnection, HTTPException

MAX_RESPONSE_BYTES = 2 * 1024 * 1024
COUNTS = {"new": "new_count", "learning": "learn_count", "review": "review_count"}
INVALID_RESPONSE = "AnkiConnect 응답을 확인할 수 없습니다."


class _IncompleteReply(ValueError):
    """The connection succeeded, but there is no reliable reviewer state."""


class _CountsUnavailable(ValueError):
    pass


def _result(reply):
    if not isinstance(reply, dict) or not {"result", "error"} <= reply.keys():
        raise _IncompleteReply(INVALID_RESPONSE)
    error = reply["error"]
    if error is None:
        return reply["result"]
    if isinstance(error, str) and error.strip().rstrip(".").casefold() == "deck counts unavailable":
        raise _CountsUnavailable(INVALID_RESPONSE)
    if error == "valid api key must be provided":
        raise ValueError("AnkiConnect에 API 키가 설정되어 있습니다.")
    raise ValueError("Anki의 프로필과 AnkiConnect 상태를 확인하세요.")


def _request(action, params=None, *, timeout=3):
    payload = {"action": action, "version": 6}
    if params is not None:
        payload["params"] = params
    connection = HTTPConnection("127.0.0.1", 8765, timeout=timeout)
    sent = False
    try:
        connection.request(
            "POST", "/",
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
            {"Content-Type": "application/json"},
        )
        sent = True
        response = connection.getresponse()
        if response.status != 200:
            raise _IncompleteReply(INVALID_RESPONSE)
        body = response.read(MAX_RESPONSE_BYTES + 1)
    except (OSError, HTTPException) as error:
        if sent and not isinstance(error, (ConnectionResetError, ConnectionRefusedError)):
            raise _IncompleteReply(INVALID_RESPONSE) from error
        raise ValueError("Anki를 실행하고 AnkiConnect 설치 상태를 확인하세요.") from error
    finally:
        connection.close()
    if len(body) > MAX_RESPONSE_BYTES:
        raise _IncompleteReply(INVALID_RESPONSE)
    try:
        result = json.loads(body)
    except (ValueError, RecursionError) as error:
        raise _IncompleteReply(INVALID_RESPONSE) from error
    return _result(result)


def review_deck():
    """A deck overview or browser never starts a timer. Return only the reviewer's deck."""
    try:
        card = _request("guiCurrentCard", timeout=1)
    except _IncompleteReply:
        raise
    except ValueError:
        # An explicit "not reviewing" reply or no listener at the local port.
        return None
    if not isinstance(card, dict) or type(card.get("cardId")) is not int or card["cardId"] <= 0:
        return None
    name = card.get("deckName")
    if not isinstance(name, str) or len(name) > 4096:
        return None
    name = " ".join(name.split())
    return name if name and name.isprintable() else None


def _read_stats(deck_names, default_deck):
    try:
        stats = _request("getDeckStats", {"decks": deck_names})
    except _CountsUnavailable:
        # Recent AnkiConnect versions fail the entire call when a deck (usually
        # the empty default deck) has no entry in Anki's scheduler tree.
        if len(deck_names) == 1:
            return {}
        if default_deck in deck_names:
            isolated = [default_deck]
            remainder = [name for name in deck_names if name != default_deck]
        else:
            midpoint = len(deck_names) // 2
            isolated, remainder = deck_names[:midpoint], deck_names[midpoint:]
        stats = _read_stats(isolated, None) | _read_stats(remainder, None)
    if not isinstance(stats, dict):
        raise ValueError(INVALID_RESPONSE)
    return stats


def _deck_names():
    names = _request("deckNamesAndIds")
    if not isinstance(names, dict) or any(
        not isinstance(name, str)
        or not name.strip()
        or len(name) > 4096
        or any(0xD800 <= ord(character) <= 0xDFFF for character in name)
        or type(deck_id) is not int
        or not 0 < deck_id < 2**53
        for name, deck_id in names.items()
    ):
        raise ValueError(INVALID_RESPONSE)
    return names


def completed_decks(day, claimed):
    """Return the distinct cards finished today in each completed, unclaimed deck."""
    from datetime import date, datetime, time
    from .models import KST

    start = int(datetime.combine(date.fromisoformat(day), time.min, tzinfo=KST).timestamp()) * 1000
    # Anki may roll over at 04:00. Include the previous Anki day in candidate
    # discovery so reviews after midnight survive that boundary.
    rated = _valid_ids(_request("findCards", {"query": "rated:2"}))
    if not rated:
        return {}
    names = _deck_names()
    direct = {}
    for index in range(0, len(rated), 1000):
        chunk = rated[index:index + 1000]
        groups = _request("getDecks", {"cards": chunk})
        if not isinstance(groups, dict):
            raise ValueError(INVALID_RESPONSE)
        pending = set(chunk)
        for name, ids in groups.items():
            if name not in names or not pending.issuperset(_valid_ids(ids)):
                raise ValueError(INVALID_RESPONSE)
            pending.difference_update(ids)
            if ids and names[name] not in claimed:
                direct.setdefault(name, []).extend(ids)
        if pending:
            raise ValueError(INVALID_RESPONSE)
    if not direct:
        return {}
    default = next((name for name in direct if names[name] == 1), None)
    stats = _read_stats(list(direct), default)
    if not isinstance(stats, dict):
        raise ValueError(INVALID_RESPONSE)
    completed = {}
    for name, ids in direct.items():
        ident = names[name]
        row = stats.get(str(ident))
        if not isinstance(row, dict) or not all(
            type(row.get(field)) is int and row[field] == 0 for field in COUNTS.values()
        ):
            continue
        count = _completed_today(name, set(ids), start)
        if count:
            completed[ident] = count
    return completed


def _completed_today(name, cards, start):
    # Filter on KST dates as well as Anki's study day. A card may have several
    # review entries after a lapse. Only the last real answer for each ID counts.
    last = {}

    def record(ident, stamp, ease):
        if (type(ident) is int and ident in cards and type(stamp) is int
                and start <= stamp < start + 86_400_000
                and type(ease) is int and 1 <= ease <= 4
                and (ident not in last or stamp > last[ident][0])):
            last[ident] = (stamp, ease)

    try:
        # Ask only for today's review log. Parent/deck results can overlap;
        # record() accepts just the cards belonging directly to this deck.
        rows = _request("cardReviews", {"deck": name, "startID": start - 1})
    except ValueError:
        # Older add-ons may only support review history by card. Fetch the
        # entire candidate set before paying so an interrupted read can retry.
        ids = sorted(cards)
        for offset in range(0, len(ids), 100):
            chunk = ids[offset:offset + 100]
            histories = _request("getReviewsOfCards", {"cards": chunk})
            if not isinstance(histories, dict):
                raise ValueError(INVALID_RESPONSE)
            for ident in chunk:
                reviews = histories.get(str(ident))
                if not isinstance(reviews, list):
                    raise ValueError(INVALID_RESPONSE)
                for item in reviews:
                    if not isinstance(item, dict):
                        raise ValueError(INVALID_RESPONSE)
                    record(ident, item.get("id"), item.get("ease"))
    else:
        if not isinstance(rows, list):
            raise ValueError(INVALID_RESPONSE)
        for row in rows:
            if not isinstance(row, list) or len(row) < 4:
                raise ValueError(INVALID_RESPONSE)
            record(row[1], row[0], row[3])
    return sum(ease != 1 for _, ease in last.values())


def read_review(*, forecast=False):
    names = _deck_names()
    totals = dict.fromkeys(COUNTS, 0)
    if not names:
        if forecast:
            return {"decks": [], "totals": totals, "forecast": _summary({})}
        return {"decks": [], "totals": totals}

    # AnkiConnect resolves names internally. Only send names from its current deck list.
    default_deck = next((name for name, deck_id in names.items() if deck_id == 1), None)
    stats = _read_stats(list(names), default_deck)
    decks = []
    for name, deck_id in sorted(names.items(), key=lambda item: item[0].casefold()):
        row = stats.get(str(deck_id))
        if row is None:
            continue
        if not isinstance(row, dict):
            raise ValueError(INVALID_RESPONSE)
        counts = {key: row.get(field) for key, field in COUNTS.items()}
        if any(
            type(count) is not int or not 0 <= count < 2**32
            for count in counts.values()
        ):
            raise ValueError(INVALID_RESPONSE)
        decks.append({"id": deck_id, "name": name, **counts})

    # Parent counts already include the cards in their subdecks.
    reported_names = {row["name"] for row in decks}
    for row in decks:
        parts = row["name"].split("::")
        if not any("::".join(parts[:i]) in reported_names for i in range(1, len(parts))):
            for key in totals:
                totals[key] += row[key]
    result = {"decks": decks, "totals": totals}
    if forecast:
        try:
            result["forecast"], by_deck = _forecast(names)
        except ValueError as error:
            # Preserve the scheduler counts on older add-ons or a changing collection.
            result["forecastError"] = str(error)
        else:
            indexed = {row["id"]: row for row in decks}
            for name, deck_id in sorted(names.items(), key=lambda item: item[0].casefold()):
                if deck_id not in indexed and by_deck[deck_id]["ifSkipped"]:
                    decks.append({"id": deck_id, "name": name, **dict.fromkeys(COUNTS, 0)})
            for row in decks:
                row["forecast"] = by_deck[row["id"]]
            decks.sort(key=lambda row: row["name"].casefold())
    return result


# Do not infer the backlog from getDeckStats: those counts respect daily
# scheduling limits. Search Anki's own day boundaries, independent of the PC
# clock. Retrieve only opaque ids and their decks, never card text or notes.
_DUE = {"overdue": "<=-1", "today": "=0", "tomorrow": "=1"}


def _summary(counts):
    overdue = counts.get("overdue", 0)
    today = counts.get("today", 0)
    tomorrow = counts.get("tomorrow", 0)
    return dict(overdue=overdue, today=today, pending=overdue + today, tomorrow=tomorrow,
                ifSkipped=overdue + today + tomorrow)


def _valid_ids(values):
    if not isinstance(values, list) or any(type(n) is not int or not 0 < n < 2 ** 53 for n in values):
        raise ValueError(INVALID_RESPONSE)
    return values


def _forecast(names):
    from collections import Counter

    actions = [
        {"action": "findCards", "version": 6,
         "params": {"query": "is:review -is:learn -is:buried -is:suspended prop:due" + condition}}
        for condition in _DUE.values()
    ]
    groups = _request("multi", {"actions": actions})
    if not isinstance(groups, list) or len(groups) != len(_DUE):
        raise ValueError(INVALID_RESPONSE)
    cards = {}
    for key, response in zip(_DUE, groups):
        # Older legacy multi implementations may return the bare result.
        values = _result(response) if isinstance(response, dict) else response
        for ident in _valid_ids(values):
            if ident in cards:
                raise ValueError(INVALID_RESPONSE)
            cards[ident] = key
    identifiers = list(cards)
    counts = {deck_id: Counter() for deck_id in names.values()}
    for offset in range(0, len(identifiers), 1000):
        chunk = identifiers[offset:offset + 1000]
        decks = _request("getDecks", {"cards": chunk})
        if not isinstance(decks, dict):
            raise ValueError(INVALID_RESPONSE)
        remaining = set(chunk)
        for name, values in decks.items():
            if name not in names:
                raise ValueError(INVALID_RESPONSE)
            direct = Counter()
            for ident in _valid_ids(values):
                if ident not in remaining:
                    raise ValueError(INVALID_RESPONSE)
                remaining.remove(ident)
                direct[cards[ident]] += 1
            # Aggregate child counts only here. The global total counts ids once.
            while name:
                if name in names:
                    counts[names[name]].update(direct)
                name = name.rpartition("::")[0]
        if remaining:
            raise ValueError(INVALID_RESPONSE)
    return _summary(Counter(cards.values())), {did: _summary(row) for did, row in counts.items()}
