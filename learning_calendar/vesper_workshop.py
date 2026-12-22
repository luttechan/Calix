"""Apply Vesper furniture, bond and crafting commands through Aurora's own rules."""
from base64 import b64decode
from hashlib import sha256
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.exceptions import InvalidSignature
from secrets import token_hex

from . import assistant_bond as bond, assistant_home as home, home_fusion, home_stars
from . import planner, vesper_lottery
from .calix_cloud_client import fingerprint

ROLL = "vesper_house_turn"
ACTIONS = frozenset((
    "equip", "clear", "layout", "layout_reset", "lighting", "wallpaper", "arrange",
    "region", "space", "space_departure", "name", "fuse", "star_site", "star_up",
    "open", "open_ten", "open_all", "remodel", "interior", "apply_preset", "remove_preset",
    "save_preset", "pin", "read_page", "spring", "world_end", "background", "bond"
))


def turn(store):
    value = store.get_meta(ROLL)
    if not value:
        value = token_hex(16)
        store.set_meta(ROLL, value)
    return value


def next_turn(seed):
    return sha256((seed + ":next").encode("ascii")).hexdigest()[:32]


def actor(api, browser):
    if browser.get("calix-orchard-assistant") in ("custom", '"custom"', "gana", '"gana"'):
        from .focus_assistant import load_assistant
        if load_assistant(getattr(api, "device_folder", api.folder), _include_arrival=False) is not None:
            return "gana"
    return "clone"


# The optional iOS cast never installs the Windows assistant or transfers private artwork.
CAST_PUBLIC = b64decode("WJjS91e0MKwnmUDLXTQVT36hXWDsKG+c7UTbN55e60Y=")


def admits(order):
    if not isinstance(order.get("castTicket"),str) or len(order["castTicket"]) != 88:
        return False
    try:
        message = ("vesper-companion-v1|"+order["turn"]+"|"+order["id"]+"|"+order["action"]).encode("ascii")
        signature = b64decode(order["castTicket"],validate=True)
        Ed25519PublicKey.from_public_bytes(CAST_PUBLIC).verify(signature,message)
    except (TypeError, KeyError, ValueError, InvalidSignature):
        return False
    return True


def info(api, rewards, browser):
    who = actor(api, browser)
    # Never use a temporary tester preview to grant a permanent item.
    level = rewards["earnedTier"] + 1
    days = sum(row["seconds"] >= 600 for row in api.focus.focus_days())
    result = home.visit(api.store, who, level, days, growth=rewards["growth"])
    stars = result.get("stars") or {}
    other = "gana" if who=="clone" else "clone"
    alternate = home.visit(api.store, other, level, days, growth=rewards["growth"])
    alternate = dict(who=other,memories=alternate["memories"],bond=bond.bond_state(api.store,other))
    return dict(turn=turn(api.store), version=1, who=who, stats=result["progress"],
                secondary=alternate, balance={m["id"]: m["count"] for s in stars.get("sites", []) for m in s["materials"] if m["count"]},
                prices={k:p for k,p in stars.get("plans",{}).items() if p["classic"] or p["previous"]},
                minutes=result["next_roll"], memories=result["memories"], route=result["space"]["finalRoute"],
                bond=bond.bond_state(api.store, who))


def _check_roll(action, result, expected):
    if action in home.OPEN_ACTIONS:
        actual = dict(ids=[i["id"] for i in result["draws"]],
                      bonus=result["interior"]["building"]["won"], finishes=result["interior"]["won"],
                      points=result["points_earned"], tickets=result["rename_tickets_earned"],
                      count=result["opened_count"])
    elif action == "fuse":
        fusion = result["fusion"]["result"]
        actual = dict(kind=fusion["kind"], item=fusion.get("item", ""))
    elif action == "star_up":
        enhancement = result["stars"]["result"]
        actual = dict(win=enhancement["success"],spent=enhancement["spent"])
    else:
        return
    if not isinstance(expected, dict) or actual != expected:
        raise ValueError("PC와 iPhone의 소꿉집 상태가 다릅니다.")


def apply(api, ident, value):
    store = api.store
    planner._id(ident)
    if not isinstance(value,dict) or value.get("id") != ident:
        raise ValueError("소꿉집 요청을 확인하세요.")
    mark = "vesper_room_" + ident
    digest = fingerprint(value)
    if store.get_meta(mark) == digest:
        return
    if store.get_meta(mark):
        raise ValueError("이미 처리된 요청입니다.")
    action, who = value["action"], value["who"]
    if action not in ACTIONS or who not in bond.ASSISTANTS or value.get("version") != 1:
        raise ValueError("소꿉집 요청을 확인하세요.")
    if who == "gana" and not admits(value):
        from .focus_assistant import load_assistant
        if load_assistant(getattr(api, "device_folder", api.folder), _include_arrival=False) is None:
            raise ValueError("설치된 어시스턴트를 확인하세요.")
    seed = turn(store)
    if seed != value["turn"]:
        raise ValueError("소꿉집 동기화 순서를 확인하세요.")
    item = value.get("item")
    reserved = None
    rewards = api.focus.rewards()
    level, growth = rewards["earnedTier"] + 1, rewards["growth"]
    days = sum(row["seconds"] >= 600 for row in api.focus.focus_days())

    def commit(result):
        _check_roll(action, result, value.get("expect"))
        store.set_meta(mark,digest,_commit=False)
        store.set_meta(ROLL,next_turn(seed),_commit=False)

    if action == "bond":
        if value.get("day") != home.today_key() or not isinstance(item, dict):
            raise ValueError("오늘의 교류 활동을 확인하세요.")
        bond.interact(store, who, item["action"], item.get("gift"), receipt=commit)
    elif action == "background":
        home.orchard_background(store, level, growth, change=True, item=item, receipt=commit)
    else:
        if action in home.OPEN_ACTIONS:
            record = home.read_home(store, strict=True)
            fusion = home_fusion.read(store, record["owned"])
            if not isinstance(item,dict) or item.get("revision") != fusion["revision"]:
                raise ValueError("도안 수량을 다시 확인하세요.")
            if type(item.get("boxes")) is not int or not 1 <= item["boxes"] <= 2**31-1:
                raise ValueError("남은 상자를 확인하세요.")
            if action == "open_all":
                reserved,item=item["boxes"],None
            else:
                # Newly completed sessions may have added boxes while the phone was offline.
                if item["boxes"] > record["boxes"]:
                    raise ValueError("남은 상자를 확인하세요.")
                item=None
        if action=="name" and value.get("before","") != home.read_home_names(store,strict=True)["names"].get(who,""):
            raise ValueError("이름이 변경됐습니다.")
        with vesper_lottery.rolls(seed):
            home.visit(store, who, level, days, action, item, growth=growth, receipt=commit, reserved=reserved)
