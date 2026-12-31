"""Narrow data API for the desktop UI. No web server or Qt Widgets dependency."""

from pathlib import Path
from contextlib import ExitStack
from dataclasses import asdict
from hashlib import sha256
from datetime import datetime
import json
import os
from learning_calendar import __version__ as VERSION
from learning_calendar import secure_db as sqlite3
from learning_calendar.storage import Store
from learning_calendar.models import KST
from learning_calendar.checklist_store import ChecklistStore
from learning_calendar.diary_store import DiaryStore
from learning_calendar.preferences import (
    DATE_ERAS, DEFAULT_THEME, HOME_CLOCKS, LANGUAGES, THEMES, default_timetable_colors, read_settings,
    validate_theme_palette, validate_timetable_colors, write_settings,
)
from learning_calendar.holidays import HolidayCalendar
from learning_calendar import clock_style, gana_reunion, graduation, graduation_album, planner, practice


class EngineAPI:
    def __init__(self, folder, *, session_locked=lambda: False, sleep_clock=lambda: 0.0):
        from engine_profiles import current
        self.device_folder = Path(folder)
        self.device_folder.mkdir(parents=True, exist_ok=True)
        self.upgrade = None
        if os.environ.get("CALIX_PREVIEW_ROOT"):
            from engine_upgrade import Upgrade
            self.upgrade = Upgrade.for_device(self.device_folder)
        self.folder = current(self.device_folder)
        self.profile_restart = False
        self.profile_welcome = (self.folder / "account-switch.dpapi").is_file()
        from learning_calendar.app_security import AppSecurity
        self.security = AppSecurity(self.folder)
        self.session_locked = session_locked
        self.sleep_clock = sleep_clock
        self.vesper_transfer = None
        from learning_calendar.focus_admin import FocusAdmin
        self.focus_admin = FocusAdmin(self.folder)
        legacy_database = (self.folder / "learning.db").is_file()
        self._open_stores()
        from engine_orchard_pack import OrchardPack
        existing = bool(legacy_database or self.settings.get("onboarding_complete") or self.store.get_meta("focus_stage")
                        or self.store.get_meta("assistant_bonds")
                        or self.store.db.execute("SELECT 1 FROM focus_sessions LIMIT 1").fetchone())
        if not existing and not self.security.state()["locked"]:
            from learning_calendar.assistant_home import read_home
            home = read_home(self.store)
            existing = bool(home["owned"] or home["rooms"] or home["boxes"] or home["space_background"])
        self.orchard_pack = OrchardPack(self.device_folder, existing)
        if self.upgrade:
            from engine_windows_handoff import launch
            launch(self.upgrade)

    def _open_stores(self, *, replace_placeholder=False):
        from learning_calendar.grades import initialize
        from learning_calendar.focus import FocusClock

        locked = self.security.state()["locked"]
        destination = lambda name: ":memory:" if locked else self.folder / name
        self.settings_path = self.folder / "settings.json"
        settings = read_settings(self.settings_path)
        name = settings.get("active_db", "learning.db")
        if not isinstance(name, str) or Path(name).name != name or not name.endswith(".db"):
            name = "learning.db"

        # Keep the locked placeholders until every real store is ready. A late
        # failure (e.g. a locked diary) must not publish a half-loaded profile.
        with ExitStack() as opening:
            store = Store(destination(name), open_existing=not locked and self.security.material is not None)
            opening.callback(store.close)
            initialize(store)
            checklist = ChecklistStore(store)
            checklist.freeze_imports(store.events())
            diary = DiaryStore(destination("journals.db"))
            opening.callback(diary.close)
            holidays = HolidayCalendar(destination("holidays.db"))
            opening.callback(holidays.close)
            focus = FocusClock(lambda: store, session_locked=self.session_locked, sleep_clock=self.sleep_clock)
            if replace_placeholder:
                self._close_stores()
            self.settings, self.store, self.checklist = settings, store, checklist
            self.diary, self.holidays, self.vault = diary, holidays, None
            self.focus = focus
            self.focus.store = lambda: self.store
            self.security.keep_open = lambda: self.focus.active or practice.counting(self.store)
            self._placeholder = locked
            opening.pop_all()

    def _resume_stores(self):
        if not self._placeholder:
            return
        try:
            self._open_stores(replace_placeholder=True)
        except Exception:
            self.security.lock("main")
            self.security.close()
            raise ValueError("학습 기록을 열지 못했습니다. 저장 파일을 확인한 뒤 다시 시도하세요.") from None

    def close(self):
        if self.upgrade:
            self.upgrade.close()
        if getattr(self, "_timetable_document", None) is not None:
            self._timetable_document.clear()
        self.orchard_pack.close()
        self._close_stores()
        self.security.close()

    def _close_stores(self):
        from learning_calendar import arxiv
        arxiv.clear(self)
        self.paper_preview = self.paper_search = self.paper_last_visit = None
        if getattr(self, "paper_job", None):
            self.paper_job.cancel()
            self.paper_job = None
        self.security.keep_open = lambda: False
        self._stop_vesper()
        self.focus.close()
        if self.vault:
            self.vault.close()
        self.diary.close()
        self.holidays.close()
        self.store.close()

    def switch_store(self, path):
        path = Path(path).resolve()
        if path.parent != self.folder.resolve() or not path.name.endswith(".db"):
            raise ValueError("계정 저장소를 확인하세요.")
        candidate = Store(path)
        from learning_calendar.grades import initialize
        initialize(candidate)
        try:
            checklist = ChecklistStore(candidate)
            checklist.freeze_imports(candidate.events())
            settings = dict(self.settings, active_db=path.name)
            write_settings(self.settings_path, settings)
        except Exception:
            candidate.close()
            raise
        changed_account = self.store.path.resolve() != candidate.path.resolve()
        if changed_account:
            self.focus.close()
        self._stop_vesper()
        self.store.close()
        self.store, self.checklist, self.settings = candidate, checklist, settings
        if changed_account:
            from learning_calendar.focus import FocusClock

            self.focus = FocusClock(lambda: self.store, session_locked=self.session_locked, sleep_clock=self.sleep_clock)

    def activate_account(self, owner):
        if (
            not isinstance(owner, str)
            or not owner.isascii()
            or not owner.isdigit()
            or not 0 < int(owner) < 2**63
        ):
            raise ValueError("학교 계정을 확인하세요.")
        current = self.store.get_meta("canvas_user_id")
        if current in ("", owner):
            self.store.set_meta("canvas_user_id", owner)
            return False
        target = self.folder / f"learning-user-{owner}.db"
        original = self.folder / "learning.db"
        if original.exists() and original != self.store.path:
            candidate = Store(original)
            try:
                if candidate.get_meta("canvas_user_id") == owner:
                    target = original
            finally:
                candidate.close()
        candidate = Store(target)
        try:
            if candidate.get_meta("canvas_user_id") not in ("", owner):
                raise ValueError("계정별 저장 파일을 확인하세요.")
        finally:
            candidate.close()
        self.switch_store(target)
        self.store.set_meta("canvas_user_id", owner)
        return True

    def bootstrap(self):
        state = self.security.state()
        theme = self.settings.get("theme", DEFAULT_THEME)
        palette = self.settings.get("theme_palettes", {}).get(theme, {})
        if state["locked"]:
            return dict(
                version=VERSION, events=[], hiddenEvents=[], courses=[], types=[], sessions=[],
                timetableTerms=[], mainTerm="", timetableConfigured=False, coursesByTerm={}, semesterArchives=[],
                sections=[], statuses=[], tasks=[], offDays=[], journals=[],
                holidays={}, personalHolidays=[], specialDates={}, lastSync="", syncSummary="",
                security=state,
                preferences=dict(theme=theme, theme_palette=palette, glass=True,
                                 reduce_motion=self.settings.get("reduce_motion", False),
                                 autosave_minutes=self.settings.get("autosave_minutes", 5),
                                 reminders=self.settings.get("reminders", {}), nickname=self.settings.get("nickname", ""), greeting="{닉네임}님, 오셨군요!",
                                 onboarding_complete=True, attendance_visible=False, attendance_sync=False,
                                 developer_mode=False, font_mode=self.settings.get("font_mode", "pretendard"),
                                 beta_updates=False,
                                 language=self.settings.get("language", "ko"),
                                 date_era=self.settings.get("date_era", "gregorian"),
                                 catholic=False, birthday=False, avatar=self.settings.get("avatar", "")),
            )
        from learning_calendar import grades, semester_archive, timetable_terms

        semesters = self.store.timetable_config()
        courses_by_term = {
            name: [asdict(course) for course in courses]
            for name, courses in grades.courses_by_term(self.store, semesters).items()
        }
        all_events = self.store.events(semester=semesters["main"])
        # These records are freshly materialized by Store.events() for this
        # snapshot. Rewalking each nested LMS field via asdict is unnecessary.
        events, hidden = [], []
        for event in all_events:
            item = vars(event).copy()
            if event.hidden:
                hidden.append(item)
            else:
                item.update(source_completed=event.completed, completed=event.effectively_completed)
                events.append(item)
        sections = self.checklist.sections()
        statuses = self.checklist.statuses()
        states = {status["id"]: status for status in statuses}
        protected = (self.security.material and self.security.policy["timetable"]
                     and "timetable" not in self.security.scopes)
        sessions = [] if protected else self.store.timetable(all_terms=True)
        current = [s for s in sessions if s["semester"] == semesters["main"]]
        year = datetime.now(KST).year
        return dict(
            version=VERSION,
            accountSwitch=self.profile_welcome,
            **({"legacyImport": self.upgrade.status()} if self.upgrade else {}),
            # Local guidance must survive restarts but never reveal an account name or path.
            guideScope="main" if self.folder == self.device_folder else sha256(self.folder.name.encode()).hexdigest()[:24],
            plannerContext=planner.context(self.store),
            hasPractice=practice.has_active(self.store),
            clockStyle=clock_style.read(self.store),
            examStyle=clock_style.read(self.store, exam=True),
            events=events,
            hiddenEvents=hidden,
            courses=courses_by_term[semesters["main"]],
            coursesByTerm=courses_by_term,
            semesterArchives=semester_archive.index(self.store),
            types=self.store.event_types(),
            security=state,
            sessions=sessions,
            timetableTerms=semesters["terms"],
            mainTerm=semesters["main"],
            otherProgramTerm=timetable_terms.other_program_term(self.store, semesters),
            timetableConfigured=semesters.get("confirmed", False),
            sections=sections,
            statuses=statuses,
            tasks=[
                row
                for section in sections
                for row in self.checklist.rows(
                    section["id"], all_events, current if section["id"] == 1 else (), states=states
                )
            ],
            offDays=self._off_days(),
            preferences=dict(
                {
                    k: self.settings.get(k, d)
                    for k, d in [
                        ("theme", DEFAULT_THEME),
                        ("home_clock", HOME_CLOCKS[0]),
                        ("timetable_colors", default_timetable_colors()),
                        ("reminders", {}),
                        ("attendance_visible", False),
                        ("attendance_sync", False),
                        ("anki_sync", False),
                        ("anki_auto_focus", True),
                        ("glass", True),
                        ("reduce_motion", False),
                        ("autosave_minutes", 5),
                        ("developer_mode", False),
                        ("beta_updates", False),
                        ("font_mode", "pretendard"),
                        ("language", "ko"),
                        ("date_era", "gregorian"),
                        ("nickname", ""),
                        ("department", ""),
                        ("graduation_year", None),
                        ("graduation_month", None),
                        ("avatar", ""),
                        ("greeting", "{닉네임}님, 오셨군요!"),
                        ("onboarding_complete", False),
                    ]
                },
                theme_palette=palette,
                catholic=self.holidays.catholic_enabled,
                birthday=self.holidays.birthday_enabled,
            ),
            ganaReturn=gana_reunion.bootstrap(self),
            graduation=graduation.status(
                self.store, self.settings.get("graduation_year"), self.settings.get("graduation_month"),
                datetime.now(KST).date(),
            ),
            lastSync=self.store.get_meta("last_sync"),
            syncSummary=self.store.get_meta("sync_summary"),
            **self._calendar_dates(year, year + 1),
            journals=self.diary.summaries(),
            privateDiaryMigration=self._private_diary_migration(),
        )

    def _calendar_dates(self, first, last, *, adjacent=True):
        # Each month grid can include days of the adjacent years. The boot
        # snapshot and later calendar.year requests must agree on those dates.
        years = range(max(1, first - 1), min(9999, last + 1) + 1)

        def collect(read):
            return {
                day.isoformat(): name
                for year in years
                for day, name in read(year).items()
                if not adjacent or first <= day.year <= last
                or (day.year < first and day.month == 12)
                or (day.year > last and day.month == 1)
            }

        holidays = collect(self.holidays.year)
        return dict(
            holidays=holidays,
            personalHolidays=[key for key in holidays if key in self.holidays.overrides],
            specialDates=collect(self.holidays.special_dates),
        )

    def _off_days(self):
        config = self.store.timetable_config()
        return next(
            t["offDays"] for t in config["terms"] if t["name"] == config["main"]
        )

    def event(self, key):
        value = next((e for e in self.store.current_events() if e.key == key), None)
        if value is None:
            raise ValueError("일정을 찾지 못했습니다.")
        return value

    def task(self, key):
        for section in self.checklist.sections():
            row = next(
                (
                    r
                    for r in self.checklist.rows(
                        section["id"], self.store.current_events(), self.store.timetable()
                    )
                    if r["id"] == key
                ),
                None,
            )
            if row:
                return row
        raise ValueError("할 일을 찾지 못했습니다.")

    def _diary(self, secret):
        if not secret:
            return self.diary
        if self.vault is None:
            from learning_calendar.diary_crypto import Vault

            self.vault = Vault(self.folder / "private-diary.db")
        return self.vault

    def _lock_vault(self):
        self.security.lock("diary")
        if self.vault:
            self.vault.lock()

    def _private_diary_migration(self):
        if not (self.folder / "private-diary.db").is_file():
            return False
        try:
            return self._diary(True).needs_migration
        except Exception:
            # Let the other menus load when the diary database cannot be opened.
            return False

    def _unlock_vault(self, p, *, migrate=False):
        import os
        from learning_calendar.diary_crypto import open_app_diary_key, unlock_material, wipe, wrap_diary_for_app

        if not self.security.material:
            raise ValueError("먼저 앱 비밀번호를 설정하세요.")
        vault = self._diary(True)
        if vault.needs_migration != migrate:
            raise ValueError("먼저 비밀 일기 암호를 변경하세요." if not migrate else "이미 앱 비밀번호를 사용 중입니다.")
        key = None
        self._lock_vault()
        try:
            self.security.unlock(p.get("password"), "diary")
            master = self.security.key
            if migrate:
                key = unlock_material(vault.header(), p.get("previous"))
                vault.activate(key)
                vault.replace_header(wrap_diary_for_app(master, key))
                self._lock_vault()
            elif vault.initialized:
                key = open_app_diary_key(master, vault.header())
                vault.activate(key)
            else:
                key = bytearray(os.urandom(32))
                vault.initialize(key, wrap_diary_for_app(master, key))
            return True
        except Exception:
            self._lock_vault()
            raise
        finally:
            wipe(key)

    def _stop_vesper(self):
        if self.vesper_transfer:
            self.vesper_transfer.close()
            self.vesper_transfer = None

    def _vesper(self, method, params):
        from learning_calendar.vesper_records import reconcile, workspace_id
        from learning_calendar.vesper_transfer import Transfer, addresses

        if method == "addresses":
            return addresses()
        if method == "close":
            self._stop_vesper()
            return True
        if method == "start":
            hosts = addresses()
            host = params.get("host") or next(iter(hosts), "")
            if host not in hosts:
                raise ValueError("같은 Wi-Fi에 연결한 뒤 다시 시도하세요.")
            self._stop_vesper()
            self.vesper_transfer = Transfer(host, workspace_id(self.store))
            return self.vesper_transfer.code()
        if method == "status":
            return self.vesper_transfer.status() if self.vesper_transfer else {"phase": "closed"}
        if method == "approve" and self.vesper_transfer:
            return self.vesper_transfer.approve(
                lambda offer: reconcile(self, offer, share_reader=params.get("reader") is True)
            )
        raise ValueError("연동 요청을 확인하세요.")

    def dispatch(self, method, p):
        if not isinstance(method, str) or not isinstance(p, dict):
            raise ValueError("요청을 확인하세요.")
        if self.profile_restart and method not in ("quit", "bootstrap", "security.state", "cloud.status"):
            raise ValueError("계정을 전환하려면 Calix를 다시 시작하세요.")
        self.security.require(method)
        if method.startswith("legacy."):
            if not self.upgrade:
                raise ValueError("이전 기록이 없습니다.")
            return self.upgrade.dispatch(self, method[7:], p)
        if method.startswith("timetable.plan."):
            from learning_calendar import enrollment
            if method == "timetable.plan.catalog":
                from learning_calendar import planner as planning
                from learning_calendar.course_document import CatalogRead
                workspace = planning.context(self.store)
                if p.get("context") != workspace:
                    raise ValueError(planning.STALE)
                if getattr(self, "_timetable_document", None) is None:
                    self._timetable_document = CatalogRead()
                return self._timetable_document.read(workspace, p)
            if method == "timetable.plan.earned":
                self.security.require("grades.read")
            return enrollment.dispatch(self.store, method.removeprefix("timetable.plan."), p)
        if method.startswith("research."):
            from learning_calendar import research
            return research.dispatch(self, method, p)
        if method.startswith("cloud."):
            from engine_cloud import Cloud
            if getattr(getattr(self, "cloud", None), "store", None) is not self.store:
                self.cloud = Cloud(self)
            return self.cloud.dispatch(self, method[6:], p)
        if method in ("orchard.status", "orchard.toggle", "orchard.remove"):
            if self.security.state()["locked"]:
                raise ValueError("먼저 잠금을 해제하세요.")
            from engine_orchard_pack import manifest, remove_records
            spec = manifest(p["pack"]) if p.get("pack") is not None else None
            pack = self.orchard_pack
            if method == "orchard.toggle":
                enabled = p.get("enabled")
                if type(enabled) is not bool:
                    raise ValueError("과수원 콘텐츠 설정을 확인하세요.")
                pack.enable(enabled)
                if enabled:
                    return pack.start(spec)
            elif method == "orchard.remove":
                if p.get("confirm") != "과수원 제거" or pack.status(spec)["busy"]:
                    raise ValueError("과수원 제거 요청을 확인하세요.")
                path = remove_records(self)
                pack.enable(False)
                pack.remove_art()
                return {**pack.status(spec), "backup": str(path)}
            elif p.get("auto") is True and pack.status(spec)["enabled"]:
                return pack.start(spec)
            return pack.status(spec)
        if method.startswith("vesper.transfer."):
            return self._vesper(method.removeprefix("vesper.transfer."), p)
        if method == "vesper.pairing.preview":
            from learning_calendar.vesper_pairing import issue_preview

            return issue_preview()
        if method.startswith("security."):
            if method == "security.state":
                state = self.security.state()
                if state["locked"]:
                    if getattr(self, "cloud", None):
                        self.cloud.clear_preview()
                    self._lock_vault()
                    self._stop_vesper()
                return state
            if method == "security.activity":
                if not self.security.expired():
                    import time
                    self.security.activity = time.monotonic()
                return self.security.state()
            if method == "security.verify":
                self.security.verify(p.get("password"))
                return True
            if method == "security.setup":
                if self.security.material:
                    raise ValueError("이미 비밀번호가 설정되어 있습니다.")
                policy = self.security.validate(p.get("policy"))
                self._close_stores()
                try:
                    self.security.initialize(p.get("password"), policy, p.get("mode", "legacy"))
                finally:
                    try:
                        self._open_stores()
                    except Exception:
                        if self.security.material is None:
                            raise
                        # A new lock can already be on disk. Fail closed, then let
                        # the normal unlock path retry with a fresh set of stores.
                        self.security.lock("main")
                        self.security.close()
                        self._open_stores()
                        raise ValueError("학습 기록을 열지 못했습니다. 잠금을 다시 해제하세요.") from None
            elif method == "security.unlock":
                self.security.unlock(p.get("password"), p.get("scope", "main"), p.get("replacement"), p.get("mode"))
                self._resume_stores()
            elif method == "security.recovery.save":
                self.security.set_recovery(p.get("password"), p["question"], p.get("answer"))
            elif method == "security.recover":
                self.security.recover(p.get("answer"), p.get("replacement"), p.get("mode"))
                self._resume_stores()
            elif method == "security.configure":
                self.security.configure(p.get("password"), p.get("policy"), p.get("replacement"), p.get("mode"))
                if getattr(self, "cloud", None):
                    self.cloud.clear_preview()
                self._lock_vault()
            elif method == "security.lock":
                scope = p.get("scope", "main")
                if scope == "main" and p.get("idle") is True and self.security.keep_open():
                    return self.security.state()
                self.security.lock(scope)
                if scope == "main":
                    from learning_calendar import arxiv
                    arxiv.clear(self)
                    self.paper_preview = self.paper_search = self.paper_last_visit = None
                    if getattr(self, "paper_job", None):
                        self.paper_job.cancel()
                        self.paper_job = None
                if getattr(self, "cloud", None):
                    self.cloud.clear_preview()
                self._stop_vesper()
                if scope in ("main", "diary"):
                    self._lock_vault()
            else:
                raise ValueError("잠금 요청을 확인하세요.")
            return self.security.state()
        if method in ("companion.install", "companion.install.status"):
            if self.security.state()["locked"]:
                raise ValueError("먼저 잠금을 해제하세요.")
            from learning_calendar import planner as companion_planner
            if set(p) != {"context"} or p["context"] != companion_planner.context(self.store):
                raise ValueError(companion_planner.STALE)
            from engine_companion_install import installation
            return installation.status(method == "companion.install")
        if method in ("companion.read", "companion.save"):
            if self.security.state()["locked"]:
                raise ValueError("먼저 잠금을 해제하세요.")
            from learning_calendar import companion
            prefs = companion.dispatch(self.folder, self.store, method, p, device_folder=self.device_folder)
            if not prefs.get("vacant"):
                graduation_album.visit(self.store, self.settings, prefs)
            return prefs
        if method.startswith("graduation."):
            if self.security.state()["locked"]:
                raise ValueError("먼저 잠금을 해제하세요.")
            if method.startswith("graduation.gana."):
                return gana_reunion.dispatch(self, method.removeprefix("graduation.gana."), p)
            if method in ("graduation.album", "graduation.bookmark"):
                return graduation_album.dispatch(self, method, p)
            if "context" in p and p["context"] != planner.context(self.store):
                raise ValueError(planner.STALE)
            return graduation.dispatch(self.store, self.settings, method.removeprefix("graduation."), p)
        if method.startswith("grades."):
            from learning_calendar.grades import dispatch
            return dispatch(self.store, method, p)
        if method.startswith("practice."):
            if method == "practice.start" or (method == "practice.control" and p.get("action") == "resume"):
                if p.get("context") != planner.context(self.store):
                    raise ValueError(planner.STALE)
                if self.focus.active:
                    raise ValueError("집중 타이머를 일시정지한 뒤 시험을 시작하세요.")
                if method == "practice.start":
                    from learning_calendar.home_stars import departure

                    return practice.dispatch(self.store, method, p, study_site=departure(self.store, self.focus.rewards()))
            return practice.dispatch(self.store, method, p)
        if method in ("planner.read", "focus.totals", "focus.achievements", "focus.home.read",
                      "focus.history", "focus.history.page", "focus.orchard.log", "focus.orchard.badges",
                      "focus.goal.read", "focus.regalia", "focus.home.interact", "focus.rewards",
                      "backup.export", "album.summary"):
            practice.checkpoint(self.store)
        if method == "clock.photo":
            if p.get("context") != planner.context(self.store):
                raise ValueError(planner.STALE)
            return clock_style.photo(self.store, p.get("key"), exam=p.get("exam") is True)
        if method == "clock.exam.save":
            if p.get("context") != planner.context(self.store):
                raise ValueError(planner.STALE)
            with self.store.db:
                clock_style.save(self.store, p.get("clockStyle"), p.get("clockPhoto"), exam=True)
            return True
        if method.startswith("album."):
            from learning_calendar import study_photos
            if method == "album.summary":
                self.focus.tick()
            return study_photos.dispatch(self.store, method, p)
        if method.startswith("weather."):
            from learning_calendar import home_weather
            return home_weather.dispatch(self.store, method, p)
        if method.startswith("ledger."):
            from learning_calendar import household
            return household.dispatch(self.store, method, p)
        if method.startswith("workPay."):
            from learning_calendar import work_pay
            return work_pay.dispatch(self.store, method, p)
        if method.startswith("planner."):
            if method not in ("planner.quotes", "planner.memos", "planner.cover", "planner.board"):
                self.focus.tick()
            return planner.dispatch(self.store, method, p)
        if method == "attendance.read":
            from learning_calendar.attendance import read

            from learning_calendar.grades import other_course_ids

            excluded = other_course_ids(self.store, self.store.timetable_config()["main"])
            return [row for row in read(self.store) if row["course_id"] not in excluded]
        if method.startswith("focus.admin."):
            developer = self.settings.get("developer_mode") and self.settings.get("developer_acknowledged")
            if method == "focus.admin.poll":
                return self.focus_admin.poll(self.focus, developer)
            if not developer:
                raise ValueError("Developer Mode is disabled.")
            if method == "focus.admin.enable":
                self.focus_admin.enable()
                from learning_calendar.master_protocol import read_badge_overrides, set_badge_override

                if "calix-developer" not in read_badge_overrides(self.store):
                    set_badge_override(self.store, {"badge": "calix-developer", "state": "grant"})
                return {"enabled": True}
            if method == "focus.admin.status":
                connected = self.focus_admin.enabled()
                return {"enabled": connected, "issue": self.focus_admin.link_issue}
            if method == "focus.admin.disable":
                self.focus_admin.disable()
                return {"enabled": False}
            raise ValueError("Unknown Calix Master Developer Kit request.")
        if method == "focus.subjects":
            return self.focus.subjects()
        if method == "focus.subjects.add":
            subjects, selected = self.focus.add_subject(p.get("name"))
            return {"subjects": subjects, "selected": selected}
        if method == "focus.tasks":
            return self.focus.tasks()
        if method == "focus.tasks.add":
            tasks, selected = self.focus.add_task(p.get("name"))
            return {"tasks": tasks, "selected": selected}
        if method == "focus.goal.read":
            return self.focus.goal_state(p.get("initial"))
        if method == "focus.goal.save":
            return self.focus.save_goal(p.get("goal"), p.get("allow_charge"))
        if method == "focus.state":
            return self.focus.state()
        if method == "focus.command":
            if p.get("action") in ("start", "begin", "nap_start") and practice.counting(self.store):
                raise ValueError("실전 모의고사를 일시정지한 뒤 집중 타이머를 시작하세요.")
            return self.focus.command(p)
        if method == "focus.totals":
            return self.focus.totals()
        if method == "focus.history":
            return self.focus.history(p.get("start"), p.get("end"))
        if method == "focus.history.page":
            return self.focus.history_page(
                p.get("page", 1), p.get("query", ""), include_week=p.get("includeWeek") is True
            )
        if method == "focus.orchard.log":
            return self.focus.orchard_log()
        if method == "focus.qa.status":
            from learning_calendar.qa_badge import qa_badge_receipt

            if not self.session_locked():
                self.focus_admin.poll_qa()
            return qa_badge_receipt(self.device_folder)
        if method == "focus.developer.badge":
            from learning_calendar.master_protocol import read_badge_overrides

            return read_badge_overrides(self.store).get("calix-developer") == "grant"
        if method == "focus.regalia":
            from learning_calendar.regalia import progress

            result = progress(self.focus)
            ending = graduation.status(self.store, self.settings.get("graduation_year"),
                                       self.settings.get("graduation_month"), datetime.now(KST).date())
            result["graduated"] = bool(ending and ending.get("state") == "completed")
            return result
        if method == "focus.orchard.badges":
            from learning_calendar.master_protocol import read_badge_overrides
            from learning_calendar.qa_badge import has_qa_badge

            return {**self.focus.orchard_badges(), "qa_tester": has_qa_badge(self.device_folder),
                    "overrides": read_badge_overrides(self.store)}
        if method == "focus.achievements":
            return self.focus.achievements()
        if method.startswith("focus.genesis."):
            from learning_calendar import genesis
            if self.security.state()["locked"]:
                raise ValueError("먼저 잠금을 해제하세요.")
            if p.get("route") in (None, "original"):
                if not gana_reunion.available(self.store, self.device_folder):
                    raise ValueError("설치된 어시스턴트를 확인하세요.")
            return genesis.dispatch(self.store, self.settings, self.focus, method.removeprefix("focus.genesis."), p)
        if method == "focus.home.equipment":
            from learning_calendar import assistant_home

            return assistant_home.equipment(assistant_home.read_home(self.store))
        if method in ("focus.home.read", "focus.home.interact", "focus.home.background", "focus.home.memories"):
            from learning_calendar import assistant_home
            from learning_calendar.focus import FRUIT_TIERS
            from learning_calendar.orchard_space import SPACE_LEVEL

            assistant = p.get("assistant")
            if "context" in p:
                if p["context"] != planner.context(self.store):
                    raise ValueError(planner.STALE)
            departure_assistant = p.get("departure_assistant")
            if assistant == "gana" or departure_assistant == "gana":
                if not gana_reunion.available(self.store, self.device_folder):
                    raise ValueError("설치된 어시스턴트를 확인하세요.")
            vacant = assistant == "vacant"
            if vacant:
                from learning_calendar import companion
                # The vacant room can still display its furniture and the fruit.
                if (not gana_reunion.away(self.store)
                        or p.get("context") != planner.context(self.store)
                        or companion.read(self.folder, self.store)["resident"] != "gana"
                        or departure_assistant is not None
                        or method not in ("focus.home.read", "focus.home.interact")
                        or p.get("action") in ("world_end", "spring", "space_departure", "pin", "read_page")):
                    raise ValueError(planner.STALE)
                assistant = "gana"
            if method == "focus.home.memories":
                from learning_calendar import home_memories
                from learning_calendar.assistant_bond import ASSISTANTS

                if assistant not in ASSISTANTS:
                    raise ValueError("어시스턴트를 확인하세요.")
                with self.store.db:
                    self.store.db.execute("BEGIN IMMEDIATE")
                    days = self.store.db.execute("""
                        SELECT COUNT(*) FROM (SELECT day FROM focus_sessions GROUP BY day HAVING SUM(seconds) >= 600)
                    """).fetchone()[0]
                    return home_memories.visit(self.store, assistant_home.read_home(self.store), assistant,
                                               days, day=assistant_home.today_key())
            stage = self.store.get_meta("focus_stage")
            level = int(stage) + 1 if stage in {str(i) for i in range(len(FRUIT_TIERS))} else 1
            growth = 0
            testing = self.focus.tier_override() is not None or self.focus.growth_preview() is not None
            if testing or level >= SPACE_LEVEL or not stage:
                rewards = self.focus.rewards()
                level = rewards["tier" if testing else "earnedTier"] + 1
                growth = rewards["stageGrowth" if testing else "growth"]
            else:
                self.focus.tick()
            if method == "focus.home.background":
                return assistant_home.orchard_background(self.store, level, growth, change="item" in p,
                                                         item=p.get("item"), catalog=p.get("catalog") is True)
            study_days = sum(row["seconds"] >= 600 for row in self.focus.focus_days())
            result = assistant_home.visit(self.store, assistant, level, study_days,
                                          p.get("action") if method == "focus.home.interact" else "read", p.get("item"),
                                          growth=growth, departure_assistant=departure_assistant, vacant=vacant,
                                          earned_progress=(rewards["earnedTier"] + 1, rewards["growth"]) if testing else None)
            if result.get("stars") is not None:
                drops = getattr(self.focus, "drops", None)
                result["stars"]["active"] = (drops.site if drops else None) or practice.study_site(self.store)
            return result
        if method in ("focus.bond.read", "focus.bond.interact"):
            from learning_calendar import assistant_bond

            assistant = p.get("assistant")
            if assistant == "gana":
                if not gana_reunion.available(self.store, self.device_folder):
                    raise ValueError("설치된 어시스턴트를 확인하세요.")
            self.focus.tick()
            if method == "focus.bond.interact":
                return assistant_bond.interact(self.store, assistant, p.get("action"), p.get("gift"))
            return assistant_bond.bond_state(self.store, assistant)
        if method in ("focus.assistant", "focus.assistant.art") and gana_reunion.away(self.store):
            return None
        if method == "focus.assistant":
            from learning_calendar.focus_assistant import available_assistant

            return available_assistant(self.device_folder, include_arrival=p.get("includeArrival") is not False)
        if method == "focus.assistant.art":
            from learning_calendar.focus_assistant import available_assistant, read_assistant_art

            if not available_assistant(self.device_folder, include_arrival=False):
                return None
            return read_assistant_art(self.device_folder, p.get("offset"), p.get("asset", "orchard"))
        if method == "focus.rewards":
            return self.focus.rewards()
        if method == "focus.appearance":
            return self.focus.set_pet_appearance(p.get("appearance"))
        if method == "focus.guide":
            from learning_calendar import anki_rewards, star_catalog
            from learning_calendar import assistant_bond, assistant_home, focus, focus_progression, home_fusion, home_interiors, orchard_space, room_build

            return {
                "growth": focus.FRUIT_TIERS,
                "care": {
                    "feed": focus.FEED_GROWTH / 100, "pet": focus.PET_GROWTH / 100, "water": focus.WATER_GROWTH / 100,
                    "pets": focus.PET_DAILY_LIMIT, "stress": focus.CHEEK_STRESS_LIMIT, "penalty": focus.CHEEK_GROWTH_PENALTY / 100,
                },
                "goal": {"free": focus.FREE_GOAL_CHANGES, "cost": focus.GOAL_CHANGE_COST},
                "room": {
                    "rarity": assistant_home.ROOM_GROWTH_RARITY, "complete": assistant_home.ROOM_GROWTH_COMPLETE,
                    "pair": assistant_home.ROOM_GROWTH_MATCH[2], "set": assistant_home.ROOM_GROWTH_MATCH[4],
                    "catalogSize": assistant_home.ROOM_GROWTH_CATALOG_SIZE, "catalogBonus": assistant_home.ROOM_GROWTH_CATALOG_BONUS,
                    "limit": assistant_home.ROOM_GROWTH_LIMIT,
                },
                "upgrade": {"minutes": star_catalog.BLOCK // 60, "stars": star_catalog.MAX_STARS,
                            "rules": [rule._asdict() for rule in star_catalog.UPGRADE_RULES],
                            "bonuses": star_catalog.SLOTS, "limit": star_catalog.BONUS_LIMIT,
                            "specialties": sum(len(row) for row in star_catalog.SPECIALTIES.values()),
                            "lateSpecialties": sum(len(row) - 1 for row in star_catalog.SPECIALTIES.values()),
                            "sites": len(star_catalog.SITES), "materials": len(star_catalog.MATERIALS)},
                "practice": {"daily": focus_progression.DAILY_PRACTICE, "weekly": focus_progression.WEEKLY_PRACTICE,
                             "weeklyMinutes": focus_progression.PRACTICE_MINUTES},
                "hyper": focus_progression.HYPER_REQUIREMENTS,
                "buildingInterval": room_build.INTERVAL, "buildingStart": len(room_build.STARTERS),
                "buildingTotal": len(room_build.STARTERS) + len(room_build.BONUS),
                "boxMinutes": assistant_home.ROLL_SECONDS // 60, "rarity": assistant_home.RARITY_CHANCES,
                "ankiDeckBoxes": anki_rewards.BOXES_PER_DECK,
                "ankiCardsPerBox": anki_rewards.CARDS_PER_BOX,
                "renameTicketChance": assistant_home.RENAME_TICKET_CHANCE,
                "starGuarantee": home_fusion.STAR_CAP, "itemGuarantee": home_fusion.COLLECTION_CAP,
                "interiorChance": home_interiors.CHANCE, "interiorGuarantee": home_interiors.GUARANTEE,
                "fusion": [home_fusion.odds(i, 0) for i in range(len(home_fusion.RULES))],
                "regions": assistant_home.REGIONS,
                "bondRanks": assistant_bond.RANKS, "bondPoints": assistant_bond.POINTS,
                "bondMinutes": assistant_bond.STUDY_SECONDS // 60,
                "oath": focus.OATH_TIERS,
                "oathLevel": focus.CALIX_STAGE + 1,
                "spaceLevel": orchard_space.SPACE_LEVEL,
                "spaceChapters": orchard_space.SPACE_CHART,
            }
        if method == "bootstrap":
            return self.bootstrap()
        if method in ("profile.save", "onboarding.finish"):
            nickname = p.get("nickname", self.settings.get("nickname", ""))
            greeting = p.get(
                "greeting", self.settings.get("greeting", "{닉네임}님, 오셨군요!")
            )
            theme = p.get("theme", self.settings.get("theme", DEFAULT_THEME))
            for value, limit in ((nickname, 30), (greeting, 120)):
                if (
                    not isinstance(value, str)
                    or not 0 < len(value.strip()) <= limit
                    or any(ord(c) < 32 and c != "\n" for c in value)
                ):
                    raise ValueError("닉네임과 홈 문구를 확인하세요.")
            if "\n" in nickname or theme not in THEMES:
                raise ValueError("닉네임과 테마를 확인하세요.")
            from learning_calendar.avatar import validate_avatar

            avatar = validate_avatar(p.get("avatar", self.settings.get("avatar", "")))
            settings = dict(
                self.settings,
                avatar=avatar,
                nickname=nickname.strip(),
                greeting=greeting.strip(),
                theme=theme,
            )
            if p.keys() & {"department", "graduation_year", "graduation_month"}:
                from learning_calendar.preferences import valid_department, valid_graduation_year, valid_graduation_month

                department = p.get("department", self.settings.get("department"))
                year = p.get("graduation_year", self.settings.get("graduation_year"))
                month = p.get("graduation_month", self.settings.get("graduation_month"))
                if not valid_department(department):
                    raise ValueError("학과를 입력하세요.")
                if not valid_graduation_year(year):
                    raise ValueError("졸업 예정 연도를 확인하세요.")
                if not valid_graduation_month(month):
                    raise ValueError("졸업 예정 월을 선택하세요.")
                settings.update(department=department.strip(), graduation_year=year, graduation_month=month)
            if method == "onboarding.finish":
                settings["onboarding_complete"] = True
            write_settings(self.settings_path, settings)
            self.settings = settings
            if method == "onboarding.finish" and not self.store.get_meta("onboarding_finished_on"):
                self.store.set_meta("onboarding_finished_on", datetime.now(KST).date().isoformat())
            graduation_album.visit(self.store, self.settings)
            return True
        if method == "data.reset":
            if p.get("confirmation") != "초기화":
                raise ValueError("초기화 확인이 필요합니다.")
            from engine_reset import reset_data

            reset_data(self)
            return True
        if method in ("backup.export", "backup.restore"):
            from learning_calendar.local_backup import (
                write_backup,
                read_backup,
                restore_backup,
            )

            raw = p.get("path")
            if (
                not isinstance(raw, str)
                or len(raw) > 4096
                or not Path(raw).is_absolute()
                or Path(raw).suffix.lower() != ".calix"
            ):
                raise ValueError("백업 파일을 선택하세요.")
            path = Path(raw)
            if method == "backup.restore" and not self.security.material:
                with path.open("rb") as stream:
                    protected = stream.read(25).startswith(b"Calix password backup v1")
                if protected:
                    raise ValueError("암호화 백업을 복원하려면 앱 비밀번호를 먼저 설정하세요.")
            if self.vault:
                self.vault.close()
                self.vault = None
            self.focus.tick()
            if method == "backup.export":
                write_backup(path, self.store, self.folder)
            else:
                value = read_backup(path, self.store.get_meta("canvas_user_id"), p.get("password"),
                                    diary_destination_key=self.security.key)
                recovery = self.folder / (
                    "recovery-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".calix"
                )
                write_backup(recovery, self.store, self.folder, recovery=True)
                self.focus.close()
                restore_backup(value, self.store, self.folder)
                from learning_calendar.focus import FocusClock

                self.focus = FocusClock(lambda: self.store, session_locked=self.session_locked, sleep_clock=self.sleep_clock)
                self.holidays.reload()
            return True
        if method == "event.save":
            e = self.event(p["key"])
            if e.manual:
                self.store.save_manual_event(
                    p["title"],
                    p.get("type_id", e.type_id),
                    p.get("due_at", e.due_at),
                    p.get("course_id", e.course_id),
                    p.get("note", ""),
                    e.completed,
                    e.key,
                    start_at=p.get("start_at", e.start_at),
                )
            else:
                self.store.save_event_details(
                    e.key, p["title"], p.get("type_id", e.type_id), p.get("note", "")
                )
            return asdict(self.event(e.key))
        if method == "event.complete":
            e = self.event(p["key"])
            if not e.manual:
                raise ValueError("학교 일정의 완료 상태는 동기화로 확인합니다.")
            if type(p["completed"]) is not bool:
                raise ValueError("완료 상태를 확인하세요.")
            self.store.complete_manual_event(e.key, p["completed"])
            graduation_album.event_done(self.store, e, p["completed"])
            return True
        if method == "event.markLocal":
            event = self.event(p["key"])
            completed = p.get("completed")
            if event.manual or event.kind not in ("assignment", "movie") or type(completed) is not bool:
                raise ValueError("완료 상태를 확인하세요.")
            self.store.set_event_local_state(event.key, manually_completed=completed)
            graduation_album.event_done(self.store, event, completed)
            return True
        if method == "event.hide":
            event = self.event(p["key"])
            hidden = p.get("hidden")
            if type(hidden) is not bool:
                raise ValueError("일정 표시 상태를 확인하세요.")
            self.store.set_event_local_state(event.key, hidden=hidden)
            return True
        if method == "event.add":
            return self.store.save_manual_event(
                p["title"],
                p["type_id"],
                p.get("due_at"),
                p.get("course_id", 0),
                p.get("note", ""),
                start_at=p.get("start_at"),
            )
        if method == "event.move":
            self.store.move_manual_event(p["key"], p["days"])
            return True
        if method == "event.resize":
            self.store.resize_manual_event(p["key"], p["start"], p["end"])
            return True
        if method == "event.delete":
            e = self.event(p["key"])
            if not e.manual:
                raise ValueError("학교 일정은 삭제할 수 없습니다.")
            self.store.remove_manual_event(e.key)
            return True
        if method == "type.save":
            return self.store.save_event_type(p["name"], p["color"], p.get("id"))
        if method == "type.delete":
            self.store.remove_event_type(p["id"])
            return True
        if method == "checklist.import":
            keys = p.get("keys", [])
            if (
                not isinstance(keys, list)
                or len(keys) > 20000
                or any(not isinstance(k, str) for k in keys)
            ):
                raise ValueError("일정을 선택하세요.")
            available = {e.key: e for e in self.store.current_events()}
            return self.checklist.import_events(
                [available[k] for k in dict.fromkeys(keys) if k in available]
            )
        if method == "checklist.add":
            return self.checklist.add(
                p.get("section_id", 1), p.get("title", "새 할 일"), p.get("due_at")
            )
        if method == "checklist.save":
            self.checklist.save(self.task(p["id"]), p["field"], p["value"])
            return True
        if method == "checklist.toggle":
            if type(p["checked"]) is not bool:
                raise ValueError("완료 상태를 확인하세요.")
            self.checklist.toggle(self.task(p["id"]), p["checked"])
            return True
        if method == "checklist.delete":
            self.checklist.trash([self.task(p["id"])])
            return True
        if method == "section.save":
            return self.checklist.save_section(p["name"], p.get("id"))
        if method == "section.delete":
            self.checklist.delete_section(p["id"])
            return True
        if method == "status.save":
            return self.checklist.save_status(
                p["name"], p["color"], p.get("kind", "open"), p.get("id")
            )
        if method == "status.delete":
            self.checklist.delete_status(p["id"])
            return True
        if method == "timetable.colors":
            colors = validate_timetable_colors(p)
            write_settings(self.settings_path, dict(self.settings, timetable_colors=colors))
            self.settings["timetable_colors"] = colors
            return True
        if method == "timetable.save":
            if "slots" in p and not p.get("is_online", False):
                return self.store.add_timetable_slots(p, p["slots"], p.get("id"))
            return self.store.add_timetable(
                p["course_id"],
                p.get("day", 0),
                p.get("start_time", ""),
                p.get("end_time", ""),
                p.get("professor", ""),
                p.get("room", ""),
                p.get("id"),
                color=p.get("color", ""),
                title=p.get("title", ""),
                is_online=p.get("is_online", False),
                semester=p.get("semester"),
            )
        if method == "timetable.delete":
            self.store.remove_timetable(p["id"])
            return True
        if method == "semester.archive":
            from learning_calendar.semester_archive import read

            return read(self.store, p.get("name"), p.get("savedAt"))
        if method == "semester.roster":
            from learning_calendar.grades import roster_with_legacy

            rosters = roster_with_legacy(self.store, self.store.timetable_config()["main"])
            if p.get("forMove") is not True:
                return rosters
            protected = {}
            if not (self.security.material and self.security.policy["grades"] and "grades" not in self.security.scopes):
                for row in self.store.db.execute("SELECT semester,id FROM grade_items WHERE id LIKE 'course:%'"):
                    cid = row["id"][7:]
                    if cid.isascii() and cid.isdecimal() and len(cid) <= 19:
                        protected.setdefault(row["semester"], []).append(int(cid))
            return dict(rosters=rosters, protected=protected)
        if method == "semester.move":
            from learning_calendar.grades import move_canvas_courses

            ids = p.get("course_ids")
            selected = self.focus.course_id and isinstance(ids, list) and self.focus.course_id in ids
            if selected and self.focus.anki_deck is None and self.focus.has_unfinished_session():
                raise ValueError("과목을 옮기려면 학습 타이머를 종료하세요.")
            moved = move_canvas_courses(self.store, p)
            if selected:
                self.focus.clear_completed_activity()
            return moved
        if method in (
            "timetable.term.add",
            "timetable.term.main",
            "timetable.term.configure",
            "semester.add",
            "semester.main",
            "semester.configure",
        ):
            from learning_calendar.timetable_terms import update

            year, term = p.get("year"), p.get("term")
            changing = method.endswith("main")
            create = changing and p.get("create") is True
            if not changing or create:
                if (
                    type(year) is not int
                    or not 1900 <= year <= 2200
                    or not (
                        (type(term) is int and term in (1, 2))
                        or (type(term) is str and term in ("여름", "겨울"))
                    )
                ):
                    raise ValueError("학년도와 학기를 확인하세요.")
                from learning_calendar.timetable_terms import program, semester_name

                current = self.store.timetable_config()["main"]
                track = p.get("program", program(current))
                name = semester_name(year, term, track)
                if method.endswith("configure") and track != program(current):
                    # Initial setup may select graduate mode. Never convert a
                    # provisional undergraduate term with existing data in place.
                    if self.store.timetable_config()["confirmed"]:
                        raise ValueError("이미 학기가 설정되어 있습니다.")
                    if p.get("previous", current) != current:
                        raise ValueError("현재 학기가 바뀌었습니다. 다시 확인하세요.")
                    if self.focus.has_unfinished_session() or practice.has_active(self.store):
                        raise ValueError("학기 변경 전 학습 타이머를 종료하세요. 누적 집중 시간은 유지됩니다.")
                    if (self.store.courses() or self.store.timetable() or self.focus.subjects()
                            or self.focus.tasks() or self.store.db.execute(
                                "SELECT 1 FROM grade_items UNION ALL SELECT 1 FROM grade_scales "
                                "UNION ALL SELECT 1 FROM focus_sessions LIMIT 1"
                            ).fetchone()):
                        method, changing, create = "semester.main", True, True
                        p = {**p, "previous": current}
            else:
                name = p.get("name")
            switching = changing and name != self.store.timetable_config()["main"]
            if switching and self.focus.has_unfinished_session():
                raise ValueError("학기 변경 전 학습 타이머를 종료하세요. 누적 집중 시간은 유지됩니다.")
            if switching and practice.has_active(self.store):
                raise ValueError("모의고사 종료 후 학기를 변경하세요.")
            result = update(self.store, method.rsplit(".", 1)[1], name, previous=p.get("previous"), create=create)
            if switching:
                # A widget can call "start" without a new subject selection.
                self.focus.clear_completed_activity()
            return result
        if method == "timetable.off":
            days = p["days"]
            if not isinstance(days, list) or any(
                type(day) is not int or not 0 <= day < 7 for day in days
            ):
                raise ValueError("요일을 확인하세요.")
            from learning_calendar.timetable_terms import update

            update(
                self.store,
                "off",
                p.get("semester") or self.store.timetable_config()["main"],
                sorted(set(days)),
            )
            return True
        if method.startswith("diary.") and p.get("secret") and "diary" not in self.security.scopes:
            raise ValueError("비밀 일기가 잠겨 있습니다.")
        if method == "diary.list":
            return self._diary(p.get("secret", False)).summaries()
        if method == "diary.read":
            return self._diary(p.get("secret", False)).read(p["id"])
        if method == "diary.save":
            return self._diary(p.get("secret", False)).save(p["value"], p.get("id"))
        if method == "diary.delete":
            from learning_calendar.cloud_deletions import record as record_delete
            secret = p.get("secret", False)
            self._diary(secret).remove(p["id"])
            with self.store.db:
                record_delete(self.store.db, "vault.entries" if secret else "journals", p["id"])
            return True
        if method == "vault.state":
            vault = self._diary(True)
            return dict(initialized=vault.initialized, unlocked=vault.unlocked, needs_migration=vault.needs_migration)
        if method == "vault.unlock":
            return self._unlock_vault(p)
        if method == "vault.migrate":
            return self._unlock_vault(p, migrate=True)
        if method == "vault.lock":
            self._lock_vault()
            return True
        if method == "reminders.save":
            from learning_calendar.reminders import validate

            settings = validate(p)
            self.settings["reminders"] = settings
            write_settings(self.settings_path, self.settings)
            return settings
        if method == "preferences.palette.save":
            if not self.settings.get("developer_mode"):
                raise ValueError("Enable Developer Mode first.")
            theme = p.get("theme")
            if theme not in THEMES:
                raise ValueError("Unknown theme.")
            palette = validate_theme_palette(p.get("colors"))
            palettes = dict(self.settings.get("theme_palettes", {}))
            if palette:
                palettes[theme] = palette
            else:
                palettes.pop(theme, None)
            write_settings(self.settings_path, dict(self.settings, theme_palettes=palettes))
            self.settings["theme_palettes"] = palettes
            return palette
        if method == "preferences.save":
            from learning_calendar.preferences import AUTOSAVE_MINUTES

            autosave_minutes = p.get("autosave_minutes", self.settings.get("autosave_minutes", 5))
            if type(autosave_minutes) is not int or autosave_minutes not in AUTOSAVE_MINUTES:
                raise ValueError("자동 저장 주기를 확인하세요.")
            developer_mode = p.get(
                "developer_mode", self.settings.get("developer_mode", False)
            )
            if type(developer_mode) is not bool:
                raise ValueError("Developer Mode must be a boolean.")
            if (
                developer_mode
                and "developer_mode" in p
                and p.get("developer_acknowledged") is not True
            ):
                raise ValueError("Acknowledge the Developer Mode warning first.")
            beta_updates = p.get("beta_updates", self.settings.get("beta_updates", False))
            if type(beta_updates) is not bool:
                raise ValueError("Beta Plan must be a boolean.")
            if p.get("beta_updates") is True and not developer_mode:
                raise ValueError("Enable Developer Mode before joining the Beta Plan.")
            home_clock = p.get("home_clock", self.settings.get("home_clock", HOME_CLOCKS[0]))
            if home_clock not in HOME_CLOCKS:
                raise ValueError("시계 테마를 확인하세요.")
            theme = p.get("theme", self.settings.get("theme", DEFAULT_THEME))
            glass = p.get("glass", self.settings.get("glass", True))
            reduce_motion = p.get("reduce_motion", self.settings.get("reduce_motion", False))
            if type(reduce_motion) is not bool:
                raise ValueError("모션 줄이기 설정을 확인하세요.")
            mode = p.get("font_mode", self.settings.get("font_mode", "pretendard"))
            language = p.get("language", self.settings.get("language", "ko"))
            if language not in LANGUAGES:
                raise ValueError("지원하는 언어를 선택하세요.")
            date_era = p.get("date_era", self.settings.get("date_era", "gregorian"))
            if date_era not in DATE_ERAS:
                raise ValueError("날짜 표기를 확인하세요.")
            if (
                theme not in THEMES
                or type(glass) is not bool
                or mode not in ("pretendard", "windows")
            ):
                raise ValueError("테마를 확인하세요.")
            menu_settings = {
                key: p.get(key, self.settings.get(key, False))
                for key in ("attendance_visible", "attendance_sync", "anki_sync")
            }
            menu_settings["anki_auto_focus"] = p.get("anki_auto_focus", self.settings.get("anki_auto_focus", True))
            if any(type(value) is not bool for value in menu_settings.values()):
                raise ValueError("메뉴 활성화 설정을 확인하세요.")
            settings = dict(
                self.settings,
                **menu_settings,
                theme=theme,
                home_clock=home_clock,
                glass=glass,
                reduce_motion=reduce_motion,
                autosave_minutes=autosave_minutes,
                font_mode=mode,
                language=language,
                date_era=date_era,
                developer_mode=developer_mode,
                beta_updates=developer_mode and beta_updates,
                developer_acknowledged=developer_mode
                and (
                    p.get("developer_acknowledged") is True
                    or self.settings.get("developer_acknowledged") is True
                ),
            )
            if "clockStyle" in p:
                if p.get("context") != planner.context(self.store):
                    raise ValueError(planner.STALE)
                with self.store.db:
                    clock_style.save(self.store, p["clockStyle"], p.get("clockPhoto"))
                    write_settings(self.settings_path, settings)
            else:
                write_settings(self.settings_path, settings)
            self.settings.update(settings)
            graduation_album.visit(self.store, self.settings)
            if not developer_mode:
                self.focus_admin.disable()
            return True
        if method == "holiday.save":
            self.holidays.save(p["date"], p["name"], p.get("enabled", True))
            return True
        if method == "holiday.reset":
            from learning_calendar.cloud_deletions import record as record_delete
            self.holidays.reset(p["date"])
            with self.store.db:
                record_delete(self.store.db, "holiday_overrides", p["date"])
            return True
        if method == "calendar.year":
            year = p.get("year")
            if type(year) is not int or not 1900 <= year <= 9998:
                raise ValueError("연도를 확인하세요.")
            return self._calendar_dates(year, year, adjacent=False)
        if method == "special.save":
            if (
                type(p.get("catholic")) is not bool
                or type(p.get("birthday")) is not bool
            ):
                raise ValueError("일정 설정을 확인하세요.")
            self.holidays.set_catholic(p["catholic"])
            self.holidays.set_birthday(p["birthday"])
            return True
        raise ValueError("지원하지 않는 요청입니다.")
