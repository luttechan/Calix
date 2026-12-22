"""Post-Soyosan destinations unlocked by permanent, earned growth."""

SPACE_LEVEL = 9
CHAPTERS = (
    ("오로라 성역", (
        ("rima-caeli", "하늘의 균열", "Rima Caeli", 1_950, "균열을 건넌 자"),
        ("portus-noctis", "밤의 정박지", "Portus Noctis", 2_430, "밤의 등대를 찾은 자"),
        ("selene-fracta", "깨진 달의 정원", "Selene Fracta", 2_950, "달조각을 거둔 자"),
        ("vallis-nivis", "백야 분지", "Vallis Nivis", 3_500, "백야의 길잡이"),
        ("mare-vitreum", "유리 바다", "Mare Vitreum", 4_250, "유리 파도의 항해자"),
        ("corona-polaris", "극광의 왕관", "Corona Polaris", 5_200, "극광을 두른 자"),
    )),
    ("잿빛 성계", (
        ("via-cineris", "재의 성도", "Via Cineris", 6_300, "잿빛의 순례자"),
        ("nebula-ferri", "철빛 성운", "Nebula Ferri", 7_600, "철빛 성운의 제련사"),
        ("urbs-meridiana", "자오선 시가지", "Urbs Meridiana", 9_000, "자오선의 파수꾼"),
        ("fulgur-silentii", "무음의 번개", "Fulgur Silentii", 10_600, "번개의 침묵을 들은 자"),
        ("vesper-solis", "태양의 황혼", "Vesper Solis", 12_300, "저무는 해의 증인"),
        ("helion-regia", "헬리온 왕좌", "Helion Regia", 14_100, "태양 왕좌의 계승자"),
    )),
    ("달의 성단", (
        ("lacus-astrorum", "별무리의 호수", "Lacus Astrorum", 16_000, "호수에 별을 띄운 자"),
        ("bibliotheca-umbrarum", "그림자 서고", "Bibliotheca Umbrarum", 18_000, "그림자 서고의 사서"),
        ("rosarium-lunae", "월광 장미원", "Rosarium Lunae", 20_200, "달빛 장미의 수호자"),
        ("iris-tacita", "고요한 무지개", "Iris Tacita", 22_600, "무지개의 끝에 선 자"),
        ("mare-sidereum", "항성의 바다", "Mare Sidereum", 25_200, "별의 조류를 읽는 자"),
        ("porta-somnii", "꿈의 대문", "Porta Somnii", 27_800, "꿈의 문을 연 자"),
    )),
    ("무광 심연", (
        ("nox-inversa", "뒤집힌 밤", "Nox Inversa", 30_800, "뒤집힌 밤의 나그네"),
        ("exuviae-mundi", "세계의 허물", "Exuviae Mundi", 33_800, "세계의 잔해를 딛는 자"),
        ("axis-nullus", "공허의 축", "Axis Nullus", 37_000, "공허의 좌표를 새긴 자"),
        ("vela-abyssi", "심연의 돛", "Vela Abyssi", 40_200, "심연에 돛을 올린 자"),
        ("sepulcrum-lucis", "빛의 묘소", "Sepulcrum Lucis", 43_500, "마지막 불씨를 품은 자"),
        ("atra-corona", "검은 왕관", "Atra Corona", 47_000, "검은 왕관의 주인"),
    )),
    ("영원의 항로", (
        ("hortus-aeternus", "영원의 정원", "Hortus Aeternus", 49_600, "영원의 정원지기"),
        ("echo-primordii", "태초의 메아리", "Echo Primordii", 52_400, "태초의 목소리를 들은 자"),
        ("speculum-mundi", "만상의 거울", "Speculum Mundi", 54_700, "만상을 비추는 자"),
        ("nova-imperia", "신성의 왕관", "Nova Imperia", 56_500, "새 별에 관을 씌운 자"),
        ("ultima-fenestra", "마지막 창", "Ultima Fenestra", 58_000, "마지막 지평선을 넘은 자"),
        ("atrium-omnium", "만물의 뜰", "Atrium Omnium", 59_500, "모든 별길을 건너온 자"),
    )),
)

SPACE_CHART = tuple(
    {"name": name, "destinations": tuple(
        {"id": key, "name": local_name, "title": title, "points": points, "cell": cell, "chapter": chapter,
         "epithet": epithet}
        for cell, (key, local_name, title, points, epithet) in enumerate(destinations)
    )}
    for chapter, (name, destinations) in enumerate(CHAPTERS)
)
SPACE_DESTINATIONS = {item["id"]: item for chapter in SPACE_CHART for item in chapter["destinations"]}


def can_travel(destination, level, growth):
    return level >= SPACE_LEVEL and growth >= destination["points"]


def earned_space_title(level, growth):
    for destination in reversed(SPACE_DESTINATIONS.values()):
        if can_travel(destination, level, growth):
            return {"name": destination["epithet"], "chapter": destination["chapter"]}
    return None


def unlocked_chapters(level, growth):
    if level < SPACE_LEVEL:
        return ()
    chapters = []
    for chapter in SPACE_CHART:
        destinations = tuple(item for item in chapter["destinations"] if can_travel(item, level, growth))
        if destinations:
            chapters.append({"name": chapter["name"], "destinations": destinations})
    return tuple(chapters)


def space_chart(current, level, growth, *, departure_watched=False):
    return {
        "current": current,
        "level": SPACE_LEVEL,
        "points": growth,
        "departurePending": bool(current and not departure_watched),
        "departureWatched": departure_watched,
        "chapters": unlocked_chapters(level, growth),
    }
