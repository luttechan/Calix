"""Which edits require the account owner to choose a whole copy?

The comparison uses the last common copy, never a PC name or device number.
Independent rows, amounts and achievements keep the normal merger's rules.
"""
from .calix_cloud_client import CloudError

# Only valid, authenticated copies may reach the direction picker. Account,
# schema, consent, lock and integrity errors must never turn into an overwrite.
CHOICES = frozenset({"conflict", "overlap", "inventoryConflict", "vaultMerge",
                     "settingsConflict", "editConflict", "semesterConflict"})
MISSING = object()


def _different(a, b, before):
    if a == b or a == before or b == before:
        return False
    if isinstance(a, dict) and isinstance(b, dict) and (
            before is MISSING or isinstance(before, dict)):
        old = before if isinstance(before, dict) else {}
        return any(_different(a.get(k, MISSING), b.get(k, MISSING), old.get(k, MISSING))
                   for k in a.keys() | b.keys())
    return True


def _collision(a, b, old, keys):
    def index(rows):
        return {tuple(r[k] for k in keys): r for r in rows}

    left, right, prior = index(a), index(b), index(old)
    for identity in left.keys() | right.keys():
        p, q, original = left.get(identity), right.get(identity), prior.get(identity)
        if not original:
            continue
        # Metadata timestamps alone do not compete with a user edit.
        def values(row):
            if row is None:
                return MISSING
            return {k: v for k, v in row.items() if k not in {
                "updated_at", "created_at", "updated", "changed_at", "stamp"}}

        if _different(values(p), values(q), values(original)):
            return True
    return False


def check_edits(local, remote, common):
    if not common or common.get("schema") != 3 or remote.get("schema") != 3:
        return
    a, b, old = [item["records"] for item in (local, remote, common)]
    for name in ("settings", "browser"):
        def preferences(r):
            return {k: v for k, v in r["portable"][name].items()
                    if k != "calix-focus-claimed-seals"}
        if _different(preferences(a), preferences(b), preferences(old)):
            raise CloudError("settingsConflict")
    for name in ("clock_scene", "exam_scene", "focus_comments", "focus_rest_alert"):
        if _different(a[name], b[name], old[name]):
            raise CloudError("settingsConflict")
    terms = [r["schedule"]["timetable_config"]["main"] for r in (a, b, old)]
    if _different(*terms):
        raise CloudError("semesterConflict")
    for group, name, keys in (
        ("schedule", "events", ("key",)),
        ("schedule", "customizations", ("event_key",)),
        ("checklist", "tasks", ("id",)),
        ("planner", "memo", ("id",)),
        (None, "grades", ("semester", "id")),
        (None, "holiday_overrides", ("day",)),
    ):
        rows = [(r[group] if group else r).get(name, []) for r in (a, b, old)]
        if _collision(*rows, keys):
            raise CloudError("editConflict")


def summary(snapshot):
    """Counts only. Do not expose the contents of either profile to the view."""
    records = snapshot["records"]
    sessions = records["focus_sessions"]
    return {
        "seconds": sum(item["seconds"] for item in sessions),
        "sessions": len(sessions),
        "events": len(records["schedule"]["events"]) +
                  len(records.get("portable", {}).get("events", [])),
        "classes": len(records["schedule"]["timetable"]),
        "items": len(records["assistant_homes"]["owned"]),
        "boxes": records["assistant_homes"]["boxes"],
    }
