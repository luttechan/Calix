"""Collectible building components for the two independent dollhouses."""
from .vesper_lottery import randbelow

# IDs are permanent. The first three of each type form the three starter kits.
PARTS = {
    "plan": ("gable", "atrium", "tea", "bay", "gallery", "chalet",
             "rotunda", "greenhouse", "loft", "manor", "observatory", "conservatory"),
    "ceiling": ("rafters", "coffer", "reeds", "skylight", "ruffles", "ribbons",
                "stars", "branches", "sails", "lanterns", "vines", "bells"),
    "window": ("arch", "french", "moon", "dormer", "fan", "porthole",
               "clover", "lancet", "shoji", "rose", "triptych", "panorama"),
    "curtain": ("bow", "cafe", "bamboo", "split", "lace", "valance",
                "ivy", "scallop", "cords", "tassel", "patch", "stars"),
    "bay": ("books", "bench", "door", "herbs", "armoire", "cabinet",
            "bake", "alcove", "hearth", "aquarium", "greenhouse", "cello"),
    "column": ("oak", "brass", "bamboo", "brick", "marble", "canes",
               "carved", "vine", "rope", "harp", "blossom", "lantern"),
    "panel": ("bead", "frames", "lattice", "drawer", "tile", "quilt",
              "stone", "books", "ribbon", "meadow", "wave", "celestial"),
    "platform": ("stair", "dais", "tatami", "pier", "round", "garden",
                 "reading", "stage", "piano", "stars", "glass", "dock"),
    "screen": ("folding", "shelf", "slats", "sprout", "rails", "fabric",
               "lattice", "vines", "arch", "fish", "post", "harp"),
    "lamp": ("petal", "lantern", "orb", "birdcage", "pendant", "chandelier",
             "cloud", "moon", "terrarium", "candles", "jelly", "comet"),
}
KINDS = {kind: tuple(f"{kind}-{name}" for name in names) for kind, names in PARTS.items()}
SLOTS = {**{k: k for k in KINDS if k != "bay"}, "left": "bay", "right": "bay"}
STARTERS = tuple(piece for group in KINDS.values() for piece in group[:3])
BONUS = tuple(piece for group in KINDS.values() for piece in group[3:])
INTERVAL = 3
PALETTES = ("rose", "walnut", "eucalyptus", "marine", "honey", "lilac")
LIMITS = {
    "width": (-18, 18), "depth": (-14, 14), "shift": (-16, 16),
    "wx": (-100, 100), "wy": (-100, 100), "zoom": (-25, 30),
    "lx": (-100, 100), "ly": (-24, 40), "sx": (-100, 100), "sy": (0, 32),
}
OPTIONS = set(SLOTS) | set(LIMITS) | {"palette", "reverse", "frame"}


def fresh():
    return dict(owned=[], count=0, rooms={}, presets={})


def _valid_plan(plan, available, frames):
    if not isinstance(plan, dict) or "plan" not in plan or plan.keys() - OPTIONS:
        return False
    for slot, value in plan.items():
        if slot in SLOTS:
            if value not in KINDS[SLOTS[slot]] or value not in available:
                return False
        elif slot in LIMITS:
            lo, hi = LIMITS[slot]
            if type(value) is not int or not lo <= value <= hi:
                return False
        elif slot == "palette" and value not in PALETTES:
            return False
        elif slot == "reverse" and type(value) is not bool:
            return False
        elif slot == "frame" and (not isinstance(value, str) or value not in frames):
            return False
    return True


def validate(state, frames):
    if (not isinstance(state, dict) or set(state) != {"owned", "count", "rooms", "presets"}
            or not isinstance(state["owned"], list) or len(state["owned"]) > len(BONUS)
            or any(key not in BONUS for key in state["owned"])
            or len(set(state["owned"])) != len(state["owned"])
            or type(state["count"]) is not int or not 0 <= state["count"] < INTERVAL
            or not isinstance(state["rooms"], dict) or not isinstance(state["presets"], dict)
            or not (state["rooms"].keys() | state["presets"].keys()) <= {"clone", "gana", "lisette"}):
        raise ValueError("방 개조 기록을 확인하세요.")
    available = set(STARTERS).union(state["owned"])
    if (not all(_valid_plan(plan, available, frames) for plan in state["rooms"].values())
            or not all(isinstance(row, dict) and row.keys() <= {"1", "2", "3"}
                       and all(_valid_plan(plan, available, frames) for plan in row.values())
                       for row in state["presets"].values())):
        raise ValueError("방 개조 기록을 확인하세요.")


def draw(state, count):
    """An extra item every three openings, with no change to the regular pool."""
    earned, state["count"] = divmod(state["count"] + count, INTERVAL)
    remaining = [key for key in BONUS if key not in state["owned"]]
    won = [remaining.pop(randbelow(len(remaining))) for _ in range(min(earned, len(remaining)))]
    state["owned"].extend(won)
    if not remaining:
        state["count"] = 0
    return won


def remodel(state, assistant, request, frames):
    if not isinstance(request, dict) or set(request) != {"before", "after"}:
        raise ValueError("방 개조 기록을 확인하세요.")
    rooms = state["rooms"]
    if rooms.get(assistant) != request["before"]:
        raise ValueError("방 구조가 변경됐습니다. 꾸미기 화면을 다시 여세요.")
    plan = request["after"]
    if plan is None:
        rooms.pop(assistant, None)
    elif _valid_plan(plan, set(STARTERS).union(state["owned"]), frames):
        rooms[assistant] = plan.copy()
    else:
        raise ValueError("방 개조 기록을 확인하세요.")


def preset(state, assistant, action, key):
    rooms = state["rooms"]
    saved = state["presets"].setdefault(assistant, {})
    if action == "apply_preset":
        if key in saved:
            rooms[assistant] = saved[key].copy()
        else:
            rooms.pop(assistant, None)
    elif action == "save_preset" and assistant in rooms:
        saved[key] = rooms[assistant].copy()
    else:
        saved.pop(key, None)


def view(state, assistant, won):
    return dict(selected=state["rooms"].get(assistant), presets=state["presets"].get(assistant, {}),
                owned=[*STARTERS, *state["owned"]], total=len(STARTERS) + len(BONUS), won=won,
                every=INTERVAL, until=INTERVAL - state["count"] if len(state["owned"]) < len(BONUS) else 0)
