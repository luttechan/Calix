"""Account-local goals, sticky notes, daily check-ins and reading records.

Each mutation touches one collected item (and its dependants) under a store
transaction. Timer data is queried read-only; planner actions never award points.
"""
from __future__ import annotations

import calendar
import json
import re
import unicodedata
import uuid
from datetime import date, datetime, timedelta

from .models import KST
from . import focus_timeline

LIMITS = {"goal": 500, "habit": 100, "day": 36525, "book": 2000, "quote": 20000, "block": 100000, "medicine": 100, "memo": 2000}
METRICS = ("focus", "studyDays", "review", "pages", "books", "count", "steps")
COLORS = ("mint", "sky", "rose", "amber", "iris", "lemon")
GOAL_ICONS = ("", "target", "book", "graduation", "coffee", "sprout", "languages", "run", "music", "star", "plane", "code", "heart")
INVALID = "입력한 기록을 확인하세요."
STALE = "변경된 기록이 있습니다. 새로고침 후 다시 시도하세요."
SLEEP_ERROR = "취침 시각과 기상 시각을 확인하세요."


def today_key():
    return datetime.now(KST).date().isoformat()


def _text(value, limit, *, required=False, lines=False):
    if not isinstance(value, str) or len(value) > limit or any(
        (ord(c) < 32 and not (lines and c == "\n")) or 0xD800 <= ord(c) <= 0xDFFF
        for c in value
    ):
        raise ValueError(INVALID)
    value = value.strip()
    if required and not value:
        raise ValueError(INVALID)
    return value


def _integer(value, low=0, high=1_000_000):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(INVALID)
    return value


def _choice(value, choices):
    if not isinstance(value, str) or value not in choices:
        raise ValueError(INVALID)
    return value


def _flag(value):
    if type(value) is not bool:
        raise ValueError(INVALID)
    return value


def _day(value):
    if isinstance(value, str) and len(value) == 10 and "1900" <= value < "2200":
        try:
            if date.fromisoformat(value).isoformat() == value:
                return value
        except ValueError:
            pass
    raise ValueError("날짜를 확인하세요.")


def _id(value):
    if not isinstance(value, str) or not re.fullmatch("[0-9a-f]{32}", value):
        raise ValueError(INVALID)
    return value


def _list(value, limit):
    if not isinstance(value, list) or len(value) > limit:
        raise ValueError(INVALID)
    return value


def _clock(value, message=SLEEP_ERROR):
    if not isinstance(value, str) or not re.fullmatch("(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
        raise ValueError(message)
    return value


def _goal(row):
    metric = _choice(row.get("metric"), METRICS)
    start, end = _day(row.get("start")), _day(row.get("end"))
    if start > end:
        raise ValueError("종료일을 시작일 이후로 설정하세요.")
    steps = []
    if metric == "steps":
        for item in _list(row.get("steps"), 50):
            if not isinstance(item, dict):
                raise ValueError(INVALID)
            steps.append(dict(text=_text(item.get("text"), 96, required=True), done=_flag(item.get("done"))))
        if not steps:
            raise ValueError("단계를 한 개 이상 입력하세요.")
    target = len(steps) if steps else _integer(row.get("target"), 1)
    if metric == "studyDays" and (date.fromisoformat(end) - date.fromisoformat(start)).days + 1 < target:
        raise ValueError("목표 일수가 설정 기간보다 깁니다.")
    icon = _choice(row.get("icon", ""), GOAL_ICONS)
    why = _text(row.get("why", ""), 240, lines=True)
    return dict(
        **({"icon": icon} if icon else {}), **({"why": why} if why else {}),
        title=_text(row.get("title"), 80, required=True),
        start=start, end=end, metric=metric, target=target, steps=steps,
        unit=_text(row.get("unit", ""), 12) if metric == "count" else "",
        count=_integer(row.get("count", 0)) if metric == "count" else 0,
        color=_choice(row.get("color", "mint"), COLORS),
        archived=_flag(row.get("archived", False)), pinned=_flag(row.get("pinned", False)),
    )


def _habit(row):
    weekdays = [_integer(n, 0, 6) for n in _list(row.get("weekdays"), 7)]
    if not weekdays or len(set(weekdays)) != len(weekdays):
        raise ValueError("반복할 요일을 선택하세요.")
    return dict(
        title=_text(row.get("title"), 54, required=True),
        weekdays=sorted(weekdays), start=_day(row.get("start")),
        color=_choice(row.get("color", "mint"), COLORS),
        archived=_flag(row.get("archived", False)),
    )


def _block(row):
    at = row.get("at", "")
    duration = _integer(row.get("duration", 30), 0, 1440)
    if at != "":
        _clock(at, "시작 시각을 확인하세요.")
        hour, minute = map(int, at.split(":"))
        if hour * 60 + minute + duration > 1440:
            raise ValueError("자정을 넘기는 계획은 날짜별로 나눠 등록하세요.")
    project = _text(row.get("project", ""), 48)
    urgent = _flag(row.get("urgent", False))
    return dict(
        **({"project": project} if project else {}), **({"urgent": True} if urgent else {}),
        day=_day(row.get("day")), at=at, duration=duration,
        title=_text(row.get("title"), 96, required=True),
        subject=_text(row.get("subject", ""), 48),
        category=_choice(row.get("category", "study"), ("study", "review", "exam", "assignment", "reading")),
        priority=_flag(row.get("priority", False)), done=_flag(row.get("done", False)),
        color=_choice(row.get("color", "mint"), COLORS),
        note=_text(row.get("note", ""), 500, lines=True),
    )


def _meal(value, *, snack=False):
    if not isinstance(value, dict):
        raise ValueError(INVALID)
    at = value.get("at", "")
    meal = dict(
        menu=_text(value.get("menu", ""), 160, required=snack and at == ""),
        at=_clock(at, "식사 시간을 확인하세요.") if at != "" else "",
    )
    if snack and "id" in value:
        meal["id"] = _id(value["id"])
    # Per serving. Missing nutrients and an explicit zero are different records.
    nutrients = value.get("nutrition", {})
    if not isinstance(nutrients, dict):
        raise ValueError(INVALID)
    limits = {
        "servings": 100, "kcal": 100000, "carbs": 10000, "protein": 10000, "fat": 10000,
        "sugars": 10000, "fiber": 10000, "saturated": 10000, "sodium": 1000000,
    }
    for key, amount in nutrients.items():
        if (key not in limits or type(amount) not in (int, float)
                or not 0 <= amount <= limits[key] or (key == "servings" and amount == 0)
                or amount != round(amount, 3)):
            raise ValueError("영양성분 입력값을 확인하세요.")
    if nutrients:
        meal["nutrition"] = dict(nutrients)
    return meal


def _active_minute():
    return int(datetime.now(KST).timestamp()) // 60


def _medicine(row):
    start = _day(row.get("start"))
    until = row.get("until", "")
    if until != "" and _day(until) < start:
        raise ValueError("종료일이 시작일보다 빠릅니다.")
    times = [_clock(v, "알림 시각을 확인하세요.") for v in _list(row.get("times"), 8)]
    if not times or len(set(times)) != len(times):
        raise ValueError("알림 시각을 확인하세요.")
    return dict(
        name=_text(row.get("name"), 80, required=True), start=start, until=until,
        times=sorted(times), paused=_flag(row.get("paused", False)),
        active_from=_integer(row.get("active_from", 0), 0, 121_000_000),
        showName=_flag(row.get("showName", False)),
    )


def _dose(row):
    # A log is a snapshot. Renaming or deleting a reminder cannot change past entries.
    if not isinstance(row, dict):
        raise ValueError(INVALID)
    medicine = row.get("medicine", "")
    slot = row.get("slot", "")
    at = row.get("at", "")
    state = _choice(row.get("state"), ("taken", "skipped"))
    if (medicine == "") != (slot == "") or (state == "skipped" and at != ""):
        raise ValueError(INVALID)
    return dict(
        medicine=_id(medicine) if medicine != "" else "",
        slot=_clock(slot, INVALID) if slot != "" else "",
        name=_text(row.get("name", ""), 80), state=state,
        at=_clock(at, "복용 시각을 확인하세요.") if at != "" else "",
        note=_text(row.get("note", ""), 160),
    )


def _dose_keys(doses):
    return [(v["medicine"], v["slot"]) for v in doses if v["medicine"]]


def _reading(row):
    # Keep values in the unit the user entered. No conversion or interpretation.
    if not isinstance(row, dict):
        raise ValueError(INVALID)
    kind = _choice(row.get("kind"), ("glucose", "pressure"))
    at = row.get("at", "")
    common = dict(kind=kind, at=_clock(at, INVALID) if at != "" else "",
                  note=_text(row.get("note", ""), 160))
    if kind == "pressure":
        pulse = row.get("pulse")
        return dict(**common, systolic=_integer(row.get("systolic"), 1, 999),
                    diastolic=_integer(row.get("diastolic"), 1, 999),
                    pulse=_integer(pulse, 1, 999) if pulse is not None else None)
    value = row.get("value")
    if (type(value) not in (int, float) or not 0 < value <= 9999.99
            or value != round(value, 2)):
        raise ValueError(INVALID)
    return dict(**common, value=value, unit=_choice(row.get("unit", "mg/dL"), ("mg/dL", "mmol/L")),
                context=_choice(row.get("context", ""), ("", "fasting", "before", "after", "bedtime")))


def _reflection(value):
    # Saved on Monday of the reviewed week. Keep it optional so untouched
    # check-ins retain their original representation, including empty days.
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError(INVALID)
    return {"reflection": {
        "highlight": _text(value.get("highlight", ""), 600, lines=True),
        "thoughts": _text(value.get("thoughts", ""), 1200, lines=True),
        "goal": _id(value["goal"]) if value.get("goal") else "",
    }}


def _review(store, day, p, today):
    # Both changes share the caller's revision and the same SQLite transaction.
    # A retry must not add duplicates or overwrite an unrelated day's notes.
    monday = date.fromisoformat(_day(p.get("monday")))
    selected = date.fromisoformat(day)
    if monday.isoformat() > today or monday != selected - timedelta(days=selected.weekday()):
        raise ValueError(INVALID)
    rows = _list(p.get("items", []), 21)
    reflection = p.get("reflection")
    if not isinstance(reflection, dict):
        raise ValueError(INVALID)
    if reflection.get("goal"):
        _get(store.db, "goal", _id(reflection["goal"]))
    with store.db:
        ident = _save(store.db, "day", {"id": monday.isoformat(), "reflection": reflection}, today)
        for row in rows:
            if not isinstance(row, dict) or not 7 <= (date.fromisoformat(_day(row.get("day"))) - monday).days <= 13:
                raise ValueError(INVALID)
        created = _schedule_batch(store.db, rows, today, skip_existing=True) if rows else []
        _bump(store)
        return {**_read(store, day), "created": created, "changed": ident}


def _daily(row):
    gratitude = [_text(s, 120) for s in _list(row.get("gratitude", []), 3)]
    energy = _integer(row.get("energy", 0), 0, 5)
    one_line = _text(row.get("oneLine", ""), 80)
    if len(one_line.splitlines()) > 1:
        raise ValueError(INVALID)
    bed, wake = row.get("bed", ""), row.get("wake", "")
    if bed != "":
        _clock(bed)
    if wake != "":
        _clock(wake)
        if bed == wake:
            raise ValueError(SLEEP_ERROR)
    night = row.get("night", "")
    if night != "":
        _clock(night)
    doses = [_dose(v) for v in _list(row.get("doses", []), 256)]
    slots = _dose_keys(doses)
    if len(slots) != len(set(slots)):
        raise ValueError("이미 기록한 복용 일정입니다.")
    meals = [_integer(n, 0, 2) for n in _list(row.get("meals", [0, 0, 0]), 3)]
    foods = [_meal(food) for food in _list(row.get("foods", [{}, {}, {}]), 3)]
    snacks = [_meal(snack, snack=True) for snack in _list(row.get("snacks", []), 12)]
    snack_ids = [snack["id"] for snack in snacks if "id" in snack]
    if len(snack_ids) != len(set(snack_ids)):
        raise ValueError(INVALID)
    checks = [_id(entry) for entry in _list(row.get("checks", []), LIMITS["habit"])]
    if len(meals) != 3 or len(foods) != 3 or len(checks) != len(set(checks)):
        raise ValueError(INVALID)
    if any(state != 1 and (food["at"] or food["menu"] or food.get("nutrition")) for state, food in zip(meals, foods)):
        raise ValueError("메뉴를 입력한 끼니를 선택하세요.")
    temperature = row.get("temperature")
    if temperature is not None and (
        type(temperature) not in (int, float)
        or not -100 <= temperature <= 70
        or temperature != round(temperature, 1)
    ):
        raise ValueError(INVALID)
    return dict(
        bed=bed, wake=wake, night=night, doses=doses, quality=_integer(row.get("quality", 0), 0, 5),
        meals=meals, foods=foods, snacks=snacks, water=_integer(row.get("water", 0), 0, 99),
        weather=_choice(row.get("weather", ""), ("", "sun", "partly", "cloud", "rain", "storm", "snow", "fog", "wind")),
        temperature=temperature,
        mood=_integer(row.get("mood", 0), 0, 5), checks=checks,
        alcohol=_choice(row.get("alcohol", ""), ("", "yes", "no")),
        readings=[_reading(v) for v in _list(row.get("readings", []), 256)],
        **_reflection(row.get("reflection")),
        **({"gratitude": gratitude} if any(gratitude) else {}), **({"energy": energy} if energy else {}),
        oneLine=one_line,
        note=_text(row.get("note", ""), 600, lines=True),
        win=_text(row.get("win", ""), 320, lines=True),
        tomorrow=_text(row.get("tomorrow", ""), 320, lines=True),
    )


def _book(row):
    total = _integer(row.get("total", 0))
    page = _integer(row.get("page", 0))
    state = _choice(row.get("state"), ("reading", "later", "finished"))
    if (total and page > total) or (state == "later" and page):
        raise ValueError("읽은 쪽수를 확인하세요.")
    if state == "finished" and total and page != total:
        raise ValueError("읽은 쪽수를 확인하세요.")
    log = row.get("log", {})
    if not isinstance(log, dict) or len(log) > LIMITS["day"]:
        raise ValueError(INVALID)
    log = {_day(d): _integer(amount, 1) for d, amount in log.items()}
    if sum(log.values()) > page:
        raise ValueError(INVALID)
    return dict(
        title=_text(row.get("title"), 140, required=True), author=_text(row.get("author", ""), 80),
        page=page, total=total, state=state, color=_choice(row.get("color", "sky"), COLORS),
        pinned=_flag(row.get("pinned", False)) and state == "reading",
        finished=_day(row.get("finished")) if state == "finished" else "",
        updated=_day(row.get("updated")), log=log,
    )


def _quote(row):
    return dict(book=_id(row.get("book")), text=_text(row.get("text"), 1500, required=True, lines=True),
                page=_integer(row.get("page", 0)), star=_flag(row.get("star", False)), day=_day(row.get("day")))


def _memo(row):
    updated = _text(row.get("updated"), 32, required=True)
    stamp = datetime.fromisoformat(updated)
    if stamp.replace(tzinfo=KST).isoformat(timespec="microseconds") != updated:
        raise ValueError(INVALID)
    return dict(
        text=_text(row.get("text"), 2000, required=True, lines=True),
        color=_choice(row.get("color", "lemon"), COLORS),
        pinned=_flag(row.get("pinned", True)),
        updated=updated,
    )


def _memos(db, params):
    # Keep notes out of home widgets, date changes and unrelated planner reads.
    def normalized(value):
        return unicodedata.normalize("NFKC", value).casefold()

    preview = _flag(params.get("preview", False))
    limit = 3 if preview else 12
    page = _integer(params.get("page", 1), 1, LIMITS["memo"])
    query = normalized(_text(params.get("query", ""), 100))
    notes = [m for m in _items(db, "memo") if (not preview or m["pinned"])
             and (not query or query in normalized(m["text"]))]
    notes.sort(key=lambda m: (m["pinned"], m["updated"], m["id"]), reverse=True)
    pages = max(1, (len(notes) + limit - 1) // limit)
    page = min(page, pages)
    return dict(items=notes[(page - 1) * limit:page * limit], total=len(notes), page=page, pages=pages)


CLEAN = {"memo": _memo, "goal": _goal, "habit": _habit, "day": _daily, "book": _book, "quote": _quote, "block": _block, "medicine": _medicine}


def _validate(kind, row):
    if not isinstance(row, dict):
        raise ValueError(INVALID)
    ident = (_day if kind == "day" else _id)(row.get("id"))
    return dict(id=ident, **CLEAN[kind](row))


def _items(db, kind, *, parent="", start=None, end=None, limit=None):
    sql = "SELECT data FROM planner_items WHERE kind=?"
    args = [kind]
    if parent:
        sql += " AND parent=?"
        args.append(parent)
    if start and end:
        sql += " AND id BETWEEN ? AND ?"
        args.extend([start, end])
    sql += " ORDER BY rowid DESC"
    if limit:
        sql += " LIMIT ?"
        args.append(limit)
    for row in db.execute(sql, args):
        yield json.loads(row[0])


def export_records(store):
    return {kind: list(_items(store.db, kind)) for kind in LIMITS}


def validate_records(records):
    if not isinstance(records, dict) or not (set(LIMITS) - {"medicine", "memo"} <= set(records) <= set(LIMITS)):
        raise ValueError(INVALID)
    result = {}
    ids = {}
    for kind, limit in LIMITS.items():
        if kind not in records:
            continue
        rows = [_validate(kind, row) for row in _list(records[kind], limit)]
        ids[kind] = {row["id"] for row in rows}
        if (len(ids[kind]) != len(rows) or (kind != "memo" and sum(row.get("pinned", False) for row in rows) > 1)
                or any(row.get("archived") and row.get("pinned") for row in rows)):
            raise ValueError(INVALID)
        result[kind] = rows
    if any(q["book"] not in ids["book"] for q in result["quote"]):
        raise ValueError(INVALID)
    if any(not ids["habit"].issuperset(row["checks"]) for row in result["day"]):
        raise ValueError(INVALID)
    return result


def _put(db, kind, item):
    parent = item["day"] if kind == "block" else item.get("book", "")
    db.execute("""
        INSERT INTO planner_items(kind,id,parent,data) VALUES(?,?,?,?)
        ON CONFLICT(kind,id) DO UPDATE SET parent=excluded.parent,data=excluded.data
    """, (kind, item["id"], parent, json.dumps(item, ensure_ascii=False, separators=(",", ":"))))


def restore_records(store, records, *, study_only=False):
    # Within the same transaction as grades, calendars and focus history.
    checked = validate_records(records)
    # A missing collection belongs to an older version. Only an explicit
    # empty collection may clear records already stored on this device.
    preserve = []
    if "medicine" not in checked:
        checked["medicine"] = list(_items(store.db, "medicine"))
        preserve.extend(("night", "doses", "alcohol", "readings"))
    if "memo" not in checked:
        checked["memo"] = list(_items(store.db, "memo"))
        preserve.append("oneLine")
    if preserve and not study_only:
        days = {item["id"]: item for item in checked["day"]}
        for row in _items(store.db, "day"):
            keep = {key: row[key] for key in preserve if row.get(key)}
            if keep:
                entry = days.setdefault(row["id"], dict(id=row["id"], **_daily({})))
                entry.update(keep)
        checked["day"] = list(days.values())
    if study_only:
        checked = {k: checked[k] for k in ("goal", "book", "quote", "block", "memo")}
        store.db.executemany("DELETE FROM planner_items WHERE kind=?", [(k,) for k in checked])
    else:
        store.db.execute("DELETE FROM planner_items")
    for kind, items in checked.items():
        for item in reversed(items):
            _put(store.db, kind, item)
    store.db.execute("DELETE FROM planner_book_covers WHERE book NOT IN (SELECT id FROM planner_items WHERE kind='book')")
    _bump(store)


def _get(db, kind, ident):
    item = db.execute("SELECT data FROM planner_items WHERE kind=? AND id=?", (kind, ident)).fetchone()
    if not item:
        raise ValueError(STALE)
    return json.loads(item[0])


def _bump(store):
    store.set_meta("planner_revision", uuid.uuid4().hex, _commit=False)


def context(store):
    # A detached form must never save into a different account after login.
    if not hasattr(store, "_planner_context"):
        store._planner_context = uuid.uuid4().hex
    return store._planner_context


def _rev(store):
    return context(store) + store.get_meta("planner_revision", "")


def _read_progress(before, item, today):
    # Existing pages at registration are a baseline. Corrections roll back the
    # latest increments so moving a bookmark twice cannot duplicate pages.
    log = dict(before.get("log", {}))
    difference = _integer(item.get("page", 0)) - before.get("page", item.get("page", 0))
    if difference > 0:
        log[today] = log.get(today, 0) + difference
    elif difference < 0:
        for day in sorted(log, reverse=True):
            consumed = min(log[day], -difference)
            log[day] -= consumed
            difference += consumed
            if not log[day]:
                del log[day]
            if not difference:
                break
    return log


def _save(db, kind, raw, today):
    if not isinstance(raw, dict):
        raise ValueError(INVALID)
    item = dict(raw)
    if kind == "day":
        ident = _day(item.get("id"))
        if ident > today:
            raise ValueError("오늘과 지난 날짜만 기록 가능")
        old = db.execute("SELECT data FROM planner_items WHERE kind='day' AND id=?", (ident,)).fetchone()
        before = json.loads(old[0]) if old else {}
    elif item.get("id") is None:
        ident, before = uuid.uuid4().hex, {}
    else:
        ident = _id(item["id"])
        before = _get(db, kind, ident)
    if not before and db.execute("SELECT count(*) FROM planner_items WHERE kind=?", (kind,)).fetchone()[0] >= LIMITS[kind]:
        raise ValueError("더 이상 기록을 추가할 수 없습니다.")
    item = {**before, **item, "id": ident}
    if kind == "memo":
        item["updated"] = datetime.now(KST).isoformat(timespec="microseconds")
    elif kind == "book":
        item["updated"] = today
        if item.get("state") == "finished":
            item["finished"] = before.get("finished") or today
            if item.get("total"):
                item["page"] = item["total"]
        else:
            item["finished"] = ""
        item["log"] = _read_progress(before, item, today)
    elif kind == "quote":
        item["day"] = before.get("day") or today
        book = _get(db, "book", _id(item.get("book")))
        if before and before["book"] != item["book"]:
            raise ValueError(INVALID)
        if book["total"] and _integer(item.get("page", 0)) > book["total"] and item.get("page") != before.get("page"):
            raise ValueError("전체 쪽수를 초과했습니다.")
        if not before:
            count = db.execute("SELECT COUNT(*) FROM planner_items WHERE kind='quote' AND parent=?", (item["book"],))
            if count.fetchone()[0] >= 500:
                raise ValueError("구절은 한 권당 최대 500개입니다.")
    elif kind == "goal" and item.get("archived"):
        item["pinned"] = False
    item = _validate(kind, item)
    if kind == "medicine":
        # Allow delayed polling, but never ring for a time before setup or resume.
        changed = any(item[key] != before.get(key) for key in ("times", "start", "until", "paused"))
        item["active_from"] = _active_minute() if changed else before.get("active_from", 0)
    if kind == "day":
        for key, slot in set(_dose_keys(item["doses"])) - set(_dose_keys(before.get("doses", []))):
            med = _get(db, "medicine", key)
            if (slot not in med["times"] or ident < med["start"]
                    or med["until"] and ident > med["until"]):
                raise ValueError("해당 날짜에 복용 일정 없음")
        for check in set(item["checks"]) - set(before.get("checks", [])):
            habit = _get(db, "habit", check)
            if habit["archived"] or ident < habit["start"] or date.fromisoformat(ident).weekday() not in habit["weekdays"]:
                raise ValueError("이 날짜에는 예정된 습관이 아닙니다.")
        if item == dict(id=ident, **_daily({})):
            if before:
                from .cloud_deletions import record
                record(db, "planner.day", ident)
            db.execute("DELETE FROM planner_items WHERE kind='day' AND id=?", (ident,))
            return ident
    elif kind == "block":
        if item["done"] and item["day"] > today:
            raise ValueError("미래 날짜는 입력할 수 없습니다.")
    if kind == "book" and "coverPhoto" in raw:
        if raw["coverPhoto"] is None:
            db.execute("DELETE FROM planner_book_covers WHERE book=?", (ident,))
        else:
            from .study_photos import _decode
            picture = _decode(raw["coverPhoto"])
            db.execute("""INSERT INTO planner_book_covers(book,stamp,picture) VALUES(?,?,?)
                          ON CONFLICT(book) DO UPDATE SET stamp=excluded.stamp,picture=excluded.picture""",
                       (ident, uuid.uuid4().hex, picture))
    if kind in ("book", "goal") and item.get("pinned"):
        for other in list(_items(db, kind)):
            if other["id"] != ident and other.get("pinned"):
                _put(db, kind, {**other, "pinned": False})
    _put(db, kind, item)
    return ident


def _delete(db, kind, ident):
    _get(db, kind, _day(ident) if kind == "day" else _id(ident))
    if kind == "book":
        db.execute("DELETE FROM planner_book_covers WHERE book=?", (ident,))
        db.execute("DELETE FROM planner_items WHERE kind='quote' AND parent=?", (ident,))
    elif kind == "habit":
        for daily in list(_items(db, "day")):
            if ident in daily["checks"]:
                daily["checks"].remove(ident)
                _put(db, "day", daily)
    db.execute("DELETE FROM planner_items WHERE kind=? AND id=?", (kind, ident))


def _focus_days(store):
    # The focus clock appends the calendar day to the session UUID at midnight.
    # Count only the first part as a start; credit seconds to each actual day.
    return store.focus_summary("""
        WITH parts AS (
            SELECT id,day,seconds,
                   CASE WHEN length(id)=42 AND substr(id,33)=day THEN substr(id,1,32) ELSE id END session
            FROM focus_sessions WHERE seconds>0
        ), ranked AS (
            SELECT *,row_number() OVER (PARTITION BY session ORDER BY day) part FROM parts
        )
        SELECT r.day, SUM(r.seconds) seconds, SUM(CASE WHEN a.review=1 THEN r.seconds ELSE 0 END) review,
               SUM(CASE WHEN part=1 THEN 1 ELSE 0 END) sessions
        FROM ranked r LEFT JOIN focus_activities a ON a.id=r.id GROUP BY r.day ORDER BY r.day
    """)


def _subjects(db, start, end):
    rows = db.execute("""
        SELECT COALESCE(a.title,'') title, SUM(f.seconds) seconds
        FROM focus_sessions f LEFT JOIN focus_activities a ON a.id=f.id
        WHERE f.seconds>0 AND f.day BETWEEN ? AND ?
        GROUP BY COALESCE(a.title,'') ORDER BY seconds DESC,title
    """, (start, end))
    return [dict(r) for r in rows]


def _progress(goal, totals, today):
    metric = goal["metric"]
    if metric == "count":
        return goal["count"]
    if metric == "steps":
        return sum(s["done"] for s in goal["steps"])
    end = min(today, goal["end"])
    start = goal["start"]
    if start > end:
        return 0
    values = (d for key, d in totals.items() if start <= key <= end)
    if metric == "studyDays":
        return sum(d.get("seconds", 0) >= 600 for d in values)
    if metric in ("focus", "review"):
        key = "seconds" if metric == "focus" else "review"
        return sum(d.get(key, 0) for d in values) // 60
    return sum(d.get(metric, 0) for d in values)


def _shelf(db, totals):
    books = []
    counts = {r[0]: r[1] for r in db.execute(
        "SELECT parent, count(*) FROM planner_items WHERE kind='quote' GROUP BY parent")}
    covers = dict(db.execute("SELECT book, stamp FROM planner_book_covers"))
    for book in _items(db, "book"):
        if book["id"] in covers:
            book["cover"] = covers[book["id"]]
        for day, pages in book.pop("log").items():
            totals.setdefault(day, {}).setdefault("pages", 0)
            totals[day]["pages"] += pages
        if book["finished"]:
            day = book["finished"]
            totals.setdefault(day, {}).setdefault("books", 0)
            totals[day]["books"] += 1
        books.append({**book, "quotes": counts.get(book["id"], 0)})
    books.sort(key=lambda b: not b["pinned"])
    current = next((b for b in books if b["state"] == "reading"), None)
    favorite = None
    if current and current["quotes"]:
        for quote in _items(db, "quote", parent=current["id"]):
            if not favorite or quote["star"]:
                favorite = quote
            if quote["star"]:
                break
    return books, favorite


def _schedule(db, selected, today):
    # Block parents are ISO dates, so a week spanning a month or a year is
    # returned in a single indexed range scan. Older checklists stay on disk.
    start = selected - timedelta(days=selected.weekday())
    end = start + timedelta(days=6)
    blocks = [json.loads(r[0]) for r in db.execute("""
        SELECT data FROM planner_items WHERE kind='block' AND parent BETWEEN ? AND ? ORDER BY parent, rowid
    """, ((start - timedelta(days=7)).isoformat(), end.isoformat()))]
    before = min(selected.isoformat(), today)
    missed = []
    exams = []
    subjects = []
    # Avoid relying on SQLite JSON extensions in older SQLCipher deployments.
    for item, in db.execute("""
        SELECT data FROM planner_items WHERE kind='block' AND parent<? ORDER BY parent DESC, rowid
    """, (before,)):
        block = json.loads(item)
        if not block["done"]:
            missed.append(block)
            if len(missed) == 20:
                break
    for item, in db.execute("""
        SELECT data FROM planner_items WHERE kind='block' AND parent>=? ORDER BY parent, rowid
    """, (today,)):
        block = json.loads(item)
        if block["category"] == "exam" and not block["done"]:
            exams.append(block)
            if len(exams) == 12:
                break
    for row in _items(db, "block", limit=80):
        if row["subject"] and row["subject"] not in subjects:
            subjects.append(row["subject"])
    return dict(blocks=blocks, upcomingExams=exams, backlog=missed, recentSubjects=subjects)


def _minute_of_day(clock):
    hours, minutes = map(int, clock.split(":"))
    return hours * 60 + minutes


def _schedule_batch(db, rows, today, *, skip_existing=False):
    # One transaction for a week template or a set of spaced reviews.
    batch = _list(rows, 100)
    if not batch or any(not isinstance(row, dict) or row.get("id") for row in batch):
        raise ValueError(INVALID)
    created = []
    for row in batch:
        block = _block(row)
        if block["done"]:
            raise ValueError(INVALID)
        existing = list(_items(db, "block", parent=block["day"]))
        if any(all(b.get(k) == block.get(k) for k in ("category", "title", "subject", "at", "project"))
               for b in existing):
            continue
        # Weekly review cannot see the next week's full schedule. Check it in
        # the same transaction, including plans just created in this batch.
        if skip_existing and block["at"] and block["duration"]:
            start = _minute_of_day(block["at"])
            for other in existing:
                if other.get("at") and other.get("duration", 0) > 0:
                    other_start = _minute_of_day(other["at"])
                    if start < other_start + other["duration"] and other_start < start + block["duration"]:
                        raise ValueError("기존 계획과 시간이 겹칩니다.")
        created.append(_save(db, "block", block, today))
    if not created and not skip_existing:
        raise ValueError("같은 계획이 이미 등록돼 있습니다.")
    return created


def _board(db, day):
    # Read only on demand. The home page still loads its compact two-week list.
    first = date.fromisoformat(day).replace(day=1)
    last = first.replace(day=calendar.monthrange(first.year, first.month)[1])
    start = (first - timedelta(days=first.weekday())).isoformat()
    end = (last + timedelta(days=6-last.weekday())).isoformat()
    rows = [json.loads(r[0]) for r in db.execute("""
        SELECT data FROM planner_items WHERE kind='block' AND parent BETWEEN ? AND ?
        ORDER BY parent, rowid LIMIT 2001
    """, (start, end))]
    if len(rows) > 2000:
        raise ValueError("계획이 너무 많습니다. 주간 계획에서 확인하세요.")
    folders = {}
    for raw, in db.execute("""
        SELECT data FROM planner_items WHERE kind='block' AND instr(data, '"project":') > 0
        ORDER BY rowid DESC
    """):
        item = json.loads(raw)
        if item.get("project"):
            folders.setdefault(item["project"], item["color"])
    return {"blocks": rows, "projects": [{"name": k, "color": v} for k, v in folders.items()]}


def _read(store, day):
    today = today_key()
    selected = date.fromisoformat(_day(day))
    month_start = selected.replace(day=1)
    month_end = min(selected.replace(day=calendar.monthrange(selected.year, selected.month)[1]).isoformat(), today)
    # Keep the calendar year stable while a user inspects earlier months.
    since = min(selected.replace(month=1, day=1) - timedelta(days=31),
                selected - timedelta(weeks=40)).isoformat()
    year_end = min(today, (selected.replace(month=12, day=31) + timedelta(days=6)).isoformat())
    db = store.db
    totals = {r["day"]: dict(seconds=r["seconds"], review=r["review"], sessions=r["sessions"])
              for r in _focus_days(store)}
    for row in db.execute("SELECT day, seconds FROM focus_rest WHERE day BETWEEN ? AND ?", (since, year_end)):
        totals.setdefault(row["day"], {})["rest"] = row["seconds"]
    books, favorite = _shelf(db, totals)
    goals = list(_items(db, "goal"))
    for goal in goals:
        goal["value"] = _progress(goal, totals, today)
    goals.sort(key=lambda g: (not g["pinned"], g["end"]))
    journal_start = (month_start - timedelta(days=31)).isoformat()
    journal_end = min(today, max(month_end, (selected + timedelta(days=6-selected.weekday())).isoformat()))
    journal = {row["id"]: dict(id=row["id"], **_daily(row))
               for row in _items(db, "day", start=journal_start, end=journal_end)}
    by_month = _subjects(db, month_start.isoformat(), month_end)
    selected_subjects = _subjects(db, day, day)
    return dict(
        day=day, today=today, rev=_rev(store), goals=goals, habits=list(_items(db, "habit")),
        books=books, favorite=favorite, journal=journal, medicines=list(_items(db, "medicine")),
        days={key: row for key, row in totals.items() if since <= key <= year_end},
        focusIntervals=focus_timeline.for_day(db, day),
        subjects=by_month, daySubjects=selected_subjects, **_schedule(db, selected, today),
    )


def _after_change(store, p, day, today, kind, ident, *, origin=None, created=None, deleting=False):
    # Older clients expect a complete snapshot. Crossing midnight also changes
    # date boundaries, goal progress, and the set of visible days.
    changes = {"changed": ident}
    if created is not None:
        changes["created"] = created
    if p.get("partial") != "planner-v1" or p.get("today") != today:
        return {**_read(store, day), **changes}

    db = store.db
    fields = {}
    if kind == "day" and ident == day:
        # Return the canonical rows, including null for an emptied check-in.
        # A wake-up may also have cleared the previous evening's entry.
        rows = {}
        for key in dict.fromkeys((day, origin or day)):
            row = next(_items(db, "day", start=key, end=key), None)
            rows[key] = dict(id=key, **_daily(row)) if row else None
        changes["journalRows"] = rows
    elif kind == "block":
        fields = _schedule(db, date.fromisoformat(day), today)
    elif kind == "medicine":
        fields["medicines"] = list(_items(db, kind))
    elif kind == "habit" and not deleting:
        fields["habits"] = list(_items(db, kind))
    elif kind != "memo":
        # Deleting habits changes historical checks. Reading logs, goals and
        # quotes may affect aggregates outside the selected month.
        return {**_read(store, day), **changes}
    return dict(partial="planner-v1", day=day, today=today, rev=_rev(store), fields=fields, **changes)


def dispatch(store, method, p):
    today = today_key()
    day = _day(p.get("day", today))
    if method == "planner.read":
        return _read(store, day)
    if method == "planner.cover":
        from .study_photos import _url
        if p.get("context") != context(store):
            raise ValueError(STALE)
        ident = _id(p.get("book"))
        _get(store.db, "book", ident)
        row = store.db.execute("SELECT picture FROM planner_book_covers WHERE book=? AND stamp=?",
                               (ident, _id(p.get("stamp")))).fetchone()
        if not row:
            raise ValueError(STALE)
        return _url(row[0])
    if p.get("rev") != _rev(store):
        raise ValueError(STALE)
    if method == "planner.board":
        return _board(store.db, day)
    if method == "planner.memos":
        return _memos(store.db, p)
    if method == "planner.quotes":
        ident = _id(p.get("book"))
        _get(store.db, "book", ident)
        return list(_items(store.db, "quote", parent=ident))
    if method == "planner.wake":
        # Move only the pending bedtime, never the rest of yesterday's entry.
        origin = _day(p.get("origin"))
        wake = _clock(p.get("wake"))
        if day > today or (date.fromisoformat(day) - date.fromisoformat(origin)).days not in (0, 1):
            raise ValueError(SLEEP_ERROR)
        with store.db:
            start = _get(store.db, "day", origin)
            bed = start.get("night", "")
            previous = origin != day
            partial = previous and not bed and start.get("bed") and not start.get("wake")
            if partial:
                bed = start["bed"]
            if not bed or (bed > wake) != previous or bed == wake:
                raise ValueError(SLEEP_ERROR)
            now = next(_items(store.db, "day", start=day, end=day), {})
            if now.get("bed") or now.get("wake"):
                raise ValueError("수면 기록이 이미 있습니다.")
            _save(store.db, "day", {"id": origin, "bed" if partial else "night": ""}, today)
            _save(store.db, "day", {"id": day, "bed": bed, "wake": wake}, today)
            _bump(store)
            return _after_change(store, p, day, today, "day", day, origin=origin)
    if method == "planner.review":
        return _review(store, day, p, today)
    if method == "planner.schedule":
        with store.db:
            created = _schedule_batch(store.db, p.get("items"), today)
            _bump(store)
            return _after_change(store, p, day, today, "block", created[0], created=created)
    kind = _choice(p.get("kind"), LIMITS)
    with store.db:
        if method == "planner.save":
            ident = _save(store.db, kind, p.get("item"), today)
        elif method == "planner.delete":
            ident = p.get("id")
            from .cloud_deletions import record
            if kind == "book":
                for row in store.db.execute("SELECT id FROM planner_items WHERE kind='quote' AND parent=?", (ident,)):
                    record(store.db, "planner.quote", row[0])
            _delete(store.db, kind, ident)
            record(store.db, "planner." + kind, ident)
        else:
            raise ValueError(INVALID)
        _bump(store)
        return _after_change(store, p, day, today, kind, ident, deleting=method == "planner.delete")
