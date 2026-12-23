"""Semester-linked, credit-weighted grade calculations."""
from decimal import Decimal, ROUND_HALF_UP
import math
import hashlib
import json
import re
from uuid import uuid4

ROSTERS = "grade_canvas_rosters_v1"

SCALES = {
    "4.5": {"A+": 4.5, "A": 4.0, "B+": 3.5, "B": 3.0, "C+": 2.5, "C": 2.0, "D+": 1.5, "D": 1.0, "F": 0},
    "4.3": {"A+": 4.3, "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0, "C-": 1.7, "D+": 1.3, "D": 1.0, "D-": 0.7, "F": 0},
    "4.0": {"A+": 4.0, "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0, "C-": 1.7, "D+": 1.3, "D": 1.0, "D-": 0.7, "F": 0},
}


def initialize(store):
    with store.db:
        store.db.executescript("""
        BEGIN;
        CREATE TABLE IF NOT EXISTS grade_items (
            semester TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
            credits REAL NOT NULL DEFAULT 0, grade TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL DEFAULT '일반', excluded INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(semester,id));
        CREATE TABLE IF NOT EXISTS grade_scales (
            semester TEXT PRIMARY KEY, scale TEXT NOT NULL DEFAULT '4.5');
        """)


def course_rosters(store):
    try:
        value = json.loads(store.get_meta(ROSTERS, "{}"))
    except (TypeError, ValueError):
        return {}
    if not isinstance(value, dict):
        return {}
    return {
        name: [cid for cid in ids if type(cid) is int and 0 < cid < 2**63]
        for name, ids in value.items() if isinstance(ids, list)
    }


def roster_with_legacy(store, main):
    rosters = course_rosters(store)
    # A pre-roster profile or a partial backup can contain unassigned courses.
    known = {cid for ids in rosters.values() for cid in ids}
    missing = {course.id for course in store.courses()} - known
    if missing:
        rosters[main] = sorted(set(rosters.get(main, ())) | missing)
    return rosters


def anchor_cached_roster(store, main):
    rosters = roster_with_legacy(store, main)
    if rosters != course_rosters(store):
        store.set_meta(ROSTERS, json.dumps(rosters, ensure_ascii=False), _commit=False)


def other_course_ids(store, semester):
    rosters = course_rosters(store)
    return {cid for ids in rosters.values() for cid in ids}.difference(rosters.get(semester, ()))


def courses_by_term(store, config):
    courses = store.courses()
    roster = roster_with_legacy(store, config["main"])
    by_term = {}
    for term in config["terms"]:
        ids = set(roster.get(term["name"], ()))
        by_term[term["name"]] = [c for c in courses if c.id in ids]
    return by_term


def move_canvas_courses(store, params):
    source, target, ids = (params.get(key) for key in ("source", "target", "course_ids"))
    if not isinstance(ids, list) or not 1 <= len(ids) <= 1000 or any(type(cid) is not int for cid in ids):
        raise ValueError("옮길 Canvas 과목을 선택하세요.")
    chosen = set(ids)
    store.db.execute("BEGIN IMMEDIATE")
    with store.db:
        config = store.timetable_config()
        terms = [term["name"] for term in config["terms"]]
        if source == target or source not in terms or target not in terms:
            raise ValueError("출발 학기와 이동할 학기를 선택하세요.")
        rosters = roster_with_legacy(store, config["main"])
        if not chosen <= set(rosters.get(source, ())):
            raise ValueError("Canvas 과목 목록이 변경되었습니다. 다시 선택하세요.")
        stored = {row["id"] for row in store.db.execute("SELECT id FROM grade_items WHERE semester=?", (source,))}
        if any(f"course:{cid}" in stored for cid in chosen):
            raise ValueError("학점 기록이 있는 과목은 이동할 수 없습니다.")
        rosters[source] = sorted(set(rosters[source]) - chosen)
        rosters[target] = sorted(set(rosters.get(target, ())) | chosen)
        store.set_meta(ROSTERS, json.dumps(rosters, ensure_ascii=False), _commit=False)
    return len(chosen)


def record_canvas_roster(store, courses, semester=None):
    if not courses:
        return
    config = store.timetable_config()
    if not any(term["name"] == semester for term in config["terms"]):
        semester = config["main"]
    rosters = course_rosters(store)
    elsewhere = {cid for name, ids in rosters.items() if name != semester for cid in ids}
    rosters[semester] = sorted(set(rosters.get(semester, ())) | {course.id for course in courses if course.id not in elsewhere})
    store.set_meta(ROSTERS, json.dumps(rosters, ensure_ascii=False), _commit=False)


def course_name_key(value):
    return " ".join(value.casefold().split())


def canvas_grade_title(value):
    return " ".join(value.split())[:200]


def rows(store, semester):
    saved = {row["id"]: dict(row) for row in store.db.execute(
        "SELECT * FROM grade_items WHERE semester=?", (semester,))}
    courses = {course.id: canvas_grade_title(course.name) for course in store.courses()}
    rosters = roster_with_legacy(store, store.timetable_config()["main"])
    linked = rosters.get(semester, [])
    other_names = {course_name_key(item["title"]) for key, item in saved.items() if not key.startswith("course:")}
    result = []
    for course_id in dict.fromkeys(linked):
        title = courses.get(course_id)
        identifier = f"course:{course_id}"
        if not title or (identifier not in saved and course_name_key(title) in other_names):
            continue
        item = saved.pop(identifier, dict(id=identifier, credits=0, grade="", category="일반", excluded=0))
        result.append(dict(item, title=title, linked=True))
    result.extend(dict(item, linked=False) for item in saved.values())
    return result


def import_courses(store, semester, params):
    ids = params.get("course_ids")
    if (not isinstance(ids, list) or not 1 <= len(ids) <= 1000
        or any(type(cid) is not int or not 0 < cid < 2**63 for cid in ids)):
        raise ValueError("가져올 과목을 선택하세요.")
    with store.db:
        current = read(store, semester)
        courses = {course.id: canvas_grade_title(course.name) for course in store.courses()}
        if any(cid not in courses for cid in ids):
            raise ValueError("동기화한 과목 목록을 다시 확인하세요.")
        existing = {item["id"] for item in current["items"]}
        existing_names = {course_name_key(item["title"]) for item in current["items"] if not item["id"].startswith("course:")}
        added = [
            (semester, f"course:{cid}", courses[cid]) for cid in dict.fromkeys(ids)
            if courses[cid] and f"course:{cid}" not in existing and course_name_key(courses[cid]) not in existing_names
        ]
        store.db.executemany("INSERT OR IGNORE INTO grade_items(semester,id,title) VALUES(?,?,?)", added)
    return read(store, semester)


def reset(store, semester, params):
    scope = params.get("scope")
    if scope not in ("semester", "all"):
        raise ValueError("초기화 범위를 확인하세요.")
    db = store.db
    db.execute("BEGIN IMMEDIATE")
    try:
        if read(store, semester)["revision"] != params.get("revision"):
            raise ValueError("저장된 성적이 변경되었습니다. 다시 불러오세요.")
        if scope == "all":
            from .timetable_terms import program

            # "All" is scoped to the degree displayed in the grades menu.
            targets = [(term["name"],) for term in store.timetable_config()["terms"]
                       if program(term["name"]) == program(semester)]
        else:
            targets = [(semester,)]
        from .cloud_deletions import record
        for (term,) in targets:
            for row in db.execute("SELECT id FROM grade_items WHERE semester=?", (term,)):
                record(db, "grades", (term, row[0]))
        db.executemany("DELETE FROM grade_items WHERE semester=?", targets)
        db.executemany("DELETE FROM grade_scales WHERE semester=?", targets)
        result = read(store, semester)
        db.commit()
        return result
    except BaseException:
        db.rollback()
        raise


def summary(items, scale):
    points = Decimal(0)
    graded = Decimal(0)
    earned = Decimal(0)
    registered = Decimal(0)
    pending = 0
    for item in items:
        if item["excluded"]:
            continue
        credits = Decimal(str(item["credits"]))
        grade = item["grade"]
        registered += credits
        if not grade or grade not in (*SCALES[scale], "P", "NP"):
            pending += 1
            continue
        if grade == "P":
            earned += credits
        elif grade != "NP":
            graded += credits
            points += credits * Decimal(str(SCALES[scale][grade]))
            if grade != "F":
                earned += credits
    gpa = str((points / graded).quantize(Decimal(".01"), rounding=ROUND_HALF_UP)) if graded else None
    return dict(gpa=gpa, graded_credits=float(graded), earned_credits=float(earned),
                registered_credits=float(registered), pending=pending)


def read(store, semester):
    names = [term["name"] for term in store.timetable_config()["terms"]]
    if semester not in names:
        raise ValueError("학기를 선택하세요.")
    row = store.db.execute("SELECT scale FROM grade_scales WHERE semester=?", (semester,)).fetchone()
    scale = row[0] if row else "4.5"
    items = rows(store, semester)
    persisted = [dict(row) for row in store.db.execute("SELECT * FROM grade_items WHERE semester=? ORDER BY id", (semester,))]
    revision = hashlib.sha256(json.dumps(dict(profile=str(store.path.resolve()), semester=semester, scale=scale, items=persisted), sort_keys=True, ensure_ascii=True).encode()).hexdigest()
    return dict(semester=semester, scale=scale, revision=revision, grades=[*SCALES[scale], "P", "NP"],
                items=items, summary=summary(items, scale))


def save_all(store, semester, params):
    items, deleted, scale = params.get("items"), params.get("deleted", []), params.get("scale")
    if not isinstance(items, list) or len(items) > 1000 or not isinstance(deleted, list) or len(deleted) > 1000 or not isinstance(scale, str) or scale not in SCALES:
        raise ValueError("저장할 성적을 확인하세요.")
    if any(not isinstance(identifier, str) for identifier in deleted) or len(set(deleted)) != len(deleted):
        raise ValueError("삭제할 과목을 확인하세요.")
    db = store.db
    db.execute("BEGIN IMMEDIATE")
    try:
        current = read(store, semester)
        if params.get("revision") != current["revision"]:
            raise ValueError("저장된 성적이 변경되었습니다. 다시 불러오세요.")
        existing = {item["id"]: item for item in current["items"]}
        normalized, seen = [], set()
        for item in items:
            if not isinstance(item, dict):
                raise ValueError("과목 정보를 확인하세요.")
            identifier = item.get("id")
            if not isinstance(identifier, str) or identifier in seen or identifier in deleted:
                raise ValueError("중복된 과목을 확인하세요.")
            seen.add(identifier)
            previous = existing.get(identifier)
            if previous is None and re.fullmatch(r"manual:[a-f0-9]{32}", identifier) is None:
                raise ValueError("수업을 다시 선택하세요.")
            title = previous["title"] if previous and previous["linked"] else item.get("title")
            credits, grade, category, excluded = (item.get(key) for key in ("credits", "grade", "category", "excluded"))
            if not isinstance(title, str) or not title.strip() or len(title) > 200 or any(ord(c) < 32 or 0xD800 <= ord(c) <= 0xDFFF for c in title):
                raise ValueError("과목명을 입력하세요.")
            if type(credits) not in (int, float) or not math.isfinite(credits) or not 0 <= credits <= 30 or credits * 2 != int(credits * 2):
                raise ValueError("학점은 0~30 사이에서 0.5 단위로 입력하세요.")
            if grade not in ("", "P", "NP", *SCALES[scale]):
                raise ValueError("현재 기준에 맞는 성적을 선택하세요.")
            if category not in ("전공", "교양", "일반") or type(excluded) is not bool:
                raise ValueError("수업 분류를 확인하세요.")
            normalized.append((semester, identifier, title.strip(), credits, grade, category, int(excluded)))
        for identifier in deleted:
            if identifier not in existing or existing[identifier]["linked"]:
                raise ValueError("자동 연결 과목은 계산 제외를 사용하세요.")
        # A scale change must not strand a previously saved grade in an invalid scale.
        if any(item["id"] not in seen and item["id"] not in deleted and item["grade"] not in ("", "P", "NP", *SCALES[scale]) for item in current["items"]):
            raise ValueError("현재 기준에 맞는 성적을 선택하세요.")
        from .cloud_deletions import record
        for identifier in deleted:
            record(db, "grades", (semester, identifier))
        db.executemany("DELETE FROM grade_items WHERE semester=? AND id=?", [(semester, identifier) for identifier in deleted])
        db.executemany("INSERT OR REPLACE INTO grade_items VALUES(?,?,?,?,?,?,?)", normalized)
        db.execute("INSERT OR REPLACE INTO grade_scales VALUES(?,?)", (semester, scale))
        result = read(store, semester)
        db.commit()
        return result
    except BaseException:
        db.rollback()
        raise


def dispatch(store, method, params):
    initialize(store)
    semester = params.get("semester", store.timetable_config()["main"])
    if method == "grades.save_all":
        return save_all(store, semester, params)
    if method == "grades.import_courses":
        return import_courses(store, semester, params)
    if method == "grades.reset":
        return reset(store, semester, params)
    current = read(store, semester)
    if method == "grades.read":
        return current
    if method == "grades.scale":
        scale = params.get("scale")
        if scale not in SCALES:
            raise ValueError("평점 기준을 선택하세요.")
        with store.db:
            store.db.execute("INSERT OR REPLACE INTO grade_scales VALUES(?,?)", (semester, scale))
        return read(store, semester)
    identifier = params.get("id")
    existing = next((row for row in current["items"] if row["id"] == identifier), None)
    if method == "grades.delete":
        if existing is None or existing["linked"]:
            raise ValueError("자동 연결 과목은 계산 제외를 사용하세요.")
        with store.db:
            from .cloud_deletions import record
            record(store.db, "grades", (semester, identifier))
            store.db.execute("DELETE FROM grade_items WHERE semester=? AND id=?", (semester, identifier))
        return True
    if method != "grades.save":
        raise ValueError("지원하지 않는 학점 요청입니다.")
    if identifier is None:
        identifier = "manual:" + uuid4().hex
    elif existing is None:
        raise ValueError("수업을 다시 선택하세요.")
    title = params.get("title", existing["title"] if existing else "")
    credits = params.get("credits", existing["credits"] if existing else 0)
    grade = params.get("grade", existing["grade"] if existing else "")
    category = params.get("category", existing["category"] if existing else "일반")
    excluded = params.get("excluded", bool(existing["excluded"]) if existing else False)
    if not isinstance(title, str) or not title.strip() or len(title) > 200:
        raise ValueError("과목명을 입력하세요.")
    if type(credits) not in (int, float) or not math.isfinite(credits) or not 0 <= credits <= 30 or credits * 2 != int(credits * 2):
        raise ValueError("학점은 0~30 사이에서 0.5 단위로 입력하세요.")
    if grade not in ("", "P", "NP", *SCALES[current["scale"]]):
        raise ValueError("현재 기준에 맞는 성적을 선택하세요.")
    if category not in ("전공", "교양", "일반") or type(excluded) is not bool:
        raise ValueError("수업 분류를 확인하세요.")
    with store.db:
        store.db.execute("INSERT OR REPLACE INTO grade_items VALUES(?,?,?,?,?,?,?)",
                         (semester, identifier, title.strip(), credits, grade, category, int(excluded)))
    return identifier
