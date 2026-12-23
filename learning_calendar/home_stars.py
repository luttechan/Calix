"""Regional study drops, permanent item levels and paid upgrade attempts."""
from collections import Counter
from functools import lru_cache
from hashlib import sha256
import json
import re
from .vesper_lottery import randbelow

from . import star_catalog as cat
from .orchard_space import SPACE_DESTINATIONS, can_travel

KEY = "orchard_stars"
PENDING_KEY = "orchard_session_drop"
INVALID = "별빛 강화 기록을 확인하세요."
STALE = "재료 수량이 바뀌었습니다. 다시 확인하세요."
MAX_RUNS = 100_000


def fresh():
    return {"site": None, "levels": {}, "misses": {}, "runs": {}, "last": None, "rev": 0}


def _check(ok):
    if not ok:
        raise ValueError(INVALID)


def _number(n, low, high):
    return type(n) is int and low <= n <= high


def _retry(entry):
    # v1 encoded the number of paid misses as a bare integer. Do not convert
    # those attempts to the new curve on load, migration or cloud restore.
    if type(entry) is int:
        return entry, True
    _check(isinstance(entry, dict) and entry.keys() == {"v", "count"}
           and type(entry["v"]) is int and entry["v"] == 2)
    return entry["count"], False


# A missing order denotes a step paid before regional bundles existed.
# New orders keep one entry per attempt, including the final successful one.
# None = dedicated recipe, a site ID = substitute, "$" = a preserved earlier
# price when an older, already paid step switches to substitute materials.
_CLASSIC = "$"


def _classic(state, key, target):
    step = str(target)
    trail = state.get("orders", {}).get(key, {}).get(step)
    return (trail[0] == _CLASSIC if trail else
            step in state.get("failures", {}).get(key, {}))


def _check_bills(stock, item, level, losses, orders):
    ceiling = min(cat.MAX_STARS, level + 1)
    for table in (losses, orders):
        _check(isinstance(table, dict) and len(table) <= ceiling)
        for step in table:
            _check(isinstance(step, str) and re.fullmatch(r"[1-9]|10", step) and int(step) <= ceiling)
    for n in range(1, ceiling + 1):
        step = str(n)
        count, old_rate = _retry(losses[step]) if step in losses else (0, False)
        if step in losses:
            _check(_number(count, 1, cat.upgrade_odds(n, previous=old_rate)["until"] - 1))
        won = n <= level
        if step not in orders:
            if won or count:
                old = cat.classic_recipe(item, n)
                if won:
                    stock.subtract(old)
                stock[cat.base_material(old)] -= count
            continue
        trail = orders[step]
        _check(isinstance(trail, list) and len(trail) == count + int(won) and trail)
        classic = trail[0] == _CLASSIC
        _check(not old_rate or classic)
        if classic:
            _check(count > 0 and len(trail) > 1)
        # Group repeated attempts. A player can switch regions between tries.
        _check(all(site is None or isinstance(site, str) for site in trail))
        for site, times in Counter(trail).items():
            if site == _CLASSIC:
                _check(classic)
                bill = cat.classic_recipe(item, n)
            else:
                _check(site is not None or not classic)
                _check(site is None or site in cat.SITES and cat.SITES[site][1] < n - 1)
                bill = cat.recipe(item, n, site)
            if won and site == trail[-1]:
                stock.subtract(bill)
                times -= 1
            stock[cat.base_material(bill)] -= times


def _balance(state, owned=None):
    from .assistant_home import BY_ID
    _check(isinstance(state, dict) and state.keys() - {"failures", "orders"} == fresh().keys())
    failures, orders = state.get("failures", {}), state.get("orders", {})
    levels, misses, runs = state["levels"], state["misses"], state["runs"]
    for ledger in (levels, failures, orders):
        _check(isinstance(ledger, dict) and ledger.keys() <= BY_ID.keys())
        _check(owned is None or ledger.keys() <= set(owned))
    _check(state["site"] is None or isinstance(state["site"], str) and state["site"] in cat.SITES)
    _check(_number(state["rev"], 0, 2**53 - 1) and isinstance(runs, dict) and len(runs) <= MAX_RUNS)
    _check((not runs and state["last"] is None) or (isinstance(state["last"], str) and state["last"] in runs))
    _check(isinstance(misses, dict) and misses.keys() <= cat.MATERIALS.keys())
    for k, count in misses.items():
        _check(_number(count, 1, cat.MATERIALS[k][4] - 1))
    stock = Counter()
    for code, row in runs.items():
        _check(isinstance(code, str) and re.fullmatch("[0-9a-f]{24}", code))
        _check(isinstance(row, list) and len(row) >= 3 and isinstance(row[0], str) and row[0] in cat.SITES)
        site, blocks, *wins = row
        band = cat.SITES[site][1]
        _check(_number(blocks, 1, 100_000) and len(wins) in (len(cat.CLASSIC_DROPS[band]), len(cat.BANDS[band])))
        for i, count in enumerate(wins):
            _check(_number(count, 0, blocks))
            stock[f"{site}/{i}"] += count
    for key in levels.keys() | failures.keys() | orders.keys():
        level = levels.get(key, 0)
        _check(_number(level, int(key in levels), cat.MAX_STARS))
        _check(key not in failures or failures[key])
        _check(key not in orders or orders[key])
        _check_bills(stock, BY_ID[key], level, failures.get(key, {}), orders.get(key, {}))
    _check(all(n >= 0 for n in stock.values()))
    return stock


def validate(state, owned=None):
    _balance(state, owned)
    return state


def read(store, owned=None):
    raw = store.get_meta(KEY)
    return validate(json.loads(raw), owned) if raw else fresh()


@lru_cache(maxsize=2)
def _checked_levels(raw, owned):
    # The timer frequently asks for a growth preview. Only recheck receipts
    # when the save or the inventory actually changes.
    return validate(json.loads(raw), owned)["levels"]


def equipped_levels(store, house):
    raw = store.get_meta(KEY)
    try:
        return _checked_levels(raw, tuple(house["owned"])).copy() if raw else {}
    except (TypeError, ValueError, RecursionError):
        return {}


def save(store, state):
    state["rev"] += 1
    store.set_meta(KEY, json.dumps(validate(state), separators=(",", ":")), _commit=False)


def site_open(key, level, growth, done):
    from .assistant_home import REGIONS
    if key in REGIONS:
        return level >= REGIONS[key]
    if key in SPACE_DESTINATIONS:
        return can_travel(SPACE_DESTINATIONS[key], level, growth)
    return key in cat.SITES and key.startswith("end-") and int(key[4:]) <= done


def selected(state, record, level, growth):
    if state["site"]:
        sites = [state["site"]]
    else:
        # Existing rooms have no explicit expedition preference.
        sites = [room.get("space") or room.get("region")
                 for _, room in sorted(record["rooms"].items())]
    return next((k for k in sites if k and site_open(k, level, growth, record["route_done"])), "orchard")


def departure(store, reward):
    from .assistant_home import read_home
    try:
        record = read_home(store, strict=True)
        # Only real level and growth unlock materials. Previewing a locked
        # stage with the developer kit must not mint its rewards.
        return selected(read(store), record, reward["earnedTier"] + 1, reward["growth"])
    except (ValueError, TypeError, RecursionError):
        return None  # Optional data must never block a study timer.


def _code(session):
    return sha256(("calix:study:" + session).encode()).hexdigest()[:24]


def settle(store, session, site, seconds):
    """Called inside the session-end transaction. A replay can never reroll a miss."""
    if not session or site not in cat.SITES or seconds < cat.BLOCK:
        return
    code = _code(session)
    try:
        state = read(store)
    except (ValueError, TypeError, RecursionError):
        return
    blocks = int(seconds // cat.BLOCK)
    if code in state["runs"] or len(state["runs"]) >= MAX_RUNS or blocks > 100_000:
        return
    wins = []
    misses = state["misses"]
    for i, (chance, cap) in enumerate(cat.BANDS[cat.SITES[site][1]]):
        key = f"{site}/{i}"
        count, streak = 0, misses.get(key, 0)
        for _ in range(blocks):
            if streak + 1 >= cap or randbelow(100) < chance:
                count += 1
                streak = 0
            else:
                streak += 1
        if streak:
            misses[key] = streak
        else:
            misses.pop(key, None)
        wins.append(count)
    state["runs"][code] = [site, blocks, *wins]
    state["last"] = code
    save(store, state)
    return {"id": code, "site": site, "rolls": blocks, "wins": wins}


def describe(drop):
    """Only expose labels and quantities in the notification, never a session id."""
    site, _, names = cat.SITES[drop["site"]]
    return {"place": site, "rolls": drop["rolls"],
            "items": [{"name": name, "count": count}
                      for name, count in zip(names[:len(drop["wins"])], drop["wins"], strict=True) if count]}


def _pay_pending(store, expected=None):
    raw = store.get_meta(PENDING_KEY)
    if not raw:
        return
    try:
        data = json.loads(raw)
        _check(isinstance(data, list) and len(data) == 3)
        key, site, blocks = data
        _check(isinstance(key, str) and re.fullmatch("[a-f0-9]{32}", key))
        _check(isinstance(site, str) and site in cat.SITES and _number(blocks, 1, 100_000))
        if key != expected and expected is not None:
            return
        with store.db:
            reward = settle(store, key, site, blocks * cat.BLOCK)
            if reward or _code(key) in read(store)["runs"]:
                store.set_meta(PENDING_KEY, "", _commit=False)
            return reward
    except (ValueError, TypeError, RecursionError):
        return


class StudyDrop:
    """One study sitting, including midnight, pause/resume and Anki subdeck switches."""

    def __init__(self, store):
        self.key, self.site, self.seconds = None, None, 0
        self.event = _pay_pending(store)  # A crash ends the local timer, not a mock exam.

    def begin(self, store, key, reward):
        if self.key is None:
            self.key, self.site = key, departure(store, reward)

    def track(self, store, delta):
        if self.site is None or delta <= 0:
            return
        before = self.seconds // cat.BLOCK
        self.seconds += delta
        blocks = self.seconds // cat.BLOCK
        if blocks > before:
            # The checkpoint and the earned focus seconds commit together. No
            # course, deck name or other private diary data is copied.
            store.set_meta(PENDING_KEY, json.dumps([self.key, self.site, blocks]), _commit=False)

    def finish(self, store):
        if self.key and self.seconds >= cat.BLOCK:
            self.event = _pay_pending(store, self.key) or self.event
        self.key, self.site, self.seconds = None, None, 0

    def take_event(self):
        event, self.event = self.event, None
        return describe(event) if event else None


def move(store, state, site):
    """A committed house move sets the destination of the next study session."""
    if state and state["site"] != site:
        state["site"] = site
        save(store, state)


def _odds(state, key, target):
    entry = state.get("failures", {}).get(key, {}).get(str(target))
    losses, previous = _retry(entry) if entry is not None else (0, False)
    return cat.upgrade_odds(target, losses, previous=previous)


def act(store, house, state, action, payload, level, growth):
    from .assistant_home import BY_ID
    if (not isinstance(payload, dict) or type(payload.get("rev")) is not int
            or payload["rev"] != state["rev"]):
        raise ValueError(STALE)
    key = payload.get("id")
    if action == "star_site":
        if (not isinstance(key, str) or key not in cat.SITES
                or not site_open(key, level, growth, house["route_done"])):
            raise ValueError("해금한 지역을 선택하세요.")
        if key != state["site"]:
            state["site"] = key
            save(store, state)
        return
    if action != "star_up" or not isinstance(key, str) or key not in house["owned"]:
        raise ValueError("보유한 아이템을 선택하세요.")
    current = state["levels"].get(key, 0)
    if current >= cat.MAX_STARS:
        raise ValueError("10성까지 강화한 아이템입니다.")
    if type(payload.get("star")) is not int or payload["star"] != current + 1:
        raise ValueError(STALE)
    target = current + 1
    stock = _balance(state, house["owned"])
    sub = payload.get("substitute")
    classic = _classic(state, key, target)
    if sub is not None and (not isinstance(sub, str) or sub not in cat.SITES):
        raise ValueError("대체 재료의 지역을 확인하세요.")
    cost = (cat.classic_recipe(BY_ID[key], target) if classic and sub is None
            else cat.recipe(BY_ID[key], target, sub))
    if any(stock[material] < n for material, n in cost.items()):
        raise ValueError("강화 재료가 부족합니다.")
    odds = _odds(state, key, target)
    success = odds["chance"] == 100 or randbelow(100) < odds["chance"]
    if not classic or sub is not None or str(target) in state.get("orders", {}).get(key, {}):
        orders = state.setdefault("orders", {}).setdefault(key, {})
        if str(target) not in orders:
            orders[str(target)] = [_CLASSIC] * (odds["attempt"] - 1)
        orders[str(target)].append(_CLASSIC if classic and sub is None else sub)
    if success:
        state["levels"][key] = target
        spent = cost
    else:
        steps = state.setdefault("failures", {}).setdefault(key, {})
        steps[str(target)] = odds["attempt"] if odds["previous"] else {"v": 2, "count": odds["attempt"]}
        spent = {cat.base_material(cost): 1}
    # Both outcomes advance rev and are saved in the same transaction as the
    # inventory. A stale double click cannot pay for or roll another attempt.
    save(store, state)
    return {"id": key, "star": target if success else current, "target": target,
            "success": success, "chance": odds["chance"], "attempt": odds["attempt"], "spent": spent}


def view(state, house, level, growth, result=None):
    from .assistant_home import BY_ID, REGIONS
    stock = _balance(state, house["owned"])
    current = selected(state, house, level, growth)
    sites = []
    for key, (name, band, parts) in cat.SITES.items():
        opened = site_open(key, level, growth, house["route_done"])
        mats = []
        for i, title in enumerate(parts):
            material = f"{key}/{i}"
            _, _, _, chance, cap = cat.MATERIALS[material]
            remaining = cap - state["misses"].get(material, 0)
            mats.append(dict(id=material, name=title, count=stock[material],
                             chance=chance, until=remaining, cap=cap,
                             special=max(0, i - len(cat.CLASSIC_DROPS[band]) + 1)))
        if opened or any(m["count"] for m in mats):
            sites.append(dict(id=key, name=name, band=band, unlocked=opened, materials=mats))
    plans, bundles = {}, {}
    for key in house["owned"]:
        n = state["levels"].get(key, 0)
        if n == cat.MAX_STARS:
            continue
        item = BY_ID[key]
        classic = _classic(state, key, n + 1)
        costs = (cat.classic_recipe if classic else cat.recipe)(item, n + 1)
        bundle = f'{n + 1}/{item["rarity"]}' if n else None
        if bundle:
            bundles[bundle] = cat.BUNDLES[bundle]
        site = next(iter(costs)).split("/")[0]
        plans[key] = dict(site=site, costs=costs, bundle=bundle, classic=classic,
                          basic=cat.base_material(costs), **_odds(state, key, n + 1),
                          level=REGIONS.get(site, 9 if site in SPACE_DESTINATIONS else 0),
                          growth=SPACE_DESTINATIONS.get(site, {}).get("points", 0),
                          stage=int(site[4:]) if site.startswith("end-") else 0)
    last = state["last"]
    recent = None
    if last:
        key, blocks, *wins = state["runs"][last]
        recent = dict(id=last, site=key, rolls=blocks, wins=wins)
    return dict(site=current, sites=sites, levels=state["levels"], rev=state["rev"],
                maxStars=cat.MAX_STARS,
                plans=plans, bundles=bundles, recent=recent, result=result, bonuses=cat.SLOTS, minutes=cat.BLOCK // 60)


def covers(current, previous):
    """Only a complete ledger can supersede earned stars and material drops."""
    if not previous:
        return True
    if not current:
        return False
    return (previous["runs"].keys() <= current["runs"].keys()
            and all(current["levels"].get(k, 0) >= n for k, n in previous["levels"].items()))


def merge(a, b, old, owned):
    if a is None or b is None:
        return validate(next((v for v in (a, b, old) if v is not None), fresh()), owned)
    a, b, old = (fresh() if s is None else validate(s) for s in (a, b, old))
    if a == b or (b == old and covers(a, b)):
        return validate(a, owned)
    if a == old and covers(b, a):
        return validate(b, owned)
    # A client predating this feature can omit the whole ledger. Even if
    # the other side hasn't changed, its earned stars must survive the sync.
    state = fresh()
    state["rev"] = max(a["rev"], b["rev"]) + 1
    state["site"] = b["site"] if a["site"] == old["site"] else a["site"]
    # Explicit last receipt remains stable when cloud JSON sorts dictionary keys.
    state["last"] = (b["last"] if a["last"] == old["last"] else a["last"]) or b["last"] or old["last"]
    for x in (old, a, b):
        for sid, receipt in x["runs"].items():
            if sid in state["runs"] and state["runs"][sid] != receipt:
                raise ValueError(INVALID)
            state["runs"][sid] = receipt
        for key, level in x["levels"].items():
            state["levels"][key] = max(level, state["levels"].get(key, 0))
    # Select a whole paid trail per item and step. A successful branch wins
    # over an unfinished one. Equivalent offline attempts never stack, and
    # their recipe must come from the same branch as the paid retries.
    branches = (old, a, b)
    tracks = set()
    for branch in branches:
        for ledger in ("orders", "failures"):
            for key, steps in branch.get(ledger, {}).items():
                tracks.update((key, step) for step in steps)
    for key, step in sorted(tracks):
        won = state["levels"].get(key, 0) >= int(step)
        candidates = []
        for branch in branches:
            if won and branch["levels"].get(key, 0) < int(step):
                continue
            entry = branch.get("failures", {}).get(key, {}).get(step)
            paid = branch.get("orders", {}).get(key, {}).get(step)
            losses, legacy = _retry(entry) if entry is not None else (0, False)
            # Ties keep earlier prices; otherwise use a stable order on both devices.
            priority = (losses, legacy, paid is None, json.dumps(paid))
            candidates.append((priority, entry, paid))
        _, entry, paid = max(candidates, key=lambda row: row[0])
        if entry is not None:
            state.setdefault("failures", {}).setdefault(key, {})[step] = entry
        if paid is not None:
            state.setdefault("orders", {}).setdefault(key, {})[step] = paid.copy()
    for key in a["misses"].keys() | b["misses"].keys():
        left, right, base = (s["misses"].get(key, 0) for s in (a, b, old))
        streak = right if left == base else left if right == base else max(left, right)
        if streak:
            state["misses"][key] = streak
    return validate(state, owned)
