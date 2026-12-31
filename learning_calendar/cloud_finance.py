"""Optional, profile-local consent and reconciliation for Aurora ledger records."""
from collections import defaultdict

from . import household, work_pay
from .calix_cloud_client import CloudError


def enabled(store):
    from .cloud_snapshot import consent

    choice = consent(store)
    return choice.get("allowed") is True and choice.get("finance") is True


def capture(store):
    if not enabled(store) or not (store.get_meta(household.KEY) or store.get_meta(work_pay.KEY)):
        return None
    return validate({"household": household.export_local(store), "work_pay": work_pay.export_local(store)})


def validate(data):
    if not isinstance(data, dict) or set(data) != {"household", "work_pay"}:
        raise CloudError("invalid")
    try:
        book = household.validate(data["household"])
        pay = work_pay.validate(data["work_pay"])
        jobs = {job["id"] for job in pay["jobs"]}
        if any(e["origin"] == "job" and not e["removed"] and e["ref"] not in jobs for e in book["entries"]):
            raise CloudError("invalid")
    except (TypeError, ValueError, KeyError, IndexError, AttributeError, OverflowError):
        raise CloudError("invalid") from None
    return data


def restore(store, data):
    if not enabled(store):
        return
    validate(data)
    for name, module in (("household", household), ("work_pay", work_pay)):
        if data[name] != module.export_local(store):
            module.restore(store, data[name])


_MISSING = object()


def _pick(left, right, prior, direction):
    if left == right or left == prior:
        return right
    if right == prior:
        return left
    if direction not in ("upload", "download"):
        raise CloudError("financeConflict")
    return left if direction == "upload" else right


def _fields(left, right, prior, direction):
    result = {}
    for name in sorted(left.keys() | right.keys()):
        value = _pick(left.get(name, _MISSING), right.get(name, _MISSING),
                      prior.get(name, _MISSING), direction)
        if value is not _MISSING:
            result[name] = value
    return result


def _row_key(table, row):
    if table == "budgets":
        return row["month"], row["category"]
    if table == "tuition":
        return row["term"]
    if table == "terms":
        return row["from"]
    return row["id"]


def _rows(table, left, right, prior, direction):
    pc, cloud, old = ({_row_key(table, row): row for row in rows}
                      for rows in (left, right, prior))
    result = []
    for key in dict.fromkeys([*cloud, *pc]):
        a, b, prev = pc.get(key), cloud.get(key), old.get(key)
        # Entries and shifts have explicit removal flags. A missing row alone
        # is never a delete. Effective-dated pay terms can be reset in place.
        if table == "terms" and prev and (not a or not b):
            row = _pick(a, b, prev, direction)
        elif not a or not b or a == b or a == prev or b == prev:
            row = b if not a or a == prev and b else a
        else:
            before = prev or {}
            if table in ("budgets", "tuition"):
                a = dict(a, id=b["id"])
            if table == "jobs":
                terms = _rows("terms", a["terms"], b["terms"], before.get("terms", []), direction)
                a, b = dict(a, terms=terms), dict(b, terms=terms)
            if table == "entries" and a["removed"] != b["removed"]:
                row = _pick(a, b, prev, direction)
            elif table == "shifts" and a["reason"] != b["reason"]:
                row = _pick(a, b, prev, direction)
            else:
                row = _fields(a, b, before, direction)
        if row is not None:
            result.append(row)
    if table == "terms":
        result.sort(key=lambda row: row["from"])
    return result


def _receipts(book, pc, direction):
    # Two computers may post the same bill independently. Keep one active
    # posting for the slot, retaining the other ID as a deletion receipt.
    postings = {}
    awards = defaultdict(list)
    for i, entry in enumerate(book["entries"]):
        if entry["removed"] or entry["origin"] == "manual":
            continue
        slot = entry["origin"], entry["ref"], entry["stamp"]
        if slot in postings:
            j = postings[slot]
            old = book["entries"][j]
            if dict(entry, id=old["id"]) != old:
                if not direction:
                    raise CloudError("financeConflict")
                take_new = (entry["id"] in pc) == (direction == "upload")
            else:
                take_new = False
            remove = j if take_new else i
            book["entries"][remove] = dict(book["entries"][remove], removed=True)
            if not take_new:
                continue
        postings[slot] = i
    for (origin, ref, _), index in postings.items():
        if origin == "award":
            awards[ref].append(book["entries"][index])
    for i, award in enumerate(book["awards"]):
        if award["method"] != "cash" or award["state"] not in ("won", "paid"):
            continue
        payments = awards[award["id"]]
        if payments and sum(row["amount"] for row in payments) == award["amount"]:
            book["awards"][i] = dict(award, state="paid", payment=max(row["day"] for row in payments))
        elif award["state"] == "paid":
            book["awards"][i] = dict(award, state="won", payment="")


def merge(left, right, prior, direction=None):
    # No payload means an old client or disabled sync, never an empty ledger.
    if left is None or right is None or left == right:
        return right if left is None else left
    prior = prior or {}
    book = {name: _rows(name, left["household"][name], right["household"][name],
                        prior.get("household", {}).get(name, []), direction)
            for name in household.TABLES}
    _receipts(book, {e["id"] for e in left["household"]["entries"]}, direction)
    a, b, old = left["work_pay"], right["work_pay"], prior.get("work_pay", {})
    pay = {name: _rows(name, a[name], b[name], old.get(name, []), direction)
           for name in ("jobs", "shifts")}
    pay["rates"] = _fields(a["rates"], b["rates"], old.get("rates", {}), direction)
    try:
        return validate({"household": book, "work_pay": pay})
    except CloudError:
        # Overlapping shifts, excess payments and invalid cross-references
        # cannot be fixed by silently dropping either computer's records.
        raise CloudError("financeReview") from None
