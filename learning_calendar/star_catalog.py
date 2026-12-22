"""Regional study materials. Keys are persistent inventory and recipe IDs."""
from hashlib import sha256
from typing import NamedTuple

from .orchard_space import SPACE_DESTINATIONS

BLOCK = 30 * 60


class UpgradeRule(NamedTuple):
    base: int        # first attempt, percent
    step: int        # extra percentage points
    interval: int    # paid misses per increase
    cap: int         # guaranteed attempt, inclusive


UPGRADE_RULES = (
    UpgradeRule(95, 10, 1, 2),
    UpgradeRule(90, 10, 1, 2),
    UpgradeRule(85, 10, 1, 3),
    UpgradeRule(80, 10, 1, 3),
    UpgradeRule(70, 10, 1, 4),
    UpgradeRule(55, 5, 1, 6),
    UpgradeRule(35, 5, 1, 8),
    UpgradeRule(15, 2, 1, 12),
    UpgradeRule(5, 1, 1, 24),
    UpgradeRule(1, 1, 4, 50),
)
UPGRADE_RATES = tuple(rule.base for rule in UPGRADE_RULES)
MAX_STARS = len(UPGRADE_RULES)

# An unfinished step from the first local build keeps its paid retry terms.
_PREVIOUS_RULES = tuple(
    UpgradeRule(base, 10, 1, cap)
    for base, cap in zip((95, 90, 85, 80, 75, 65, 55, 45, 35, 25),
                         (2, 2, 3, 3, 4, 5, 6, 6, 6, 6), strict=True)
)


def upgrade_odds(star, failures=0, *, previous=False):
    """The quote and the roll use this one rule. Both countdowns include this attempt."""
    if type(star) is not int or not 1 <= star <= MAX_STARS:
        raise ValueError("강화 단계를 확인하세요.")
    rule = (_PREVIOUS_RULES if previous else UPGRADE_RULES)[star - 1]
    if type(failures) is not int or not 0 <= failures < rule.cap:
        raise ValueError("별빛 강화 기록을 확인하세요.")
    left = rule.cap - failures
    chance = 100 if left == 1 else rule.base + rule.step * (failures // rule.interval)
    # If the cap comes first, the next change goes directly to 100%.
    wait = min(left - 1, rule.interval - failures % rule.interval)
    return {"chance": chance, "attempt": failures + 1, "until": left,
            "raiseIn": wait, "nextChance": 100 if wait == left - 1 else chance + rule.step,
            "previous": previous and rule != UPGRADE_RULES[star - 1]}


def base_material(cost):
    # Every recipe contains exactly one regional primary material.
    return next(key for key in cost if key.endswith("/0"))


# Bonus at ten stars, in percentage points. Half-point steps remain exact
# because every care action awards a multiple of two growth points.
SLOTS = {"weapon": 15, "trinket": 10, "floor": 10, "desk": 5, "wall": 5, "rug": 5}
BONUS_LIMIT = sum(SLOTS.values())
# Independent rolls, in percent. The second value limits attempts per material.
CLASSIC_DROPS = (
    ((80, 3), (35, 5)),
    ((74, 3), (31, 6)),
    ((68, 3), (28, 6)),
    ((60, 4), (25, 7)),
    ((54, 4), (21, 8), (12, 13)),
    ((48, 4), (18, 9), (10, 15)),
    ((42, 5), (16, 10), (9, 17)),
    ((36, 5), (14, 12), (8, 18), (5, 24)),
    ((29, 6), (12, 13), (7, 20), (4, 27)),
    ((23, 7), (10, 15), (6, 22), (3, 30)),
)
LOCAL = (
    ("orchard", "새싹 과수원", 0, "꽃사과 씨앗", "새벽 꿀방울"),
    ("city", "별빛 도시", 1, "네온 유리", "옥상의 샛별"),
    ("commute", "비 오는 통학길", 1, "은빛 빗줄기", "우산꽃"),
    ("river", "달빛 강", 2, "윤슬 조각", "달조개 진주"),
    ("library", "해진 도서관", 2, "노을 잉크", "금박 책갈피"),
    ("overlook", "소요산 전망대", 2, "단풍잎 화석", "산안개 수정"),
)
ROUTE = (
    ("rima-caeli", "푸른 운모", "하늘의 실금"),
    ("portus-noctis", "야광 밧줄", "등대 불씨"),
    ("selene-fracta", "달꽃 잎맥", "백월석"),
    ("vallis-nivis", "서리 깃털", "백야의 눈꽃"),
    ("mare-vitreum", "유리 산호", "투명한 파도"),
    ("corona-polaris", "극광의 실", "북극성 관옥"),
    ("via-cineris", "잿빛 벽돌", "저녁별 가루", "성도의 인장"),
    ("nebula-ferri", "별철 광석", "적동 결정", "성운의 심지"),
    ("urbs-meridiana", "자오선 황동", "태양 시곗바늘", "정오의 렌즈"),
    ("fulgur-silentii", "정전기 다발", "번개 비늘", "침묵의 도체"),
    ("vesper-solis", "주홍 유리", "일몰의 잔불", "홍염 송이"),
    ("helion-regia", "황금 박편", "헬리온 옥새", "왕좌의 태양석"),
    ("lacus-astrorum", "별모래", "호수의 거울", "물빛 성단"),
    ("bibliotheca-umbrarum", "먹빛 종이", "그림자 활자", "월식의 장서인"),
    ("rosarium-lunae", "은장미 가시", "월광 꽃술", "장미 성운"),
    ("iris-tacita", "오색 실타래", "분광 유리", "일곱 빛깔 수정"),
    ("mare-sidereum", "조수 소금", "별고래 비늘", "항성 소용돌이"),
    ("porta-somnii", "꿈결 솜", "잠든 나비", "여명의 열쇠"),
    ("nox-inversa", "밤의 안감", "거꾸로 뜬 달", "역광 흑요석"),
    ("exuviae-mundi", "세계수의 껍질", "먼 별의 흔적", "공명하는 화석"),
    ("axis-nullus", "무중력 모래", "축의 파편", "영점 자석"),
    ("vela-abyssi", "심연의 돛실", "검푸른 나침반", "밤바다의 눈"),
    ("sepulcrum-lucis", "유성 재", "남은 등불", "빛의 묘비석"),
    ("atra-corona", "흑금 사슬", "왕관의 첨정석", "검은 일식"),
    ("hortus-aeternus", "영원의 꽃가루", "시들지 않는 잎", "불멸의 봉오리", "정원의 심장"),
    ("echo-primordii", "잔향의 결", "천공 음차", "공명의 고리", "최초의 음표"),
    ("speculum-mundi", "반사 은막", "다층 거울", "이면의 별", "만상의 눈동자"),
    ("nova-imperia", "신성의 잔광", "은하의 휘장", "빛무리 보석", "대관의 불꽃"),
    ("ultima-fenestra", "창틀의 은실", "지평선 렌즈", "종착의 파편", "마지막 노을"),
    ("atrium-omnium", "뜰의 석편", "만물의 잎새", "성배의 금사", "영겁의 방울"),
)
# Cleared vignettes can be revisited for materials without moving the room.
FINALE = (
    ("최후의 적색편이", "붉은 스펙트럼", "팽창의 궤적", "적색 광륜", "끝별의 홍옥"),
    ("무의 지평선", "중력 먼지", "소멸의 잔상", "경계의 암석", "지평 너머의 빛"),
    ("Nothingness", "무색 입자", "침묵의 파동", "부재의 결정", "공백의 핵"),
    ("시공의 영점", "빛의 파편", "태초의 불티", "뒤틀린 시계추", "특이점 결정"),
    ("첫 별의 점화", "창백한 불꽃", "아침의 고리", "원시 항성", "첫별의 심장"),
    ("태초의 정원", "첫 비의 이슬", "신록의 뿌리", "생명의 떡잎", "창세의 과핵"),
    ("지구의 반송파", "전파 잔향", "푸른 신호", "귀로의 좌표", "고향의 목소리"),
    ("첫 나무 아래", "나이테 조각", "기억의 새순", "다시 핀 꽃", "약속의 씨앗"),
)
_OLD_SITES = {
    **{key: (name, band, parts) for key, name, band, *parts in LOCAL},
    **{key: (SPACE_DESTINATIONS[key]["name"], 3 + SPACE_DESTINATIONS[key]["chapter"], parts)
       for key, *parts in ROUTE},
    **{f"end-{i + 1}": (name, 8 + i // 4, parts) for i, (name, *parts) in enumerate(FINALE)},
}
# Slots are append-only. Never reuse an existing material ID or award the new
# slots retroactively when reading a pre-expansion study receipt.
SPECIALTIES = {
    "orchard": ("꿀사과 꽃잎",),
    "city": ("심야 전차표",),
    "commute": ("유리 달팽이",),
    "river": ("물잠자리 날개",),
    "library": ("압화 편지지",),
    "overlook": ("솔바람 풍경",),
    "rima-caeli": ("하늘 유리 조각",),
    "portus-noctis": ("길잡이 부표",),
    "selene-fracta": ("조각달 화관",),
    "vallis-nivis": ("만년설 방울",),
    "mare-vitreum": ("바다 유리병",),
    "corona-polaris": ("오로라 깃",),
    "via-cineris": ("석양의 모자이크",),
    "nebula-ferri": ("자철 나선",),
    "urbs-meridiana": ("해시계 문자판",),
    "fulgur-silentii": ("뇌운 구슬",),
    "vesper-solis": ("태양 나비",),
    "helion-regia": ("사자 갈기 장식",),
    "lacus-astrorum": ("별연꽃 꽃술", "호수의 별자리",),
    "bibliotheca-umbrarum": ("저문 달의 펜촉", "금서의 자물쇠",),
    "rosarium-lunae": ("달장미 향수", "한밤의 겹장미",),
    "iris-tacita": ("채운 리본", "빛을 가둔 프리즘",),
    "mare-sidereum": ("은하 소라", "별고래의 노래",),
    "porta-somnii": ("꿈지기 깃펜", "백일몽 오르골",),
    "nox-inversa": ("뒤집힌 모래시계", "밤을 삼킨 해",),
    "exuviae-mundi": ("행성의 허물", "화석 속의 숲",),
    "axis-nullus": ("부서진 북침", "부유하는 천구의",),
    "vela-abyssi": ("심해 매듭", "나침반 해파리",),
    "sepulcrum-lucis": ("푸른 추모화", "꺼지지 않는 초",),
    "atra-corona": ("칠흑의 깃장식", "일식의 보관",),
    "hortus-aeternus": ("불사초 뿌리", "낙원의 석류",),
    "echo-primordii": ("메아리 황동관", "태초의 현",),
    "speculum-mundi": ("거울 달팽이집", "쌍둥이 거울",),
    "nova-imperia": ("백금 월계수", "제국의 심장석",),
    "ultima-fenestra": ("수평선 필름", "황혼의 스테인드글라스",),
    "atrium-omnium": ("성배의 손잡이", "영원의 분수",),
    "end-1": ("갈라진 적색거성", "최후의 섬광",),
    "end-2": ("사건의 고리", "멎어 버린 혜성",),
    "end-3": ("빈 별자리", "무명의 가면",),
    "end-4": ("영점의 시곗바늘", "시간의 매듭",),
    "end-5": ("새벽의 성냥", "첫 빛의 왕관",),
    "end-6": ("창세의 꽃받침", "하늘을 품은 열매",),
    "end-7": ("푸른 전파탑", "지구에서 온 엽서",),
    "end-8": ("기억을 새긴 나무패", "첫 나무의 심장",),
}
SPECIAL_DROPS = (
    ((52, 4),), ((44, 5),), ((36, 6),), ((30, 7),), ((24, 8),),
    ((19, 10), (13, 13)), ((15, 12), (11, 15)), ((10, 16), (7, 20)),
    ((8, 18), (5, 25)), ((7, 20), (3, 32)),
)
BANDS = tuple(a + b for a, b in zip(CLASSIC_DROPS, SPECIAL_DROPS, strict=True))
SITES = {
    key: (name, band, [*parts, *SPECIALTIES[key]])
    for key, (name, band, parts) in _OLD_SITES.items()
}
REGION_BANDS = tuple(tuple(key for key, (_, b, _) in SITES.items() if b == band) for band in range(len(BANDS)))
MATERIALS = {
    f"{key}/{slot}": (key, slot, name, rate, cap)
    for key, (_, band, parts) in SITES.items()
    for slot, (name, (rate, cap)) in enumerate(zip(parts, BANDS[band], strict=True))
}
# Unversioned successful upgrades and paid retries must always retain these
# original costs. Adding a drop must never change the hash-to-slot mapping.
_CLASSIC_PATHS = {
    "common":       (0, 0, 1, 1, 2, 2, 2, 3, 3, 4),
    "rare":         (0, 1, 1, 2, 2, 3, 3, 4, 5, 6),
    "legendary":    (0, 1, 2, 2, 3, 4, 5, 6, 6, 7),
    "transcendent": (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
}


def _source(item, star, band):
    sites = REGION_BANDS[band]
    seed = sha256(f'star:{item["id"]}:{star}'.encode("utf-8")).digest()
    preferred = item["target"] if item["condition"] in ("region", "space") else None
    site = preferred if preferred in sites else sites[seed[0] % len(sites)]
    return site, seed[1]


def classic_recipe(item, star):
    band = _CLASSIC_PATHS[item["rarity"]][star - 1]
    site, signature = _source(item, star, band)
    parts = {f"{site}/0": 1 + (star >= 3) + (star >= 7)}
    if star >= 2:
        slot = 1 + signature % (len(CLASSIC_DROPS[band]) - 1)
        parts[f"{site}/{slot}"] = 1
    return parts


# Each new step advances a material band. The stars and their failure bonus
# belong to the item, never to the payment method.
_GRADE = {"common": 0, "rare": 1, "legendary": 2, "transcendent": 3}
# Approximate collection blocks for a substitute bundle before the distance
# and rarity premiums. Only the two original, most abundant drops are used.
_BULK_BLOCKS = (0, 5, 8, 12, 18, 26, 38, 58, 90, 150)


def _bulk_pair(star, grade, band):
    gap = star - 1 - band
    scale = _BULK_BLOCKS[star - 1] * (100 + 14 * gap + 10 * grade)
    return tuple((scale * rate + 9999) // 10000 for rate, _ in CLASSIC_DROPS[band][:2])


# Shared per star and grade instead of sending thousands of almost identical
# prices with every inventory refresh. The engine still verifies every charge.
BUNDLES = {
    f"{star}/{rarity}": tuple(_bulk_pair(star, grade, b) for b in range(star - 1))
    for star in range(2, MAX_STARS + 1) for rarity, grade in _GRADE.items()
}


def recipe(item, star, substitute=None):
    """Return the server price for a standard or explicitly chosen lower region."""
    if type(star) is not int or not 1 <= star <= MAX_STARS:
        raise ValueError("강화 단계를 확인하세요.")
    band = star - 1
    grade = _GRADE[item["rarity"]]
    if substitute is not None:
        if not isinstance(substitute, str) or substitute not in SITES or SITES[substitute][1] >= band:
            raise ValueError("대체 재료의 지역을 확인하세요.")
        pair = BUNDLES[f'{star}/{item["rarity"]}'][SITES[substitute][1]]
        return {f"{substitute}/{i}": amount for i, amount in enumerate(pair)}

    site, signature = _source(item, star, band)
    size = len(CLASSIC_DROPS[band])
    cost = {f"{site}/0": 1 + (star >= 3) + (star >= 7) + (grade if star >= 2 else 0)}
    if star > 1 or grade >= 2:
        cost[f"{site}/{1 + signature % (size - 1)}"] = 1
    if star > 1 or grade:
        cost[f"{site}/{size}"] = 1 + (star >= 8 and grade >= 2)
    if len(SPECIAL_DROPS[band]) == 2:
        cost[f"{site}/{size + 1}"] = 1
    return cost
