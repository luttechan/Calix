"""Local mock tests. Attempts, saved timetables and a resumable timer share one database.

Only measured exam intervals count for study. Breaks, skipped periods and manual scores do not.
"""
from __future__ import annotations

import json
import math
import re
import time
import uuid

from . import planner

INVALID = "시험 정보를 확인하세요."
STALE = "시험 기록이 바뀌었습니다. 다시 불러오세요."
LIMITS = {"active": 1, "plan": 150, "record": 30000}
CALLS = ("", "korean", "math", "english", "history", "first", "second", "language", "social", "science", "career")
RULES = ("sum", "mean", "band", "separate", "rating", "cambridge")
METHODS = ("scale", "equal", "points", "manual")
MINUTE = 60_000
DAY = 1440 * MINUTE
LAST = 7258118399999
PAGE = 6


def _now():
    return time.time_ns() // 1000000


def _require(ok):
    if not ok:
        raise ValueError(INVALID)


def _text(value, limit=90, *, empty=False, lines=False):
    _require(isinstance(value, str) and len(value) <= limit and (empty or value.strip()))
    _require(all((ord(c) >= 32 or lines and c == "\n") and not 0xd800 <= ord(c) <= 0xdfff for c in value))
    return value.strip()


def _int(value, high, low=0):
    _require(type(value) is int and low <= value <= high)
    return value


def _number(value, maximum, minimum=0):
    _require(type(value) in (float, int) and minimum <= value <= maximum and math.isfinite(value))
    _require(round(value, 3) == value)
    return value


def _choice(value, valid):
    _require(isinstance(value, str) and value in valid)
    return value


def _id(value):
    _require(isinstance(value, str) and re.fullmatch("[a-f0-9]{32}", value))
    return value


def _object(obj):
    _require(isinstance(obj, dict))
    return obj


def _list(rows, limit):
    _require(isinstance(rows, list) and len(rows) <= limit)
    return rows


def _stage(obj):
    _object(obj)
    sound = obj.get("sound", "auto")
    _require(isinstance(sound, str) and re.fullmatch(r"auto|bell|silent|slot(?:10|[1-9])", sound))
    return dict(name=_text(obj.get("name"), 48), minutes=_int(obj.get("minutes"), 720, 1),
                rest=_int(obj.get("rest", 0), 240), prep=_int(obj.get("prep", 0), 120),
                call=_choice(obj.get("call", ""), CALLS), sound=sound)


def _field(obj):
    _object(obj)
    full = _number(obj.get("full"), 10000, 0.1)
    return dict(name=_text(obj.get("name"), 48), full=full, count=_int(obj.get("count"), 500),
                method=_choice(obj.get("method"), METHODS), cut=_number(obj.get("cut", 0), full))


def paper(obj):
    _object(obj)
    code = obj.get("code")
    _require(isinstance(code, str) and re.fullmatch("[a-z0-9-]{1,55}", code))
    stages = [_stage(v) for v in _list(obj.get("stages"), 20)]
    fields = [_field(v) for v in _list(obj.get("fields"), 24)]
    _require(stages and fields)
    intro = _int(obj.get("intro", 0), 120)
    _require(not intro or code.startswith("csat-"))
    _require(code.startswith("csat-") or not any(s["call"] for s in stages))
    value = dict(code=code, title=_text(obj.get("title")), intro=intro, stages=stages, fields=fields,
                 rule=_choice(obj.get("rule"), RULES), target=_number(obj.get("target", 0), 100000))
    if sum(t[1] for t in intervals(value)) > DAY:
        raise ValueError("시험과 휴식 시간의 합은 최대 24시간입니다.")
    _require(sum(f["count"] for f in fields) <= 2000)
    return value


def intervals(plan):
    """Same ordering as practiceTime.ts. No break after the last paper."""
    if plan["intro"]:
        yield "intro", plan["intro"] * MINUTE
    for i, stage in enumerate(plan["stages"]):
        yield "exam", stage["minutes"] * MINUTE
        if i + 1 < len(plan["stages"]):
            for key in ("rest", "prep"):
                if stage[key]:
                    yield key, stage[key] * MINUTE


def total(plan):
    return sum(d for _, d in intervals(plan))


def _work(plan, offset):
    done = 0
    for phase, duration in intervals(plan):
        if phase == "exam":
            done += min(duration, offset)
        offset -= duration
        if offset <= 0:
            break
    return done


def elapsed(run, now):
    delta = max(0, now - run["since"]) if run["since"] else 0
    return min(run["offset"] + delta, total(run["paper"]))


def _grade(obj, field):
    _object(obj)
    value = obj.get("value")
    hits = obj.get("hits")
    count = field["count"]
    if value is not None:
        _number(value, field["full"])
    if hits is not None:
        _int(hits, count)
    result = dict(value=value, hits=hits)
    for k in ("answers", "key", "weights"):
        text = obj.get(k, "")
        _require(isinstance(text, str) and len(text) <= count * 12 + 150)
        text = text.replace("\t", " ").replace("\r\n", "\n").replace("\r", "\n")
        result[k] = _text(text, count * 12 + 150, empty=True, lines=True)
    return result


def _assessment(obj, plan):
    _object(obj)
    marks = _list(obj.get("marks", []), len(plan["fields"]))
    _require(len(marks) in (0, len(plan["fields"])))
    overall = obj.get("overall")
    if overall is not None:
        fields = [f["full"] for f in plan["fields"]]
        _number(overall, round(math.fsum(fields), 3) if plan["rule"] == "sum" else max(fields))
    return dict(stars=_int(obj.get("stars", 0), 5), note=_text(obj.get("note", ""), 2500, empty=True, lines=True),
                overall=overall, rating=_text(obj.get("rating", ""), 32, empty=True),
                marks=[_grade(v, f) for v, f in zip(marks, plan["fields"])])


def _validated(kind, row):
    _object(row)
    plan = paper(row.get("paper"))
    result = dict(id=_id(row.get("id")), rev=_id(row.get("rev")), paper=plan, stamp=_int(row.get("stamp"), LAST, 1))
    if kind != "plan":
        result["label"] = _text(row.get("label", ""), 90, empty=True)
    if kind == "active":
        result["offset"] = _int(row.get("offset"), total(plan))
        result["omitted"] = _int(row.get("omitted"), _work(plan, result["offset"]))
        result["since"] = _int(row.get("since"), LAST)
        if "study_site" in row:
            from .star_catalog import SITES

            _require(isinstance(row["study_site"], str) and row["study_site"] in SITES)
            result["study_site"] = row["study_site"]
    if kind == "record":
        result["spent"] = _int(row.get("spent", 0), DAY)
        result["assessment"] = _assessment(row.get("assessment", {}), plan)
    return result


def _get(db, kind, ident=None):
    if ident is None:
        row = db.execute("SELECT data FROM practice_items WHERE kind=? LIMIT 1", (kind,)).fetchone()
    else:
        row = db.execute("SELECT data FROM practice_items WHERE kind=? AND id=?", (kind, ident)).fetchone()
    return json.loads(row["data"]) if row else None


def _current(db, kind, p):
    item = _get(db, kind, _id(p.get("id")))
    if not item or item["rev"] != p.get("rev"):
        raise ValueError(STALE)
    return item


def _read(db, kind, page, code=""):
    where = "kind=?"
    parameters = [kind]
    if code:
        _require(isinstance(code, str) and re.fullmatch("[a-z0-9-]{1,55}", code))
        where += " AND code=?"
        parameters.append(code)
    count = db.execute("SELECT count(*) AS n FROM practice_items WHERE " + where, parameters).fetchone()["n"]
    pages = max(1, (count + PAGE - 1) // PAGE)
    index = min(_int(page, LIMITS[kind], 1), pages)
    rows = db.execute("SELECT data FROM practice_items WHERE " + where +
                      " ORDER BY stamp DESC,id LIMIT ? OFFSET ?", (*parameters, PAGE, (index - 1) * PAGE))
    return dict(items=[json.loads(r["data"]) for r in rows], count=count, pages=pages, page=index)


def _put(db, kind, item):
    ident = item.get("id")
    if not ident:
        if db.execute("SELECT COUNT(*) AS n FROM practice_items WHERE kind=?", (kind,)).fetchone()["n"] >= LIMITS[kind]:
            raise ValueError("시험 기록 저장 한도 초과")
        ident = uuid.uuid4().hex
    value = _validated(kind, dict(item, id=ident, rev=uuid.uuid4().hex))
    _write(db, kind, value)
    return value


def _write(db, kind, item):
    db.execute("INSERT OR REPLACE INTO practice_items (kind,id,stamp,code,data) VALUES(?,?,?,?,?)",
               (kind, item["id"], item["stamp"], item["paper"]["code"],
                json.dumps(item, ensure_ascii=False, separators=(",", ":"))))


def _remove(db, kind, ident):
    db.execute("DELETE FROM practice_items WHERE kind=? AND id=?", (kind, ident))


def _credit(db, run, stop):
    """Move the active attempt's checkpoint in the same transaction as the ledger."""
    if not run["since"] or stop <= run["offset"]:
        return
    from datetime import datetime, timedelta
    from .models import KST
    from .focus import split_clock_interval
    from . import focus_timeline

    start = run["offset"]
    cursor = 0
    title = "실전 모의고사 / " + run["paper"]["title"]
    # Include fractions earned before a pause, even across midnight.
    carry = (_work(run["paper"], start) - run["omitted"]) % 1000
    epoch = datetime.fromtimestamp(run["since"] // 1000, KST) + timedelta(milliseconds=run["since"] % 1000)
    for kind, duration in intervals(run["paper"]):
        left, right = max(cursor, start), min(stop, cursor + duration)
        cursor += duration
        if kind != "exam" or right <= left:
            continue
        a, b = (epoch + timedelta(milliseconds=n - start) for n in (left, right))
        for day, micros in split_clock_interval(a, b):
            seconds, carry = divmod(carry + micros // 1000, 1000)
            if not seconds:
                continue
            ident = run["id"] + day
            db.execute("""INSERT INTO focus_sessions(id,day,seconds) VALUES(?,?,?)
                          ON CONFLICT(id) DO UPDATE SET seconds=focus_sessions.seconds+excluded.seconds""",
                       (ident, day, seconds))
            focus_timeline.record(db, ident, day, b, seconds, carry * 1000)
            if db.execute("INSERT OR IGNORE INTO focus_activities VALUES(?,?,0)", (ident, title)).rowcount:
                from .semester_archive import tag_session

                tag_session(db, ident)


def checkpoint(store):
    """Publish time for planner, backup and rewards without invalidating timer controls."""
    if not has_active(store):
        return
    db = store.db
    with db:
        db.execute("BEGIN IMMEDIATE")
        run = _get(db, "active")
        if not run or not run["since"]:
            return
        now = _now()
        offset = elapsed(run, now)
        if offset <= run["offset"]:
            return
        _credit(db, run, offset)
        run.update(offset=offset, since=now)
        _write(db, "active", run)


def _finish(db, run, offset):
    result = _put(db, "record", dict(stamp=run["stamp"], paper=run["paper"], label=run["label"],
                                     spent=_work(run["paper"], offset)-run["omitted"]))
    _remove(db, "active", run["id"])
    return dict(active=None, finished=result)


def _control(db, p, now):
    run = _current(db, "active", p)
    action = _choice(p.get("action"), ("pause", "resume", "next", "finish", "complete"))
    plan = run["paper"]
    offset = elapsed(run, now)
    _credit(db, run, offset)
    if offset == total(plan) or action == "finish":
        return _finish(db, run, offset)
    if action == "complete":
        # A client clock can reach zero a fraction of a second early.
        if run["since"] and offset > run["offset"]:
            run.update(offset=offset, since=now)
            _write(db, "active", run)
        return dict(active=run)
    if action == "next":
        end = 0
        for index, (kind, duration) in enumerate(intervals(plan)):
            end += duration
            if offset < end:
                # The boundary may have passed while the button was being pressed.
                if _int(p.get("index"), 60) == index:
                    if kind == "exam":
                        run["omitted"] += end - offset
                    offset = end
                break
        if offset == total(plan):
            return _finish(db, run, offset)
    running = action == "resume" or action == "next" and run["since"]
    run.update(offset=offset, since=now if running else 0)
    return dict(active=_put(db, "active", run))


def study_site(store):
    run = _get(store.db, "active")
    return run.get("study_site") if run else None


def has_active(store):
    return bool(store.db.execute("SELECT 1 FROM practice_items WHERE kind='active' LIMIT 1").fetchone())


def remaining_ms(store):
    run = _get(store.db, "active")
    if not run or not run["since"]:
        return 0
    return total(run["paper"]) - elapsed(run, _now())


def counting(store):
    return remaining_ms(store) > 0


def dispatch(store, method, p, *, study_site=None):
    if p.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    db = store.db
    now = _now()
    if method == "practice.audioKey":
        # Browser file slots stay on this computer, isolated between Calix profiles.
        key = store.get_meta("practice_sound_profile")
        if not key:
            key = uuid.uuid4().hex
            store.set_meta("practice_sound_profile", key)
        return _id(key)
    if method == "practice.read":
        return _read(db, _choice(p.get("kind"), ("plan", "record")), p.get("page", 1), p.get("code", ""))
    if method == "practice.active":
        checkpoint(store)
        return dict(active=_get(db, "active"), now=_now())
    with db:
        if method == "practice.start":
            if _get(db, "active"):
                raise ValueError("진행 중인 시험이 있습니다.")
            start = dict(paper=p.get("paper"), stamp=now, offset=0, since=now, omitted=0, label=p.get("label", ""))
            if study_site:
                start["study_site"] = study_site
            run = _put(db, "active", start)
            return dict(active=run, now=now)
        if method == "practice.control":
            from . import home_stars

            db.execute("BEGIN IMMEDIATE")
            current = _current(db, "active", p)
            result = dict(_control(db, p, now), now=now)
            if result.get("finished") and result["finished"]["spent"] > 0:
                from datetime import datetime
                from .models import KST
                from .graduation_album import capture

                day = datetime.fromtimestamp(now / 1000, KST).date().isoformat()
                capture(store, day, "practice")
                capture(store, day, "exam")
            if result.get("finished") and current.get("study_site"):
                # Spent excludes preparation, breaks and skipped sections. A
                # manually entered score never goes through this path.
                earned = db.execute(
                    "SELECT COALESCE(SUM(seconds),0) FROM focus_sessions WHERE id GLOB ?",
                    (current["id"] + "????-??-??",)
                ).fetchone()[0]
                seconds = min(earned, result["finished"]["spent"] // 1000)
                drop = home_stars.settle(store, current["id"], current["study_site"], seconds)
                if drop:
                    result["materials"] = home_stars.describe(drop)
            return result
        if method == "practice.delete":
            kind = _choice(p.get("kind"), ("plan", "record"))
            from .cloud_deletions import record as record_delete
            ident = _current(db, kind, p)["id"]
            _remove(db, kind, ident)
            record_delete(db, "practice." + kind, ident)
            return True
        if method == "practice.save":
            kind = _choice(p.get("kind"), ("plan", "record"))
            old = _current(db, kind, p) if p.get("id") else {}
            if kind == "plan":
                return _put(db, kind, dict(old, paper=p.get("paper"), stamp=now))
            stamp = _int(p.get("stamp"), LAST, 1)
            if stamp > max(now+MINUTE, old.get("stamp", 0)):
                raise ValueError("시험을 본 날짜와 시각을 확인하세요.")
            return _put(db, kind, dict(old, stamp=stamp, paper=old.get("paper", p.get("paper")),
                                      spent=p.get("spent", old.get("spent", 0)), label=p.get("label", ""),
                                      assessment=p.get("assessment", {})))
    raise ValueError(INVALID)


def export_records(store):
    result = {k: [] for k in LIMITS}
    for row in store.db.execute("SELECT kind,data FROM practice_items ORDER BY kind,id"):
        value = json.loads(row["data"])
        if row["kind"] == "active":
            # Never resume a backed-up timer at the wall time of a different computer.
            value.update(offset=elapsed(value, _now()), since=0)
        result[row["kind"]].append(value)
    return result


def validate_records(value):
    _require(set(_object(value)) == set(LIMITS))
    result = {}
    for kind, limit in LIMITS.items():
        rows = [_validated(kind, item) for item in _list(value[kind], limit)]
        _require(len({item["id"] for item in rows}) == len(rows))
        _require(kind != "active" or all(not item["since"] for item in rows))
        result[kind] = rows
    return result


def restore_records(store, obj):
    validated = validate_records(obj)
    store.db.execute("DELETE FROM practice_items")
    for kind, rows in validated.items():
        for row in rows:
            _write(store.db, kind, row)
