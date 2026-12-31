"""Black-box contract for multi-PC Aurora account sync. No production HTTP."""
import json
import sys
import time
from pathlib import Path
from uuid import uuid4
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar import calix_cloud_client as client, cloud_snapshot as snap
from learning_calendar import secure_session, local_backup, account_keys

ADA = "ada@example.invalid"
BEE = "bee@example.invalid"
PASS = "fixture-only-spring"
B_PASS = "fixture-only-winter"


class CloudServer:
    def __init__(self):
        self.users = {ADA: (str(uuid4()), PASS), BEE: (str(uuid4()), B_PASS)}
        self.keys, self.chunks, self.saved, self.mobile = {}, {}, {}, {}
        self.writes = []
        self.refresh_mismatch = False
        self.collision = False

    def request(self, path, data, bearer=None):
        if path.startswith("/auth/v1/token?grant_type="):
            if "refresh_token" in data:
                email = self.keys[data["refresh_token"]]
                if self.refresh_mismatch:
                    email = BEE
            else:
                email = data["email"].lower()
                if email not in self.users or self.users[email][1] != data["password"]:
                    raise client.CloudError("login")
            uid = self.users[email][0]
            a, r = uuid4().hex, uuid4().hex
            self.keys[a] = self.keys[r] = email
            return dict(user=dict(id=uid, email=email, email_confirmed_at="ok"),
                        access_token=a, refresh_token=r, expires_in=3600)
        email = self.keys[bearer]
        if path.startswith("/auth/v1/logout"):
            del self.keys[bearer]
            return
        fn = path.split("/")[-1]
        if fn == "calix_head":
            return self.saved.get(email, {"revision":0}).copy()
        if fn == "calix_chunk":
            return dict(body=self.chunks.get((email, data["p_part"])))
        if fn == "calix_save_chunk":
            k = (email, data["p_part"])
            if k in self.chunks:
                return False
            self.chunks[k] = data["p_data"]
            return True
        if fn == "calix_mobile_read":
            return self.mobile.get(email, {"revision":0}).copy()
        if fn == "calix_mobile_write":
            rev = self.mobile.get(email, {"revision":0})["revision"]
            if data["p_expected"] != rev:
                raise client.CloudError("stale")
            self.mobile[email] = dict(revision=rev+1, body=data["p_body"], side=data["p_side"])
            return rev+1
        if fn == "calix_put":
            prev = self.saved.get(email, {"revision":0})["revision"]
            if self.collision or data["p_expected"] != prev:
                raise client.CloudError("stale")
            self.saved[email] = dict(revision=prev+1, body=data["p_body"], savedAt="2026-12-22T01:00:00Z")
            self.writes.append(email)
            return prev+1
        raise AssertionError(fn)


@pytest.fixture
def server(monkeypatch):
    service = CloudServer()
    monkeypatch.setattr(client, "request", service.request)
    if sys.platform != "win32":
        monkeypatch.setattr(secure_session, "save_session", lambda path, data:path.write_bytes(b"test"+data))
        monkeypatch.setattr(secure_session, "load_session", lambda path:path.read_bytes()[4:] if path.is_file() else None)
    return service


@pytest.fixture
def pc(tmp_path, server):
    opened = []
    def new(tag, health=False):
        api = EngineAPI(tmp_path / tag)
        opened.append(api)
        if not snap.consent(api.store):
            reply = send(api, "consent", allowed=True, transfer=True, age=True, health=health, version=snap.NOTICE)
            assert reply["state"] == "saved"
        return api
    yield new
    for item in opened:
        if item.store.db:
            try:
                item.close()
            except Exception:
                # A restart test may already have closed the instance.
                if not getattr(item, "_closed_by_test", False):
                    raise


def restart(api):
    api.close()
    api._closed_by_test = True


def send(api, method, **params):
    reply = api.dispatch("cloud." + method, params)
    deadline = time.monotonic()+8
    while reply["state"] == "busy":
        assert time.monotonic() < deadline
        time.sleep(.006)
        reply = api.dispatch("cloud.poll", {})
    for key in ("access", "refresh", "seal", "key"):
        secret = api.cloud.account.get(key)
        assert not secret or secret not in json.dumps(reply)
    assert PASS not in json.dumps(reply) and B_PASS not in json.dumps(reply)
    assert not reply.get("recoveryKey")
    return reply


def login(api, email=ADA):
    state = send(api, "login", email=email, password=PASS if email==ADA else B_PASS)
    assert state.get("email") == email, state
    return state


def sync(api, ui=None):
    ui = {} if ui is None else ui
    r = send(api, "check", reconcile=True, display=ui)
    for _ in range(3):
        if r["state"] not in ("upload", "download", "merge"):
            return r
        r = send(api, "apply", token=r["token"], display=ui, reconcile=True)
    raise AssertionError("sync did not settle")


def add(api, seconds):
    with api.store.db as db:
        db.execute("insert into focus_sessions (id,day,seconds) values(?,?,?)",
                   (uuid4().hex, "2026-11-01", seconds))


def times(api):
    return sorted(r[0] for r in api.store.db.execute("select seconds from focus_sessions"))


def test_login_on_three_pcs_no_key_prompt_even_after_restart(pc, server):
    a, b = pc("home"), pc("work")
    add(a, 1850)
    add(b, 900)
    login(a)
    assert sync(a)["state"] == "uploaded"
    key = a.cloud.key
    assert len(key) == 43 and key not in str(server.chunks)
    assert PASS not in str(server.chunks) and a.cloud.account["seal"] not in str(server.chunks)
    login(b)
    assert sync(b).get("merged")
    assert sync(a)["state"] == "downloaded"
    assert times(a) == times(b) == [900,1850]
    c = pc("laptop")
    login(c)
    restart(c)
    c = pc("laptop")
    assert sync(c)["state"] == "downloaded"
    assert times(c) == times(a)
    # The first render in a second PC reads rewards before opening the account dialog.
    c.focus.rewards()
    assert all(sync(dev)["state"] == "current" for dev in [a,b,c])
    assert len(server.writes) == 2
    send(c, "logout")
    login(c)
    assert sync(c)["state"] == "current"
    assert c.cloud.key == key


def test_other_account_switches_to_isolated_workspace_and_back(pc, server):
    a, remote = pc("desk"), pc("phone")
    add(a, 2111)
    add(remote, 3210)
    login(a)
    login(remote, BEE)
    assert sync(a)["state"] == sync(remote)["state"] == "uploaded"
    original = a.store.path
    send(a, "logout")
    status = login(a, BEE)
    assert status["switchProfile"] and sync(a)["state"] == "chooseProfile"
    assert send(a, "mobile", confirm=True)["state"] == "chooseProfile"
    assert send(a, "photos", confirm=True)["state"] == "chooseProfile"
    assert times(a) == [2111]
    assert send(a, "switchProfile", confirm=True)["state"] == "restart"
    restart(a)
    b = pc("desk")
    assert b.store.path != original and times(b) == []
    assert send(b, "status")["email"] == BEE
    assert sync(b)["state"] == "downloaded"
    assert times(b) == [3210]
    add(b, 3700)
    send(b, "logout")
    login(b, ADA)
    assert send(b, "switchProfile", confirm=True)["state"] == "restart"
    restart(b)
    again = pc("desk")
    assert again.store.path == original and times(again) == [2111]
    assert sync(again)["state"] == "current"
    assert len(server.writes)==2
    send(again, "logout")
    login(again, BEE)
    assert send(again, "switchProfile", confirm=True)["state"] == "restart"
    restart(again)
    b = pc("desk")
    assert times(b) == [3210,3700]
    assert sync(b)["state"] == "uploaded"
    assert sync(remote)["state"] == "downloaded" and times(remote) == [3210,3700]


def import_from(a, **kwargs):
    values = dict(password=PASS,sourceEmail=BEE,sourcePassword=B_PASS)
    return send(a, "importAccount", **{**values,**kwargs})


def seeds(pc):
    a, b = pc("one"), pc("two")
    login(a)
    login(b,BEE)
    add(a, 1999)
    add(b, 3111)
    assert sync(a)["state"] == sync(b)["state"] == "uploaded"
    return a,b


def test_import_needs_both_passwords_preview_and_backup(pc, server):
    a,b = seeds(pc)
    source = server.saved[BEE].copy()
    assert import_from(a,password=B_PASS).get("error") == "verifyAccount"
    assert import_from(a,sourcePassword=PASS).get("error") == "verifyAccount"
    assert import_from(a,sourceEmail=ADA).get("error") == "sameAccount"
    preview = import_from(a)
    assert preview["state"] == "importPreview", preview
    assert preview["review"]["after"]["sessions"] == 2
    token = preview["token"]
    assert send(a,"apply",token=token)["error"] == "verifyAccount"
    assert times(a) == [1999] and len(server.writes)==2
    send(a, "cancelPreview")
    assert send(a,"apply",token=token,confirmImport=True)["error"] == "stale"
    preview = import_from(a)
    result = send(a,"apply",token=preview["token"],confirmImport=True)
    assert result["state"] == "download", result
    done = send(a,"apply",token=result["token"])
    assert done.get("imported") and Path(done["backup"]).exists(), done
    assert len(local_backup.read_backup(done["backup"])["focus_sessions"]) == 1
    assert times(a) == [1999,3111] and times(b) == [3111]
    assert server.saved[BEE] == source
    assert import_from(a).get("error") == "alreadyImported"
    assert sync(a)["state"] == "current"
    c = pc("third")
    login(c)
    assert sync(c)["state"] == "downloaded"
    assert times(c) == [1999,3111]
    assert import_from(c).get("error") == "alreadyImported"
    assert len(server.writes)==3


def test_import_refuses_changed_local_or_remote_and_confidential_health(pc, server):
    a,b = seeds(pc)
    p = import_from(a)
    add(a, 711)
    assert send(a, "apply", token=p["token"],confirmImport=True)["error"] == "stale"
    assert import_from(a)["error"] == "syncFirst"
    assert sync(a)["state"] == "uploaded"
    p = import_from(a)
    server.collision = True
    stale = send(a,"apply",token=p["token"],confirmImport=True)
    assert stale["error"] == "stale" and not stale.get("retry")
    server.collision = False
    assert times(a) == [711,1999]
    send(b,"consent",allowed=True,transfer=True,age=True,health=True,version=snap.NOTICE)
    assert sync(b)["state"] == "uploaded"
    assert import_from(a).get("error") == "health"


def test_device_migrates_legacy_key_without_replacing_records(pc,server):
    a = pc("a")
    add(a,5000)
    login(a)
    key = client.new_key()
    a.cloud.key = key
    uid = a.cloud.account["uid"]
    envelope = client.encrypt(snap.capture(a.store,a),key,uid,1)
    server.saved[ADA]=dict(revision=1,body=envelope,savedAt="2026-12-01")
    b = pc("b")
    login(b)
    assert sync(b)["state"] == "unlinked"
    assert times(b) == [] and not server.writes
    # The original PC publishes its existing key and adds the extension once.
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded" and times(b) == [5000]
    assert server.writes == [ADA]


def test_bad_key_slot_does_not_publish_or_replace_data(pc,server):
    a,b = seeds(pc)
    slot = next(k for k in server.chunks if k[0]==ADA)
    server.chunks[slot]=next(v for k,v in server.chunks.items() if k[0]==BEE)
    c=pc("c")
    login(c)
    assert sync(c)["error"] == "invalid"
    assert times(c)==[] and times(a)==[1999] and times(b)==[3111]
    assert len(server.writes)==2


def test_first_connection_race_and_refresh_identity_guard(pc,server):
    a,b=pc("a"),pc("b")
    add(a,700)
    add(b,800)
    login(a)
    login(b)
    pa=send(a,"check",reconcile=True)
    pb=send(b,"check",reconcile=True)
    assert pa["state"]==pb["state"]=="upload"
    assert send(a,"apply",token=pa["token"])["state"]=="uploaded"
    assert send(b,"apply",token=pb["token"])["error"]=="stale"
    assert sync(b)["state"]=="downloaded"
    assert times(b)==[700,800]
    a.cloud.account["expires"]=0
    server.refresh_mismatch=True
    assert sync(a)["error"]=="account"
    assert times(a)==[700] and server.writes==[ADA,ADA]


def set_goods(api, quantity, tickets, bonus, boxes=8):
    from learning_calendar import assistant_home as house, home_fusion as fusion
    home = house.read_home(api.store)
    home["owned"] = ["seedling"]
    home["boxes"] = boxes
    stock = fusion.read(api.store, home["owned"])
    stock["stock"] = {"seedling": quantity} if quantity else {}
    stock["revision"] += 1
    api.store.set_meta(fusion.KEY, json.dumps(fusion.validate(stock, home["owned"])))
    api.store.set_meta(house.KEY, json.dumps(home))
    api.store.set_meta(house.NAMES_KEY, json.dumps(dict(names={"clone":"온실"}, tickets=tickets)))
    api.store.set_meta(house.CHEST_POINTS_KEY, str(bonus))


def goods(api):
    from learning_calendar import assistant_home as house, home_fusion as fusion
    home = house.read_home(api.store)
    assert home["owned"] == ["seedling"]
    quantities = fusion.read(api.store, home["owned"])["stock"]
    return (quantities.get("seedling", 0), house.read_home_names(api.store)["tickets"],
            house.chest_points(api.store), home["boxes"])


def test_first_sync_restores_even_default_display_before_tracking_later_edits(pc, server):
    from learning_calendar import clock_style
    a, b = pc("original"), pc("new")
    add(a, 2150)
    for dev in (a,b):
        login(dev)
    assert sync(a)["state"] == "uploaded"
    b.settings.update(theme="pink", font_mode="windows", language="ja",
                      glass=not a.settings["glass"], reduce_motion=not a.settings["reduce_motion"])
    with b.store.db:
        for exam in (False, True):
            clock_style.save(b.store, dict(clock_style.DEFAULT, scene="orbit"), exam=exam)
    assert sync(b)["state"] == "downloaded"
    for name in ("theme", "font_mode", "language", "glass", "reduce_motion"):
        assert b.settings[name] == a.settings[name]
    for exam in (False, True):
        assert clock_style.read(b.store, exam) == clock_style.read(a.store, exam)
    assert len(server.writes) == 1
    b.settings.update(theme="pink")
    assert sync(b)["state"] == "uploaded"
    assert sync(a)["state"] == "downloaded"
    assert a.settings["theme"] == "pink" and times(a) == times(b) == [2150]


def test_display_and_inventory_across_devices(pc, server):
    from learning_calendar import preferences as pref, clock_style
    a, b, c = (pc(name) for name in ("main", "tablet", "laptop"))
    a.settings.update(nickname="가온", department="언어학과", graduation_year=2029, graduation_month=2,
                      theme="pink", home_clock="orchard", font_mode="windows", glass=False,
                      reduce_motion=True, language="ja", theme_palettes={"pink":{"accent":"#998877"}},
                      developer_mode=True, beta_updates=True, window_width=1850)
    a.settings["timetable_colors"]["base"]["colors"] = {"course:1":"#113355"}
    pref.write_settings(a.settings_path, a.settings)
    with a.store.db:
        clock_style.save(a.store, dict(clock_style.DEFAULT, scene="orbit"))
    a.store.set_meta("focus_pet_appearance","0")
    ui = {"calix-focus-orchard":"city", "calix-focus-title":"route-2",
          "calix-focus-frame":"mint", "calix-focus-nameplate":"garden",
          "calix-focus-profile":"mist", "calix-focus-alarms":"[]", "calix:compact-nav":"1",
          "calix:focus-sound":'{"volume":0.2}', "calix-orchard-assistant":"clone"}
    add(a,14400)
    a.store.set_meta("assistant_home_chest_seconds", "14400")
    set_goods(a,5,4,12)
    for dev in a,b,c:
        login(dev)
    assert sync(a,ui)["state"] == "uploaded"
    for dev in b,c:
        delivered = sync(dev)
        assert delivered.get("display") == ui, delivered
        for k in ("theme","home_clock","font_mode","glass","reduce_motion","language",
                  "theme_palettes","timetable_colors"):
            assert dev.settings[k] == a.settings[k]
        assert dev.settings["onboarding_complete"]
        assert clock_style.export_scene(dev.store) == clock_style.export_scene(a.store)
        assert dev.store.get_meta("focus_pet_appearance") == "0"
        assert not dev.settings["developer_mode"] and not dev.settings["beta_updates"]
        assert dev.settings["window_width"] != 1850
        assert goods(dev) == (5,4,12,8)
    restart(b)
    b = pc("tablet")
    assert b.settings["theme"] == "pink" and b.settings["home_clock"] == "orchard"
    assert goods(b) == (5,4,12,8)
    # Independent gains and spending, concurrent settings and a later third PC.
    a.settings["theme_palettes"]["pink"]["surface"]="#cc6699"
    b.settings["theme_palettes"]["pink"]["muted"]="#222233"
    a.settings["timetable_colors"]["base"]["colors"]["course:2"]="#229966"
    b.settings["timetable_colors"]["base"]["colors"]["course:3"]="#44aa55"
    set_goods(a,8,6,19,6)
    set_goods(b,3,3,15,7)
    set_goods(c,6,4,12,7)
    uia = dict(ui, **{"calix-focus-title":"route-3"})
    uib = dict(ui, **{"calix-focus-frame":"peach"})
    final = dict(uia, **{"calix-focus-frame":"peach"})
    assert sync(a,uia)["state"] == "uploaded"
    merged = sync(b,uib)
    assert merged.get("display") == final, merged
    assert goods(b) == (6,5,22,5)
    assert sync(c,ui).get("display") == final
    for dev, display in [(a,uia),(b,final),(c,final)]:
        assert not sync(dev,display).get("error")
        assert goods(dev) == (7,5,22,4)
        assert dev.settings["theme_palettes"]["pink"] == dict(surface="#cc6699", muted="#222233", accent="#998877")
        assert len(dev.settings["timetable_colors"]["base"]["colors"]) == 3
        assert sync(dev,final)["state"] == "current"
    assert len(server.writes) == 4


def test_concurrent_overspend_never_replaces_a_balance(pc, server):
    a,b = pc("before"),pc("after")
    set_goods(a,4,2,5)
    login(a)
    login(b)
    assert sync(a)["state"] == "uploaded"
    sync(b)
    set_goods(a,1,2,5)
    set_goods(b,2,2,5)
    assert sync(a)["state"] == "uploaded"
    prev = server.saved[ADA].copy()
    choice = sync(b)
    assert choice["state"] == "conflict" and choice["conflict"]["reason"] == "inventoryConflict"
    assert server.saved[ADA] == prev
    assert goods(a)[0] == 1 and goods(b)[0] == 2


def test_phone_joins_only_after_desktop_is_linked(pc, server):
    from learning_calendar import vesper_cloud as mobile
    a,b = pc("home"),pc("work")
    a.orchard_pack.enable(True)
    add(a,3000)
    set_goods(a,5,2,11)
    login(a)
    assert sync(a)["state"] == "uploaded"
    delivery = send(a,"mobile",confirm=True,display={"calix-focus-frame":"mint"})
    assert delivery["state"]=="mobileSaved", delivery.get("error")
    key, uid = delivery["mobileKey"], server.users[ADA][0]
    packet = mobile.unseal(server.mobile[ADA],key,uid)
    assert packet["extra"]["orchard_fusion"]["stock"]["seedling"] == 5
    login(b)
    assert send(b,"mobile",confirm=True).get("error") == "syncFirst"
    assert server.mobile[ADA]["revision"] == 1
    assert sync(b)["state"] == "downloaded"
    joined = send(b,"mobile",confirm=True)
    assert joined["state"]=="mobileSaved", joined.get("error")
    assert joined["mobileKey"] == key and key != b.cloud.key
    assert mobile.unseal(server.mobile[ADA],key,uid)["workspace"] == packet["workspace"]
    assert mobile.cloud_workspace(b.store,uid)==packet["workspace"]
    assert mobile.wire.workspace_id(b.store)!=packet["workspace"]
    restart(b)
    b = pc("work")
    assert send(b,"mobile",confirm=True)["mobileKey"] == key


def migrate(api, ui=None):
    fields = dict(display=ui or {}, reconcile=True, recordsOnly=True)
    event = send(api, "check", **fields)
    for _ in range(3):
        if event["state"] not in ("upload", "merge", "download"):
            return event
        assert not event.get("media")
        event = send(api, "apply", token=event["token"], **fields)
    raise AssertionError("unsettled sync")


def _fake_webp(w, h):
    from learning_calendar import study_photos
    import struct
    frame = bytes([0, 0, 0, 157, 1, 42]) + struct.pack("<HHH", w, h, 1)
    return study_photos._url(
        b"RIFF" + struct.pack("<I", len(frame) + 12) + b"WEBPVP8 " + struct.pack("<I", len(frame)) + frame
    )


def _pictures(api, day, width):
    from learning_calendar import study_photos, clock_style, planner
    study_photos.dispatch(api.store, "album.add", dict(
        day=day, context=planner.context(api.store), expected=[],
        photos=[dict(image=_fake_webp(1024, 1296), thumb=_fake_webp(192, 192))]
    ))
    with api.store.db:
        for exam, h in [(False, 672), (True, 1080)]:
            image = _fake_webp(width, width * h // 1920)
            clock_style.save(api.store, dict(clock_style.DEFAULT, scene="photo"), image, exam=exam)


def _workspace(dev):
    from learning_calendar import cloud_workspace as ws
    dev.reader_library = dev.folder / "interpreter" / "library"
    dev.scholar_directory = dev.folder / "scholar" / "projects"
    if sys.platform != "win32":
        pytest.skip("Local workspace encryption requires Windows DPAPI")
    return ws


def _remote(dev, server, email=ADA):
    item = server.saved[email]
    return client.decrypt(item["body"], dev.cloud.key, dev.cloud.account["uid"], item["revision"])


def _scholar(ident, text):
    return dict(format="calix.scholar.v1", theme="light", enabled=["graph"], current=ident, projects=[
        dict(id=ident, title="기록 검증", created="2026-12-21T00:00:00Z", updated="2026-12-22T00:00:00Z",
             tool="graph", tabs={}, data={"graph.expression":"sin(x)"}, notes=[], memo=text)
    ])


def test_sync_without_interpreter_and_recover_missing_native_library(pc, server, monkeypatch):
    a, b = pc("home"), pc("lab")
    ws = _workspace(a)
    _workspace(b)
    for dev in (a, b):
        dev.reader_library.mkdir(parents=True, exist_ok=True)
        (dev.reader_library / "aurora-link").write_text("test")
        login(dev)
    # Simulate a packaged installation without the companion executable.
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(a.folder / "calix-engine.exe"))
    add(a, 1820)
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    digest = "a" * 64
    data = {digest: {"version": 2, "marks": [dict(
        id="mark", documentId=digest, pageIndex=1, note="읽기", text="example", kind="note", updatedAt=100)]}}
    secure_session.save_session(a.reader_library / ws.READER, client.canonical(data))
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    assert ws.capture(b)["reader"] == data
    (b.reader_library / ws.READER).unlink()
    add(b, 600)
    sync(b)
    assert _remote(a, server)["records"]["transfer"]["workspace"]["reader"] == data
    assert ws.capture(b)["reader"] == data
    sync(a)
    assert times(a) == times(b) == [600, 1820]
    for dev in (a, b):
        assert not (dev.reader_library / "study-migrated-v1").exists()


def test_full_record_sync_skips_every_file_and_keeps_receiver_media(pc, server, monkeypatch):
    from learning_calendar import (semester_archive, research, paper_library, clock_style, study_photos,
                                   cloud_records, reader_progress)
    a, b = pc("home"), pc("lab")
    ws = _workspace(a)
    _workspace(b)
    digest = "1d"*32
    add(a, 1820)
    login(a)
    login(b)
    _pictures(a, "2026-12-20", 1920)
    _pictures(b, "2026-12-21", 960)
    local_photos = study_photos.manifest(b.store.db)
    local_style = [clock_style.export_scene(b.store, exam) for exam in (False, True)]
    term = a.store.timetable_config()["main"]
    research._save(a.store, {"kind":"note", "title":"통사론", "note":"연구실 기록"}, False)
    with a.store.db as db:
        a.store.set_meta("last_term_undergraduate", term, _commit=False)
        db.execute("INSERT INTO focus_semesters SELECT id,?,0 FROM focus_sessions", (term,))
        semester_archive.close_semester(a.store, term, "아카이브")
        info = dict(title="Reading test", author="A", keywords="example", pages=2, yearHint="2025")
        root = "a" * 32
        db.execute("INSERT INTO research_folders(id,path,scanned) VALUES(?,?,?)",
                   (root, r"E:\PRIVATE-PATH-NEVER-SENT", "2026-12-01"))
        db.execute("INSERT INTO research_files(root,name,digest,size,modified,info) VALUES(?,?,?,?,?,?)",
                   (root, "SECRET-FILENAME.pdf", digest, 128, 100, json.dumps(info)))
    paper_library._remember(a.store, digest)
    history = semester_archive.export_local(a.store)
    assert history["archives"] and history["links"]
    study = {digest: {"version":2, "marks":[dict(id="mark",documentId=digest,pageIndex=1,
                note="다시 읽기", text="A short example", kind="note", updatedAt=100)],
            "ocr":{"1":"인식 결과"}, "sessions":[dict(id="day1",sessionId="focus")], "position":{"page":2}},
            "@lexicon":{"entries":[dict(key="test", word="Test", meaning="검사", updatedAt=100,
                                  examples=[dict(id=digest, pageIndex=1, text="A test.")])]}}
    secure_session.save_session(a.reader_library / ws.READER, client.canonical(study))
    secure_session.save_session(a.scholar_directory / ws.SCHOLAR, client.canonical(_scholar("paper", "메모")))
    pos = {digest:[dict(pageIndex=1, offset=7654, updatedAt=900, aurora=1, vesper=0)]}
    reader_progress.reconcile_positions(a.reader_library, pos)
    (a.reader_library / "recent.json").write_text('["SECRET-LOCATION"]')
    with monkeypatch.context() as patch:
        def forbidden(*_, **__):
            raise AssertionError("media must not be enumerated while capturing cloud data")
        patch.setattr(study_photos, "manifest", forbidden)
        patch.setattr(clock_style, "photo", forbidden)
        patch.setattr(snap, "validate_avatar", forbidden)
        body = snap.capture(a.store, a, records_only=True)
    assert not snap.blank(body)
    step = migrate(a)
    assert step["state"] == "uploaded", step
    cloud = _remote(a, server)
    payload = client.canonical(cloud)
    for secret in (b"PRIVATE-PATH", b"SECRET-", b"data:image", b"base64,", b"%PDF-"):
        assert secret not in payload
    assert cloud == body
    assert cloud["records"]["transfer"]["workspace"]["reader"] == study
    received = migrate(b)
    assert received["state"] == "downloaded", received
    assert ws.capture(a) == ws.capture(b)
    assert not (b.reader_library / "recent.json").exists()
    assert study_photos.manifest(b.store.db) == local_photos
    assert [clock_style.export_scene(b.store, exam) for exam in (False, True)] == local_style
    assert b.store.get_meta("last_term_undergraduate") == term
    assert semester_archive.export_local(b.store) == history
    assert research.export_local(b.store) == research.export_local(a.store)
    lib = paper_library.overview(b.store, b)
    assert not lib["files"] and not lib["folders"] and lib["catalog"][0]["hits"] == 1
    assert cloud_records.catalog_entry(b.store, digest) == info
    assert research._brief(b.store, False)["recent"] == dict(id=digest, title="Reading test", kind="paper")
    repeat = migrate(b)
    assert repeat["state"] == "current", repeat
    assert len(server.writes) == 1
    research._save(b.store, dict(kind="paper", title="Updated", id=digest), False)
    assert migrate(b)["state"] == "uploaded"
    assert migrate(a)["state"] == "downloaded"
    assert len(research.export_local(a.store)) == 2
    assert paper_library.overview(a.store, a)["files"][0]["locations"][0]["name"] == "SECRET-FILENAME.pdf"


def test_transfer_restores_workspaces_if_main_restore_fails(pc, server, monkeypatch):
    a, b = pc("a"), pc("b")
    ws = _workspace(a)
    _workspace(b)
    login(a)
    login(b)
    a_project = _scholar("a", "측정 메모")
    b_project = _scholar("b", "로컬 기록")
    for dev, project in ((a, a_project), (b, b_project)):
        secure_session.save_session(dev.scholar_directory / ws.SCHOLAR, client.canonical(project))
    add(a, 2345)
    assert migrate(a)["state"] == "uploaded"
    before = ws.capture(b)
    persisted = (b.scholar_directory / ws.SCHOLAR).read_bytes()

    def fail(*args, **kwargs):
        raise OSError("simulated disk full")

    with monkeypatch.context() as patch:
        patch.setattr(local_backup, "restore_backup", fail)
        response = migrate(b)
        assert response.get("error") == "local", response
    assert ws.capture(b) == before
    assert (b.scholar_directory / ws.SCHOLAR).read_bytes() == persisted
    assert times(b) == []
    assert migrate(b)["state"] == "downloaded"
    assert len(ws.capture(b)["scholar"]["projects"]) == 2
    assert migrate(a)["state"] == "downloaded"
    assert ws.capture(a) == ws.capture(b)
    assert len(server.writes) == 2


def test_legacy_photos_never_imported_or_reuploaded(pc, server):
    from learning_calendar import study_photos
    a, b = pc("old"), pc("new")
    add(a, 1200)
    _pictures(a, "2026-12-15", 1920)
    login(a)
    a.cloud.records_only = False  # seed an authentic pre-upgrade payload
    assert sync(a)["state"] == "uploaded"
    assert _remote(a, server)["records"]["photos"]
    a.cloud.records_only = True
    login(b)
    result = migrate(b)
    assert result["state"] == "downloaded", result
    assert times(b) == [1200] and not study_photos.manifest(b.store.db)
    assert _remote(b, server)["records"]["photos"] == []
    assert not _remote(b, server)["records"]["clock_scene"]["photo"]
    # Both records-only projections are identical. No rewrite of the old PC is necessary.
    assert migrate(a)["state"] == "current"
    assert times(a) == [1200]
    assert len(study_photos.manifest(a.store.db)) == 1
    assert migrate(a)["state"] == "current"
    assert len(server.writes) == 2


def test_current_engine_never_accepts_automatic_file_transfer(pc, server):
    a = pc("no-media")
    login(a)
    _pictures(a, "2026-12-20", 960)
    assert send(a, "beginAudio").get("error") == "schema"
    assert send(a, "check", stage="old-upload", recordsOnly=False).get("error") == "schema"
    preview = send(a, "check", recordsOnly=False)
    assert preview["state"] == "upload"
    assert send(a, "apply", token=preview["token"])["state"] == "uploaded"
    uploaded = _remote(a, server)["records"]
    assert "transfer" in uploaded and not uploaded["photos"] and not uploaded["cues"]
    assert not uploaded["clock_scene"]["photo"]


def test_linked_pc_and_personal_only_pc_sync_without_mixing_two_students(pc, server):
    a, b, c = pc("no-lms"), pc("linked"), pc("other-student")
    for dev in (a, b, c):
        login(dev)
    add(a, 1700)
    add(b, 800)
    b.store.set_meta("canvas_user_id", "42")
    c.store.set_meta("canvas_user_id", "53")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    assert sync(a)["state"] == "downloaded"
    assert sorted(times(a)) == sorted(times(b)) == [800, 1700]
    assert a.store.get_meta("canvas_user_id") == b.store.get_meta("canvas_user_id") == "42"
    assert sync(c).get("error") == "owner"
    assert not times(c) and len(server.writes) == 2


def test_pre_upgrade_signin_cannot_create_an_unreadable_vault(pc, server):
    a = pc("cached-session")
    login(a)
    a.cloud.account.pop("seal")
    a.cloud.key = key = client.new_key()
    assert sync(a)["state"] == "verifySession"
    assert not server.writes
    assert send(a, "consent", version=snap.NOTICE, allowed=False)["state"] == "saved"
    assert not a.cloud.path.exists()
    assert not a.cloud.account and not a.cloud.key
    assert send(a, "consent", version=snap.NOTICE, allowed=True, transfer=True, age=True)["state"] == "saved"
    login(a)
    assert a.cloud.key == key
    assert sync(a)["state"] == "uploaded"
    assert a.cloud.key == key


def test_104_signed_in_before_first_upload_keeps_its_original_owner(pc, server):
    machine = pc("pre-upgrade")
    add(machine, 1234)
    # 1.10.4 persisted the session before its first sync, with no owner file.
    old = client.authenticate(ADA, PASS)
    record = dict(database=machine.store.path.name, project=client.PROJECT, key="",
                  account={key: old[key] for key in ("uid", "email", "refresh")})
    secure_session.save_session(machine.folder / "calix-cloud.dpapi", client.canonical(record))
    restart(machine)
    machine = pc("pre-upgrade")
    assert send(machine, "status")["email"] == ADA
    send(machine, "logout")
    assert login(machine, BEE).get("switchProfile")
    assert sync(machine)["state"] == "chooseProfile"
    assert not server.writes and times(machine) == [1234]
    send(machine, "logout")
    login(machine)
    assert sync(machine)["state"] == "uploaded"
    assert server.writes == [ADA]


def test_logout_before_first_upload_preserves_unpublished_records(pc, server):
    machine = pc("offline")
    login(machine)
    add(machine, 4900)
    send(machine, "logout")
    assert login(machine, BEE).get("switchProfile")
    assert sync(machine)["state"] == "chooseProfile"
    assert not server.writes and times(machine) == [4900]
    send(machine, "logout")
    login(machine)
    assert sync(machine)["state"] == "uploaded"
    assert server.writes == [ADA]


def test_edits_after_workspace_unlock_are_not_silently_acknowledged(pc, server, monkeypatch):
    from contextlib import contextmanager
    a, b = pc("writing"), pc("editing")
    ws = _workspace(a)
    _workspace(b)
    add(a, 1320)
    login(a)
    login(b)
    assert migrate(a)["state"] == "uploaded"
    project = _scholar("working", "동기화 도중 저장한 메모")
    original = ws.restoring

    @contextmanager
    def editor_saves_after_commit(*args, **kwargs):
        with original(*args, **kwargs):
            yield
        secure_session.save_session(b.scholar_directory / ws.SCHOLAR, client.canonical(project))

    with monkeypatch.context() as patch:
        patch.setattr(ws, "restoring", editor_saves_after_commit)
        assert migrate(b)["state"] == "downloaded"
    assert migrate(b)["state"] == "uploaded"
    assert migrate(a)["state"] == "downloaded"
    assert ws.capture(a)["scholar"] == project
    assert len(server.writes) == 2


def _overlap(pc):
    first, here = pc("classroom"), pc("library")
    add(first, 1800)
    add(here, 5400)
    first.store.add_timetable(0, 2, "09:00", "10:00", title="동아시아사")
    here.store.add_timetable(0, 2, "09:30", "10:30", title="인문지리")
    login(first)
    login(here)
    assert sync(first)["state"] == "uploaded"
    decision = sync(here)
    assert decision["state"] == "conflict", decision
    assert decision["conflict"]["reason"] == "overlap"
    assert decision["conflict"]["cloud"]["seconds"] == 1800
    assert decision["conflict"]["pc"]["seconds"] == 5400
    assert "동아시아사" not in str(decision) and "인문지리" not in str(decision)
    return first, here, decision


def _resolve(here, decision, direction, ui=None):
    return send(here, "resolve", token=decision["token"], confirm=True,
                direction=direction, display=ui or {}, recordsOnly=True)


def _take(here, decision, direction, ui=None):
    result = _resolve(here, decision, direction, ui)
    if result["state"] == "download":
        assert result["token"] != decision["token"]
        result = send(here, "apply", token=result["token"], display=ui or {}, recordsOnly=True)
    assert not result.get("token"), "a confirmed choice cannot be replayed"
    return result


def test_sync_time_is_local_to_the_profile_and_no_op_checks_do_not_publish_it(pc, server, monkeypatch):
    from datetime import datetime, timezone

    class Clock(datetime):
        hour = 8

        @classmethod
        def now(cls, tz):
            assert tz is timezone.utc
            return cls(2026, 12, 24, cls.hour, 15, 23, 425000, tzinfo=tz)

    monkeypatch.setattr(snap, "datetime", Clock)
    first, second = pc("office"), pc("library")
    for dev in (first, second):
        assert "syncedAt" not in login(dev)
        assert dev.dispatch("cloud.indicator", {}) == {"signal": "online"}

    add(first, 239)
    uploaded = sync(first)
    prior = uploaded["syncedAt"]
    assert prior == "2026-12-24T08:15:23.425+00:00" and prior != uploaded["savedAt"]
    assert send(first, "status")["syncedAt"] == prior
    assert "syncedAt" not in send(second, "status")
    assert "syncedAt" not in json.dumps(snap.capture(first.store, first, records_only=True))

    Clock.hour = 9
    fetched = sync(second)
    assert fetched["state"] == "downloaded" and fetched["savedAt"] == uploaded["savedAt"]
    assert fetched["syncedAt"] == "2026-12-24T09:15:23.425+00:00"
    assert send(first, "status")["syncedAt"] == prior
    restart(first)
    first = pc("office")
    assert first.dispatch("cloud.indicator", {}) == {"signal":"online", "syncedAt":prior}
    assert send(first, "measure")["syncedAt"] == prior

    Clock.hour = 10
    ancestor = first.store.get_meta(snap.CACHE)
    again = sync(first)
    assert again["state"] == "current" and again["savedAt"] == uploaded["savedAt"]
    assert again["syncedAt"] == "2026-12-24T10:15:23.425+00:00"
    assert first.store.get_meta(snap.CACHE) == ancestor and len(server.writes) == 1
    assert send(second, "status")["syncedAt"] == fetched["syncedAt"]
    assert "syncedAt" not in send(first, "logout")
    assert first.dispatch("cloud.indicator", {}) == {"signal":"off"}
    assert "syncedAt" not in login(first, BEE)
    assert first.dispatch("cloud.indicator", {}) == {"signal":"attention"}
    send(first, "logout")
    assert login(first)["syncedAt"] == again["syncedAt"]


def test_sync_time_only_advances_after_final_local_apply(pc, server):
    a, b = pc("left"), pc("right")
    add(a, 120)
    login(a)
    login(b)
    sync(a)
    old = sync(b)["syncedAt"]
    add(a, 135)
    add(b, 145)
    sync(a)
    plan = send(b, "check", reconcile=True)
    assert plan["state"] == "merge" and plan["syncedAt"] == old
    remote = send(b, "apply", token=plan["token"], reconcile=True)
    assert remote["state"] == "download" and remote["syncedAt"] == old
    done = send(b, "apply", token=remote["token"], reconcile=True)
    assert done["state"] == "downloaded" and done["merged"] and done["syncedAt"] != old
    last = done["syncedAt"]
    sync(a, {"calix-focus-title":"route-2"})
    choice = sync(b, {"calix-focus-title":"route-3"})
    assert choice["state"] == "conflict" and choice["syncedAt"] == last
    assert send(b, "cancelPreview", token=choice["token"])["syncedAt"] == last
    assert send(b, "resolve", token=choice["token"], direction="download", confirm=True)["syncedAt"] == last
    assert send(b, "status")["syncedAt"] == last


def test_old_profiles_never_guess_last_sync_from_a_cloud_revision(pc, server):
    a = pc("old")
    add(a, 350)
    login(a)
    sync(a)
    marker = json.loads(a.store.get_meta(snap.LINK))
    marker.pop("syncedAt")
    for invalid in (None, "not-a-date", "2026-12-22", {}):
        if invalid is not None:
            marker["syncedAt"] = invalid
        a.store.set_meta(snap.LINK, json.dumps(marker))
        assert "syncedAt" not in send(a, "status")
        assert a.dispatch("cloud.indicator", {}) == {"signal":"online"}
    assert sync(a)["syncedAt"]
    assert len(server.writes) == 1


def test_one_account_many_independent_clients_edits_arrive_once_in_any_order(pc, server):
    devices = [pc(f"study-{i}") for i in range(7)]
    lead, *others = devices
    add(lead, 239)
    set_goods(lead, 7, 3, 5, 9)
    login(lead)
    assert sync(lead)["state"] == "uploaded"
    for dev in others:
        login(dev)
        assert sync(dev)["state"] == "downloaded"
        assert times(dev) == [239] and goods(dev) == (7,3,5,9)
    for i, dev in enumerate(devices):
        add(dev, 301+i)
    # All PC copies were edited while offline. None of them is the master.
    for i in (4, 1, 6, 3, 0, 2, 5):
        ack = sync(devices[i])
        assert ack["state"] in ("uploaded", "downloaded"), ack
    expected = [239, *range(301,308)]
    for dev in reversed(devices):
        assert sync(dev)["state"] in ("current", "downloaded")
        assert times(dev) == expected
        assert goods(dev) == (7,3,5,9)
        assert sync(dev)["state"] == "current"
    assert len(server.writes) == 8
    assert len({dev.cloud.key for dev in devices}) == 1
    assert lead.cloud.key not in str(server.saved) and lead.cloud.key not in str(server.chunks)


@pytest.mark.parametrize("direction", ["download", "upload"])
def test_direction_backs_up_both_and_only_resolves_overlapping_classes(pc, server, direction):
    first, here, decision = _overlap(pc)
    original = server.saved[ADA].copy()
    assert not decision.get("retry") and not decision.get("error")
    assert send(here, "apply", token=decision["token"])["error"] == "stale"
    decision = sync(here)  # Wrong-operation attempts invalidate the earlier prompt.
    assert send(here, "resolve", token=decision["token"], direction=direction)["error"] == "confirmDirection"
    assert send(here, "resolve", token="x", direction=direction, confirm=True)["error"] == "stale"
    assert server.saved[ADA] == original and times(here) == [5400]
    answer = _take(here, decision, direction)
    assert answer["state"] == "downloaded" and answer.get("merged"), answer
    assert not decision.get("syncedAt") and answer["syncedAt"] == send(here, "status")["syncedAt"]
    before = Path(answer["backup"])
    assert before.is_file() and before.stat().st_size > 0
    local = json.loads(secure_session.load_session(before.with_suffix(".profile.dpapi")))
    assert "transfer" in local and "portable" in local
    cloud = json.loads(secure_session.load_session(before.with_suffix(".cloud.dpapi")))
    assert cloud["body"] == original["body"] and cloud["revision"] == original["revision"]
    assert not {"access", "password", "seal", "key", "refresh"} & cloud.keys()
    assert _resolve(here, decision, direction)["error"] == "stale"
    assert server.saved[ADA]["revision"] == original["revision"] + 1
    assert sync(first)["state"] == "downloaded"
    expected_time = [1800, 5400]
    title = "동아시아사" if direction == "download" else "인문지리"
    new = pc("fresh")
    login(new)
    assert sync(new)["state"] == "downloaded"
    for dev in (here, first, new):
        assert times(dev) == expected_time
        assert [row["title"] for row in dev.store.timetable()] == [title]
        assert sync(dev)["state"] == "current"
    assert len(server.writes) == 2


def test_conflict_cancel_lock_expiry_and_late_click_never_apply(pc, server):
    _, here, choice = _overlap(pc)
    original = server.saved[ADA].copy()
    send(here, "cancelPreview", token=choice["token"])
    assert _resolve(here, choice, "upload")["error"] == "stale"
    second = sync(here)
    send(here, "cancelPreview", token=choice["token"])
    assert here.cloud.choice["token"] == second["token"]
    here.cloud.choice["expires"] = 0
    assert _resolve(here, second, "download")["error"] == "stale"
    choice = sync(here)
    here.cloud.clear_preview()
    assert _resolve(here, choice, "upload")["error"] == "stale"
    choice = sync(here)
    assert _resolve(here, choice, "other")["error"] == "stale"
    add(here, 42)
    assert _resolve(here, choice, "download")["error"] == "stale"
    assert server.saved[ADA] == original and times(here) == [42, 5400]
    assert not list(here.folder.glob("recovery-*.calix"))


@pytest.mark.parametrize("direction", ["download", "upload"])
def test_another_device_wrote_while_dialog_open(pc, server, direction, monkeypatch):
    _, here, decision = _overlap(pc)
    latest = pc("another")
    login(latest)
    assert sync(latest)["state"] == "downloaded"
    add(latest, 10)
    assert sync(latest)["state"] == "uploaded"
    original = server.saved[ADA].copy()
    reply = _resolve(here, decision, direction)
    assert reply.get("error") == "stale" and not reply.get("retry")
    assert times(here) == [5400] and server.saved[ADA] == original
    new = sync(here)
    assert new["conflict"]["cloud"]["seconds"] == 1810 and new["token"] != decision["token"]
    # A local edit or remote commit while the final request is in flight
    # must block the chosen operation without automatic replay.
    import threading
    start, resume = threading.Event(), threading.Event()
    head = client.head

    def late_head(access):
        value = head(access)
        if access == here.cloud.account["access"]:
            start.set()
            assert resume.wait(10)
        return value

    with monkeypatch.context() as patch:
        patch.setattr(client, "head", late_head)
        try:
            assert here.dispatch("cloud.resolve", dict(token=new["token"], direction=direction,
                                 confirm=True))["state"] == "busy"
            assert start.wait(10)
            if direction == "upload":
                add(latest, 35)
                assert sync(latest)["state"] == "uploaded"
            else:
                add(here, 35)
            original = server.saved[ADA].copy()
        finally:
            resume.set()
        reply = send(here, "poll")
    assert reply.get("error") == "stale" and not reply.get("retry")
    assert times(here) == ([5400] if direction=="upload" else [35,5400])
    assert server.saved[ADA] == original


def test_choose_competing_setting_or_inventory_value(pc, server):
    a, b = pc("source"), pc("any")
    add(a, 601)
    set_goods(a,4,2,5)
    login(a)
    login(b)
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    left, right = {"calix-focus-title":"route-2"}, {"calix-focus-title":"route-3"}
    assert sync(a, left)["state"] == "uploaded"
    choice = sync(b, right)
    assert choice["conflict"]["reason"] == "settingsConflict"
    assert _take(b, choice, "download", right)["display"] == left
    assert sync(b, left)["state"] == "current"
    set_goods(a,1,2,5)
    set_goods(b,2,2,5)
    # The preceding merge can also have initialized the orchard on PC B.
    assert sync(a, left)["state"] in {"uploaded", "downloaded"}
    assert goods(a) == (1,2,5,8)
    assert _remote(a,server)["records"]["orchard_fusion"]["stock"] == {"seedling":1}
    choice = sync(b, left)
    assert choice["conflict"]["reason"] == "inventoryConflict"
    assert _take(b, choice, "upload", left)["state"] == "uploaded"
    assert sync(a, left)["state"] == "downloaded"
    assert goods(a) == goods(b) == (2,2,5,8)


def test_failure_writing_backup_blocks_replacement(pc, server, monkeypatch):
    _, here, choice = _overlap(pc)
    original, save = server.saved[ADA].copy(), secure_session.save_session
    def simulate_full_disk(path, *args, **kwargs):
        if str(path).endswith(".cloud.dpapi"):
            raise OSError("simulated")
        return save(path, *args, **kwargs)
    monkeypatch.setattr(secure_session, "save_session", simulate_full_disk)
    for direction in ("upload", "download"):
        result = _take(here, choice, direction)
        assert result["error"] == "local"
        assert times(here) == [5400] and server.saved[ADA] == original
        assert "syncedAt" not in result and "syncedAt" not in send(here, "status")
        choice = sync(here)


def _old_cloud(pc, server):
    origin = pc("old")
    add(origin, 825)
    login(origin)
    origin.cloud.key = client.new_key()
    origin.cloud.save()
    uid = origin.cloud.account["uid"]
    old = client.encrypt(snap.capture(origin.store,origin), origin.cloud.key, uid, 7)
    server.saved[ADA] = dict(revision=7,body=old,savedAt="2026-11-01")
    here = pc("current")
    login(here)
    return origin, here


def test_unreadable_legacy_requires_real_local_data_and_explicit_upload(pc, server):
    origin, here = _old_cloud(pc, server)
    original = server.saved[ADA].copy()
    result = sync(here)
    assert result["state"] == "unlinked" and "token" not in result
    assert send(here, "resolve", direction="upload", confirm=True)["error"] == "stale"
    assert send(here, "unlock", key="not-accepted")["error"] == "stale"
    add(here, 261)
    choice = sync(here)
    assert choice["conflict"]["cloud"] is None and choice["conflict"]["reason"] == "unlinked"
    assert _resolve(here, choice, "download")["error"] == "stale"
    assert not server.writes and server.saved[ADA] == original
    ack = _take(here, choice, "upload")
    assert ack["state"] == "uploaded" and ack["revision"] == 8
    previous = Path(ack["backup"]).with_suffix(".cloud.dpapi")
    assert json.loads(secure_session.load_session(previous))["body"] == original["body"]
    third = pc("fresh")
    login(third)
    assert sync(third)["state"] == "downloaded" and times(third) == [261]
    conflict = sync(origin)
    assert conflict["conflict"]["reason"] == "relinked" and times(origin) == [825]
    assert _take(origin, conflict, "download")["state"] == "downloaded"
    assert times(origin) == [261, 825] and sync(origin)["state"] == "current"
    assert sync(third)["state"] == "downloaded"
    assert times(third) == [261, 825]
    assert len(server.writes) == 2


def test_legacy_failed_new_upload_does_not_lock_out_original(pc, server):
    origin, here = _old_cloud(pc, server)
    add(here, 480)
    choice = sync(here)
    server.collision = True
    result = _take(here, choice, "upload")
    assert not result.get("retry") and result["error"] == "stale"
    assert not account_keys.load(origin.cloud.account)
    assert not server.writes
    server.collision = False
    assert sync(origin)["state"] == "uploaded" and times(origin) == [825]
    assert sync(here).get("merged")
    assert times(here) == [480,825] and len(server.writes) == 2


def test_legacy_first_write_can_resume_after_lost_reply_on_another_pc(pc, server, monkeypatch):
    _, here = _old_cloud(pc, server)
    add(here, 408)
    choice = sync(here)
    append = client.append

    def response_lost(*a, **kw):
        append(*a, **kw)
        raise client.CloudError("network")

    with monkeypatch.context() as m:
        m.setattr(client, "append", response_lost)
        assert _take(here, choice, "upload")["error"] == "network"
    assert len(server.writes) == 1 and not account_keys.load(here.cloud.account)
    elsewhere = pc("elsewhere")
    login(elsewhere)
    assert sync(elsewhere)["state"] == "downloaded"
    assert times(elsewhere) == [408] and sync(here)["state"] == "current"
    assert len(server.writes) == 1


def test_cached_token_upgrade_reauthenticates_only_once(pc, server):
    source = pc("migrated")
    add(source, 92)
    login(source)
    source.cloud.account.pop("seal")
    assert sync(source)["state"] == "verifySession" and not server.writes
    assert send(source, "connectAccount", password="wrong")["error"] == "verifyAccount"
    assert send(source, "connectAccount", password=PASS)["state"] == "connected"
    assert sync(source)["state"] == "uploaded"
    restart(source)
    assert sync(pc("migrated"))["state"] == "current"
    other = pc("new")
    login(other)
    assert sync(other)["state"] == "downloaded" and times(other) == [92]
    assert len(server.writes) == 1


def test_original_pc_reconnects_during_an_explicit_legacy_upload(pc, server, monkeypatch):
    origin, here = _old_cloud(pc, server)
    add(here, 1810)
    choice = sync(here)
    append = client.append

    def old_pc_reappears(*args, **kwargs):
        # A pre-update PC publishes its credential in the interval after the
        # last envelope check but before the server accepts the selected copy.
        account_keys.publish(origin.cloud.account, origin.cloud.key)
        return append(*args, **kwargs)

    with monkeypatch.context() as m:
        m.setattr(client, "append", old_pc_reappears)
        assert _take(here, choice, "upload")["state"] == "uploaded"
    third = pc("arriving-late")
    login(third)
    assert sync(third)["state"] == "downloaded" and times(third) == [1810]
    add(third, 202)
    assert sync(third)["state"] == "uploaded"
    assert sync(here)["state"] == "downloaded" and times(here) == [202, 1810]
    assert sync(origin)["conflict"]["reason"] == "relinked"
    assert times(origin) == [825]


def test_different_changes_to_one_note_show_choices_and_do_not_expose_text(pc, server):
    from learning_calendar import planner

    a, b = pc("offline-1"), pc("offline-2")
    def memo(dev, text, ident=None):
        item = dict(text=text, id=ident) if ident else dict(text=text)
        return dev.dispatch("planner.save", dict(
            kind="memo", item=item, rev=planner._rev(dev.store)))["changed"]

    ident = memo(a, "preliminary")
    login(a)
    login(b)
    assert sync(a)["state"] == "uploaded" and sync(b)["state"] == "downloaded"
    memo(a, "revised abroad", ident)
    memo(b, "local note", ident)
    assert sync(a)["state"] == "uploaded"
    choice = sync(b)
    assert choice["conflict"]["reason"] == "editConflict"
    assert "revised abroad" not in str(choice) and "local note" not in str(choice)
    assert _take(b, choice, "download")["state"] == "downloaded"
    assert [row["text"] for row in planner.export_records(b.store)["memo"]] == ["revised abroad"]
    assert sync(b)["state"] == "current"


@pytest.mark.parametrize("direction", ["download", "upload"])
def test_conflict_keeps_distinct_sessions_and_other_classes(pc, server, direction):
    first, here = pc("tue"), pc("fri")
    for dev, start, end, name, day, length in [
        (first, "09:00", "10:00", "동아시아사", 1, 1800),
        (here, "09:30", "10:30", "인문지리", 3, 5400),
    ]:
        dev.store.add_timetable(0, 2, start, end, title=name)
        dev.store.add_timetable(0, day, "14:00", "15:00", title=f"과목 {day}")
        add(dev, length)
        login(dev)
    assert sync(first)["state"] == "uploaded"
    decision = sync(here)
    assert decision["conflict"]["reason"] == "overlap"
    reply = _resolve(here, decision, direction)
    if reply["state"] == "download":
        reply = send(here, "apply", token=reply["token"], display={})
    assert not reply.get("error"), reply
    assert times(here) == [1800, 5400]
    assert sync(first)["state"] == "downloaded"
    winner = "동아시아사" if direction=="download" else "인문지리"
    for dev in first, here:
        assert {r["title"] for r in dev.store.timetable()} == {winner, "과목 1", "과목 3"}
        assert times(dev) == [1800, 5400]
        assert sync(dev)["state"] == "current"


def test_missing_study_history_is_not_a_delete_on_either_pc(pc, server):
    a,b = pc("first"),pc("second")
    for dev in (a,b):
        login(dev)
    add(a, 1500)
    add(a, 3600)
    a.store.set_meta("focus_stage","4")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    # A partial/older client has only some of the old sessions and a new one.
    with b.store.db as db:
        db.execute("DELETE FROM focus_sessions WHERE seconds=3600")
    b.store.set_meta("focus_stage","0")
    add(b, 1200)
    done = sync(b)
    assert not done.get("error"), done
    assert times(b)==[1200,1500,3600]
    assert sync(a)["state"] == "downloaded"
    for dev in a,b:
        assert times(dev)==[1200,1500,3600]
        assert dev.focus.rewards()["earnedTier"] == 4
        assert sync(dev)["state"]=="current"


@pytest.mark.parametrize("direction", ["upload","download"])
def test_choose_only_conflicting_setting_merge_other_fields(pc, server, direction):
    a,b=pc("room"),pc("lab")
    login(a)
    login(b)
    add(a,600)
    assert sync(a)["state"]=="uploaded"
    assert sync(b)["state"]=="downloaded"
    left = {"calix-focus-title":"route-2","calix-focus-frame":"mint"}
    right = {"calix-focus-title":"route-3","calix-focus-nameplate":"garden"}
    add(a,1200)
    add(b,2400)
    assert sync(a,left)["state"]=="uploaded"
    choice=sync(b,right)
    assert choice["conflict"]["reason"] == "settingsConflict"
    result=_resolve(b,choice,direction,right)
    if result["state"]=="download":
        result=send(b,"apply",token=result["token"],display=right)
    assert not result.get("error"),result
    assert times(b) == [600,1200,2400]
    expected = {**left,**right,"calix-focus-title": (left if direction=="download" else right)["calix-focus-title"]}
    assert result["display"]==expected
    assert sync(a,left)["display"]==expected
    for dev in a,b:
        assert times(dev)==[600,1200,2400]
        assert sync(dev,expected)["state"]=="current"


def _memo(dev, text, ident=None):
    from learning_calendar import planner
    item = dict(text=text, id=ident) if ident else dict(text=text)
    return dev.dispatch("planner.save", dict(kind="memo", item=item, rev=planner._rev(dev.store)))["changed"]


def _memo_texts(dev):
    from learning_calendar import planner
    return {r["text"] for r in planner.export_records(dev.store)["memo"]}


def _delete_memo(dev, ident):
    from learning_calendar import planner
    dev.dispatch("planner.delete", dict(kind="memo", id=ident, rev=planner._rev(dev.store)))


@pytest.mark.parametrize("older_published", [False, True])
def test_timeline_survives_sync_with_an_aggregate_only_client(pc, server, older_published):
    a, b = pc("planner"), pc("laptop")
    login(a)
    login(b)
    add(a, 1800)
    with a.store.db as db:
        db.execute("INSERT INTO focus_intervals SELECT id,27000,28800 FROM focus_sessions")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    with b.store.db as db:
        db.execute("DELETE FROM focus_intervals")
        db.execute("UPDATE focus_sessions SET seconds=2100")
    add(b, 300)
    if older_published:
        rev = server.saved[ADA]["revision"]
        raw = snap.capture(b.store, b, {}, records_only=True)
        body = client.encrypt(raw, b.cloud.key, b.cloud.account["uid"], rev + 1)
        client.append(b.cloud.account["access"], rev, body)
        assert sync(a).get("merged")
        assert sync(b)["state"] == "downloaded"
    else:
        assert sync(b).get("merged")
        assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        assert times(dev) == [300, 2100]
        assert dev.dispatch("planner.read", {"day": "2026-11-01"})["focusIntervals"] == [
            {"start": 27000, "end": 28800, "title": ""}]
        assert sync(dev)["state"] == "current"


@pytest.mark.parametrize("last_writer", ["pc", "cloud"])
def test_omitted_records_union_but_explicit_deletes_propagate(pc, server, last_writer):
    a, b = pc("desktop"), pc("laptop")
    login(a)
    login(b)
    ident = _memo(a, "공통 메모")
    event = a.dispatch("event.add", dict(title="기존 일정", type_id=1))
    a.store.add_timetable(0, 1, "09:00", "09:50", title="보존할 수업")
    add(a, 1500)
    add(a, 2400)
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"

    def check(dev, expected):
        assert ("공통 메모" in _memo_texts(dev)) == expected
        assert bool(dev.store.db.execute("SELECT 1 FROM events WHERE key=? AND active=1",(event,)).fetchone()) == expected
        assert bool(dev.store.timetable()) == expected
        assert times(dev) == [1500, 2400, 2700]

    # Simulate a partially restored snapshot or an older client with no receipts.
    with b.store.db as db:
        db.execute("DELETE FROM planner_items WHERE id=?", (ident,))
        db.execute("UPDATE events SET active=0 WHERE key=?", (event,))
        db.execute("DELETE FROM timetable")
        db.execute("UPDATE focus_sessions SET seconds=5 WHERE seconds=1500")
        db.execute("DELETE FROM focus_sessions WHERE seconds=2400")
    add(b, 2700)
    _memo(b,"오프라인")
    if last_writer == "cloud":
        # Simulate a Beta 2 PC that published the incomplete snapshot first.
        baseline = server.saved[ADA]
        raw = snap.capture(b.store, b, {}, records_only=True)
        rev = baseline["revision"]
        who = b.cloud.account["uid"]
        client.append(b.cloud.account["access"], rev, client.encrypt(raw,b.cloud.key,who,rev+1))
        assert sync(a).get("merged")
        assert sync(b)["state"] == "downloaded"
    else:
        assert sync(b).get("merged")
        assert sync(a)["state"] == "downloaded"
    for dev in a,b:
        check(dev,True)
        assert sync(dev)["state"] == "current"

    _delete_memo(b, ident)
    b.dispatch("event.delete", {"key":event})
    b.dispatch("timetable.delete", {"id":b.store.timetable()[0]["id"]})
    _memo(a,"최근 메모")
    assert sync(b)["state"]=="uploaded"
    ack=sync(a)
    assert ack.get("merged"),ack
    assert sync(b)["state"]=="downloaded"
    for dev in a,b:
        check(dev,False)
        assert _memo_texts(dev) == {"오프라인","최근 메모"}
        assert sync(dev)["state"]=="current"
    marks = _remote(a,server)["records"]["transfer"]["removed"]
    assert len(marks)==3 and all(ident not in v and event not in v and "공통 메모" not in v for v in marks)


@pytest.mark.parametrize("first", ["erase", "update"])
def test_deletion_never_beats_concurrent_memo_edit(pc,server,first):
    a,b=pc("desk"),pc("train")
    for dev in (a,b):
        login(dev)
    ident = _memo(a,"초안")
    add(a,1500)
    assert sync(a)["state"]=="uploaded"
    assert sync(b)["state"]=="downloaded"
    _delete_memo(a, ident)
    _memo(b,"수정본",ident)
    left, right=(a,b) if first=="erase" else (b,a)
    assert sync(left)["state"]=="uploaded"
    result=sync(right)
    assert not result.get("error") and result["state"]!="conflict",result
    sync(left)
    for dev in (a,b):
        assert _memo_texts(dev)=={"수정본"}
        assert sync(dev)["state"]=="current"
    assert not _remote(a,server)["records"]["transfer"].get("removed")


def test_old_device_wearing_its_current_form_cannot_pin_newer_fruit(pc,server,monkeypatch):
    from learning_calendar import focus
    monkeypatch.setattr(focus,"randbelow",lambda _:1)
    a,b=pc("tomato"),pc("banana")
    login(a)
    login(b)
    a.store.set_meta("focus_growth_baseline","[0,0,2200]")
    assert a.focus.rewards()["tier"]==0
    assert sync(a)["state"]=="uploaded"
    assert sync(b)["state"]=="downloaded"
    a.focus.set_pet_appearance("0")
    assert b.focus.feed()["tier"]==1
    assert sync(a)["state"]=="uploaded"
    assert sync(b)["state"]=="uploaded"
    assert sync(a)["state"]=="downloaded"
    for dev in (a,b):
        assert dev.focus.rewards()["tier"]==1
        assert dev.focus.rewards()["appearance"] is None
        assert sync(dev)["state"]=="current"
    b.focus.set_pet_appearance("0")
    assert sync(b)["state"]=="uploaded"
    assert sync(a)["state"]=="downloaded"
    assert a.focus.rewards()["appearance"]=="0"


def test_concurrent_edition_prefers_only_the_selected_field(pc, server):
    first, second = pc("left"),pc("right")
    login(first)
    login(second)
    event = first.dispatch("event.add",dict(title="기본", type_id=1))
    assert sync(first)["state"]=="uploaded"
    assert sync(second)["state"]=="downloaded"
    first.dispatch("event.save",dict(key=event,title="첫째",note="유지할 메모"))
    second.dispatch("event.save",dict(key=event,title="둘째"))
    add(second, 720)
    assert sync(first)["state"]=="uploaded"
    decision=sync(second)
    assert decision["conflict"]["reason"]=="editConflict"
    assert _take(second,decision,"upload").get("merged")
    assert sync(first)["state"]=="downloaded"
    for dev in first,second:
        assert dev.event(event).title=="둘째"
        assert dev.event(event).note=="유지할 메모"
        assert times(dev)==[720]
        assert sync(dev)["state"]=="current"

def test_delayed_third_pc_cannot_revive_a_deleted_record(pc, server):
    a, b, c = [pc(name) for name in ("home", "library", "university")]
    for dev in (a, b, c):
        login(dev)
    dead = _memo(a, "삭제할 메모")
    kept = _memo(a, "남겨둘 메모")
    key = a.dispatch("event.add", dict(title="중간고사", type_id=1))
    add(a, 601)
    assert sync(a)["state"] == "uploaded"
    for dev in (b, c):
        assert sync(dev)["state"] == "downloaded"

    _delete_memo(b, dead)
    b.dispatch("event.delete", {"key": key})
    _memo(b, "도서관")
    assert sync(b)["state"] == "uploaded"
    # A local DB gap is not evidence of a user delete.
    with a.store.db as db:
        db.execute("DELETE FROM planner_items WHERE id=?", (kept,))
    add(a, 602)
    assert sync(a).get("merged")
    restart(c)
    c = pc("university")
    _memo(c, "교내")
    add(c, 603)
    assert sync(c).get("merged")
    for dev in (a, b, c):
        assert sync(dev)["state"] in ("current", "downloaded")
        assert _memo_texts(dev) == {"남겨둘 메모", "도서관", "교내"}
        assert not any(r["key"] == key for r in snap.capture(dev.store)["records"]["schedule"]["events"])
        assert times(dev) == [601, 602, 603]
        assert sync(dev)["state"] == "current"
    assert len(server.writes) == 4


def test_partial_progress_does_not_replace_earned_unlocks(pc, server):
    from learning_calendar import assistant_bond, home_memories, anki_rewards
    a, b = pc("earned"), pc("partial")
    for dev in (a, b):
        login(dev)
    add(a, 1800)
    bond = dict(points=85, day="2026-11-01", used=["gift"])
    a.store.set_meta(assistant_bond.KEY, json.dumps(dict(study_day="", companions={"clone": bond})))
    page = dict(home_memories._empty(), earned=["pencil", "cup"], seen=["cup"])
    a.store.set_meta(home_memories.KEY, json.dumps({"clone": page}))
    ledger = {"2026-11-01": {"1001": 5}}
    a.store.set_meta(anki_rewards.KEY, json.dumps(ledger))
    a.store.set_meta("focus_grape", "1")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    b.store.set_meta(assistant_bond.KEY, json.dumps(dict(study_day="", companions={})))
    b.store.set_meta(home_memories.KEY, json.dumps({"clone":home_memories._empty()}))
    b.store.set_meta(anki_rewards.KEY, "{}")
    b.store.set_meta("focus_grape", "")
    _memo(b, "동시에 쓴 메모")
    result = sync(b)
    assert result.get("merged"), result
    assert sync(a)["state"] == "downloaded"
    for dev in (a, b):
        assert _memo_texts(dev) == {"동시에 쓴 메모"}
        assert assistant_bond.read_bonds(dev.store)["companions"]["clone"] == bond
        assert home_memories.read(dev.store)["clone"]["earned"] == page["earned"]
        assert home_memories.read(dev.store)["clone"]["seen"] == page["seen"]
        assert anki_rewards.read(dev.store) == ledger
        assert dev.focus.rewards()["grape"]
        assert sync(dev)["state"] == "current"


def test_reusing_a_timetable_slot_is_not_a_second_delete(pc,server):
    a, b = pc("weekday"), pc("weekend")
    for dev in (a, b):
        login(dev)
    a.store.add_timetable(0, 1, "13:00", "13:50", title="언어학")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    a.dispatch("timetable.delete", {"id": a.store.timetable()[0]["id"]})
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    b.store.add_timetable(0, 1, "13:00", "13:50", title="통사론")
    add(a, 600)
    assert sync(b)["state"] in {"uploaded", "downloaded"}
    assert [r["title"] for r in _remote(b,server)["records"]["schedule"]["timetable"]] == ["통사론"]
    assert sync(a).get("merged")
    assert sync(b)["state"] == "downloaded"
    for dev in (a, b):
        assert [r["title"] for r in dev.store.timetable()] == ["통사론"]
        assert sync(dev)["state"] == "current"

def test_different_class_on_new_pc_is_not_deleted_by_slot(pc, server):
    old, new = pc("past"), pc("fresh")
    for dev in (old, new):
        login(dev)
    old.store.add_timetable(0, 2, "09:00", "10:00", title="수강 취소")
    assert sync(old)["state"] == "uploaded"
    old.dispatch("timetable.delete", {"id": old.store.timetable()[0]["id"]})
    assert sync(old)["state"] == "uploaded"
    new.store.add_timetable(0, 2, "09:00", "10:00", title="다른 강좌")
    assert not sync(new).get("error")
    assert not sync(old).get("error")
    for dev in (old, new):
        assert [r["title"] for r in dev.store.timetable()] == ["다른 강좌"]
        assert sync(dev)["state"] == "current"

@pytest.mark.parametrize("deleted_first", [True, False])
def test_book_deleted_while_second_pc_saves_new_quote(pc, server, deleted_first):
    from learning_calendar import planner

    def save(dev, kind, **item):
        return dev.dispatch("planner.save", dict(kind=kind, item=item, rev=planner._rev(dev.store)))["changed"]

    a, b = pc("writer"), pc("reader")
    for dev in (a, b):
        login(dev)
    book = save(a, "book", state="reading", title="소설")
    save(a, "quote", book=book, text="기존 구절")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    a.dispatch("planner.delete", dict(kind="book", id=book, rev=planner._rev(a.store)))
    save(b, "quote", book=book, text="새 구절")
    add(a, 120)
    add(b, 720)
    first, second = (a, b) if deleted_first else (b, a)
    assert not sync(first).get("error")
    reply = sync(second)
    assert not reply.get("error"), reply
    for dev in (first, second):
        assert not sync(dev).get("error")
        data = planner.export_records(dev.store)
        assert [r["text"] for r in data["quote"]] == ["새 구절"]
        assert [r["id"] for r in data["book"]] == [book]
        assert times(dev) == [120, 720]
        assert sync(dev)["state"] == "current"


@pytest.mark.parametrize("missing", ["courses", "fusion", "home", "home_while_spent"])
def test_incomplete_store_is_not_a_purchase_or_a_course_reset(pc, server, missing):
    from learning_calendar import assistant_home, home_fusion

    a, b = pc("stock-a"), pc("stock-b")
    for device in (a, b):
        login(device)
    set_goods(a, 5, 4, 12, 8)
    add(a, 601)
    a.focus.add_subject("History")
    a.focus.add_task("Notes")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    assert goods(b) == (5, 4, 12, 8)
    rows = ["focus_subjects", "focus_tasks"] if missing == "courses" else [home_fusion.KEY]
    if missing.startswith("home"):
        rows.extend((assistant_home.KEY, assistant_home.NAMES_KEY, assistant_home.CHEST_POINTS_KEY))
    with b.store.db as db:
        db.executemany("DELETE FROM meta WHERE key=?", [(k,) for k in rows])
    expected = (5, 4, 12, 8)
    if missing == "home_while_spent":
        expected = (3, 2, 12, 6)
        set_goods(a, *expected)
        assert sync(a)["state"] == "uploaded"
    add(b, 602)
    assert sync(b)["state"] in ("uploaded", "downloaded")
    assert sync(a)["state"] in ("downloaded", "current")
    assert goods(a) == goods(b) == expected
    assert a.focus.subjects() == b.focus.subjects() == ["History"]
    assert a.focus.tasks() == b.focus.tasks() == ["Notes"]
    assert times(b) == times(a) == [601, 602]
    assert sync(a)["state"] == sync(b)["state"] == "current"


@pytest.mark.parametrize("order", [(4, 1, 3, 2, 0), (0, 1, 2, 3, 4), (2, 1, 4, 0, 3)])
def test_five_devices_converge_after_offline_additions_deletes_and_omissions(pc, server, order):
    devices = [pc(f"test{n}") for n in range(len(order))]
    first = devices[0]
    for device in devices:
        login(device)
    ids = [_memo(first, f"base{n}") for n in range(10)]
    events = [first.dispatch("event.add", dict(title=f"Class-{n}", type_id=1)) for n in range(10)]
    add(first, 1199)
    first.focus.rewards()
    assert sync(first)["state"] == "uploaded"
    for device in devices[1:]:
        assert sync(device)["state"] == "downloaded"

    for n, device in enumerate(devices):
        add(device, 300 + n)
        _memo(device, f"text{n}")
        _delete_memo(device, ids[n])
        device.dispatch("event.delete", {"key": events[n]})
        # Simulate missing records in addition to the user's actual deletions.
        with device.store.db as db:
            db.execute("DELETE FROM planner_items WHERE id=?", (ids[5 + n],))
            db.execute("UPDATE events SET active=0 WHERE key=?", (events[5 + n],))
        device.store.add_timetable(0, n, "09:00", "09:50", title=f"course{n}")
    for n in order:
        assert sync(devices[n])["state"] in ("uploaded", "downloaded")
    expected = {f"base{n + 5}" for n in range(5)} | {f"text{n}" for n in range(5)}
    for n in reversed(order):
        device = devices[n]
        assert sync(device)["state"] in ("downloaded", "current")
        assert _memo_texts(device) == expected
        assert times(device) == [300, 301, 302, 303, 304, 1199]
        schedule = snap.capture(device.store)["records"]["schedule"]
        assert {row["key"] for row in schedule["events"]} == set(events[5:])
        assert {row["title"] for row in device.store.timetable()} == {f"course{i}" for i in range(5)}
        assert sync(device)["state"] == "current"
    assert len(server.writes) == 6


def test_account_import_does_not_import_deletions(pc, server):
    a, b = seeds(pc)
    for device in (a, b):
        device.store.add_timetable(0, 0, "12:00", "13:00", title="old")
    b.dispatch("timetable.delete", {"id": b.store.timetable()[0]["id"]})
    assert sync(a)["state"] == sync(b)["state"] == "uploaded"
    preview = import_from(a)
    assert preview["state"] == "importPreview"
    applied = send(a, "apply", token=preview["token"], confirmImport=True)
    assert applied["state"] == "download"
    assert send(a, "apply", token=applied["token"])["state"] == "downloaded"
    assert a.store.timetable()
    assert not _remote(a, server)["records"]["transfer"].get("removed")
    assert _remote(b, server, BEE)["records"]["transfer"]["removed"]


def test_delete_receipts_obey_consent_and_validate_scope(pc, server):
    from learning_calendar import cloud_deletions as tomb

    a = pc("health", health=False)
    login(a)
    with a.store.db as db:
        tomb.record(db, "planner.day", "2026-12-01")
        tomb.record(db, "planner.habit", "a" * 32)
        tomb.record(db, "planner.medicine", "b" * 32)
    _delete_memo(a, _memo(a, "Text"))
    assert sync(a)["state"] == "uploaded"
    remote = _remote(a, server)
    records = remote["records"]["transfer"]["removed"]
    assert len(records) == 1 and records[0].startswith("planner.memo:")
    for bad in [tomb.token("planner.day", "2026-12-01"), "secret", tomb.token("focus_sessions", "x"), records[0]]:
        records.append(bad)
        with pytest.raises(client.CloudError):
            snap.validated(remote, a.store, a)
        records.pop()


@pytest.mark.parametrize("reset_first", [True, False])
def test_legacy_pet_restore_then_manual_pin_and_concurrent_reset(pc, server, reset_first):
    a, b, c = pc("legacy"), pc("remote"), pc("offline")
    for dev in a, b, c:
        login(dev)
    a.store.set_meta("focus_stage", "1")
    a.store.set_meta("focus_pet_appearance", "0")
    a.store.set_meta("focus_growth_baseline", "[0,0,3400]")
    _memo(a, "original")
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    for dev in a, b:
        state = dev.focus.rewards()
        assert (state["appearance"], state["tier"], state["growth"]) == (None, 1, 34)
    b.focus.set_pet_appearance("0")
    assert sync(b)["state"] == "uploaded"
    for dev in a, c:
        assert sync(dev)["state"] == "downloaded"
        assert dev.focus.rewards()["appearance"] == "0"
    # The other PC adds a memo while still showing a pinned tomato.
    a.focus.set_pet_appearance(None)
    _memo(b, "other device")
    pair = (a, b) if reset_first else (b, a)
    for dev in (*pair, *reversed(pair), c):
        assert sync(dev)["state"] in {"uploaded", "downloaded", "current"}
    for dev in a, b, c:
        assert _memo_texts(dev) == {"original", "other device"}
        assert dev.focus.rewards()["tier"] == 1
        assert dev.focus.rewards()["appearance"] is None
        assert sync(dev)["state"] == "current"
