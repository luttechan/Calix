"""Small, earned souvenirs and three décor snapshots per assistant.

Separate metadata keeps the original home's strict schema compatible with earlier builds.
Never grant focus, currency, boxes, affinity or access to a private assistant here.
"""
import json
from copy import deepcopy

from .assistant_bond import ASSISTANTS, RANKS, read_bonds

KEY = "orchard_memory_drawer"
PRESET_KEYS = ("1", "2", "3")
# The order also defines the slots in the velvet tray. Later story rewards stay hidden.
MILESTONES = (
    ("pencil", "welcome", 1),
    ("cup", "days", 1),
    ("umbrella", "days", 3),
    ("jar", "care", 3),
    ("ticket", "days", 7),
    ("tape", "items", 12),
    ("lamp", "decor", 4),
    ("parcel", "bond", 2),
    ("blossom", "bond", 3),
    ("fish", "review", 3),
    ("watch", "days", 30),
    ("letter", "bond", 4),
    ("camera", "bond", 5),
    ("telescope", "departure", 1),
    ("radio", "finds", 5),
    ("journal", "voyage", 2),
    ("seed", "voyage", 6),
    ("chalice", "voyage", 8),
    ("stamp", "after", 1),
    ("negative", "after", 2),
    ("frame", "after", 3),
)
IDS = tuple(key for key, _, _ in MILESTONES)
# Each chapter is replayable even after a change of assistant.
PAGES = ("cup", "umbrella", "blossom")
EPILOGUE_DAYS = (0, 1, 3)


def _empty():
    return {"earned": [], "seen": [], "pin": None, "presets": {}, "pressed": None, "spring": None}


def _valid_preset(value):
    from .assistant_home import BY_ID, DECOR_SLOTS, LIGHTING, WALLPAPERS, _valid_offset
    return (isinstance(value, dict)
            and set(value) == {"items", "layout", "wallpaper", "lighting"}
            and isinstance(value["items"], dict) and set(value["items"]) <= set(DECOR_SLOTS)
            and all(isinstance(key, str) and key in BY_ID and BY_ID[key]["slot"] == slot
                    for slot, key in value["items"].items())
            and isinstance(value["layout"], dict) and set(value["layout"]) <= set(value["items"])
            and all(_valid_offset(v) for v in value["layout"].values())
            and value["wallpaper"] in WALLPAPERS and value["lighting"] in LIGHTING)


def _subset(value, keys):
    return (isinstance(value, list) and len(value) <= len(keys)
            and all(isinstance(v, str) and v in keys for v in value)
            and len(value) == len(set(value)))


def _valid_spring(spring):
    from .assistant_bond import _valid_day
    from .orchard_space import SPACE_DESTINATIONS
    return (isinstance(spring, dict) and (set(spring) - {"photo"}) == {"start", "stop", "done"}
            and ("photo" not in spring or (
                spring["done"] == len(EPILOGUE_DAYS) and bool(spring["photo"])
                and _valid_day(spring["photo"]) and isinstance(spring["start"], str)
                and spring["photo"] >= spring["start"]))
            and type(spring["done"]) is int and 1 <= spring["done"] <= len(EPILOGUE_DAYS)
            and isinstance(spring["stop"], str) and spring["stop"] in SPACE_DESTINATIONS
            and bool(spring["start"]) and _valid_day(spring["start"]))


def _spring(store, record, entry, action, target, day):
    from .route_finale import STAGES
    from .orchard_space import SPACE_DESTINATIONS
    if record["route_done"] < len(STAGES):
        if action == "spring":
            raise ValueError("먼저 귀환을 마치세요.")
        return None
    progress = entry["spring"]
    start = progress["start"] if progress else day
    stop = progress["stop"] if progress else None
    done = progress["done"] if progress else 0
    # Calendar days, including the day the card was posted. A break never resets this counter.
    days = store.db.execute("""
        SELECT COUNT(*) FROM (SELECT day FROM focus_sessions
            WHERE day BETWEEN ? AND ? GROUP BY day HAVING SUM(seconds) >= 600)
    """, (start, day)).fetchone()[0]
    if action == "spring":
        if (not isinstance(target, dict) or type(target.get("chapter")) is not int
                or not 0 <= target["chapter"] < len(EPILOGUE_DAYS)
                or target["chapter"] > done):
            raise ValueError("후일담 순서를 확인하세요.")
        if target["chapter"] == done:
            if days < EPILOGUE_DAYS[done]:
                raise ValueError("후일담에 필요한 학습 기록을 확인하세요.")
            if done == 0:
                stop = target.get("stop")
                if not isinstance(stop, str) or stop not in record["return_stops"]:
                    raise ValueError("귀환 때 들른 별을 선택하세요.")
            done += 1
            entry["spring"] = {"start": start, "stop": stop, "done": done}
            if done == len(EPILOGUE_DAYS):
                entry["spring"]["photo"] = day
    return {"done": done, "stop": stop, "days": days, "targets": list(EPILOGUE_DAYS),
            "photo": (entry["spring"] or {}).get("photo"),
            "stops": record["return_stops"],
            "places": [SPACE_DESTINATIONS[key] for key in record["return_stops"]]}


def validate(value):
    if isinstance(value, dict) and set(value) <= set(ASSISTANTS):
        for item in value.values():
            if not (isinstance(item, dict) and set(item) == set(_empty())
                    and _subset(item["earned"], IDS) and _subset(item["seen"], PAGES)
                    and set(item["seen"]) <= set(item["earned"])
                    and (item["pin"] is None or item["pin"] in item["earned"])
                    and (item["pressed"] is None or item["pressed"] in item["earned"])
                    and (item["spring"] is None or _valid_spring(item["spring"]))
                    and isinstance(item["presets"], dict) and set(item["presets"]) <= set(PRESET_KEYS)
                    and all(_valid_preset(p) for p in item["presets"].values())):
                break
        else:
            return value
    raise ValueError("추억 서랍의 기록을 확인하세요.")


def read(store):
    # A torn optional entry must never take the other companion's album with it.
    try:
        value = json.loads(store.get_meta(KEY, "{}"))
    except (TypeError, ValueError):
        return {}
    if not isinstance(value, dict):
        return {}
    drawer = {}
    for assistant, entry in value.items():
        try:
            drawer.update(validate({assistant: entry}))
        except (TypeError, ValueError):
            continue
    return drawer


def _progress(store, record, assistant, days):
    from .assistant_home import BY_ID, DECOR_SLOTS
    actor = read_bonds(store)["companions"].get(assistant, {})
    counts = store.db.execute("""
        WITH care AS (
            SELECT day FROM focus_feeding WHERE free_used + paid > 0
            UNION SELECT day FROM focus_petting WHERE count > 0
        ), review AS (
            SELECT day FROM focus_sessions JOIN focus_activities USING(id)
            WHERE review = 1 GROUP BY day HAVING SUM(seconds) >= 600
        )
        SELECT (SELECT COUNT(*) FROM care), (SELECT COUNT(*) FROM review),
            (SELECT MIN(day) FROM (SELECT day FROM focus_sessions GROUP BY day HAVING SUM(seconds) >= 600))
    """).fetchone()
    room = record["rooms"].get(assistant, {})
    return {
        "welcome": 1, "care": counts[0], "review": counts[1], "days": days,
        "items": len(record["owned"]), "decor": sum(slot in room for slot in DECOR_SLOTS),
        "bond": sum(actor.get("points", 0) >= cut for cut in RANKS),
        "departure": int(bool(room.get("space_departed"))),
        "finds": len({BY_ID[k]["target"] for k in record["owned"]
                      if BY_ID[k]["condition"] in ("space", "region")}),
        "voyage": record["route_done"],
    }, counts[2]


def snapshot(room):
    from .assistant_home import DECOR_SLOTS
    items = {slot: room[slot] for slot in DECOR_SLOTS if slot in room}
    return {"items": items, "layout": {k: v[:] for k, v in room.get("layout", {}).items() if k in items},
            "wallpaper": room.get("wallpaper", "original"), "lighting": room.get("lighting", "day")}


def _preset(record, assistant, entry, action, slot):
    from .assistant_home import DECOR_SLOTS
    if slot not in PRESET_KEYS:
        raise ValueError("배치를 저장할 칸을 선택하세요.")
    presets = entry["presets"]
    if action == "save_preset":
        presets[slot] = snapshot(record["rooms"].get(assistant, {}))
    elif action == "remove_preset":
        presets.pop(slot, None)
    else:
        saved = presets.get(slot)
        if not saved or not set(saved["items"].values()) <= set(record["owned"]):
            raise ValueError("이 배치에 필요한 가구를 확인하세요.")
        # Preserve travel, unlock flags, the fruit's own gear and the other room.
        room = record["rooms"].setdefault(assistant, {})
        for key in (*DECOR_SLOTS, "layout"):
            room.pop(key, None)
        room.update(saved["items"], wallpaper=saved["wallpaper"], lighting=saved["lighting"])
        if saved["layout"]:
            room["layout"] = deepcopy(saved["layout"])


def visit(store, record, assistant, study_days, action="read", target=None, *, day, vacant=False):
    """Run inside the caller's transaction. Repeated opens and mark-as-read are idempotent."""
    # Merge only this companion into the original drawer. A damaged entry
    # must survive automatic milestone updates and edits to the other room.
    try:
        raw = json.loads(store.get_meta(KEY, "{}"))
        if not isinstance(raw, dict):
            raise ValueError
        entry = validate({assistant: raw.get(assistant, _empty())})[assistant]
    except (ValueError, TypeError, RecursionError):
        if action in ("pin", "read_page", "save_preset", "apply_preset", "remove_preset", "spring", "world_end"):
            raise ValueError("추억 서랍을 읽을 수 없어 원본을 유지했습니다.") from None
        raw, entry = None, _empty()
    before = deepcopy(entry)
    if action in ("save_preset", "apply_preset", "remove_preset"):
        _preset(record, assistant, entry, action, target)
    if vacant:
        if before != entry and raw is not None:
            raw[assistant] = entry
            store.set_meta(KEY, json.dumps(raw, separators=(",", ":")), _commit=False)
        return {**_empty(), "presets": entry["presets"], "tray": [], "firstDay": None,
                "current": snapshot(record["rooms"].get(assistant, {}))}
    counts, first_day = _progress(store, record, assistant, study_days)
    spring = _spring(store, record, entry, action, target, day)
    counts["after"] = spring["done"] if spring else 0
    earned = [key for key, goal, threshold in MILESTONES
              if key in entry["earned"] or counts[goal] >= threshold]
    entry["earned"] = earned
    # Old saves predate the drawer. In that case stamp the first postcard at mailing time.
    farewell = action == "world_end" and record["route_done"] == 2
    mailed = action == "spring" and before["spring"] is None and entry["spring"] is not None
    if (farewell or mailed) and entry["pressed"] is None:
        entry["pressed"] = entry["pin"] or "pencil"
    if action == "pin":
        if target is not None and target not in earned:
            raise ValueError("간직할 기념품을 선택하세요.")
        entry["pin"] = target
    if action == "read_page":
        if target not in PAGES or target not in earned:
            raise ValueError("아직 펼칠 수 없는 추억입니다.")
        if target not in entry["seen"]:
            entry["seen"].append(target)
    if before != entry and raw is not None:
        raw[assistant] = entry
        store.set_meta(KEY, json.dumps(raw, separators=(",", ":")), _commit=False)
    # Never send text, artwork or the names of future rewards before they are earned.
    tray = [{"id": key} if key in earned else {"goal": goal, "count": counts[goal], "target": threshold}
            for key, goal, threshold in MILESTONES if goal not in ("voyage", "after") or key in earned]
    return {"spring": spring, "pressed": entry["pressed"], "tray": tray, "seen": entry["seen"], "pin": entry["pin"], "firstDay": first_day,
            "presets": entry["presets"], "current": snapshot(record["rooms"].get(assistant, {}))}
