"""Per-profile, local semester history, independent of the live e-Class cache."""

from collections import defaultdict
from datetime import datetime
import json

from . import attendance, grades
from .models import KST


def tag_session(db, session_id, course_id=0):
    """Called in the same transaction as the first credit for a session/day."""
    row = db.execute("SELECT value FROM meta WHERE key='timetable_config'").fetchone()
    if row:
        db.execute(
            "INSERT OR IGNORE INTO focus_semesters VALUES(?,?,?)",
            (session_id, json.loads(row[0])["main"], course_id),
        )


def index(store):
    # Do not ship whole semesters on every workspace refresh.
    return [
        dict(name=row["semester"], savedAt=row["saved_at"])
        for row in store.db.execute(
            "SELECT semester,saved_at FROM semester_archives ORDER BY saved_at DESC"
        )
    ]


def read(store, name, stamp=None):
    if not isinstance(name, str) or (stamp is not None and not isinstance(stamp, str)):
        raise ValueError("학기 기록을 선택하세요.")
    row = store.db.execute(
        """SELECT saved_at,data FROM semester_archives WHERE semester=?
           AND (? IS NULL OR saved_at=?) ORDER BY saved_at DESC LIMIT 1""",
        (name, stamp, stamp),
    ).fetchone()
    if row is None:
        raise ValueError("저장된 학기 기록이 없습니다.")
    return dict(name=name, savedAt=row["saved_at"], **json.loads(row["data"]))


def _match_legacy_sessions(store, semester, courses, subjects, tasks):
    # Old timers only recorded free text. Do not allocate an entire account's
    # history to the first semester closed after the update.
    candidates = defaultdict(set)
    for row in store.db.execute("SELECT id,name,alias FROM courses"):
        for label in (row["name"], row["alias"]):
            if label:
                candidates[label].add(row["id"])
    for label in subjects + tasks:
        candidates[label].add(0)
    enrollments = grades.course_rosters(store)
    other = {cid for term, ids in enrollments.items() if term != semester for cid in ids}
    links = []
    for row in store.db.execute(
        """SELECT a.id,a.title FROM focus_activities a
           JOIN focus_sessions s ON s.id=a.id
           LEFT JOIN focus_semesters t ON t.session_id=a.id
           WHERE t.session_id IS NULL AND s.seconds > 0"""
    ):
        title = row["title"]
        matches = set(candidates.get(title, ()))
        # Legacy review, exam and assignment captions start with 'course, '.
        for i, char in enumerate(title):
            if char == "," and title[i:i+2] == ", ":
                matches.update(candidates.get(title[:i], ()))
        if len(matches) == 1:
            cid = matches.pop()
            if not cid or (cid in courses and cid not in other):
                links.append((row["id"], semester, cid))
    store.db.executemany("INSERT INTO focus_semesters VALUES(?,?,?)", links)


def _capture(store, semester):
    from .focus import read_activity_names, read_subjects

    subjects = read_subjects(store)
    tasks = read_activity_names(store, "focus_tasks")
    courses = {
        c.id: dict(id=c.id, name=c.name, items=[], attendance=[])
        for c in grades.courses_by_term(store, store.timetable_config())[semester]
    }
    # A withdrawal can reach the PC before the user has a chance to finish
    # the term. Keep the last downloaded work, without reviving deleted personal events.
    inactive = {row[0] for row in store.db.execute("SELECT key FROM events WHERE active=0")}
    for event in store.events(include_inactive=True, semester=semester):
        if event.course_id not in courses or event.hidden or (event.manual and event.key in inactive):
            continue
        courses[event.course_id]["items"].append(dict(
            kind="manual" if event.manual else event.kind,
            title=event.title, week=event.week, due=event.due_at,
            done=event.effectively_completed, verified=event.completion_verified or event.manually_completed,
            removed=event.key in inactive, note=event.note,
        ))
    for row in attendance.read(store, for_archive=True):
        if row["course_id"] in courses:
            courses[row["course_id"]]["attendance"].append(
                dict(title=row["title"], status=row["status"], date=row.get("date"))
            )
    _match_legacy_sessions(store, semester, courses, subjects, tasks)
    study = [
        dict(row) for row in store.db.execute(
            """SELECT f.day, COALESCE(a.title,'') AS title, t.course_id AS courseId, SUM(f.seconds) AS seconds
               FROM focus_semesters t JOIN focus_sessions f ON t.session_id=f.id
               LEFT JOIN focus_activities a ON a.id=f.id
               WHERE t.semester=? AND f.seconds>0
               GROUP BY f.day,t.course_id,COALESCE(a.title,'')
               ORDER BY f.day DESC,seconds DESC,title,t.course_id""",
            (semester,),
        )
    ]
    return dict(courses=list(courses.values()), subjects=subjects, tasks=tasks, study=study)


def _last(store, semester):
    row = store.db.execute(
        "SELECT data FROM semester_archives WHERE semester=? ORDER BY saved_at DESC LIMIT 1",
        (semester,),
    ).fetchone()
    return json.loads(row[0]) if row else {}


def close_semester(store, semester, target):
    """The caller holds the switch transaction. Never overwrite an earlier snapshot."""
    data = _capture(store, semester)
    if data != _last(store, semester):
        store.db.execute(
            "INSERT INTO semester_archives VALUES(?,?,?)",
            (semester, datetime.now(KST).isoformat(timespec="microseconds"),
             json.dumps(data, ensure_ascii=False, separators=(",", ":"))),
        )
    # Only these active selection lists rotate. The full focus ledger stays intact.
    saved = _last(store, target)
    for key in ("subjects", "tasks"):
        store.set_meta("focus_" + key, json.dumps(saved.get(key, []), ensure_ascii=False), _commit=False)


def export_local(store):
    """Excluded from the cloud payload. Archive data contains no LMS credentials."""
    return {
        "archives": [
            dict(name=row["semester"], savedAt=row["saved_at"], data=json.loads(row["data"]))
            for row in store.db.execute("SELECT * FROM semester_archives ORDER BY saved_at")
        ],
        "links": [dict(row) for row in store.db.execute(
            """SELECT t.* FROM focus_semesters t JOIN focus_sessions s ON t.session_id=s.id
               ORDER BY t.session_id"""
        )],
    }


def validate_local(history, focus_ids):
    from .local_backup import _integer, _list, _string

    def require(valid):
        if not valid:
            raise ValueError("학기 기록을 확인하세요.")

    require(isinstance(history, dict) and set(history) == {"archives", "links"})
    seen = set()
    for row in _list(history["links"], 100000):
        key = _string(row["session_id"], 64, False)
        require(key in focus_ids and key not in seen)
        seen.add(key)
        _string(row["semester"], 40, False)
        _integer(row["course_id"])
    seen = set()
    for record in _list(history["archives"]):
        name = _string(record["name"], 40, False)
        stamp = _string(record["savedAt"], 40, False)
        require((name, stamp) not in seen and datetime.fromisoformat(stamp).tzinfo is not None)
        seen.add((name, stamp))
        data = record["data"]
        require(isinstance(data, dict) and set(data) == {"subjects", "tasks", "courses", "study"})
        for key in ("subjects", "tasks"):
            require(isinstance(data[key], list) and len(data[key]) <= 50)
            for label in data[key]:
                require(_string(label, 80, False).isprintable())
        for row in _list(data["study"], 100000):
            day = _string(row["day"], 10, False)
            require(datetime.fromisoformat(day).date().isoformat() == day)
            _string(row["title"], 500)
            _integer(row["seconds"], 1)
            _integer(row["courseId"])
        ids = set()
        for course in _list(data["courses"], 5000):
            cid = _integer(course["id"], 1)
            require(cid not in ids)
            ids.add(cid)
            _string(course["name"], 500, False)
            for item in _list(course["items"], 100000):
                require(item["kind"] in ("assignment", "movie", "manual"))
                for field in ("done", "verified", "removed"):
                    require(type(item[field]) is bool)
                for field in ("title", "week", "note"):
                    _string(item[field], 20000)
                if item["due"] is not None:
                    _string(item["due"], 100)
            for row in _list(course["attendance"], 100000):
                _string(row["title"], 20000)
                _string(row["status"], 80)
                if row["date"] is not None:
                    _string(row["date"], 100)


def restore_local(store, history):
    # Restoring a backup must not remove records saved on this PC since it was made.
    db = store.db
    db.execute("DELETE FROM focus_semesters WHERE session_id NOT IN (SELECT id FROM focus_sessions)")
    if not history:
        return
    db.executemany(
        """INSERT OR REPLACE INTO focus_semesters(session_id,semester,course_id)
           VALUES(:session_id,:semester,:course_id)""", history["links"],
    )
    for row in history["archives"]:
        db.execute(
            "INSERT OR IGNORE INTO semester_archives VALUES(?,?,?)",
            (row["name"], row["savedAt"], json.dumps(row["data"], ensure_ascii=False, separators=(",", ":"))),
        )
