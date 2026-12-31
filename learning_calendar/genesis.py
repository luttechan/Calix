"""Local reading positions. This never changes the orchard's reward ledger."""

from datetime import date
import json

from . import planner
from .route_finale import STAGES

KEY = "genesis_reader_v1"
DEPARTURE = "genesis_departed"
# Story art is independent of account data, profile and health settings.
FORMS = ("male", "female")
# A chapter number is not a paid / unlocked stage number.
CHAPTERS = ((1,), (2,), (3,), (4,), (5, 6), (7,), (8, 9), (10, 11))
# L-prefixed positions share only the reward gates with the original route.
# The post-credits sequence is part of the final gate and has its own resume point.
LISETTE_CHAPTERS = ((1, 2), (3, 4), (5, 6), (7, 8), (9, 10), (11, 12), (13, 14), (15, 16, 17))
SLOTS = {f"{prefix}{i}": chapters for prefix, groups in (("", CHAPTERS), ("L", LISETTE_CHAPTERS))
         for i, chapters in enumerate(groups)}


def _date(value):
    try:
        if isinstance(value, str) and date.fromisoformat(value).isoformat() == value:
            return value
    except ValueError:
        pass
    return None


def _read(store):
    try:
        data = json.loads(store.get_meta(KEY, "{}"))
        if type(data) is not dict or data.get("version", 1) != 1:
            return {}
        return data
    except (TypeError, ValueError, RecursionError):
        return {}


def _position(tag, value):
    return (isinstance(value, dict) and set(value) == {"chapter", "line"}
            and type(value["chapter"]) is int and value["chapter"] in SLOTS[tag]
            and type(value["line"]) is int and 0 <= value["line"] < 1000)


def validate(data):
    """Only the selected route, chapter cursors and ending position are transferable."""
    if type(data) is not dict or type(data.get("version")) is not int or data["version"] != 1:
        raise ValueError("스토리 기록을 확인하세요.")
    if "form" in data and data["form"] not in FORMS:
        raise ValueError("플레이어 정보를 확인하세요.")
    if "after" in data and data["after"] not in ("home", "goodnight", "done"):
        raise ValueError("엔딩 기록을 확인하세요.")
    for field in data.keys() - {"version", "form", "after"}:
        if field not in SLOTS or not _position(field, data[field]):
            raise ValueError("저장 위치를 확인하세요.")
    return data


def portable(store):
    result = {}
    value = store.get_meta(KEY)
    if value:
        result[KEY] = validate(json.loads(value))
    departed = _date(store.get_meta(DEPARTURE))
    if departed:
        result[DEPARTURE] = departed
    return result


def _save(store, data):
    data["version"] = 1
    store.set_meta(KEY, json.dumps(data, separators=(",", ":")))


def _history(store, today):
    # Load on demand at the title / credits only. Never query diary text,
    # course titles, photos, notes or the contents of individual sessions.
    rows = store.db.execute("""
        SELECT day, SUM(seconds) AS seconds FROM focus_sessions
        GROUP BY day HAVING SUM(seconds)>0 ORDER BY day
    """)
    return [dict(r) for r in rows if _date(r["day"]) and r["day"] <= today]


def dispatch(store, settings, focus, action, params):
    from .assistant_home import eligible_chapter, read_home, today_key

    context = planner.context(store)
    data = _read(store)
    route = params.get("route")
    if route not in (None, "original", "lisette"):
        raise ValueError("항로를 확인하세요.")
    prefix = "L" if route == "lisette" else ""
    if action == "library":
        completed = read_home(store)["route_verified"]
        marks = [
            dict(stage=i, **data[tag]) for i in range(len(CHAPTERS))
            if i <= completed and _position(tag := prefix + str(i), data.get(tag))
        ]
        return {
            "context": context,
            "form": data.get("form") if data.get("form") in FORMS else None,
            "marks": marks,
            "after": data.get("after") if not prefix and completed == len(STAGES) and
                     data.get("after") in ("home", "goodnight", "done") else None,
        }
    if action == "pending":
        flag = None if prefix else data.get("after")
        if flag not in ("home", "goodnight"):
            return None
        # Stale bookmarks after a profile restore cannot bypass the gates.
        if read_home(store)["route_verified"] < len(STAGES):
            return None
        return {"scene": flag, "context": context}

    home = read_home(store, strict=True)
    completed = home["route_verified"]
    slot = params.get("stage")
    if type(slot) is not int or slot not in range(len(CHAPTERS)) or slot > completed:
        raise ValueError("항로를 확인하세요.")
    tag = prefix + str(slot)
    if action == "open":
        if not eligible_chapter(store, focus, home, slot):
            raise ValueError("항로 진입 조건을 확인하세요.")
        position = data.get(tag)
        details = {
            "context": context,
            "form": data.get("form") if data.get("form") in FORMS else None,
            "player": str(settings.get("nickname") or "").strip()[:30],
            "departure": _date(store.get_meta(DEPARTURE)),
            "firstUse": _date(store.get_meta("onboarding_finished_on")),
            "today": today_key(),
            "position": position if _position(tag, position) else None,
        }
        if slot == len(CHAPTERS) - 1:
            details["days"] = _history(store, details["today"])
        return details

    if params.get("context") != context:
        raise ValueError(planner.STALE)
    if action == "cast":
        form = params.get("form")
        if form not in FORMS:
            raise ValueError("플레이어 성별을 선택하세요.")
        if form != data.get("form"):
            data["form"] = form
            _save(store, data)
        return form
    if action == "save":
        position = params.get("position")
        if not _position(tag, position):
            raise ValueError("저장 위치를 확인하세요.")
        if data.get(tag) != position:
            data[tag] = position
            _save(store, data)
        return True

    if action == "clear" and slot < completed:
        # A replay may request the home scene again, never another first exit.
        data.pop(tag, None)
        if not prefix and slot == len(STAGES) - 1 and data.get("after") not in ("goodnight", "done"):
            data["after"] = "home"
    elif not prefix and slot == completed - 1 == len(STAGES) - 1 and action in ("home", "goodnight"):
        if data.get("after") != action:
            return False
        data["after"] = "goodnight" if action == "home" else "done"
    else:
        raise ValueError("진행 중인 장을 확인하세요.")
    _save(store, data)
    return True
