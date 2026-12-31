"""Orchard Homes collects decorations and accessories from study drops."""

from collections import Counter
from datetime import datetime
from json import dumps, loads
from random import SystemRandom
from .vesper_lottery import randbelow, tickets

from .assistant_bond import ASSISTANTS, _valid_day, read_bonds, RANKS
from .models import KST
from . import route_finale, home_memories, home_fusion, home_interiors, room_build, home_stars, star_catalog
from .orchard_space import SPACE_DESTINATIONS, can_travel, space_chart, unlocked_chapters
from .room_furniture import ROOM_COLLECTIONS, ROOM_FURNITURE, replace_outfit

KEY = "assistant_homes"
NAMES_KEY = "assistant_home_names"
CHEST_SLOTS_KEY = "assistant_home_chest_slots"
CHEST_TIME_KEY = "assistant_home_chest_seconds"
CHEST_POINTS_KEY = "assistant_home_chest_points"
ROLL_SECONDS = 30 * 60
PREVIOUS_ROLL_SECONDS = 5 * 60
LEGACY_ROLL_SECONDS = 20 * 60
MAX_BOXES = 2**31 - 1
SLOTS = ("wall", "desk", "floor", "rug")
FRUIT_SLOTS = ("weapon", "trinket")
RARITY_WEIGHTS = {"common": 887, "rare": 90, "legendary": 20, "transcendent": 3}
DRAW_SCALE = sum(RARITY_WEIGHTS.values())
RARITY_CHANCES = {k: n * 100 / DRAW_SCALE for k, n in RARITY_WEIGHTS.items()}
OPEN_ACTIONS = ("open", "open_ten", "open_all")
RENAME_TICKET_CHANCE = 2
MAX_HOME_NAME = 28
WALLPAPERS = ("original", "berry-milk", "cocoa-check", "pear-blossom", "blueberry-stars")
LIGHTING = ("day", "dusk", "night")
DECOR_SLOTS = SLOTS
CHEST_RANDOM = SystemRandom()
ROOM_GROWTH_RARITY = {"common": 2, "rare": 4, "legendary": 6, "transcendent": 8}
ROOM_GROWTH_COMPLETE = 6
ROOM_GROWTH_MATCH = {2: 4, 3: 4, 4: 8}
ROOM_GROWTH_CATALOG_SIZE = 5
ROOM_GROWTH_CATALOG_BONUS = 2
ROOM_GROWTH_LIMIT = 40
REGIONS = {"orchard": 1, "city": 2, "commute": 3, "river": 4, "library": 6, "overlook": 8}
START_REGION = next(iter(REGIONS))
FIELDS = ("id", "name", "en", "slot", "icon", "color", "rarity", "condition", "target")

CATALOG = tuple(dict(zip(FIELDS, row)) for row in (
    ('ribbon-lamp', '딸기리본 등불', 'Berrybow Lantern', 'desk', '🏮', '#efa2b9', 'common', 'start', 0),
    ('cocoa-stove', '코코아콩 화로', 'Cocoa Bean Stove', 'floor', '🔥', '#d98b62', 'common', 'start', 0),
    ('postcard', '달 한 조각 엽서', 'Pocket Moon Postcard', 'wall', '🌙', '#aaaadc', 'common', 'start', 0),
    ('peach-rug', '복숭아 보송 러그', 'Peach-Puff Rug', 'rug', '🍑', '#e6a487', 'common', 'start', 0),
    ('seedling', '꼬물잎 화분', 'Wiggleleaf Pot', 'desk', '🪴', '#92ac76', 'common', 'start', 0),
    ('paper-clock', '똑딱 밤톨시계', 'Tick-Tock Acorn', 'wall', '🕰️', '#c4aa82', 'common', 'days', 3),
    ('cocoa-shelf', '코코아 책꽂이', 'Cocoa Cubby Shelf', 'wall', '📚', '#ab795d', 'common', 'bond', 2),
    ('window-mobile', '잘 자요 별 모빌', 'Sleepy Star Mobile', 'wall', '✨', '#b598db', 'rare', 'fruit', 4),
    ('orchard-map', '소꿉 과수원 지도', 'Pocket Orchard Map', 'wall', '🗺️', '#bfa983', 'rare', 'days', 7),
    ('tiny-aquarium', '퐁당 금붕어집', 'Splashy Goldfish Tank', 'desk', '🐟', '#80b7bd', 'rare', 'fruit', 5),
    ('record-player', '자장자장 축음기', 'Lullaby Gramophone', 'desk', '🎶', '#d49a86', 'rare', 'bond', 3),
    ('pillow-stack', '리본빵 쿠션', 'Ribbon Bun Cushions', 'floor', '🧸', '#e5a3bd', 'rare', 'bond', 3),
    ('meteor-rug', '유성사탕 러그', 'Comet Candy Rug', 'rug', '☄️', '#9e91cf', 'rare', 'days', 14),
    ('lunar-terrarium', '백련 물방울병', 'Lotus Dew Terrarium', 'desk', '🪷', '#a8beb2', 'legendary', 'fruit', 9),
    ('time-mirror', '초승달 손거울', 'Little Crescent Mirror', 'wall', '🪞', '#bea3d9', 'legendary', 'bond', 5),
    ('constellation-carpet', '별잼 양탄자', 'Star Jam Carpet', 'rug', '🌌', '#8d80cd', 'transcendent', 'days', 60),
    ('pink-bow', '딸기우유 리본', 'Strawberry Milk Bow', 'head', '🎀', '#efa2bf', 'common', 'start', 0),
    ('cocoa-beret', '초코송이 베레모', 'Choco Puff Beret', 'head', '🧢', '#a46853', 'common', 'start', 0),
    ('acorn-hood', '밤톨 후드', 'Acorn Hood', 'head', '🌰', '#b98362', 'common', 'fruit', 2),
    ('knit-muffler', '우유거품 목도리', 'Milk Foam Scarf', 'neck', '🧣', '#e4cbb4', 'common', 'days', 2),
    ('strawberry-pin', '딸기씨 삔', 'Berry Seed Clip', 'head', '🍓', '#d7778e', 'common', 'fruit', 3),
    ('cocoa-cape', '코코아 한 모금 망토', 'Cocoa Sip Cape', 'neck', '🍫', '#9b644e', 'rare', 'bond', 2),
    ('moon-hairpin', '달방울 머리핀', 'Moon Drop Pin', 'head', '🌙', '#c2b1df', 'rare', 'days', 7),
    ('clover-scarf', '토끼풀 목도리', 'Bunny Clover Scarf', 'neck', '☘️', '#85ad90', 'rare', 'fruit', 5),
    ('velvet-bow', '블루베리 나비넥타이', 'Blueberry Bow Tie', 'neck', '🎀', '#be7b9b', 'rare', 'bond', 3),
    ('librarian-hat', '책벌레 모자', 'Bookworm Cap', 'head', '🎩', '#8c7fa8', 'rare', 'days', 14),
    ('luminous-crown', '별사탕 왕관', 'Star Candy Crown', 'head', '👑', '#e6bd76', 'transcendent', 'fruit', 10),
    ('night-mantle', '한밤의 블루베리 망토', 'Midnight Blueberry Cape', 'neck', '🌌', '#968bc7', 'legendary', 'bond', 5),
    ('berry-saber', '딸기꼭지 검', 'Berry Stem Saber', 'weapon', '🍓', '#dd879a', 'common', 'start', 0),
    ('banana-boomerang', '반달 바나나', 'Half-Moon Banana', 'weapon', '🍌', '#e4be65', 'common', 'start', 0),
    ('kiwi-shield', '키위 한 조각 방패', 'Kiwi Slice Shield', 'weapon', '🥝', '#a5bd7c', 'common', 'fruit', 3),
    ('mango-wand', '망고 쪽쪽봉', 'Mango Pop Wand', 'weapon', '🥭', '#e8af65', 'common', 'fruit', 4),
    ('plum-fan', '자두 사르륵 부채', 'Plum Petal Fan', 'weapon', '🪭', '#a782bf', 'rare', 'bond', 2),
    ('lemon-whistle', '삐약 레몬 호루라기', 'Pip Lemon Whistle', 'weapon', '🍋', '#dfc16d', 'rare', 'days', 7),
    ('melon-banner', '멜론밭 깃발', 'Melon Patch Flag', 'weapon', '🍈', '#9ab88a', 'rare', 'fruit', 6),
    ('pineapple-hammer', '파인 통통 망치', 'Pineapple Bonker', 'weapon', '🍍', '#daa76d', 'rare', 'fruit', 7),
    ('grape-scepter', '포도송이 왕홀', 'Grapebunch Scepter', 'weapon', '🍇', '#b79cda', 'rare', 'bond', 3),
    ('starlight-sword', '별빛 설탕검', 'Starlight Sugar Blade', 'weapon', '✨', '#c5a9e4', 'legendary', 'fruit', 9),
    ('lotus-staff', '연꽃 물방울봉', 'Lotus Drop Staff', 'weapon', '🪷', '#adcbca', 'legendary', 'fruit', 11),
    ('chalice-scepter', '성배 열매 홀', 'Chalice Berry Scepter', 'weapon', '🏆', '#e0ba76', 'transcendent', 'fruit', 15),
    ('moon-mug', '달코코아 한 잔', 'Mug of Moon Cocoa', 'trinket', '☕', '#9f9dd2', 'common', 'start', 0),
    ('paper-star', '접어둔 종이별', 'Pocket Paper Star', 'trinket', '⭐', '#e3be70', 'common', 'start', 0),
    ('orchard-basket', '한입 과일바구니', 'Tiny Harvest Basket', 'trinket', '🧺', '#c49673', 'common', 'days', 2),
    ('choco-parcel', '꼬마 초콜릿 꾸러미', 'Little Choco Parcel', 'trinket', '🍫', '#aa7760', 'common', 'bond', 2),
    ('berry-parasol', '딸기잎 양산', 'Berry Leaf Parasol', 'trinket', '☂️', '#d28bb2', 'rare', 'fruit', 4),
    ('firefly-jar', '반딧불이 잠옷병', 'Sleepy Firefly Jar', 'trinket', '🫙', '#a6c191', 'rare', 'days', 10),
    ('moonstone', '초승달 젤리돌', 'Crescent Jelly Pebble', 'trinket', '🌙', '#b2b0df', 'rare', 'bond', 3),
    ('message-bottle', '사과꽃 편지병', 'Apple Blossom Letter', 'trinket', '📜', '#87b1b4', 'rare', 'days', 20),
    ('clockwork-bunny', '태엽 토끼콩', 'Clockwork Bunny Bean', 'trinket', '🐇', '#efb2c7', 'legendary', 'bond', 4),
    ('star-compass', '별설탕 나침반', 'Star Sugar Compass', 'trinket', '🧭', '#b6a0d9', 'transcendent', 'days', 45),
    ('sprout-watering-can', '새싹 물뿌리개', 'Sprout Watering Can', 'desk', '🌱', '#aeb382', 'common', 'region', 'orchard'),
    ('picnic-quilt', '딸기잼 소풍 매트', 'Berry Jam Picnic Mat', 'rug', '🍓', '#e3a6a2', 'rare', 'region', 'orchard'),
    ('city-miniature', '한 줌 야경', 'Pocket City Lights', 'wall', '🌃', '#8d9cc5', 'rare', 'region', 'city'),
    ('midnight-mailbox', '별빛 우체통', 'Starlight Postbox', 'floor', '📮', '#8196bb', 'common', 'region', 'city'),
    ('rainy-boot-stand', '빗방울 장화꽂이', 'Raindrop Boot Stand', 'floor', '🌂', '#c8a16f', 'common', 'region', 'commute'),
    ('cloud-clip', '구름방울 삔', 'Raindrop Cloud Clip', 'head', '☁️', '#9db8dc', 'rare', 'region', 'commute'),
    ('lotus-lantern', '달빛 연꽃등', 'Moonlit Lotus Lantern', 'desk', '🪷', '#d5a1c2', 'legendary', 'region', 'river'),
    ('river-rug', '물결 한 조각 러그', 'Pocket Ripple Rug', 'rug', '🌊', '#7ba4b6', 'rare', 'region', 'river'),
    ('library-herbarium', '해질녘 꽃잎책', 'Dusk Petal Books', 'desk', '📖', '#a7a77a', 'rare', 'region', 'library'),
    ('library-cape', '책벌레의 잎망토', 'Bookworm Leaf Cape', 'neck', '🍃', '#90a271', 'legendary', 'region', 'library'),
    ('mountain-shadowbox', '창 안의 소요산', 'Pocket Soyosan Diorama', 'wall', '🏔️', '#c6a393', 'legendary', 'region', 'overlook'),
    ('summit-bell', '산들바람 방울', 'Summit Breeze Bell', 'trinket', '🔔', '#ddbf87', 'transcendent', 'region', 'overlook'),
))

# Each collection has regional editions with a matching palette and a bespoke star.
COLLECTION_FAMILIES = (
    ("vine-moon", "덩굴달 장식", "Vine Moon", "wall", "rare"),
    ("bunny-portrait", "토끼 초상화", "Bunny Portrait", "wall", "common"),
    ("jam-shelf", "잼병 선반", "Jam Shelf", "wall", "common"),
    ("bellflower-lamp", "종꽃 램프", "Bellflower Lamp", "desk", "legendary"),
    ("teacup-garden", "찻잔 정원", "Teacup Garden", "desk", "common"),
    ("heart-music-box", "하트 오르골", "Heart Music Box", "desk", "legendary"),
    ("puff-stool", "퐁실 스툴", "Puff Stool", "floor", "common"),
    ("pet-canopy", "꼬마 캐노피", "Little Canopy", "floor", "legendary"),
    ("toy-basket", "장난감 바구니", "Toy Basket", "floor", "common"),
    ("sleepy-cat-rug", "졸린 고양이 러그", "Sleepy Cat Rug", "rug", "rare"),
    ("petal-rug", "꽃잎 러그", "Petal Rug", "rug", "common"),
    ("butterfly-rug", "나비 러그", "Butterfly Rug", "rug", "legendary"),
    ("petal-bonnet", "꽃잎 보닛", "Petal Bonnet", "head", "rare"),
    ("berry-glasses", "동글 안경", "Round Glasses", "head", "common"),
    ("acorn-beret", "도토리 베레모", "Acorn Beret", "head", "common"),
    ("sailor-collar", "세일러 리본", "Sailor Ribbon", "neck", "common"),
    ("moon-capelet", "달조각 케이프", "Moon Capelet", "neck", "legendary"),
    ("sugar-wand", "설탕별 지팡이", "Sugar Star Wand", "weapon", "rare"),
    ("acorn-mallet", "밤톨 망치", "Acorn Mallet", "weapon", "common"),
    ("leaf-lyre", "나뭇잎 하프", "Leaf Lyre", "weapon", "rare"),
    ("winged-bag", "날개 가방", "Winged Satchel", "trinket", "rare"),
    ("wish-charm", "소원 열매 펜던트", "Wishfruit Pendant", "trinket", "legendary"),
    ("wish-star", "꼬마별", "Little Star", "trinket", "transcendent"),
)
COLLECTION_EDITIONS = (
    ("orchard", "꽃잼", "Bloom Jam", "배꽃 오로라", "Pear Blossom Aurora", "#bb8c9a", 0),
    ("city", "새벽빛", "Blue Hour", "작은 은하", "Little Galaxy", "#929bc9", -38),
    ("commute", "비 갠 뒤", "After the Rain", "물방울 무지개", "Raindrop Rainbow", "#86a9b3", 34),
    ("river", "물빛", "Moon Water", "달빛 진주", "Moonwater Pearl", "#9c9ec0", -55),
    ("library", "책갈피", "Bookmark", "종이 성좌", "Paper Constellation", "#bc9c70", 15),
    ("overlook", "산들바람", "Summit Breeze", "산마루 오로라", "Summit Aurora", "#91ab91", 67),
)
CATALOG += tuple(
    {
        "id": f"{region}-{family}", "name": f"{star_ko if family == 'wish-star' else edition_ko} {name}",
        "en": f"{star_en if family == 'wish-star' else edition_en} {english}", "slot": slot,
        "color": color, "rarity": rarity, "condition": "region", "target": region,
        "art": {"set": "stars" if family == "wish-star" else "decor" if index < 12 else "charms",
                "cell": edition_index if family == "wish-star" else index % 12,
                "hue": 0 if family == "wish-star" else hue},
    }
    for edition_index, (region, edition_ko, edition_en, star_ko, star_en, color, hue) in enumerate(COLLECTION_EDITIONS)
    for index, (family, name, english, slot, rarity) in enumerate(COLLECTION_FAMILIES)
)
SPACE_FINDS = (
    ("rima-caeli", "균열 유리편", "Riftglass Shard", "crystal", "trinket", "#78efe4"),
    ("portus-noctis", "심야 부두등", "Midnight Pier Lamp", "lantern", "desk", "#f1b97f"),
    ("selene-fracta", "달조각 백합", "Moonshard Lily", "flower", "desk", "#d5c5ff"),
    ("vallis-nivis", "백야의 나침반", "White Night Compass", "compass", "trinket", "#aeacf4"),
    ("mare-vitreum", "유리 파도병", "Glass Tide Flask", "flask", "desk", "#7cecf0"),
    ("corona-polaris", "극광 가락지", "Boreal Circlet", "crown", "trinket", "#83f5bc"),
    ("via-cineris", "잿빛 이정표", "Ashway Marker", "monolith", "desk", "#e79b70"),
    ("nebula-ferri", "철운석 등잔", "Meteor-Iron Lamp", "lantern", "desk", "#ed8264"),
    ("urbs-meridiana", "자오선 시계", "Meridian Dial", "compass", "wall", "#f5ab95"),
    ("fulgur-silentii", "무음의 뇌화", "Silent Thunder", "blade", "weapon", "#ffc482"),
    ("vesper-solis", "저문 해의 향수", "Sunfall Perfume", "flask", "desk", "#ff9f68"),
    ("helion-regia", "헬리온의 왕홀", "Helion's Sceptre", "sceptre", "weapon", "#ffc672"),
    ("lacus-astrorum", "호수에 잠긴 별", "Drowned Star", "crystal", "trinket", "#9a9dff"),
    ("bibliotheca-umbrarum", "그림자 성도", "Atlas of Shadows", "book", "desk", "#81bfff"),
    ("rosarium-lunae", "월광 유리장미", "Moonlit Glass Rose", "flower", "desk", "#efafd7"),
    ("iris-tacita", "고요의 프리즘", "Silent Prism", "crystal", "trinket", "#e2c2ff"),
    ("mare-sidereum", "항성 조류계", "Sidereal Tide Gauge", "compass", "wall", "#6eecff"),
    ("porta-somnii", "꿈문을 여는 열쇠", "Key to the Dreamgate", "key", "trinket", "#f9b4d7"),
    ("nox-inversa", "뒤집힌 별등", "Inverted Star Lantern", "lantern", "desk", "#ad85ff"),
    ("exuviae-mundi", "유성의 허물", "Shedding of a World", "crystal", "desk", "#b7aacb"),
    ("axis-nullus", "공허의 좌표", "Coordinate of the Void", "monolith", "desk", "#a3d4ef"),
    ("vela-abyssi", "심연 항해일지", "Abyssal Logbook", "book", "desk", "#d89adb"),
    ("sepulcrum-lucis", "묘소에 남은 한 불", "Last Light of the Crypt", "flask", "desk", "#9fe3ff"),
    ("atra-corona", "검은 왕관의 끝", "Black Crown Fragment", "crown", "trinket", "#ff718b"),
    ("hortus-aeternus", "영원화의 씨앗", "Seed of the Eternal Bloom", "flower", "desk", "#abeac6"),
    ("echo-primordii", "태초의 음차", "First Resonance", "sceptre", "weapon", "#eeb580"),
    ("speculum-mundi", "만상경", "Mirror of Worlds", "compass", "wall", "#c7b9ff"),
    ("nova-imperia", "신성을 꿰는 검", "Blade of Nova Imperia", "blade", "weapon", "#ffe3a8"),
    ("ultima-fenestra", "마지막 창의 열쇠", "Key to the Last Window", "key", "trinket", "#a4bfff"),
    ("atrium-omnium", "만물의 개화", "Bloom of Omnium", "flower", "trinket", "#d4fff8"),
)
CATALOG += tuple(
    {"id": f"find-{target}", "name": name, "en": en, "slot": slot, "color": color, "condition": "space", "target": target,
     "rarity": ("rare" if index < 4 else "legendary" if index < 15 else "transcendent"),
     "relic": shape}
    for index, (target, name, en, shape, slot, color) in enumerate(SPACE_FINDS)
)
OUTFIT_IDS = {item["id"] for item in CATALOG if item["slot"] in ("head", "neck")}
CATALOG = tuple(replace_outfit(item) if item["id"] in OUTFIT_IDS else item for item in CATALOG)
# Hand-drawn keepsakes for both fruit equipment slots in each ground area.
REGIONAL_GEAR = tuple(
    dict(id=key, name=ko, en=en, slot=slot, color=tint, rarity=rank, condition="region", target=place)
    for place, key, ko, en, slot, rank, tint in (
        ("orchard", "gear-carrot", "당근 모종삽", "Carrot Trowel", "weapon", "common", "#ef9658"),
        ("orchard", "gear-can", "토끼 물뿌리개", "Bunny Watering Can", "trinket", "common", "#80c5a2"),
        ("city", "gear-baton", "야광 응원봉", "Neon Light Stick", "weapon", "rare", "#bb8bfa"),
        ("city", "gear-pass", "막차 승차권", "Last Train Ticket", "trinket", "common", "#7daebe"),
        ("commute", "gear-frog", "청개구리 우산", "Tree Frog Umbrella", "weapon", "rare", "#70be79"),
        ("commute", "gear-boots", "노란 장화 키링", "Rain Boot Charm", "trinket", "common", "#f1b44c"),
        ("river", "gear-rod", "달을 낚는 낚싯대", "Moon Fishing Rod", "weapon", "legendary", "#79bde6"),
        ("river", "gear-boat", "연꽃 종이배", "Lotus Paper Boat", "trinket", "rare", "#ed90ab"),
        ("library", "gear-quill", "청금석 깃펜", "Lapis Quill", "weapon", "legendary", "#6994dd"),
        ("library", "gear-diary", "리본 독서록", "Ribbon Reading Log", "trinket", "common", "#c77870"),
        ("overlook", "gear-wheel", "저녁놀 바람개비", "Sunset Pinwheel", "weapon", "legendary", "#eea773"),
        ("overlook", "gear-compass", "일출 나침반", "Dawn Compass", "trinket", "rare", "#eaba61"),
    )
)
# The original collector title is earned by item ID. New releases must
# neither revoke it nor let unrelated new drops replace missing IDs.
CATALOG += ROOM_FURNITURE + ROOM_COLLECTIONS + home_fusion.ITEMS[:24]
ORIGINAL_COLLECTION = frozenset(item["id"] for item in CATALOG)
CATALOG += REGIONAL_GEAR + home_fusion.ITEMS[24:]
BY_ID = {item["id"]: item for item in CATALOG}


def today_key():
    return datetime.now(KST).date().isoformat()


def _fresh(day):
    return {"roll_day": day, "rolls": 0, "credited_seconds": 0, "carry": 0, "misses": 0, "boxes": 0, "owned": [], "rooms": {}, "fruit": {},
            "space_background": None, "world_end": False, "route_done": 0, "route_verified": 0, "route_relics": [], "return_stops": [], "route_version": route_finale.ROUTE_VERSION}


def _valid_home_name(name):
    return isinstance(name, str) and 0 < len(name) <= MAX_HOME_NAME and name == name.strip() and name.isprintable()


def validate_home_names(value):
    if (not isinstance(value, dict) or set(value) != {"names", "tickets"}
            or type(value["tickets"]) is not int or not 0 <= value["tickets"] <= 2**31 - 1
            or not isinstance(value["names"], dict)
            or any(assistant not in ASSISTANTS or not _valid_home_name(name)
                   for assistant, name in value["names"].items())):
        raise ValueError("소꿉집 이름 기록을 확인하세요.")
    return value


def split_home_names(value):
    names = {"names": {}, "tickets": 0}
    if isinstance(value, dict):
        names["tickets"] = value.pop("rename_tickets", 0)
        rooms = value.get("rooms")
        if isinstance(rooms, dict):
            for assistant, room in rooms.items():
                if isinstance(room, dict) and "name" in room:
                    names["names"][assistant] = room.pop("name")
    return names


def validate_home(value):
    def loadout(item, slots, owned, *, room=False):
        if not isinstance(item, dict):
            return False
        legacy_rug = item.get("floor")
        if room and "rug" not in item and isinstance(legacy_rug, str) and BY_ID.get(legacy_rug, {}).get("slot") == "rug":
            item["rug"] = item.pop("floor")
        if room:
            for old_slot in ("head", "neck"):
                old_id = item.pop(old_slot, None)
                if isinstance(old_id, str) and old_id in OUTFIT_IDS and old_id in owned:
                    item.setdefault(BY_ID[old_id]["slot"], old_id)
        for slot, key in item.items():
            if room and slot == "wallpaper":
                if key not in WALLPAPERS:
                    return False
            elif room and slot == "region":
                if not isinstance(key, str) or key not in REGIONS:
                    return False
            elif room and slot == "space":
                if not isinstance(key, str) or key not in SPACE_DESTINATIONS:
                    return False
            elif room and slot == "lighting":
                if key not in LIGHTING:
                    return False
            elif room and slot == "layout":
                if not isinstance(key, dict) or any(slot not in DECOR_SLOTS or not _valid_offset(offset)
                                                    for slot, offset in key.items()):
                    return False
            elif room and slot == "space_departed":
                if type(key) is not bool:
                    return False
            elif slot not in slots or not isinstance(key, str) or key not in owned or BY_ID[key]["slot"] != slot:
                return False
        return True

    if (not isinstance(value, dict) or (set(value) | {"space_background", "carry", "credited_seconds", "world_end", "route_done", "route_verified", "route_relics", "return_stops", "route_version"}) != set(_fresh(""))
            or not value["roll_day"] or not _valid_day(value["roll_day"])):
        raise ValueError("과수원 집 기록을 확인하세요.")
    if type(value.setdefault("world_end", False)) is not bool:
        raise ValueError("과수원 집 기록을 확인하세요.")
    version = value.get("route_version", 1)
    if version != route_finale.ROUTE_VERSION:
        legacy_done = value.get("route_done", 2 if value["world_end"] else 0) if version == 1 else value.get("route_done")
        value["route_done"] = route_finale.migrate_progress(legacy_done, version)
        value["route_version"] = route_finale.ROUTE_VERSION
    done = value.get("route_done")
    verified = value.setdefault("route_verified", 0)
    stops = value.setdefault("return_stops", [])
    # An invalid optional field must never reset the rest of an existing house.
    relics = value.get("route_relics")
    value["route_relics"] = [name for name, _ in route_finale.RELICS
                             if isinstance(relics, list) and name in relics]
    if (type(value["route_version"]) is not int or value["route_version"] != route_finale.ROUTE_VERSION
            or type(done) is not int or not 0 <= done <= len(route_finale.STAGES)
            or type(verified) is not int or not 0 <= verified <= done
            or value["world_end"] != (done > route_finale.BIG_BANG_STAGE)
            or not isinstance(stops, list) or len(stops) != (3 if done > route_finale.RETURN_SIGNAL_STAGE else 0)
            or any(not isinstance(s,str) or s not in SPACE_DESTINATIONS for s in stops) or len(set(stops)) != len(stops)):
        raise ValueError("항로 기록을 확인하세요.")
    value.setdefault("carry", 0)
    fields = (("rolls", MAX_BOXES), ("carry", ROLL_SECONDS - 1), ("misses", 3), ("boxes", MAX_BOXES))
    if any(type(value[k]) is not int or not 0 <= value[k] <= limit for k, limit in fields):
        raise ValueError("과수원 집 기록을 확인하세요.")
    credited = value.setdefault("credited_seconds", value["rolls"] * LEGACY_ROLL_SECONDS)
    if type(credited) is not int or not 0 <= credited <= MAX_BOXES * ROLL_SECONDS:
        raise ValueError("과수원 집 기록을 확인하세요.")
    owned, rooms = value["owned"], value["rooms"]
    if (not isinstance(owned, list) or len(owned) > len(CATALOG)
            or any(not isinstance(key, str) or key not in BY_ID for key in owned)
            or len(set(owned)) != len(owned) or not isinstance(rooms, dict)
            or any(assistant not in ASSISTANTS or not loadout(item, SLOTS, owned, room=True)
                   for assistant, item in rooms.items())
            or not loadout(value["fruit"], FRUIT_SLOTS, owned)):
        raise ValueError("과수원 집 기록을 확인하세요.")
    background = value.setdefault("space_background", None)
    if background is not None and (not isinstance(background, str) or background not in SPACE_DESTINATIONS and background not in ROUTE_PICTURES):
        raise ValueError("과수원 집 기록을 확인하세요.")
    return value


def _valid_offset(offset):
    return (isinstance(offset, list) and len(offset) == 2
            and all(type(value) is int and abs(value) <= limit for value, limit in zip(offset, (22, 14))))


def read_home(store, day=None, *, strict=False):
    # Read-only previews may fall back, but never persist a synthetic
    # empty house over an unreadable or newer save.
    raw = store.get_meta(KEY, None)
    if raw is None:
        return _fresh(day or today_key())
    try:
        record = loads(raw)
        split_home_names(record)
        return validate_home(record)
    except (ValueError, TypeError, RecursionError):
        if strict:
            raise ValueError("소꿉집 기록을 읽을 수 없어 원본을 유지했습니다.") from None
        return _fresh(day or today_key())


def read_home_names(store, *, strict=False):
    try:
        saved = store.get_meta(NAMES_KEY, None)
        names = loads(saved) if saved is not None else split_home_names(loads(store.get_meta(KEY, "{}")))
        return validate_home_names(names)
    except (ValueError, TypeError, RecursionError):
        if strict:
            raise ValueError("소꿉집 이름과 변경권 기록을 읽을 수 없어 원본을 유지했습니다.") from None
        return {"names": {}, "tickets": 0}


def _save_home(store, record, names):
    if names["names"] or names["tickets"] or store.get_meta(NAMES_KEY, None) is not None:
        store.set_meta(NAMES_KEY, dumps(names, separators=(",", ":")), _commit=False)
    store.set_meta(KEY, dumps(record, separators=(",", ":")), _commit=False)


def ensure_home(store):
    # The first run establishes the starting date even before the user visits a house.
    if store.get_meta(KEY, None) is None:
        store.set_meta(KEY, dumps(_fresh(today_key())))


# IDs are persisted in backups. Keep both existing commemorative skies.
ROUTE_CHAPTERS = ("적색종말", "창세", "귀환")
ROUTE_ART = (
    ("final-redshift", "최후의 적색편이", "Red Limit", 5),
    ("final-horizon", "무의 지평선", "The Fading Horizon", 5),
    ("final-nothingness", "Nothingness", "Nothingness", 5),
    ("final-zero", "시공의 영점", "The Big Bang", 5),
    ("final-stars", "첫 별의 점화", "First Light", 6),
    ("final-garden", "태초의 정원", "The First Garden", 6),
    ("final-signal", "지구의 반송파", "Carrier Acquired", 7),
    ("returned-orchard", "돌아온 과수원", "The Orchard at Home", 7),
)
FIRST_SKY = {"name": "태초의 하늘", "title": "The First Sky", "id": "first-sky", "cell": 2, "chapter": 6, "points": 0}
ROUTE_PICTURES = {
    key: dict(id=key, name=name, title=title, chapter=chapter, cell=i-(0, 4, 6)[chapter-5], points=0)
    for i, (key, name, title, chapter) in enumerate(ROUTE_ART)
}
ROUTE_PICTURES[FIRST_SKY["id"]] = FIRST_SKY
RETURN_SKY = ROUTE_PICTURES["returned-orchard"]


def world_end_available(level, growth):
    return level >= 30 and can_travel(SPACE_DESTINATIONS["atrium-omnium"], level, growth)


def eligible_chapter(store, focus, record, slot):
    """Recheck an unplayed story at launch. Replays keep earned access."""
    if slot < record["route_verified"]:
        return True
    if slot != record["route_done"] or slot != record["route_verified"]:
        return False
    preview = focus.tier_override() is not None or focus.growth_preview() is not None
    progress = focus.rewards()
    level = progress["tier" if preview else "earnedTier"] + 1
    growth = progress["stageGrowth" if preview else "growth"]
    if not world_end_available(level, growth):
        return False
    days = sum(row["seconds"] >= 600 for row in focus.focus_days())
    # read_route may reconcile legacy unlocks. Never persist a launch check.
    route = route_finale.read_route(store, record.copy(), _conditions(store, level, days), DECOR_SLOTS)
    return route["legs"][slot]["ready"]


def _route_pictures(record):
    unlocked = {key: ROUTE_PICTURES[key] for key, *_ in ROUTE_ART[:record["route_verified"]]}
    if record["world_end"]:
        unlocked[FIRST_SKY["id"]] = FIRST_SKY
    if record["route_done"] == len(route_finale.STAGES):
        unlocked[RETURN_SKY["id"]] = RETURN_SKY
    return unlocked


def orchard_background(store, level, growth, *, change=False, item=None, catalog=False, receipt=None):
    def available(key, pictures):
        if not isinstance(key, str):
            return None
        if key in pictures:
            return pictures[key]
        place = SPACE_DESTINATIONS.get(key)
        return place if place and can_travel(place, level, growth) else None

    if change:
        with store.db:
            store.db.execute("BEGIN IMMEDIATE")
            record = read_home(store, strict=True)
            pictures = _route_pictures(record)
            if item is not None and not available(item, pictures):
                raise ValueError("아직 해금되지 않은 배경입니다.")
            if record["space_background"] != item:
                record["space_background"] = item
                _save_home(store, record, read_home_names(store, strict=True))
            if receipt:
                receipt({})
    else:
        record = read_home(store)
        pictures = _route_pictures(record)
    chapters = ()
    if catalog:
        chapters = unlocked_chapters(level, growth)
        for chapter, name in enumerate(ROUTE_CHAPTERS, 5):
            items = tuple(v for v in pictures.values() if v["chapter"] == chapter)
            if items:
                chapters += ({"name": name, "destinations": items},)
            elif (world_end_available(level, growth)
                  and record["route_verified"] == (0, 4, 6)[chapter - 5]):
                # The current world is visible even before its first scene is earned.
                chapters += ({"name": name, "destinations": (), "pending": chapter},)
    return {"active": available(record["space_background"], pictures), "chapters": chapters}


def _read_chest_number(store, key):
    saved = store.get_meta(key, None)
    return int(saved) if saved and len(saved) <= 19 and saved.isascii() and saved.isdecimal() else None


def read_chest_seconds(store):
    current = _read_chest_number(store, CHEST_TIME_KEY)
    old_slots = _read_chest_number(store, CHEST_SLOTS_KEY)
    if current is None and old_slots is None:
        return None
    return max(current or 0, (old_slots or 0) * PREVIOUS_ROLL_SECONDS)


def chest_points(store):
    return _read_chest_number(store, CHEST_POINTS_KEY) or 0


def skip_existing_chest_slots(store, day):
    total = store.db.execute("SELECT COALESCE(SUM(seconds), 0) FROM focus_sessions WHERE day <= ?", (day,)).fetchone()[0]
    store.set_meta(CHEST_TIME_KEY, str(total), _commit=False)


def settle_study_boxes(store, record, day):
    total, today = store.db.execute("""
        SELECT COALESCE(SUM(seconds), 0), COALESCE(SUM(CASE WHEN day = ? THEN seconds END), 0)
        FROM focus_sessions WHERE day <= ?
    """, (day, day)).fetchone()
    if record["roll_day"] > day:
        return ROLL_SECONDS
    paid = read_chest_seconds(store)
    # Old saves kept unopened boxes and unique drops, but had no lifetime grant counter.
    credited = min(total, max(record["boxes"] + len(record["owned"]), record["rolls"]) * PREVIOUS_ROLL_SECONDS) if paid is None else paid
    available = max(0, total - credited)
    new_boxes = available // ROLL_SECONDS
    record["boxes"] = min(MAX_BOXES, record["boxes"] + new_boxes)
    cutoff = credited + new_boxes * ROLL_SECONDS
    if paid != cutoff or _read_chest_number(store, CHEST_TIME_KEY) is None:
        store.set_meta(CHEST_TIME_KEY, str(cutoff), _commit=False)
    update_roll_counters(record, day, total, today)
    return cutoff + ROLL_SECONDS - total


def update_roll_counters(record, day, total, today):
    """Derive the daily display counters without granting any boxes."""
    record["carry"] = (total - today) % ROLL_SECONDS
    record["rolls"] = (today + record["carry"]) // ROLL_SECONDS
    record["credited_seconds"] = record["rolls"] * ROLL_SECONDS
    record["roll_day"] = day
    record["misses"] = 0


def chest_status(store, action=None, count=None):
    if action is not None and (action not in ("add", "remove", "set") or type(count) is not int
                               or not (0 if action == "set" else 1) <= count <= 1_000_000):
        raise ValueError("상자 수량을 확인하세요.")
    day = today_key()
    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        record = read_home(store, day, strict=True)
        before = record.copy()
        settle_study_boxes(store, record, day)
        if action == "add":
            record["boxes"] = min(MAX_BOXES, record["boxes"] + count)
        elif action == "remove":
            record["boxes"] = max(0, record["boxes"] - count)
        elif action == "set":
            record["boxes"] = count
        if before != record:
            _save_home(store, record, read_home_names(store, strict=True))
        return record["boxes"]


def equipment(record):
    return {
        "rooms": {assistant: {slot: BY_ID[key] for slot, key in room.items() if slot in SLOTS}
                  for assistant, room in record["rooms"].items()},
        "wallpapers": {assistant: room["wallpaper"] for assistant, room in record["rooms"].items()
                       if "wallpaper" in room},
        "fruit": {slot: BY_ID[key] for slot, key in record["fruit"].items()},
    }


def _theme(item):
    if item["condition"] == "craft":
        return "craft", item["target"]
    if item["condition"] == "region":
        return "region", item["target"]
    if item["condition"] == "space":
        return "space", SPACE_DESTINATIONS[item["target"]]["chapter"]
    return None


def _star_power(slot, item, levels):
    return star_catalog.SLOTS[slot] * levels.get(item, 0) / star_catalog.MAX_STARS


def _score_room(layout, collection, fruit=None, levels=None):
    fruit, levels = fruit or {}, levels or {}
    items = [BY_ID[layout[slot]] for slot in DECOR_SLOTS if slot in layout]
    themes = Counter(_theme(item) for item in items if item["condition"] in ("region", "space", "craft"))
    furniture = sum(ROOM_GROWTH_RARITY[item["rarity"]] for item in items)
    complete = ROOM_GROWTH_COMPLETE if len(items) == len(DECOR_SLOTS) else 0
    matching = ROOM_GROWTH_MATCH.get(max(themes.values(), default=0), 0)
    variety = ROOM_GROWTH_CATALOG_BONUS * sum(
        collection[item["slot"]] >= ROOM_GROWTH_CATALOG_SIZE for item in items
    )
    base = min(furniture + complete + matching + variety, ROOM_GROWTH_LIMIT)
    stars = {slot: _star_power(slot, (fruit if slot in FRUIT_SLOTS else layout).get(slot), levels)
             for slot in star_catalog.SLOTS}
    bonus = sum(stars.values())
    return {
        "percent": base + bonus, "base": base, "starBonus": bonus, "bySlot": stars,
        "slots": len(items), "furniture": furniture, "complete": complete, "matching": matching, "variety": variety,
    }


def suggest_room(record, assistant, series=None, levels=None):
    from itertools import product

    levels = levels or {}
    current = record["rooms"].get(assistant, {})
    fruit = record.get("fruit", {})
    owned = [BY_ID[key] for key in record["owned"]]
    collection = Counter(item["slot"] for item in owned)
    if series is not None:
        layout = {item["slot"]: item["id"] for item in owned
                  if item["condition"] == "craft" and item["target"] == series}
        if set(layout) != set(DECOR_SLOTS):
            raise ValueError("합성할 세트를 확인하세요.")
        return {"series": series, "items": layout, "percent": _score_room(layout, collection, fruit, levels)["percent"]}
    # Preserve candidates on both sides of the 40% furnishing cap. A lower
    # rarity piece can have a better star bonus even with a matching set.
    choices = {}

    def rank(item):
        return (_star_power(item["slot"], item["id"], levels),
                current.get(item["slot"]) == item["id"])
    for item in owned:
        slot = item["slot"]
        if slot not in DECOR_SLOTS:
            continue
        for theme in {None, _theme(item)}:
            best = choices.setdefault(theme, {}).setdefault(slot, {})
            rarity = item["rarity"]
            if rarity not in best or rank(item) > rank(best[rarity]):
                best[rarity] = item

    def frontier(items):
        # Keep the best star bonus for each base score and prune strictly
        # dominated pieces before enumerating the four-slot loadouts.
        result, highest = [], -1
        for item in sorted(items.values(), key=lambda i: -ROOM_GROWTH_RARITY[i["rarity"]]):
            stars = rank(item)[0]
            if stars > highest:
                result.append(item)
                highest = stars
        return result

    winner = {key: current[key] for key in DECOR_SLOTS if key in current}
    best_score = (_score_room(winner, collection, fruit, levels)["percent"], 0)
    for themed in choices.values():
        options = []
        for slot, base in choices[None].items():
            potential = frontier(base) + frontier(themed.get(slot, {}))
            options.append(list({piece["id"]: piece for piece in potential}.values()))
        for pieces in product(*options):
            candidate = {item["slot"]: item["id"] for item in pieces}
            score = (_score_room(candidate, collection, fruit, levels)["percent"],
                     -sum(current.get(key) != value for key, value in candidate.items()))
            if score > best_score:
                winner, best_score = candidate, score
    return {"items": winner, "percent": best_score[0]}


def room_growth(record, levels=None):
    collection = Counter(BY_ID[key]["slot"] for key in record["owned"])
    rooms = {key: _score_room(record["rooms"].get(key, {}), collection, record.get("fruit", {}), levels or {})
             for key in ASSISTANTS}
    best = max(ASSISTANTS, key=lambda assistant: rooms[assistant]["percent"])
    winner = rooms[best]
    return {"assistant": best if winner["slots"] and winner["percent"] else None, "percent": winner["percent"],
            "limit": ROOM_GROWTH_LIMIT + star_catalog.BONUS_LIMIT, "rooms": rooms,
            "base": winner["base"], "starBonus": winner["starBonus"], "bySlot": winner["bySlot"]}


def growth_from_store(store, record=None):
    record = record if record is not None else read_home(store)
    return room_growth(record, home_stars.equipped_levels(store, record))


def _conditions(store, level, study_days):
    bonds = read_bonds(store)["companions"]
    rank = max(sum(item["points"] >= cut for cut in RANKS) for item in bonds.values()) if bonds else 1
    return {"start": 0, "bond": rank, "fruit": level, "days": study_days}


def _drop_weights(groups, misses=0, item_misses=0):
    # Integer tickets preserve the same boundaries for single and bulk rolls.
    if groups.get("transcendent") and misses >= home_fusion.STAR_CAP - 1:
        return {"transcendent": DRAW_SCALE}
    weights = {rank: n for rank, n in RARITY_WEIGHTS.items() if groups.get(rank)}
    # Only sprouts absorb unavailable tiers. If exhausted, the balance pays 1P.
    if "common" in weights:
        weights["common"] += DRAW_SCALE - sum(weights.values())
    elif weights and item_misses >= home_fusion.COLLECTION_CAP - 1:
        # On the collection guarantee distribute all 1000 tickets in proportion
        # to the remaining tiers. The UI and the roll use these exact integers.
        total = sum(weights.values())
        parts = {k: divmod(n * DRAW_SCALE, total) for k, n in weights.items()}
        weights = {k: q for k, (q, _) in parts.items()}
        by_remainder = sorted(parts, key=lambda k: parts[k][1], reverse=True)
        for k in by_remainder[:DRAW_SCALE - sum(weights.values())]:
            weights[k] += 1
    return weights


def _draw_item(groups, ceiling=DRAW_SCALE, *, misses=0, item_misses=0):
    position = randbelow(ceiling)
    for rarity, chance in _drop_weights(groups, misses, item_misses).items():
        if position < chance:
            items = groups[rarity]
            return items[randbelow(len(items))]
        position -= chance
    return None


def chest_odds(groups, patterns):
    if patterns is None:
        return dict(eligible_rarities=[], rarity_chances={}, points_chance=0, star_until=None, item_until=None)
    misses = patterns["star_misses"]
    item_misses = patterns.get("item_misses", 0)
    weights = _drop_weights(groups, misses, item_misses)
    item_until = max(1, home_fusion.COLLECTION_CAP - item_misses) if weights and not groups.get("common") else None
    return dict(
        item_until=item_until,
        eligible_rarities=list(weights),
        rarity_chances={k: n * 100 / DRAW_SCALE for k, n in weights.items()},
        points_chance=(DRAW_SCALE - sum(weights.values())) * 100 / DRAW_SCALE,
        star_until=max(1, home_fusion.STAR_CAP - misses) if groups.get("transcendent") else None,
    )


def _active_region(record, assistant, level):
    saved = record["rooms"].get(assistant, {}).get("region", START_REGION)
    return saved if level >= REGIONS[saved] else START_REGION


def _eligible_item(item, stats, region):
    condition, target = item["condition"], item["target"]
    return region == target if condition == "region" else stats[condition] >= target


def _drop_groups(owned, stats, region, destination):
    items = [item for item in CATALOG if item["condition"] != "craft" and item["id"] not in owned]
    pool = []
    if destination:
        for item in items:
            if item["condition"] != "space":
                continue
            origin = SPACE_DESTINATIONS[item["target"]]
            if origin["chapter"] == destination["chapter"] and origin["cell"] <= destination["cell"]:
                pool.append(item)
    ordinary = [item for item in items if item["condition"] != "space" and _eligible_item(item, stats, region)]
    groups = {}
    for rank in RARITY_WEIGHTS:
        # Priority is per tier. An unclaimed star must not block earlier
        # moon or bud drops from the same chapter.
        chapter = [item for item in pool if item["rarity"] == rank]
        local = [item for item in chapter if item["target"] == destination["id"]] if destination else []
        groups[rank] = local or chapter or [item for item in ordinary if item["rarity"] == rank]
    return groups


def _unseal(count, owned, groups, stats, region, destination, patterns=None):
    items = []
    remaining = count
    misses = patterns["star_misses"] if patterns is not None else 0
    item_misses = patterns.get("item_misses", 0) if patterns is not None else 0
    # The same roll for a single chest and a batch. At most COLLECTION_CAP
    # iterations per eligible collectible, even with years of backfilled boxes.
    while remaining and any(groups.values()):
        remaining -= 1
        reward = _draw_item(groups, misses=misses, item_misses=item_misses)
        if groups.get("transcendent"):
            misses = 0 if reward and reward["rarity"] == "transcendent" else misses + 1
        if reward is None:
            item_misses += 1
            continue
        item_misses = 0
        items.append(reward)
        owned.append(reward["id"])
        groups = _drop_groups(set(owned), stats, region, destination)
    if patterns is not None:
        patterns.update(star_misses=misses, item_misses=item_misses)
    return items, count - len(items), groups


def visit(store, assistant, level, study_days, action="read", item_id=None, *, growth=0,
          departure_assistant=None, earned_progress=None, receipt=None, reserved=None, vacant=False):
    star_level, star_growth = earned_progress or (level, growth)
    departure_assistant = assistant if departure_assistant is None else departure_assistant
    if assistant not in ASSISTANTS or action not in ("read", "star_site", "star_up", *OPEN_ACTIONS, "equip", "clear", "wallpaper", "region", "space",
                                                      "world_end", "space_departure", "lighting", "layout", "layout_reset", "name", "suggest", "arrange",
                                                      "fuse", "interior", "remodel", "pin", "read_page", "save_preset", "apply_preset", "remove_preset", "spring"):
        raise ValueError("집 꾸미기 메뉴를 확인하세요.")
    if departure_assistant not in ASSISTANTS:
        raise ValueError("설치된 어시스턴트를 확인하세요.")
    if action == "name":
        item_id = item_id.strip() if isinstance(item_id, str) else item_id
        if not _valid_home_name(item_id):
            raise ValueError("소꿉집 이름을 1~28자로 입력하세요.")
    if action == "wallpaper" and item_id not in WALLPAPERS:
        raise ValueError("목록에서 벽지를 선택하세요.")
    if action == "lighting" and item_id not in LIGHTING:
        raise ValueError("소꿉집 조명을 확인하세요.")
    if action == "layout" and (not isinstance(item_id, dict) or item_id.get("slot") not in DECOR_SLOTS
                               or not _valid_offset(item_id.get("offset"))):
        raise ValueError("가구 배치 위치를 확인하세요.")
    if action == "region" and (not isinstance(item_id, str) or item_id not in REGIONS or level < REGIONS[item_id]):
        raise ValueError("해금된 지역을 선택하세요.")
    if action == "space" and (not isinstance(item_id, str) or item_id not in SPACE_DESTINATIONS
                              or not can_travel(SPACE_DESTINATIONS[item_id], level, growth)):
        raise ValueError("미개방 우주 지역")
    day = today_key()
    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        record = read_home(store, day, strict=True)
        names = read_home_names(store, strict=True)
        before = record.copy()
        next_roll = settle_study_boxes(store, record, day)
        stats = _conditions(store, level, study_days)
        owned = record["owned"]
        try:
            stars = home_stars.read(store, owned)
        except (ValueError, TypeError, RecursionError):
            stars = None
            if action in ("star_site", "star_up"):
                raise ValueError(home_stars.INVALID) from None
        star_result = None
        if action in ("star_site", "star_up"):
            star_result = home_stars.act(store, record, stars, action, item_id, star_level, star_growth)
        if action in ("region", "space") and home_stars.site_open(item_id, star_level, star_growth, record["route_done"]):
            home_stars.move(store, stars, item_id)
        levels = stars["levels"] if stars else {}
        try:
            patterns = home_fusion.read(store, owned)
        except (ValueError, TypeError):
            # Quarantine damaged optional progress. Never silently mint replacements.
            patterns = None
            if action in ("fuse", *OPEN_ACTIONS, *home_interiors.ACTIONS):
                raise ValueError("도안 복구가 필요합니다.") from None
        interiors = patterns.setdefault("interior", home_interiors.fresh()) if patterns is not None else None
        finishes = []
        components = []
        fusion = None
        patterns_earned = 0
        items = []
        tickets_earned = 0
        points_earned = 0
        opened_count = 0
        changed = before != record
        if action == "region":
            room = record["rooms"].setdefault(assistant, {})
            if room.pop("space", None) is not None or item_id != room.get("region", START_REGION):
                room["region"] = item_id
                changed = True
        elif action == "space":
            room = record["rooms"].setdefault(assistant, {})
            if room.get("space") != item_id:
                room["space"] = item_id
                changed = True
        elif action == "name":
            previous = names["names"].get(assistant)
            if previous != item_id:
                if previous:
                    if not names["tickets"]:
                        raise ValueError("이름 변경권이 필요합니다.")
                    names["tickets"] -= 1
                names["names"][assistant] = item_id
                changed = True
        region = _active_region(record, assistant, level)
        room = record["rooms"].get(assistant, {})
        destination = SPACE_DESTINATIONS.get(room.get("space"))
        space = destination["id"] if destination and can_travel(destination, level, growth) else None
        departure = record["rooms"].get(departure_assistant, {})
        if action == "space_departure" and space and not departure.get("space_departed"):
            departure = record["rooms"].setdefault(departure_assistant, {})
            departure["space_departed"] = True
            if not store.get_meta("genesis_departed"):
                store.set_meta("genesis_departed", day, _commit=False)
            changed = True
        drop_destination = destination if space else None
        if action == "fuse":
            fusion = home_fusion.combine(patterns, owned, item_id)
            home_fusion.save(store, patterns, owned)
            changed = True
        groups = _drop_groups(set(owned), stats, region, drop_destination)
        if reserved is not None and (action != "open_all" or receipt is None or item_id is not None
                                     or type(reserved) is not int or not 1 <= reserved <= min(10000, record["boxes"])):
            raise ValueError("상자 수가 변경됐습니다. 수량을 다시 확인하세요.")
        if action in OPEN_ACTIONS and item_id is not None:
            if (not isinstance(item_id, dict)
                    or type(item_id.get("revision")) is not int or item_id["revision"] != patterns["revision"]
                    or type(item_id.get("boxes")) is not int or item_id["boxes"] != record["boxes"]):
                raise ValueError("상자 수가 변경됐습니다. 수량을 다시 확인하세요.")
        if action == "open_ten" and record["boxes"] < 10:
            raise ValueError("달빛 상자가 10개 필요합니다.")
        if action in OPEN_ACTIONS and record["boxes"]:
            opened_count = {"open": 1, "open_ten": 10, "open_all": reserved or record["boxes"]}[action]
            record["boxes"] -= opened_count
            items, points_earned, groups = _unseal(opened_count, owned, groups, stats, region, drop_destination, patterns)
            finishes = home_interiors.draw(interiors, opened_count)
            components = room_build.draw(interiors.setdefault("building", room_build.fresh()), opened_count)
            patterns_earned = home_fusion.chest(patterns, owned, items, opened_count)
            home_fusion.save(store, patterns, owned)
            if points_earned:
                store.set_meta(CHEST_POINTS_KEY, str(chest_points(store) + points_earned), _commit=False)
            ticket_space = 2**31 - 1 - names["tickets"]
            if ticket_space > 0:
                tickets_earned = (int(randbelow(100) < RENAME_TICKET_CHANCE) if opened_count == 1
                                  else tickets(CHEST_RANDOM, opened_count, RENAME_TICKET_CHANCE))
                tickets_earned = min(ticket_space, tickets_earned)
                names["tickets"] += tickets_earned
            changed = True
        elif action == "wallpaper":
            room = record["rooms"].setdefault(assistant, {})
            if item_id != room.get("wallpaper", "original"):
                room["wallpaper"] = item_id
                changed = True
        elif action == "lighting":
            room = record["rooms"].setdefault(assistant, {})
            room["lighting"] = item_id
            changed = True
        elif action == "layout":
            room = record["rooms"].setdefault(assistant, {})
            if not room.get(item_id["slot"]):
                raise ValueError("먼저 가구를 배치하세요.")
            room.setdefault("layout", {})[item_id["slot"]] = item_id["offset"]
            changed = True
        elif action == "arrange":
            if not isinstance(item_id, dict) or any(
                key not in DECOR_SLOTS or not isinstance(value, str) or value not in owned or BY_ID[value]["slot"] != key
                for key, value in item_id.items()
            ):
                raise ValueError("보유한 아이템을 선택하세요.")
            room = record["rooms"].setdefault(assistant, {})
            for key in DECOR_SLOTS:
                room.pop(key, None)
            room.update(item_id)
            changed = True
        elif action == "layout_reset":
            room = record["rooms"].setdefault(assistant, {})
            changed = room.pop("layout", None) is not None or changed
        elif action in ("equip", "clear"):
            if not isinstance(item_id, str) or item_id not in owned:
                raise ValueError("보유한 아이템을 선택하세요.")
            slot = BY_ID[item_id]["slot"]
            layout = record["fruit"] if slot in FRUIT_SLOTS else record["rooms"].setdefault(assistant, {})
            if action == "equip":
                layout[slot] = item_id
                changed = True
            elif layout.get(slot) == item_id:
                del layout[slot]
                layout.get("layout", {}).pop(slot, None)
                changed = True
        if action == "apply_preset":
            # Score the applied furnishings, not the previous state of this room.
            memories = home_memories.visit(store, record, assistant, study_days, action, item_id, day=day, vacant=vacant)
            room = record["rooms"][assistant]
            changed = True

        # Read the gate after drops and furniture changes so the response and
        # the next visit see the same collection, regional finds and decor.
        route = None
        if world_end_available(level, growth) or record["route_done"]:
            route = route_finale.read_route(store, record, stats, DECOR_SLOTS)
            changed |= before["route_relics"] != record["route_relics"] or before["route_verified"] != record["route_verified"]
            # Historical scenes remain replayable after a level change.
            if not world_end_available(level, growth):
                for leg in route["legs"][route["done"]:]:
                    leg["ready"] = False
        if action == "world_end":
            if route is None:
                raise ValueError("미개방 우주 지역")
            payload = item_id if isinstance(item_id, dict) else {}
            route_finale.complete(record, route, payload.get("stage", 1), payload.get("stops"))
            route.update(done=record["route_verified"], recorded=record["route_done"], stops=record["return_stops"])
            changed |= record != before
        if action != "apply_preset":
            # A replay must not overwrite the keepsake left at the first farewell.
            event = "read" if action == "world_end" and before["route_done"] == record["route_done"] else action
            if action in ("star_site", "star_up"):
                event = "read"
            memories = home_memories.visit(store, record, assistant, study_days, event, item_id, day=day, vacant=vacant)
        if route is not None:
            route["bookmark"] = memories["pressed"] or memories["pin"] or "pencil"
        if action in home_interiors.ACTIONS:
            home_interiors.change(interiors, assistant, action, item_id)
            home_fusion.save(store, patterns, owned)
        if changed:
            if action in (*OPEN_ACTIONS, "name", "fuse"):
                from .cloud_records import record_move
                record_move(store)
            _save_home(store, record, names)
        # The first mutation may have created this assistant's room.
        room = record["rooms"].get(assistant, {})

        result = {
            "interior": home_interiors.view(interiors, assistant, finishes, components) if interiors is not None else None,
            "fusion": home_fusion.view(patterns, owned, fusion) if patterns is not None else None,
            "memories": memories, "equipment": equipment(record), "catalog": [BY_ID[key] for key in reversed(owned)],
            "roomGrowth": room_growth(record, levels),
            "stars": home_stars.view(stars, record, star_level, star_growth, star_result) if stars else None,
            "suggestion": suggest_room(record, assistant, item_id, levels) if action == "suggest" else None,
            "owned": owned, "progress": stats,
            "boxes": record["boxes"], "rolls": record["rolls"] if record["roll_day"] == day else 0,
            "roll_seconds": ROLL_SECONDS, "drop_percent": 100,
            "next_roll": next_roll,
            "guarantee_left": 1,
            "pool": sum(len(group) for group in groups.values()), "new": items[0] if items else None,
            "draws": items, "opened_count": opened_count, "rename_tickets_earned": tickets_earned,
            "name": names["names"].get(assistant), "rename_tickets": names["tickets"], "rename_ticket_chance": RENAME_TICKET_CHANCE,
            "rename_ticket_earned": tickets_earned > 0, "chest_opened": opened_count > 0,
            "points_earned": points_earned, "patterns_earned": patterns_earned,
            "star_cap": home_fusion.STAR_CAP,
            "star_misses": min(home_fusion.STAR_CAP - 1, patterns["star_misses"]) if patterns else 0,
            "item_cap": home_fusion.COLLECTION_CAP,
            **chest_odds(groups, patterns),
            "region": region,
            "regions": REGIONS,
            "layout": room.get("layout", {}),
            "lighting": room.get("lighting", "day"),
            "space": {**space_chart(space, level, growth, departure_watched=bool(departure.get("space_departed"))),
                      "worldEndAvailable": route is not None, "finalRoute": route,
                      "worldEndCompleted": record["world_end"]},
        }
        if receipt:
            receipt(result)
        return result
