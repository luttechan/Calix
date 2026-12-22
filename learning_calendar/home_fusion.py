"""Orchard workshop. One player-wide pattern ledger, never consume a discovery."""
from collections import Counter
from json import dumps, loads
from .vesper_lottery import randbelow

from . import home_interiors

KEY = "orchard_fusion"
TIERS = ("common", "rare", "legendary", "transcendent")
# Each tuple gives promotion %, destruction % and the guaranteed attempt.
RULES = ((32, 8, 8), (16, 8, 14), (7, 10, 28))
DEMOTION = (0, 12, 18)
STAR_CAP = 300
COLLECTION_CAP = 16

# Save-format bounds are independent of live guarantees. Keep earned streaks
# even if the player visits a location where a reward cannot drop yet.
OLD_CAPS = (3, 4, 6)
V2_CAPS = (8, 16, 40)
V2_STAR_LIMIT = 500
V2_COLLECTION_LIMIT = 24
THEMES = (("bakery", "shower", "vinyl"), ("festival", "post", "reef"), ("weather", "express", "moonmill"))
COLLECTIONS = (
    ("bakery", "#efac75", (
        ("토끼 빵집 간판", "Bunny Bakery Sign"), ("갓 구운 토끼식빵", "Bunny Milk Loaf"),
        ("벽돌 화덕", "Brick Bread Oven"), ("바삭한 와플 매트", "Waffle Mat"))),
    ("shower", "#72c8cc", (
        ("소나기 노선도", "Rainy Day Bus Map"), ("개구리 라디오", "Frog Radio"),
        ("빗속의 벤치", "Bus Stop Bench"), ("물웅덩이 매트", "Puddle Mat"))),
    ("festival", "#fa8369", (
        ("금붕어 풍경", "Goldfish Wind Bell"), ("여름밤 빙수", "Festival Shaved Ice"),
        ("사탕 사과 가판대", "Candy Apple Stall"), ("비단잉어 방석", "Koi Cushion"))),
    ("post", "#e39458", (
        ("우편 분류함", "Letter Sorter"), ("다람쥐 잉크병", "Squirrel Inkwell"),
        ("단풍 배달 자전거", "Maple Mail Bike"), ("편지 봉투 러그", "A Letter Home"))),
    ("weather", "#89cef0", (
        ("무지개 기압계", "Prism Barometer"), ("구름 표본 돔", "Cloud Specimen"),
        ("고래 비행선", "Whaleship"), ("하늘 고래 러그", "Skywhale Rug"))),
    ("express", "#c9a4f9", (
        ("은하역 양면시계", "Galaxy Station Clock"), ("새벽행 모형 열차", "Dawn Express"),
        ("별자리 승차권 기계", "Astral Ticket Machine"), ("달의 궤도 카펫", "Lunar Orbit Carpet"))),
    ("vinyl", "#ef9478", (
        ("고양이 네온 사인", "Cat Neon Sign"), ("체리 턴테이블", "Cherry Turntable"),
        ("냥발 주크박스", "Paw Jukebox"), ("피아노 건반 러그", "Piano Key Rug"))),
    ("reef", "#55d9d7", (
        ("산호 극장 간판", "Coral Marquee"), ("진주 조개 보석함", "Pearl Clamshell"),
        ("해파리 관람석", "Jellyfish Seat"), ("밤바다 가오리 러그", "Starlit Ray Rug"))),
    ("moonmill", "#d3affc", (
        ("옥토끼 보름달", "Jade Hare Moon"), ("별가루 절구", "Stardust Mortar"),
        ("구름 수차 방앗간", "Cloud Watermill"), ("초승달 떡살 러그", "Crescent Rice Cake Rug"))),
)
TIER_INDEX = {theme: i for i, themes in enumerate(THEMES) for theme in themes}
ITEMS = tuple(
    dict(id=f"craft-{theme}-{slot}", condition="craft", target=theme, name=ko, en=en,
         rarity=TIERS[1 + TIER_INDEX[theme]], slot=slot, color=color)
    for theme, color, pieces in COLLECTIONS
    for slot, (ko, en) in zip(("wall", "desk", "floor", "rug"), pieces, strict=True)
)
LIMIT = 2**53 - 1


def odds(index, misses):
    base, broken, cap = RULES[index]
    misses = min(misses, cap - 1)
    guaranteed = misses == cap - 1
    success = 100 if guaranteed else base
    broken = 0 if guaranteed else broken
    downgrade = 0 if guaranteed else DEMOTION[index]
    return dict(success=success, breakage=broken, downgrade=downgrade,
                stay=100-success-broken-downgrade, misses=misses, cap=cap)


def validate(entry, owned):
    from .assistant_home import BY_ID
    if not isinstance(entry, dict):
        raise ValueError("합성 도안 기록을 확인하세요.")
    version = entry.get("version", 1)
    if type(version) is not int or version not in (1, 2):
        raise ValueError("합성 도안 기록을 확인하세요.")
    required = {"stock", "misses", "revision"}
    if version == 2:
        required.update(("version", "star_misses"))
        if "item_misses" in entry:
            required.add("item_misses")
            if type(entry["item_misses"]) is not int or not 0 <= entry["item_misses"] < V2_COLLECTION_LIMIT:
                raise ValueError("수집품 획득 기록을 확인하세요.")
        if type(entry.get("star_misses")) is not int or not 0 <= entry["star_misses"] < V2_STAR_LIMIT:
            raise ValueError("별사탕 획득 기록을 확인하세요.")
    caps = OLD_CAPS if version == 1 else V2_CAPS
    if (set(entry) - {"interior"} != required
            or type(entry["revision"]) is not int or not 0 <= entry["revision"] <= LIMIT
            or not isinstance(entry["stock"], dict) or not entry["stock"].keys() <= set(owned)
            or not isinstance(entry["misses"], list) or len(entry["misses"]) != len(RULES)
            or any(type(n) is not int or not 0 <= n < cap for n, cap in zip(entry["misses"], caps))
            or any(key not in BY_ID or BY_ID[key]["rarity"] == TIERS[-1] or type(n) is not int
                   or not 1 <= n <= LIMIT for key, n in entry["stock"].items())):
        raise ValueError("합성 도안 기록을 확인하세요.")
    if "interior" in entry:
        home_interiors.validate(entry["interior"])
    return entry


def current(entry):
    """Keep the previous promised number of tries for a streak already in progress."""
    if entry.get("version", 1) == 2:
        return entry if "item_misses" in entry else dict(entry, item_misses=0)
    return dict(entry, version=2, star_misses=0, item_misses=0, misses=[
        rule[2] - old + n if n else 0 for n, old, rule in zip(entry["misses"], OLD_CAPS, RULES, strict=True)
    ])


def read(store, owned):
    from .assistant_home import BY_ID
    raw = store.get_meta(KEY)
    if not raw:
        return dict(stock={k: 1 for k in owned if BY_ID[k]["rarity"] != TIERS[-1]},
                    misses=[0, 0, 0], revision=0, version=2, star_misses=0, item_misses=0)
    return current(validate(loads(raw), owned))


def _credit(stock, key, n=1):
    stock[key] = min(LIMIT, stock.get(key, 0) + n)


def chest(entry, owned, items, opened):
    """One usable pattern per box. Bulk openings stay bounded by catalog size."""
    from .assistant_home import BY_ID
    stock = entry["stock"]
    before = sum(stock.values())
    for item in items:
        if item["rarity"] != TIERS[-1]:
            _credit(stock, item["id"])
            opened -= 1
    if opened:
        # A jackpot or a points-only roll copies an existing design, not a locked item.
        choices = [key for key in owned if BY_ID[key]["rarity"] != TIERS[-1]]
        if choices:
            start = randbelow(len(choices))
            each, extra = divmod(opened, len(choices))
            for i, key in enumerate(choices):
                n = each + int((i - start) % len(choices) < extra)
                if n:
                    _credit(stock, key, n)
    return sum(stock.values()) - before


def _pool(theme, owned):
    pieces = [item for item in ITEMS if item["target"] == theme]
    return [item for item in pieces if item["id"] not in owned]


def _lower_pattern(owned, index, first):
    from .assistant_home import BY_ID, START_REGION
    lower = TIERS[index - 1]
    choices = [BY_ID[key] for key in owned if BY_ID[key]["rarity"] == lower]
    if not choices:
        # A new player can pull a high tier first. Never unlock gated regions
        # via a demotion, even when the player owns no lower-tier pattern yet.
        choices = [item for item in BY_ID.values()
                   if item["rarity"] == lower and (item["condition"] == "start"
                   or (item["condition"] == "region" and item["target"] == START_REGION))]
    same_slot = [item for item in choices if item["slot"] == first["slot"]]
    pool = same_slot or choices
    return pool[randbelow(len(pool))]["id"]


def combine(entry, owned, request):
    from .assistant_home import BY_ID
    if (not isinstance(request, dict) or type(request.get("revision")) is not int
            or request["revision"] != entry["revision"]):
        raise ValueError("도안 수량이 바뀌었습니다. 다시 선택하세요.")
    ids, theme = request.get("ids"), request.get("theme")
    if not isinstance(ids, list) or len(ids) != 3 or not all(isinstance(s, str) for s in ids):
        raise ValueError("같은 등급의 도안 3장이 필요합니다.")
    stock = entry["stock"]
    if any(stock.get(key, 0) < n for key, n in Counter(ids).items()):
        raise ValueError("도안이 부족합니다.")
    first = BY_ID[ids[0]]
    index = TIERS.index(first["rarity"])
    if index >= len(RULES) or any(BY_ID[key]["rarity"] != first["rarity"] for key in ids):
        raise ValueError("같은 등급의 도안 3장이 필요합니다.")
    if theme not in THEMES[index]:
        raise ValueError("합성할 세트를 확인하세요.")
    pool = _pool(theme, owned)
    copy = not pool
    if copy:
        if index == 2:
            raise ValueError("이미 완성한 세트입니다.")
        # Finished intermediate sets still yield material for the next promotion.
        pool = [item for item in ITEMS if item["target"] == theme]
    match = [item for item in pool if item["slot"] == first["slot"]]
    rule = odds(index, entry["misses"][index])
    roll = randbelow(100)
    if roll < rule["success"]:
        kind = "success"
    elif roll < rule["success"] + rule["stay"]:
        kind = "stay"
    elif roll < 100 - rule["breakage"]:
        kind = "downgrade"
    else:
        kind = "break"
    # Only patterns are consumable. On a hold, the last two stay in inventory.
    spent = 1 if kind == "stay" else 3
    for key in ids[:spent]:
        stock[key] -= 1
        if not stock[key]:
            del stock[key]
    result = dict(kind=kind, spent=spent)
    if kind == "downgrade":
        key = _lower_pattern(owned, index, first)
        known = key in owned
        if not known:
            owned.append(key)
        _credit(stock, key)
        result.update(item=key, patternOnly=known)
    elif kind == "success":
        choices = match or pool
        reward = choices[randbelow(len(choices))]
        key = reward["id"]
        if not copy:
            owned.append(key)
        if index < 2:
            _credit(stock, key)
        result.update(item=key, patternOnly=copy)
    entry["misses"][index] = 0 if kind == "success" else entry["misses"][index] + 1
    return result


def save(store, entry, owned):
    entry["revision"] += 1
    store.set_meta(KEY, dumps(validate(entry, owned), separators=(",", ":")), _commit=False)


def view(entry, owned, result):
    rates = [odds(i, n) for i, n in enumerate(entry["misses"])]
    return dict(stock=entry["stock"], misses=[rate["misses"] for rate in rates],
                revision=entry["revision"], result=result, odds=rates,
                sets=[dict(theme=k, tier=i, remaining=[item["slot"] for item in _pool(k, owned)])
                      for i, themes in enumerate(THEMES) for k in themes])
