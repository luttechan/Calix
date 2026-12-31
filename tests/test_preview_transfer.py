"""Windows-only: migration of disposable 1.x fixtures. No live profiles."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import time

import pytest

from test_preview_upgrade import EngineAPI, hashes, pair, seed, seconds, upgrade

pytestmark = pytest.mark.skipif(os.name != "nt", reason="2.0 Windows profile")
CONFIRMED = {"transfer": True, "confirm": True}


def prepare(api, password=""):
    result = api.dispatch("legacy.begin", {"transfer": True, "password": password})
    until = time.monotonic() + 60
    while result["state"] in ("copying", "checking", "sealing"):
        assert time.monotonic() < until
        time.sleep(.02)
        result = api.dispatch("legacy.poll", {})
    return result


def test_move_first(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old, 9280)
    seed(base, 917)
    before = hashes(old)
    api = EngineAPI(base)
    try:
        info = api.bootstrap()["legacyImport"]
        assert info["offer"] and info["transferable"]
        ready = prepare(api)
        assert ready["state"] == "verified", ready
        assert not (prev / "profile-v2").exists()
        assert all((old / file).exists() for file in before)
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state": "restart"}
    finally:
        api.close()
    assert hashes(old) == {}
    kind, ident = upgrade._choice(prev)
    assert kind == "copy"
    dest = prev / "imports" / ident
    assert hashes(dest / upgrade.RECOVERY / "Roaming" / upgrade.DATA) == before
    monkeypatch.setenv("APPDATA", str(dest / "Roaming"))
    restored = EngineAPI(dest / "Roaming" / upgrade.DATA)
    try:
        assert seconds(restored) == [9280]
        assert restored.settings["nickname"] == "테스트"
        info = restored.bootstrap()["legacyImport"]
        assert not info["offer"] and not info["cleanupPending"] and info["recovery"]
    finally:
        restored.close()


@pytest.mark.parametrize("pin,mode", [("4196", "pin4"), ("735420", "pin6"), ("sample-password-022", "password")])
def test_locked_transfer_all_accounts_and_tools(pair, monkeypatch, pin, mode):
    old, base, prev, local = pair
    seed(old, 5880, "separate-account-pass123")
    profile = Path("account-profiles") / ("c" * 64)
    seed(old / profile, 2780, pin, mode)
    (old / profile / "account-owner").write_text(profile.name)
    (old / "account-active").write_text(profile.name)
    (old / profile / "covers").mkdir()
    (old / profile / "covers/논문 표지.jpg").write_bytes(b"photo sample 1")
    (old / profile / "planner-files").mkdir()
    (old / profile / "planner-files/12월 28일.png").write_bytes(b"photo sample 2")
    sessions = ["calix-cloud.dpapi", "account-switch.dpapi", "canvas_session.dpapi"]
    for name in sessions:
        (old / name).write_bytes(b"ignored session")
    cache = old / "cache"
    cache.mkdir()
    (cache / "ignored.dat").write_bytes(b"do not move")
    source = hashes(old)
    original = {}
    for suffix in (Path(), profile):
        for name, dest, leaf in upgrade.TOOLS:
            directory = local / name / suffix / leaf
            directory.mkdir(parents=True)
            path = directory / "fixture.json"
            path.write_text('{"name":"test0"}')
            (directory / "lock").write_text("IPC")
            original[path] = Path("WebView") / dest / suffix / leaf / path.name
    api = EngineAPI(base)
    try:
        assert api.bootstrap()["legacyImport"]["credential"] == mode
        assert prepare(api, "4567")["state"] == "error"
        assert hashes(old) == source and not (prev / "profile-v2").exists()
        assert not any((prev / "imports").iterdir())
        api.upgrade.next_retry = 0
        ready = prepare(api, pin)
        assert ready["state"] == "verified", ready
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state": "restart"}
    finally:
        api.close()
    kind, ident = upgrade._choice(prev)
    copied = prev / "imports" / ident
    backup = copied / upgrade.RECOVERY
    assert kind == "copy"
    for name in sessions:
        assert (old / name).read_bytes() == b"ignored session"
        assert not (copied / "Roaming" / upgrade.DATA / name).exists()
        assert not (backup / "Roaming" / upgrade.DATA / name).exists()
    assert (cache / "ignored.dat").read_bytes() == b"do not move"
    for path, rel in original.items():
        assert not path.exists()
        assert path.with_name("lock").read_text() == "IPC"
        assert (copied / rel).read_text() == '{"name":"test0"}'
        assert (backup / "Local" / path.relative_to(local)).read_text() == '{"name":"test0"}'
    data = {p: h for p, h in source.items() if p.name not in sessions and "cache" not in p.parts}
    assert all(not (old / file).exists() for file in data)
    assert hashes(backup / "Roaming" / upgrade.DATA) == data
    receipt = json.loads((backup / upgrade.SEAL).read_bytes())
    assert receipt["id"] == ident and len(receipt["sha256"]) == len(data) + len(original)
    for path, value in receipt["sha256"].items():
        assert hashlib.sha256((backup / path).read_bytes()).hexdigest() == value
    assert not (copied / upgrade.PENDING).exists()
    monkeypatch.setenv("APPDATA", str(copied / "Roaming"))
    reopened = EngineAPI(copied / "Roaming" / upgrade.DATA)
    try:
        assert reopened.bootstrap()["security"]["locked"]
        reopened.dispatch("security.unlock", {"password": pin})
        assert seconds(reopened) == [2780]
        assert not reopened.bootstrap()["legacyImport"]["offer"]
    finally:
        reopened.close()


@pytest.mark.parametrize("reason", ["cancel", "quit", "tamper", "blocked", "full",
                                    "failed-marker", "invalid-db", "failed-open", "new-source", "mode",
                                    "without-confirm", "stale-marker", "hard-link", "orphan-tool"])
def test_blocked_transfer_cannot_remove_original(pair, monkeypatch, reason):
    old, base, prev, local = pair
    seed(old, 770)
    seed(base, 650)
    if reason == "invalid-db":
        (old / "learning.db").write_bytes(b"bad")
    if reason == "hard-link":
        os.link(old / "learning.db", local / "other-link.db")
    if reason == "orphan-tool":
        unknown = local / "io.github.luttechan.calix.interpreter/account-profiles" / ("b" * 64) / "library"
        unknown.mkdir(parents=True)
        (unknown / "paper.json").write_text("{}")
    initial = hashes(old)
    api = EngineAPI(base)
    try:
        if reason == "full":
            from types import SimpleNamespace
            monkeypatch.setattr(upgrade.shutil, "disk_usage", lambda p: SimpleNamespace(free=5))
        if reason == "failed-open":
            monkeypatch.setattr(upgrade, "_probe", lambda *args: (_ for _ in ()).throw(RuntimeError()))
        if reason == "blocked":
            with (old / "learning.db").open("r+b"):
                result = prepare(api)
        else:
            result = prepare(api)
        if reason in ("blocked", "full", "invalid-db", "failed-open", "hard-link"):
            assert result["state"] == "error", result
        else:
            assert result["state"] == "verified", result
            if reason == "cancel":
                api.dispatch("legacy.later", {})
            elif reason in ("quit", "orphan-tool"):
                pass
            elif reason == "tamper":
                for target in [old / "settings.json", api.upgrade.stage / "Roaming" / upgrade.DATA / "settings.json",
                               api.upgrade.stage / upgrade.RECOVERY / "Roaming" / upgrade.DATA / "settings.json"]:
                    with pytest.raises(OSError):
                        target.write_bytes(b"unwanted")
            else:
                params = CONFIRMED
                if reason == "new-source":
                    (old / "late.json").write_text("{}")
                    initial[Path("late.json")] = hashlib.sha256(b"{}").hexdigest()
                if reason == "stale-marker":
                    (prev / "profile-v2").write_text("fresh")
                if reason == "failed-marker":
                    monkeypatch.setattr(upgrade.secure_db, "atomic_write",
                                        lambda *args: (_ for _ in ()).throw(PermissionError()))
                if reason == "mode":
                    params = {"confirm": True}
                if reason == "without-confirm":
                    params = {"transfer": True}
                with pytest.raises(ValueError):
                    api.dispatch("legacy.switch", params)
        assert seconds(api) == [650]
        assert not api.profile_restart
    finally:
        api.close()
    assert hashes(old) == initial
    if reason == "orphan-tool":
        assert (unknown / "paper.json").read_text() == "{}"
    if reason == "stale-marker":
        assert upgrade._choice(prev) == ("fresh", "")
    else:
        assert not (prev / "profile-v2").exists()


def test_second_click_must_not_upgrade_copy_consent(pair):
    old, base, prev, _ = pair
    seed(old)
    intact = hashes(old)
    from test_preview_upgrade import run
    api = EngineAPI(base)
    try:
        assert run(api)["state"] == "verified"
        with pytest.raises(ValueError):
            api.dispatch("legacy.switch", CONFIRMED)
        assert not api.profile_restart and not (prev / "profile-v2").exists()
    finally:
        api.close()
    assert hashes(old) == intact


def test_cleanup_error_after_commit_leaves_old_and_new_usable(pair, monkeypatch):
    old, base, prev, _ = pair
    seed(old)
    before = hashes(old)
    api = EngineAPI(base)
    try:
        assert prepare(api)["state"] == "verified"
        pins = api.upgrade.pins
        original = pins._disposition
        def fail(handle, enabled):
            if enabled and handle == pins.handles[1]:
                raise PermissionError()
            original(handle, enabled)
        monkeypatch.setattr(pins, "_disposition", fail)
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state": "restart", "cleanupPending": True}
    finally:
        api.close()
    assert hashes(old) == before
    kind, ident = upgrade._choice(prev)
    root = prev / "imports" / ident
    assert kind == "copy" and hashes(root / upgrade.RECOVERY / "Roaming" / upgrade.DATA) == before
    monkeypatch.setenv("APPDATA", str(root / "Roaming"))
    api = EngineAPI(root / "Roaming" / upgrade.DATA)
    try:
        assert seconds(api) == [300]
        assert api.bootstrap()["legacyImport"]["cleanupPending"]
    finally:
        api.close()


def test_decline_and_fresh_do_not_retire_or_leave_a_copy(pair):
    old, base, prev, local = pair
    seed(old, 822)
    original = hashes(old)
    for action in ("later", "fresh"):
        api = EngineAPI(base)
        try:
            assert api.bootstrap()["legacyImport"]["offer"]
            api.dispatch("legacy." + action, {})
            assert not api.bootstrap()["legacyImport"]["offer"]
        finally:
            api.close()
        assert hashes(old) == original
        assert not (prev / "imports").exists()
    assert upgrade._choice(prev) == ("fresh", "")
    api = EngineAPI(base)
    try:
        assert not api.bootstrap()["legacyImport"]["offer"]
        assert prepare(api)["state"] == "verified"
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state": "restart"}
    finally:
        api.close()
    assert not hashes(old)


def test_older_BUFS_source_is_not_eligible_for_removal(pair):
    old, base, prev, local = pair
    legacy_app = old.parents[1] / upgrade.PRIOR
    seed(legacy_app, 210)
    before = hashes(legacy_app)
    api = EngineAPI(base)
    try:
        assert not api.bootstrap()["legacyImport"]["transferable"]
        with pytest.raises(ValueError):
            prepare(api)
        assert hashes(legacy_app) == before
    finally:
        api.close()


def test_backup_open_command_accepts_no_path_from_ui(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old)
    api = EngineAPI(base)
    try:
        with pytest.raises(ValueError):
            api.dispatch("legacy.recovery", {"path": "invalid"})
        assert prepare(api)["state"] == "verified"
        api.dispatch("legacy.switch", CONFIRMED)
    finally:
        api.close()
    _, ident = upgrade._choice(prev)
    active = prev / "imports" / ident
    monkeypatch.setenv("APPDATA", str(active / "Roaming"))
    target = active / upgrade.RECOVERY
    original = hashes(target)
    api = EngineAPI(active / "Roaming" / upgrade.DATA)
    opened = []
    monkeypatch.setattr(os, "startfile", opened.append)
    try:
        assert api.dispatch("legacy.recovery", {"path": r"C:\irrelevant"}) is True
        assert opened == [target]
        assert hashes(target) == original
    finally:
        api.close()


def test_pending_notice_acknowledged_once_never_deletes_again(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old)
    api = EngineAPI(base)
    try:
        assert prepare(api)["state"] == "verified"
        monkeypatch.setattr(api.upgrade.pins, "retire", lambda: (_ for _ in ()).throw(OSError()))
        assert api.dispatch("legacy.switch", CONFIRMED)["cleanupPending"]
    finally:
        api.close()
    original = hashes(old)
    _, ident = upgrade._choice(prev)
    active = prev / "imports" / ident
    monkeypatch.setenv("APPDATA", str(active / "Roaming"))
    for attempt in (1, 2):
        api = EngineAPI(active / "Roaming" / upgrade.DATA)
        try:
            info = api.bootstrap()["legacyImport"]
            assert info["cleanupPending"]
            assert info["offer"] is (attempt == 1)
            api.dispatch("legacy.later", {})
            assert not api.bootstrap()["legacyImport"]["offer"]
            assert hashes(old) == original
        finally:
            api.close()


def test_recovery_is_usable_separately_from_the_import(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old, 899, "7936", "pin4")
    before = hashes(old)
    api = EngineAPI(base)
    try:
        assert prepare(api, "7936")["state"] == "verified"
        api.dispatch("legacy.switch", CONFIRMED)
    finally:
        api.close()
    _, ident = upgrade._choice(prev)
    backup = prev / "imports" / ident / upgrade.RECOVERY
    data = backup / "Roaming" / upgrade.DATA
    assert hashes(data) == before
    import shutil
    # A separate recovery drill. Never open SQLite on the sealed backup.
    recovered = local / "drill" / upgrade.DATA
    shutil.copytree(data, recovered)
    api = EngineAPI(recovered)
    try:
        api.dispatch("security.unlock", {"password":"7936"})
        assert seconds(api) == [899]
        assert api.settings["nickname"] == "테스트"
    finally:
        api.close()
    assert hashes(data) == before


def test_lock_must_be_held_until_receipt_is_durable(pair, monkeypatch):
    old, base, prev, _ = pair
    seed(old)
    api = EngineAPI(base)
    old_snapshot = hashes(old)
    try:
        assert prepare(api)["state"] == "verified"
        pins = api.upgrade.pins
        orig = pins.retire
        def check():
            mode, ident = upgrade._choice(prev)
            assert mode == "copy"
            dest = prev / "imports" / ident
            assert (dest / "verified").read_text() == ident
            assert hashes(dest / upgrade.RECOVERY / "Roaming" / upgrade.DATA) == old_snapshot
            assert all((old / p).is_file() for p in old_snapshot)
            orig()
        monkeypatch.setattr(pins, "retire", check)
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state":"restart"}
    finally:
        api.close()
    assert not hashes(old)
