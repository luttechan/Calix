"""Exercise the actual service class with offline collaborators."""

import ast
import json
import logging
import sys
import secrets
import threading
from pathlib import Path
from types import SimpleNamespace

import pytest
from PySide6.QtCore import QObject, Signal, QTimer, QProcess, QProcessEnvironment

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "desktop"))
from engine_diagnostics import Diagnostics


@pytest.fixture
def service(tmp_path):
    tree = ast.parse((ROOT / "desktop/engine_runtime.py").read_text(encoding="utf-8"))
    definition = next(
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.ClassDef) and node.name == "Service"
    )
    output = []
    from engine_api import EngineAPI

    api = EngineAPI(tmp_path)
    namespace = dict(
        api=api,
        QObject=QObject,
        Signal=Signal,
        QTimer=QTimer,
        QProcess=QProcess,
        QProcessEnvironment=QProcessEnvironment,
        diagnostics=Diagnostics(),
        json=json,
        logging=logging,
        sys=sys,
        ROOT=ROOT,
        folder=tmp_path,
        emit=output.append,
        secrets=secrets,
        threading=threading,
    )
    exec(
        compile(
            ast.Module(body=[definition], type_ignores=[]), "engine_runtime.py", "exec"
        ),
        namespace,
    )
    instance = namespace["Service"](lambda active: None)
    yield instance, output
    api.close()


def test_source_code_link_is_pinned_to_running_version(service, monkeypatch):
    import webbrowser
    from learning_calendar import __version__

    instance, output = service
    urls = []
    monkeypatch.setattr(webbrowser, "open", lambda url: urls.append(url) or True)
    instance.handle(dict(id=11, method="app.open", params={"page": "sourceCode"}))
    assert next(row for row in output if row.get("id") == 11)["result"] is True
    assert urls == [f"https://github.com/luttechan/Calix/archive/refs/tags/v{__version__}.zip"]
    instance.handle(dict(id=12, method="app.open", params={"page": "https://example.invalid"}))
    assert next(row for row in output if row.get("id") == 12).get("error")
    assert len(urls) == 1


def test_report_link_uses_studio_tech_support_and_never_sends_user_data(service, monkeypatch):
    import webbrowser
    instance, output = service
    seen = []
    monkeypatch.setattr(webbrowser, "open", lambda url: seen.append(url) or True)
    instance.handle(dict(id=42, method="app.open", params={"page": "report-bug", "message": "not included"}))
    assert seen == ["https://lutein-studio.org/contact/?type=tech&product=calix"]
    assert next(row for row in output if row.get("id") == 42)["result"]
    monkeypatch.setattr(webbrowser, "open", lambda url: False)
    instance.handle(dict(id=43, method="app.open", params={"page": "report-bug"}))
    assert next(row for row in output if row.get("id") == 43)["error"]


@pytest.fixture
def powered_service(service):
    from engine_windows_session import TimerPower

    instance, events = service
    api = instance.handle.__globals__["api"]
    flags = []
    instance.timer_power = TimerPower(lambda value: flags.append(value) or 0x80000000)

    class Deadline:
        milliseconds = 0

        def start(self, ms):
            self.milliseconds = ms

        def stop(self):
            self.milliseconds = 0

        def isActive(self):
            return self.milliseconds > 0

    instance.exam_deadline = Deadline()

    def call(method="focus.command", **params):
        ident = len(events) + 100
        instance.handle(dict(id=ident, method=method, params=params))
        response = next(x for x in events if x.get("id") == ident)
        assert "error" not in response, response
        return response["result"]

    return instance, api, flags, call


@pytest.mark.parametrize("mode", ["free", "pomodoro"])
def test_screen_and_system_power_follow_measurement_not_the_view(powered_service, mode):
    service, api, flags, call = powered_service
    call(action="begin", mode=mode, work=1, short=1, long=1)
    assert flags == [0x80000003]
    call("focus.state")
    service.tick_focus()
    call(action="nap_start")
    call(action="nap_end")
    assert flags == [0x80000003]
    call(action="pause")
    assert flags[-1] == 0x80000000
    call(action="start")
    assert flags[-1] == 0x80000003
    if mode == "pomodoro":
        api.focus.elapsed = 59.9
        api.focus.mark -= 0.2
        service.tick_focus()
        assert not api.focus.running
        assert flags[-1] == 0x80000000
        call(action="next")
        call(action="start")
        assert api.focus.phase == "break" and flags[-1] == 0x80000003
    call(action="reset")
    assert flags == [0x80000003, 0x80000000] * (3 if mode == "pomodoro" else 2)


def test_power_on_anki_reader_and_pending_exit(powered_service, monkeypatch):
    from engine_reader import StudyLink
    service, api, flags, _ = powered_service
    service.apply_anki_review("영단어")
    assert flags == [0x80000003]
    service.apply_anki_review(None)
    assert flags[-1] == 0x80000000
    reader = StudyLink(api, service.sync_timer_power)
    reader.request("document", "start")
    assert flags[-1] == 0x80000003
    reader.request("document", "stop")
    assert flags[-1] == 0x80000000
    reader.request("document2", "start")
    assert flags[-1] == 0x80000003
    monkeypatch.setattr(service, "finish_shutdown", lambda: None)
    service.shutdown()
    service.sync_timer_power()
    assert flags == [0x80000003, 0x80000000] * 3


def test_windows_lock_releases_power_when_measurement_stops(powered_service):
    service, api, flags, call = powered_service
    call(action="start")
    api.focus.session_locked = lambda: True
    service.tick_focus()
    assert not api.focus.running
    assert flags == [0x80000003, 0x80000000]


def test_mock_exam_power_pause_resume_and_expiry_without_view(powered_service, monkeypatch):
    from learning_calendar import planner, practice
    service, api, flags, call = powered_service
    time_ms = [1797188400000]
    monkeypatch.setattr(practice, "_now", lambda: time_ms[0])
    context = planner.context(api.store)
    paper = dict(code="custom", title="연습 시험", rule="sum",
                 fields=[dict(name="전체", full=100, count=4, method="equal")],
                 stages=[dict(name="1교시", minutes=2, rest=0, prep=0)])
    active = call("practice.start", context=context, paper=paper)["active"]
    assert flags == [0x80000003]
    duration = service.exam_deadline.milliseconds
    assert duration == 120_000
    time_ms[0] += 3000
    active = call("practice.control", context=context, id=active["id"], rev=active["rev"], action="pause")["active"]
    assert flags[-1] == 0x80000000 and not service.exam_deadline.isActive()
    call("practice.control", context=context, id=active["id"], rev=active["rev"], action="resume")
    assert flags[-1] == 0x80000003 and service.exam_deadline.milliseconds == duration - 3000
    time_ms[0] += duration
    service.refresh_exam_power()
    assert flags == [0x80000003, 0x80000000] * 2
    assert not service.exam_deadline.isActive()


def test_timer_power_does_not_poll_exam_database_on_ticks(powered_service, monkeypatch):
    from learning_calendar import practice
    service, _, flags, call = powered_service
    call(action="start")
    monkeypatch.setattr(practice, "remaining_ms", lambda store: pytest.fail("unexpected exam read"))
    for _ in range(25):
        service.tick_focus()
    call(action="pause")
    assert flags == [0x80000003, 0x80000000]


def test_diagnostics_http_hook_is_optional_scoped_and_reversible():
    import requests

    original = requests.Session.send
    handler = Diagnostics(trace_requests=True)
    assert requests.Session.send is original
    try:
        handler.set_enabled(True)
        first = requests.Session.send
        assert first is not original
        handler.set_enabled(True)
        assert requests.Session.send is first
        handler.set_enabled(False)
        assert requests.Session.send is original
        handler.set_enabled(True)
    finally:
        handler.set_enabled(False)
    assert requests.Session.send is original


def test_anki_is_opt_in_and_discards_requests_after_disabling(service, monkeypatch):
    instance, output = service
    waiting = []

    class Worker:
        def __init__(self, *, target, daemon):
            assert daemon
            waiting.append(target)

        def start(self):
            pass

    monkeypatch.setitem(instance.handle.__func__.__globals__, "threading", SimpleNamespace(Thread=Worker))
    result = dict(decks=[], totals=dict(new=0, learning=0, review=0))
    monkeypatch.setattr("learning_calendar.anki.read_review", lambda: result)
    instance.handle(dict(id=10, method="anki.read", params={}))
    assert not waiting
    assert any(row.get("id") == 10 and "켜세요" in row["error"] for row in output)

    instance.handle(dict(id=11, method="preferences.save", params=dict(anki_sync=True)))
    instance.handle(dict(id=12, method="anki.read", params={}))
    assert len(waiting) == 1 and not any(row.get("id") == 12 for row in output)
    waiting.pop()()
    assert dict(id=12, result=result) in output

    instance.handle(dict(id=13, method="anki.read", params={}))
    instance.handle(dict(id=14, method="preferences.save", params=dict(anki_sync=False)))
    instance.handle(dict(id=15, method="preferences.save", params=dict(anki_sync=True)))
    waiting.pop()()
    assert any(row.get("id") == 13 and "취소" in row["error"] for row in output)


@pytest.fixture
def developer_service(service):
    instance, output = service
    instance.handle(
        dict(
            id=900,
            method="preferences.save",
            params=dict(developer_mode=True, developer_acknowledged=True),
        )
    )
    output.clear()
    return service


def test_console_captures_failed_calix_requests_and_ui_errors(developer_service):
    instance, output = developer_service
    for identifier, method, params in [
        (1, "diagnostics.enable", {"enabled": True}),
        (2, "sync", {}),
        (3, "diagnostics.record", {"source": "ui", "level": "error", "message": "TypeError: api_key=example-key"}),
        (4, "diagnostics.read", {}),
        (5, "diagnostics.enable", {"enabled": False}),
        (6, "diagnostics.read", {}),
    ]:
        instance.handle(dict(id=identifier, method=method, params=params))
    captured = next(row["result"] for row in output if row.get("id") == 4)
    assert any(row["source"] == "engine" and row["level"] == "error" and "학교 로그인" in row["message"] for row in captured["rows"])
    assert any(row["source"] == "ui" and row["level"] == "error" and "[REDACTED]" in row["message"] for row in captured["rows"])
    assert "example-key" not in repr(captured)
    assert next(row["result"] for row in output if row.get("id") == 6) == {"enabled": False, "rows": []}


@pytest.mark.parametrize(
    "method", ["session.logout", "session.prepare", "session.import", "session.restore"]
)
def test_account_changes_are_blocked_while_collection_runs(service, method):
    instance, output = service
    instance.collector = object()
    instance.handle(dict(id=1, method=method, params={}))
    reply = next(row for row in output if row.get("id") == 1)
    assert "동기화가 끝난 뒤" in reply["error"]
    assert instance.collector is not None


def test_sync_requires_confirmed_login(service):
    instance, output = service
    instance.restore_token = "restore-in-progress"
    instance.handle(dict(id=1, method="sync", params={}))
    assert not instance.pending_sync
    assert not any(row.get("event") == "auth-required" for row in output)
    assert '학교 로그인' in next(row for row in output if row.get('id') == 1)['error']


def test_startup_reminder_waits_for_unlock_and_idle_sync(service, monkeypatch):
    instance, output = service
    api = instance.handle.__func__.__globals__["api"]
    locked = True
    monkeypatch.setattr(api.security, "state", lambda: {"locked": locked})
    checks = []

    def reminder(_api, trigger):
        checks.append(trigger)
        return {"urgent": False} if trigger == "startup" else None

    monkeypatch.setattr("learning_calendar.reminders.check", reminder)
    instance.reminders_ready = True
    instance.check_reminders()
    assert not checks and instance.startup_reminder_pending

    locked = False
    instance.task = SimpleNamespace(deleteLater=lambda: None)
    instance.check_reminders()
    assert not checks and instance.startup_reminder_pending
    instance.sync_finished()
    instance.check_reminders()
    assert checks == ["startup", "timer"]
    assert [row["payload"] for row in output if row.get("event") == "reminder"] == [{"urgent": False}]


def test_sync_reminder_survives_lock_and_ignores_stale_tokens(service, monkeypatch):
    instance, output = service
    api = instance.handle.__func__.__globals__["api"]
    locked = True
    monkeypatch.setattr(api.security, "state", lambda: {"locked": locked})
    instance.reminders_ready = True
    instance.startup_reminder_pending = False
    instance.sync_reminder_token = "current"
    checks = []

    def reminder(_api, trigger):
        checks.append(trigger)
        return {"urgent": False}

    monkeypatch.setattr("learning_calendar.reminders.check", reminder)
    instance.release_sync_reminder("stale")
    assert instance.released_sync_reminder_token is None
    instance.release_sync_reminder("current")
    assert not checks and instance.sync_reminder_token == "current"
    locked = False
    instance.check_reminders()
    instance.release_sync_reminder("current")
    assert checks == ["sync"] and instance.sync_reminder_token is None
    assert [row["payload"] for row in output if row.get("event") == "reminder"] == [{"urgent": False}]


@pytest.mark.parametrize('interactive', [True, False])
def test_login_syncs_only_after_interactive_authentication(service, monkeypatch, interactive):
    instance, output = service
    calls = []
    instance.restore_token = 'current'
    monkeypatch.setattr(instance, 'start_collector', lambda: calls.append(True))
    assert instance.accept_browser_identity(dict(owner='7', courses=[dict(id=2, name='Course')], interactive=interactive, token='current'))
    assert calls == ([True] if interactive else [])


def test_busy_stays_true_until_both_workers_finish(service):
    instance, output = service
    instance.collector = object()
    instance.task = SimpleNamespace(deleteLater=lambda: None)
    instance.publish_busy()
    instance.sync_finished()
    assert [row["busy"] for row in output if row.get("event") == "sync-state"] == [True]
    instance.collector = None
    instance.publish_busy()
    assert output[-1] == dict(event="sync-state", busy=False)


def test_bad_browser_packet_ends_collection_without_touching_data(service):
    instance, output = service
    instance.collector = "a" * 32
    instance.handle(
        dict(
            id=1,
            method="browser.complete",
            params=dict(runId=instance.collector, payload=[1]),
        )
    )
    assert instance.collector is None
    assert any(row.get("event") == "sync-error" for row in output)
    assert next(row for row in output if row.get("id") == 1).get("error")


def test_late_completion_from_cancelled_browser_is_ignored(service):
    instance, output = service
    instance.collector = "b" * 32
    assert instance.browser_complete(dict(runId="a" * 32, payload={})) is False
    assert instance.collector == "b" * 32


def test_cancelled_restore_cannot_reactivate_old_session(service):
    instance, output = service
    instance.restore_token = "old"
    instance.handle(dict(id=1, method="session.prepare", params={}))
    assert (
        instance.accept_browser_identity(
            dict(
                owner="7",
                courses=[dict(id=2, name="수업")],
                interactive=False,
                token="old",
            )
        )
        is False
    )
    assert not instance.logged_in


def test_restore_failure_opens_login_only_for_a_waiting_sync(service):
    instance, output = service
    instance.restore_token = "pending"
    instance.pending_sync = True
    instance.handle(
        dict(id=1, method="browser.restore.failed", params=dict(token="pending"))
    )
    assert instance.restore_token is None
    assert any(row.get("event") == "auth-required" for row in output)


def test_logging_can_be_enabled_during_collection(developer_service):
    instance, output = developer_service
    instance.collector = "c" * 32
    instance.handle(dict(id=1, method="diagnostics.enable", params={"enabled": True}))
    assert next(r for r in output if r.get("id") == 1)["result"] is True
    assert instance.collector == "c" * 32


def test_startup_update_checks_once_without_download(service):
    instance, output = service
    calls = []
    companion_checks = []
    instance.updates = SimpleNamespace(
        check_companion=lambda **kwargs: companion_checks.append(kwargs),
        phase="idle",
        state={"phase": "checking"},
        check=lambda **kwargs: calls.append(kwargs),
    )
    for request_id in (1, 2):
        instance.handle(dict(id=request_id, method="update.startup", params={}))
    assert companion_checks == [{}]
    assert calls == [{"automatic": True}]
    assert all("error" not in row for row in output if "id" in row)


def test_reopening_a_locked_app_rechecks_updates_without_overlapping(service):
    instance, output = service
    calls = []
    companion_checks = []
    instance.handle(dict(id=90, method="security.setup", params=dict(
        password="Calix lifecycle fixture!", policy=dict(main=False, timetable=False, grades=False, idle_minutes=5),
    )))
    instance.handle(dict(id=91, method="security.lock", params={"scope": "main"}))
    assert all("error" not in row for row in output if row.get("id") in (90, 91))
    instance.updates = SimpleNamespace(
        check_companion=lambda **kwargs: companion_checks.append(kwargs),
        phase="idle", state={"phase": "idle"}, check=lambda **kwargs: calls.append(kwargs),
    )
    instance.handle(dict(id=1, method="update.startup", params={}))
    instance.handle(dict(id=2, method="update.startup", params={"reopened": True}))
    instance.updates.phase = "downloading"
    instance.handle(dict(id=3, method="update.startup", params={"reopened": True}))
    instance.handle(dict(id=4, method="update.check", params={}))
    assert companion_checks == [{}, {}, {}]
    assert calls == [{"automatic": True}, {"automatic": True}]
    assert all("error" not in row for row in output if row.get("id") in (1, 2, 3))
    assert any(row.get("id") == 4 and "error" in row for row in output)


def test_live_diagnostics_work_with_protected_sections_still_locked(developer_service):
    instance, output = developer_service
    instance.handle(dict(id=10, method="security.setup", params=dict(
        password="Calix diagnostics fixture!", policy=dict(main=True, timetable=True, grades=True, idle_minutes=5),
    )))
    instance.handle(dict(id=11, method="security.lock", params={"scope": "grades"}))
    instance.handle(dict(id=12, method="security.lock", params={"scope": "timetable"}))
    for identifier, method, params in [
        (13, "diagnostics.ping", {}),
        (14, "diagnostics.enable", {"enabled": True}),
        (15, "diagnostics.record", {"source": "ui", "message": "Protected-section diagnostics probe"}),
        (16, "diagnostics.read", {}),
        (17, "diagnostics.metrics", {}),
        (18, "diagnostics.snapshot", {}),
        (19, "grades.read", {}),
        (20, "timetable.read", {}),
        (21, "security.lock", {"scope": "main"}),
        (22, "diagnostics.read", {}),
        (23, "diagnostics.ping", {}),
    ]:
        instance.handle(dict(id=identifier, method=method, params=params))

    replies = {row["id"]: row for row in output if "id" in row}
    assert all("error" not in replies[id] for id in range(10, 18))
    assert replies[13]["result"] is True
    assert replies[16]["result"]["rows"][-1]["message"] == "Protected-section diagnostics probe"
    assert replies[17]["result"]["rss_mb"] > 0
    assert all("error" in replies[id] for id in (18, 19, 20, 22, 23))


def test_developer_metrics_and_inspector_do_not_enable_logging(developer_service):
    instance, output = developer_service
    for request_id, method in enumerate(
        ("diagnostics.metrics", "diagnostics.snapshot"), 1
    ):
        instance.handle(dict(id=request_id, method=method, params={}))
    replies = [row for row in output if "id" in row]
    assert all("error" not in row for row in replies)
    assert replies[0]["result"]["rss_mb"] > 0
    assert replies[1]["result"]["logs"] == {"enabled": False, "rows": []}


def test_stop_invalidates_browser_run_and_ignores_late_results(service):
    instance, output = service
    run = "d" * 32
    instance.collector = run
    instance.handle(dict(id=1, method="sync.cancel", params={}))
    assert instance.collector is None and not instance.pending_sync
    assert any(r.get("event") == "browser-cancel" and r["runId"] == run for r in output)
    assert instance.browser_complete(dict(runId=run, payload={})) is False


def test_force_restarts_collector_with_a_new_run_id(developer_service):
    instance, output = developer_service
    run = "e" * 32
    instance.collector = run
    instance.logged_in = True
    instance.handle(dict(id=1, method="sync.force", params={}))
    assert instance.collector and instance.collector != run
    events = [
        r["event"]
        for r in output
        if r.get("event") in ("browser-cancel", "browser-collect")
    ]
    assert events == ["browser-cancel", "browser-collect"]


def test_force_waits_for_saving_worker_before_restart(developer_service):
    instance, output = developer_service
    cancelled = []
    instance.logged_in = True
    instance.task = SimpleNamespace(
        cancel=lambda: cancelled.append(True), deleteLater=lambda: None
    )
    instance.handle(dict(id=1, method="sync.force", params={}))
    assert cancelled == [True] and instance.restart_sync and instance.collector is None
    instance.sync_finished()
    assert instance.task is None and not instance.restart_sync and instance.collector


def test_stop_clears_a_pending_force_restart(developer_service):
    instance, output = developer_service
    instance.logged_in = True
    instance.task = SimpleNamespace(cancel=lambda: None, deleteLater=lambda: None)
    instance.handle(dict(id=1, method="sync.force", params={}))
    instance.handle(dict(id=2, method="sync.cancel", params={}))
    instance.sync_finished()
    assert instance.collector is None and not instance.restart_sync


def test_developer_sync_request_reports_busy_without_starting_another_run(
    developer_service,
):
    instance, output = developer_service
    instance.collector = "f" * 32
    instance.handle(dict(id=1, method="sync.request", params={}))
    assert next(r for r in output if r.get("id") == 1)["result"] == dict(
        alreadyRunning=True
    )
    assert not any(r.get("event") == "browser-collect" for r in output)


@pytest.mark.parametrize(
    "method",
    [
        "diagnostics.enable",
        "diagnostics.ping",
        "diagnostics.snapshot",
        "diagnostics.metrics",
        "sync.force",
        "sync.request",
        "developer.maintenance.start",
    ],
)
def test_developer_requests_are_blocked_before_opt_in(service, method):
    instance, output = service
    instance.handle(
        dict(
            id=1,
            method=method,
            params=dict(enabled=True, action="optimize", confirmed=True),
        )
    )
    reply = next(row for row in output if row.get("id") == 1)
    assert reply["error"] == "Developer Mode is disabled."
    assert instance.maintenance is None and instance.collector is None


def test_maintenance_rejects_requests_during_sync(developer_service):
    instance, output = developer_service
    instance.collector = "a" * 32
    instance.handle(
        dict(
            id=1,
            method="developer.maintenance.start",
            params=dict(action="optimize", confirmed=True),
        )
    )
    assert (
        "active operation" in next(row for row in output if row.get("id") == 1)["error"]
    )
    assert instance.maintenance is None


def test_medication_timer_waits_for_unlock_then_delivers_once(service, monkeypatch):
    from datetime import datetime
    from learning_calendar import medication_reminders, planner
    from learning_calendar.models import KST

    instance, output = service
    api = instance.handle.__func__.__globals__["api"]
    api.settings.update(onboarding_complete=True, reminders={"enabled": True, "sound": False})

    class FixedTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2028, 2, 29, 13, 50, 30, tzinfo=KST).astimezone(tz)

    monkeypatch.setattr(planner, "datetime", FixedTime)
    monkeypatch.setattr(medication_reminders, "datetime", FixedTime)
    rev = api.dispatch("planner.read", {})["rev"]
    change = api.dispatch("planner.save", dict(kind="medicine", rev=rev, item={
        "name": "private medication", "start": "2028-02-29", "times": ["13:50"],
    }))
    instance.reminders_ready = True
    monkeypatch.setattr(api.security, "state", lambda: {"locked": True})
    instance.check_reminders()
    assert not any(row.get("event") == "reminder" for row in output)
    monkeypatch.setattr(api.security, "state", lambda: {"locked": False})
    instance.check_reminders()
    instance.check_reminders()
    sent = [row["payload"] for row in output if row.get("event") == "reminder"]
    assert len(sent) == 1 and sent[0]["sound"] == ""
    assert sent[0]["events"][0]["key"] == f"calix:medicine:2028-02-29:{change['changed']}:13:50"
    assert "private medication" not in str(sent)


def test_anki_reviewer_events_and_stale_results(service, monkeypatch):
    instance, output = service
    g = instance.handle.__func__.__globals__
    api, waiting = g["api"], []
    deck = "의학::해부학"

    class Worker:
        def __init__(self, target, daemon):
            self.target = target

        def start(self):
            waiting.append(self.target)

    monkeypatch.setitem(g, "threading", SimpleNamespace(Thread=Worker))
    monkeypatch.setattr("learning_calendar.anki.review_deck", lambda: deck)
    instance.poll_anki_review()
    assert not waiting
    instance.handle(dict(id=1, method="preferences.save", params=dict(anki_sync=True)))
    instance.poll_anki_review()
    instance.poll_anki_review()
    assert len(waiting) == 1
    waiting.pop()()
    assert api.focus.running and api.focus.activity == "Anki / 의학::해부학"
    assert output[-1]["event"] == "focus-resumed"
    deck = None
    instance.poll_anki_review()
    waiting.pop()()
    assert not api.focus.active and output[-1]["event"] == "focus-paused"
    deck = "A"
    instance.poll_anki_review()
    instance.handle(dict(id=2, method="preferences.save", params=dict(anki_auto_focus=False)))
    instance.handle(dict(id=3, method="preferences.save", params=dict(anki_auto_focus=True)))
    waiting.pop()()
    assert not api.focus.active
    instance.poll_anki_review()
    waiting.pop()()
    assert api.focus.active
    instance.handle(dict(id=4, method="preferences.save", params=dict(anki_sync=False)))
    assert not api.focus.active and not instance.review_enabled
    instance.handle(dict(id=5, method="preferences.save", params=dict(anki_sync=True)))
    monkeypatch.setattr("learning_calendar.practice.has_active", lambda _store: True)
    instance.poll_anki_review()
    assert not waiting


@pytest.fixture
def reviewer(service, monkeypatch):
    """Drive the service and real HTTP parser, without touching a user's Anki port."""
    import time
    from learning_calendar import anki
    instance, output = service
    g = instance.handle.__func__.__globals__
    api = g["api"]
    current = SimpleNamespace(now=100.0, card="단어", blocked=False, latency=0, waiting=[])
    monkeypatch.setattr(time, "monotonic", lambda: current.now)
    monkeypatch.setattr(api, "session_locked", lambda: current.blocked)
    api.focus.session_locked = api.session_locked
    api.focus.sleep_clock = lambda: 0.0

    class Timer:
        # No Qt event dispatcher in this fixture. Fire callbacks explicitly.
        active = False

        def start(self):
            self.active = True

        def stop(self):
            self.active = False

        def isActive(self):
            return self.active

    instance.focus_timer = Timer()

    class Worker:
        def __init__(self, target, daemon):
            self.start = lambda: current.waiting.append(target)

    class Connection:
        def __init__(self, host, port, timeout):
            assert (host, port) == ("127.0.0.1", 8765)

        def request(self, *args):
            if current.card == "closed":
                raise ConnectionRefusedError()

        def getresponse(self):
            current.now += current.latency
            if current.card == "timeout":
                raise TimeoutError()
            if current.card == "bad":
                return SimpleNamespace(status=200, read=lambda _: b"{")
            card = {"cardId": 7, "deckName": current.card} if current.card else None
            reply = dict(result=card, error=None if card else "Gui review is not currently active.")
            return SimpleNamespace(status=200, read=lambda _: json.dumps(reply).encode())

        def close(self):
            pass

    def poll(card="단어", step=1, delay=0):
        current.now += step
        current.card, current.latency = card, delay
        instance.poll_anki_review()
        if current.waiting:
            current.waiting.pop()()

    monkeypatch.setitem(g, "threading", SimpleNamespace(Thread=Worker))
    monkeypatch.setattr(anki, "HTTPConnection", Connection)
    instance.handle(dict(id=1, method="preferences.save", params=dict(anki_sync=True)))
    return api.focus, current, poll, instance, output


@pytest.mark.parametrize("fault,delay", [("timeout", 1), ("bad", 0), ("단어", 2.5)])
def test_anki_uncertain_reply_is_not_a_reviewer_exit(reviewer, fault, delay):
    timer, _, poll, instance, output = reviewer
    poll()
    key = timer.key
    poll()
    instance.tick_focus()
    poll(fault, delay=delay)
    poll()
    assert timer.key == key and timer.running
    assert not any(item.get("event") == "focus-paused" for item in output)
    poll(None)
    assert not timer.active and timer.history_page(1)["totalSeconds"] == int(4 + delay)


@pytest.mark.parametrize("exit_signal", ["closed", None])
def test_anki_does_not_credit_unconfirmed_time_on_close(reviewer, exit_signal):
    timer, _, poll, instance, output = reviewer
    poll()
    poll()
    instance.tick_focus()
    for _ in range(10):
        poll("timeout")
        instance.tick_focus()
    poll(exit_signal)
    assert not timer.running and not timer.anki_deck
    assert timer.history_page(1)["totalSeconds"] == 1
    assert sum(s.get("event") == "focus-paused" for s in output) == 1


def test_anki_reset_is_not_undone_by_timeout(reviewer):
    timer, _, poll, _, _ = reviewer
    poll()
    timer.command({"action": "reset"})
    poll("timeout")
    poll()
    assert not timer.running
    poll(None)
    poll()
    assert timer.running


def test_anki_chests_only_commit_to_the_active_unlocked_profile(reviewer, monkeypatch):
    from learning_calendar import anki, anki_rewards, assistant_home
    timer, state, _, instance, output = reviewer
    sizes = {22: 1000, 55: 100}
    monkeypatch.setattr(anki, "completed_decks", lambda day, claimed: {
        deck: cards for deck, cards in sizes.items() if deck not in claimed
    })
    instance.poll_anki_chests()
    instance.poll_anki_chests()
    assert len(state.waiting) == 1
    state.blocked = True
    state.waiting.pop()()
    store = timer.store()
    assert anki_rewards.read(store) == {}
    state.blocked = False
    instance.poll_anki_chests()
    instance.handle(dict(id=3, method="preferences.save", params=dict(anki_sync=False)))
    instance.handle(dict(id=4, method="preferences.save", params=dict(anki_sync=True)))
    state.waiting.pop()()
    assert not anki_rewards.read(store)
    for _ in range(2):
        instance.poll_anki_chests()
        state.waiting.pop()()
    events = [event for event in output if event.get("event") == "anki-chests"]
    assert [(e["decks"], e["boxes"]) for e in events] == [(2, 17)]
    assert assistant_home.chest_status(store) == 17
    rows = [{"id": n} for n in (22, 55, 66)]
    instance.finish_anki((instance.anki_generation, store, output.append,
                          {"id": 5, "result": {"decks": rows}}, False))
    assert [row.get("chests") for row in rows] == [13, 4, None]
    assert not timer.active


def test_anki_expiry_while_reading_history_notifies_other_views(reviewer):
    timer, state, poll, instance, output = reviewer
    poll()
    state.now += 8
    timer.history_page(1)
    assert not timer.running
    instance.tick_focus()
    poll(None)
    assert sum(row.get("event") == "focus-paused" for row in output) == 1


def test_anki_late_confirmed_exit_cannot_recover_an_old_card(reviewer):
    timer, _, poll, instance, output = reviewer
    poll()
    old = timer.key
    poll()
    instance.tick_focus()
    poll(None, delay=3.1)
    assert not timer.running
    poll()
    assert timer.running and timer.key != old
    poll(None)
    assert sum(row.get("event") == "focus-paused" for row in output) == 2


@pytest.mark.parametrize("parked", [False, True])
def test_anki_lock_before_the_next_review_discards_the_time_gap(reviewer, parked):
    timer, state, poll, instance, _ = reviewer
    poll()
    old = timer.key
    poll()
    instance.tick_focus()
    if parked:
        state.now += 7
        timer.tick()
    state.now += 1
    state.blocked = True
    timer.tick()
    state.now += 12
    state.blocked = False
    poll()
    assert timer.running and timer.key != old
    poll(None)
    assert timer.history_page(1)["totalSeconds"] == 2


@pytest.mark.parametrize("cause", ["suspend", "too_long", "other_deck", "incomplete"])
def test_anki_unconfirmed_gap_uses_no_credit_after_interruptions(reviewer, cause):
    timer, state, poll, instance, output = reviewer
    poll()
    prev = timer.key
    poll()
    instance.tick_focus()
    state.now += 8
    timer.tick()
    if cause == "suspend":
        timer.sleep_clock = lambda: 4.0
    elif cause == "too_long":
        state.now += 125
    elif cause == "incomplete":
        poll("closed")
    poll("새 덱" if cause == "other_deck" else "단어")
    assert timer.running and timer.key != prev
    poll(None)
    assert timer.history_page(1)["totalSeconds"] == 2
