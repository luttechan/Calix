"""Profile-local shifts and terms. The cloud snapshot includes them only with finance consent."""
from __future__ import annotations

from datetime import date
from contextlib import nullcontext
import json
import re
import uuid

from . import planner

KEY = "work_pay_v1"
INVALID = "근무 기록을 확인하세요."
STALE = "다른 곳에서 근무 기록이 변경됐습니다. 다시 불러오세요."
MAX_SHIFTS = 20_000


def _check(condition):
    if not condition:
        raise ValueError(INVALID)


def _obj(row, keys):
    _check(isinstance(row, dict) and set(row) == set(keys.split()))


def _date(day):
    _check(isinstance(day, str) and len(day) == 10 and "1900" <= day < "2201")
    _check(date.fromisoformat(day).isoformat() == day)
    return day


def _time(text):
    planner._clock(text, "근무 시각을 확인하세요.")
    return int(text[:2]) * 60 + int(text[3:])


def _span(row):
    start = _time(row["start"])
    length = (_time(row["end"]) - start) % 1440
    _check(length > 0)
    planner._integer(row["pause"], 0, length - 1)
    return start, start + length


def _job(row):
    _obj(row, "id name kind terms archived")
    planner._id(row["id"])
    planner._text(row["name"], 48, required=True)
    planner._choice(row["kind"], ("job", "scholarship"))
    planner._flag(row["archived"])
    terms = planner._list(row["terms"], 240)
    _check(bool(terms))
    previous = ""
    for term in terms:
        _obj(term, "from basis amount minimum deduction holiday days normalDays start end pause" +
             (" scale" if isinstance(term, dict) and "scale" in term else ""))
        planner._choice(term.get("scale", "minimum"), ("minimum", "campus", "offsite"))
        stamp = _date(term["from"])
        _check(stamp > previous)
        if not previous:
            _check(stamp == "1900-01-01")
        previous = stamp
        basis = planner._choice(term["basis"], ("hour", "day", "week", "month"))
        if planner._flag(term["minimum"]):
            _check(basis == "hour")
        planner._integer(term["amount"], 0 if term["minimum"] else 1, 999_999_999)
        planner._integer(term["deduction"], 0, 10_000)
        planner._choice(term["holiday"], ("auto", "included", "none"))
        planner._integer(term["days"], 1, 7)
        planner._integer(term["normalDays"], 1, 7)
        _span(term)
    return row


def _shift(row):
    _obj(row, "id job day start end pause pauseAt overtime adjustment done cover reason note")
    planner._id(row["id"])
    planner._id(row["job"])
    _date(row["day"])
    start, end = _span(row)
    planner._integer(row["pauseAt"], 0, end - start - row["pause"])
    extra = row["overtime"]
    if extra is not None:
        _obj(extra, "start end factor pause pauseAt rate")
        a, b = _span(extra)
        if a < start:
            a, b = a + 1440, b + 1440
        _check(end <= a and b <= start + 1440)
        planner._integer(extra["pauseAt"], 0, b - a - extra["pause"])
        planner._integer(extra["factor"], 100, 500)
        planner._integer(extra["rate"], 0, 9_999_999)
    planner._integer(row["adjustment"], -99_999_999, 99_999_999)
    planner._flag(row["done"])
    planner._flag(row["cover"])
    planner._choice(row["reason"], ("", "cancelled", "sick", "deleted"))
    planner._text(row["note"], 240, lines=True)
    return row


def _periods(shift):
    origin = date.fromisoformat(shift["day"]).toordinal() * 1440
    start, end = _span(shift)
    yield origin + start, origin + end
    if shift["overtime"]:
        a, b = _span(shift["overtime"])
        if a < start:
            origin += 1440
        yield origin + a, origin + b


def _rate(year, amount):
    _check(isinstance(year, str) and re.fullmatch(r"(?:19|20|21|22)[0-9]{2}(?::(?:campus|offsite))?", year)
           and year[:4] <= "2201")
    planner._integer(amount, 1, 9_999_999)


def validate(records):
    _obj(records, "jobs shifts rates")
    ids = set()
    for row in planner._list(records["jobs"], 128):
        job = _job(row)
        _check(job["id"] not in ids)
        ids.add(job["id"])
    seen = set()
    periods = []
    for row in planner._list(records["shifts"], MAX_SHIFTS):
        item = _shift(row)
        _check(item["id"] not in seen and item["job"] in ids)
        seen.add(item["id"])
        if not item["reason"]:
            periods.extend(_periods(item))
    periods.sort()
    if any(right[0] < left[1] for left, right in zip(periods, periods[1:])):
        raise ValueError("다른 근무와 시간이 겹칩니다.")
    _check(isinstance(records["rates"], dict))
    for year, rate in records["rates"].items():
        _rate(year, rate)
    return records


def export_local(store):
    raw = store.get_meta(KEY)
    if not raw:
        return dict(jobs=[], shifts=[], rates={})
    return json.loads(raw)["records"]


def restore(store, records):
    # Caller owns the backup transaction. Rotate the revision to invalidate open editors.
    rev = uuid.uuid4().hex
    store.set_meta(KEY, json.dumps(dict(rev=rev, records=validate(records)),
                                   ensure_ascii=False, separators=(",", ":")), _commit=False)
    return rev


def _change(records, change):
    _check(isinstance(change, dict) and len(change) == 1)
    if "rate" in change:
        entry = change["rate"]
        _obj(entry, "year value")
        _rate(entry["year"], 1 if entry["value"] is None else entry["value"])
        if entry["value"] is None:
            records["rates"].pop(entry["year"], None)
        else:
            records["rates"][entry["year"]] = entry["value"]
        return
    if "editShifts" in change or "addShifts" in change:
        # A batch has one intent. Never turn an update into an insert or
        # replace an existing record when creating shifts from a date range.
        editing = "editShifts" in change
        items = change["editShifts" if editing else "addShifts"]
        rows = [_shift(r) for r in planner._list(items, MAX_SHIFTS if editing else 3660)]
        _check(rows and len({r["id"] for r in rows}) == len(rows))
        indexed = {r["id"]: r for r in records["shifts"]}
        if any((r["id"] in indexed) != editing for r in rows):
            raise ValueError(STALE)
        if not editing and len(indexed) + len(rows) > MAX_SHIFTS:
            raise ValueError("근무 기록은 20,000건까지 저장할 수 있습니다.")
        indexed.update((r["id"], r) for r in rows)
        records["shifts"] = list(indexed.values())
        return
    if "job" in change:
        rows = [_job(change["job"])]
        key = "jobs"
    elif "shifts" in change:
        rows = [_shift(row) for row in planner._list(change["shifts"], 3660)]
        _check(rows and len({row["id"] for row in rows}) == len(rows))
        key = "shifts"
    else:
        raise ValueError(INVALID)
    indexed = {row["id"]: row for row in records[key]}
    for row in rows:
        if key == "shifts" and len(rows) > 1 and row["id"] in indexed:
            raise ValueError(STALE)
        indexed[row["id"]] = row
    records[key] = list(indexed.values())


def dispatch(store, method, p):
    scope = planner.context(store)
    if p.get("context") != scope:
        raise ValueError(planner.STALE)
    if method not in ("workPay.read", "workPay.change"):
        raise ValueError(INVALID)
    writing = method == "workPay.change"
    own_transaction = writing and not store.db.in_transaction
    with store.db if own_transaction else nullcontext():
        if own_transaction:
            store.db.execute("BEGIN IMMEDIATE")
        raw = store.get_meta(KEY)
        stored = json.loads(raw) if raw else dict(rev="", records=dict(jobs=[], shifts=[], rates={}))
        records, rev = stored["records"], stored["rev"]
        if writing:
            if p.get("rev") != scope + rev:
                raise ValueError(STALE)
            _change(records, p.get("change"))
            rev = restore(store, records)
        return dict(rev=scope + rev, **records)
