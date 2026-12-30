"""Cloud-only, portable additions to the user archive. Never copy credentials or raw LMS responses."""
from datetime import date
import json
import re
from urllib.parse import urlsplit

from . import preferences, graduation, attendance, gana_reunion
from .local_backup import _rows, _integer, _string, _list, _school_event_key
from .calix_cloud_client import canonical, CloudError
from .parsers import safe_url

SETTINGS = """nickname department graduation_year graduation_month greeting theme theme_palettes
timetable_colors font_mode home_clock language date_era glass reduce_motion autosave_minutes
reminders attendance_visible""".split()

BROWSER = {"calix:compact-nav", "calix.checklist.columns", "calix:focus-sound", "calix-orchard-assistant",
           "calix:exam-sound", "calix:daily-focus-goal"} | {
    "calix-focus-" + k for k in ("profile","orchard","card","stars","claimed-seals","frame","title",
                                 "nameplate","alarms","game","scenery")}
COLUMNS = ("key","course_id","kind","title","due_at","completed","url","week","starred","active",
           "updated_at","completion_verified","start_at","lock_at","lms_data")
DETAILS = {"status","late","feedback_available","grade","submitted_at","comments","rubric",
           "attendance_status","learningx_item_id"}
ATTENDANCE = set("key source course_id course_name week lesson date start_at due_at title kind status stale updated_at".split())


def require(condition):
    if not condition:
        raise CloudError("invalid")


def browser(data):
    require(isinstance(data, dict) and set(data) <= BROWSER and len(canonical(data)) <= 131072)
    for name, text in data.items():
        _string(text, 16384)
        if name in ("calix.checklist.columns", "calix:focus-sound", "calix:exam-sound",
                    "calix:daily-focus-goal", "calix-focus-alarms"):
            json.loads(text)
    return data


def clean_url(url):
    parsed = urlsplit(safe_url(url))
    # Authentication links and signed query strings are device-specific.
    if re.fullmatch(r"/courses/\d+/(?:assignments|modules/items|quizzes|discussion_topics)/\d+/?", parsed.path):
        return parsed._replace(query="", fragment="").geturl()
    return ""


def details(data):
    output = {k: v for k, v in data.items() if k in DETAILS}
    for k, fields in (("comments",("text","author","created_at")), ("rubric",("title","text"))):
        if k in output:
            output[k] = [{f:r[f] for f in fields if f in r} for r in _list(output[k],100)]
            for row in output[k]:
                for value in row.values():
                    if value is not None:
                        _string(value, 20000)
    for k, v in output.items():
        if k not in ("comments","rubric"):
            require(v is None or type(v) in (str, bool, int))
            if isinstance(v,str):
                _string(v, 1000)
    return output


def capture(api, ui):
    store = api.store
    events = _rows(store.db, "SELECT "+",".join(COLUMNS)+" FROM events WHERE manual=0 ORDER BY key")
    for row in events:
        row["url"] = clean_url(row["url"])
        row["lms_data"] = details(json.loads(row["lms_data"]))
    return dict(settings={k:api.settings[k] for k in SETTINGS},
                browser=browser(ui),
                first_use=store.get_meta("onboarding_finished_on"),
                graduation=json.loads(store.get_meta(graduation.KEY) or "null"),
                events=events,
                attendance=[{k:v for k,v in r.items() if k in ATTENDANCE} for r in attendance.read(store)],
                changes=_rows(store.db,"SELECT event_key,change_type,detail,changed_at FROM changes ORDER BY id"))


def validate_ending(ending):
    if ending is None:
        return
    require(ending["state"] in ("completed","unlocked") and set(ending) <= {"state","scene","snapshot","completed_on",gana_reunion.FIELD})
    if gana_reunion.FIELD in ending:
        require(ending["state"] == "completed" and ending["scene"] == graduation.SCENE_COUNT - 1
                and gana_reunion.valid(ending[gana_reunion.FIELD]))
    _integer(ending["scene"],0,graduation.SCENE_COUNT-1)
    if ending["state"] == "completed":
        date.fromisoformat(ending["completed_on"])
    record = ending["snapshot"]
    require(set(record) == set("""nickname department graduated_on first_record first_use focus_seconds rest_seconds
                                best_day review_sessions completed_assignments first_assignment first_timetable""".split()))
    for key in ("graduated_on","first_record","first_use"):
        if record[key] is not None:
            date.fromisoformat(record[key])
    for key in ("nickname","department","first_assignment","first_timetable"):
        if record[key] is not None:
            _string(record[key], 20000)
    for key in ("focus_seconds","rest_seconds","review_sessions","completed_assignments"):
        if key == "rest_seconds" and record.get(key) is None:
            continue  # SUM() on a profile with no rest sessions is NULL.
        _integer(record[key])
    best = record["best_day"]
    if best is not None:
        require(set(best)=={"day","seconds"})
        date.fromisoformat(best["day"])
        _integer(best["seconds"])


def validate(x):
    require(set(x) == {"settings","browser","first_use","graduation","events","attendance","changes"})
    settings = x["settings"]
    require(set(settings) == set(SETTINGS))
    normalized = preferences.normalize_settings(settings)
    require(canonical(settings) == canonical({k:normalized[k] for k in SETTINGS}))
    browser(x["browser"])
    if x["first_use"]:
        date.fromisoformat(x["first_use"])
    validate_ending(x["graduation"])
    seen = set()
    for r in _list(x["events"],100000):
        require(set(r)==set(COLUMNS) and r["kind"] in ("assignment","movie"))
        cid = _integer(r["course_id"])
        key = _string(r["key"], 160, False)
        require(key.startswith(f"{r['kind']}:{cid}:") and _school_event_key(key) and key not in seen)
        seen.add(r["key"])
        require(clean_url(r["url"]) == r["url"] and details(r["lms_data"]) == r["lms_data"])
        for k in ("completed","starred","active","completion_verified"):
            _integer(r[k],0,1)
        for k in ("title","week","updated_at","due_at","start_at","lock_at"):
            if k in ("due_at","start_at","lock_at") and r[k] is None:
                continue
            _string(r[k], 20000 if k=="title" else 500)
    for r in _list(x["changes"],200000):
        require(set(r)=={"event_key","change_type","detail","changed_at"})
        for k in r:
            _string(r[k],50000 if k=="detail" else 256)
    for r in _list(x["attendance"],100000):
        require(set(r)==ATTENDANCE and type(r["stale"]) is bool)
        _integer(r["course_id"])
        for k in ("week","lesson"):
            if r[k] is not None:
                _integer(r[k])
        for k in ATTENDANCE-{"course_id","week","lesson","stale"}:
            _string(r[k],20000)
    return x


def restore(store, x, schedule):
    # Called inside the same transaction as grades, planner and journals.
    db = store.db
    current = gana_reunion.preserve(x["graduation"], gana_reunion._read(store))
    for key, raw in (("onboarding_finished_on",x["first_use"]),
                     (graduation.KEY, json.dumps(current, ensure_ascii=False) if current else "")):
        if raw:
            store.set_meta(key,raw,_commit=False)
        else:
            db.execute("DELETE FROM meta WHERE key=?", (key,))
    # A school sync can return the same digest as before this restore, even
    # though the restored events came from another PC.
    from .incremental import KEY as video_cache
    db.execute("DELETE FROM meta WHERE key=?", (video_cache,))
    db.execute("DELETE FROM events WHERE manual=0")
    db.execute("DELETE FROM courses")
    db.executemany("INSERT INTO courses(id,name,alias) VALUES(:id,:name,:alias)",schedule["courses"])
    db.executemany("INSERT INTO events("+",".join(COLUMNS)+") VALUES("+",".join(":"+k for k in COLUMNS)+")",
                   (dict(row,lms_data=json.dumps(row["lms_data"],ensure_ascii=False,sort_keys=True)) for row in x["events"]))
    db.execute("DELETE FROM changes")
    db.executemany("INSERT INTO changes(event_key,change_type,detail,changed_at) VALUES(:event_key,:change_type,:detail,:changed_at)",x["changes"])
    cache = {}
    for row in x["attendance"]:
        data = dict(row)
        stamp, stale = data.pop("updated_at"), data.pop("stale")
        cache.setdefault(str(data["course_id"]),dict(rows=[],updated_at=stamp,stale=stale))["rows"].append(data)
    # A withdrawn course can have an empty public projection. Preserve its
    # last local roll call for the end-of-term archive only, without raw responses.
    courses = {course["id"] for course in schedule["courses"]}
    for row in attendance.read(store, for_archive=True):
        cid = row["course_id"]
        if cid in courses and not cache.get(str(cid), {}).get("rows"):
            entry = cache.setdefault(str(cid), dict(rows=[], stale=True, updated_at=""))
            entry.setdefault("last_rows", []).append({
                k: v for k, v in row.items() if k in ATTENDANCE and k not in ("stale", "updated_at")
            })
    store.set_meta(attendance.KEY, json.dumps(cache,ensure_ascii=False),_commit=False)
