"""Growth rewards and long-term goals derived from Korean study dates."""

from collections import defaultdict
from datetime import date, timedelta
from json import dumps, loads

PRACTICE_KEY = "focus_practice_anchor"
ROOM_BONUS_KEY = "focus_room_growth_bonus"
DAILY_PRACTICE = ((10, 8), (30, 12), (60, 20))
WEEKLY_PRACTICE = ((3, 30), (5, 70))
PRACTICE_MINUTES = 30
# Existing four-hour days remain a valid path. The weekly route rewards distributed study.
HYPER_REQUIREMENTS = ((100, 6, 24), (200, 9, 42), (300, 12, 64))
HYPER_WEEK_DAYS = 3


def parse_practice_anchor(raw):
    try:
        value = loads(raw)
        if (isinstance(value, list) and len(value) == 2 and type(value[1]) is int
                and 0 <= value[1] < 2**63 and isinstance(value[0], str)
                and date.fromisoformat(value[0]).isoformat() == value[0]):
            return date.fromisoformat(value[0]), value[1]
    except (ValueError, TypeError):
        pass
    return None


def save_practice_anchor(store, today, seconds, *, commit=True):
    store.set_meta(PRACTICE_KEY, dumps([today.isoformat(), seconds]), _commit=commit)


def practice_progress(focus_days, anchor, today):
    first, initial_seconds = anchor
    weeks = defaultdict(int)
    daily_total = daily_today = 0
    current_week = today - timedelta(days=today.weekday())
    for row in focus_days:
        day = date.fromisoformat(row["day"])
        if day < first or day > today:
            continue
        seconds = max(0, row["seconds"] - initial_seconds) if day == first else row["seconds"]
        value = sum(points for minutes, points in DAILY_PRACTICE if seconds >= minutes * 60)
        daily_total += value
        if day == today:
            daily_today = value
        if seconds >= PRACTICE_MINUTES * 60:
            weeks[day - timedelta(days=day.weekday())] += 1
    weekly_total = sum(points for days in weeks.values() for count, points in WEEKLY_PRACTICE if days >= count)
    return {"earned": daily_total + weekly_total, "today": daily_today, "weekDays": weeks[current_week]}


def weekly_focus(focus_days):
    weeks = defaultdict(lambda: [0, 0])
    for row in focus_days:
        day = date.fromisoformat(row["day"])
        week = weeks[day - timedelta(days=day.weekday())]
        week[0] += row["seconds"]
        week[1] += row["seconds"] >= PRACTICE_MINUTES * 60
    return weeks


def hyper_trials(weeks, long_days):
    trials = []
    for days, hours, target in HYPER_REQUIREMENTS:
        count = sum(seconds >= hours * 3600 and active >= HYPER_WEEK_DAYS for seconds, active in weeks.values())
        trials.append({
            "days": days, "hours": hours, "weeks": target, "longDays": long_days, "qualifiedWeeks": count,
            "unlocked": long_days >= days or count >= target,
        })
    return trials


def longest_hyper_weeks(weeks):
    best = streak = 0
    previous = None
    for week, (seconds, days) in sorted(weeks.items()):
        if seconds < 12 * 3600 or days < HYPER_WEEK_DAYS:
            continue
        streak = streak + 1 if previous and week - previous == timedelta(weeks=1) else 1
        best = max(streak, best)
        previous = week
    return best
