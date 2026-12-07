"""The graduation keepsake is stored with the current academic account."""

from datetime import date, datetime
import json

from .models import KST
from .preferences import valid_graduation_month, valid_graduation_year


KEY = "graduation_ending"
SCENE_COUNT = 7


def status(store, year, month, today):
    if not valid_graduation_year(year) or not valid_graduation_month(month) or (year, month) > (today.year, today.month):
        return None
    saved = store.get_meta(KEY)
    if saved:
        return json.loads(saved)
    academic_record = store.db.execute("""
        SELECT EXISTS(SELECT 1 FROM events)
            OR EXISTS(SELECT 1 FROM timetable)
            OR EXISTS(SELECT 1 FROM focus_sessions WHERE seconds > 0)
    """).fetchone()[0]
    return {"state": "available"} if academic_record else None


def snapshot(store, settings, graduated_on):
    usage = store.db.execute("""
        SELECT MIN(day) first_focus, SUM(seconds) seconds
        FROM focus_sessions WHERE seconds > 0 AND day <= ?
    """, (graduated_on,)).fetchone()
    best = store.db.execute("""
        SELECT day, SUM(seconds) seconds FROM focus_sessions
        WHERE seconds > 0 AND day <= ?
        GROUP BY day ORDER BY seconds DESC, day LIMIT 1
    """, (graduated_on,)).fetchone()
    reviews = store.db.execute("""
        SELECT COUNT(*) FROM focus_activities a JOIN focus_sessions f ON f.id = a.id
        WHERE a.review = 1 AND f.seconds > 0 AND f.day <= ?
    """, (graduated_on,)).fetchone()[0]
    first_assignment = store.db.execute("""
        SELECT e.title, c.changed_at FROM changes c JOIN events e ON e.key = c.event_key
        WHERE c.change_type = 'new' AND e.kind = 'assignment' AND substr(c.changed_at,1,10) <= ?
        ORDER BY c.id LIMIT 1
    """, (graduated_on,)).fetchone()
    first_timetable = store.db.execute("""
        SELECT semester FROM timetable WHERE semester <> '' ORDER BY id LIMIT 1
    """).fetchone()
    first_use = store.get_meta("onboarding_finished_on")
    dates = [
        value for value in (
            first_use, usage["first_focus"],
            first_assignment["changed_at"][:10] if first_assignment else None,
        ) if value and value <= graduated_on
    ]
    return {
        "nickname": settings.get("nickname", ""),
        "department": settings.get("department", ""),
        "graduated_on": graduated_on,
        "first_record": min(dates, default=None),
        "first_use": first_use if first_use in dates else None,
        "focus_seconds": usage["seconds"] or 0,
        "rest_seconds": store.db.execute(
            "SELECT SUM(seconds) FROM focus_rest WHERE day <= ?", (graduated_on,)
        ).fetchone()[0],
        "best_day": dict(best) if best else None,
        "review_sessions": reviews,
        "completed_assignments": sum(
            event.kind == "assignment" and event.effectively_completed
            for event in store.events(include_inactive=True)
        ),
        "first_assignment": first_assignment["title"] if first_assignment else None,
        "first_timetable": first_timetable["semester"] if first_timetable else None,
    }


def dispatch(store, settings, action, params):
    today = datetime.now(KST).date()
    ending = status(store, settings.get("graduation_year"), settings.get("graduation_month"), today)
    if action == "confirm":
        if ending and ending["state"] != "available":
            return ending
        if not ending or params.get("confirmed") is not True:
            raise ValueError("졸업 여부를 확인해주세요.")
        try:
            actual = date.fromisoformat(params["date"])
        except (ValueError, TypeError, KeyError):
            raise ValueError("졸업일을 확인해주세요.") from None
        if not date(1900, 1, 1) <= actual <= today:
            raise ValueError("졸업일을 확인해주세요.")
        ending = {
            "state": "unlocked", "scene": 0,
            "snapshot": snapshot(store, settings, actual.isoformat()),
        }
    elif action == "progress":
        if not ending or ending["state"] == "available":
            raise ValueError("졸업 여부를 확인해주세요.")
        if ending["state"] == "completed":
            return ending
        scene = params.get("scene")
        if type(scene) is not int or not 0 <= scene < SCENE_COUNT:
            raise ValueError("감상 위치를 확인해주세요.")
        if params.get("complete") is True and scene == SCENE_COUNT - 1:
            ending.update(state="completed", completed_on=today.isoformat())
        ending["scene"] = scene
    else:
        raise ValueError("졸업 기록 요청을 확인해주세요.")
    store.set_meta(KEY, json.dumps(ending, ensure_ascii=False))
    return ending
