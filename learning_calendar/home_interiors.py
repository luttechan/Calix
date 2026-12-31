"""Bonus rolls share the existing workshop transaction, without changing normal loot."""
from .vesper_lottery import randbelow

from . import room_build

PARTS = {
    "structure": ("loft", "glass", "study", "lodge",
                  "arcade", "marine", "tea", "orrery", "theatre", "cloudport", "patisserie", "snowhall", "atelier", "bamboo"),
    "paper": ("fern", "peony", "tide", "linen", "orbit", "citrus", "snow",
                  "floret", "ripple", "camellia", "eclipse", "damask", "swallow", "berries", "crystal", "letter", "leaf"),
    "surface": ("honey", "walnut", "birch", "jade", "dusk", "chess", "petal",
                  "parquet", "lagoon", "tatami", "mosaic", "velvet", "deck", "mint", "ice", "cork", "slate"),
}
CHANCE = 5
GUARANTEE = 5
POOL = {piece: slot for slot, pieces in PARTS.items() for piece in pieces}
ACTIONS = ("remodel", "interior", "wallpaper", "save_preset", "remove_preset", "apply_preset")


def fresh():
    return dict(owned=[], misses=0, rooms={}, presets={})


def validate(state):
    def equipped(row):
        return (isinstance(row, dict) and all(
            isinstance(piece, str) and piece in owned and POOL[piece] == slot for slot, piece in row.items()))

    if not isinstance(state, dict) or set(state) - {"building"} != {"owned", "rooms", "misses", "presets"}:
        raise ValueError("실내 장식 기록을 확인하세요.")
    owned = state["owned"]
    if (not isinstance(owned, list) or len(owned) > len(POOL)
            or any(not isinstance(key, str) or key not in POOL for key in owned)
            or len(set(owned)) != len(owned)
            or type(state["misses"]) is not int or not 0 <= state["misses"] < GUARANTEE
            or not isinstance(state["rooms"], dict) or not isinstance(state["presets"], dict)
            or not (state["rooms"].keys() | state["presets"].keys()) <= {"clone", "gana", "lisette"}
            or not all(equipped(row) for row in state["rooms"].values())
            or not all(isinstance(table, dict) and table.keys() <= {"1", "2", "3"}
                       and all(equipped(row) for row in table.values()) for table in state["presets"].values())):
        raise ValueError("실내 장식 기록을 확인하세요.")
    if "building" in state:
        room_build.validate(state["building"], set(owned).intersection(PARTS["structure"]))
    return state


def draw(state, count):
    remaining = [piece for piece in POOL if piece not in state["owned"]]
    won = []
    # Even a very large retroactive grant needs at most GUARANTEE * len(POOL) iterations.
    for _ in range(count):
        if not remaining:
            break
        if state["misses"] + 1 >= GUARANTEE or randbelow(100) < CHANCE:
            won.append(remaining.pop(randbelow(len(remaining))))
            state["misses"] = 0
        else:
            state["misses"] += 1
    state["owned"].extend(won)
    return won


def change(state, assistant, action, key):
    if action == "remodel":
        room_build.remodel(state.setdefault("building", room_build.fresh()), assistant, key,
                            set(state["owned"]).intersection(PARTS["structure"]))
        return
    building = state.get("building")
    plan = building["rooms"].get(assistant) if building is not None else None
    current = state["rooms"].setdefault(assistant, {})
    if action == "interior":
        # The original room keeps its own frame when a modular layout is in use.
        if plan is not None and isinstance(key, str) and key == "structure":
            plan.pop("frame", None)
            return
        if plan is not None and isinstance(key, str) and key in PARTS["structure"] and key in state["owned"]:
            plan["frame"] = key
            return
        if isinstance(key, str) and key in PARTS:
            current.pop(key, None)
        elif isinstance(key, str) and key in state["owned"]:
            current[POOL[key]] = key
        else:
            raise ValueError("보유한 아이템을 선택하세요.")
    elif action == "wallpaper":
        current.pop("paper", None)
    else:
        if building is not None:
            room_build.preset(building, assistant, action, key)
        presets = state["presets"].setdefault(assistant, {})
        if action == "save_preset":
            presets[key] = current.copy()
        elif action == "remove_preset":
            presets.pop(key, None)
        elif action == "apply_preset":
            state["rooms"][assistant] = presets.get(key, {}).copy()


def view(state, assistant, won, components=()):
    building = room_build.view(state.get("building", room_build.fresh()), assistant, components)
    return dict(building=building, parts=PARTS, owned=state["owned"], selected=state["rooms"].get(assistant, {}),
                presets=state["presets"].get(assistant, {}), won=won,
                chance=CHANCE, until=GUARANTEE - state["misses"])
