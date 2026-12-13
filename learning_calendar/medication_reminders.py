"""Daily medication check-ins reuse the resident Calix reminder window."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from .models import KST
from .reminders import validate

HISTORY = "planner_medicine_alerts"


def _history(store, today):
    try:
        history = json.loads(store.get_meta(HISTORY, "{}"))
    except (ValueError, TypeError):
        return {}
    if not isinstance(history, dict):
        return {}
    since = (today - timedelta(days=1)).isoformat()
    return {key: day for key, day in history.items()
            if isinstance(day, str) and since <= day <= today.isoformat()}


def _pending(store, now):
    from .planner import _items, _dose_keys

    scheduled = [m for m in _items(store.db, "medicine") if not m["paused"]]
    if not scheduled:
        return []
    history = _history(store, now.date())
    # A 30-second poll can straddle midnight. Do not replay old alerts after sleep.
    oldest = now - timedelta(minutes=5)
    rows = []
    for day in sorted({oldest.date(), now.date()}):
        date_key = day.isoformat()
        log = next(_items(store.db, "day", start=date_key, end=date_key), {})
        checked = set(_dose_keys(log.get("doses", [])))
        for med in scheduled:
            if med["start"] > date_key or med["until"] and med["until"] < date_key:
                continue
            for slot in med["times"]:
                key = f'calix:medicine:{date_key}:{med["id"]}:{slot}'
                if key in history or (med["id"], slot) in checked:
                    continue
                due = datetime.fromisoformat(f"{date_key}T{slot}").replace(tzinfo=KST)
                if oldest < due <= now and int(due.timestamp()) // 60 >= med.get("active_from", 0):
                    rows.append(dict(
                        key=key, kind="medicine", title=med["name"] if med["showName"] else "",
                        course_name="", due_at=due.isoformat(), urgent=False,
                    ))
                    history[key] = date_key
    if rows:
        # Do not include medication names or diary notes in scheduler metadata.
        store.set_meta(HISTORY, json.dumps(history, separators=(",", ":")))
    return sorted(rows, key=lambda row: row["due_at"])


def include_medicines(api, payload, now=None):
    """Coalesce simultaneous alerts so a new window can't hide a deadline."""
    settings = validate(api.settings.get("reminders", {}))
    if not settings["enabled"] or not api.settings.get("onboarding_complete"):
        return payload
    now = now.astimezone(KST) if now is not None else datetime.now(KST)
    rows = _pending(api.store, now)
    if not rows:
        return payload
    if payload is None:
        payload = dict(
            title="복용 알림", message="생활 기록", urgent=False, due_today=True,
            theme=api.settings.get("theme", "pink"), glass=api.settings.get("glass", True),
            sound=settings["track"] if settings["sound"] else "", volume=settings["volume"],
            total=0, events=[],
        )
    events = payload["events"]
    # Keep the first urgent deadline visible even in a large combined batch.
    first = 1 if payload["urgent"] else 0
    visible = (events[:first] + rows + events[first:])[:50]
    return dict(payload, total=payload["total"] + len(rows), events=visible)
