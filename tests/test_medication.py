"""Independent journal entries, repeat schedules and local reminder delivery."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
from types import SimpleNamespace

import pytest

from learning_calendar import planner, medication_reminders
from learning_calendar.models import KST
from learning_calendar.storage import Store

TODAY = "2028-03-01"
NOW = datetime(2028, 3, 1, 8, 15, 13, tzinfo=KST)


@pytest.fixture
def store(monkeypatch):
    monkeypatch.setattr(planner, "today_key", lambda: TODAY)
    monkeypatch.setattr(planner, "_active_minute", lambda: int(NOW.timestamp()) // 60)
    db = Store(":memory:")
    try:
        yield db
    finally:
        db.close()


def save(store, kind="day", **changes):
    if kind == "day":
        changes.setdefault("id", TODAY)
    return planner.dispatch(store, "planner.save", dict(kind=kind, item=changes, rev=planner._rev(store)))


def daily(store, **fields):
    return save(store, **fields)["journal"].get(TODAY, {})


def schedule(store, **patch):
    fields = dict(start=TODAY, name="기록 A", times=["21:30", "08:15"])
    fields.update(patch)
    return save(store, "medicine", **fields)["changed"]


def alert(store, now=NOW, payload=None, **prefs):
    settings = dict(reminders=prefs, onboarding_complete=True)
    return medication_reminders.include_medicines(SimpleNamespace(settings=settings, store=store), payload, now)


def test_checkins_need_no_unrelated_fields(store):
    assert daily(store, bed="00:00")["wake"] == ""
    daily(store, water=2)
    daily(store, meals=[1, 0, 0])
    daily(store, snacks=[{"at": "16:00"}])
    daily(store, doses=[{"state": "taken"}])
    daily(store, temperature=-2.1)
    entry = daily(store, wake="07:00")
    assert entry["bed"] == "00:00" and entry["wake"] == "07:00"
    assert entry["water"] == 2 and entry["temperature"] == -2.1
    assert entry["snacks"] == [{"at": "16:00", "menu": ""}]
    assert entry["meals"] == [1, 0, 0]
    assert not entry["doses"][0]["name"] and not entry["doses"][0]["at"]
    assert daily(store, bed="")["wake"] == "07:00"


def test_sleep_over_midnight_preserves_breakfast_and_previous_sleep(store):
    prev = "2028-02-29"
    save(store, id=prev, bed="22:15", wake="06:00", night="23:43", weather="sun")
    daily(store, meals=[1, 0, 0])
    request = dict(origin=prev, day=TODAY, wake="06:57", rev=planner._rev(store))
    result = planner.dispatch(store, "planner.wake", request)["journal"]
    assert result[TODAY]["meals"] == [1, 0, 0]
    assert result[TODAY]["bed"] == "23:43" and result[TODAY]["wake"] == "06:57"
    assert not result[prev]["night"] and result[prev]["bed"] == "22:15"
    assert result[prev]["weather"] == "sun"
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.wake", request)


@pytest.mark.parametrize("origin,bed,wake", [("2028-02-29", "22:10", "07:45"), (TODAY, "01:10", "09:10")])
def test_quick_sleep_move(store, origin, bed, wake):
    save(store, id=origin, **({"bed": bed} if origin != TODAY else {"night": bed}))
    snapshot = planner.dispatch(store, "planner.wake", dict(
        origin=origin, day=TODAY, wake=wake, rev=planner._rev(store)))["journal"]
    assert snapshot[TODAY]["bed"] == bed and snapshot[TODAY]["wake"] == wake
    assert not snapshot[TODAY]["night"]
    if origin != TODAY:
        assert origin not in snapshot


def test_sleep_conflict_is_non_destructive(store):
    prev = "2028-02-29"
    save(store, id=prev, night="23:20")
    daily(store, wake="07:09")
    before = planner.export_records(store)
    with pytest.raises(ValueError):
        planner.dispatch(store, "planner.wake", dict(
            origin=prev, day=TODAY, wake="08:15", rev=planner._rev(store)))
    assert planner.export_records(store) == before


def test_reminder_slots_once_per_local_day_and_optional_end(store):
    schedule(store, until="2028-03-02")
    assert not alert(store, NOW - timedelta(minutes=1))
    assert not alert(store, enabled=False)
    first = alert(store, NOW.astimezone(timezone.utc))
    assert first["events"][0]["kind"] == "medicine"
    assert first["events"][0]["due_at"] == "2028-03-01T08:15:00+09:00"
    assert first["events"][0]["title"] == ""
    assert "기록 A" not in json.dumps(first, ensure_ascii=False)
    assert not alert(store, NOW + timedelta(seconds=30))
    assert not alert(store, NOW.replace(hour=9))
    assert alert(store, NOW.replace(hour=21, minute=30))["total"] == 1
    assert alert(store, NOW + timedelta(days=1))["total"] == 1
    assert not alert(store, NOW + timedelta(days=2))
    assert "기록 A" not in store.get_meta(medication_reminders.HISTORY)


def test_endless_until_paused_or_deleted(store):
    ident = schedule(store, showName=True)
    assert alert(store)["events"][0]["title"] == "기록 A"
    save(store, "medicine", id=ident, paused=True)
    assert not alert(store, NOW+timedelta(days=1))
    save(store, "medicine", id=ident, paused=False)
    assert alert(store, NOW+timedelta(days=400), sound=False)["sound"] == ""
    planner.dispatch(store, "planner.delete", dict(kind="medicine", id=ident, rev=planner._rev(store)))
    assert not alert(store, NOW+timedelta(days=401))


def test_minute_boundary_and_stale_alerts(store):
    schedule(store, times=["23:59"], until=TODAY)
    next_day = NOW.replace(day=2, hour=0, minute=0)
    assert alert(store, next_day)["events"][0]["due_at"].startswith(TODAY)
    assert not alert(store, next_day)
    schedule(store, times=["08:00"])
    assert not alert(store, NOW)


@pytest.mark.parametrize("state", ["taken", "skipped"])
def test_checked_slot_suppressed_and_records_are_snapshots(store, state):
    old = planner.export_records(store)
    old.pop("medicine")
    ident = schedule(store)
    doses = [{"name":"기록 A", "state":state, "medicine":ident, "slot":"08:15"}]
    entry = daily(store, doses=doses)
    assert not alert(store)
    assert alert(store, NOW.replace(hour=21, minute=30))
    with pytest.raises(ValueError):
        daily(store, doses=doses*2)
    save(store, "medicine", id=ident, name="기록 B", times=["11:00"])
    saved = planner.export_records(store)
    with store.db:
        planner.restore_records(store, old)
    assert planner.export_records(store) == saved
    planner.dispatch(store, "planner.delete", dict(kind="medicine", id=ident, rev=planner._rev(store)))
    assert daily(store, water=1)["doses"] == entry["doses"]
    with store.db:
        planner.restore_records(store, saved)
    assert planner.export_records(store) == saved


def test_deadline_and_medication_share_notification(store):
    schedule(store)
    schedule(store, name="기록 B", showName=True)
    deadline = dict(total=1, urgent=True, events=[dict(key="hw",kind="assignment")])
    initial = deepcopy(deadline)
    result = alert(store, payload=deadline)
    assert result["events"][0]["key"] == "hw"
    assert result["total"] == 3 and result["urgent"]
    assert "기록 B" in [r.get("title") for r in result["events"]]
    assert initial == deadline
    assert alert(store, payload=deadline) == initial


@pytest.mark.parametrize("patch", [
    dict(times=[]), dict(times=["08:14", "08:14"]), dict(times=["08:61"]), dict(times=[None]),
    dict(times=[f"10:{m:02}" for m in range(9)]), dict(until="2028-02-29"),
    dict(start="2028-02-31"), dict(paused=1), dict(showName=0), dict(name=" "),
])
def test_bad_schedule_rejected(store, patch):
    with pytest.raises(ValueError):
        schedule(store, **patch)
    assert planner.export_records(store)["medicine"] == []


@pytest.mark.parametrize("dose", [
    {}, dict(state="yes"), dict(state="skipped", at="08:00"),
    dict(state="taken", medicine="a"*32, slot="08:10"),
    dict(state="taken", at="25:10"), dict(state="taken", note="x"*161),
])
def test_bad_log_rejected(store, dose):
    with pytest.raises(ValueError):
        daily(store, doses=[dose])
    assert not planner.export_records(store)["day"]


def test_backfill_is_independent_and_health_survives_legacy_restore(store):
    today = daily(store, alcohol="no", water=2, night="23:45")
    old = planner.export_records(store)
    del old["medicine"]
    for k in ("doses", "night", "readings", "alcohol"):
        del old["day"][0][k]
    yesterday = "2028-02-29"
    readings = [dict(kind="glucose", value=100, at="06:50"),
                dict(kind="pressure", systolic=102, diastolic=62),
                dict(kind="glucose", value=5.25, unit="mmol/L", context="after", at="12:45", note="점심 뒤"),
                dict(kind="pressure", systolic=114, diastolic=68, pulse=74, at="21:30")]
    row = save(store, id=yesterday, readings=readings)["journal"][yesterday]
    assert row["readings"][1]["pulse"] is None and row["alcohol"] == ""
    assert row["readings"][2]["value"] == 5.25 and not row["readings"][1]["at"]
    assert row["readings"][0]["unit"] == "mg/dL"
    result = save(store, id=yesterday, alcohol="yes", doses=[{"state":"taken"}])
    assert result["journal"][TODAY] == today
    assert result["journal"][yesterday]["readings"] == row["readings"]
    snapshot = planner.export_records(store)
    for records in (old, snapshot):
        with store.db:
            planner.restore_records(store, records)
        plan = planner.dispatch(store, "planner.read", {"day": yesterday})
        assert plan["journal"][yesterday] == result["journal"][yesterday]
        assert planner.dispatch(store, "planner.read", {})["journal"][TODAY] == today
    active = save(store, id=yesterday, alcohol="")
    assert active["journal"][yesterday]["alcohol"] == ""
    assert len(active["journal"][yesterday]["readings"]) == 4
    with pytest.raises(ValueError):
        save(store, id="2028-03-02", alcohol="yes")


@pytest.mark.parametrize("data", [
    {"alcohol": True}, {"alcohol":"unknown"}, {"readings":[False]},
    {"readings":[{"kind":"glucose", "value":float("nan")}]},
    {"readings":[{"kind":"glucose", "value":True}]},
    {"readings":[{"kind":"glucose", "value":5.456}]},
    {"readings":[{"kind":"glucose", "value":100, "unit":"invalid"}]},
    {"readings":[{"kind":"pressure", "systolic":110, "diastolic":0}]},
    {"readings":[{"kind":"pressure", "systolic":110, "pulse":77}]},
    {"readings":[{"kind":"pressure", "systolic":110, "diastolic":67, "at":"25:10"}]},
])
def test_invalid_health_edit_never_replaces_previous_records(store, data):
    before = daily(store, water=1, alcohol="yes")
    with pytest.raises(ValueError):
        daily(store, **data)
    assert planner.dispatch(store,"planner.read",{})["journal"][TODAY] == before


def test_new_or_resumed_reminder_does_not_backfill_alerts(store, monkeypatch):
    ident = schedule(store, times=["08:14", "08:15", "08:17", "08:19"])
    first = alert(store)
    assert first["total"] == 1
    assert first["events"][0]["key"].endswith("08:15")
    save(store, "medicine", id=ident, paused=True)
    monkeypatch.setattr(planner, "_active_minute", lambda: int(NOW.timestamp()) // 60 + 3)
    save(store, "medicine", id=ident, paused=False)
    assert alert(store, NOW + timedelta(minutes=3)) is None
    assert alert(store, NOW + timedelta(minutes=4))["total"] == 1
