"""Private course-registration drafts, separate from the registered timetable."""
import hashlib
import json
import re
from datetime import datetime, timezone

from . import bufs, planner
from .schedule_colors import minutes
from .timetable_terms import program

KEY = "enrollment_plans_v1"
SOURCES = {
    **bufs.SOURCES,
    "curriculum": "https://www.bufs.ac.kr/bbs/board.php?bo_table=university_rules&sca=교육과정＆졸업",
    "guide": "https://www.bufs.ac.kr/bbs/board.php?bo_table=german_board&wr_id=104",
    "rules": "https://www.bufs.ac.kr/bbs/board.php?bo_table=university_rules",
}
INVALID = "수강신청 계획표의 입력값을 확인하세요."
MAX_BYTES = 4_000_000


def _check(ok):
    if not ok:
        raise ValueError(INVALID)


def _string(value, n, optional=True):
    _check(isinstance(value, str) and len(value) <= n and "\x00" not in value
           and (optional or value.strip()))


def _year(value):
    _check(value is None or type(value) is int and 1900 <= value <= 2200)


def _credit(value, limit=999, optional=True):
    if value is None and optional:
        return
    _check(type(value) in (int, float) and 0 <= value <= limit and round(value, 2) == value)


def _items(rows, cap):
    _check(isinstance(rows, list) and len(rows) <= cap)
    ids = set()
    for row in rows:
        _check(isinstance(row, dict) and isinstance(row.get("id"), str)
               and re.fullmatch(r"[A-Za-z0-9_-]{1,64}", row["id"]) and row["id"] not in ids)
        ids.add(row["id"])
    return ids


def validate_sheet(doc):
    _check(isinstance(doc, dict) and set(doc) - {"bufs"} == {"year", "target", "earned", "limit",
           "track", "areas", "courses", "milestones"})
    if "bufs" in doc:
        bufs.validate(doc["bufs"])
    _year(doc["year"])
    _string(doc["track"], 80)
    _credit(doc["earned"])
    _credit(doc["target"])
    _credit(doc["limit"], 99)
    areas = _items(doc["areas"], 48)
    _check(len(areas) >= 1)
    names = set()
    for area in doc["areas"]:
        _check(set(area) == {"id", "name", "year", "target", "earned"})
        _string(area["name"], 48, False)
        folded = area["name"].strip().casefold()
        _check(folded not in names)
        names.add(folded)
        _year(area["year"])
        _credit(area["target"])
        _credit(area["earned"])
    _items(doc["milestones"], 40)
    for item in doc["milestones"]:
        _check(set(item) == {"id", "name", "done"} and type(item["done"]) is bool)
        _string(item["name"], 120, False)
    _items(doc["courses"], 120)
    for row in doc["courses"]:
        if "school" in row:
            bufs.validate_course(row["school"])
        _check(set(row) - {"school"} == {"id", "title", "code", "section", "professor", "credits", "area",
                            "retake", "plans", "mode", "slots", "memo"})
        _string(row["title"], 120, False)
        _string(row["professor"], 120)
        _string(row["code"], 48)
        _string(row["section"], 18)
        _string(row["memo"], 600)
        _credit(row["credits"], 30, False)
        _check(type(row["retake"]) is bool and isinstance(row["area"], str) and row["area"] in areas)
        _check(isinstance(row["plans"], list) and len(row["plans"]) <= 3
               and all(c in ("A", "B", "C") for c in row["plans"])
               and len(set(row["plans"])) == len(row["plans"]))
        slots = row["slots"]
        _check(row["mode"] in ("class", "online", "pending") and isinstance(slots, list)
               and (1 <= len(slots) <= 14 if row["mode"] == "class" else not slots))
        for i, s in enumerate(slots):
            _check(isinstance(s, dict) and set(s) == {"day", "start", "end", "room"})
            _string(s["room"], 100)
            _check(type(s["day"]) is int and 0 <= s["day"] < 7)
            for k in ("start", "end"):
                _check(isinstance(s[k], str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", s[k]))
            _check(minutes(s["start"]) < minutes(s["end"]))
            if any(t["day"] == s["day"] and t["start"] < s["end"] and s["start"] < t["end"]
                   for t in slots[:i]):
                raise ValueError("한 과목의 수업 시간이 서로 겹칩니다.")
    return doc


def _encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, sort_keys=True)


def validate(data):
    _check(isinstance(data, dict) and len(data) <= 100)
    for name, entry in data.items():
        _string(name, 40, False)
        _check(isinstance(entry, dict) and set(entry) == {"updated", "sheet"})
        _string(entry["updated"], 40, False)
        _check(datetime.fromisoformat(entry["updated"]).tzinfo is not None)
        validate_sheet(entry["sheet"])
    _check(len(_encode(data).encode("utf8")) <= MAX_BYTES)
    return data


def export_records(store):
    return validate(json.loads(store.get_meta(KEY) or "{}"))


def restore(store, plans):
    store.set_meta(KEY, _encode(validate(plans)), _commit=False)


def _revision(item):
    return hashlib.sha256(_encode(item).encode("utf8")).hexdigest()


def _normal(text):
    return "".join(text.split()).casefold()


def _transfer(store, term, sheet, choice):
    _check(choice in ("A", "B", "C"))
    selected = [row for row in sheet["courses"] if choice in row["plans"]]
    _check(selected)
    limit = sheet["limit"]
    if sheet.get("bufs", {}).get("enabled") and program(term) != "graduate":
        limit = bufs.application_limit(sheet["bufs"], term, selected)
    if limit is not None and round(sum(r["credits"] for r in selected), 2) > limit:
        raise ValueError("신청 한도를 초과했습니다.")
    known = [row for row in store.timetable(all_terms=True) if row["semester"] == term]
    titles = {row.id: row.name for row in store.courses()}
    codes, subjects = set(), set()
    added = kept = 0
    for row in selected:
        title, code = _normal(row["title"]), _normal(row["code"])
        if title in subjects or (code and code in codes):
            raise ValueError("같은 과목이 두 번 포함돼 있습니다.")
        subjects.add(title)
        codes.add(code)
        if row["mode"] == "pending":
            raise ValueError("시간 미정 과목이 있습니다.")
        online = row["mode"] == "online"
        records = [s for s in known if _normal(s["title"] or titles.get(s["course_id"], "")) == title]
        slots = row["slots"] or [{"day": 0, "start": "", "end": "", "room": ""}]
        if records:
            earlier = sorted((bool(s["is_online"]), s["day"], s["start_time"], s["end_time"]) for s in records)
            requested = sorted((online, s["day"], s["start"], s["end"]) for s in slots)
            if earlier != requested:
                raise ValueError("시간표에 같은 이름의 다른 수업이 있습니다.")
            kept += 1
            continue
        for slot in slots:
            store.add_timetable(0, slot["day"], slot["start"], slot["end"],
                                professor=row["professor"], room=slot["room"], title=row["title"].strip(),
                                is_online=online, semester=term, _commit=False)
        added += 1
    return {"added": added, "kept": kept}


def _earned(store, term, terms):
    from . import grades

    def order(name):
        match = re.fullmatch(r"(?:대학원 )?(\d{4})학년도 (1학기|여름 계절학기|2학기|겨울 계절학기)", name)
        if not match:
            return None
        return int(match[1]), ("1학기", "여름 계절학기", "2학기", "겨울 계절학기").index(match[2])

    end = order(term)
    _check(end)
    earlier = [t["name"] for t in terms if program(t["name"]) == program(term)
               and order(t["name"]) and order(t["name"]) < end]
    by_area = {}
    for semester in earlier:
        data = grades.read(store, semester)
        for item in data["items"]:
            c = grades.summary([item], data["scale"])["earned_credits"]
            if c:
                category = item["category"] or "일반"
                by_area[category] = round(by_area.get(category, 0) + c, 2)
    return {"credits": round(sum(by_area.values()), 2), "areas": by_area}


def dispatch(store, method, params):
    if params.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    if method == "source":
        from urllib.parse import quote
        import webbrowser
        key = params.get("page")
        _check(isinstance(key, str) and key in SOURCES)
        if not webbrowser.open(quote(SOURCES[key], safe=":/?=&")):
            raise ValueError("브라우저를 열지 못했습니다.")
        return True
    _check(method in ("read", "save", "apply", "earned"))
    with store.db:
        if method in ("save", "apply"):
            store.db.execute("BEGIN IMMEDIATE")
        config = store.timetable_config()
        term = params.get("semester")
        if (not config["confirmed"] or not isinstance(term, str) or term not in {t["name"] for t in config["terms"]}
                or program(term) != program(config["main"])):
            raise ValueError("학기를 선택하세요.")
        if method == "earned":
            return _earned(store, term, config["terms"])
        plans = export_records(store)
        current = plans.get(term)
        if method != "read" and params.get("revision") != _revision(current):
            raise ValueError(planner.STALE)
        if method == "save":
            current = {"updated": datetime.now(timezone.utc).isoformat(), "sheet": validate_sheet(params.get("sheet"))}
            plans[term] = current
            restore(store, plans)
        if method == "apply":
            _check(current is not None)
            return _transfer(store, term, current["sheet"], params.get("choice"))
        return {"semester": term, "revision": _revision(current), "sheet": current["sheet"] if current else None,
                "available": [t["name"] for t in config["terms"] if t["name"] in plans
                              and t["name"] != term and program(t["name"]) == program(term)]}
