"""Portable task list definitions. Uses the same transaction as the tasks."""

from uuid import uuid4

from . import checklist_store, secure_db
from .calix_cloud_client import canonical, fingerprint
from .schedule_colors import normalize_color


def snapshot(store):
    repo = checklist_store.ChecklistStore(store)
    return dict(sections=repo.sections(),
                statuses=[dict(item, color=normalize_color(item["color"])) for item in repo.statuses()])


def _by_id(rows, cols):
    if [r["id"] for r in rows] != sorted(r["id"] for r in rows):
        raise ValueError()
    for row in rows:
        if (set(row) != cols or not row["name"].isprintable() or row["name"].strip() != row["name"]
                or ("color" in row and normalize_color(row["color"]) != row["color"])):
            raise ValueError()
    return {row["id"]: row for row in rows}


def _apply(store, edit):
    current = snapshot(store)
    change = edit["value"]
    if not isinstance(change, dict) or set(change) != {"choice"}:
        raise ValueError()
    choice = change["choice"]
    if not isinstance(choice, dict) or set(choice) != {"sections", "statuses"}:
        raise ValueError()
    if canonical(choice) == canonical(current):
        return
    if edit.get("base") != fingerprint(current):
        raise ValueError()
    checklist_store.validate_state(dict(choice, tasks=[], off_days=[], sources=[]))
    db = store.db
    for key, table in (("sections","checklist_sections"), ("statuses","checklist_statuses")):
        cols = {"id","name"} if key == "sections" else {"id","name","kind","color"}
        old = {item["id"]:item for item in current[key]}
        new = _by_id(choice[key],cols)
        # Changing a list on a phone must never discard tasks assigned on PC.
        for identifier in old.keys() - new.keys():
            ref = "section_id" if key == "sections" else "status_id"
            if db.execute(f"SELECT 1 FROM checklist_tasks WHERE {ref}=? AND trashed=0 LIMIT 1", (identifier,)).fetchone():
                raise ValueError()
            db.execute(f"UPDATE checklist_tasks SET {ref}=1 WHERE {ref}=?", (identifier,))
            if key == "statuses":
                db.execute("UPDATE checklist_tasks SET previous_status=NULL WHERE previous_status=?", (identifier,))
            db.execute(f"DELETE FROM {table} WHERE id=?", (identifier,))
        # Two lists may exchange names. Intermediate names never leave this transaction.
        for identifier in old.keys() & new.keys():
            if old[identifier]["name"] != new[identifier]["name"]:
                db.execute(f"UPDATE {table} SET name=? WHERE id=?", (uuid4().hex,identifier))
        for identifier, item in new.items():
            if key == "sections":
                db.execute("""INSERT INTO checklist_sections(id,name) VALUES(:id,:name)
                              ON CONFLICT(id) DO UPDATE SET name=excluded.name""", item)
            else:
                db.execute("""INSERT INTO checklist_statuses(id,name,color,kind) VALUES(:id,:name,:color,:kind)
                              ON CONFLICT(id) DO UPDATE SET name=excluded.name,color=excluded.color,kind=excluded.kind""", item)


def apply(store, edits):
    if not edits:
        return True
    db = store.db
    db.execute("SAVEPOINT vesper_task_lists")
    try:
        if len(edits) != 1:
            raise ValueError()
        _apply(store, edits[0])
        return True
    except (KeyError, TypeError, ValueError, OverflowError, secure_db.IntegrityError):
        db.execute("ROLLBACK TO vesper_task_lists")
        return False
    finally:
        db.execute("RELEASE vesper_task_lists")
