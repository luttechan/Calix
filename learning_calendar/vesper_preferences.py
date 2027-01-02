"""Per-field phone preferences. Device permissions and account credentials are local."""
from collections import Counter

from . import preferences as prefs
from .calix_cloud_client import canonical, fingerprint
from .reminders import validate as validate_reminders


BASIC = ("department", "greeting", "theme", "home_clock", "date_era",
         "attendance_visible", "glass", "reduce_motion")
DEADLINES = ("urgent", "general", "urgent_minutes", "general_days")


def snapshot(api, week=None):
    from . import vesper_checklist
    data = {key: api.settings[key] for key in BASIC}
    data["task_lists"] = vesper_checklist.snapshot(api.store)
    date = api.settings.get("graduation_year"), api.settings.get("graduation_month")
    if prefs.valid_graduation_year(date[0]) and prefs.valid_graduation_month(date[1]):
        data["graduation"] = list(date)
    else:
        data["graduation"] = None
    data["deadlines"] = {key: api.settings["reminders"][key] for key in DEADLINES}
    schedule = api.store.timetable_config()
    if schedule.get("confirmed"):
        data["active_term"] = schedule["main"]
    data["catholic_days"] = api.holidays.catholic_enabled
    data["pilot_birthday"] = api.holidays.birthday_enabled
    if week in ("monday", "sunday"):
        data["week_start"] = week
    return data


def _assign(target, key, entry):
    if key == "graduation":
        if (not isinstance(entry, list) or len(entry) != 2 or
                not prefs.valid_graduation_year(entry[0]) or not prefs.valid_graduation_month(entry[1])):
            raise ValueError()
        target.update(graduation_year=entry[0], graduation_month=entry[1])
    elif key == "deadlines":
        if not isinstance(entry, dict) or set(entry) != set(DEADLINES):
            raise ValueError()
        actual = dict(target["reminders"])
        actual.update(entry)
        if type(actual["urgent_minutes"]) is int and actual["urgent_minutes"] % 60:
            actual["urgent_unit"] = "minutes"
        target["reminders"] = validate_reminders(actual)
    elif key in BASIC:
        if key == "department" and not prefs.valid_department(entry):
            raise ValueError()
        # Do not replace a user's other settings with the normalizer's defaults.
        normalized = prefs.normalize_settings({key: entry})[key]
        if canonical(entry) != canonical(normalized):
            raise ValueError()
        target[key] = normalized
    else:
        raise ValueError()


def apply(api, edits):
    if not edits:
        return []
    original = snapshot(api)
    counts = Counter(row["id"] for row in edits)
    settings = dict(api.settings)
    refused = []
    for edit in edits:
        key = edit["id"]
        value = edit.get("value")
        try:
            if (counts[key] != 1 or key not in original or not isinstance(value, dict) or
                    set(value) != {"choice"}):
                raise ValueError()
            choice = value["choice"]
            if canonical(original[key]) != canonical(choice) and edit.get("base") != fingerprint(original[key]):
                raise ValueError()
            if key == "active_term":
                from .timetable_terms import switch
                if (not isinstance(choice, str) or not choice or len(choice) > 40 or
                        choice.strip() != choice or not choice.isprintable()):
                    raise ValueError()
                # Lessons/term records are reconciled first. Never create a missing
                # term from an outdated phone or relabel the current semester.
                switch(api.store, choice, original[key], create=False)
            elif key in ("catholic_days", "pilot_birthday"):
                if type(choice) is not bool:
                    raise ValueError()
                if key == "catholic_days":
                    api.holidays.set_catholic(choice)
                else:
                    api.holidays.set_birthday(choice)
            else:
                _assign(settings, key, choice)
        except (ValueError, TypeError, KeyError, OverflowError):
            refused.append("planner/setting/" + key)
    if settings != api.settings:
        prefs.write_settings(api.settings_path, settings)
        api.settings = settings
    return refused


def week_choice(response, context, conflicts):
    edits = [e for e in response.get("edits", []) if e.get("kind") == "setting" and e.get("id") == "week_start"]
    if not edits:
        return
    before = context.get("week")
    value = edits[0].get("value")
    after = value.get("choice") if isinstance(value, dict) else None
    if (len(edits) != 1 or before not in ("monday", "sunday") or after not in ("monday", "sunday")
            or set(value) != {"choice"} or (after != before and edits[0].get("base") != fingerprint(before))):
        conflicts.append("planner/setting/week_start")
        return
    context.update(week=after, weekChange={"before": before, "after": after})
