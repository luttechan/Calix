"""A single graduation round belongs to the same academic store as its album."""

from datetime import date, datetime, timedelta
import json
import re

from . import focus_assistant, graduation, graduation_album as album, planner
from .gana_dialogue import conversation, letter
from .models import KST

PHASES = ("absent", "requested", "reunion", "complete")
FIELD = "ganaReturn"
# Source anchors in ending/Gana.ko.md. The terminal card follows all 16 answers.
SUPPORT_END = 1295
FINAL_CARD = 1393
ERROR = "졸업식 재생 위치를 확인하세요."


def _today():
    return datetime.now(KST)


def _read(store):
    return album._read(store.get_meta(graduation.KEY))


def _day(ending):
    return (ending.get("snapshot") or {}).get("graduated_on")


def _book(day):
    return f"{album.BOOK}{day}/gana"


def _new(ended):
    return dict(phase="absent", ended=ended, approved=None, step=0, answers=[],
                attended=False, family=False, night=False, first=None)


def _exact_date(day):
    return isinstance(day, str) and len(day) == 10 and album._date(day) is not None


def valid(value):
    """Only a bounded cursor and confirmed choices travel between devices."""
    if not isinstance(value, dict) or value.keys() != _new(None).keys():
        return False
    phase, step, answers = value["phase"], value["step"], value["answers"]
    if (phase not in PHASES or type(step) is not int or not 0 <= step < 80
            or not isinstance(answers, list) or len(answers) > 2
            or any(type(n) is not int or n not in (0, 1, 2) for n in answers)
            or any(type(value[k]) is not bool for k in ("night", "family", "attended"))
            or (value["family"] and not value["attended"])
            or any(value[k] is not None and not _exact_date(value[k]) for k in ("ended", "approved", "first"))):
        return False
    if phase in ("absent", "requested"):
        return value == {**_new(value["ended"]), "phase": phase}
    if not value["approved"] or (value["first"] and value["first"] > value["approved"]):
        return False
    lines = conversation(value)
    if len(answers) != sum("options" in beat for beat in lines[:step]):
        return False
    if phase == "complete":
        return len(answers) == 2 and step == len(lines)
    return step < len(lines)


def _position(value):
    return PHASES.index(value["phase"]), len(value["answers"]), value["step"]


def preserve(chosen, *versions):
    """Keep the furthest committed cursor, including during a directed restore."""
    if not chosen:
        return chosen
    day = _day(chosen)
    candidates = [v for v in (chosen, *versions) if v and _day(v) == day and valid(v.get(FIELD))]
    if not candidates:
        return chosen
    def order(v):
        rec = v[FIELD]
        # Converge even if two devices answered a prompt differently while offline.
        return _position(rec), tuple(rec["answers"]), json.dumps(rec, sort_keys=True)
    leader = max(candidates, key=order)
    return {**chosen, "state": "completed", "scene": graduation.SCENE_COUNT - 1,
            "completed_on": leader["completed_on"], FIELD: leader[FIELD]}


def away(store):
    return (_read(store).get(FIELD) or {}).get("phase") in PHASES[:3]


def available(store, folder):
    return not away(store) and focus_assistant.has_gana_patch(folder)


def _met(store, ending, through):
    snap = ending["snapshot"]
    day = _day(ending)
    backup = album._read(store.get_meta(album.ARCHIVE + day))
    # Prefer a dated encounter if there is one. Otherwise use the same start
    # anchors as Days Together, including the frozen copy in the album.
    since = backup.get("days")
    restored = None
    if type(since) is int and 0 < since <= date.fromisoformat(day).toordinal():
        restored = (date.fromisoformat(day) - timedelta(days=since - 1)).isoformat()
    for value in (store.get_meta("gana_first_met_on"), snap.get("first_use"),
                  store.get_meta("onboarding_finished_on"), restored, snap.get("first_record")):
        if _exact_date(value) and value <= through:
            return value
    for key, raw in store.db.execute("SELECT key,value FROM meta WHERE key GLOB 'grad.photo/*' ORDER BY key"):
        stamp = key[len(album.PHOTO):].partition("/")[0]
        if _exact_date(stamp) and stamp <= through and album._read(raw).get("resident") == "gana":
            return stamp
    return None


def _minutes(value):
    if isinstance(value, str) and re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
        return int(value[:2]) * 60 + int(value[3:])
    return None


def late(store, now):
    # Read the chosen sleep window, never infer a schedule from past habits.
    today = now.date().isoformat()
    row = store.db.execute("SELECT data FROM planner_items WHERE kind='day' AND id=?", (today,)).fetchone()
    times = album._read(row[0]) if row else {}
    bed, wake = _minutes(times.get("bed")), _minutes(times.get("wake"))
    if bed is None:
        bed, wake = 23 * 60, 5 * 60
    elif wake is None or wake == bed:
        wake = 5 * 60 if bed >= 17 * 60 or bed < 5 * 60 else (bed + 6 * 60) % 1440
    minute = now.hour * 60 + now.minute
    return bed <= minute < wake if bed < wake else minute >= bed or minute < wake


def _facts(store, day):
    # A graduation date, courses and a timetable do not certify attendance,
    # a relative's presence, a job or a future study plan.
    evidence = album._read(store.get_meta("graduation_confirmed_facts/" + day))
    return {k: evidence.get(k) is True for k in ("language", "commute", "attended", "family")}


def _view(store, ending):
    rec = ending[FIELD]
    phase, step, day = rec["phase"], rec["step"], _day(ending)
    result = dict(phase=phase, day=day, step=step)
    if phase == "requested":
        facts = _facts(store, day)
        result["letter"] = letter(facts["language"], facts["commute"])
    elif phase == "reunion":
        result["beat"] = conversation(rec)[step]
    elif phase == "complete" and rec["first"]:
        result["together"] = album.days_together(rec["first"], rec["approved"])
    return result


def _save(store, ending):
    store.set_meta(graduation.KEY, album._dump(ending), _commit=False)


def migrate(store):
    ending = _read(store)
    if FIELD in ending or ending.get("state") != "completed" or ending.get("scene") != graduation.SCENE_COUNT - 1:
        return ending
    day = _day(ending)
    if not _exact_date(day) or not _exact_date(ending.get("completed_on")):
        return ending
    # Before per-route ledgers the only writer of a cleared, resident-specific
    # bookmark was the successful final-card callback. A missing key is not proof.
    if album._read(store.get_meta(_book(day))) != {"head": None}:
        return ending
    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        current = _read(store)
        if current == ending and album._read(store.get_meta(_book(day))) == {"head": None}:
            current[FIELD] = _new(ending["completed_on"])
            _save(store, current)
        return current


def bootstrap(api):
    ending = migrate(api.store)
    if FIELD not in ending or not valid(ending[FIELD]):
        return None
    if ending[FIELD]["phase"] != "complete" and not focus_assistant.has_gana_patch(api.device_folder):
        return None
    return _view(api.store, ending)


def _finish(store, ending, today):
    day = _day(ending)
    saved = album._read(store.get_meta(_book(day)))
    head = album._head(saved.get("head"), "gana")
    if not head or head["line"] != FINAL_CARD or len(head["answers"]) != album.QUESTIONS["gana"]:
        raise ValueError(ERROR)
    if ending["state"] != "completed":
        ending.update(state="completed", scene=graduation.SCENE_COUNT - 1, completed_on=today)
    ended = saved.get("ended")
    ending[FIELD] = _new(ended if _exact_date(ended) else today)
    store.set_meta(_book(day), album._dump(dict(head=None, version=2)), _commit=False)


def _advance(store, rec, reply, now):
    beats = conversation(rec)
    beat = beats[rec["step"]]
    if "options" in beat:
        if type(reply) is not int or not 0 <= reply < len(beat["options"]):
            raise ValueError(ERROR)
        rec["answers"].append(reply)
    elif reply is not None:
        raise ValueError(ERROR)
    rec["step"] += 1
    beats = conversation(rec)
    if rec["step"] == len(beats):
        rec["phase"] = "complete"
    elif beats[rec["step"]]["face"] == "usual" and beat["face"] != "usual":
        rec["night"] = late(store, now)


def dispatch(api, action, params):
    store = api.store
    if (set(params) - {"context", "day", "step", "reply"} or action not in ("finish", "request", "approve", "advance")
            or params.get("context") != planner.context(store)):
        raise ValueError(planner.STALE)
    if not focus_assistant.has_gana_patch(api.device_folder):
        raise ValueError("설치된 어시스턴트를 확인하세요.")
    now = _today()
    today = now.date().isoformat()
    with store.db:
        store.db.execute("BEGIN IMMEDIATE")
        ending = _read(store)
        if (_day(ending) != params.get("day") or not _exact_date(_day(ending))
                or ending.get("state") not in ("unlocked", "completed")):
            raise ValueError(planner.STALE)
        rec = ending.get(FIELD)
        if rec is None and action == "finish":
            _finish(store, ending, today)
        elif not valid(rec):
            raise ValueError(ERROR)
        elif action == "request" and rec["phase"] == "absent":
            rec["phase"] = "requested"
        elif action == "approve" and rec["phase"] == "requested":
            facts = _facts(store, _day(ending))
            rec.update(phase="reunion", approved=today, first=_met(store, ending, today),
                       attended=facts["attended"], family=facts["attended"] and facts["family"])
        elif action == "advance" and rec["phase"] == "reunion":
            if type(params.get("step")) is not int or not 0 <= params["step"] <= rec["step"]:
                raise ValueError(planner.STALE)
            if params["step"] < rec["step"]:
                return _view(store, ending)
            _advance(store, rec, params.get("reply"), now)
        elif PHASES.index(rec["phase"]) < {"finish": 0, "request": 1, "approve": 2, "advance": 3}[action]:
            raise ValueError(planner.STALE)
        else:
            return _view(store, ending)
        if not valid(ending[FIELD]):
            raise ValueError(ERROR)
        _save(store, ending)
        return _view(store, ending)
