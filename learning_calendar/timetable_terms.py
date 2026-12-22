"""Semester settings stored with each account's timetable."""

import json
from datetime import datetime
from .models import KST


GRADUATE_PREFIX = "대학원 "


def program(name):
    # Keep all legacy semester keys untouched. The course roster, archive,
    # timetable and grades already key their data by the full semester name.
    return "graduate" if name.startswith(GRADUATE_PREFIX) else "undergraduate"


def semester_name(year, term, track):
    if track not in ("graduate", "undergraduate"):
        raise ValueError("과정을 선택하세요.")
    season = f"{term}학기" if isinstance(term, int) else f"{term} 계절학기"
    return (GRADUATE_PREFIX if track == "graduate" else "") + f"{year}학년도 {season}"


def other_program_term(store, value):
    other = "undergraduate" if program(value["main"]) == "graduate" else "graduate"
    candidates = [t["name"] for t in value["terms"] if program(t["name"]) == other]
    if not candidates:
        return None
    previous = store.get_meta("last_term_" + other)
    if previous in candidates:
        return previous
    return candidates[-1]


def validate(value):
    if (
        not isinstance(value, dict)
        or not isinstance(value.get("terms"), list)
        or not 1 <= len(value["terms"]) <= 100
    ):
        raise ValueError("학기를 확인하세요.")
    names = set()
    terms = []
    for term in value["terms"]:
        if not isinstance(term, dict):
            raise ValueError("학기를 확인하세요.")
        name, days = term.get("name"), term.get("offDays")
        if (
            not isinstance(name, str)
            or not name.strip()
            or name != name.strip()
            or len(name) > 40
            or name in names
        ):
            raise ValueError("학기 이름을 확인하세요.")
        if (
            not isinstance(days, list)
            or len(days) > 7
            or any(type(d) is not int or not 0 <= d < 7 for d in days)
            or len(set(days)) != len(days)
        ):
            raise ValueError("공강 요일을 확인하세요.")
        names.add(name)
        terms.append({"name": name, "offDays": days})
    confirmed = value.get("confirmed", False)
    if type(confirmed) is not bool:
        raise ValueError("학기 설정을 확인하세요.")
    main = value.get("main")
    if not isinstance(main, str) or main not in names:
        raise ValueError("메인 학기를 확인하세요.")
    return {"main": main, "confirmed": confirmed, "terms": terms}


def write(store, value):
    store.set_meta("timetable_config", json.dumps(validate(value), ensure_ascii=False), _commit=False)


def config(store):
    return validate(json.loads(store.get_meta("timetable_config")))


def initialize(store):
    now = datetime.now(KST)
    default = f"{now.year}학년도 {1 if now.month < 8 else 2}학기"
    try:
        value = config(store)
    except (ValueError, TypeError):
        try:
            days = json.loads(store.get_meta("timetable_off_days", "[]"))
            if not isinstance(days, list) or any(
                type(d) is not int or not 0 <= d < 7 for d in days
            ):
                days = []
        except (ValueError, TypeError):
            days = []
        value = {
            "main": default,
            "confirmed": False,
            "terms": [{"name": default, "offDays": sorted(set(days))}],
        }
    names = {t["name"] for t in value["terms"]}
    for row in store.db.execute(
        "SELECT DISTINCT semester FROM timetable WHERE semester<>''"
    ):
        if row[0] not in names:
            value["terms"].append({"name": row[0], "offDays": []})
            names.add(row[0])
    store.db.execute(
        "UPDATE timetable SET semester=? WHERE semester=''", (value["main"],)
    )
    encoded = json.dumps(validate(value), ensure_ascii=False)
    if store.get_meta("timetable_config") != encoded:
        store.set_meta("timetable_config", encoded, _commit=False)


def update(store, operation, name, days=None, *, previous=None, create=False):
    if operation == "main":
        return switch(store, name, previous, create)
    value = config(store)
    if operation == "add" and not value.get("confirmed", False):
        raise ValueError("먼저 학기를 설정하세요.")
    if operation == "configure":
        if value.get("confirmed", False):
            raise ValueError("이미 학기가 설정되어 있습니다.")
        old = value["main"]
        days = next(t["offDays"] for t in value["terms"] if t["name"] == old)
        terms = [term for term in value["terms"] if term["name"] != old]
        if not any(term["name"] == name for term in terms):
            terms.append({"name": name, "offDays": days})
        value = {
            "main": name,
            "confirmed": True,
            "terms": terms,
        }
        validate(value)
        with store.db:
            store.db.execute("UPDATE timetable SET semester=? WHERE semester=?", (name, old))
            store.db.execute("UPDATE focus_semesters SET semester=? WHERE semester=?", (name, old))
            tables = {row[0] for row in store.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if "grade_items" in tables:
                store.db.execute("UPDATE grade_items SET semester=? WHERE semester=?", (name, old))
                store.db.execute("UPDATE grade_scales SET semester=? WHERE semester=?", (name, old))
            from .grades import ROSTERS, course_rosters

            rosters = course_rosters(store)
            if old in rosters:
                previous_courses = rosters.pop(old)
                rosters[name] = sorted(set(rosters.get(name, ())) | set(previous_courses))
                store.set_meta(ROSTERS, json.dumps(rosters, ensure_ascii=False), _commit=False)
            store.set_meta(
                "timetable_config", json.dumps(value, ensure_ascii=False), _commit=False
            )
        return name
    if operation == "add":
        value["terms"].append({"name": name, "offDays": []})
    else:
        term = next((t for t in value["terms"] if t["name"] == name), None)
        if term is None:
            raise ValueError("학기를 선택하세요.")
        if operation == "off":
            term["offDays"] = days
        else:
            raise ValueError("지원하지 않는 요청입니다.")
    with store.db:
        write(store, value)
    return name


def switch(store, name, previous, create):
    """Commit the archive, subject lists and new term together, or none of them."""
    from .grades import anchor_cached_roster
    from .semester_archive import close_semester

    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        value = config(store)
        current = value["main"]
        if not value["confirmed"]:
            # A first program switch archives any previously unassigned work
            # instead of relabelling an existing student's old classes.
            if not (create and previous == current and isinstance(name, str)
                    and program(name) != program(current)):
                raise ValueError("먼저 학기를 설정하세요.")
            value["confirmed"] = True
        if previous is not None and previous != current:
            raise ValueError("현재 학기가 바뀌었습니다. 다시 확인하세요.")
        if create:
            value["terms"].append({"name": name, "offDays": []})
        if not any(term["name"] == name for term in value["terms"]):
            raise ValueError("학기를 선택하세요.")
        value["main"] = name
        validate(value)
        if current != name:
            anchor_cached_roster(store, current)
            close_semester(store, current, name)
            store.set_meta("last_term_" + program(current), current, _commit=False)
            write(store, value)
    return name
