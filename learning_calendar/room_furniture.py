"""Collectible furnishings for the assistant rooms."""

from .room_furnishing_redraws import ART_OFFSETS, ATLAS_FORMS

_FURNITURE = (
    ("pear-window", "배꽃 아치창", "Pear Blossom Arch", "wall", "#a97e86", "common", "start", 0, 0),
    ("ribbon-window", "리본 덧창", "Ribbon Casement", "wall", "#ba797f", "common", "region", "orchard", 1),
    ("rain-window", "장맛비 창문", "Monsoon Window", "wall", "#678eaa", "rare", "region", "commute", 2),
    ("city-window", "블루아워 창문", "Blue Hour Window", "wall", "#7d89b7", "rare", "region", "city", 3),
    ("aurora-window", "극광의 창", "Aurora Casement", "wall", "#689b8e", "transcendent", "fruit", 12, 4),
    ("peach-clock", "납작복숭아 시계", "Peach Clock", "wall", "#cf8d78", "common", "start", 0, 5),
    ("cuckoo-clock", "새싹 뻐꾸기시계", "Sprout Cuckoo Clock", "wall", "#938a5f", "common", "days", 3, 6),
    ("cocoa-clock", "코코아 괘종시계", "Cocoa Pendulum Clock", "wall", "#996750", "rare", "bond", 2, 7),
    ("station-clock", "정류장 벽시계", "Station Wall Clock", "wall", "#5d818e", "rare", "region", "commute", 8),
    ("eclipse-clock", "달그림자 천문시계", "Eclipse Clock", "wall", "#7271a7", "legendary", "fruit", 9, 9),
    ("seed-rack", "씨앗 서랍 선반", "Seed Drawer Rack", "wall", "#a37759", "common", "start", 0, 10),
    ("tea-rack", "찻잔 진열장", "Teacup Display", "wall", "#b98978", "common", "days", 5, 11),
    ("choco-rack", "쇼콜라 상자장", "Chocolate Box Rack", "wall", "#956c60", "rare", "bond", 3, 12),
    ("archive-rack", "제본실 서가", "Bindery Bookcase", "wall", "#9e805d", "rare", "region", "library", 13),
    ("astral-rack", "별자리 표본장", "Astral Cabinet", "wall", "#7977ad", "transcendent", "fruit", 16, 14),
    ("petal-lamp", "살구꽃 무드등", "Apricot Blossom Light", "desk", "#c27d8a", "common", "start", 0, 15),
    ("milk-lamp", "우유병 조명", "Milk Bottle Light", "desk", "#9d9ab7", "common", "days", 3, 16),
    ("cloud-lamp", "구름이불 조명", "Cloud Quilt Light", "desk", "#89aac7", "rare", "region", "city", 17),
    ("koi-lamp", "비단잉어 유리등", "Koi Glass Light", "desk", "#64a3a3", "legendary", "region", "river", 18),
    ("rainbow-lamp", "프리즘 무지개등", "Prism Rainbow Light", "desk", "#9c7ea7", "transcendent", "fruit", 11, 19),
    ("cherry-kettle", "체리 꼭지 주전자", "Cherry Kettle", "desk", "#ba7473", "common", "start", 0, 20),
    ("apricot-kettle", "살구잼 주전자", "Apricot Jam Kettle", "desk", "#c0945f", "common", "region", "orchard", 21),
    ("speckled-kettle", "점박이 빗물 주전자", "Speckled Rain Kettle", "desk", "#769bae", "rare", "region", "commute", 22),
    ("porcelain-kettle", "물빛 청화 주전자", "Moonwater Porcelain", "desk", "#698ead", "rare", "region", "river", 23),
    ("sunset-kettle", "저녁노을 주전자", "Sunset Tea Kettle", "desk", "#b07e96", "legendary", "region", "overlook", 24),
    ("fern-pot", "고사리 분재", "Fern Bonsai", "desk", "#7f9d6f", "common", "start", 0, 25),
    ("bunny-planter", "토끼풀 분재", "Bunny Clover Planter", "desk", "#b88593", "common", "bond", 2, 26),
    ("cherry-bonsai", "꼬마 벚나무", "Little Cherry Tree", "desk", "#c78296", "rare", "fruit", 4, 27),
    ("moonlotus-pot", "백련 수반", "White Lotus Basin", "desk", "#688e9d", "legendary", "fruit", 9, 28),
    ("comet-orchid", "혜성 난초", "Comet Orchid", "desk", "#8174ad", "transcendent", "fruit", 13, 29),
    ("plum-armchair", "자두 벨벳 안락의자", "Plum Velvet Chair", "floor", "#a77895", "common", "start", 0, 30),
    ("bear-armchair", "곰돌이 안락의자", "Bear Cub Chair", "floor", "#b78e72", "common", "bond", 2, 31),
    ("cocoa-armchair", "코코아 퀼트 소파", "Cocoa Quilt Settee", "floor", "#986d58", "rare", "bond", 3, 32),
    ("reading-armchair", "도서관 창가 의자", "Library Window Chair", "floor", "#789486", "rare", "region", "library", 33),
    ("aurora-armchair", "극광 벨벳 소파", "Aurora Velvet Settee", "floor", "#648f93", "legendary", "fruit", 14, 34),
    ("patchwork-bed", "누빔 낮잠 침대", "Patchwork Daybed", "floor", "#c78291", "common", "start", 0, 35),
    ("honey-bed", "꿀크림 침대", "Honeycream Bed", "floor", "#c19a66", "common", "days", 7, 36),
    ("apricot-daybed", "살구꽃 낮잠 평상", "Apricot Blossom Daybed", "floor", "#a78073", "rare", "region", "orchard", 37),
    ("mountain-daybed", "구름마루 평상", "Cloudcrest Daybed", "floor", "#869ab3", "legendary", "region", "overlook", 38),
    ("moonwake-bed", "달물결 캐노피 침대", "Moonwake Canopy Bed", "floor", "#827cad", "transcendent", "fruit", 15, 39),
    ("breakfast-table", "아침 식탁", "Breakfast Table", "floor", "#a8765a", "common", "start", 0, 40),
    ("biscuit-table", "버터비스킷 식탁", "Butter Biscuit Table", "floor", "#b08a60", "common", "days", 4, 41),
    ("city-bistro", "옥상 비스트로 탁자", "Rooftop Bistro Table", "floor", "#798ca9", "rare", "region", "city", 42),
    ("riverside-table", "달빛 찻상", "Moonriver Tea Table", "floor", "#7298a8", "rare", "region", "river", 43),
    ("lunar-globe-table", "달구슬 전시대", "Lunar Globe Plinth", "floor", "#8e7bab", "legendary", "fruit", 10, 44),
    ("bunny-rug", "토끼 발자국 매트", "Bunny Tracks Mat", "rug", "#b48495", "common", "start", 0, 45),
    ("honeycomb-rug", "밀랍 육각 러그", "Honeycomb Rug", "rug", "#b59b61", "common", "days", 5, 46),
    ("rain-rug", "빗물 동심원 매트", "Rain Ripple Mat", "rug", "#789cae", "rare", "region", "commute", 47),
    ("midnight-rug", "자정 파도 양탄자", "Midnight Tidal Rug", "rug", "#777da6", "legendary", "region", "river", 48),
    ("morning-star-rug", "새벽별 자수 융단", "Morningstar Tapestry", "rug", "#8b76ab", "transcendent", "fruit", 17, 49),
)

ROOM_FURNITURE = tuple(
    {"id": key, "name": name, "en": english, "slot": slot, "color": color, "rarity": rarity,
     "condition": condition, "target": target, "furniture": cell}
    for key, name, english, slot, color, rarity, condition, target, cell in _FURNITURE
)

# Collections pair handcrafted room shapes with a material palette and a pattern.
_ROOM_SETS = (
    ("apple-blossom", "사과꽃", "Apple Blossom", "#ce8d99", "#f9d2d4", "flower", "common", "start", 0),
    ("lemon-tea", "레몬차", "Lemon Tea", "#c7a75f", "#f5de92", "cup", "common", "start", 0),
    ("plum-jam", "자두잼", "Plum Jam", "#9b768f", "#e3adc9", "peach", "common", "start", 0),
    ("cozy-cocoa", "코코아 공방", "Cocoa Workshop", "#94705a", "#e8c195", "chocolate", "common", "start", 0),
    ("butter-toast", "버터토스트", "Butter Toast", "#b89162", "#f5d2a3", "cookie", "common", "days", 2),
    ("cotton-cloud", "솜구름", "Cotton Cloud", "#8f9bb8", "#dce3f4", "cloud", "common", "days", 3),
    ("clover-yard", "토끼풀 마당", "Clover Yard", "#769779", "#cce4ae", "fern", "common", "days", 4),
    ("fox-picnic", "여우 소풍", "Fox Picnic", "#bb805f", "#f4c995", "cherry", "common", "region", "orchard"),
    ("milk-glass", "우윳빛 유리", "Milk Glass", "#9a9cb2", "#f2e9f3", "milk", "common", "days", 5),
    ("honey-drawer", "꿀벌 서랍", "Honeybee Drawer", "#b59852", "#f4d885", "honey", "common", "days", 7),
    ("ribbon-post", "리본 우편국", "Ribbon Post", "#af7495", "#f7b9d3", "bow", "common", "bond", 2),
    ("berry-night", "베리 야시장", "Berry Night Market", "#a56e8a", "#f0a8be", "city", "common", "region", "city"),
    ("raindrop-station", "빗방울역", "Raindrop Station", "#658da2", "#abe1e3", "rain", "rare", "region", "commute"),
    ("moonriver-cafe", "물빛 찻집", "Moonriver Teahouse", "#668d95", "#acd9d6", "wave", "rare", "region", "river"),
    ("dusk-bookshop", "해질녘 서점", "Dusk Bookshop", "#9d8062", "#ead1a1", "book", "rare", "region", "library"),
    ("summit-birdsong", "산마루 새벽", "Summit Birdsong", "#80988b", "#c9e4cb", "bird", "rare", "region", "overlook"),
    ("white-lotus", "백련 정원", "White Lotus Garden", "#82a3a6", "#e1f2ec", "lotus", "legendary", "fruit", 9),
    ("comet-atelier", "혜성 공방", "Comet Atelier", "#8278ae", "#ddd0f8", "comet", "legendary", "fruit", 12),
    ("stained-aurora", "유리 오로라", "Stained Aurora", "#629b99", "#baf5d7", "aurora", "transcendent", "fruit", 15),
    ("star-archive", "은하 기록실", "Galactic Archive", "#7c78ab", "#f2d995", "constellation", "transcendent", "fruit", 20),
)

# The last value selects a silhouette in HomeFurnitureArt.
_ROOM_SHAPES = (
    ("arch", "아치창", "Arch Window", "wall", 0), ("clock", "벽시계", "Wall Clock", "wall", 1),
    ("shelf", "벽선반", "Wall Shelf", "wall", 2), ("portrait", "액자", "Framed Print", "wall", 10),
    ("pennant", "페넌트", "Pennant", "wall", 11), ("mirror", "거울", "Mirror", "wall", 12),
    ("lamp", "스탠드", "Table Lamp", "desk", 3), ("teapot", "주전자", "Teapot", "desk", 4),
    ("planter", "화분", "Planter", "desk", 5), ("musicbox", "오르골", "Music Box", "desk", 13),
    ("terrarium", "테라리움", "Terrarium", "desk", 14), ("bookstand", "독서대", "Book Stand", "desk", 15),
    ("armchair", "안락의자", "Armchair", "floor", 6), ("daybed", "낮잠 침대", "Daybed", "floor", 7),
    ("tea-table", "찻상", "Tea Table", "floor", 8), ("cabinet", "수납장", "Cabinet", "floor", 16),
    ("screen", "가리개", "Folding Screen", "floor", 17), ("stool", "스툴", "Stool", "floor", 18),
    ("rug", "러그", "Rug", "rug", 9), ("round-mat", "원형 매트", "Round Mat", "rug", 19),
    ("runner", "복도 러너", "Runner", "rug", 20), ("mosaic", "모자이크 매트", "Mosaic Mat", "rug", 21),
    ("display", "진열장", "Display Case", "floor", 22), ("ceiling-star", "별 모빌", "Star Mobile", "wall", 23),
    ("mini-radio", "미니 라디오", "Little Radio", "desk", 24),
)

def _collections():
    for index, (theme, name, english, color, accent, motif, rarity, condition, target) in enumerate(_ROOM_SETS):
        for form, label, label_en, slot, frame in _ROOM_SHAPES:
            item = {"id": f"atelier-{theme}-{form}", "slot": slot, "color": color,
                    "rarity": rarity, "condition": condition, "target": target}
            if form in ATLAS_FORMS:
                item["name"], item["en"] = ATLAS_FORMS[form][index]
                item["atelier"] = ART_OFFSETS[form] + index
            else:
                item.update(name=f"{name} {label}", en=f"{english} {label_en}",
                            furnishing={"frame": frame, "motif": motif, "accent": accent})
            yield item


ROOM_COLLECTIONS = tuple(_collections())

_OUTFIT_REPLACEMENTS = {
    "pink-bow": ("딸기우유 리본 액자", "Strawberry Ribbon Print", "wall", 10, "bow"),
    "cocoa-beret": ("초코송이 스툴", "Choco Puff Stool", "floor", 18, "chocolate"),
    "acorn-hood": ("밤톨 조명", "Acorn Lamp", "desk", 3, "seed"),
    "knit-muffler": ("우유거품 니트 매트", "Milk Foam Knit Mat", "rug", 19, "milk"),
    "strawberry-pin": ("딸기씨 꽃병", "Berry Seed Planter", "desk", 5, "cherry"),
    "cocoa-cape": ("코코아 퀼트 매트", "Cocoa Quilt Mat", "rug", 9, "chocolate"),
    "moon-hairpin": ("달방울 모빌", "Moon Drop Mobile", "wall", 23, "moon"),
    "clover-scarf": ("토끼풀 자수 매트", "Clover Embroidered Mat", "rug", 21, "fern"),
    "velvet-bow": ("블루베리 매듭 쿠션", "Blueberry Knot Cushion", "floor", 18, "bow"),
    "librarian-hat": ("책벌레 탁상등", "Bookworm Reading Lamp", "desk", 3, "book"),
    "luminous-crown": ("별사탕 샹들리에", "Star Candy Chandelier", "wall", 23, "constellation"),
    "night-mantle": ("한밤의 블루베리 러너", "Midnight Blueberry Runner", "rug", 20, "constellation"),
    "cloud-clip": ("구름방울 모빌", "Raindrop Cloud Mobile", "wall", 23, "cloud"),
    "library-cape": ("책벌레 잎무늬 커튼", "Bookworm Curtain", "wall", 11, "book"),
    "petal-bonnet": ("꽃잎 전등", "Petal Lamp", "desk", 3, "flower"),
    "berry-glasses": ("동글 거울", "Round Mirror", "wall", 12, "peach"),
    "acorn-beret": ("도토리 스툴", "Acorn Stool", "floor", 18, "seed"),
    "sailor-collar": ("세일러 리본 벽 장식", "Sailor Ribbon Pennant", "wall", 11, "bow"),
    "moon-capelet": ("달조각 양탄자", "Moonshard Tapestry", "rug", 21, "moon"),
}


def replace_outfit(item):
    key = item["id"]
    replacement = _OUTFIT_REPLACEMENTS.get(key)
    if replacement is None:
        _, family = key.split("-", 1)
        replacement = _OUTFIT_REPLACEMENTS[family]
        prefix, english_prefix = item["name"].rsplit(" ", 2)[0], item["en"].rsplit(" ", 2)[0]
        name, english, *shape = replacement
        replacement = (f"{prefix} {name}", f"{english_prefix} {english}", *shape)
    name, english, slot, frame, motif = replacement
    return {**{key: value for key, value in item.items() if key not in ("art", "icon")},
            "name": name, "en": english, "slot": slot,
            "furnishing": {"frame": frame, "motif": motif, "accent": "#f5ddca"}}
