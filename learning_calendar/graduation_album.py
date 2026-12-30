"""Local graduation album. Store scene choices, never rendered images or study material."""

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
import json
import re
from . import secure_db as sqlite3

from . import graduation, planner
from .models import KST

PHOTO = "grad.photo/"
BOOK = "grad.book/v1/"
ARCHIVE = "grad.album/v1/"
RESIDENTS = ("clone", "gana", "lisette")
QUESTIONS = {"clone": 11, "gana": 16, "lisette": 12}
TIMER = ("free", "pomodoro", "anki", "practice")
EXAM = re.compile(r"시험|중간고사|기말고사|모의고사|평가시험|\b(?:exams?|midterms?|finals?)\b", re.I)


def _read(value):
    try:
        obj = json.loads(value) if value else None
        if isinstance(obj, dict):
            return obj
    except (ValueError, TypeError, RecursionError):
        pass
    return {}


def _date(value):
    if isinstance(value, str) and len(value) >= 10:
        try:
            result = date.fromisoformat(value[:10])
            if result.isoformat() == value[:10]:
                return result
        except ValueError:
            pass
    return None


def _dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _map(value):
    return value if isinstance(value, dict) else {}


def _identifier(value):
    return value if isinstance(value, str) and re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,79}", value) else ""


def _subset(row, keys):
    return {key: token for key in keys if (token := _identifier(_map(row).get(key)))}


def _look(data):
    """Copy only the fields used to draw the album. Validate even previously stored frames."""
    from . import assistant_home, home_interiors, room_build

    row = _map(data)
    room = _map(row.get("room"))
    interior = _map(row.get("interior"))
    build = _map(row.get("building"))
    clock = _map(row.get("clock"))
    layout = _map(row.get("layout"))
    stamp = _subset(clock, ("scene", "effect"))
    for key in ("start", "end"):
        colour = clock.get(key)
        if isinstance(colour, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", colour):
            stamp[key] = colour
    slots = assistant_home.DECOR_SLOTS
    result = dict(
        resident=row.get("resident") if row.get("resident") in RESIDENTS else "clone",
        theme=_identifier(row.get("theme")), scene=_identifier(row.get("scene")),
        stage=min(29, max(0, row["stage"])) if type(row.get("stage")) is int else 0,
        appearance=_identifier(row.get("appearance")), grape=row.get("grape") is True,
        clock=stamp, fruit=_subset(row.get("fruit"), ("weapon", "trinket")),
        space=_identifier(row.get("space")),
        room=_subset(room, (*slots, "wallpaper", "lighting", "region", "space")),
        layout={k: layout[k] for k in slots if assistant_home._valid_offset(layout.get(k))},
        interior={k: interior[k] for k, items in home_interiors.PARTS.items() if interior.get(k) in items},
        building=build if room_build._valid_plan(
            build, room_build.STARTERS + room_build.BONUS, home_interiors.PARTS["structure"]) else {},
    )
    return result


def _visual(store):
    """Only bounded rendering IDs. No wallpaper data, user text, paths or device identity."""
    from .focus import pet_preference

    resident, theme, scene = getattr(store, "_album_style", ("clone", "", ""))
    home = _read(store.get_meta("assistant_homes"))
    interior = _map(_read(store.get_meta("orchard_fusion")).get("interior"))
    room = _map(_map(home.get("rooms")).get(resident))
    build = _map(_map(interior.get("building")).get("rooms")).get(resident)
    level = store.get_meta("focus_stage") or "0"
    stage = min(29, int(level)) if isinstance(level, str) and re.fullmatch("[0-9]{1,2}", level) else 0
    grape = store.get_meta("focus_grape") == "1"
    appearance = pet_preference(store.get_meta("focus_pet_appearance") or "",
                                store.get_meta("focus_pet_pin") or "", stage, grape)
    return _look(dict(
        resident=resident, theme=theme, scene=scene, clock=_read(store.get_meta("home_clock_scene_v1")),
        stage=stage, appearance=appearance, grape=grape, fruit=home.get("fruit"),
        space=home.get("space_background"), room=room, layout=room.get("layout"),
        interior=_map(interior.get("rooms")).get(resident), building=build))


def capture(store, day, kind, *, commit=False):
    # Called on the first credited second of a session, not on timer ticks.
    # Keep the insert in the surrounding transaction, including rollbacks.
    try:
        key = PHOTO + day + "/" + kind
        if store.get_meta(key):
            return
        data = _dump(_visual(store))
        outer = store.db.in_transaction
        store.db.execute("INSERT OR IGNORE INTO meta VALUES(?,?)", (key, data))
        if commit and not outer:
            store.db.commit()
    except (sqlite3.Error, AttributeError, TypeError, ValueError, OverflowError, RecursionError):
        # A damaged optional decor entry must never cancel a focus or feeding transaction.
        return


def visit(store, settings, prefs=None):
    prev = getattr(store, "_album_style", ("clone", "", ""))
    resident, _, scene = prev
    if prefs:
        if prefs.get("resident") in RESIDENTS:
            resident = prefs["resident"]
        scene = prefs.get("companionTheme") or prefs.get("theme", scene)
    style = (resident, settings.get("theme", ""), scene)
    store._album_style = style
    if not settings.get("onboarding_complete"):
        return
    day = datetime.now(KST).date().isoformat()
    if getattr(store, "_album_seen", None) == day:
        if prev[0] != resident:
            capture(store, day, "resident-" + resident, commit=True)
        return
    capture(store, day, "visit", commit=True)
    store._album_seen = day


def study(store, day, mode, end, key):
    if mode in TIMER:
        capture(store, day, mode)
        key = "grad.timer/" + key + day
        try:
            store.db.execute("INSERT OR IGNORE INTO meta VALUES(?,?)", (key, mode))
        except sqlite3.Error:
            pass
    if end.hour >= 23 or end.hour < 5:
        capture(store, day, "night")


def lesson(store):
    day = datetime.now(KST).date().isoformat()
    capture(store, day, "timetable")
    capture(store, day, "course")


def event_done(store, event, done):
    if done and event.kind == "assignment":
        capture(store, datetime.now(KST).date().isoformat(), "assignment", commit=True)
    if done and (event.kind in ("quiz", "exam") or EXAM.search(event.title or "")):
        capture(store, datetime.now(KST).date().isoformat(), "exam", commit=True)


def _first(seq):
    return next(iter(seq), "")


def _last(seq):
    return seq[-1] if seq else ""


def _bridge(days):
    """Only a gap between recorded app visits qualifies. Missing study alone is not absence."""
    pairs = [(date.fromisoformat(b) - date.fromisoformat(a), a, b) for a, b in zip(days, days[1:])]
    span, a, b = max(pairs, default=(timedelta(), "", ""))
    return (a, b) if span.days > 1 else ("", "")


def _courses(store, through):
    # Roster entries, local timetables and archived terms can all refer to the same class.
    courses = {}
    known = {c.id: c.name.strip() for c in store.courses() if c.id and c.name.strip()}
    exams, deadlines = set(), set()

    def remember(kind, title, due):
        date_value = _date(due)
        if not date_value or date_value.isoformat() > through:
            return
        day = date_value.isoformat()
        if kind in ("exam", "quiz") or (isinstance(title, str) and EXAM.search(title)):
            exams.add(day)
        if kind == "assignment":
            deadlines.add(day)
    archived = {}
    for semester, stamp, raw in store.db.execute(
            "SELECT semester,saved_at,data FROM semester_archives ORDER BY saved_at"):
        if stamp[:10] <= through:
            archived[semester] = _read(raw).get("courses", [])
    for items in archived.values():
        if not isinstance(items, list):
            continue
        for row in items:
            if not isinstance(row, dict) or type(row.get("id")) is not int:
                continue
            if isinstance(row.get("items"), list):
                for item in row["items"]:
                    if isinstance(item, dict):
                        remember(item.get("kind"), item.get("title"), item.get("due"))
            key = row["id"]
            if key and isinstance(row.get("name"), str) and row["name"].strip():
                courses.setdefault(key, known.get(key) or row["name"].strip())

    lessons = []
    for row in store.db.execute("""
            SELECT course_id, title, semester, day, start_time, end_time, is_online
              FROM timetable ORDER BY id"""):
        cid = row["course_id"]
        name = known.get(cid) or row["title"].strip() or courses.get(cid)
        if not name:
            continue
        courses.setdefault(cid or ("title", name), name)
        lessons.append(dict(name=name, term=row["semester"], day=row["day"], start=row["start_time"],
                            end=row["end_time"], online=bool(row["is_online"])))
    courses.update(known)
    for event in store.events(include_inactive=True):
        if not event.hidden:
            remember(event.kind, event.title, event.due_at)
    return courses, lessons, exams, deadlines


def _academic(store, through):
    courses, lessons, exams, deadlines = _courses(store, through)
    totals, starts, dates, by_course, estimates = Counter(), Counter(), defaultdict(set), Counter(), Counter()
    anki_sessions, sessions = set(), set()
    for ident, day, seconds, cid, title, mode in store.db.execute("""
            SELECT f.id,f.day,f.seconds,t.course_id,COALESCE(a.title,''),m.value
            FROM focus_sessions f LEFT JOIN focus_semesters t ON t.session_id=f.id
            LEFT JOIN focus_activities a ON a.id=f.id
            LEFT JOIN meta m ON m.key='grad.timer/'||f.id
            WHERE f.day<=? AND f.seconds>0 ORDER BY f.day, f.id""", (through,)):
        if not _date(day):
            continue
        # A session may cross midnight. Imported arbitrary IDs are never truncated.
        base = ident[:-10] if ident.endswith(day) and re.fullmatch("[a-f0-9]{32}", ident[:-10]) else ident
        sessions.add(base)
        totals[day] += seconds
        if cid and cid in courses:
            name = courses[cid]
            by_course[name] += seconds
            dates[name].add(day)
        if mode == "anki" or (not mode and title.startswith("Anki / ")):
            anki_sessions.add(base)
            estimates["anki"] += 1
        elif not mode and title.startswith("실전 모의고사 / "):
            estimates["practice"] += 1
        elif mode in TIMER:
            estimates[mode] += 1
    late = set()
    for day, start, end in store.db.execute("""
            SELECT f.day,i.start_second,i.end_second FROM focus_intervals i
            INNER JOIN focus_sessions f ON f.id=i.session_id WHERE f.day<=? AND f.seconds>0""", (through,)):
        if day not in totals or not 0 <= start < end <= 86400:
            continue
        if start < 5 * 3600 or end > 23 * 3600:
            late.add(day)
        for h in range(start // 3600, (end - 1) // 3600 + 1):
            starts[h] += min((h + 1) * 3600, end) - max(h * 3600, start)
    return (courses, lessons, totals, dates, by_course, estimates, starts, late,
            len(sessions), len(anki_sessions), exams, deadlines)


def _exam_dates(store, through, exams):
    for stamp, in store.db.execute("SELECT stamp FROM practice_items WHERE kind='record'"):
        try:
            day = datetime.fromtimestamp(stamp / 1000, KST).date().isoformat()
            if day <= through:
                exams.add(day)
        except (TypeError, ValueError, OSError, OverflowError):
            continue


def days_together(first, through):
    if not _date(first) or not _date(through) or first > through:
        return None
    return (_date(through) - _date(first)).days + 1


def _select(store, snap):
    through = snap["graduated_on"]
    first = snap["first_use"] or snap["first_record"] or ""
    (courses, lessons, totals, course_days, subjects, timers, hours, late, sessions,
     anki_sessions, exams, deadlines) = _academic(store, through)
    _exam_dates(store, through, exams)
    captures = defaultdict(list)
    looks = defaultdict(dict)
    for key, raw in store.db.execute(
            "SELECT key,value FROM meta WHERE key GLOB 'grad.photo/*' ORDER BY key"):
        day, _, kind = key[len(PHOTO):].partition("/")
        if not _date(day) or day > through or not kind:
            continue
        captures[kind].append(day)
        looks[day][kind] = _read(raw)
    visits = captures["visit"]
    days = sorted(totals)
    debut = first if _date(first) and len(first) == 10 and first <= through else _first(visits)
    since = days_together(debut, through)
    record = sorted(set(visits).union(days))
    harvests = captures["harvest"]
    growth = sorted({row[0] for row in store.db.execute(
        "SELECT day FROM focus_feeding WHERE day<=? UNION SELECT day FROM focus_petting WHERE day<=?",
        (through, through)) if _date(row[0])}.union(harvests))
    exams.update(captures["exam"])
    tests = sorted(exams)
    all_nights = sorted(late.union(captures["night"]))
    summer = [d for d in record if d[5:7] in ("06", "07", "08")]
    vacation = [d for d in summer if d in totals and d[5:7] in ("07", "08")]
    winter = [d for d in record if d[5:7] in ("12", "01", "02")]
    holidays = [d for d in winter if d[5:] in ("12-24", "12-25")]
    regular = [d for d in days if d not in exams and d not in deadlines and d not in harvests]
    away, back = _bridge(visits)
    short = min((d for d in days if d >= back), key=totals.get, default="")
    breakfast = (date.fromisoformat(short) + timedelta(days=1)).isoformat() if short else ""
    near_test = [d for d in days if any(
        0 <= (date.fromisoformat(test) - date.fromisoformat(d)).days <= 7 for test in tests[:1])]
    peak = max(near_test, key=totals.get, default="")
    peak_subject = subjects.most_common(1)[0][0] if subjects else ""
    course_peak = sorted(course_days[peak_subject])
    hour = hours.most_common(1)[0][0] if hours else None
    timer = timers.most_common(1)[0][0] if timers else ""
    busy = max(days, key=totals.get, default="")
    # Unknown historical dates remain blank. In particular, a deadline isn't proof of submission.
    done = sorted(set(captures["assignment"]))
    events = [
        debut, debut, debut,
        _first(captures["timetable"]), _first(days), _first(captures["course"]), _first(growth),
        _first(course_peak), _first(regular), busy, _first(harvests),
        _first(all_nights), _first(tests), peak, _first(captures["exam"]),
        _first(summer), _first(vacation), _last([d for d in growth if d in summer]), _last(summer),
        *[regular[i * (len(regular) - 1) // 3] if regular else "" for i in range(4)],
        away, back, short, breakfast if breakfast in record else "",
        _first(winter), _last(winter), _last(holidays), _last(winter),
        busy, _last(course_peak), _last(captures[timer]), _last(done), _last(growth),
        _first(growth), _last(days),
        _last(captures["timetable"]), _last(done), _last(days), _last(record), through,
        through, through, through, through, through,
    ]
    if not back:
        events[23:25] = [_first(regular), _last(regular)]
    targets = {3: "timetable", 6: "harvest", 10: "harvest", 11: "night", 14: "exam", 17: "harvest",
               23: "visit", 24: "visit", 33: timer, 34: "assignment", 35: "harvest", 39: "assignment"}
    frames = {}
    for index, day in enumerate(events):
        entries = looks.get(day)
        if not entries:
            continue
        view = entries.get(targets.get(index)) or entries.get("visit") or next(iter(entries.values()))
        if view.get("resident") in RESIDENTS:
            frames[str(index)] = _look(view)
    return dict(dates=events, looks=frames, gap=bool(back), courses=list(dict.fromkeys(courses.values())),
                timetable=lessons, exams=tests, ankiSessions=anki_sessions, sessions=sessions,
                days=since, course=peak_subject, hour=hour, timer=timer)


def _archive_ok(value, day):
    dates, looks = value.get("dates"), value.get("looks")
    if not (isinstance(dates, list) and len(dates) == 48 and dates[-1] == day
            and isinstance(looks, dict) and isinstance(value.get("course"), str)
            and isinstance(value.get("gap"), bool) and value.get("timer") in ("", *TIMER)):
        return False
    for k in ("sessions", "ankiSessions", "days", "hour"):
        count = value.get(k)
        if k in ("days", "hour") and k in value and count is None:
            continue
        if type(count) is not int or count < 0 or (k == "hour" and count > 23):
            return False
    if any(not isinstance(value.get(k), list) for k in ("courses", "timetable", "exams")):
        return False
    if not all(isinstance(text, str) for text in value["courses"]):
        return False
    if not all(d == "" or (isinstance(d, str) and len(d) == 10 and d <= day and _date(d))
               for d in dates + value["exams"]):
        return False
    return all(isinstance(row, dict) and isinstance(row.get("term"), str) and isinstance(row.get("name"), str)
               for row in value["timetable"])


def _journey(store, through):
    """Save counts only. Replays and cast changes never re-query a later semester."""
    from . import grades, home_memories

    completed = 0
    if store.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='grade_items'").fetchone():
        for term, grade, scale in store.db.execute("""
                SELECT g.semester, g.grade, s.scale FROM grade_items g
                LEFT JOIN grade_scales s ON s.semester=g.semester
                WHERE g.excluded=0 AND g.grade NOT IN ('', 'F', 'NP')"""):
            dated = re.match(r"^(?:대학원 )?(\d{4})학년도 (1|2|여름|겨울)", term)
            if dated:
                month = {"1": 3, "2": 9, "여름": 6, "겨울": 12}[dated[2]]
                if f"{dated[1]}-{month:02d}" > through[:7]:
                    continue
            if grade == "P" or grade in grades.SCALES.get(scale, grades.SCALES["4.5"]):
                completed += 1

    # A feeding action can cross several fruit stages on one day. Each earned
    # stage after the starter counts once. Cosmetic pins and admin overrides don't.
    tiers = [0]
    if through == datetime.now(KST).date().isoformat():
        stage = store.get_meta("focus_stage")
        if isinstance(stage, str) and re.fullmatch("[0-9]{1,2}", stage):
            tiers.append(min(29, int(stage)))
    for day, raw in store.db.execute(
            "SELECT substr(key,12,10),value FROM meta WHERE key GLOB 'grad.photo/*/harvest'"):
        if _date(day) and day <= through:
            level = _read(raw).get("stage")
            if type(level) is int and 0 <= level <= 29:
                tiers.append(level)
    # Count the collectibles in each drawer, never the number of times opened.
    drawer = home_memories.read(store)
    counts = {key: len(drawer.get(key, {}).get("earned", [])) for key in RESIDENTS}
    return {"courses": completed, "fruit": max(tiers), "memories": counts}


def _journey_ok(value):
    if not isinstance(value, dict) or set(value) != {"courses", "fruit", "memories"}:
        return False
    memories = value["memories"]
    return (isinstance(memories, dict) and set(memories) == set(RESIDENTS) and
            all(type(n) is int and n >= 0 for n in (value["courses"], value["fruit"], *memories.values()))
            and value["fruit"] <= 29)


def _archive(store, snap):
    key = ARCHIVE + snap["graduated_on"]
    result = _read(store.get_meta(key))
    if not _archive_ok(result, snap["graduated_on"]):
        result = _select(store, snap)
    if not _journey_ok(result.get("journey")):
        result["journey"] = _journey(store, snap["graduated_on"])
        store.set_meta(key, _dump(result))
    fields = ("dates", "gap", "courses", "timetable", "exams", "ankiSessions", "sessions",
              "days", "course", "hour", "timer", "looks", "journey")
    return {k: result[k] for k in fields}


def _head(value, resident):
    if value is None:
        return None
    error = "졸업식 재생 위치를 확인하세요."
    limits = {"line": (1, 5000), "elapsed": (0, 184_000), "round": (0, 4),
              "face": (0, 1), "coda": (0, 6)}
    if not isinstance(value, dict) or set(value) != set(limits) | {"answers"}:
        raise ValueError(error)
    if any(type(value[k]) is not int or not low <= value[k] <= high for k, (low, high) in limits.items()):
        raise ValueError(error)
    choices = value["answers"]
    if (not isinstance(choices, list) or len(choices) > QUESTIONS[resident] or
            any(type(n) is not int or not 0 <= n <= 2 for n in choices)):
        raise ValueError(error)
    return value


def dispatch(api, method, params):
    store, settings = api.store, api.settings
    if params.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    ending = graduation.status(store, settings.get("graduation_year"), settings.get("graduation_month"),
                               datetime.now(KST).date())
    if not ending or ending["state"] == "available":
        raise ValueError("졸업 여부를 확인하세요.")
    snap = ending["snapshot"]
    if params.get("day") != snap["graduated_on"]:
        raise ValueError(planner.STALE)
    resident = params.get("resident")
    if resident not in RESIDENTS:
        raise ValueError("어시스턴트를 확인하세요.")
    from .focus_assistant import has_gana_patch
    unlocked = has_gana_patch(api.device_folder) if resident == "gana" or method == "graduation.album" else False
    if resident == "gana" and not unlocked:
        raise ValueError("어시스턴트를 확인하세요.")
    key = BOOK + snap["graduated_on"] + "/" + resident
    if method == "graduation.bookmark":
        if set(params) != {"context", "day", "resident", "head"}:
            raise ValueError("졸업식 기록을 확인하세요.")
        entry = dict(head=_head(params["head"], resident))
        if resident == "gana":
            from . import gana_reunion
            if gana_reunion.away(store):
                raise ValueError(planner.STALE)
            entry["version"] = 2
            head = entry["head"]
            if head and head["line"] >= gana_reunion.SUPPORT_END and len(head["answers"]) == QUESTIONS["gana"]:
                previous = _read(store.get_meta(key)).get("ended")
                entry["ended"] = previous if _date(previous) else gana_reunion._today().date().isoformat()
        value = _dump(entry)
        if store.get_meta(key) != value:
            store.set_meta(key, value)
        return True
    if method != "graduation.album" or set(params) != {"context", "day", "resident"}:
        raise ValueError("졸업식 기록을 확인하세요.")
    saved = _read(store.get_meta(key))
    try:
        head = _head(saved.get("head"), resident)
    except ValueError:
        head = None
    result = _archive(store, snap)
    result["looks"] = {k: _look(v) for k, v in result["looks"].items()
                       if _map(v).get("resident") in RESIDENTS and (unlocked or v["resident"] != "gana")}
    protected = bool(api.security.material and api.security.policy["timetable"]
                     and "timetable" not in api.security.scopes)
    if protected:
        result.update(timetable=[], courses=[], course="")
    counts = result.pop("journey")
    hide_grades = protected or (api.security.material and api.security.policy.get("grades")
                                and "grades" not in api.security.scopes)
    result["completedCourses"] = None if hide_grades else counts["courses"]
    result["harvestedFruits"] = counts["fruit"]
    result["collectedMemories"] = sum(count for key, count in counts["memories"].items()
                                      if key != "gana" or unlocked)
    return dict(**result, head=head, protected=protected,
                ganaUnlocked=unlocked)
