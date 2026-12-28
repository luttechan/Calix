"""Explicit delete receipts for record-only sync.

A missing row is not a delete. Only record an operation at a user-facing
delete (or the old slot of a moved class), never during restore or startup.
The receipt carries a scoped ID digest, not the record's title or contents.
"""
import re
from .calix_cloud_client import CloudError, fingerprint
from . import focus_timeline

PREFIX = "calix_deleted_v1_"
HEALTH = {"planner.day", "planner.medicine", "planner.habit"}
_LIMIT = 100_000


def slot(row):
    if row["is_online"]:
        return row["semester"], "online", row["course_id"], row["title"]
    return row["semester"], row["day"], row["start_time"]


def lesson_id(row):
    # Time alone is not a deletion identity. Another PC may have put a
    # completely different class into the time slot, even before first sync.
    subject = row["course_id"] or row["title"].strip().casefold()
    return (*slot(row), subject)


# Paths and logical keys are the same ones used by the three-way merger.
# Local SQLite timetable IDs can differ on every PC.
COLLECTIONS = {
    "schedule.events": "key",
    "schedule.timetable": lesson_id,
    "checklist.tasks": "id",
    "grades": lambda r: (r["semester"], r["id"]),
    "journals": "id",
    "vault.entries": "id",
    "holiday_overrides": "day",
    "transfer.research": "id",
    "practice.plan": "id",
    "practice.record": "id",
    **{"planner." + kind: "id" for kind in
       ("memo", "book", "goal", "quote", "block", "day", "habit", "medicine")},
}


def token(scope, identity):
    return scope + ":" + fingerprint([scope, identity])


def record(db, scope, identity):
    if scope not in COLLECTIONS:
        raise ValueError(scope)
    db.execute("INSERT OR REPLACE INTO meta(key,value) VALUES (?, '1')",
               (PREFIX + token(scope, identity),))


def validate(receipts, health):
    if not isinstance(receipts, list) or len(receipts) > _LIMIT:
        raise CloudError("invalid")
    for receipt in receipts:
        if not isinstance(receipt, str):
            raise CloudError("invalid")
        scope, _, digest = receipt.partition(":")
        if (scope not in COLLECTIONS or (not health and scope in HEALTH)
                or not re.fullmatch("[0-9a-f]{64}", digest)):
            raise CloudError("invalid")
    if len(set(receipts)) != len(receipts):
        raise CloudError("invalid")


def _rows(records, scope):
    obj = records
    for key in scope.split("."):
        if not obj or key not in obj:
            return []
        obj = obj[key]
    return obj


def _id(scope, row):
    spec = COLLECTIONS[scope]
    return spec(row) if callable(spec) else row[spec]


def _index(records, scope):
    return {_id(scope, row): row for row in _rows(records, scope)}


def _active(records, receipts):
    # When a user re-creates a row (e.g. at the same time on a timetable),
    # the live row supersedes its old deletion receipt.
    active = set(receipts)
    for scope in {item.partition(":")[0] for item in active}:
        for row in _rows(records, scope):
            active.discard(token(scope, _id(scope, row)))
    return sorted(active)


def capture(store, records, transfer):
    marks = [r[0][len(PREFIX):] for r in store.db.execute(
        "SELECT key FROM meta WHERE key GLOB ?", (PREFIX + "*",))]
    if "day" not in records["planner"]:
        marks = [v for v in marks if v.partition(":")[0] not in HEALTH]
    carry(transfer, _active(dict(records, transfer=transfer), marks))


def carry(transfer, receipts):
    if receipts:
        transfer["removed"] = sorted(receipts)
    else:
        transfer.pop("removed", None)


def restore(store, transfer, health):
    # Keep local-only health receipts if this profile has not opted in.
    for row in list(store.db.execute("SELECT key FROM meta WHERE key GLOB ?", (PREFIX + "*",))):
        if health or row[0][len(PREFIX):].partition(":")[0] not in HEALTH:
            store.db.execute("DELETE FROM meta WHERE key=?", (row[0],))
    store.db.executemany("INSERT OR REPLACE INTO meta(key,value) VALUES (?, '1')",
                         [(PREFIX + v,) for v in transfer.get("removed", ())])


def receipts(records):
    return set(records.get("transfer", {}).get("removed", ()))


def needs_merge(target, other):
    """Can a fast copy be made without losing unique or earned records?"""
    marks = receipts(target)
    if not receipts(other) <= marks:
        return True
    for scope in COLLECTIONS:
        rows = _rows(other, scope)
        if rows:
            present = set(_index(target, scope))
            for row in rows:
                ident = _id(scope, row)
                if ident not in present and token(scope, ident) not in marks:
                    return True
    for name, key, fields in (
        ("focus_sessions", "id", ("seconds",)),
        ("focus_activities", "id", ()),
        ("focus_feeding", "day", ("free_used", "paid")),
        ("focus_petting", "day", ("count",)),
        ("focus_rest", "day", ("seconds",)),
    ):
        current = {r[key]: r for r in target[name]}
        for row in other[name]:
            match = current.get(row[key])
            if match is None or any(row[k] > match[k] for k in fields):
                return True
            if (name == "focus_sessions" and row.get("spans") and match["day"] == row["day"]
                    and focus_timeline.coverage(row) > focus_timeline.coverage(match)):
                return True
    for key in ("focus_stage", "focus_care_growth", "focus_room_growth_bonus",
                "focus_grape", "focus_tier_credit"):
        if int(target.get(key) or 0) < int(other.get(key) or 0):
            return True
    if target["schedule"]["timetable_config"]["main"] == other["schedule"]["timetable_config"]["main"]:
        if any(not set(other[k]).issubset(target[k]) for k in ("focus_subjects", "focus_tasks")):
            return True
    if target["orchard_fusion"]["revision"] < other["orchard_fusion"]["revision"]:
        return True
    a, b = target["assistant_homes"], other["assistant_homes"]
    if (a["route_done"] < b["route_done"]
            or a.get("route_verified", 0) < b.get("route_verified", 0)) or any(
        not set(b[key]).issubset(a[key]) for key in ("owned", "route_relics")
    ):
        return True
    bonds = target["assistant_bonds"]["companions"]
    for name, bond in other["assistant_bonds"]["companions"].items():
        if name not in bonds or bonds[name]["points"] < bond["points"]:
            return True
    for name, page in other["orchard_memory_drawer"].items():
        current = target["orchard_memory_drawer"].get(name, {})
        if any(not set(page[k]).issubset(current.get(k, ())) for k in ("earned", "seen")):
            return True
    a = target["orchard_fusion"].get("interior") or {}
    b = other["orchard_fusion"].get("interior") or {}
    for left, right in ((a, b), (a.get("building") or {}, b.get("building") or {})):
        if not set(right.get("owned", ())).issubset(left.get("owned", ())):
            return True
    from .home_stars import covers
    if not covers(target.get("orchard_stars"), other.get("orchard_stars")):
        return True
    from . import anki_rewards
    outgoing = anki_rewards.validate(target.get(anki_rewards.KEY, {}))
    for day, decks in anki_rewards.validate(other.get(anki_rewards.KEY, {})).items():
        claims = outgoing.get(day, {})
        if not decks.keys() <= claims.keys():
            return True
    def seals(row):
        return set(row.get("portable", {}).get("browser", {}).get("calix-focus-claimed-seals", "").split(",")) - {""}
    if not seals(other) <= seals(target):
        return True
    # Not opening Interpreter or Scholar on this PC must not clear the
    # other PC's library through a one-sided fast upload/download.
    local, remote = (row.get("transfer", {}).get("workspace", {}) for row in (target, other))
    if remote.get("scholar") and not local.get("scholar"):
        return True
    for kind in ("reader", "positions"):
        if not remote.get(kind, {}).keys() <= local.get(kind, {}).keys():
            return True
    here, there = (s.get("transfer", {}).get("semester", {}) for s in (target, other))
    for key, identity in (("links", lambda r: r["session_id"]),
                          ("archives", lambda r: (r["name"], r["savedAt"]))):
        known = {identity(row) for row in here.get(key, ())}
        if any(identity(row) not in known for row in there.get(key, ())):
            return True
    return False


def prepare(a, b, old):
    """Adjust only private working copies, never the authenticated originals."""
    left, right, acknowledged = receipts(a), receipts(b), receipts(old)
    for scope in COLLECTIONS:
        prior = _index(old, scope)
        for source, target, removed in ((a, b, right), (b, a, left)):
            rows = _rows(source, scope)
            if not rows:
                continue
            present = set(_index(target, scope))
            kept = []
            for row in rows:
                ident = _id(scope, row)
                if ident not in present:
                    before = prior.get(ident)
                    if removed:
                        mark = token(scope, ident)
                        unchanged = before is None or before == row
                        if scope == "schedule.timetable" and before:
                            # A restore allocates fresh, device-local SQLite ids.
                            unchanged = before == dict(row, id=before["id"])
                        # A later re-creation or surviving concurrent edit
                        # supersedes a receipt already present in the baseline.
                        if mark in removed and mark not in acknowledged and unchanged:
                            continue
                    # Missing without an explicit delete, or edited concurrently
                    # with the delete. Keep the live copy, including its edits.
                    prior.pop(ident, None)
                kept.append(row)
            rows[:] = kept
        previous = _rows(old, scope)
        previous[:] = prior.values()
    return left | right


def finish(result, marks):
    carry(result["transfer"], _active(result, marks))
