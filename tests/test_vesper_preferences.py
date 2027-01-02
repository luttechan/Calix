from copy import deepcopy

import pytest

from learning_calendar import vesper_preferences as options, vesper_cloud as phone
from learning_calendar import preferences
from learning_calendar.calix_cloud_client import fingerprint
from test_calix_cloud import devices


def change(before, key, choice):
    return dict(kind="setting", id=key, base=fingerprint(before.get(key)), value=dict(choice=choice))


def test_vesper_appearance_and_profile_settings(devices):
    api = devices[0]
    settings = options.snapshot(api, "monday")
    packet = phone.capture(api, {}, [], week="monday")
    assert packet["extra"]["sharedSettings"] == settings
    assert all(packet["versions"]["setting/" + k] == fingerprint(v) for k, v in settings.items())
    new = dict(department="관광학", graduation=[2029,2], theme="aurora-dusk",
               home_clock="tide", date_era="japanese", greeting="즐거운 하루",
               attendance_visible=True, reduce_motion=True, glass=False,
               deadlines={"general": True, "urgent": False, "general_days": 5, "urgent_minutes": 45})
    old = deepcopy(api.settings)
    edits = [change(settings, k, v) for k, v in new.items()]
    assert not options.apply(api, edits)
    assert not options.apply(api, edits)
    assert {key: options.snapshot(api)[key] for key in new} == new
    assert api.settings["reminders"]["urgent_unit"] == "minutes"
    assert preferences.read_settings(api.settings_path)["date_era"] == "japanese"
    for key in ("avatar", "notifications", "nickname", "language", "developer_mode", "attendance_sync"):
        assert old.get(key) == api.settings.get(key)


@pytest.mark.parametrize("field,value", [
    ("language", "en"), ("active_db", "a"), ("department", ""), ("glass", 1),
    ("deadlines", {"general": 1}), ("theme", "other"), ("home_clock", "no-such-dial"),
    ("date_era","other"), ("attendance_visible", 1), ("developer_mode", True),
    ("graduation", [2200, 11]), ("graduation", [2000, 13]), ("graduation", [2010, True]),
    ("department", "x\ny"), ("greeting", " x "), ("notifications", True)
])
def test_unsupported_settings_cannot_change_desktop(devices, field, value):
    api = devices[0]
    old = deepcopy(api.settings)
    assert options.apply(api, [change(options.snapshot(api), field, value)]) == ["planner/setting/" + field]
    assert api.settings == old


def test_two_machines_edit_distinct_preferences(devices):
    api = devices[0]
    base = options.snapshot(api)
    api.settings["date_era"] = "dangi"
    changes = [change(base,"date_era","buddhist"), change(base,"theme","pink")]
    assert options.apply(api, changes) == ["planner/setting/date_era"]
    assert api.settings["date_era"] == "dangi" and api.settings["theme"] == "pink"
    assert options.apply(api, [changes[0], changes[0]])


def test_week_start_stages_only_a_known_supported_choice(devices):
    before = options.snapshot(devices[0],"monday")
    change_week = change(before,"week_start","sunday")
    state = {"week":"monday"}
    refused = []
    options.week_choice({"edits":[change_week]}, state, refused)
    assert state["week"] == "sunday" and not refused
    assert state["weekChange"] == {"before":"monday","after":"sunday"}
    options.week_choice({"edits":[change(before,"week_start","invalid")]},state,refused)
    assert refused == ["planner/setting/week_start"] and state["week"] == "sunday"

def test_special_days_are_strictly_boolean(devices):
    api = devices[0]
    original = options.snapshot(api)
    assert not options.apply(api,[change(original,key,True) for key in ("pilot_birthday","catholic_days")])
    api.holidays.reload()
    assert api.holidays.catholic_enabled and api.holidays.birthday_enabled
    assert options.apply(api,[change(options.snapshot(api),"pilot_birthday",0)]) == ["planner/setting/pilot_birthday"]
    assert options.apply(api,[change(original,"catholic_days",False)]) == ["planner/setting/catholic_days"]
    assert not options.apply(api,[change(options.snapshot(api),"catholic_days",False)])
    assert api.holidays.birthday_enabled and not api.holidays.catholic_enabled


def test_current_semester_snapshot_is_immutable_on_phone_switch(devices):
    from learning_calendar import timetable_terms, semester_archive
    api = devices[0]
    store = api.store
    config = store.timetable_config()
    config["confirmed"] = True
    target = "대학원 2029학년도 1학기"
    config["terms"].append({"name":target,"offDays":[]})
    with store.db:
        timetable_terms.write(store,config)
    before = options.snapshot(api)
    assert options.apply(api,[change(before,"active_term","없는 학기")]) == ["planner/setting/active_term"]
    assert not semester_archive.export_local(store)["archives"]
    switch = change(before,"active_term",target)
    assert not options.apply(api,[switch])
    assert not options.apply(api,[switch])
    assert options.snapshot(api)["active_term"] == target
    history = semester_archive.export_local(store)["archives"]
    assert len(history) == 1 and history[0]["name"] == before["active_term"]
    assert options.apply(api,[change(before,"active_term",before["active_term"])]) == ["planner/setting/active_term"]
    assert options.snapshot(api)["active_term"] == target
    assert phone.capture(api, {}, [])["extra"]["semester_history"]["archives"] == history
