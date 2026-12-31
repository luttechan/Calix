"""Desktop service lifecycle. No interactive Qt login or update windows."""

import argparse
import json
import logging
import os
import subprocess
import sys
import threading
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from learning_calendar.bootstrap import configure_runtime

configure_runtime()


def data_folder():
    return (
        Path(os.environ.get("APPDATA", str(Path.home() / "AppData/Roaming")))
        / "LutteLaurent/Calix"
    )


def main():
    if sys.stdout is not None:
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir")
    parser.add_argument("--dev-http", type=int)
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--paper-reader", action="store_true")
    parser.add_argument("--utility", choices=["install"])
    parser.add_argument("--installer")
    parser.add_argument("--digest")
    parser.add_argument("--wait-pid", type=int)
    args = parser.parse_args()
    if args.dev_http and (getattr(sys, "frozen", False) or not args.data_dir
            or Path(args.data_dir).resolve() == data_folder().resolve()):
        parser.error("Use a separate development profile in a source build.")
    if args.paper_reader:
        from engine_papers import worker
        return worker()
    folder = Path(args.data_dir) if args.data_dir else data_folder()
    if args.utility:
        from engine_utility import install

        return install(args.installer, args.digest, args.wait_pid)
    from PySide6.QtCore import (
        QCoreApplication,
        QObject,
        Signal,
        QTimer,
    )
    from engine_api import EngineAPI
    from engine_transport import StdioInput
    from engine_windows_session import TimerPower, make_session_lock_check, make_sleep_clock

    app = QCoreApplication([])
    app.setApplicationName("Calix")
    app.setOrganizationName("LutteLaurent")
    if not args.data_dir:
        from learning_calendar.paths import migrate_legacy_data

        migrate_legacy_data(folder)
    from engine_logging import configure

    configure(folder)
    from engine_diagnostics import Diagnostics

    diagnostics = Diagnostics(trace_requests=True)
    logging.getLogger().addHandler(diagnostics)
    api = EngineAPI(folder, session_locked=make_session_lock_check(), sleep_clock=make_sleep_clock())
    if args.demo:
        if not args.data_dir:
            raise ValueError("Demo requires an isolated data directory")
        from learning_calendar.demo import data

        courses, batches = data()
        api.store.apply_batch(courses, batches)
        if not api.store.timetable():
            for i, course in enumerate(courses[:5]):
                api.store.add_timetable(
                    course.id, i, "09:00", "10:30", "김교수", "A201"
                )
    output_lock = threading.Lock()

    def emit(value):
        if args.dev_http:
            return
        with output_lock:
            sys.stdout.write(
                json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
            )
            sys.stdout.flush()

    class Service(QObject):
        incoming = Signal(object)
        anki_finished = Signal(object)
        anki_reviewed = Signal(object)
        anki_chests = Signal(object)
        anv_finished = Signal(object)

        def __init__(self, timer_power):
            super().__init__()
            self.timer_power = timer_power
            self.power_store = None
            self.incoming.connect(self.handle)
            self.anki_finished.connect(self.finish_anki)
            self.anv_finished.connect(self.finish_anv)
            self.anki_busy = False
            self.anv_busy = False
            self.anki_generation = 0
            self.review_generation = 0
            self.review_enabled = False
            self.review_pending = False
            self.anki_reviewed.connect(self.finish_anki_review)
            self.task = None
            self.maintenance = None
            self.maintenance_state = dict(phase="idle")
            self.collector = None
            self.collection_semester = None
            self.restore_token = None
            self.pending_sync = False
            self.restart_sync = False
            self.logged_in = False
            self.closing = False
            self.closed = False
            self.updates = None
            self.startup_update_checked = False
            self.install_on_exit = False
            self.input = None
            self.reported_busy = None
            self.reminders_ready = False
            self.startup_reminder_pending = True
            self.sync_reminder_token = None
            self.released_sync_reminder_token = None
            self.reminder_timer = QTimer(self)
            self.reminder_timer.setInterval(30000)
            self.reminder_timer.timeout.connect(self.check_reminders)
            self.reminder_timer.start()
            self.focus_timer = QTimer(self)
            self.focus_timer.setInterval(1000)
            self.focus_timer.timeout.connect(self.tick_focus)
            self.exam_deadline = QTimer(self)
            self.exam_deadline.setSingleShot(True)
            self.exam_deadline.timeout.connect(self.refresh_exam_power)
            self.sync_timer_power()
            self.review_timer = QTimer(self)
            self.review_timer.setInterval(1000)
            self.review_timer.timeout.connect(self.poll_anki_review)
            self.chest_pending = False
            self.anki_chests.connect(self.finish_anki_chests)
            self.chest_timer = QTimer(self)
            self.chest_timer.setSingleShot(True)
            self.chest_timer.timeout.connect(self.poll_anki_chests)
            self.sync_review_timer()
            self.collection_timer = QTimer(self)
            self.collection_timer.setSingleShot(True)
            self.collection_timer.timeout.connect(
                lambda: self.browser_failed(
                    {"runId": self.collector, "message": "수집 시간 초과"}
                )
            )

        def publish_materials(self):
            drops = getattr(api.focus, "drops", None)
            if drops and drops.event and not api.security.state()["locked"]:
                self.notify("study-materials", **drops.take_event())

        def publish_rest_alert(self):
            minutes = api.focus.take_rest_alert()
            if minutes is not None:
                self.notify("focus-rest-alert", minutes=minutes)

        def refresh_exam_power(self):
            self.sync_timer_power(exam_changed=True)

        def sync_timer_power(self, exam_changed=False):
            if self.closing:
                self.power_store = None
                self.exam_deadline.stop()
                self.timer_power(False)
                return
            # A minimized exam can finish before its webview sends "complete".
            if exam_changed or self.power_store is not api.store:
                from learning_calendar import practice
                self.power_store = api.store
                self.exam_deadline.stop()
                try:
                    remaining = practice.remaining_ms(api.store)
                except Exception:
                    logging.exception("Could not read the active exam deadline")
                else:
                    if remaining > 0:
                        self.exam_deadline.start(remaining)
            self.timer_power(api.focus.active or self.exam_deadline.isActive())

        def tick_focus(self):
            # History, reward and widget reads can expire a stale reviewer
            # just before this callback. Publish that stop to other views too.
            if not api.focus.active and not self.focus_timer.isActive():
                return
            resumed = api.focus.tick() if api.focus.active else False
            self.sync_timer_power()
            self.publish_rest_alert()
            self.publish_materials()
            if not api.focus.active:
                self.focus_timer.stop()
                self.notify("focus-paused", state=api.focus.state())
            elif resumed:
                self.notify("focus-resumed", state=api.focus.state())

        def publish_busy(self):
            if self.closing:
                return
            busy = bool(
                self.task or self.collector or self.pending_sync or self.restart_sync
            )
            if busy != self.reported_busy:
                self.reported_busy = busy
                self.notify("sync-state", busy=busy)

        def notify(self, event, **payload):
            if (event.startswith("sync-") and event != "sync-state") or event in (
                "session-error",
                "authentication",
            ):
                diagnostics.add(
                    f"{event}: {payload.get('message', '')}",
                    source="sync",
                    level="error" if event in ("sync-error", "session-error") else "info",
                )
            if event == "reminder" and api.security.state()["locked"]:
                return
            emit(dict(event=event, **payload))

        def handle(self, request):
            reply = request.pop("_reply", None)
            try:
                if (not isinstance(request.get("method"), str) or len(request["method"]) > 100
                        or not request["method"].isascii() or not request["method"].isprintable()):
                    raise ValueError("요청을 확인하세요.")
                if type(request.get("id")) is not int or not isinstance(
                    request.get("params", {}), dict
                ):
                    raise ValueError("요청을 확인하세요.")
                method, params = request.get("method"), request.get("params", {})
                api.security.require(method)
                developer_enabled = (
                    api.settings.get("developer_mode") is True
                    and api.settings.get("developer_acknowledged") is True
                )
                if isinstance(method, str) and (
                    method.startswith(("diagnostics.", "developer."))
                    or method in ("sync.force", "sync.request")
                ):
                    cleanup = (
                        method == "diagnostics.enable"
                        and params.get("enabled") is False
                    ) or method == "diagnostics.read"
                    if not developer_enabled and not cleanup:
                        raise ValueError("Developer Mode is disabled.")
                if (
                    self.maintenance
                    and method
                    not in ("bootstrap", "engine.state", "quit", "preferences.save")
                    and not str(method).startswith(
                        ("diagnostics.", "developer.maintenance.state")
                    )
                ):
                    raise ValueError("Database maintenance is running.")
                if isinstance(method, str) and not method.startswith("diagnostics."):
                    diagnostics.add(f"RPC {method[:100]}")
                if self.closing and method != "quit":
                    raise ValueError("종료 처리 중")
                if method in (
                    "session.prepare",
                    "session.import",
                    "session.restore",
                    "session.logout",
                ) and (self.task or self.collector):
                    raise ValueError("동기화가 끝난 뒤 로그인 상태를 변경하세요.")
                if method in ("semester.main", "timetable.term.main", "semester.move",
                              "semester.configure", "timetable.term.configure") and (
                    self.task or self.collector or self.pending_sync or self.restart_sync
                ):
                    raise ValueError("동기화가 끝난 뒤 학기를 변경하세요.")
                if method in ("security.setup", "security.configure", "security.recover"):
                    if self.task or self.collector or self.maintenance or self.restore_token:
                        raise ValueError("진행 중인 작업을 마친 뒤 잠금을 설정하세요.")
                    result = api.dispatch(method, params)
                elif method == "anki.install":
                    if params.get("confirm") != "2055492159":
                        raise ValueError("AnkiConnect 설치를 확인하세요.")
                    self.read_anki(request["id"], reply, install=True)
                    return
                elif method in ("anki.read", "anki.forecast"):
                    self.read_anki(request["id"], reply, forecast=method == "anki.forecast")
                    return
                elif method == "anv.status":
                    self.read_anv(request["id"], reply)
                    return
                elif method == "developer.maintenance.state":
                    result = self.maintenance_state
                elif method == "developer.maintenance.start":
                    from engine_maintenance import MaintenanceTask, ACTIONS

                    action = params.get("action")
                    if action not in ACTIONS or params.get("confirmed") is not True:
                        raise ValueError("Confirm the maintenance operation first.")
                    if (
                        self.maintenance
                        or self.task
                        or self.collector
                        or self.restore_token
                        or self.pending_sync
                        or self.restart_sync
                    ):
                        raise ValueError("Wait for the active operation to finish.")
                    self.maintenance_state = dict(phase="working", action=action)
                    self.maintenance = MaintenanceTask(api.store.path, action, self)
                    self.maintenance.success.connect(
                        lambda report: self.maintenance_result(
                            dict(phase="complete", report=report)
                        )
                    )
                    self.maintenance.error.connect(
                        lambda message: self.maintenance_result(
                            dict(phase="error", message=message)
                        )
                    )
                    self.maintenance.finished.connect(self.maintenance_finished)
                    self.maintenance.start()
                    result = self.maintenance_state
                elif method == "diagnostics.enable":
                    result = diagnostics.set_enabled(params.get("enabled"))

                elif method == "diagnostics.record":
                    source = params.get("source")
                    level = params.get("level")
                    diagnostics.add(
                        str(params.get("message", ""))[:4096],
                        source=source if source in ("ui", "bridge") else "sync",
                        level=level if level in ("warn", "error") else "info",
                    )
                    result = True
                elif method == "diagnostics.read":
                    after = params.get("after", 0)
                    if type(after) is not int or after < 0:
                        raise ValueError("로그 위치를 확인하세요.")
                    result = diagnostics.read(after)
                elif method == "diagnostics.ping":
                    result = True
                elif method == "diagnostics.metrics":
                    result = diagnostics.metrics()
                elif method == "diagnostics.snapshot":
                    result = diagnostics.snapshot(
                        api,
                        self.task
                        or self.collector
                        or self.pending_sync
                        or self.restart_sync,
                    )
                elif method == "engine.state":
                    result = dict(
                        loggedIn=self.logged_in,
                        busy=bool(
                            self.task
                            or self.collector
                            or self.pending_sync
                            or self.restart_sync
                        ),
                    )
                elif method == "browser.restore.begin":
                    if (
                        self.task
                        or self.collector
                        or self.pending_sync
                        or self.restart_sync
                    ):
                        raise ValueError("진행 중인 작업을 마친 뒤 확인하세요.")
                    self.restore_token = secrets.token_hex(16)
                    result = self.restore_token
                elif method == "browser.restore.failed":
                    result = bool(
                        self.restore_token and params.get("token") == self.restore_token
                    )
                    if result:
                        self.restore_token = None
                        self.logged_in = False
                        self.notify("authentication", loggedIn=False)
                        if self.pending_sync:
                            self.notify("auth-required")
                elif method == "browser.identity":
                    result = self.accept_browser_identity(params)
                elif method == "browser.complete":
                    result = self.browser_complete(params)
                elif method == "browser.failed":
                    result = self.browser_failed(params)
                elif method == "browser.progress":
                    result = (
                        params.get("runId") == self.collector
                        and self.collector is not None
                    )
                    if result:
                        message = str(params.get("message", ""))[:300]
                        if params.get("log") is True:
                            diagnostics.add(message)
                        else:
                            self.notify(
                                "sync-progress",
                                message=message,
                                current=params.get("current"),
                                total=params.get("total"),
                                remainingSeconds=params.get("remainingSeconds"),
                            )
                elif method == "session.import":
                    raise ValueError("학교 로그인 창에서 ‘로그인 완료’를 누르세요.")
                elif method == "session.restore":
                    result = False
                elif method == "session.prepare":
                    self.restore_token = None
                    result = True
                elif method == "session.logout":
                    self.sync_reminder_token = None
                    self.restore_token = None
                    (api.folder / "canvas_session.dpapi").unlink(missing_ok=True)
                    self.logged_in = False
                    self.pending_sync = False
                    self.notify("authentication", loggedIn=False)
                    result = True
                elif method == "session.cancel":
                    self.restore_token = None
                    self.pending_sync = False
                    self.notify("auth-cancelled")
                    result = True
                elif method == "login":
                    self.notify("auth-required")
                    result = True
                elif method == "sync.cancel":
                    self.stop_sync()
                    result = True
                elif method == "reminders.sync-ready":
                    self.release_sync_reminder(params.get("token"))
                    result = True
                elif method == "reminders.ready":
                    self.reminders_ready = True
                    self.check_reminders()
                    result = True
                elif method == "sync.force":
                    self.stop_sync(restart=True)
                    result = True
                elif method == "sync.request":
                    busy = bool(
                        self.task
                        or self.collector
                        or self.pending_sync
                        or self.restart_sync
                    )
                    if not busy:
                        self.sync()
                    result = dict(alreadyRunning=busy)
                elif method == "sync":
                    self.sync()
                    result = True
                elif method.startswith("update."):
                    if self.updates is None:
                        from engine_updates import UpdateService

                        self.updates = UpdateService(self.notify, self)
                        self.updates.set_beta_enabled(api.settings.get("beta_updates") is True)
                    if method == "update.startup":
                        if not self.startup_update_checked or params.get("reopened") is True:
                            self.startup_update_checked = True
                            self.updates.check_companion()
                            if self.updates.phase not in (
                                "checking",
                                "downloading",
                                "ready",
                            ):
                                self.updates.check(automatic=True)
                        result = self.updates.state
                    elif method == "update.state":
                        result = self.updates.state
                    elif method == "update.check":
                        self.updates.check_companion()
                        self.updates.check()
                        result = True
                    elif method in ("update.companion.refresh", "update.companion.check"):
                        self.updates.check_companion(local_only=method == "update.companion.refresh")
                        result = True
                    elif method == "update.download":
                        self.updates.download()
                        result = True
                    elif method == "update.cancel":
                        self.updates.stop()
                        result = True
                    else:
                        raise ValueError("지원하지 않는 요청입니다.")
                elif method == "event.open":
                    from learning_calendar.parsers import safe_url
                    import webbrowser

                    url = api.event(params["key"]).url
                    if not safe_url(url):
                        raise ValueError("학교 일정 주소를 확인하세요.")
                    webbrowser.open(url)
                    result = True
                elif method == "interpreter.defaultApps" and os.name == "nt":
                    os.startfile("ms-settings:defaultapps?registeredAppUser=Calix%20Interpreter%202.0")
                    result = True
                elif method == "app.open":
                    import webbrowser
                    from learning_calendar import __version__

                    links = {
                        "companion": "https://github.com/luttechan/Calix-Companion/releases/latest",
                        "ankiConnect": "https://ankiweb.net/shared/info/2055492159",
                        "ankiDesktop": "https://apps.ankiweb.net/",
                        "github": "https://github.com/luttechan/Calix",
                        "sourceCode": f"https://github.com/luttechan/Calix/archive/refs/tags/v{__version__}.zip",
                        "openMeteo": "https://open-meteo.com/",
                        "geoNames": "https://www.geonames.org/",
                        "ccBy40": "https://creativecommons.org/licenses/by/4.0/",
                        "family": "https://luttechan.github.io/lutte_family/",
                        "guide": "https://lutein-studio.org/calix/guide/",
                        "report-bug": "https://lutein-studio.org/contact/?type=tech&product=calix",
                        "grade45": "https://www.bufs.ac.kr/bbs/board.php?bo_table=university_rules&wr_id=43",
                        "grade43": "https://rules.yonsei.ac.kr/regulations/2a85e62f-029e-46d6-92c7-edefce6432c0",
                        "grade40": "https://registrar.berkeley.edu/faculty-staff-resources/grade-definitions/",
                        "releases": "https://github.com/luttechan/Calix/releases",
                    }
                    if params.get("page") not in links:
                        raise ValueError("주소를 확인하세요.")
                    opened = webbrowser.open(links[params["page"]])
                    if params["page"] == "report-bug" and not opened:
                        raise ValueError("문의 페이지를 열지 못했습니다.")
                    result = bool(opened) if params["page"] == "sourceCode" else True
                elif method == "quit":
                    self.install_on_exit = params.get("install") is True
                    self.shutdown()
                    result = True
                elif method == "data.reset":
                    self.sync_reminder_token = None
                    if self.task or self.collector:
                        raise ValueError("진행 중인 작업을 마친 뒤 초기화하세요.")
                    self.restore_token = None
                    self.pending_sync = False
                    result = api.dispatch(method, params)
                    self.logged_in = False
                    self.notify("auth-cancelled")
                    self.notify("authentication", loggedIn=False)
                    self.notify("data-changed")
                elif method == "preferences.save":
                    anki_enabled = api.settings.get("anki_sync")
                    result = api.dispatch(method, params)
                    if api.settings.get("anki_sync") != anki_enabled:
                        self.anki_generation += 1
                    if self.updates:
                        self.updates.set_beta_enabled(api.settings.get("beta_updates") is True)
                    if not api.settings.get("developer_mode"):
                        diagnostics.set_enabled(False)
                        if self.maintenance:
                            self.maintenance.cancel()
                    self.notify(
                        "developer-mode",
                        enabled=api.settings.get("developer_mode") is True,
                    )
                else:
                    if (method.startswith("backup.") or method in ("legacy.begin", "legacy.switch", "cloud.check", "cloud.apply", "cloud.resolve", "cloud.unlock", "cloud.verify", "cloud.measure", "cloud.switchProfile", "cloud.importAccount")) and (
                        self.task or self.collector or self.restore_token
                    ):
                        raise ValueError("동기화가 끝난 뒤 다시 시도하세요.")
                    result = api.dispatch(method, params)
                    if method == "practice.control" and result.get("materials"):
                        self.notify("study-materials", **result["materials"])
                self.publish_materials()
                self.sync_review_timer()
                if api.focus.active and not self.focus_timer.isActive():
                    self.focus_timer.start()
                elif method == "focus.command" and not api.focus.active:
                    self.focus_timer.stop()
                response = dict(id=request["id"], result=result)
            except (KeyError, TypeError, ValueError) as error:
                response = dict(
                    id=request.get("id"),
                    error=(
                        str(error)
                        if isinstance(error, ValueError)
                        else "입력 내용을 확인하세요."
                    ),
                )
            except Exception:
                logging.exception("Desktop request failed: %s", request.get("method"))
                response = dict(
                    id=request.get("id"), error="요청을 처리하지 못했습니다."
                )
            self.sync_timer_power(request.get("method") in (
                "practice.active", "practice.start", "practice.control", "backup.restore",
                "data.reset", "cloud.apply", "cloud.resolve",
            ))
            if diagnostics.enabled and api.security.state()["locked"]:
                diagnostics.set_enabled(False)
            if "error" in response:
                name = request.get("method")
                if isinstance(name, str) and not name.startswith("diagnostics."):
                    diagnostics.add(f"{name[:100]}: {response['error']}", level="error")
            self.publish_busy()
            if reply:
                reply(response)
            else:
                emit(response)
            self.publish_rest_alert()

        def sync_review_timer(self):
            connected = not self.closing and api.settings.get("anki_sync") is True
            if not connected:
                self.chest_timer.stop()
            elif not self.chest_timer.isActive():
                self.chest_timer.start(2500)
            enabled = connected and api.settings.get("anki_auto_focus", True) is True
            if enabled == self.review_enabled:
                return
            self.review_enabled = enabled
            self.review_generation += 1
            if enabled:
                self.review_timer.start()
            else:
                self.review_timer.stop()
                self.apply_anki_review(None)

        def accepts_anki_chests(self):
            return (not self.closing and api.settings.get("anki_sync") is True
                    and not api.session_locked() and not api.security.state()["locked"])

        def poll_anki_chests(self):
            # Catch up on fast reviews and on a completion followed by an immediate
            # Anki exit. A slow statistics call must never block the focus clock.
            if self.closing or api.settings.get("anki_sync") is not True:
                return
            # A completion may land while a previous scan is still in flight.
            self.chest_timer.start(1_000 if self.chest_pending else 45_000)
            if self.chest_pending or not self.accepts_anki_chests():
                return
            from learning_calendar import anki, anki_rewards, assistant_home
            generation, store, clock = self.anki_generation, api.store, api.focus
            day = assistant_home.today_key()
            try:
                claimed = set(anki_rewards.paid_for_day(store, day))
            except ValueError:
                diagnostics.add("anki.chests: invalid ledger", level="error")
                return

            def fetch():
                try:
                    completed = anki.completed_decks(day, claimed)
                except Exception:
                    completed = {}  # Offline, changing collection or incomplete evidence.
                try:
                    self.anki_chests.emit((generation, store, clock, day, completed))
                except RuntimeError:
                    pass

            self.chest_pending = True
            try:
                threading.Thread(target=fetch, daemon=True).start()
            except RuntimeError:
                self.chest_pending = False

        def finish_anki_chests(self, payload):
            self.chest_pending = False
            generation, store, clock, day, completed = payload
            if (not completed or generation != self.anki_generation or store is not api.store
                    or clock is not api.focus or not self.accepts_anki_chests()):
                return
            from learning_calendar import anki_rewards
            try:
                fresh = anki_rewards.grant(store, day, completed)
            except Exception:
                logging.exception("Could not save Anki deck rewards")
                return
            if fresh:
                self.notify("anki-chests", decks=len(fresh), boxes=sum(fresh.values()))

        def accepts_review(self):
            from learning_calendar import practice
            return (not self.closing and self.review_enabled
                    and api.focus.accepts_anki and not api.security.state()["locked"]
                    and not api.session_locked() and not practice.has_active(api.store))

        def apply_anki_review(self, deck):
            changed = api.focus.observe_anki(deck)
            self.sync_timer_power()
            if not changed:
                self.publish_materials()
                return
            state = api.focus.state()
            if api.focus.active:
                self.focus_timer.start()
            else:
                self.focus_timer.stop()
            self.notify("focus-resumed" if state["running"] else "focus-paused", state=state)
            self.publish_materials()

        def poll_anki_review(self):
            if not self.accepts_review():
                self.apply_anki_review(None)
                return
            if self.review_pending:
                return
            from learning_calendar.anki import review_deck
            from time import monotonic
            generation, clock, started = self.review_generation, api.focus, monotonic()

            def fetch():
                try:
                    deck, received = review_deck(), True
                except Exception:
                    deck, received = None, False
                try:
                    self.anki_reviewed.emit((generation, clock, started, deck, received))
                except RuntimeError:
                    pass  # Qt was destroyed while the local request was pending.

            self.review_pending = True
            try:
                threading.Thread(target=fetch, daemon=True).start()
            except RuntimeError:
                self.review_pending = False
                clock.miss_anki_review()

        def finish_anki_review(self, payload):
            from time import monotonic
            generation, clock, started, deck, received = payload
            self.review_pending = False
            if self.closing or generation != self.review_generation or clock is not api.focus:
                return
            if not self.accepts_review():
                deck = None
            elif not received or monotonic() - started > 2:
                clock.miss_anki_review()
                if getattr(clock, "_anki_checkpoint", None):
                    clock.tick()
                    self.publish_materials()
                # A late positive reply could resurrect a closed reviewer.
                # A confirmed exit must invalidate any earlier checkpoint.
                if not received or deck is not None:
                    return
            if clock.anki_deck is not None and deck != clock.anki_deck and self.accepts_anki_chests():
                self.chest_timer.start(150)
            try:
                self.apply_anki_review(deck)
            except ValueError:
                self.apply_anki_review(None)

        def read_anki(self, request_id, reply, *, forecast=False, install=False):
            if not install and api.settings.get("anki_sync") is not True:
                raise ValueError("설정에서 Anki 동기화를 켜세요.")
            if self.anki_busy:
                raise ValueError("Anki 데이터를 가져오는 중입니다.")
            from learning_calendar.anki import read_review

            generation, store = self.anki_generation, api.store

            def fetch():
                try:
                    if install:
                        from learning_calendar.anki_setup import download_package
                        response = dict(id=request_id, package=download_package())
                    else:
                        response = dict(id=request_id, result=read_review(forecast=True) if forecast else read_review())
                except ValueError as error:
                    response = dict(id=request_id, error=str(error))
                except Exception:
                    response = dict(id=request_id, error="Anki 데이터를 가져오지 못했습니다.")
                self.anki_finished.emit((generation, store, reply, response, install))

            self.anki_busy = True
            try:
                threading.Thread(target=fetch, daemon=True).start()
            except RuntimeError:
                self.anki_busy = False
                raise

        def finish_anki(self, payload):
            generation, store, reply, response, install = payload
            self.anki_busy = False
            if (
                self.closing
                or api.security.state()["locked"]
                or (not install and api.settings.get("anki_sync") is not True)
                or self.anki_generation != generation
                or api.store is not store
            ):
                response = dict(id=response["id"], error="Anki 조회 취소")
            elif install and "package" in response:
                from learning_calendar.anki_setup import handoff
                from PySide6.QtCore import QStandardPaths
                package = response.pop("package")
                try:
                    folder = QStandardPaths.writableLocation(QStandardPaths.StandardLocation.DownloadLocation)
                    response["result"] = handoff(package, folder)
                except (OSError, ValueError) as error:
                    response["error"] = str(error)
                except Exception:
                    response["error"] = "AnkiConnect 설치 파일을 확인할 수 없습니다."
            elif "error" in response:
                diagnostics.add(f"anki.read: {response['error']}", level="error")
            elif not install:
                from learning_calendar import anki_rewards, assistant_home
                try:
                    paid = anki_rewards.paid_for_day(store, assistant_home.today_key())
                except ValueError:
                    paid = {}
                for row in response["result"]["decks"]:
                    if row.get("id") in paid:
                        row["chests"] = paid[row["id"]]
            if reply:
                reply(response)
            else:
                emit(response)

        def read_anv(self, request_id, reply):
            if self.anv_busy:
                raise ValueError("ANV 연결을 확인하는 중입니다.")
            from learning_calendar.anv import read_anv_status

            def fetch():
                self.anv_finished.emit((request_id, reply, read_anv_status()))

            self.anv_busy = True
            try:
                threading.Thread(target=fetch, daemon=True).start()
            except RuntimeError:
                self.anv_busy = False
                raise

        def finish_anv(self, payload):
            self.anv_busy = False
            request_id, reply, status = payload
            response = (
                dict(id=request_id, error="ANV 조회 취소")
                if self.closing or api.security.state()["locked"]
                else dict(id=request_id, result=status)
            )
            (reply or emit)(response)

        def accept_browser_identity(self, params):
            if params.get("interactive") is not True and (
                not self.restore_token or params.get("token") != self.restore_token
            ):
                return False
            if self.task or self.collector:
                raise ValueError("동기화가 끝난 뒤 로그인 상태를 변경하세요.")
            from engine_webview import identity

            owner, _courses = identity(params)
            api.activate_account(owner)
            self.restore_token = None
            self.logged_in = True
            self.notify(
                "authentication",
                loggedIn=True,
                interactive=params.get("interactive") is True,
            )
            self.notify("data-changed")
            if self.pending_sync or params.get("interactive") is True:
                self.pending_sync = False
                self.start_collector()
            return True

        def sync(self):
            self.sync_reminder_token = None
            diagnostics.add("Synchronization requested")
            if self.task or self.collector or self.pending_sync or self.restart_sync:
                raise ValueError("동기화 중입니다.")
            if not self.logged_in:
                raise ValueError("학교 로그인 후 동기화하세요.")
            self.start_collector()

        def stop_sync(self, restart=False):
            self.restart_sync = restart
            self.restore_token = None
            self.pending_sync = False
            if self.collector:
                run = self.collector
                self.collector = None
                self.collection_timer.stop()
                self.notify("browser-cancel", runId=run)
            if self.task:
                self.task.cancel()
            self.notify(
                "sync-progress",
                message=(
                    "Force Synchronizing: aborting active run; collector restart queued."
                    if restart
                    else "동기화 중단 완료"
                ),
            )
            if not restart:
                self.notify("sync-cancelled", message="동기화 중단 완료")
            if restart and not self.task:
                self.restart_sync = False
                self.sync()
            self.publish_busy()

        def start_collector(self):
            self.collection_semester = api.store.timetable_config()["main"]
            self.collector = secrets.token_hex(16)
            self.collection_timer.start(210000)
            diagnostics.add("Collector started with the WebView2 login profile")
            from learning_calendar.incremental import cache_state

            self.notify("sync-started", runId=self.collector)
            self.notify(
                "browser-collect",
                runId=self.collector,
                cache=cache_state(api.store),
                attendanceSync=api.settings.get("attendance_sync") is True,
            )
            self.notify("sync-progress", message="학교 일정 확인 중")

        def browser_failed(self, params):
            if not self.collector or params.get("runId") != self.collector:
                return False
            run = self.collector
            self.collector = None
            self.collection_timer.stop()
            self.notify("browser-cancel", runId=run)
            if params.get("authentication") is True:
                self.logged_in = False
                self.notify("authentication", loggedIn=False)
            self.notify(
                "sync-error",
                message=str(
                    params.get("message") or "학교 일정을 확인하지 못했습니다."
                )[:300],
            )
            self.publish_busy()
            return True

        def browser_complete(self, params):
            if not self.collector or params.get("runId") != self.collector:
                return False
            payload = params.get("payload")
            from engine_webview import identity

            try:
                owner, _courses = identity(payload)
                if owner != api.store.get_meta("canvas_user_id"):
                    raise ValueError("수집한 학교 계정이 일치하지 않습니다.")
                if payload.get("transport") != "webview2" or not isinstance(
                    payload.get("results"), list
                ):
                    raise ValueError("수집 응답을 확인하지 못했습니다.")
            except (ValueError, TypeError):
                self.browser_failed(
                    dict(
                        runId=self.collector,
                        message="수집 응답과 학교 계정을 확인하지 못했습니다.",
                    )
                )
                raise
            self.collector = None
            self.collection_timer.stop()
            from engine_webview import BrowserSyncTask

            self.task = BrowserSyncTask(payload, api.store.path, self, grade_semester=self.collection_semester)
            self.collection_semester = None
            self.task.progress.connect(
                lambda message: self.notify("sync-progress", message=message)
            )
            self.task.success.connect(self.synced)
            self.task.error.connect(
                lambda message: self.notify("sync-error", message=message)
            )
            self.task.authentication_required.connect(
                lambda message: self.notify("sync-error", message=message)
            )
            self.task.finished.connect(self.sync_finished)
            self.task.start()
            return True

        def release_sync_reminder(self, token):
            if token and token == self.sync_reminder_token:
                self.released_sync_reminder_token = token
                self.check_reminders()

        def check_reminders(self):
            sync_token = self.sync_reminder_token
            if (
                self.closing
                or not self.reminders_ready
                or self.task
                or self.collector
                or (sync_token and sync_token != self.released_sync_reminder_token)
                or api.security.state()["locked"]
            ):
                return
            from learning_calendar.reminders import check
            from learning_calendar.medication_reminders import include_medicines

            trigger = "startup" if self.startup_reminder_pending else "timer"
            if sync_token:
                trigger = "sync"
            try:
                payload = check(api, trigger)
                if sync_token:
                    self.sync_reminder_token = None
                    self.released_sync_reminder_token = None
                if trigger == "startup" or payload:
                    self.startup_reminder_pending = False
                try:
                    payload = include_medicines(api, payload)
                except Exception as error:
                    diagnostics.add(f"Planner reminder failed: {type(error).__name__}")
                if payload:
                    self.notify("reminder", payload=payload)
            except Exception as error:
                diagnostics.add(f"Reminder failed: {type(error).__name__}")

        def synced(self, result):
            api.switch_store(result["path"])
            self.notify("data-changed")
            token = secrets.token_hex(16)
            self.sync_reminder_token = token

            QTimer.singleShot(20000, lambda: self.release_sync_reminder(token))
            self.notify(
                "sync-complete",
                reminderToken=token,
                message=result.get("sync_summary") or "동기화 완료",
                stats=result.get("stats", {}),
                warnings=result.get("warnings", []),
            )

        def maintenance_result(self, state):
            self.maintenance_state = state
            self.notify("developer-maintenance", **state)

        def maintenance_finished(self):
            task, self.maintenance = self.maintenance, None
            if task:
                task.deleteLater()
            if self.closing:
                self.finish_shutdown()

        def sync_finished(self):
            task, self.task = self.task, None
            if task:
                task.deleteLater()
            if self.restart_sync and not self.closing:
                self.restart_sync = False
                self.sync()
            self.publish_busy()
            if self.closing:
                self.finish_shutdown()
            else:
                self.check_reminders()

        def shutdown(self):
            if self.closing:
                return
            self.closing = True
            self.sync_timer_power()
            self.focus_timer.stop()
            self.review_timer.stop()
            self.chest_timer.stop()
            self.reminder_timer.stop()
            self.restart_sync = False
            self.restore_token = None
            if self.input:
                self.input.stop()
            if self.task:
                self.task.cancel()
            if self.maintenance:
                self.maintenance.cancel()
            if self.collector:
                self.notify("browser-cancel", runId=self.collector)
                self.collector = None
                self.collection_timer.stop()
            if self.updates:
                self.updates.cancel(keep_installer=self.install_on_exit)
            self.finish_shutdown()

        def finish_shutdown(self):
            if (
                self.closed
                or self.task
                or self.collector
                or self.restore_token
                or self.maintenance
            ):
                return
            self.closed = True
            if reader is not None:
                reader.close()
            api.close()
            if self.install_on_exit and self.updates and self.updates.installer:
                path, digest = self.updates.installer
                prefix = (
                    []
                    if getattr(sys, "frozen", False)
                    else [str(ROOT / "desktop/engine_main.py")]
                )
                subprocess.Popen(
                    [
                        sys.executable,
                        *prefix,
                        "--utility",
                        "install",
                        "--installer",
                        path,
                        "--digest",
                        digest,
                        "--wait-pid",
                        str(os.getppid()),
                    ],
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            QTimer.singleShot(0, app.quit)

    service = Service(TimerPower())

    def reader_timer_changed():
        if service.closing:
            return
        service.sync_timer_power()
        if api.focus.active:
            service.focus_timer.start()
        else:
            service.focus_timer.stop()
        service.notify("focus-resumed" if api.focus.running else "focus-paused", state=api.focus.state())
        service.publish_materials()

    from engine_reader import listen
    # A demo or test engine never binds the signed-in user's reader.
    isolated = folder if args.data_dir and folder.resolve() != data_folder().resolve() else None
    reader = listen(api, reader_timer_changed, isolated)
    http = None
    if args.dev_http:
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

        token = os.environ.get("CALIX_DEV_TOKEN", "")
        if len(token) < 32:
            raise ValueError("Set a development token of at least 32 characters")

        class Handler(BaseHTTPRequestHandler):
            def setup(self):
                super().setup()
                self.connection.settimeout(10)

            def log_message(self, *_):
                pass

            def do_POST(self):
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    self.send_error(400)
                    return
                if (
                    self.path != "/api"
                    or len(self.headers.get_all("X-Calix-Token", [])) != 1
                    or not secrets.compare_digest(self.headers.get("X-Calix-Token", "").encode(), token.encode())
                    or len(self.headers.get_all("Content-Length", [])) != 1
                    or self.headers.get("Transfer-Encoding") is not None
                    or not 0 < length <= 2 * 1024 * 1024
                    or self.headers.get_content_type() != "application/json"
                    or self.headers.get("Origin") not in (None, "http://127.0.0.1:5173")
                ):
                    self.send_error(403)
                    return
                try:
                    request = json.loads(self.rfile.read(length))
                except (ValueError, RecursionError, TimeoutError):
                    self.send_error(400)
                    return
                if not isinstance(request, dict):
                    self.send_error(400)
                    return
                ready = threading.Event()
                result = []
                request["_reply"] = lambda value: (result.append(value), ready.set())
                service.incoming.emit(request)
                if not ready.wait(90):
                    self.send_error(504)
                    return
                payload = json.dumps(result[0], ensure_ascii=False).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(payload)

        http = ThreadingHTTPServer(("127.0.0.1", args.dev_http), Handler)
        threading.Thread(target=http.serve_forever, daemon=True).start()
    else:
        service.input = StdioInput(
            service.incoming.emit,
            lambda message: emit(dict(id=None, error=message)),
            service,
        )
    try:
        code = app.exec()
    finally:
        service.timer_power(False)
    if http:
        http.shutdown()
    diagnostics.set_enabled(False)
    logging.getLogger().removeHandler(diagnostics)
    return code
