"""Per-companion orchard affinity, separate from the fruit's growth and wallet."""

from datetime import date, datetime
from json import dumps, loads

from .models import KST

KEY = "assistant_bonds"
ASSISTANTS = ("clone", "gana", "lisette")
RANKS = (0, 20, 55, 110, 185)
POINTS = {"greet": 2, "walk": 3, "gift": 2, "study": 4}
GIFTS = ("ribbon", "chocolate", "bookmark")
FAVORITES = {"clone": "ribbon", "gana": "chocolate", "lisette": "bookmark"}
STUDY_SECONDS = 600


def _empty():
    return {"study_day": "", "companions": {}}


def _valid_day(value):
    if not isinstance(value, str):
        return False
    try:
        return value == "" or date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def validate_bonds(value):
    if isinstance(value, dict) and set(value) == {"study_day", "companions"} and _valid_day(value["study_day"]):
        companions = value["companions"]
        if isinstance(companions, dict) and set(companions) <= set(ASSISTANTS):
            for item in companions.values():
                if not isinstance(item, dict) or set(item) != {"points", "day", "used"}:
                    break
                points, day, used = item["points"], item["day"], item["used"]
                if (type(points) is not int or not 0 <= points <= RANKS[-1] or not _valid_day(day)
                        or not isinstance(used, list) or len(used) > 3
                        or any(action not in ("greet", "walk", "gift") for action in used)
                        or len(used) != len(set(used))):
                    break
            else:
                return value
    raise ValueError("어시스턴트 호감도 기록을 확인하세요.")


def read_bonds(store, *, strict=False):
    raw = store.get_meta(KEY, None)
    if raw is None:
        return _empty()
    try:
        return validate_bonds(loads(raw))
    except (ValueError, TypeError, RecursionError):
        if strict:
            raise ValueError("호감도 기록을 읽을 수 없어 원본을 유지했습니다.") from None
        return _empty()


def bond_state(store, assistant, *, record=None, day=None):
    if assistant not in ASSISTANTS:
        raise ValueError("어시스턴트를 확인하세요.")
    record = read_bonds(store) if record is None else record
    day = day or datetime.now(KST).date().isoformat()
    item = record["companions"].get(assistant, {"points": 0, "day": "", "used": []})
    points = item["points"]
    rank = sum(points >= target for target in RANKS)
    seconds = store.db.execute("SELECT COALESCE(SUM(seconds), 0) FROM focus_sessions WHERE day=?", (day,)).fetchone()[0]
    used = item["used"] if item["day"] == day else ["greet", "walk", "gift"] if item["day"] > day else []
    return {
        "assistant": assistant, "day": day, "points": points, "rank": rank,
        "start": RANKS[rank - 1], "next": RANKS[rank] if rank < len(RANKS) else None,
        "used": used, "study_claimed": record["study_day"] >= day or item["day"] > day,
        "study_seconds": min(seconds, STUDY_SECONDS), "study_target": STUDY_SECONDS,
    }


def interact(store, assistant, action, gift=None, *, receipt=None):
    if not isinstance(action, str) or action not in POINTS or (action == "gift" and gift not in GIFTS):
        raise ValueError("교류 활동을 확인하세요.")
    day = datetime.now(KST).date().isoformat()
    with store.db:
        # Claim and update in one transaction, including when the same action is retried.
        store.db.execute("BEGIN IMMEDIATE")
        record = read_bonds(store, strict=True)
        current = bond_state(store, assistant, record=record, day=day)
        if current["next"] is None or action in current["used"]:
            if receipt:
                receipt({})
            return {**current, "earned": 0}
        if action == "study":
            if current["study_claimed"] or current["study_seconds"] < STUDY_SECONDS:
                if receipt:
                    receipt({})
                return {**current, "earned": 0}
            record["study_day"] = day
            used = current["used"]
        else:
            used = [*current["used"], action]
        favorite = action == "gift" and gift == FAVORITES[assistant]
        earned = min(RANKS[-1] - current["points"], POINTS[action] + favorite)
        record["companions"][assistant] = {"points": current["points"] + earned, "day": day, "used": used}
        store.set_meta(KEY, dumps(record, separators=(",", ":")), _commit=False)
        if receipt:
            receipt({})
        return {**bond_state(store, assistant, record=record, day=day), "earned": earned, "favorite": favorite}
