"""Resolve only the competing fields, leaving independent edits to the merger."""
from .calix_cloud_client import CloudError

CHOICES = frozenset({"overlap", "inventoryConflict", "financeConflict",
                     "settingsConflict", "editConflict", "semesterConflict"})
MISSING = object()
_META = {"updated_at", "created_at", "updated", "changed_at", "stamp"}


def _match(a, b, old, reason, direction, *, ignore=()):
    """Compare in place on the merger's private working copies.

    The default pass is read-only and asks for a choice on the first collision.
    A confirmed choice aligns just the conflicting leaves on the losing copy.
    """
    for k in (a.keys() | b.keys()) - set(ignore):
        x, y = a.get(k, MISSING), b.get(k, MISSING)
        before = old.get(k, MISSING)
        if x == y or x == before or y == before:
            continue
        if isinstance(x, dict) and isinstance(y, dict) and (
                before is MISSING or isinstance(before, dict)):
            _match(x, y, {} if before is MISSING else before, reason, direction)
            continue
        if not direction:
            raise CloudError(reason)
        dest, value = (b, x) if direction == "upload" else (a, y)
        if value is MISSING:
            dest.pop(k, None)
        else:
            dest[k] = value


def reconcile_edits(a, b, old, direction=None):
    if not old or "portable" not in old:
        return
    for name in ("settings", "browser"):
        _match(a["portable"][name], b["portable"][name], old["portable"][name],
               "settingsConflict", direction, ignore=("calix-focus-claimed-seals",))
    for name in ("clock_scene", "exam_scene", "focus_comments", "focus_rest_alert"):
        # A scalar reminder value needs the same write-through as a nested option.
        pair = [{name: r[name]} for r in (a, b, old)]
        _match(*pair, "settingsConflict", direction)
        if direction:
            a[name], b[name] = pair[0][name], pair[1][name]
    configs = [r["schedule"]["timetable_config"] for r in (a, b, old)]
    if len({c["main"] for c in configs}) == 3 and not direction:
        raise CloudError("semesterConflict")
    for group, name, keys in (
        ("schedule", "events", ("key",)),
        ("schedule", "customizations", ("event_key",)),
        ("checklist", "tasks", ("id",)),
        ("planner", "memo", ("id",)),
        (None, "grades", ("semester", "id")),
        (None, "holiday_overrides", ("day",)),
    ):
        def index(r):
            rows = (r[group] if group else r).get(name, [])
            return {tuple(row[k] for k in keys): row for row in rows}
        left, right, previous = (index(r) for r in (a, b, old))
        # A disappearance is handled by explicit delete receipts. An edit
        # made on the other machine concurrently with deletion stays live.
        for ident in left.keys() & right.keys() & previous.keys():
            _match(left[ident], right[ident], previous[ident], "editConflict", direction, ignore=_META)


def summary(snapshot):
    """Counts only. Do not expose the contents of either profile to the view."""
    records = snapshot["records"]
    sessions = records["focus_sessions"]
    finance = records.get("transfer", {}).get("finance", {})
    return {
        "entries": sum(not e["removed"] for e in finance.get("household", {}).get("entries", [])),
        "shifts": sum(not s["reason"] for s in finance.get("work_pay", {}).get("shifts", [])),
        "seconds": sum(item["seconds"] for item in sessions),
        "sessions": len(sessions),
        "events": len(records["schedule"]["events"]) +
                  len(records.get("portable", {}).get("events", [])),
        "classes": len(records["schedule"]["timetable"]),
        "items": len(records["assistant_homes"]["owned"]),
        "boxes": records["assistant_homes"]["boxes"],
    }
