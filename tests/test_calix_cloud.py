import json
import sys
import time
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar import calix_cloud_client as client, cloud_snapshot as snap, local_backup

UID = "3b690383-9356-4367-928a-61ff18a8a247"


@pytest.fixture
def devices(tmp_path, monkeypatch):
    # Exercise the original v1–v3 protocol with archived audio, photo and
    # manual recovery plans. Current PC policy is tested in test_account_profiles.
    from engine_cloud import Cloud
    monkeypatch.setattr(Cloud, "records_only", False)
    state = {"revision": 0}

    def auth(*a, **kw):
        if kw.get("register"):
            return None
        return dict(
            uid=UID,
            access="test-access",
            refresh="test-refresh",
            email="test@example.invalid",
            expires=time.time() + 1200,
        )

    def put(token, rev, data):
        if state["revision"] != rev:
            raise client.CloudError("stale")
        state.update(revision=rev + 1, body=data, savedAt="2026-12-14T11:00:00Z")
        return state.copy()

    monkeypatch.setattr(client, "authenticate", auth)
    monkeypatch.setattr(client, "head", lambda token: state.copy())
    monkeypatch.setattr(client, "append", put)
    a, b = [EngineAPI(tmp_path / name) for name in ("a", "b")]
    try:
        for dev in (a, b):
            assert call(dev, "privacy")["answered"] is False
            assert call(dev, "login")["error"] == "consent"
            accept(dev)
        yield a, b, state
    finally:
        a.close()
        b.close()


def call(device, op, **kw):
    answer = device.dispatch("cloud." + op, kw)
    # A cold Windows process can spend most of a second on its first durable write.
    deadline = time.monotonic() + 5
    while True:
        assert "test-access" not in str(answer) and "test-refresh" not in str(answer)
        if answer.get("state") != "busy":
            return answer
        if time.monotonic() >= deadline:
            pytest.fail(f"cloud.{op} still busy after 5 seconds")
        time.sleep(0.005)
        answer = device.dispatch("cloud.poll", {})


def accept(a, health=False):
    assert (
        call(a, "consent", version=snap.NOTICE, allowed=True, transfer=True, age=True, health=health)["state"]
        == "saved"
    )


def login(a):
    result = call(a, "login", email="test@example.invalid", password="test-only-password")
    assert result.get("email") == "test@example.invalid", result


def change(device, seconds):
    with device.store.db as db:
        db.execute(
            "INSERT INTO focus_sessions(id,day,seconds) VALUES (?,?,?)",
            (f"{seconds:032x}", "2026-08-25", seconds),
        )


def publish(a):
    login(a)
    p = call(a, "check")
    if a.security.material:
        assert p["state"] == "localAuth" and not p.get("error")
        p = call(a, "verify", password="source-locked-12345")
    assert p["state"] == "upload", p
    key = p["recoveryKey"]
    r = call(a, "apply", token=p["token"], confirm=key[-6:])
    assert r["state"] == "uploaded", r
    assert Path(r["backup"]).is_file()
    assert (
        local_backup.read_backup(
            r["backup"], password="source-locked-12345" if a.security.material else None
        )["version"]
        >= 7
    )
    return key


def test_two_devices(devices):
    a, b, server = devices
    assert call(a, "signup", email="a", password="x")["state"] == "verify"
    change(a, 1800)
    a.store.set_meta("focus_stage", "7")
    a.store.set_meta("unrelated_secret", "local-only")
    key = publish(a)
    assert call(a, "check")["state"] == "current"
    assert "local-only" not in str(client.decrypt(server["body"], key, UID, 1))
    assert key.encode() not in (a.folder / "calix-cloud.dpapi").read_bytes()
    del a.cloud
    assert call(a, "check")["state"] == "current"
    login(b)
    assert call(b, "check")["state"] == "unlock"
    assert call(b, "unlock", key=client.new_key())["error"] == "key"
    b.store.set_meta("private", "keep")
    p = call(b, "unlock", key=key)
    assert p["state"] == "download", p
    assert not b.store.get_meta("focus_stage")
    r = call(b, "apply", token=p["token"])
    assert r["state"] == "downloaded", r
    assert b.store.get_meta("private") == "keep"
    assert b.store.get_meta("focus_stage") == "7"
    assert (
        snap.capture(b.store)["records"]["focus_sessions"]
        == snap.capture(a.store)["records"]["focus_sessions"]
    )
    assert call(b, "check")["state"] == "current"
    change(b, 1600)
    assert call(b, "apply", token=call(b, "check")["token"])["state"] == "uploaded"
    assert call(a, "check")["state"] == "download"
    change(a, 900)
    assert call(a, "check")["error"] == "conflict"
    assert len(snap.capture(a.store)["records"]["focus_sessions"]) == 2


def test_existing_local_never_overwritten(devices):
    a, b, state = devices
    change(a, 100)
    key = publish(a)
    change(b, 500)
    login(b)
    before = snap.capture(b.store)
    call(b, "check")
    assert call(b, "unlock", key=key)["error"] == "conflict"
    assert snap.capture(b.store) == before
    assert state["revision"] == 1


def test_preview_expiry_and_failure(devices, monkeypatch):
    a, b, state = devices
    login(a)
    p = call(a, "check")
    change(a, 300)
    assert call(a, "apply", token=p["token"], confirm=p["recoveryKey"][-6:])["error"] == "stale"
    p = call(a, "check")
    monkeypatch.setattr(local_backup, "write_backup", lambda *a, **k: (_ for _ in ()).throw(OSError()))
    assert call(a, "apply", token=p["token"], confirm=p["recoveryKey"][-6:])["error"] == "local"
    assert state["revision"] == 0
    a.focus.running = True
    assert call(a, "check")["error"] == "active"
    a.focus.running = False


def test_ownership_and_integrity(devices):
    a, b, state = devices
    key = publish(a)
    for uid, rev in [(UID, 2), ("someone-else", 1)]:
        with pytest.raises(client.CloudError):
            client.decrypt(state["body"], key, uid, rev)
    a.cloud.account["uid"] = "someone-else"
    assert call(a, "check")["error"] == "account"
    v = snap.capture(a.store)
    v["records"]["journals"] = []
    with pytest.raises(client.CloudError):
        snap.validated(v, a.store)


def test_stale_write(devices):
    a, b, state = devices
    login(a)
    p = call(a, "check")
    publish(b)
    old = state.copy()
    assert call(a, "apply", token=p["token"], confirm=p["recoveryKey"][-6:])["error"] == "stale"
    assert state == old


def test_full_scope_and_decline(devices):
    from learning_calendar import planner, study_photos
    import struct

    a, b, state = devices
    assert call(a, "consent", version=snap.NOTICE, allowed=True)["error"] == "consent"
    for dev in (a, b):
        accept(dev, True)
    value = dict(date="2026-10-30", title="일기", body="본문", html="<p>본문</p>")
    ident = a.dispatch("diary.save", {"value": value})
    planner.dispatch(
        a.store,
        "planner.save",
        dict(
            rev=planner._rev(a.store),
            kind="day",
            item=dict(id="2026-10-30", bed="23:15", wake="06:30", meals=[1, 2, 0]),
        ),
    )
    with a.store.db as db:
        db.execute(
            "insert into grade_items values(?,?,?,?,?,?,?)",
            ("2026", "manual:" + "a" * 32, "학습", 3, "A+", "전공", 0),
        )

    def photo(w, h):
        frame = bytes([0, 0, 0, 157, 1, 42]) + struct.pack("<HHH", w, h, 1)
        return study_photos._url(
            b"RIFF" + struct.pack("<I", len(frame) + 12) + b"WEBPVP8 " + struct.pack("<I", len(frame)) + frame
        )

    study_photos.dispatch(
        a.store,
        "album.add",
        dict(
            day="2026-10-30",
            context=planner.context(a.store),
            photos=[dict(image=photo(1024, 1296), thumb=photo(192, 192))],
            expected=[],
        ),
    )
    key = publish(a)
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    assert p["state"] == "download", p
    r = call(b, "apply", token=p["token"])
    assert r["state"] == "downloaded", r
    assert b.dispatch("diary.read", {"id": ident}) == value
    assert study_photos.manifest(b.store.db) == study_photos.manifest(a.store.db)
    assert planner.export_records(b.store)["day"] == planner.export_records(a.store)["day"]
    assert b.store.db.execute("select grade from grade_items").fetchone()[0] == "A+"
    call(b, "consent", version=snap.NOTICE, allowed=False)
    assert call(b, "check")["error"] == "consent"
    assert b.dispatch("diary.read", {"id": ident}) == value
    assert not (b.folder / "calix-cloud.dpapi").exists()


def test_secret_diary_rewrap(devices):
    a, b, state = devices
    for dev, pw in [(a, "source-locked-12345"), (b, "destination-12345")]:
        dev.dispatch("security.setup", dict(password=pw, mode="password", policy=dev.security.policy))
    a.dispatch("vault.unlock", {"password": "source-locked-12345"})
    item = a.dispatch(
        "diary.save", dict(secret=True, value=dict(date="2026-10-30", title="비밀", body="내용", html=""))
    )
    key = publish(a)
    login(b)
    assert call(b, "check")["state"] == "localAuth"
    assert call(b, "verify", password="destination-12345")["state"] == "unlock"
    p = call(b, "unlock", key=key)
    assert p["state"] == "download", p
    assert call(b, "apply", token=p["token"])["state"] == "downloaded"
    b.dispatch("vault.unlock", {"password": "destination-12345"})
    assert b.dispatch("diary.read", dict(id=item, secret=True))["title"] == "비밀"


def test_large_authenticated_parts(monkeypatch):
    import os, base64

    state = {"revision": 0}
    chunks = {}

    def mock(path, data, token):
        if path.endswith("save_chunk"):
            chunks[data["p_part"]] = data["p_data"]
            return True
        if path.endswith("_chunk"):
            return {"body": chunks[data["p_part"]]}
        if path.endswith("_put"):
            state.update(revision=1, savedAt="now", body=data["p_body"])
            return 1
        return state.copy()

    monkeypatch.setattr(client, "request", mock)
    raw = base64.b64encode(os.urandom(2300000)).decode()
    key = client.new_key()
    saved = client.append("token", 0, client.encrypt(raw, key, UID, 1))
    assert len(chunks) > 1 and client.decrypt(saved["body"], key, UID, 1) == raw
    chunks[next(iter(chunks))] = "corrupt"
    with pytest.raises(client.CloudError):
        client.head("token")


def test_password_boundary(monkeypatch):
    calls = []

    def request(path, data):
        calls.append(path)
        return {}

    monkeypatch.setattr(client, "request", request)
    for candidate in ("abcde", "가" * 25, "12345"):
        with pytest.raises(client.CloudError):
            client.authenticate("test@example.invalid", candidate, register=True)
    assert calls == []
    for valid in ("123456", "가" * 6, "a" * 72):
        assert client.authenticate("test@example.invalid", valid, register=True) is None
    from urllib.parse import parse_qs, urlsplit
    assert len(calls) == 3
    for call_path in calls:
        target = urlsplit(call_path)
        assert target.path == "/auth/v1/signup"
        assert parse_qs(target.query) == {"redirect_to": ["https://luttechan.github.io/calix/account/"]}


def test_health_consent_not_inferred(devices):
    from learning_calendar import planner

    a, b, state = devices
    for dev, day in [(a, "2026-01-01"), (b, "2026-01-02")]:
        planner.dispatch(
            dev.store,
            "planner.save",
            dict(
                rev=planner._rev(dev.store),
                kind="day",
                item=dict(id=day, bed="23:15", wake="06:30", meals=[1, 2, 0]),
            ),
        )
    change(a, 750)
    saved = planner.export_records(b.store)["day"]
    key = publish(a)
    decoded = client.decrypt(state["body"], key, UID, 1)
    assert not {"day", "medicine", "habit"}.intersection(decoded["records"]["planner"])
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    assert call(b, "apply", token=p["token"])["state"] == "downloaded"
    assert planner.export_records(b.store)["day"] == saved


def test_portable_profile_and_school_history(devices):
    from learning_calendar import clock_style, attendance, graduation, preferences
    from learning_calendar.models import Course, Event

    a, b, state = devices
    a.settings.update(
        nickname="토끼",
        department="컴퓨터공학과",
        graduation_year=2020,
        graduation_month=2,
        greeting="좋은 아침",
        developer_mode=True,
        beta_updates=True,
        attendance_sync=True,
        anki_sync=True,
        autosave_minutes=15,
    )
    a.store.set_meta("onboarding_finished_on", "2020-01-01")
    a.store.set_meta(
        "focus_config", json.dumps(dict(mode="free", work=35, short=5, long=10, preset="personal"))
    )
    a.holidays.save("2026-02-25", "졸업식")
    a.holidays.set_birthday(True)
    for exam, scene in [(False, "orbit"), (True, "metro")]:
        with a.store.db:
            clock_style.save(a.store, dict(clock_style.DEFAULT, scene=scene), exam=exam)
    course = Course(5, "한국문학")
    entry = Event(
        "assignment:5:27",
        5,
        "한국문학",
        "assignment",
        "보고서",
        None,
        True,
        url="https://canvas.bufs.ac.kr/courses/5/assignments/27?token=private-token",
        lms_data=dict(
            grade="A", comments=[dict(author="교수", text="좋아요", created_at=None)], token="private-token"
        ),
    )
    video = Event("movie:5:35", 5, "한국문학", "movie", "3주차", None, False)
    a.store.apply_batch([course], {(5, "assignment"): [entry], (5, "movie"): [video]})
    a.store.db.execute("UPDATE events SET starred=1 WHERE kind='movie'")
    with a.store.db:
        attendance.save(
            a.store,
            [course],
            {
                "responses": {
                    "/learningx/api/v1/courses/5/lessons": {
                        "data": [
                            dict(week_position=1, lessons=[dict(lesson_position=2, token="private-token")])
                        ]
                    }
                }
            },
        )
    assert attendance.read(a.store)
    change(a, 460)
    graduation.dispatch(a.store, a.settings, "confirm", dict(confirmed=True, date="2020-02-05"))
    graduation.dispatch(a.store, a.settings, "progress", dict(scene=6, complete=True))
    ui = {
        "calix-focus-profile": "rain",
        "calix-focus-claimed-seals": "1,2",
        "calix-orchard-assistant": "clone",
    }
    measured = call(a, "measure", display=ui)
    assert "sizes" in measured, measured
    assert state["revision"] == 0
    login(a)
    p = call(a, "check", display=ui)
    assert p["state"] == "upload", p
    assert measured["sizes"] == p["sizes"]
    key = p["recoveryKey"]
    assert call(a, "apply", display=ui, token=p["token"], confirm=key[-6:])["state"] == "uploaded"
    assert len(state["body"]) == p["sizes"]["body"]
    saved = client.decrypt(state["body"], key, UID, 1)
    assert "private-token" not in str(saved)
    assert "developer_mode" not in str(saved)
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    assert p["state"] == "download", p
    result = call(b, "apply", token=p["token"])
    assert result["state"] == "downloaded", result
    assert result["display"] == ui
    assert (
        not b.settings["developer_mode"] and not b.settings["anki_sync"] and not b.settings["attendance_sync"]
    )
    assert b.settings["department"] == "컴퓨터공학과" and b.settings["autosave_minutes"] == 15
    assert preferences.read_settings(b.settings_path)["nickname"] == "토끼"
    assert json.loads(b.store.get_meta(graduation.KEY)) == json.loads(a.store.get_meta(graduation.KEY))
    assert b.store.get_meta("onboarding_finished_on") == "2020-01-01"
    assert b.holidays.birthday_enabled and b.holidays.overrides == a.holidays.overrides
    assert len(b.store.events()) == 2
    assert next(e for e in b.store.events() if e.kind == "movie").starred
    assert b.store.recent_changes() == a.store.recent_changes()
    assert attendance.read(b.store) == attendance.read(a.store)
    assert [clock_style.read(b.store, e)["scene"] for e in (False, True)] == ["orbit", "metro"]
    assert json.loads(b.store.get_meta("focus_config"))["work"] == 35
    assert call(b, "check", display=ui)["state"] == "current"


def test_cloud_restore_keeps_legacy_missing_fields(devices):
    a, b, state = devices
    a.settings["nickname"] = "로컬"
    snap2 = snap.capture(a.store, a)
    snap2["schema"] = 2
    for k in snap.EXTENDED:
        del snap2["records"][k]
    key = client.new_key()
    state.update(body=client.encrypt(snap2, key, UID, 1), savedAt="2020-01-01", revision=1)
    b.settings["nickname"] = "기존"
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    assert p["state"] == "download", p
    assert call(b, "apply", token=p["token"])["state"] == "downloaded"
    assert b.settings["nickname"] == "기존"
    assert call(b, "check")["state"] == "upload"


def test_invalid_extension_rejected_before_changes(devices):
    a, b, state = devices
    source = snap.capture(a.store, a)
    source["records"]["portable"]["settings"]["active_db"] = "wrong.db"
    with pytest.raises(client.CloudError):
        snap.validated(source, b.store, b)
    assert call(a, "measure", display={"secret": "no"})["error"] == "invalid"
    assert not state["revision"]


def test_settings_rollback_after_attached_write_error(devices, monkeypatch):
    from learning_calendar import cloud_portable

    a, b, state = devices
    a.settings["nickname"] = "원본"
    key = publish(a)
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    before = snap.capture(b.store, b)

    def fail(db, data, schedule):
        db.set_meta("graduation_ending", "bad", _commit=False)
        raise OSError("disk")

    monkeypatch.setattr(cloud_portable, "restore", fail)
    assert call(b, "apply", token=p["token"])["error"] == "local"
    assert snap.capture(b.store, b) == before
    assert not b.store.get_meta(snap.LINK)


def test_cloud_audio_roundtrip(devices):
    import base64

    a, b, server = devices
    a.dispatch(
        "timetable.save",
        dict(
            course_id=42,
            title="과거 과목",
            day=1,
            start_time="09:00",
            end_time="10:30",
            room="A",
            color="#528CC8",
        ),
    )
    login(a)
    parts = [base64.b64encode(piece).decode() for piece in (b"a" * snap.cloud_cues.SLICE, b"tail")]

    def stage():
        token = call(a, "beginAudio")["stage"]
        for i, part in enumerate(parts):
            assert (
                call(a, "addAudio", stage=token, slot="english", index=i, part=part, name="test.ogg")["state"]
                == "accepted"
            )
        return token

    sizes = call(a, "measure", stage=stage())["sizes"]
    p = call(a, "check", stage=stage())
    assert p["state"] == "upload", p
    key = p["recoveryKey"]
    assert call(a, "apply", token=p["token"], confirm=key[-6:])["error"] == "stale"
    assert server["revision"] == 0
    r = call(a, "apply", token=p["token"], confirm=key[-6:], stage=stage())
    assert r["state"] == "uploaded", r
    assert len(server["body"]) == sizes["body"]
    b.bootstrap()
    login(b)
    assert call(b, "check")["state"] == "unlock"
    preview = call(b, "unlock", key=key)
    assert preview["state"] == "download", preview
    assert preview["media"] == {"english": {"name": "test.ogg", "count": 2}}
    token = preview["token"]
    assert call(b, "readAudio", token="bad", slot="english", index=0)["error"] == "stale"
    for i, part in enumerate(parts):
        assert call(b, "readAudio", token=token, slot="english", index=i)["part"] == part
    result = call(b, "apply", token=token)
    assert result["state"] == "downloaded", result
    assert call(b, "readAudio", token=token, slot="english", index=0)["error"] == "stale"
    assert "과거 과목" in json.dumps(snap.capture(b.store, b), ensure_ascii=False)


def test_audio_stage_revoked(devices):
    a, _, _ = devices
    t = call(a, "beginAudio")["stage"]
    assert (
        call(a, "addAudio", stage=t, slot="english", index=1, part="bQ==", name="test.ogg")["error"]
        == "stale"
    )
    accept(a, health=True)
    assert call(a, "measure", stage=t)["error"] == "stale"


def test_canvas_identifiers(devices):
    from learning_calendar.models import Course, Event

    a, b, _ = devices
    ids = ["movie:5:canvas-file:44", "movie:5:video-42"]
    records = [Event(k, 5, "문학", "movie", "강의", None, False) for k in ids]
    a.store.apply_batch([Course(5, "문학")], {(5, "movie"): records})
    with a.store.db:
        a.store.db.executemany(
            "INSERT INTO event_customizations(event_key,note) VALUES(?,?)", [(k, "메모") for k in ids]
        )
    key = publish(a)
    login(b)
    call(b, "check")
    p = call(b, "unlock", key=key)
    assert call(b, "apply", token=p["token"])["state"] == "downloaded"
    assert {e.key for e in b.store.events()} == set(ids)
    assert a.store.local_customizations() == b.store.local_customizations()


def sync(dev, key=None, password=None, display=None):
    """Exercise the same automatic continuation as the desktop Sync button."""
    ui = {} if display is None else display
    p = call(dev, "check", reconcile=True, display=ui)
    if p["state"] == "localAuth" and password:
        p = call(dev, "verify", password=password, reconcile=True, display=ui)
    if p["state"] == "unlock" and key:
        p = call(dev, "unlock", key=key, display=ui)
    for _ in range(2):
        if p.get("recoveryKey") or p.get("error") or p["state"] not in ("download", "merge", "upload"):
            break
        p = call(dev, "apply", token=p["token"], display=ui)
    return p


def _sessions(dev):
    return sorted(r[0] for r in dev.store.db.execute("SELECT seconds FROM focus_sessions"))


def test_sync_existing_pcs_and_repeat(devices):
    a, b, server = devices
    a.settings.update(nickname="동기화", department="음악학")
    change(a, 800)
    change(b, 500)
    key = publish(a)
    login(b)
    r = sync(b, key)
    assert r["state"] == "downloaded" and r["merged"], r
    assert _sessions(b) == [500, 800]
    assert b.settings["nickname"] == "동기화"
    assert [v["seconds"] for v in local_backup.read_backup(r["backup"])["focus_sessions"]] == [500]
    assert sync(a)["state"] == "downloaded"
    assert _sessions(a) == _sessions(b)
    assert sync(b)["state"] == sync(a)["state"] == "current"
    assert server["revision"] == 2
    assert b.store.get_meta(snap.CACHE) == server["body"]
    assert "동기화" not in b.store.get_meta(snap.CACHE)
    accept(b)
    call(b, "consent", version=snap.NOTICE, allowed=False)
    assert not b.store.get_meta(snap.CACHE)


def test_sync_same_item_different_fields_and_deletion(devices):
    a, b, state = devices

    def add(dev, title):
        return dev.dispatch("event.add", dict(title=title, type_id=1))

    common = add(a, "공통 일정")
    removed = add(a, "정리할 일정")
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    a.dispatch("event.save", dict(key=common, title="변경된 제목"))
    b.dispatch("event.save", dict(key=common, title="공통 일정", note="PC 메모"))
    with a.store.db:
        a.store.db.execute("UPDATE events SET active=0 WHERE key=?", (removed,))
    new = add(b, "새 일정")
    assert sync(a)["state"] == "uploaded"
    r = sync(b)
    assert r.get("merged"), r
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        assert dev.event(common).title == "변경된 제목" and dev.event(common).note == "PC 메모"
        assert dev.event(new).title == "새 일정"
        assert not dev.store.db.execute(
            "SELECT 1 FROM events WHERE active=1 AND key=?", (removed,)
        ).fetchone()
        assert sync(dev)["state"] == "current"


@pytest.mark.parametrize("saved_before", [True, False])
def test_sync_timer_durations_and_selected_mode(devices, saved_before):
    a, b, server = devices

    def configure(dev, preset, work, short, long):
        dev.focus.command(dict(
            action="configure",
            mode="pomodoro" if preset == "pomodoro" else "free",
            preset=preset, work=work, short=short, long=long,
        ))

    if saved_before:
        configure(a, "personal", 30, 4, 15)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] in ("current", "downloaded")
    configure(a, "task", 50, 4 if saved_before else 5, 15)
    configure(b, "pomodoro", 30 if saved_before else 25, 8, 20)
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    revision = server["revision"]
    for dev in (a, b):
        assert (dev.focus.mode, dev.focus.preset) == ("free", "task")
        assert (dev.focus.work, dev.focus.short, dev.focus.long) == (3000, 480, 1200)
        assert sync(dev)["state"] == "current"
    assert server["revision"] == revision


def test_sync_retains_timed_portion_when_old_pc_only_knows_total(devices):
    a, b, server = devices
    change(a, 1800)
    with a.store.db as db:
        db.execute("INSERT INTO focus_intervals VALUES(?,?,?)", (f"{1800:032x}", 27000, 28800))
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    assert snap.capture(b.store)["records"]["focus_sessions"][0]["spans"] == [[27000, 28800]]
    with b.store.db as db:
        db.execute("DELETE FROM focus_intervals")
        db.execute("UPDATE focus_sessions SET seconds=2100")
    change(b, 300)
    sync(b)
    sync(a)
    for dev in (a, b):
        assert _sessions(dev) == [300, 2100]
        assert [tuple(r) for r in dev.store.db.execute(
            "SELECT start_second,end_second FROM focus_intervals")] == [(27000, 28800)]
        assert sync(dev)["state"] == "current"


def test_sync_same_session_and_earned_progress(devices):
    from learning_calendar import assistant_home as house

    a, b, state = devices
    change(a, 1800)
    a.store.set_meta("focus_stage", "6")
    assert house.chest_status(a.store) == 1
    key = publish(a)
    login(b)
    r = sync(b, key)
    assert r["state"] == "downloaded", r
    with b.store.db:
        b.store.db.execute("UPDATE focus_sessions SET seconds=2100")
    change(a, 1900)
    change(b, 2200)
    a.store.set_meta("focus_stage", "8")
    b.store.set_meta("focus_stage", "7")
    assert house.chest_status(a.store) == 2 and house.chest_status(b.store) == 2
    assert house.chest_status(a.store, "remove", 1) == 1
    assert sync(a)["state"] == "uploaded"
    r = sync(b)
    assert r.get("merged"), r
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        assert _sessions(dev) == [1900, 2100, 2200]
        assert dev.store.get_meta("focus_stage") == "8"
        assert house.chest_status(dev.store) == 2
        assert house.chest_status(dev.store) == 2
        assert dev.focus.rewards()["earnedTier"] == 8


def test_sync_independent_vaults_and_parallel_edits(devices):
    a, b, state = devices
    pa, pb = "source-locked-12345", "destination-12345"

    def diary(dev, title, ident=None, secret=True):
        return dev.dispatch(
            "diary.save",
            dict(id=ident, secret=secret, value=dict(date="2026-10-30", title=title, body="내용", html="")),
        )

    for dev, password in ((a, pa), (b, pb)):
        dev.dispatch("security.setup", dict(password=password, mode="password", policy=dev.security.policy))
        dev.dispatch("vault.unlock", dict(password=password))
    id1 = diary(a, "가")
    id2 = diary(b, "나")
    key = publish(a)
    login(b)
    r = sync(b, key, pb)
    assert r.get("merged"), r
    assert sync(a, password=pa)["state"] == "downloaded"
    for dev, pw in ((a, pa), (b, pb)):
        dev.dispatch("vault.unlock", dict(password=pw))
        assert dev.dispatch("diary.read", dict(id=id2, secret=True))["title"] == "나"
        assert dev.dispatch("diary.read", dict(id=id1, secret=True))["title"] == "가"
    diary(a, "수정 1", id1)
    diary(b, "수정 2", id1)
    assert sync(a)["state"] == "uploaded"
    r = sync(b)
    assert r.get("merged"), r
    b.dispatch("vault.unlock", dict(password=pb))
    assert {e["title"] for e in b.vault.summaries()} == {"수정 1", "수정 2", "나"}
    assert sync(b)["state"] == "current"


def test_sync_planner_stickies_across_devices(devices):
    from learning_calendar import planner

    a, b, _ = devices

    def write(device, **data):
        return device.dispatch("planner.save", dict(
            kind="memo", item=data, rev=planner._rev(device.store)))["changed"]

    def read(device):
        return {m["text"]: m for m in planner.export_records(device.store)["memo"]}

    ident = write(a, text="책 1")
    write(a, text="도서관")
    write(b, text="다른 기기")
    key = publish(a)
    login(b)
    assert sync(b, key).get("merged")
    assert all(m["pinned"] for m in read(b).values()) and len(read(b)) == 3
    assert sync(a)["state"] == "downloaded"
    write(a, id=ident, color="sky")
    write(b, id=ident, text="책 2")
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert read(b)["책 2"]["color"] == "sky"
    assert sync(a)["state"] == "downloaded"
    write(a, id=ident, text="책 3")
    write(b, id=ident, text="책 4")
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert set(read(b)) == {"책 3", "책 4", "도서관", "다른 기기"}
    assert sync(a)["state"] == "downloaded" and read(a) == read(b)
    assert sync(b)["state"] == "current"
    b.dispatch("planner.delete", dict(kind="memo", id=ident, rev=planner._rev(b.store)))
    assert sync(b)["state"] == "uploaded" and sync(a)["state"] == "downloaded"
    assert len(read(a)) == 3 and read(a) == read(b)


def test_sync_health_same_day_and_scope(devices):
    from learning_calendar import planner

    a, b, server = devices
    accept(a, True)
    accept(b, True)

    def day(dev, **extra):
        planner.dispatch(
            dev.store,
            "planner.save",
            dict(rev=planner._rev(dev.store), kind="day", item=dict(id="2026-10-30", **extra)),
        )

    day(a, note="메모", oneLine="맑은 날", meals=[1, 0, 0], readings=[dict(kind="glucose", value=92)])
    day(
        b,
        bed="23:30",
        wake="07:00",
        meals=[0, 1, 0],
        readings=[dict(kind="pressure", systolic=117, diastolic=74)],
    )
    key = publish(a)
    login(b)
    r = sync(b, key)
    assert r.get("merged"), r
    row = planner.export_records(b.store)["day"][0]
    assert row["oneLine"] == "맑은 날"
    assert row["note"] == "메모" and row["wake"] == "07:00" and row["meals"] == [1, 1, 0]
    assert len(row["readings"]) == 2
    before = dict(server)
    accept(a, False)
    assert sync(a)["error"] == "health"
    assert server == before
    assert len(planner.export_records(a.store)["day"][0]["readings"]) == 1


def test_sync_stale_while_uploading_keeps_both(devices):
    a, b, server = devices
    change(a, 850)
    change(b, 900)
    key = publish(a)
    login(b)
    assert call(b, "check", reconcile=True)["state"] == "unlock"
    p = call(b, "unlock", key=key)
    assert p["state"] == "merge", p
    p = call(b, "apply", token=p["token"])
    assert p["state"] == "download", p
    change(b, 750)
    assert call(b, "apply", token=p["token"])["error"] == "stale"
    assert _sessions(b) == [750, 900]
    r = sync(b)
    assert r.get("merged"), r
    assert _sessions(b) == [750, 850, 900]


def test_sync_revision_rollback_and_wrong_owner(devices):
    a, b, server = devices
    change(a, 500)
    key = publish(a)
    older = server.copy()
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    change(b, 850)
    assert sync(b)["state"] == "uploaded"
    server.update(older)
    assert sync(b)["error"] == "stale"
    b.store.set_meta("canvas_user_id", "11")
    assert sync(b)["error"] == "owner"
    assert _sessions(b) == [500, 850]


@pytest.mark.parametrize("start", ["09:00", "09:30"])
def test_sync_timetable_overlap_keeps_both(devices, start):
    a, b, server = devices
    a.store.add_timetable(0, 2, "09:00", "10:00", title="수학")
    b.store.add_timetable(0, 2, start, "10:30", title="회계")
    key = publish(a)
    login(b)
    original = server.copy()
    r = sync(b, key)
    assert r.get("error") == "overlap", r.get("state")
    assert [t["title"] for t in b.store.timetable()] == ["회계"]
    assert server == original
    b.store.remove_timetable(b.store.timetable()[0]["id"])
    b.store.add_timetable(0, 2, "10:00", "10:30", title="회계")
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    assert [t["title"] for t in a.store.timetable()] == ["수학", "회계"]
    assert sync(b)["state"] == "current"


def test_sync_no_double_spend_on_shared_balance(devices):
    from learning_calendar import assistant_home as house

    a, b, server = devices
    change(a, 7200)
    assert house.chest_status(a.store) == 4
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    for dev in (a, b):
        assert house.chest_status(dev.store, "remove", 1) == 3
    a.settings.update(department="원예학과")
    b.settings.update(nickname="별빛")
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        assert house.chest_status(dev.store) == 3
        assert dev.settings["nickname"] == "별빛" and dev.settings["department"] == "원예학과"
        assert sync(dev)["state"] == "current"


def test_sync_keeps_lms_edit_and_star(devices):
    from learning_calendar.models import Course, Event

    a, b, state = devices
    event = "assignment:5:72"
    a.store.apply_batch(
        [Course(5, "학술 활동")],
        {(5, "assignment"): [Event(event, 5, "학술 활동", "assignment", "보고서", None, False)]},
    )
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    with a.store.db:
        a.store.db.execute(
            "UPDATE events SET updated_at='2028-01-09T22:00:00+09:00', title='중간 보고서', completed=1 WHERE key=?",
            (event,),
        )
    with b.store.db:
        b.store.db.execute("UPDATE events SET starred=1 WHERE key=?", (event,))
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        stored = dev.event(event)
        assert stored.starred and stored.completed and stored.title == "중간 보고서"


def test_sync_keyed_category_collisions():
    from learning_calendar.cloud_merge import _bind_ids

    a = [dict(id=4, name="산책"), dict(id=5, name="공부"), dict(id=6, name="일기")]
    b = [dict(id=4, name="공부"), dict(id=5, name="산책"), dict(id=6, name="출근")]
    refs = [dict(kind=r["id"]) for r in a]
    _bind_ids(a, b, [], [(refs, "kind")])
    assert [r["id"] for r in a] == [5, 4, 7]
    assert [r["kind"] for r in refs] == [5, 4, 7]


def test_sync_first_pairing_nonempty_health_fields():
    from learning_calendar.cloud_merge import _day
    from learning_calendar.planner import _daily

    x = _daily(
        dict(
            quality=4,
            water=7,
            mood=3,
            temperature=0,
            wake="07:00",
            meals=[0, 1, 0],
            foods=[{}, dict(menu="국수"), {}],
        )
    )
    y = _daily(dict(bed="23:00", weather="snow", meals=[0, 1, 0], foods=[{}, dict(at="12:00"), {}]))
    r = _day(x, y, None)
    assert (r["quality"], r["water"], r["mood"]) == (4, 7, 3)
    assert r["temperature"] == 0 and r["weather"] == "snow"
    assert r["bed"] == "23:00" and r["wake"] == "07:00"
    assert r["foods"][1] == {"at": "12:00", "menu": "국수"}
    assert _daily(r) == r


def test_sync_lost_response_resume_after_restart(devices, monkeypatch):
    from learning_calendar import assistant_home as home

    a, b, state = devices
    change(a, 10800)
    assert home.chest_status(a.store) == 6
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    change(a, 559)
    change(b, 815)
    a.settings["nickname"] = "첫 PC"
    b.settings["department"] = "원예학과"
    assert sync(a)["state"] == "uploaded"
    put = client.append

    def received_but_offline(*args):
        put(*args)
        raise client.CloudError("network")

    monkeypatch.setattr(client, "append", received_but_offline)
    r = sync(b)
    assert r["error"] == "network"
    assert _sessions(b) == [815, 10800] and state["revision"] == 3
    assert "원예학과" not in b.store.get_meta(snap.RETRY)
    assert b.store.get_meta(snap.RETRY)
    assert Path(r["backup"]).is_file()
    monkeypatch.setattr(client, "append", put)
    del b.cloud
    assert sync(b)["state"] == "downloaded"
    assert not b.store.get_meta(snap.RETRY)
    assert _sessions(b) == [559, 815, 10800]
    assert home.chest_status(b.store) == 6
    assert b.settings["nickname"] == "첫 PC" and b.settings["department"] == "원예학과"
    assert sync(a)["state"] == "downloaded"
    assert sync(b)["state"] == "current" and state["revision"] == 3


def test_sync_interrupted_then_more_edits(devices):
    a, b, state = devices
    change(a, 450)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    a.settings["nickname"] = "첫 PC"
    b.settings["department"] = "원예학과"
    assert sync(a)["state"] == "uploaded"
    p = call(b, "check", reconcile=True)
    assert p["state"] == "merge"
    assert call(b, "apply", token=p["token"])["state"] == "download"
    del b.cloud
    b.settings["department"] = "두 번째 수정"
    change(b, 830)
    r = sync(b)
    assert r["state"] == "downloaded" and r["merged"] and not b.store.get_meta(snap.RETRY)
    assert _sessions(b) == [450, 830]
    assert b.settings["nickname"] == "첫 PC" and b.settings["department"] == "두 번째 수정"
    assert sync(b)["state"] == "current"


def test_sync_simultaneous_revision_race(devices):
    a, b, server = devices
    change(a, 500)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    change(b, 950)
    stale = call(b, "check", reconcile=True)
    change(a, 600)
    assert sync(a)["state"] == "uploaded"
    safe = server.copy()
    race = call(b, "apply", token=stale["token"])
    assert race["error"] == "stale" and race["retry"]
    assert server == safe and _sessions(b) == [500, 950]
    assert sync(b).get("merged")
    assert _sessions(b) == [500, 600, 950]
    assert sync(a)["state"] == "downloaded"


def test_sync_revoke_clears_pending_merge(devices):
    a, b, server = devices
    accept(a, True)
    accept(b, True)
    change(a, 510)
    change(b, 660)
    key = publish(a)
    login(b)
    call(b, "check", reconcile=True)
    p = call(b, "unlock", key=key)
    assert call(b, "apply", token=p["token"])["state"] == "download"
    assert b.store.get_meta(snap.RETRY)
    accept(b, False)
    assert not b.store.get_meta(snap.CACHE) and not b.store.get_meta(snap.RETRY)
    assert sync(b)["error"] == "health"
    assert _sessions(b) == [660]


def test_sync_room_parts_and_promotion_progress(devices):
    from learning_calendar import assistant_home as home, home_fusion as fusion, home_interiors, room_build

    a, b, _server = devices
    for dev, idx, slot, piece in ((a, 0, "paper", "fern"), (b, 1, "surface", "jade")):
        house = home.read_home(dev.store)
        house["owned"] = ["seedling"]
        dev.store.set_meta(home.KEY, json.dumps(house))
        patterns = fusion.read(dev.store, house["owned"])
        patterns.update(star_misses=41 + idx, item_misses=7 + idx, revision=3 - idx)
        patterns["misses"][idx] = 4
        parts = patterns["interior"] = home_interiors.fresh()
        parts.update(owned=[piece], rooms={"clone": {slot: piece}},
                     presets={"clone": {str(idx + 1): {slot: piece}}})
        parts["building"] = dict(room_build.fresh(), owned=[room_build.BONUS[idx]])
        dev.store.set_meta(fusion.KEY, json.dumps(fusion.validate(patterns, house["owned"])))
    key = publish(a)
    login(b)
    assert sync(b, key).get("merged")
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        ledger = fusion.read(dev.store, ["seedling"])
        assert ledger["misses"] == [4, 4, 0] and ledger["star_misses"] == 42
        assert ledger["item_misses"] == 8
        interior = ledger["interior"]
        assert set(interior["building"]["owned"]) == set(room_build.BONUS[:2])
        assert interior["rooms"]["clone"] == dict(paper="fern", surface="jade")
        assert set(interior["presets"]["clone"]) == {"1", "2"}
        assert sync(dev)["state"] == "current"
    for dev, won in ((a, True), (b, False)):
        house = home.read_home(dev.store)
        ledger = fusion.read(dev.store, house["owned"])
        ledger.update(star_misses=0 if won else 64, item_misses=1 if won else 20, revision=4 if won else 8)
        ledger["misses"][1] = 0 if won else 5
        if won:
            house["owned"].append("star-compass")
            dev.store.set_meta(home.KEY, json.dumps(house))
        dev.store.set_meta(fusion.KEY, json.dumps(ledger))
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    sync(a)
    for dev in (a, b):
        house = home.read_home(dev.store)
        ledger = fusion.read(dev.store, house["owned"])
        assert "star-compass" in house["owned"]
        assert ledger["star_misses"] == ledger["misses"][1] == 0
        assert ledger["item_misses"] == 1


def test_sync_room_slots_goal_and_grades(devices):
    from learning_calendar import assistant_home as home, planner, grades
    from learning_calendar.models import Course

    a, b, server = devices
    term = a.store.timetable_config()["main"]
    for dev, slot, item, number in [(a, "desk", "ribbon-lamp", 1), (b, "floor", "cocoa-stove", 2)]:
        house = home.read_home(dev.store)
        house.update(owned=[item], rooms={"clone": {slot: item, "layout": {slot: [number, 3]}}})
        dev.store.set_meta(home.KEY, json.dumps(home.validate_home(house)))
        dev.store.apply_batch([Course(number, "강의" + str(number))], {(number, "assignment"): []})
        dev.store.set_meta(grades.ROSTERS, json.dumps({term: [number]}))
        with dev.store.db as db:
            db.execute(
                "INSERT INTO grade_items VALUES(?,?,?,?,?,?,?)",
                (term, "manual:" + str(number) * 32, "과목" + str(number), 3, "A+", "전공", 0),
            )
    key = publish(a)
    login(b)
    assert sync(b, key).get("merged")
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        layout = home.read_home(dev.store)["rooms"]["clone"]
        assert layout["desk"] == "ribbon-lamp" and layout["floor"] == "cocoa-stove"
        assert layout["layout"] == {"floor": [2, 3], "desk": [1, 3]}
        assert sorted(grades.course_rosters(dev.store)[term]) == [1, 2]
        assert dev.store.db.execute("SELECT COUNT(*) FROM grade_items").fetchone()[0] == 2
        assert sync(dev)["state"] == "current"
    from learning_calendar.cloud_merge import _goal

    def goal(first, second):
        return planner._goal(
            dict(
                metric="steps",
                title="기말",
                start="2026-08-20",
                end="2026-09-20",
                steps=[dict(text="독해", done=first), dict(text="문법", done=second)],
            )
        )

    assert _goal(goal(True, False), goal(False, True), goal(False, False)) == goal(True, True)


def test_sync_plain_journal_collision_retry(devices):
    a, b, state = devices

    def write(dev, title, ident=None):
        return dev.dispatch(
            "diary.save", dict(id=ident, value=dict(date="2026-10-30", title=title, body="본문", html=""))
        )

    ident = write(a, "원본")
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    write(a, "버전 1", ident)
    write(b, "버전 2", ident)
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        entries = snap.capture(dev.store, dev)["records"]["journals"]
        assert sorted(e["title"] for e in entries) == ["버전 1", "버전 2"]
        assert len({e["id"] for e in entries}) == 2
        assert sync(dev)["state"] == "current"


def test_sync_photo_limit_and_covers():
    from learning_calendar.cloud_merge import _photos

    def batch(n, start):
        return [dict(id=i, day="2026-12-14", cover=i == start) for i in range(start, start + n)]

    photos = _photos(batch(2, 0), batch(2, 2), None)
    assert len(photos) == 4 and sum(p["cover"] for p in photos) == 1
    with pytest.raises(client.CloudError, match="photoLimit"):
        _photos(batch(3, 0), batch(2, 3), None)


def test_sync_corrupt_ancestor_stops_safely(devices):
    a, b, server = devices
    change(a, 500)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    change(a, 900)
    assert sync(a)["state"] == "uploaded"
    change(b, 1200)
    prior = server.copy()
    b.store.set_meta(snap.CACHE, "not-an-ancestor")
    r = sync(b)
    assert r["error"] == "invalid" and server == prior
    assert _sessions(b) == [500, 1200] and _sessions(a) == [500, 900]


def test_sync_legacy_v1_keeps_new_local_fields(devices):
    a, b, state = devices
    change(a, 510)
    key = client.new_key()
    v1 = snap.capture(a.store)
    state.update(body=client.encrypt(v1, key, UID, 1), savedAt="2026-01-01", revision=1)
    b.settings.update(department="천문학과")
    login(b)
    ident = b.dispatch("diary.save", dict(value=dict(date="2026-10-30", title="오늘", body="내용", html="")))
    r = sync(b, key)
    assert r["state"] == "downloaded" and r["merged"]
    assert b.settings["department"] == "천문학과" and _sessions(b) == [510]
    assert b.dispatch("diary.read", dict(id=ident))["title"] == "오늘"
    assert sync(b)["state"] == "current"
    latest = client.decrypt(state["body"], key, UID, 2)
    assert latest["schema"] == 3 and latest["records"]["journals"][0]["title"] == "오늘"


def test_sync_older_server_missing_planner_is_not_a_delete(devices):
    from learning_calendar import planner

    a, b, server = devices
    accept(a, True)
    planner.dispatch(
        a.store,
        "planner.save",
        dict(rev=planner._rev(a.store), kind="day", item=dict(id="2026-05-05", note="기록 유지", water=4)),
    )
    key = publish(a)
    # An older device can make a valid change to study data without a
    # health section. It cannot express a deletion of that section.
    change(b, 610)
    old = snap.capture(b.store)
    del old["records"]["planner"]["memo"]
    server.update(body=client.encrypt(old, key, UID, 2), savedAt="2026-05-06", revision=2)
    assert sync(a).get("merged")
    assert _sessions(a) == [610]
    assert planner.export_records(a.store)["day"][0]["note"] == "기록 유지"
    assert sync(a)["state"] == "current"


def test_sync_preserve_vault_edited_while_other_pc_clears_it():
    from learning_calendar.cloud_merge import _vault

    previous = dict(header="legacy", entries=[])
    changed = dict(header="legacy", entries=[{"id": "new"}])
    assert _vault(changed, None, previous) == changed
    assert _vault(None, changed, previous) == changed
    assert _vault(previous, None, previous) is None
    assert _vault(None, previous, previous) is None


def test_sync_delete_and_modify_preserves_edit(devices):
    a, b, server = devices
    ident = a.dispatch("event.add", dict(title="새 일정", type_id=1))
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    with a.store.db:
        a.store.db.execute("UPDATE events SET active=0 WHERE key=?", (ident,))
    change(a, 955)
    b.dispatch("event.save", dict(key=ident, title="새 일정", note="오프라인 수정"))
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    assert a.event(ident).note == "오프라인 수정" and _sessions(b) == [955]
    assert sync(b)["state"] == "current"


def test_sync_deduplicates_anki_deck_grants_and_keeps_time_boxes(devices):
    from learning_calendar import anki_rewards, assistant_home as house

    a, b, _ = devices
    day = house.today_key()
    change(a, 1800)
    assert house.chest_status(a.store) == 1
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    assert anki_rewards.grant(a.store, day, {7: 1000, 8: 100}) == {7: 13, 8: 4}
    assert anki_rewards.grant(b.store, day, {7: 999, 9: 50}) == {7: 12, 9: 3}
    assert house.chest_status(a.store, "remove", 1) == 17
    assert house.chest_status(b.store) == 16
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    for device in (a, b):
        assert anki_rewards.read(device.store) == {day: {"7": 13, "8": 4, "9": 3}}
        assert anki_rewards.grant(device.store, day, {7: 2000, 8: 99, 9: 400}) == {}
        assert house.chest_status(device.store) == 20
        assert sync(device)["state"] == "current"


def test_sync_study_drops_stars_and_tier_credit_roundtrip(devices, monkeypatch):
    from learning_calendar import assistant_home as home, home_stars as stars

    a, b, _ = devices
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    house = home.read_home(a.store)
    house["owned"] = ["ribbon-lamp", "postcard"]
    a.store.set_meta(home.KEY, json.dumps(house))
    a.store.set_meta("focus_tier_credit", "12500")
    change(a, 3600)
    with a.store.db:
        stars.settle(a.store, "shared", "orchard", 3600)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    for device, item, seconds in ((a, "postcard", 1800), (b, "ribbon-lamp", 1801)):
        assert device.store.get_meta("focus_tier_credit") == "12500"
        change(device, seconds)
        home.visit(device.store, "clone", 1, 0, "star_up", dict(id=item, rev=1, star=1))
        with device.store.db:
            stars.settle(device.store, item, "orchard", seconds)
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    for device in (a, b):
        ledger = stars.read(device.store)
        assert ledger["levels"] == {"ribbon-lamp": 1, "postcard": 1}
        assert len(ledger["runs"]) == 3
        assert stars._balance(ledger) == {"orchard/0": 2, "orchard/1": 4, "orchard/2": 4}
        assert sync(device)["state"] == "current"


def test_sync_substitute_source_and_direct_retry_do_not_reprice(devices, monkeypatch):
    from learning_calendar import assistant_home as home, home_stars as stars, star_catalog as cat

    a, b, _ = devices
    item = "ribbon-lamp"
    house = home.read_home(a.store)
    house["owned"] = [item]
    a.store.set_meta(home.KEY, json.dumps(house))
    change(a, 3600)
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    bill = cat.recipe(home.BY_ID[item], 2)
    with a.store.db:
        for area in ("orchard", next(iter(bill)).split("/")[0]):
            stars.settle(a.store, "study-" + area, area, 1800 * 12)
    first = stars.read(a.store)
    home.visit(a.store, "clone", 1, 0, "star_up", dict(id=item, rev=first["rev"], star=1))
    old = stars.read(a.store)
    balance = stars._balance(old)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    monkeypatch.setattr(stars, "randbelow", lambda n: n - 1)
    failed = home.visit(a.store, "clone", 1, 0, "star_up",
                        dict(id=item, rev=old["rev"], star=2, substitute="orchard"))
    assert failed["stars"]["result"]["spent"] == {"orchard/0": 1}
    change(b, 1800)
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    pending = stars.read(b.store)
    assert pending["orders"][item]["2"] == ["orchard"]
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    result = home.visit(b.store, "clone", 1, 0, "star_up", dict(id=item, rev=pending["rev"], star=2))
    assert result["stars"]["result"]["spent"] == bill
    assert sync(b)["state"] == "uploaded"
    assert sync(a)["state"] == "downloaded"
    balance["orchard/0"] -= 1
    balance.subtract(bill)
    for device in (a, b):
        state = stars.read(device.store)
        assert state["orders"][item]["2"] == ["orchard", None]
        assert state["levels"][item] == 2
        assert stars._balance(state) == balance
        assert sync(device)["state"] == "current"


def test_sync_failed_roll_and_guaranteed_retry_between_devices(devices, monkeypatch):
    from learning_calendar import assistant_home as home, home_stars as stars

    a, b, _ = devices
    monkeypatch.setattr(stars, "randbelow", lambda _: 0)
    house = home.read_home(a.store)
    house["owned"] = ["postcard"]
    a.store.set_meta(home.KEY, json.dumps(house))
    change(a, 3600)
    with a.store.db:
        stars.settle(a.store, "together", "orchard", 3600)
    key = publish(a)
    login(b)
    assert sync(b, key)["state"] == "downloaded"
    monkeypatch.setattr(stars, "randbelow", lambda _: 99)
    first = home.visit(a.store, "clone", 1, 0, "star_up", dict(id="postcard", rev=1, star=1))
    assert not first["stars"]["result"]["success"]
    change(b, 1800)
    assert sync(a)["state"] == "uploaded"
    assert sync(b).get("merged")
    panel = home.visit(b.store, "clone", 1, 0)["stars"]
    assert panel["plans"]["postcard"]["chance"] == 100
    assert stars._balance(stars.read(b.store))["orchard/0"] == 1
    result = home.visit(b.store, "clone", 1, 0, "star_up", dict(id="postcard", rev=panel["rev"], star=1))
    assert result["stars"]["result"]["success"]
    assert sync(b)["state"] == "uploaded"
    assert sync(a)["state"] == "downloaded"
    for device in (a, b):
        ledger = stars.read(device.store)
        assert ledger["levels"] == {"postcard": 1} and ledger["failures"] == {"postcard": {"1": {"v": 2, "count": 1}}}
        assert stars._balance(ledger)["orchard/0"] == 0
        assert sync(device)["state"] == "current"


@pytest.mark.parametrize("legacy_first", [True, False])
def test_old_threshold_user_merging_with_initialized_empty_orchard(devices, legacy_first):
    from learning_calendar import cloud_merge, focus

    a, b, _ = devices
    # An existing Calix at the exact midpoint between Lv.20 and Lv.21.
    a.store.set_meta("focus_stage", "19")
    a.store.set_meta("focus_growth_baseline", "[0,0,3175000]")
    a.store.set_meta(focus.CARRY_KEY, "")
    old = snap.capture(a.store, a)
    assert focus.CARRY_KEY not in old["records"]
    # Looking at the timer once on a clean second device records a zero carry.
    assert b.focus.rewards()["tierCredit"] == 0
    new = snap.capture(b.store, b)
    merged = cloud_merge.merge(old, new) if legacy_first else cloud_merge.merge(new, old)
    records = merged["records"]
    assert records["focus_stage"] == "19"
    # Only the real pre-upgrade level is converted, regardless of merge direction.
    for field in ("focus_stage", "focus_growth_baseline", focus.CARRY_KEY):
        b.store.set_meta(field, records.get(field, ""))
    result = b.focus.rewards()
    assert result["growth"] == 31750 and result["paidBalance"] == 0
    assert result["stageGrowth"] == (focus.FRUIT_TIERS[19] + focus.FRUIT_TIERS[20]) / 2
    assert result["tier"] == 19 and b.focus.rewards() == result


@pytest.mark.parametrize("legacy_first", [True, False])
def test_migration_sync_keeps_the_old_origin_with_new_study_on_another_pc(devices, legacy_first):
    from learning_calendar import focus

    a, b, _ = devices
    a.store.set_meta("focus_stage", "19")
    a.store.set_meta("focus_growth_baseline", "[0,0,3175000]")
    a.store.set_meta("focus_practice_anchor", '["2026-08-24",0]')
    a.store.set_meta(focus.CARRY_KEY, "")
    assert b.focus.rewards()["tierCredit"] == 0
    # The other PC already tried a timer. It is not an empty download target.
    change(b, 15)
    first, other = (a, b) if legacy_first else (b, a)
    key = publish(first)
    login(other)
    result = sync(other, key)
    assert result["state"] == "downloaded" and result.get("merged"), result
    value = other.focus.rewards()
    assert value["growth"] == 31750 and value["stageGrowth"] == 33500
    assert value["tier"] == 19 and value["tierCredit"] == 1750
    assert _sessions(other) == [15]
    assert sync(other)["state"] in ("uploaded", "current")
    assert sync(first)["state"] == "downloaded"
    assert first.focus.rewards()["tierCredit"] == 1750
    for pc in (first, other):
        assert _sessions(pc) == [15] and pc.focus.rewards()["stageGrowth"] == 33500


def test_mobile_roundtrip(devices,monkeypatch):
    from learning_calendar import vesper_cloud as mobile
    a,b,state=devices
    login(a)
    a.orchard_pack.enable(True)
    a.settings["avatar"]="NEVER_COPY_AVATAR"
    monkeypatch.setattr("learning_calendar.clock_style.photo", lambda *a,**kw: pytest.fail("photo accessed"))
    box={"revision":0}
    def rpc(path,payload,bearer):
        assert bearer=="test-access"
        if path.endswith("mobile_read"):return box.copy()
        assert path.endswith("mobile_write")
        assert payload["p_expected"]==box["revision"]
        box.update(revision=box["revision"]+1,side=payload["p_side"],body=payload["p_body"])
        return box["revision"]
    monkeypatch.setattr(client,"request",rpc)
    assert call(a,"mobile")["error"]=="consent"
    change(a,1500)
    reply=call(a,"mobile",confirm=True)
    assert reply["state"]=="mobileSaved", {k:v for k,v in reply.items() if k not in ("mobileKey","mobileQR")}
    key=reply["mobileKey"]
    msg=mobile.unseal(box,key,UID)
    assert "NEVER_COPY_AVATAR" not in str(msg)
    assert "day" not in msg["extra"]["planner"]
    assert "vault" not in msg["extra"]
    assert msg["snapshot"]["records"]["focus"]
    assert "photos" not in msg["extra"]
    assert "ankiReview" not in msg["extra"] and msg["acknowledged"]==""
    assert "rewards" in msg["extra"]
    with pytest.raises(client.CloudError):mobile.unseal(box,key,"different")
    with pytest.raises(client.CloudError):mobile.unseal(dict(box,revision=3),key,UID)
    ident="5"*32
    edits=[dict(kind="memo",id=ident,value=dict(text="메모",pinned=True)),
           dict(kind="research",id="6"*32,value=dict(title="논문",kind="paper")),
           dict(kind="exam",id="7"*32,value=dict(title="자격증",duration=60,spent=300000,stamp=1797777777000)),
           dict(kind="day",id="2026-01-02",value=dict(oneLine="연동 금지"))]
    def deliver(rev,edits):
        incoming=dict(workspace=msg["workspace"],offer=dict(receipt="sample-id",changes={"focus":{"m:"+"9"*32:{"value":{"seconds":500,"day":"2026-01-02"}}}},schoolRevision=1),edits=edits)
        box.update(revision=rev,side="vesper",body=mobile.seal(incoming,key,UID,"vesper",rev))
        return call(a,"mobile",confirm=True)
    a.settings["avatar"]=""
    reply=deliver(2,edits)
    assert reply["state"]=="mobileSaved",reply.get("error")
    new=mobile.unseal(box,key,UID)
    assert new["acknowledged"]=="sample-id"
    assert new["snapshot"]["conflicts"]==["planner/day/2026-01-02"]
    assert new["extra"]["planner"]["memo"][0]["text"]=="메모"
    assert new["extra"]["research"][0]["title"]=="논문"
    assert new["extra"]["practice"]["record"][0]["spent"]==300000
    assert len(new["snapshot"]["records"]["focus"])==2
    assert state["revision"]==0
    accept(a,health=True)
    reply=deliver(4,[dict(kind="memo",id=ident,base="stale",value=dict(text="overwritten")),edits[-1]])
    assert reply["state"]=="mobileSaved",reply.get("error")
    new=mobile.unseal(box,key,UID)
    assert new["extra"]["planner"]["memo"][0]["text"]=="메모"
    assert new["extra"]["planner"]["day"][0]["oneLine"]=="연동 금지"
    assert new["snapshot"]["conflicts"]==["planner/memo/"+ident]
    assert len(new["snapshot"]["records"]["focus"])==2

    before = set(a.folder.glob("recovery-vesper-*.calix"))
    assert not mobile.accept(a,dict(offer=dict(changes={"event":{}})),6,UID)
    with pytest.raises(mobile.CloudError):
        mobile.accept(a,dict(offer=dict(changes={}),edits=[None]),6,UID)
    assert before == set(a.folder.glob("recovery-vesper-*.calix"))
    assert call(a,"mobile",confirm=True)["state"]=="mobileSaved"
    assert mobile.unseal(box,key,UID)["snapshot"]["conflicts"]==["planner/memo/"+ident]


def test_vesper_cottage_transactions(devices):
    from learning_calendar import assistant_home as h, vesper_cloud as mobile, vesper_workshop as workshop, vesper_lottery
    from learning_calendar import home_fusion
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    change(a,19800)
    a.store.set_meta(workshop.ROLL,"a"*32)
    packet=mobile.capture(a,{},[])
    seed=packet["extra"]["workshop"]["turn"]
    assert seed=="a"*32
    boxes=packet["extra"]["assistant_homes"]["boxes"]
    assert boxes>=10
    def order(key,kind,seed,item,**opts):
        return dict(id=key*32, version=1, action=kind, who="clone",turn=seed,item=item,**opts)
    def send(row):
        workshop.apply(a,row["id"],row)
    name=order("1","name",seed,"미리내")
    send(name)
    send(name)
    assert h.read_home_names(a.store)["names"]["clone"]=="미리내"
    current=workshop.next_turn(seed)
    with pytest.raises(ValueError):
        send(order("4","equip",current,"ribbon-lamp"))
    assert workshop.turn(a.store)==current
    prior=h.read_home(a.store)
    rev=home_fusion.read(a.store,prior["owned"])["revision"]
    open_ten=order("2","open_ten",current,dict(boxes=boxes,revision=rev),expect={})
    with pytest.raises(ValueError):send(open_ten)
    assert workshop.turn(a.store)==current and h.read_home(a.store)==prior
    result=[]
    def preview(view):
        result.append(dict(ids=[i["id"] for i in view["draws"]],finishes=view["interior"]["won"],
                        bonus=view["interior"]["building"]["won"],points=view["points_earned"],
                        tickets=view["rename_tickets_earned"],count=10))
        raise ValueError("rollback")
    with pytest.raises(ValueError,match="rollback"),vesper_lottery.rolls(current):
        h.visit(a.store,"clone",a.focus.rewards()["earnedTier"]+1,
                sum(d["seconds"]>=600 for d in a.focus.focus_days()),"open_ten",receipt=preview)
    open_ten["expect"]=result[0]
    send(open_ten)
    send(open_ten)
    assert h.read_home(a.store)["boxes"]==boxes-10
    assert h.read_home(a.store)["owned"]==result[0]["ids"]
    with pytest.raises(ValueError):send(dict(open_ten,id="7"*32))
    with pytest.raises(ValueError):send(dict(open_ten,action="open_all"))
    turn=workshop.turn(a.store)
    put=order("5","equip",turn,result[0]["ids"][0],sequence=1)
    light=order("6","lighting",workshop.next_turn(turn),"night",sequence=2)
    reply=dict(offer=dict(changes={"event":{}}),edits=[dict(id=e["id"],kind="room",value=e) for e in (light,put)])
    assert mobile.accept(a,reply,30,UID)==[]
    assert mobile.accept(a,reply,30,UID)==[]
    assert h.read_home(a.store)["rooms"]["clone"]["lighting"]=="night"
    assert workshop.turn(a.store)==workshop.next_turn(workshop.next_turn(turn))


def test_vesper_timed_materials_and_reader_choice(devices,tmp_path):
    from learning_calendar import vesper_cloud as m, home_stars,reader_progress, assistant_home
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    a.reader_library=tmp_path/"reader"
    digest="c"*64
    position=dict(pageIndex=3,offset=556600,updatedAt=100,vesper=1,aurora=0)
    reply=dict(offer=dict(readerVersion=1,readerProgress={digest:[position]},
                changes={"focus":{"m:"+"b"*32:{"value":{"seconds":3600,"day":"2026-01-02"}}}}))
    assert m.accept(a,reply,7,UID)==[]
    assert not (a.reader_library/reader_progress.FILE).exists()
    assert "readerProgress" not in m.capture(a,{},[])["snapshot"]
    state=home_stars.read(a.store)
    assert len(state["runs"])==1 and next(iter(state["runs"].values()))[:2]==["orchard",2]
    assert m.accept(a,reply,8,UID,positions=True)==[]
    back=m.capture(a,{},[],positions=True)
    assert back["snapshot"]["readerProgress"][digest]==[position]
    assert home_stars.read(a.store)["runs"]==state["runs"]
    assert assistant_home.read_home(a.store)["boxes"]==2
    with pytest.raises(m.CloudError):
        m.accept(a,dict(offer=dict(changes={},readerVersion=1,readerProgress={digest:[dict(position,path="hidden")]})),9,UID,positions=True)
    assert m.capture(a,{},[],positions=True)["snapshot"]["readerProgress"]=={digest:[position]}

def test_vesper_gana_isolated_from_unlicensed_aurora(devices,monkeypatch):
    from learning_calendar import vesper_cloud as mobile, vesper_workshop as workshop
    from learning_calendar import assistant_home as house, assistant_bond as bond, focus_assistant
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    change(a,3600)
    browser={"calix-orchard-assistant":"custom"}
    first=mobile.capture(a,browser,[])["extra"]
    assert first["workshop"]["who"]=="clone"
    assert a.dispatch("focus.assistant",{}) is None
    seed=first["workshop"]["turn"]
    def order(key,version,action,item,who="gana"):
        return dict(id=key*32,who=who,version=version,action=action,
                    item=item,turn=seed,day=house.today_key(),sequence=int(key))
    denied=[order("1",1,"name","코코아"), order("2",2,"name","코코아"),
            order("3",2,"lighting","night"),
            order("4",2,"bond",{"action":"gift","gift":"chocolate"}),
            dict(order("5",1,"bond",{"action":"gift","gift":"chocolate"}),castTicket="A"*88)]
    approved=order("6",1,"name","딸기","clone")
    edits=[dict(kind="room",id=r["id"],value=r) for r in denied+[approved]]
    reply=dict(offer=dict(changes={"event":{}}),edits=edits)
    rejected=["planner/room/"+r["id"] for r in denied]
    assert mobile.accept(a,reply,20,UID)==rejected
    assert mobile.accept(a,reply,20,UID)==rejected
    assert mobile.accept(a,reply,21,UID)==rejected
    assert workshop.turn(a.store)==workshop.next_turn(seed)
    after=mobile.capture(a,browser,[])["extra"]
    assert after["workshop"]["who"]=="clone"
    assert after["assistant_home_names"]["names"].get("clone")=="딸기"
    assert not after["assistant_home_names"]["names"].get("gana")
    assert after["assistant_homes"]["rooms"].get("gana",{}).get("lighting")!="night"
    assert after["assistant_homes"]["boxes"]==first["assistant_homes"]["boxes"]
    assert not (a.folder/"orchard-assistant.dpapi").exists()
    assert a.dispatch("focus.assistant",{}) is None
    for method in ("focus.bond.read","focus.bond.interact","focus.home.read","focus.home.interact",
                   "focus.home.memories","focus.home.background"):
        with pytest.raises(ValueError,match="설치된 어시스턴트"):
            a.dispatch(method,{"assistant":"gana","version":2,"action":"greet"})
    with pytest.raises(ValueError,match="설치된 어시스턴트"):
        a.dispatch("focus.home.interact",{"assistant":"clone","departure_assistant":"gana"})
    assert bond.bond_state(a.store,"gana")["points"]==0
    monkeypatch.setattr(focus_assistant,"load_assistant",lambda *args,**kwargs: {"name":"가나"})
    assert workshop.actor(a,browser)=="clone"
    with pytest.raises(ValueError,match="설치된 어시스턴트"):
        a.dispatch("focus.bond.read",{"assistant":"gana"})
    monkeypatch.setattr(focus_assistant,"has_gana_patch",lambda folder: folder==a.device_folder)
    assert workshop.actor(a,browser)=="gana"
    assert workshop.actor(a,{"calix-orchard-assistant":'"custom"'})=="gana"
    assert workshop.actor(a,{"calix-orchard-assistant":"clone"})=="clone"
    assert a.dispatch("focus.bond.read",{"assistant":"gana"})["points"]==0


def test_vesper_companions_are_independent(devices,monkeypatch):
    from base64 import b64encode
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from learning_calendar import vesper_cloud as mobile, vesper_workshop as workshop, assistant_home as h
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    change(a,3600)
    data=mobile.capture(a,{},[])["extra"]
    assert data["workshop"]["who"]=="clone" and data["workshop"]["secondary"]["who"]=="gana"
    seed=data["workshop"]["turn"]
    row=dict(id="a"*32,who="gana",version=1,action="name",item="초콜릿 다락",turn=seed)
    with pytest.raises(ValueError):
        workshop.apply(a,row["id"],row)
    key=Ed25519PrivateKey.generate()
    from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
    monkeypatch.setattr(workshop,"CAST_PUBLIC",key.public_key().public_bytes(Encoding.Raw,PublicFormat.Raw))
    proof=key.sign(("vesper-companion-v1|"+seed+"|"+row["id"]+"|name").encode("ascii"))
    row["castTicket"]=b64encode(proof).decode()
    assert workshop.admits(row)
    assert not workshop.admits(dict(row,turn="f"*32))
    assert not workshop.admits(dict(row,action="remodel"))
    workshop.apply(a,row["id"],row)
    workshop.apply(a,row["id"],row)
    assert h.read_home_names(a.store)["names"].get("gana")=="초콜릿 다락"
    assert not h.read_home_names(a.store)["names"].get("clone")
    assert mobile.capture(a,{},[])["extra"]["workshop"]["who"]=="clone"
    assert h.read_home(a.store)["boxes"]==data["assistant_homes"]["boxes"]


def test_vesper_preserves_later_boxes(devices):
    from learning_calendar import assistant_home as h
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    change(a,7200)
    boxes=h.visit(a.store,"clone",1,1)["boxes"]
    assert boxes>=4
    with pytest.raises(ValueError):
        h.visit(a.store,"clone",1,1,"open_all",reserved=2)
    with pytest.raises(ValueError):
        h.visit(a.store,"clone",1,1,"open_all",reserved=boxes+1,receipt=lambda result:None)
    reply=h.visit(a.store,"clone",1,1,"open_all",reserved=2,receipt=lambda result:None)
    assert reply["opened_count"]==2
    assert h.read_home(a.store)["boxes"]==boxes-2

def test_mobile_practice_plans_and_scores(devices):
    from learning_calendar import vesper_cloud as v, practice
    a,_,_=devices
    login(a)
    key="6"*32
    item=dict(id=key,stamp=1730000000000,paper=dict(code="ios",title="영어",rule="sum",
        stages=[dict(name="듣기",minutes=15,rest=10),dict(name="독해",minutes=15)],
        fields=[dict(name="영어",count=5,full=100,method="equal")]))
    with a.store.db:
        v.study_edit(a.store,"examPlan",key,None,item)
    data=v.capture(a,{},[])
    rev=data["versions"]["examPlan/"+key]
    assert data["extra"]["practice"]["plan"][0]["paper"]["stages"][0]["rest"]==10
    with pytest.raises(ValueError),a.store.db:
        v.study_edit(a.store,"examPlan",key,"3"*32,None)
    with a.store.db:
        v.study_edit(a.store,"examPlan",key,rev,None)
    assert practice._get(a.store.db,"plan",key) is None
    with pytest.raises(ValueError),a.store.db:
        v.study_edit(a.store,"exam",key,None,dict(item,spent=2100000))
    with a.store.db:
        v.study_edit(a.store,"exam",key,None,dict(item,spent=1800000))
    record=practice._get(a.store.db,"record",key)
    grading=dict(stars=4,marks=[dict(hits=4,answers="12345",key="12341")],overall=80,note="수요일")
    with a.store.db:
        v.study_edit(a.store,"exam",key,record["rev"],dict(item,assessment=grading,spent=60000))
    row=practice._get(a.store.db,"record",key)
    assert row["spent"]==1800000 and row["assessment"]["overall"]==80 and row["assessment"]["stars"]==4
    assert len(v.capture(a,{},[])["extra"]["practice"]["record"])==1

def test_vesper_research_graph_and_rollback(devices):
    from learning_calendar import vesper_cloud as v, research
    a,_,_=devices
    login(a)
    paper="1"*32
    project="2"*32
    link="3"*32
    def edit(i,k,**row):
        return dict(kind="research",id=i,value=dict(kind=k,id=i,title="노트",**row))
    groups=[dict(id="4"*32,name="참고문헌",role="cite",papers=[paper]),
            dict(id="5"*32,name="읽는 중",role="read",papers=[])]
    original=[edit(paper,"paper",project=project,arxiv="1912.11223v1",doi="10.1000/test",
                   author="Jane",path="private.pdf",finding="결과"),
              edit(link,"note",type="analysis",links=[paper],method="실험",project=project),
              edit(project,"project",manuscript=dict(groups=groups,source=""))]
    assert v.apply_research(a.store,original)==[]
    data=v.capture(a,{},[])["extra"]["research"]
    assert "private.pdf" not in str(data)
    assert len(data)==3
    assert research._get(a.store.db,project)["manuscript"]["groups"]==groups
    assert research._get(a.store.db,paper)["project"]==project
    draft=edit("b"*32,"paper",arxiv="1912.11223v2")
    batch=[draft,edit("c"*32,"note",links=["b"*32]),edit("d"*32,"meeting",people="조교")]
    assert len(v.apply_research(a.store,batch))==2
    assert not research._get(a.store.db,"b"*32) and not research._get(a.store.db,"c"*32)
    assert research._get(a.store.db,"d"*32)["people"]=="조교"
    assert v.apply_research(a.store,original)
    old=research._get(a.store.db,paper)
    new=dict(old,status="done",current=13)
    assert not v.apply_research(a.store,[dict(id=paper,value=new,base=old["rev"])])
    updated=research._get(a.store.db,paper)
    assert updated["status"]=="done" and updated["finding"]=="결과" and updated["rev"]!=old["rev"]
    assert v.apply_research(a.store,[dict(id=paper,value=new,base=old["rev"])])
    assert v.apply_research(a.store,[edit("7"*32,"degree",type="master")])
    assert v.apply_research(a.store,[edit("8"*32,"task",project="9"*32)])
    assert v.apply_research(a.store,[edit("a"*32,"paper",authors={"id":"bad"},title2="a",year="202x")])
    assert len(research.export_local(a.store))==4

def test_vesper_stored_plans(devices):
    from learning_calendar import vesper_cloud as v, enrollment
    a,_,_=devices
    login(a)
    term="2026학년도 2학기"
    sheet=dict(year=2021,earned=42.5,limit=18,target=128,track="언어",milestones=[],
            areas=[dict(id="core",name="주전공",earned=15,year=2021,target=36)],
            courses=[dict(id="ling",title="구문론",section="1",professor="",area="core",credits=3,
                   code="LANG-101",memo="",retake=False,plans=["A","B"],mode="class",
                   slots=[dict(day=0,start="12:00",end="12:50",room="201")])])
    def write(base,data):
        with a.store.db:
            v.study_edit(a.store,"enrollment",term,base,dict(id=term,sheet=data))
    write(None,sheet)
    snap=v.capture(a,{},[])
    rev=snap["versions"]["enrollment/"+term]
    assert snap["extra"]["enrollment"][term]["sheet"]==sheet
    with pytest.raises(ValueError):write(None,sheet)
    with pytest.raises(ValueError):write(rev,{**sheet,"path":"private.pdf"})
    with pytest.raises(ValueError):write(rev,{**sheet,"courses":[dict(sheet["courses"][0],plans=["Z"])]})
    assert enrollment.export_records(a.store)[term]["sheet"]==sheet
    write(rev,{**sheet,"earned":47})
    assert enrollment.export_records(a.store)[term]["sheet"]["earned"]==47


def test_mobile_planner_offline_entries_and_dependencies(devices):
    from learning_calendar import vesper_cloud as v, planner
    a,_,_=devices
    login(a)
    db=a.store.db
    today=planner.today_key()
    book="b"*32
    med="c"*32
    quote="a"*32
    habit="f"*32
    def sync(kind,key,base,value,consent=True):
        with db:
            v.planner_edit(a.store,kind,key,base,value,consent)
    edits=[
        dict(kind="quote",id=quote,value=dict(book=book,text="시선",day="2020-02-05",readingDate="2020-02-05",page=14,star=True)),
        dict(kind="day",id=today,value=dict(meals=[1,0,2],foods=[{"nutrition":{"kcal":200,"servings":0.5}},{},{}],snacks=[dict(menu="간식",at="10:00")],
           checks=[habit],doses=[dict(medicine=med,slot="09:00",state="taken",at="09:01",name="기록")])),
        dict(kind="habit",id=habit,value=dict(title="체조",start="2020-01-01",weekdays=list(range(7)))),
        dict(kind="book",id=book,value=dict(title="초행",total=200,page=21,state="reading",readingDate="2020-02-07",
                      log={"2020-02-05":3,"2020-02-07":2})),
        dict(kind="medicine",id=med,value=dict(name="기록",start=today,until=today,times=["09:00"]))]
    for edit in sorted(edits,key=v.mobile_order):
        sync(edit["kind"],edit["id"],None,edit["value"])
    b=planner._get(db,"book",book)
    assert b["updated"]=="2020-02-07" and sum(b["log"].values())==5
    assert planner._get(db,"quote",quote)["day"]=="2020-02-05"
    assert planner._get(db,"day",today)["doses"][0]["medicine"]==med
    sync("book",book,v.fingerprint(b),dict(b,page=23,log={**b["log"],"2020-02-09":2},readingDate="2020-02-09"))
    new=planner._get(db,"book",book)
    assert new["log"]=={"2020-02-05":3,"2020-02-07":2,"2020-02-09":2}
    for row in [dict(new,readingDate="2999-01-01"),dict(new,readingDate=today,log={today:23})]:
        with pytest.raises(ValueError):sync("book",book,v.fingerprint(new),row)
    assert planner._get(db,"book",book)==new
    day=planner._get(db,"day",today)
    with pytest.raises(ValueError):sync("day",today,v.fingerprint(day),dict(day,note="비공개"),False)
    assert planner._get(db,"day",today)==day


def test_vesper_focus_context_and_rest(devices):
    from learning_calendar import vesper_cloud as v,planner
    a,_,_=devices
    login(a)
    day=planner.today_key()
    ident="m:"+"d"*32
    data={"seconds":1530,"day":day,"activity":"컴퓨터구조","review":True}
    ident2="e"*32
    change=dict(kind="rest",id=ident2,value=dict(id=ident2,day=day,seconds=120))
    reply=dict(offer=dict(changes={"focus":{ident:{"value":data}}}),edits=[change])
    for rev in [7,8,8]:
        assert v.accept(a,reply,rev,UID)==[]
    current=v.capture(a,{},[])
    assert current["snapshot"]["records"]["focus"][ident]["value"]==data
    assert current["extra"]["focus_rest"]==[dict(day=day,seconds=120)]
    assert len(current["extra"]["focus_activities"])==1
    assert current["extra"]["focus_activities"][0]["review"]==1
    assert current["extra"]["focus_activities"][0]["seconds"]==1530
    assert current["extra"]["focus_activities"][0]["title"]=="컴퓨터구조"
    with pytest.raises(ValueError):
        with a.store.db:
            v.apply_rest(a.store,ident2,dict(change["value"],seconds=480))
    assert a.store.db.execute("SELECT sum(seconds) FROM focus_rest").fetchone()[0]==120
    assert a.store.db.execute("SELECT sum(seconds) FROM focus_sessions").fetchone()[0]==1530
    snapshot=current["snapshot"]["records"]["focus"][ident]
    removed=dict(offer=dict(changes={"focus":{ident:{"base":snapshot["revision"],"value":None}}}))
    assert v.accept(a,removed,9,UID)==[]
    assert not a.store.db.execute("SELECT * FROM focus_activities").fetchall()
    assert not a.store.db.execute("SELECT * FROM focus_sessions").fetchall()

def test_mobile_study_decks_and_acknowledgement(monkeypatch):
    from learning_calendar import anki, vesper_cloud as mobile
    def schedule(*, forecast):
        assert forecast
        return dict(totals={"review":4,"new":2,"learning":1,"text":"not exported"},
                    forecast={"overdue":2,"today":2,"ifSkipped":8,"tomorrow":4},
                    decks=[dict(id=123,name="Basics::Nouns",new=2,review=4,learning=1,card="no",
                                forecast={"tomorrow":4,"pending":4,"original":"no"})])
    monkeypatch.setattr(anki,"read_review",schedule)
    data=mobile.mobile_decks()
    assert data["forecast"]["ifSkipped"]==8 and data["review"]==4
    assert data["decks"]==[dict(id="123",name="Basics::Nouns",new=2,review=4,learning=1,
                                forecast={"tomorrow":4,"pending":4})]
    assert "text" not in data
    def offline(**kw):raise ValueError("absent")
    monkeypatch.setattr(anki,"read_review",offline)
    assert mobile.mobile_decks()=={"issue":"offline"}
    received=mobile.receipt({"offer":{"receipt":"id-2"}},"vesper")
    assert mobile.receipt({"acknowledged":received},"aurora")=="id-2"
    assert mobile.receipt({"offer":{"receipt":"p"*65}},"vesper")==""
    assert mobile.receipt({"offer":{"receipt":"invalid+/"}},"vesper")==""

def test_phone_honors_are_derived_and_clothes_use_per_slot_revisions(devices):
    from learning_calendar import vesper_cloud as v
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    ui={"calix-focus-nameplate":"hearth","calix-focus-frame":"summit"}
    packet=v.capture(a,ui,[])
    assert packet["extra"]["workshop"]["ledger"]["level"]==1
    assert len(packet["extra"]["workshop"]["ledger"]["trials"])==3
    assert packet["extra"]["workshop"]["styles"]["frame"]=="summit"
    def select(key,value):
        return dict(kind="style",id=key,value=dict(id=key,choice=value),base=packet["versions"].get("style/"+key))
    edits=[select("frame",""),select("title","growth/1"),select("nameplate","tide"),
           select("developer","grant"),select("title","not valid")]
    ui["calix-focus-nameplate"]="dewdrop"
    failures=[]
    changes=v.stage_styles(a,{"edits":edits},ui,failures)
    assert failures==["planner/style/"+k for k in ("nameplate","developer","title")]
    assert changes=={"frame":{"before":"summit","after":""},"title":{"before":"","after":"growth/1"}}
    assert ui["calix-focus-title"]=="growth/1" and ui["calix-focus-nameplate"]=="dewdrop"
    assert "calix-focus-developer" not in ui
    failures.clear()
    assert len(v.stage_styles(a,{"edits":edits[:2]},ui,failures))==2
    assert not failures

def test_mobile_appearance_does_not_unlock_pet_preview(devices):
    from learning_calendar import vesper_cloud as v
    a,_,_=devices
    login(a)
    a.orchard_pack.enable(True)
    packet=v.capture(a,{},[])
    assert not packet["extra"]["rewards"]["grape"]
    base=packet["versions"]["style/pet"]
    def send(rev,choice):
        reply=dict(offer=dict(changes={},schoolRevision=1),edits=[dict(kind="style",id="pet",
                   base=base,value={"id":"pet","choice":choice})])
        return v.accept(a,reply,rev,UID)
    assert send(24,"grape")==["planner/style/pet"]
    assert send(25,"29")==["planner/style/pet"]
    assert send(26,"0")==[]
    assert send(26,"0")==[]
    assert a.store.get_meta("focus_pet_appearance")=="0"
    assert send(27,"")==["planner/style/pet"]
    assert a.store.get_meta("focus_pet_appearance")=="0"


def test_mobile_pet_pin_uses_real_selection_only(devices):
    from learning_calendar import vesper_cloud as v
    a, _, _ = devices
    login(a)
    a.orchard_pack.enable(True)
    a.store.set_meta("focus_stage", "1")
    a.store.set_meta("focus_growth_baseline", "[0,0,3400]")
    a.store.set_meta("focus_pet_appearance", "0")
    for revision, old, choice in [(24, "", "0"), (25, "0", "")]:
        packet = v.capture(a, {}, [])
        assert "focus_pet_pin" not in packet["extra"]
        assert packet["extra"]["workshop"]["styles"]["pet"] == old
        assert packet["extra"]["focus_pet_appearance"] == old
        edit = dict(kind="style", id="pet", base=packet["versions"]["style/pet"],
                    value={"id": "pet", "choice": choice})
        reply = dict(offer=dict(changes={}, schoolRevision=1), edits=[edit])
        assert v.accept(a, reply, revision, UID) == []
        assert a.focus.rewards()["appearance"] == (choice or None)
        assert a.focus.rewards()["tier"] == 1

def _sample_jpeg(color):
    from PySide6.QtCore import QBuffer,QIODevice
    from PySide6.QtGui import QImage
    raw=QBuffer()
    raw.open(QIODevice.OpenModeFlag.WriteOnly)
    img=QImage(280,208,QImage.Format.Format_RGB32)
    img.fill(color)
    assert img.save(raw,"JPEG",86)
    return bytes(raw.data())


def test_photo_transfer_offline_and_receipt_retry(devices,monkeypatch):
    import base64,hashlib
    from learning_calendar import photo_transit as tr,vesper_cloud as mobile,secure_session,study_photos,planner
    a,_,_=devices
    login(a)
    day="2026-01-02"
    args=dict(context=planner.context(a.store),confirm=True,mode="receive")
    assert call(a,"photos",**args)["error"]=="photoPair"
    path,key=mobile.binding(a,UID)
    secure_session.save_session(path,key.encode())
    slot,secret=tr.scope(UID,mobile.wire.workspace_id(a.store),key)
    packet=tr.pack(slot,secret,day,_sample_jpeg(0xfa6699),side="vesper")
    files={packet["p_id"]:packet}
    break_ack=[True]
    seen=[]
    def rpc(route,payload,bearer):
        assert bearer=="test-access" and payload["p_channel"]==slot
        name=route.split("_")[-1]
        seen.append(name)
        if name=="list":
            return [dict(id=k,sender=item["p_sender"],bytes=len(base64.b64decode(item["p_body"])),expires=1900000000) for k,item in files.items()]
        file=payload["p_id"]
        if name=="put":
            files[file]=payload
            return True
        if name=="get":return {"body":files[file]["p_body"]}
        if name=="ack":
            if payload["p_digest"]!=hashlib.sha256(base64.b64decode(files[file]["p_body"])).hexdigest():return False
            if break_ack[0]:
                break_ack[0]=False
                raise client.CloudError("network")
            del files[file]
            return True
        pytest.fail("request")
    monkeypatch.setattr(client,"request",rpc)
    first=call(a,"photos",**args)
    assert first.get("error")=="photoPending",first
    assert seen==["list","get","ack"] and len(files)==1
    photos=study_photos.manifest(a.store.db)
    assert len(photos)==1 and photos[0]["day"]==day
    assert "photos" not in mobile.capture(a,{},[])["extra"]
    assert not snap.capture(a.store,a)["records"]["photos"]
    assert tr.history(a.store.db,slot)
    recovered=call(a,"photos",**args)
    assert recovered["state"]=="photoSaved" and recovered["photoCount"]==1
    assert seen[-2:]==["list","ack"] and not files and not tr.history(a.store.db,slot)
    assert study_photos.manifest(a.store.db)==photos
    # Lost deletion response followed by the user resending the same photograph.
    files[packet["p_id"]]=packet
    break_ack[0]=True
    assert call(a,"photos",**args).get("error")=="photoPending"
    again=tr.pack(slot,secret,day,_sample_jpeg(0xfa6699),side="vesper")
    assert again["p_id"]==packet["p_id"] and again["p_body"]!=packet["p_body"]
    files[packet["p_id"]]=again
    assert call(a,"photos",**args)["photoCount"]==1 and not files
    assert seen[-4:]==["list","ack","get","ack"] and not tr.history(a.store.db,slot)
    assert study_photos.manifest(a.store.db)==photos
    assert call(a,"photos",confirm=True,mode="send",context=args["context"],day=day,id=photos[0]["id"])["state"]=="photoSent"
    assert len(files)==1
    outbound=next(iter(files.values()))
    assert outbound["p_sender"]=="aurora"
    assert not any(k in json.dumps(outbound) for k in ("2026-01-02",UID,photos[0]["id"],key))
    assert call(a,"photos",**args)["photoCount"]==0 and len(files)==1
    current=snap.capture(a.store,a)
    validated=snap.validated(current,a.store,a)
    assert len(validated["study_photos"])==1
    assert validated["study_photos"][0]["id"]==photos[0]["id"]


def test_transit_rejects_wrong_workspace_corruption_and_overflow(devices):
    import base64
    from learning_calendar import photo_transit as tr,study_photos
    a,_,_=devices
    key=client.new_key()
    channel,secret=tr.scope(UID,"a"*32,key)
    other,other_key=tr.scope(UID,"b"*32,key)
    assert other!=channel and other_key!=secret
    for i in range(5):
        day="2026-01-03"
        media=_sample_jpeg([0x13991a,0xff1231,0x2217fc,0x015678,0xefa451][i])
        p=tr.pack(channel,secret,day,media,side="vesper")
        body={"body":p["p_body"]}
        data=base64.b64decode(body["body"])
        row=dict(sender="vesper",id=p["p_id"],bytes=len(data))
        with pytest.raises(client.CloudError):tr.unpack(other,other_key,row,body)
        with pytest.raises(client.CloudError):tr.unpack(channel,secret,row,{"body":base64.b64encode(data[:-1]+bytes([data[-1]^1]))})
        opened=tr.unpack(channel,secret,row,body)
        if i<4:
            assert tr.receive(a.store,channel,row,opened)==opened[2]
        else:
            with pytest.raises(client.CloudError,match="photoLimit"):
                tr.receive(a.store,channel,row,opened)
            assert row["id"] not in tr.history(a.store.db,channel)
    assert len(study_photos.manifest(a.store.db))==4
    with pytest.raises(client.CloudError):
        tr.receive(a.store,channel,{"id":"1"*32},(day,b"broken","5"*64))
    assert len(study_photos.manifest(a.store.db))==4

def test_transit_local_backup_keeps_private_photo_out_of_cloud(devices,tmp_path):
    from learning_calendar import photo_transit as tr,study_photos
    import hashlib
    a,b,_=devices
    day="2026-01-02"
    blob=_sample_jpeg(0xee7799)
    marker=hashlib.sha256(blob).hexdigest()
    tr.receive(a.store,"a"*32,dict(id="b"*32),(day,blob,marker))
    archive=tmp_path/"album.calix"
    local_backup.write_backup(archive,a.store,a.folder)
    local=local_backup.read_backup(archive)
    assert local["local_photo_markers"]==tr.local_markers(a.store.db,study_photos.manifest(a.store.db))
    with pytest.raises(ValueError):
        tr.validate_markers(local["study_photos"],{"a"*32:"x"})
    local_backup.restore_backup(local,b.store,b.folder)
    assert study_photos.manifest(a.store.db)==study_photos.manifest(b.store.db)
    assert not snap.capture(b.store,b)["records"]["photos"]
    assert not tr.history(b.store.db,"a"*32)


def test_photo_batch_rejects_changed_album_and_resumes_each_file(devices,monkeypatch):
    from learning_calendar import photo_transit as tr,vesper_cloud as mobile,secure_session,study_photos,planner
    a,_,_=devices
    login(a)
    day="2026-01-04"
    path,key=mobile.binding(a,UID)
    secure_session.save_session(path,key.encode())
    rows=[]
    for color in [0x992288,0x118855,0x3355bb,0xb76221]:
        sample=tr._image(_sample_jpeg(color))
        rows.append(dict(image=study_photos._url(tr._encode(sample,False)),thumb=study_photos._url(tr._encode(sample,True))))
    args=dict(context=planner.context(a.store),confirm=True,mode="send",day=day)
    study_photos.dispatch(a.store,"album.add",dict(context=args["context"],day=day,expected=[],photos=rows))
    ids=[r["id"] for r in study_photos.manifest(a.store.db)]
    remote={}
    interrupt=[True]
    def put(route,parcel,token):
        assert route.endswith("_photo_put") and token=="test-access"
        if len(remote)==1 and interrupt[0]:
            interrupt[0]=False
            raise client.CloudError("network")
        if parcel["p_id"] in remote:raise client.CloudError("stale")
        remote[parcel["p_id"]]=parcel["p_body"]
        return True
    monkeypatch.setattr(client,"request",put)
    for bad in [[],[ids[1],ids[1]],[ids[0],"0"*32],ids+[ids[2]],[None],ids[0]]:
        assert call(a,"photos",ids=bad,**args).get("error")=="stale"
        assert not remote
    first=call(a,"photos",ids=ids,**args)
    assert first["state"]=="photoPartial" and first["photoWaiting"]==3 and first["photoCount"]==1
    second=call(a,"photos",ids=ids,**args)
    assert second["state"]=="photoSent" and second["photoCount"]==4
    assert len(remote)==4
    assert [r["id"] for r in study_photos.manifest(a.store.db)]==ids
    assert not snap.capture(a.store,a)["records"]["photos"]


def test_photo_conversion_does_not_hold_engine_or_cross_profiles(devices, monkeypatch):
    import base64, threading
    from learning_calendar import photo_transit as tr, vesper_cloud as mobile, secure_session, study_photos, planner

    a, _, _ = devices
    login(a)
    path, key = mobile.binding(a, UID)
    secure_session.save_session(path, key.encode())
    channel, secret = tr.scope(UID, mobile.wire.workspace_id(a.store), key)
    packet = tr.pack(channel, secret, "2026-01-02", _sample_jpeg(0x42ebbc), side="vesper")
    current = planner.context(a.store)
    calls = []
    def request(route, payload, bearer):
        name = route.split("_")[-1]
        calls.append(name)
        if name == "list":
            return [dict(id=packet["p_id"], sender="vesper", bytes=len(base64.b64decode(packet["p_body"])))]
        if name == "get":
            return {"body": packet["p_body"]}
        raise AssertionError("A stale job must not acknowledge a photo")

    started, resume = threading.Event(), threading.Event()
    original = tr.prepare
    worker = []
    def delayed(*args):
        worker.append(threading.get_ident())
        started.set()
        if not resume.wait(4):
            raise TimeoutError()
        return original(*args)

    monkeypatch.setattr(client, "request", request)
    monkeypatch.setattr(tr, "prepare", delayed)
    answer = a.dispatch("cloud.photos", dict(mode="receive", confirm=True, context=current))
    try:
        assert answer["state"] == "busy"
        for _ in range(120):
            if started.wait(.01):
                break
            a.dispatch("cloud.poll", {})
        assert started.is_set() and worker[0] != threading.get_ident()
        assert a.dispatch("cloud.poll", {})["state"] == "busy"
        assert not study_photos.manifest(a.store.db)
        monkeypatch.setattr(planner, "context", lambda _: "other-profile")
    finally:
        resume.set()
    assert call(a, "poll").get("error") == "stale"
    assert calls == ["list", "get"]
    assert not study_photos.manifest(a.store.db) and not tr.history(a.store.db, channel)
