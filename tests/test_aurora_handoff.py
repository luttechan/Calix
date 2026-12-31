"""Real migration with disposable records. HKCU and the removal job are test doubles."""
from pathlib import Path
import os
import json

import pytest
from test_preview_upgrade import EngineAPI, hashes, pair, seed, seconds, upgrade
from test_preview_transfer import CONFIRMED, prepare
import engine_windows_handoff as handoff
from learning_calendar import home_weather, planner
from learning_calendar import cloud_snapshot


class Reg(dict):
    def read(self, path, name=""):
        return self.get((path, name))

    def write(self, path, name, value):
        old = self.read(path, name)
        self[path, name] = value
        return old != value

    def forget(self, path, name=None):
        for key in list(self):
            if key[0] == path and (name is None or key[1] == name):
                del self[key]


def install(local):
    r = Reg()
    old = local / "Calix"
    old.mkdir(exist_ok=True, parents=True)
    root = local / "Programs" / handoff.PRODUCT
    root.mkdir(parents=True)
    for name in ("Calix.exe", "calix-engine.exe", handoff.READER):
        (root / name).write_bytes(b"test")
    (root / "aurora-preview.id").write_text(handoff.APP_ID, encoding="ascii")
    for key, folder, display, version in [(handoff.CURRENT, root, handoff.PRODUCT, handoff.VERSION),
                                          (handoff.OLD, old, "Calix (1.10.7)", "1.10.7")]:
        for name, val in {"InstallLocation": f'"{folder}"', "Publisher": "Lutein Studio",
                          "DisplayName": display, "DisplayVersion": version,
                          "UninstallString": f'"{folder / "uninstall.exe"}"'}.items():
            r.write(key, name, val)
    r.write(handoff.CURRENT, "AppId", handoff.APP_ID)
    return r, root


def test_upgrade_preserves_beta_pins_but_requires_a_registered_release(tmp_path):
    reg, old = install(tmp_path)
    folder = old.with_name(handoff.BETA_FOLDER)
    old.rename(folder)
    exe = folder / "calix-engine.exe"
    assert handoff.installed(reg, tmp_path, exe) is None
    reg.write(handoff.CURRENT, "InstallLocation", f'"{folder}"')
    assert handoff.installed(reg, tmp_path, exe) == folder
    reg.write(handoff.CURRENT, "DisplayVersion", "2.0.0-beta.6")
    assert handoff.installed(reg, tmp_path, exe) is None
    reg.write(handoff.CURRENT, "DisplayVersion", handoff.VERSION)
    other = folder.with_name("unregistered")
    folder.rename(other)
    reg.write(handoff.CURRENT, "InstallLocation", f'"{other}"')
    assert handoff.installed(reg, tmp_path, other / "calix-engine.exe") is None


def test_interpreter_repair_uses_both_registered_identities_without_touching_userchoice(pair):
    r, root = install(pair[-1])
    own = handoff.CLASSES + "\\" + handoff.APPLICATION
    md = handoff.CLASSES + r"\Calix.Interpreter.MD"
    current = own + r"\shell\open\command"
    choice = r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.md\UserChoice"
    r.write(choice, "ProgId", handoff.APPLICATION)
    r.write(choice, "Hash", "untouched")
    r.write(current, "", '"missing 1.x" "%1"')
    r.write(handoff.CLASSES + r"\.markdown", "", "Another.Editor")
    assert handoff.register_reader(r, root)
    assert not handoff.register_reader(r, root)
    for key in (own, md):
        assert r.read(key + r"\DefaultIcon") == f'"{root / handoff.READER}",0'
        assert r.read(key + r"\shell\open\command") == f'"{root / handoff.READER}" "%1"'
    assert r.read(choice, "ProgId") == handoff.APPLICATION and r.read(choice, "Hash") == "untouched"
    assert r.read(handoff.CLASSES + r"\.md") == "Calix.Interpreter.MD"
    assert r.read(handoff.CLASSES + r"\.markdown") == "Another.Editor"
    assert r.read(handoff.CLASSES + r"\.pdf") is None
    r.write(current, "", "1.x")
    assert handoff.register_reader(r, root) and "2.0" in r.read(current)


def test_only_registered_current_user_install_and_no_companion(pair):
    local = pair[-1]
    r, root = install(local)
    exe = root / "calix-engine.exe"
    assert handoff.installed(r, local, exe) == root
    assert handoff.installed(r, local, root.parent / "Calix Companion" / exe.name) is None
    r.write(handoff.CURRENT, "AppId", handoff.APP_ID + ".qa")
    assert not handoff.installed(r, local, exe)
    assert handoff.legacy_identity(r)
    r.write(handoff.OLD, "DisplayName", "Calix Companion")
    assert not handoff.legacy_identity(r)
    r.write(handoff.OLD, "DisplayName", "Calix")
    for version in ["2.0.0-beta.5", "Calix", "1.", "1.1.1/branch"]:
        r.write(handoff.OLD, "DisplayVersion", version)
        assert not handoff.legacy_identity(r)


def test_skip_or_stale_receipt_preserves_original_and_rechecks_old_fresh_profile(pair):
    old, base, prev, local = pair
    seed(old, 7701)
    seed(base, 77)
    (prev / "profile-v2").write_bytes(b"fresh")
    original = hashes(old)
    r, root = install(local)
    api = EngineAPI(base)
    try:
        assert api.bootstrap()["legacyImport"]["offer"]
        assert seconds(api) == [77]
        api.dispatch("legacy.later", {})
        assert handoff.apply(api.upgrade, r, root, notify=lambda:None,
                             cleanup=lambda *_:pytest.fail("early cleanup")) == "deferred"
        assert hashes(old) == original and handoff.legacy_identity(r)
    finally:
        api.close()


@pytest.mark.skipif(os.name != "nt", reason="Windows transfer")
def test_receipt_needed_after_restart_and_rollback_on_busy_or_corruption(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old, 2345)
    seed(base, 123)
    before = hashes(old)
    reg, root = install(local)
    api = EngineAPI(base)
    try:
        assert prepare(api)["state"] == "verified"
        assert not api.upgrade.handoff_proof()
        # Original records stay locked between verification and activation.
        assert {p.relative_to(old) for p in old.rglob("*") if p.is_file()} == set(before)
        assert api.dispatch("legacy.switch", CONFIRMED)["state"] == "restart"
    finally:
        api.close()
    kind, ident = upgrade._choice(prev)
    target = prev / "imports" / ident
    backup = target / upgrade.RECOVERY
    monkeypatch.setenv("APPDATA", str(target / "Roaming"))
    restored = EngineAPI(target / "Roaming" / upgrade.DATA)
    try:
        assert seconds(restored) == [2345]
        up = restored.upgrade
        assert up.handoff_proof() == kind + ":" + ident
        assert hashes(backup / "Roaming" / upgrade.DATA) == before
        pending = target / upgrade.PENDING
        pending.write_text(ident)
        assert not up.handoff_proof()
        pending.unlink()
        original = backup / "Roaming" / upgrade.DATA / "learning.db"
        b = original.read_bytes()
        original.write_bytes(b[:-1])
        assert not up.handoff_proof()
        original.write_bytes(b)
        (old / "new-file.txt").write_text("record")
        assert not up.handoff_proof()
        (old / "new-file.txt").unlink()
        called = []
        program = handoff.legacy_identity(reg)[1] / "calix-engine.exe"
        program.write_bytes(b"1.x")
        def clean(registry, directory, state):
            called.append((directory, state))
            if len(called) == 1:
                return False
            program.unlink()
            return True
        def trigger():
            return handoff.apply(up, reg, root, notify=lambda:None, cleanup=clean)
        assert trigger() == "pending" and handoff.legacy_identity(reg)
        assert trigger() == "retired" and not handoff.legacy_identity(reg)
        assert trigger() == "ready"
        assert called == [(root, kind + ":" + ident)] * 2
        assert seconds(restored) == [2345] and hashes(backup / "Roaming" / upgrade.DATA) == before
    finally:
        restored.close()


def test_power_loss_between_file_removal_and_registry_cleanup(pair):
    _, base, _, local = pair
    reg, root = install(local)
    api = EngineAPI(base)
    try:
        def interrupted(*_):
            raise OSError("aborted before returning")
        with pytest.raises(OSError):
            handoff.apply(api.upgrade, reg, root, notify=lambda: None, cleanup=interrupted)
        assert handoff.legacy_identity(reg) and reg.read(handoff.CURRENT, "RetiringLegacy")
        assert handoff.apply(api.upgrade, reg, root, notify=lambda: None,
                             cleanup=lambda *_: pytest.fail("already removed")) == "retired"
        assert not handoff.legacy_identity(reg) and not reg.read(handoff.CURRENT, "RetiringLegacy")
    finally:
        api.close()


def test_no_previous_data_and_registration_changed_during_cleanup(pair):
    _, base, _, local = pair
    r, root = install(local)
    api = EngineAPI(base)
    try:
        assert api.upgrade.handoff_proof() == "empty"
        old = handoff.legacy_identity(r)
        r.write(handoff.OLD,"DisplayVersion","2.0.0")
        assert not handoff.finish_registration(r,old)
        assert r.read(handoff.OLD,"DisplayVersion")=="2.0.0"
    finally:
        api.close()


def test_local_weather_stays_out_of_snapshot_and_does_not_persist_gps(pair):
    _, base, _, _ = pair
    api = EngineAPI(base)
    try:
        context = planner.context(api.store)
        def save(option):
            return api.dispatch("weather.save",dict(context=context,setting=option))
        def read():
            return api.dispatch("weather.read",dict(context=context))
        assert read() is None
        city = dict(mode="city", name="부산광역시 수영구", lat=35.1, lon=129.1)
        assert save(city) and read()==city
        with pytest.raises(ValueError):
            api.dispatch("weather.save",dict(context="wrong",setting=None))
        for invalid in (False,{}, {"mode":"device","lat":35.13456},dict(city,lat=34.123),
                        dict(city,lon=181),dict(city,name="\n"),dict(city,lat=True)):
            with pytest.raises(ValueError):
                save(invalid)
        assert read() == city
        payload = json.dumps(cloud_snapshot.capture(api.store, api, records_only=True), ensure_ascii=False)
        assert home_weather.KEY not in payload and city["name"] not in payload
        assert save(dict(mode="device"))
        assert json.loads(api.store.get_meta(home_weather.KEY)) == {"mode":"device"}
        assert save(None) and read() is None
    finally:
        api.close()
