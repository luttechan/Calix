import sys, json, subprocess
from pathlib import Path
from dataclasses import replace
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "desktop"))
from engine_api import EngineAPI
from learning_calendar import __version__
from learning_calendar.models import Course, Event
from learning_calendar.preferences import read_settings
from learning_calendar.updates import BETA_API, LATEST_API, RELEASES, select_release, version_key


@pytest.fixture
def engine(tmp_path):
    api = EngineAPI(tmp_path)
    rows = [
        Event("a", 1, "수업", "assignment", "과제", "2026-11-03T23:59:00+09:00", False),
        Event("m", 1, "수업", "movie", "영상", None, True),
    ]
    api.store.apply_batch(
        [Course(1, "수업")], {(1, "assignment"): rows[:1], (1, "movie"): rows[1:]}
    )
    yield api
    api.close()


def test_orchard_upgrade_and_disable_preserve_all_owned_data(tmp_path):
    from learning_calendar.assistant_home import KEY, read_home

    api = EngineAPI(tmp_path)
    assert api.dispatch("orchard.status", {})["enabled"] is False
    record = read_home(api.store)
    record["owned"] = ["ribbon-lamp"]
    record["boxes"] = 14
    api.store.set_meta(KEY, json.dumps(record))
    api.store.set_meta("focus_stage", "7")
    api.close()
    (tmp_path / "orchard-mode.json").unlink()
    reopened = EngineAPI(tmp_path)
    try:
        assert reopened.dispatch("orchard.status", {})["enabled"] is True
        reopened.dispatch("orchard.toggle", {"enabled": False})
        assert read_home(reopened.store) == record
        assert reopened.store.get_meta("focus_stage") == "7"
    finally:
        reopened.close()
    reopened = EngineAPI(tmp_path)
    try:
        assert reopened.dispatch("orchard.status", {})["enabled"] is False
        assert read_home(reopened.store) == record
    finally:
        reopened.close()


def test_orchard_removal_requires_confirmation_and_recoverable_backup(engine):
    from learning_calendar.assistant_home import KEY, read_home
    from learning_calendar.local_backup import read_backup

    record = read_home(engine.store)
    record["owned"] = ["ribbon-lamp"]
    engine.store.set_meta(KEY, json.dumps(record))
    engine.store.set_meta("focus_stage", "7")
    with engine.store.db:
        engine.store.db.execute("INSERT INTO focus_sessions VALUES (?, '2026-12-07', 1800)", ("a" * 32,))
    with pytest.raises(ValueError, match="제거 요청"):
        engine.dispatch("orchard.remove", {})
    assert read_home(engine.store)["owned"] == ["ribbon-lamp"]
    result = engine.dispatch("orchard.remove", {"confirm": "과수원 제거"})
    assert not result["enabled"]
    assert read_home(engine.store)["owned"] == []
    assert engine.store.get_meta("focus_stage") == "0"
    assert engine.store.db.execute("SELECT count(*) FROM focus_sessions").fetchone()[0] == 1
    restored = read_backup(result["backup"])
    assert restored["assistant_homes"]["owned"] == ["ribbon-lamp"]
    assert restored["focus_stage"] == "7"


def test_orchard_asset_verification_keeps_active_pack_if_replacement_fails(engine, tmp_path):
    import hashlib
    from zipfile import ZipFile

    pack = engine.orchard_pack
    pack.root.mkdir()
    archive = tmp_path / "art.zip"

    def spec(name):
        with ZipFile(archive, "w") as zipped:
            zipped.writestr(name, b"art")
        return {"version": "1.9.6", "sha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
                "size": archive.stat().st_size}

    original = spec("orchard-art.webp")
    pack._install(archive, tmp_path, original)
    assert pack.status(original)["installed"]
    replacement = spec("../outside.bin")
    create = tmp_path / "replacement"
    create.mkdir()
    with pytest.raises(ValueError, match="asset name"):
        pack._install(archive, create, replacement)
    assert pack.status(original)["installed"]
    assert not pack.status(replacement)["installed"]
    assert not (tmp_path / "outside.bin").exists()


def test_developer_palette_validation_theme_switch_and_reload(engine):
    edit = {"theme": "sky", "colors": {"accent": "#A1B2C3"}}
    with pytest.raises(ValueError, match="Developer Mode"):
        engine.dispatch("preferences.palette.save", edit)
    engine.dispatch("preferences.save", {"developer_mode": True, "developer_acknowledged": True})
    engine.dispatch("preferences.save", {"theme": "sky"})
    engine.dispatch("preferences.palette.save", edit)
    assert engine.bootstrap()["preferences"]["theme_palette"] == {"accent": "#a1b2c3"}
    assert read_settings(engine.settings_path)["theme_palettes"] == {"sky": {"accent": "#a1b2c3"}}
    with pytest.raises(ValueError, match="hex colors"):
        engine.dispatch("preferences.palette.save", {"theme": "sky", "colors": {"--bg": "url(invalid)"}})
    engine.dispatch("preferences.save", {"theme": "mint"})
    assert not engine.bootstrap()["preferences"]["theme_palette"]
    engine.dispatch("preferences.save", {"theme": "sky"})
    engine.dispatch("preferences.palette.save", {"theme": "sky", "colors": {}})
    assert not read_settings(engine.settings_path)["theme_palettes"]


def test_idle_app_lock_waits_while_focus_is_running(engine):
    policy = dict(engine.security.policy, main=True)
    engine.dispatch("security.setup", {"password": "test-passphrase", "mode": "password", "policy": policy})
    engine.dispatch("focus.command", {"action": "start"})
    engine.security.activity -= 3600
    assert not engine.dispatch("security.state", {})["locked"]
    assert not engine.dispatch("security.lock", {"scope": "main", "idle": True})["locked"]
    assert engine.dispatch("focus.state", {})["running"]
    assert engine.dispatch("security.lock", {"scope": "main"})["locked"]
    assert engine.focus.running
    with pytest.raises(ValueError, match="잠금을 해제"):
        engine.dispatch("focus.state", {})
    before = engine.focus.elapsed
    engine.focus.mark -= 5
    engine.focus.tick()
    assert engine.focus.elapsed >= before + 5
    engine.dispatch("security.unlock", {"password": "test-passphrase", "scope": "main"})
    assert engine.dispatch("focus.state", {})["running"]


def test_sync_completion_sound_preferences(engine):
    assert engine.bootstrap()["preferences"]["reminders"]["sync_track"] == "1"
    engine.dispatch("reminders.save", {"sync_track": "10"})
    assert read_settings(engine.settings_path)["reminders"]["sync_track"] == "10"
    with pytest.raises(ValueError):
        engine.dispatch("reminders.save", {"sync_track": "11"})


@pytest.mark.parametrize("language", ["zh-Hans", "zh-Hant", "de", "es", "fr", "pt-BR", "vi", "ru", "ar"])
def test_language_preferences_are_persisted(engine, language):
    engine.dispatch("preferences.save", {"language": language})
    assert engine.bootstrap()["preferences"]["language"] == language
    assert read_settings(engine.settings_path)["language"] == language


def test_reduce_motion_is_opt_in_and_persisted(engine):
    assert engine.bootstrap()["preferences"]["reduce_motion"] is False
    engine.dispatch("preferences.save", {"reduce_motion": True})
    assert read_settings(engine.settings_path)["reduce_motion"] is True
    engine.dispatch("preferences.save", {"theme": "sky"})
    assert engine.bootstrap()["preferences"]["reduce_motion"] is True
    with pytest.raises(ValueError, match="모션"):
        engine.dispatch("preferences.save", {"reduce_motion": "false"})
    engine.dispatch("preferences.save", {"reduce_motion": False})
    assert read_settings(engine.settings_path)["reduce_motion"] is False


def test_release_164_follows_legacy_revision_labels():
    tags = ["1.6.2", "v1.6.30", "v1.6.31", "v1.6.32", "v1.6.4", "v1.7.0", "v1.7.1", "v1.7.2", "v1.7.3", "v1.7.4", "v1.7.5", "v1.7.6-beta.1", "v1.7.6-beta.2", "v1.7.6-beta.10", "v1.7.6"]
    assert sorted(tags, key=version_key) == tags


def test_beta_plan_requires_developer_mode_and_is_cleared_when_disabled(engine):
    assert engine.bootstrap()["preferences"]["beta_updates"] is False
    with pytest.raises(ValueError, match="Developer Mode"):
        engine.dispatch("preferences.save", {"beta_updates": True})
    engine.dispatch("preferences.save", {"developer_mode": True, "developer_acknowledged": True})
    engine.dispatch("preferences.save", {"beta_updates": True})
    from learning_calendar.preferences import read_settings

    assert read_settings(engine.settings_path)["beta_updates"] is True
    engine.dispatch("preferences.save", {"developer_mode": False})
    assert read_settings(engine.settings_path)["beta_updates"] is False


def test_beta_channel_ignores_unpublished_releases_and_compares_sequences():
    def release(tag, day, **overrides):
        return dict(tag_name=tag, html_url=f"{RELEASES}/tag/{tag}",
                    published_at=f"2026-11-{day:02d}T10:00:00Z",
                    prerelease="-beta." in tag, **overrides)

    stable = release("v1.7.6", 20)
    beta1 = release("v1.7.6-beta.1", 21)
    beta2 = release("v1.7.6-beta.2", 22)
    beta10 = release("v1.7.6-beta.10", 23)
    draft = release("v1.7.9-beta.1", 23, draft=True)
    assert select_release(stable).tag == stable["tag_name"]
    with pytest.raises(ValueError, match="채널"):
        select_release(beta1)
    assert select_release([draft, beta10, beta1, stable, beta2], allow_beta=True).tag == beta10["tag_name"]
    final = release("v1.7.6", 25)
    assert select_release([beta10, final], allow_beta=True).tag == final["tag_name"]
    later_stable = release("v1.7.9", 20)
    assert select_release([beta10, later_stable], allow_beta=True).tag == later_stable["tag_name"]


def test_update_plan_switch_invalidates_beta_candidates(monkeypatch):
    from PySide6.QtCore import QCoreApplication
    from engine_updates import UpdateService

    application = QCoreApplication.instance() or QCoreApplication([])
    service = UpdateService(lambda *args, **kwargs: None)
    requests = []
    monkeypatch.setattr(service, "request", requests.append)
    service.check(automatic=True)
    service.set_beta_enabled(True)
    service.check()
    assert requests == [LATEST_API, BETA_API]
    service.release = select_release([dict(tag_name="v1.7.6-beta.2", prerelease=True,
                                           html_url=f"{RELEASES}/tag/v1.7.6-beta.2")], allow_beta=True)
    service.set_beta_enabled(False)
    assert service.release is None
    assert service.phase == "idle"
    assert QCoreApplication.instance() is application


def test_bootstrap_json_never_loads_qt_widgets_or_private_diary(engine):
    data = engine.dispatch("bootstrap", {})
    json.dumps(data, ensure_ascii=False)
    assert (
        data["version"] == __version__
        and len(data["events"]) == 2
        and not data["tasks"]
        and engine.vault is None
    )
    assert "cookies" not in data and "password" not in data


def test_explicit_checklist_import_edits_survive_refresh(engine):
    assert engine.dispatch("checklist.import", {"keys": ["a"]}) == 1
    tasks = engine.bootstrap()["tasks"]
    assert len(tasks) == 1 and tasks[0]["source_key"] == "a"
    engine.dispatch(
        "checklist.save", {"id": tasks[0]["id"], "field": "role", "value": "발표"}
    )
    assert engine.bootstrap()["tasks"][0]["role"] == "발표"
    assert engine.dispatch("checklist.import", {"keys": ["a"]}) == 0
    engine.dispatch("checklist.delete", {"id": tasks[0]["id"]})
    assert not engine.bootstrap()["tasks"]


def test_new_profile_lock_open_failure_is_retryable(engine, monkeypatch):
    from learning_calendar import secure_db
    from engine_api import Store
    path = engine.store.path
    engine.store.set_meta("retained", "yes")
    def fail_real_store(*args, **kwargs):
        if kwargs.get("open_existing"):
            raise PermissionError("fixture file busy")
        return Store(*args, **kwargs)
    setup = dict(password="only-a-fixture", mode="password", policy={**engine.security.policy, "main": True})
    with monkeypatch.context() as patch:
        patch.setattr("engine_api.Store", fail_real_store)
        with pytest.raises(ValueError, match="학습 기록"):
            engine.dispatch("security.setup", setup)
    assert engine.dispatch("security.state", {})["locked"] and not secure_db.key_for(path)
    with pytest.raises(ValueError, match="이미 비밀번호"):
        engine.dispatch("security.setup", setup)
    engine.dispatch("security.unlock", dict(password=setup["password"]))
    assert engine.store.path == path
    assert engine.store.get_meta("retained") == "yes"


def test_partial_lock_setup_can_resume_without_restart(engine, monkeypatch):
    from learning_calendar import secure_db

    path = engine.store.path
    engine.store.set_meta("before_migration", "retained")
    original = secure_db.encrypt_database
    converted = []

    def interrupt_second(database, key):
        if converted:
            raise PermissionError("fixture private path")
        original(database, key)
        converted.append(database)

    setup = dict(password="only-a-fixture", mode="password", policy={**engine.security.policy, "main": True})
    with monkeypatch.context() as patch:
        patch.setattr(secure_db, "encrypt_database", interrupt_second)
        with pytest.raises(OSError, match="암호화") as error:
            engine.dispatch("security.setup", setup)
    assert len(converted) == 1 and "fixture private path" not in str(error.value)
    assert engine.security.key is None and secure_db.key_for(path) is None
    state = engine.dispatch("security.state", {})
    assert state["configured"] and state["locked"]
    with pytest.raises(ValueError, match="잠금"):
        engine.dispatch("cloud.status", {})
    engine.dispatch("security.unlock", dict(password=setup["password"]))
    assert engine.store.path == path and engine.store.get_meta("before_migration") == "retained"


@pytest.fixture
def protected_profile(tmp_path):
    # Exercise SQLite URI handling with spaces, a literal # and a non-ASCII path.
    path = tmp_path / "학습 #1"
    api = EngineAPI(path)
    try:
        api.dispatch("security.setup", dict(password="only-a-fixture", mode="password",
                                             policy={**api.security.policy, "main": True, "grades": False}))
        api.dispatch("grades.save", dict(title="Test course", credits=3, grade="A+"))
        api.store.set_meta("resume_marker", "present")
    finally:
        api.close()
    return path


@pytest.mark.parametrize("failure", ["activation", "store", "diary", "holidays", "focus"])
def test_encrypted_profile_retry_never_publishes_placeholders(protected_profile, monkeypatch, failure):
    from learning_calendar import secure_db
    path = protected_profile / "learning.db"
    before = path.read_bytes()
    api = EngineAPI(protected_profile)
    auth = dict(scope="main", password="only-a-fixture")
    def blocked(*args, **kwargs):
        raise PermissionError("fixture file busy")
    try:
        assert api.dispatch("bootstrap", {})["security"]["locked"]
        with monkeypatch.context() as patch:
            if failure == "activation":
                patch.setattr(secure_db, "encrypt_database", blocked)
            elif failure == "focus":
                patch.setattr("learning_calendar.focus.FocusClock", blocked)
            else:
                target = {"store":"Store", "diary":"DiaryStore", "holidays":"HolidayCalendar"}[failure]
                patch.setattr("engine_api." + target, blocked)
            with pytest.raises(ValueError, match="학습 기록"):
                api.dispatch("security.unlock", auth)
        assert api.security.key is None and secure_db.key_for(path) is None
        assert api.dispatch("security.state", {})["locked"]
        assert api.dispatch("bootstrap", {})["security"]["locked"]
        assert api.security.failures == 0
        for method in ("grades.read", "cloud.status", "cloud.check", "focus.read"):
            with pytest.raises(ValueError, match="잠금"):
                api.dispatch(method, {})
        assert before == path.read_bytes()
        api.dispatch("security.unlock", auth)
        assert api.store.path == path and not api.security.state()["locked"]
        assert api.store.get_meta("resume_marker") == "present"
        assert api.dispatch("grades.read", {})["summary"]["gpa"] == "4.50"
        api.dispatch("security.lock", dict(scope="main"))
        api.dispatch("security.unlock", auth)
        assert api.store.get_meta("resume_marker") == "present"
    finally:
        api.close()


@pytest.mark.parametrize("damage", [None, b"", b"not a database"])
def test_unlock_never_recreates_a_missing_or_unusable_database(protected_profile, damage):
    path = protected_profile / "learning.db"
    original = path.read_bytes()
    path.unlink()
    if damage is not None:
        path.write_bytes(damage)
    api = EngineAPI(protected_profile)
    try:
        for _ in range(2):
            with pytest.raises(ValueError, match="학습 기록"):
                api.dispatch("security.unlock", dict(password="only-a-fixture"))
            assert api.dispatch("security.state", {})["locked"]
            assert (path.read_bytes() if path.exists() else None) == damage
        path.write_bytes(original)
        api.dispatch("security.unlock", dict(password="only-a-fixture"))
        assert api.store.get_meta("resume_marker") == "present"
    finally:
        api.close()


@pytest.mark.skipif(sys.platform != "win32", reason="Recovery uses Windows account protection")
def test_recovery_changes_credentials_without_replacing_encrypted_data(tmp_path):
    folder = tmp_path / "recover"
    source = EngineAPI(folder)
    initial = "Initial Calix password!"
    replacement = "Replacement Calix password!"
    answer = "A private answer fixture"
    try:
        kind = source.bootstrap()["types"][0]["id"]
        key = source.dispatch("event.add", {"title": "Keep this event", "type_id": kind})
        setup = dict(password=initial, mode="password",
                     policy=dict(main=True, timetable=True, grades=True, idle_minutes=5))
        source.dispatch("security.setup", setup)
        with pytest.raises(ValueError):
            source.dispatch("security.recovery.save", {"password": "incorrect", "question": 1, "answer": answer})
        state = source.dispatch("security.recovery.save", {"password": initial, "question": 1, "answer": answer})
        assert state["recovery_question"] == 1
        assert answer not in (folder / "app-lock.json").read_text(encoding="utf-8")
    finally:
        source.close()

    reopened = EngineAPI(folder)
    try:
        assert reopened.bootstrap()["security"]["locked"]
        recover = dict(answer=answer, replacement=replacement, mode="password")
        with pytest.raises(ValueError):
            reopened.dispatch("security.recover", dict(recover, answer="incorrect"))
        assert reopened.bootstrap()["security"]["locked"]
        state = reopened.dispatch("security.recover", dict(recover, answer=f"  {answer.upper()}  "))
        assert not state["locked"] and state["unlocked"] == []
        assert reopened.event(key).title == "Keep this event"
        reopened.dispatch("security.lock", {"scope": "main"})
        with pytest.raises(ValueError):
            reopened.dispatch("security.unlock", {"password": initial})
        reopened.dispatch("security.unlock", {"password": replacement})
        state = reopened.dispatch("security.recovery.save", {"password": replacement, "question": None})
        assert state["recovery_question"] is None
        reopened.dispatch("security.lock", {"scope": "main"})
        with pytest.raises(ValueError):
            reopened.dispatch("security.recover", recover)
    finally:
        reopened.close()


def test_beta_updater_recovers_release_missing_from_feed(monkeypatch):
    from PySide6.QtCore import QCoreApplication
    import engine_updates
    from learning_calendar.updates import TAGS_API, TAG_RELEASE_API

    app = QCoreApplication.instance() or QCoreApplication([])
    monkeypatch.setattr(engine_updates, "VERSION", "1.9.2-beta.3")
    service = engine_updates.UpdateService(lambda *args, **kwargs: None, app)
    requests = []
    service.request = requests.append
    service.set_beta_enabled(True)
    service.check()

    def reply(payload):
        service.buffer.extend(json.dumps(payload).encode())
        service.check_reply(payload is not None)

    listed = "v1.9.2-beta.3"
    missing = "v1.9.2-beta.4"
    unpublished = "v1.9.2"
    reply([dict(tag_name=listed, html_url=f"{RELEASES}/tag/{listed}", prerelease=True)])
    assert requests[-1] == TAGS_API
    reply([{"name": missing}, {"name": unpublished}, {"name": listed}, {"name": "../unexpected"}])
    assert requests[-1] == TAG_RELEASE_API + unpublished
    reply(None)
    assert requests[-1] == TAG_RELEASE_API + missing
    setup = "Calix-1.9.2-beta.4-Setup-x64.exe"
    reply(dict(tag_name=missing, html_url=f"{RELEASES}/tag/{missing}", prerelease=True,
               assets=[dict(name=setup, browser_download_url=f"{RELEASES}/download/{missing}/{setup}",
                            size=1024, digest="sha256:" + "a" * 64)]))
    assert service.state["phase"] == "available"
    assert service.state["latest"] == missing
    assert service.release.digest == "a" * 64
    assert len(requests) == 4

    service.check()
    reply([dict(tag_name=listed, html_url=f"{RELEASES}/tag/{listed}", prerelease=True)])
    reply(None)
    assert service.state["phase"] == "current"


def test_school_event_edits_do_not_change_authentic_completion(engine):
    engine.dispatch(
        "event.save", {"key": "a", "title": "새 이름", "note": "메모", "type_id": None}
    )
    assert engine.event("a").title == "새 이름"
    with pytest.raises(ValueError):
        engine.dispatch("event.complete", {"key": "a", "completed": True})
    assert not engine.event("a").completed


def test_school_event_local_state_survives_sync_and_reopen(engine):
    future = "2030-11-03T23:59:00+09:00"
    assignment = replace(engine.event("a"), due_at=future, lms_data={"status": "missing"})
    movie = replace(engine.event("m"), due_at=future, completed=False, completion_verified=False)
    incoming = [Course(1, "수업")], {(1, "assignment"): [assignment], (1, "movie"): [movie]}
    engine.store.apply_batch(incoming[0], {**incoming[1], (1, "movie"): [replace(movie, completion_verified=True)]})
    for key in ("a", "m"):
        engine.dispatch("event.markLocal", {"key": key, "completed": True})
    engine.dispatch("event.hide", {"key": "a", "hidden": True})

    engine.store.apply_batch(*incoming)
    engine.store.apply_batch(incoming[0], {(1, "assignment"): []})
    rescheduled = replace(assignment, due_at="2030-11-04T23:59:00+09:00")
    engine.store.apply_batch(incoming[0], {(1, "assignment"): [rescheduled]})
    assert engine.event("a").due_at == rescheduled.due_at
    assert not engine.event("a").completed
    assert engine.event("a").lms_data["status"] == "missing"
    reopened = EngineAPI(engine.folder)
    try:
        snapshot = reopened.bootstrap()
        assert [row["key"] for row in snapshot["hiddenEvents"]] == ["a"]
        watched, = snapshot["events"]
        assert watched["completed"] and watched["manually_completed"] and not watched["source_completed"]

        engine.dispatch("event.hide", {"key": "a", "hidden": False})
        assert engine.event("a").manually_completed
        engine.dispatch("event.markLocal", {"key": "a", "completed": False})
        assert not engine.event("a").effectively_completed

        engine.store.apply_batch([Course(1, "수업")], {(1, "movie"): [replace(movie, completed=True, completion_verified=True)]})
        engine.dispatch("event.markLocal", {"key": "m", "completed": False})
        assert engine.event("m").effectively_completed
    finally:
        reopened.close()


def test_manual_event_timetable_and_preferences_validation(engine):
    kind = engine.bootstrap()["types"][0]["id"]
    key = engine.dispatch(
        "event.add", {"title": "개인 할 일", "type_id": kind, "due_at": None}
    )
    engine.dispatch("event.complete", {"key": key, "completed": True})
    assert engine.event(key).completed
    sid = engine.dispatch(
        "timetable.save",
        {
            "course_id": 1,
            "day": 0,
            "start_time": "09:00",
            "end_time": "10:30",
            "professor": "교수",
            "room": "A201",
            "color": "#AA5588",
        },
    )
    engine.dispatch("timetable.off", {"days": [0]})
    assert (
        engine.bootstrap()["offDays"] == [0]
        and engine.bootstrap()["sessions"][0]["professor"] == "교수"
    )
    with pytest.raises(ValueError):
        engine.dispatch("timetable.off", {"days": [True]})
    with pytest.raises(ValueError):
        engine.dispatch("preferences.save", {"theme": "javascript"})
    engine.dispatch("preferences.save", {"theme": "dark", "glass": False})
    assert engine.bootstrap()["preferences"]["theme"] == "dark"


def test_diary_rich_text_and_secret_storage_are_preserved(engine):
    value = dict(
        date="2026-10-30",
        title="일기",
        body="본문",
        html="<p><strong>본문</strong></p>",
    )
    key = engine.dispatch("diary.save", {"value": value})
    assert engine.dispatch("diary.read", {"id": key})["html"] == value["html"]
    password = "a-strong-test-password"
    with pytest.raises(ValueError):
        engine.dispatch("vault.unlock", {"password": password})
    engine.dispatch("security.setup", {"password": password, "mode": "password", "policy": engine.security.policy})
    engine.dispatch("vault.unlock", {"password": password})
    secret = engine.dispatch("diary.save", {"secret": True, "value": value})
    assert (
        engine.dispatch("diary.read", {"secret": True, "id": secret})["title"] == "일기"
    )
    engine.dispatch("vault.lock", {})
    with pytest.raises(ValueError):
        engine.dispatch("diary.read", {"secret": True, "id": secret})
    assert "일기".encode() not in (engine.folder / "private-diary.db").read_bytes()


def test_private_diary_migration_and_backup_use_current_app_password(engine, tmp_path):
    from learning_calendar.diary_crypto import Vault, new_material, wipe

    previous, current, replacement = "original-diary-password", "app-password", "updated-app-password"
    legacy = Vault(engine.folder / "private-diary.db")
    key, header = new_material(previous)
    legacy.initialize(key, header)
    wipe(key)
    value = dict(date="2026-11-27", title="Legacy title", body="Legacy body", html="<p>Legacy body</p>")
    item = legacy.save(value)
    legacy.close()
    assert engine.bootstrap()["privateDiaryMigration"]
    policy = engine.security.policy
    engine.dispatch("security.setup", {"password": current, "mode": "password", "policy": policy})
    with pytest.raises(ValueError):
        engine.dispatch("vault.migrate", {"previous": "wrong", "password": current})
    assert engine.bootstrap()["privateDiaryMigration"]
    assert engine.vault.header() == header
    engine.dispatch("vault.migrate", {"previous": previous, "password": current})
    assert not engine.bootstrap()["privateDiaryMigration"]
    query = {"secret": True, "id": item}
    with pytest.raises(ValueError):
        engine.dispatch("diary.read", query)
    engine.dispatch("vault.unlock", {"password": current})
    assert engine.dispatch("diary.read", query) == value
    engine.dispatch("security.configure", {"password": current, "replacement": replacement, "policy": policy})
    with pytest.raises(ValueError):
        engine.dispatch("vault.unlock", {"password": current})
    engine.dispatch("vault.unlock", {"password": replacement})
    assert engine.dispatch("diary.read", query) == value
    backup = tmp_path / "secret-diary.calix"
    engine.dispatch("backup.export", {"path": str(backup)})
    other = EngineAPI(tmp_path / "another-profile")
    try:
        other.dispatch("security.setup", {"password": current, "mode": "password", "policy": policy})
        other.dispatch("backup.restore", {"path": str(backup), "password": replacement})
        other.dispatch("vault.unlock", {"password": current})
        assert other.dispatch("diary.read", query) == value
    finally:
        other.close()


def test_date_era_preference_is_saved_and_validated(engine):
    assert engine.bootstrap()["preferences"]["date_era"] == "gregorian"
    for era in ("dangi", "buddhist", "japanese", "gregorian"):
        assert engine.dispatch("preferences.save", {"date_era": era})
        assert read_settings(engine.settings_path)["date_era"] == era
        assert engine.bootstrap()["preferences"]["date_era"] == era
    with pytest.raises(ValueError):
        engine.dispatch("preferences.save", {"date_era": "invalid"})


def test_backend_rejects_unknown_methods_and_store_path_escape(engine):
    with pytest.raises(ValueError):
        engine.dispatch("__import__", {})
    with pytest.raises(ValueError):
        engine.switch_store(engine.folder.parent / "outside.db")


def test_calendar_distinguishes_custom_names_at_year_boundaries(engine):
    from datetime import datetime
    from engine_api import KST

    year = datetime.now(KST).year
    keys = [f"{year - 1}-12-31", f"{year}-01-01", f"{year + 2}-01-02"]
    for key in keys:
        engine.dispatch("holiday.save", {"date": key, "name": "신정"})
    boot = engine.bootstrap()
    for key in keys:
        assert boot["holidays"][key] == "신정"
        assert key in boot["personalHolidays"]
    for target, keys_in_view in [(year, keys[:2]), (year + 1, keys[-1:])]:
        data = engine.dispatch("calendar.year", {"year": target})
        for key in keys_in_view:
            assert data["holidays"][key] == "신정"
            assert key in data["personalHolidays"]
    engine.dispatch("holiday.reset", {"date": keys[1]})
    assert keys[1] not in engine.bootstrap()["personalHolidays"]


def test_special_preferences_survive_bootstrap_and_year_navigation(engine):
    engine.dispatch("special.save", {"catholic": False, "birthday": True})
    assert engine.bootstrap()["preferences"]["birthday"] is True
    dates = engine.dispatch("calendar.year", {"year": 2028})
    assert dates["specialDates"]["2028-06-27"] == "클로네 생일"
    with pytest.raises(ValueError):
        engine.dispatch("calendar.year", {"year": True})
    with pytest.raises(ValueError):
        engine.dispatch("special.save", {"catholic": "false", "birthday": True})


def test_manual_deadline_changes_and_delete_do_not_affect_school_events(engine):
    kind = engine.bootstrap()["types"][0]["id"]
    key = engine.dispatch("event.add", {"title": "개인 일정", "type_id": kind})
    engine.dispatch(
        "event.save",
        {
            "key": key,
            "title": "수정 일정",
            "due_at": "2026-12-01T23:59:00+09:00",
            "note": "보존",
        },
    )
    assert engine.event(key).due_at.startswith("2026-12-01")
    engine.dispatch("event.delete", {"key": key})
    assert len(engine.bootstrap()["events"]) == 2
    with pytest.raises(ValueError):
        engine.dispatch("event.delete", {"key": "a"})


def test_installer_helper_rejects_arbitrary_file_and_digest(tmp_path):
    from engine_utility import install

    path = tmp_path / "Calix-Setup.exe"
    path.write_bytes(b"not an installer")
    assert install(path, "0" * 64, 1) == 2


def test_calendar_period_can_move_edit_and_restore_as_one_event(engine):
    from learning_calendar.local_backup import read_backup, restore_backup, write_backup

    values = {
        "title": "프로젝트",
        "type_id": engine.bootstrap()["types"][0]["id"],
        "start_at": "2026-11-27T00:00:00+09:00",
        "due_at": "2026-12-02T21:30:00+09:00",
        "note": "메모 유지",
    }
    key = engine.dispatch("event.add", values)
    engine.dispatch("event.move", {"key": key, "days": -2})
    engine.dispatch("event.save", {"key": key, "title": "수정한 프로젝트", "note": values["note"]})
    moved = engine.event(key)
    assert moved.start_at == "2026-11-25T00:00:00+09:00"
    assert moved.due_at == "2026-11-30T21:30:00+09:00"
    assert moved.title == "수정한 프로젝트" and moved.note == values["note"]
    with pytest.raises(ValueError, match="시작일과 종료일"):
        engine.dispatch("event.save", {"key": key, "title": moved.title, "start_at": values["due_at"]})
    with pytest.raises(ValueError, match="이동할 수 없는 일정"):
        engine.dispatch("event.move", {"key": "a", "days": 2})
    assert engine.event(key) == moved

    backup_file = engine.folder / "calendar-period.calix"
    write_backup(backup_file, engine.store, engine.folder)
    restore_backup(read_backup(backup_file), engine.store, engine.folder)
    assert engine.event(key) == moved


def test_calendar_drag_can_move_legacy_single_day_event(engine):
    key = engine.dispatch("event.add", {
        "title": "하루 일정", "type_id": engine.bootstrap()["types"][0]["id"],
        "due_at": "2026-12-31T18:00:00+09:00",
    })
    assert engine.event(key).start_at is None
    engine.dispatch("event.move", {"key": key, "days": 1})
    assert engine.event(key).due_at == "2027-01-01T18:00:00+09:00"
    assert engine.event(key).start_at is None


def test_calendar_resize_keeps_original_time_and_overlapping_events(engine):
    kind = engine.bootstrap()["types"][0]["id"]
    first = engine.dispatch("event.add", {"title": "일정 하나", "type_id": kind,
        "due_at": "2026-12-31T18:27:00+09:00", "note": "유지"})
    other = engine.dispatch("event.add", {"title": "일정 둘", "type_id": kind,
        "start_at": "2027-01-01T00:00:00+09:00", "due_at": "2027-01-02T22:00:00+09:00"})
    existing = engine.event(other)
    engine.dispatch("event.resize", {"key": first, "start": "2026-12-31", "end": "2027-01-02"})
    resized = engine.event(first)
    assert resized.start_at == "2026-12-31T00:00:00+09:00"
    assert resized.due_at == "2027-01-02T18:27:00+09:00"
    assert resized.note == "유지"
    assert engine.event(other) == existing
    with pytest.raises(ValueError):
        engine.dispatch("event.resize", {"key": first, "start": "2027-01-04", "end": "2027-01-02"})
    assert engine.event(first) == resized
    engine.dispatch("event.resize", {"key": first, "start": "2027-01-02", "end": "2027-01-02"})
    assert engine.event(first).start_at is None
    assert engine.event(first).due_at == resized.due_at
    assert engine.event(other) == existing


def test_stdio_round_trip_and_clean_exit_use_temporary_data(tmp_path):
    requests = [
        dict(id=1, method="bootstrap", params={}),
        dict(id=2, method="quit", params={}),
    ]
    result = subprocess.run(
        [
            sys.executable,
            "-B",
            str(ROOT / "desktop/engine_main.py"),
            "--data-dir",
            str(tmp_path),
        ],
        input="".join(json.dumps(r) + "\n" for r in requests),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=20,
    )
    assert result.returncode == 0, result.stderr
    messages = [json.loads(line) for line in result.stdout.splitlines()]
    assert next(r for r in messages if r.get("id") == 1)["result"]["version"] == __version__


def test_quit_exits_cleanly_while_host_keeps_stdin_open(tmp_path):
    process = subprocess.Popen(
        [
            sys.executable,
            "-B",
            str(ROOT / "desktop/engine_main.py"),
            "--data-dir",
            str(tmp_path),
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        process.stdin.write(b'{"id":7,"method":"quit","params":{}}\n')
        process.stdin.flush()
        assert json.loads(process.stdout.readline()) == {"id": 7, "result": True}
        assert process.wait(timeout=10) == 0, process.stderr.read().decode(
            "utf-8", "replace"
        )
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        process.stdin.close()
        process.stdout.close()
        process.stderr.close()


def test_account_switch_preserves_each_users_tasks(engine):
    engine.activate_account("101")
    kind = engine.bootstrap()["types"][0]["id"]
    key = engine.dispatch("event.add", {"title": "내 일정", "type_id": kind})
    assert engine.activate_account("202") is True
    assert not any(row["key"] == key for row in engine.bootstrap()["events"])
    engine.activate_account("101")
    assert engine.event(key).title == "내 일정"


def test_failed_store_switch_keeps_current_store_usable(engine, monkeypatch):
    def fail(*args):
        raise OSError("Synthetic settings write failure")

    monkeypatch.setattr("engine_api.write_settings", fail)
    with pytest.raises(OSError):
        engine.switch_store(engine.folder / "learning-user-202.db")
    assert engine.event("a").title == "과제"


def test_native_cookie_exchange_rejects_external_or_missing_sessions():
    from engine_sessions import import_cookie_records

    with pytest.raises(ValueError):
        import_cookie_records(
            [dict(name="session", value="secret", domain="evil.test")]
        )
    rows = import_cookie_records(
        [
            dict(
                name="_session_id",
                value="synthetic",
                domain="canvas.bufs.ac.kr",
                path="/",
                secure=True,
                httpOnly=True,
            )
        ]
    )
    assert len(rows) == 1 and rows[0]["secure"] is True
    import base64

    assert b"HttpOnly" in base64.b64decode(rows[0]["raw"])


def test_backup_api_restores_edits_and_keeps_recovery_copy(engine, tmp_path):
    path = tmp_path / "saved.calix"
    key = engine.dispatch(
        "event.add",
        {"title": "백업한 이름", "type_id": engine.bootstrap()["types"][0]["id"]},
    )
    engine.dispatch("event.hide", {"key": key, "hidden": True})
    engine.dispatch("event.markLocal", {"key": "a", "completed": True})
    assert engine.dispatch("backup.export", {"path": str(path)}) is True
    engine.dispatch("event.save", {"key": key, "title": "변경한 이름"})
    engine.dispatch("event.hide", {"key": key, "hidden": False})
    engine.dispatch("event.markLocal", {"key": "a", "completed": False})
    assert engine.dispatch("backup.restore", {"path": str(path)}) is True
    assert engine.event(key).title == "백업한 이름"
    assert engine.event(key).hidden
    assert engine.event("a").manually_completed
    assert list(engine.folder.glob("recovery-*.calix"))


def test_backup_restore_preserves_the_windows_focus_lock_guard(engine, tmp_path):
    path = tmp_path / "saved.calix"
    engine.dispatch("backup.export", {"path": str(path)})
    engine.session_locked = lambda: True
    engine.dispatch("backup.restore", {"path": str(path)})
    with pytest.raises(ValueError, match="Windows 잠금"):
        engine.dispatch("focus.command", {"action": "start"})


@pytest.mark.parametrize("valid", [True, False])
def test_update_download_only_becomes_installable_after_digest_check(tmp_path, valid):
    import hashlib
    from PySide6.QtCore import QCoreApplication
    from PySide6.QtNetwork import QNetworkReply, QNetworkRequest
    from learning_calendar.updates import Release
    from engine_updates import UpdateService

    application = QCoreApplication.instance() or QCoreApplication([])
    service = UpdateService(lambda *args, **kwargs: None)
    content = b"synthetic installer for checksum validation"
    digest = hashlib.sha256(content).hexdigest() if valid else "0" * 64
    service.release = Release("v9.0.0", "", "", digest, len(content))
    service.phase = "downloading"
    service.partial = tmp_path / "update" / "setup.part"
    service.partial.parent.mkdir()
    service.file = service.partial.open("xb", buffering=0)
    service.hash = hashlib.sha256()

    class Reply:
        def __init__(self):
            self.body = content

        def attribute(self, key):
            return (
                200
                if key == QNetworkRequest.Attribute.HttpStatusCodeAttribute
                else None
            )

        def readAll(self):
            body, self.body = self.body, b""
            return body

        def error(self):
            return QNetworkReply.NetworkError.NoError

        def blockSignals(self, value):
            pass

        def abort(self):
            pass

        def deleteLater(self):
            pass

    service.reply = Reply()
    service.finished()
    assert service.phase == ("ready" if valid else "error")
    if valid:
        assert Path(service.installer[0]).read_bytes() == content
    else:
        assert service.installer is None and not list(tmp_path.rglob("*.exe"))
    service.cancel()
    assert not list(tmp_path.rglob("setup.part"))
    assert not list(tmp_path.rglob("*.exe"))
def test_default_aurora_and_existing_theme_are_persisted(engine):
    assert engine.bootstrap()["preferences"]["theme"] == "aurora"
    assert read_settings(engine.settings_path)["theme"] == "aurora"
    for theme in ("aurora-dawn", "aurora-dusk", "lavender"):
        engine.dispatch("preferences.save", {"theme": theme})
        assert read_settings(engine.settings_path)["theme"] == theme
        assert engine.bootstrap()["preferences"]["theme"] == theme


def test_vesper_qr_preview_is_unique_bounded_and_never_persisted(engine, monkeypatch):
    from learning_calendar import vesper_pairing

    data_folder = set(engine.folder.iterdir())
    monkeypatch.setattr(vesper_pairing.time, "time", lambda: 1_800_000_000)
    first = engine.dispatch("vesper.pairing.preview", {})
    second = engine.dispatch("vesper.pairing.preview", {})
    assert set(first) == {"expiresAt", "rows"}
    assert first["expiresAt"] == 1_800_000_300_000
    assert first["rows"] != second["rows"]
    assert all(len(row) == len(first["rows"]) and set(row) <= {"0", "1"} for row in first["rows"])
    assert set(engine.folder.iterdir()) == data_folder


def test_vesper_qr_preview_respects_app_lock(engine):
    engine.dispatch("security.setup", {
        "password": "Test pairing password 177!",
        "policy": dict(main=True, timetable=False, grades=False, idle_minutes=5),
    })
    engine.dispatch("security.lock", {"scope": "main"})
    with pytest.raises(ValueError, match="잠금을 해제"):
        engine.dispatch("vesper.pairing.preview", {})


def test_vesper_school_revision_updates_in_both_directions_and_retains_conflicts(engine):
    from learning_calendar.vesper_records import reconcile

    old = "2026-12-01T09:00:00Z"
    mobile = "2026-12-02T09:00:00Z"
    desktop = "2026-12-03T09:00:00Z"
    key = "canvas:1:assignment:10"
    engine.store.set_meta("canvas_user_id", "42")

    def source(due):
        row = Event("assignment:1:10", 1, "Course", "assignment", "Assignment", due, True)
        engine.store.apply_batch([Course(1, "Course")], {(1, "assignment"): [row]})

    def exchange(due, base=None, modern=True):
        offer = dict(changes={}, schoolOwner="42", school=[dict(id=key, title="Assignment", due=due, done=False)])
        if modern:
            offer.update(schoolRevision=1, schoolDueBases={key: base} if base else {})
        snapshot = reconcile(engine, offer)
        return next(row for row in snapshot["school"] if row["id"] == key), snapshot["conflicts"]

    source(old)
    snapshot, conflicts = exchange(mobile)
    assert conflicts == ["schoolDue/" + key]
    assert snapshot["done"] and snapshot["completionKnown"]
    snapshot, conflicts = exchange(mobile, old)
    assert not conflicts and snapshot["due"].startswith("2026-12-02T")
    source(desktop)
    snapshot, conflicts = exchange(mobile, mobile)
    assert not conflicts and snapshot["due"].startswith("2026-12-03T")
    snapshot, conflicts = exchange(old, mobile)
    assert conflicts == ["schoolDue/" + key] and snapshot["due"].startswith("2026-12-03T")
    snapshot, conflicts = exchange(old, modern=False)
    assert not conflicts and snapshot["due"] == old
    assert next(event for event in engine.store.events() if event.key == "assignment:1:10").due_at == desktop


def test_vesper_deletion_checks_the_last_shared_revision(engine):
    from learning_calendar.vesper_records import reconcile

    key = "m:0123456789abcdef0123456789abcdef"
    def send(base, value):
        return reconcile(engine, {"changes": {"event": {key: {"base": base, "value": value}}}})

    original = {"title": "Original", "course": "", "due": "2026-12-01T09:00:00Z"}
    synced = send(None, original)["records"]["event"][key]["revision"]
    updated = send(synced, dict(original, title="Edited"))["records"]["event"][key]
    stale_delete = send(synced, None)
    assert stale_delete["conflicts"] == ["event/" + key]
    assert stale_delete["records"]["event"][key]["value"]["title"] == "Edited"
    assert key not in send(updated["revision"], None)["records"]["event"]
    stale_edit = send(updated["revision"], original)
    assert stale_edit["conflicts"] == ["event/" + key] and key not in stale_edit["records"]["event"]


def test_autosave_interval_is_saved_and_validated(engine):
    assert engine.bootstrap()["preferences"]["autosave_minutes"] == 5
    engine.dispatch("preferences.save", {"autosave_minutes": 3})
    assert read_settings(engine.settings_path)["autosave_minutes"] == 3
    assert engine.bootstrap()["preferences"]["autosave_minutes"] == 3
    for invalid in (True, -1, 6, "5", None):
        with pytest.raises(ValueError, match="자동 저장"):
            engine.dispatch("preferences.save", {"autosave_minutes": invalid})
    assert engine.bootstrap()["preferences"]["autosave_minutes"] == 3
    engine.dispatch("preferences.save", {"autosave_minutes": 0})
    assert read_settings(engine.settings_path)["autosave_minutes"] == 0


def test_valid_backup_can_repair_unreadable_home_without_losing_raw_copy(engine, tmp_path):
    from learning_calendar import assistant_home as home
    from learning_calendar.local_backup import read_backup
    path = tmp_path / "house.calix"
    home.chest_status(engine.store, "set", 8)
    engine.dispatch("backup.export", {"path": str(path)})
    damaged = '{"owned":["moon-mug"],'
    engine.store.set_meta(home.KEY, damaged)
    assert engine.dispatch("backup.restore", {"path": str(path)})
    assert home.chest_status(engine.store) == 8
    recovery = next(engine.folder.glob("recovery-*.calix"))
    assert read_backup(recovery)["quarantined_orchard"][home.KEY] == damaged
