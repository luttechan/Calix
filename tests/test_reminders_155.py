from datetime import datetime, timedelta
from pathlib import Path
import json
import sys
import pytest
from learning_calendar.models import Course, Event, KST
from learning_calendar.reminders import DEFAULTS, validate, pending, check

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI

NOW = datetime(2026, 11, 2, 12, tzinfo=KST)


def event(key, minutes, kind="assignment", completed=False):
    return Event(
        key,
        1,
        "수업",
        kind,
        key,
        (NOW + timedelta(minutes=minutes)).isoformat(),
        completed,
    )


@pytest.fixture
def api(tmp_path):
    value = EngineAPI(tmp_path)
    value.settings.update(onboarding_complete=True, reminders=DEFAULTS.copy())
    yield value
    value.close()


def save(api, events):
    api.store.apply_batch(
        [Course(1, "수업")],
        {(1, k): [e for e in events if e.kind == k] for k in ("assignment", "movie")},
    )


def test_due_boundaries_skip_done_overdue_and_unsupported_types():
    events = [
        event("past", -1),
        event("now", 0),
        event("edge", 60),
        event("general", 61, "movie"),
        event("later", 1441),
        event("done", 10, completed=True),
        event("task", 10, "task"),
    ]
    rows = pending(events, DEFAULTS, NOW)
    assert [(e.key, stage) for e, stage, _ in rows] == [
        ("edge", "urgent"),
        ("general", "general"),
    ]


def test_custom_minutes_days_and_independent_event_types():
    settings = validate(dict(urgent_minutes=17, general_days=3, assignments=False))
    rows = pending(
        [
            event("assignment", 1),
            event("video", 17, "movie"),
            event("day3", 4320, "movie"),
            event("day4", 4321, "movie"),
        ],
        settings,
        NOW,
    )
    assert [(e.key, stage) for e, stage, _ in rows] == [
        ("video", "urgent"),
        ("day3", "general"),
    ]


def test_today_option_uses_local_date():
    settings = validate(dict(urgent=False, general_days=0))
    assert [
        e.key
        for e, _, _ in pending(
            [event("today", 700), event("tomorrow", 721)], settings, NOW
        )
    ] == ["today"]


def test_timer_deduplicates_but_explicit_sync_repeats(api):
    save(api, [event("video", 50, "movie"), event("assignment", 70)])
    first = check(api, "startup", NOW)
    assert first["urgent"] and first["sound"] == "crit" and first["total"] == 2
    assert {e["kind"] for e in first["events"]} == {"assignment", "movie"}
    assert check(api, "timer", NOW) is None
    assert check(api, "sync", NOW)["total"] == 2


def test_general_escalates_once_to_critical(api):
    save(api, [event("video", 61, "movie")])
    assert check(api, "startup", NOW)["sound"] == "1"
    assert check(api, "timer", NOW + timedelta(minutes=1))["sound"] == "crit"
    assert check(api, "timer", NOW + timedelta(minutes=2)) is None


def test_startup_disabled_seeds_existing_thresholds_without_showing(api):
    save(api, [event("task", 61)])
    api.settings["reminders"].update(startup=False, sync=False)
    assert check(api, "startup", NOW) is None
    assert check(api, "timer", NOW) is None
    assert check(api, "sync", NOW) is None
    assert check(api, "timer", NOW + timedelta(minutes=1))["urgent"]


def test_disabled_and_sound_off(api):
    save(api, [event("video", 10, "movie")])
    api.settings["reminders"]["enabled"] = False
    assert check(api, "startup", NOW) is None
    api.settings["reminders"].update(enabled=True, sound=False)
    assert check(api, "startup", NOW)["sound"] == ""


def test_settings_persist_and_reject_invalid_partial_updates(tmp_path):
    api = EngineAPI(tmp_path)
    chosen = validate(
        dict(
            startup=False,
            sync=True,
            urgent_minutes=37,
            general_days=5,
            track="10",
            volume=0.3,
        )
    )
    api.dispatch("reminders.save", chosen)
    api.close()
    api = EngineAPI(tmp_path)
    assert api.bootstrap()["preferences"]["reminders"] == chosen
    for bad in [
        dict(urgent_minutes=0),
        dict(general_days=True),
        dict(volume=float("nan")),
        dict(track="../x"),
        dict(enabled=1),
    ]:
        with pytest.raises(ValueError):
            api.dispatch("reminders.save", bad)
    assert api.bootstrap()["preferences"]["reminders"] == chosen
    api.close()


def test_urgent_unit_persistence_and_legacy_settings(tmp_path):
    assert validate({"urgent_minutes": 35})["urgent_unit"] == "minutes"
    assert validate({"urgent_minutes": 120})["urgent_unit"] == "hours"
    with pytest.raises(ValueError):
        validate({"urgent_minutes": 35, "urgent_unit": "hours"})

    api = EngineAPI(tmp_path)
    api.dispatch("reminders.save", {"urgent_minutes": 60, "urgent_unit": "minutes"})
    persisted = json.loads(api.settings_path.read_text(encoding="utf-8"))
    assert persisted["reminders"]["urgent_minutes"] == 60
    assert "urgent_unit" not in persisted["reminders"]
    api.close()
    api = EngineAPI(tmp_path)
    try:
        assert api.bootstrap()["preferences"]["reminders"]["urgent_unit"] == "minutes"
    finally:
        api.close()


def test_mixed_reminder_marks_only_urgent_rows(api):
    save(api, [event("soon", 45), event("later", 90, "movie")])
    payload = check(api, "startup", NOW)
    assert payload["urgent"]
    assert [(row["key"], row["urgent"]) for row in payload["events"]] == [
        ("soon", True), ("later", False),
    ]


def test_ledger_survives_restart_and_new_deadline_is_not_lost(tmp_path):
    api = EngineAPI(tmp_path)
    api.settings.update(onboarding_complete=True, reminders=DEFAULTS.copy())
    save(api, [event("video", 90, "movie")])
    assert check(api, "timer", NOW)
    api.close()
    api = EngineAPI(tmp_path)
    api.settings.update(onboarding_complete=True, reminders=DEFAULTS.copy())
    assert check(api, "timer", NOW) is None
    save(api, [event("video", 91, "movie")])
    assert check(api, "timer", NOW)
    api.close()


def test_payload_and_history_are_bounded(api):
    save(api, [event(f"video{i}", 30, "movie") for i in range(120)])
    payload = check(api, "startup", NOW)
    assert payload["total"] == 120 and len(payload["events"]) == 50
    history = {f"old{i}": NOW.timestamp() - 20 * 86400 for i in range(2500)}
    api.store.set_meta("reminder_history", json.dumps(history))
    check(api, "startup", NOW)
    assert len(json.loads(api.store.get_meta("reminder_history"))) <= 2000


def test_all_alarm_tracks_and_ui_browser_settings_are_packaged():
    root = Path(__file__).resolve().parents[1]
    for name in [*[f"{i}.mp3" for i in range(1, 11)], "crit.mp3"]:
        assert (root / "asset/alarm" / name).stat().st_size > 1000
    config = json.loads(
        (root / "desktop/src-tauri/tauri.conf.json").read_text(encoding="utf-8")
    )
    args = config["app"]["windows"][0]["additionalBrowserArgs"]
    assert "--autoplay-policy=no-user-gesture-required" in args
    assert args in (root / "desktop/src-tauri/src/reminder.rs").read_text(
        encoding="utf-8"
    )
    native = root / "desktop/src-tauri/src"
    windows = (native / "main.rs").read_text(encoding="utf-8")
    helper = windows.split("fn ui_window<", 1)[1].split("\n}", 1)[0]
    assert ".additional_browser_args(reminder::UI_ARGS)" in helper
    assert "UI_PROFILE.get()" in helper and ".data_directory(profile.clone())" in helper
    assert 'ui_window(app, CONSOLE_WINDOW, "developer-console.html")' in windows
    for file, call in (
        ("auth.rs", 'crate::ui_window(&app, "login", page)'),
        ("reminder.rs", 'crate::ui_window(app, "reminder", "reminder.html")'),
        ("focus_widget.rs", 'crate::ui_window(app, WINDOW, "focus-widget.html")'),
    ):
        assert call in (native / file).read_text(encoding="utf-8")


def test_seven_day_sync_includes_video_and_assignment(api):
    api.settings["reminders"].update(general_days=7)
    save(api, [event("video7", 7*1440, "movie"), event("assignment7", 7*1440), event("later", 7*1440+1), event("done", 1, completed=True)])
    payload=check(api, "sync", NOW)
    assert payload["total"]==2
    assert {row["key"] for row in payload["events"]}=={"video7", "assignment7"}
    assert not payload["urgent"]


@pytest.mark.parametrize("muted,expected", [("urgent", "general"), ("general", "urgent")])
def test_today_mute_filters_only_the_selected_stage(api, muted, expected):
    save(api, [event("urgent", 30), event("general", 70)])
    epoch_day = int((NOW.timestamp() + 9 * 3600) // 86400)
    (api.folder / f"reminder-muted-{muted}").write_text(str(epoch_day), encoding="ascii")
    for trigger in ("startup", "sync"):
        payload = check(api, trigger, NOW)
        assert [item["key"] for item in payload["events"]] == [expected]
    history = api.store.get_meta("reminder_history")
    assert all(not key.startswith(muted + "|") for key in json.loads(history))


def test_today_mute_expires_at_korean_midnight(api):
    midnight = NOW.replace(hour=0) + timedelta(days=1)
    save(api, [event("after_midnight", 779)])
    (api.folder / "reminder-muted-urgent").write_text(
        str(int((NOW.timestamp() + 9 * 3600) // 86400)), encoding="ascii"
    )
    assert check(api, "timer", midnight - timedelta(seconds=1)) is None
    assert check(api, "timer", midnight)["urgent"] is True
