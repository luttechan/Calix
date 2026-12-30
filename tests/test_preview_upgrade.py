"""Use synthetic profiles only. Never resolve a real Windows user's folders."""
import hashlib
import os
from pathlib import Path
import sys
import time

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
import engine_upgrade as upgrade
from learning_calendar.app_security import DEFAULT_POLICY
from learning_calendar.preferences import write_settings


def hashes(folder):
    return {p.relative_to(folder): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*") if p.is_file()}


def seed(folder, n=300, password="", mode="password"):
    api = EngineAPI(folder)
    try:
        api.store.db.execute("INSERT INTO focus_sessions (id,day,seconds) VALUES(?,?,?)",
                             ("session", "2026-12-01", n))
        api.store.db.commit()
        api.settings["nickname"] = "테스트"
        write_settings(api.settings_path, api.settings)
        if password:
            api.dispatch("security.setup", dict(password=password, policy=DEFAULT_POLICY, mode=mode))
    finally:
        api.close()


@pytest.fixture
def pair(tmp_path, monkeypatch):
    roaming, local = tmp_path / "R", tmp_path / "L"
    preview = local / upgrade.PREVIEW
    old, base = roaming / upgrade.DATA, preview / "Roaming" / upgrade.DATA
    for k, p in (("CALIX_PREVIEW_ROOT", preview), ("CALIX_V1_LOCAL", local),
                 ("CALIX_V1_ROAMING", roaming), ("APPDATA", preview / "Roaming"),
                 ("LOCALAPPDATA", preview / "Local"), ("WEBVIEW2_USER_DATA_FOLDER", preview / "WebView")):
        monkeypatch.setenv(k, str(p))
    return old, base, preview, local


def run(api, password=""):
    value = api.dispatch("legacy.begin", {"password": password})
    deadline = time.monotonic() + 40
    while value["state"] in ("copying", "checking"):
        assert time.monotonic() < deadline
        time.sleep(0.025)
        value = api.dispatch("legacy.poll", {})
    return value


def seconds(api):
    return [row[0] for row in api.store.db.execute("select seconds from focus_sessions")]


def test_sidecar_keeps_tool_library_without_a_process_wide_browser_override(pair, monkeypatch):
    _, base, preview, _ = pair
    monkeypatch.delenv("WEBVIEW2_USER_DATA_FOLDER")
    from learning_calendar import cloud_workspace
    engine = EngineAPI(base)
    try:
        cloud_workspace.bind(engine)
        assert Path(os.environ["WEBVIEW2_USER_DATA_FOLDER"]) == preview / "WebView"
        assert engine.reader_library == preview / "WebView/CalixInterpreter/library"
        assert engine.scholar_directory == preview / "WebView/CalixScholar/projects"
    finally:
        engine.close()


def test_offer_is_scoped_to_preview_and_can_be_postponed(pair):
    old, base, prev, _ = pair
    no_source = EngineAPI(base)
    assert not no_source.bootstrap().get("legacyImport")
    no_source.close()
    seed(old)
    before = hashes(old)
    api = EngineAPI(base)
    assert api.bootstrap()["legacyImport"]["offer"]
    assert not api.dispatch("legacy.later", {})["offer"]
    assert not (prev / "profile-v2").exists()
    api.close()
    api = EngineAPI(base)
    assert api.bootstrap()["legacyImport"]["offer"]
    assert api.dispatch("legacy.fresh", {})["mode"] == "fresh"
    api.close()
    api = EngineAPI(base)
    assert not api.bootstrap()["legacyImport"]["offer"]
    assert run(api)["state"] == "verified"
    assert (prev / "profile-v2").read_text() == "fresh"
    api.close()
    assert hashes(old) == before
    unrelated = EngineAPI(prev / "Other")
    assert "legacyImport" not in unrelated.bootstrap()
    with pytest.raises(ValueError):
        unrelated.dispatch("legacy.begin", {})
    unrelated.close()


@pytest.mark.parametrize("password,mode", [("", ""), ("Secret-local-test-22", "password"),
                                             pytest.param("7453", "pin4", marks=pytest.mark.skipif(
                                                 sys.platform != "win32", reason="Windows PIN"))])
def test_active_data_preserved_and_reversible(pair, monkeypatch, password, mode):
    old, base, prev, local = pair
    seed(old, 1970, password, mode)
    seed(base, 430)
    for name in ("calix-cloud.dpapi", "account-switch.dpapi", "canvas_session.dpapi"):
        (old / name).write_bytes(b"session not copied")
    reader = local / "io.github.luttechan.calix.interpreter/library"
    reader.mkdir(parents=True)
    (reader / "aurora-link").write_text("old IPC")
    (reader / "reading-v1.json").write_bytes(b"{}")
    (old / "covers").mkdir()
    (old / "covers/book.jpg").write_bytes(b"demo image")
    before = hashes(old)
    api = EngineAPI(base)
    info = api.bootstrap()["legacyImport"]
    assert info["offer"] and info["locked"] == bool(password)
    if password:
        assert run(api, "wrong")["state"] == "error"
        assert not (prev / "profile-v2").exists() and not list((prev / "imports").iterdir())
        api.upgrade.next_retry = 0
    result = run(api, password)
    assert result["state"] == "verified", result
    assert not (prev / "profile-v2").exists()
    assert seconds(api) == [430] and hashes(old) == before
    with pytest.raises(ValueError):
        api.dispatch("legacy.switch", {})
    assert api.dispatch("legacy.switch", {"confirm": True}) == {"state": "restart"}
    api.close()
    kind, ident = upgrade._choice(prev)
    assert kind == "copy"
    copy = prev / "imports" / ident
    dest = copy / "Roaming" / upgrade.DATA
    assert (copy / "verified").read_text() == ident
    assert not (copy / "WebView/CalixInterpreter/library/aurora-link").exists()
    assert (copy / "WebView/CalixInterpreter/library/reading-v1.json").read_bytes() == b"{}"
    assert (dest / "covers/book.jpg").read_bytes() == b"demo image"
    assert not any((dest / f).exists() for f in ("calix-cloud.dpapi", "account-switch.dpapi", "canvas_session.dpapi"))
    monkeypatch.setenv("APPDATA", str(copy / "Roaming"))
    restored = EngineAPI(dest)
    if password:
        assert restored.bootstrap()["security"]["locked"]
        assert not restored.bootstrap().get("legacyImport")
        restored.dispatch("security.unlock", dict(password=password))
    assert seconds(restored) == [1970]
    assert restored.bootstrap()["legacyImport"]["mode"] == "copy"
    assert restored.settings["nickname"] == "테스트"
    restored.dispatch("legacy.switch", {"confirm": True})
    restored.close()
    monkeypatch.setenv("APPDATA", str(prev / "Roaming"))
    local_api = EngineAPI(base)
    assert seconds(local_api) == [430]
    assert local_api.bootstrap()["legacyImport"]["mode"] == "local"
    local_api.dispatch("legacy.switch", {"confirm": True})
    local_api.close()
    assert upgrade._choice(prev) == ("copy", ident)
    assert hashes(old) == before


@pytest.mark.parametrize("issue", ["space", "during-copy", "empty", "broken", "corrupt-lock", "wrong-db",
                                    "interrupted", "concurrent", "root-escape"])
def test_failure_never_replaces_old_or_new_data(pair, monkeypatch, issue):
    old, base, prev, _ = pair
    seed(old, 700)
    seed(base, 299)
    if issue in ("broken", "empty"):
        (old / "learning.db").write_bytes(b"" if issue == "empty" else b"broken")
    if issue == "corrupt-lock":
        (old / "app-lock.json").write_bytes(b"bad")
    if issue == "wrong-db":
        (old / "learning.db").rename(old / "learning-account.db")
    if issue == "root-escape":
        (old / "account-active").write_bytes(b"../../user")
    start = hashes(old)
    api = EngineAPI(base)
    match issue:
        case "space":
            from types import SimpleNamespace
            monkeypatch.setattr(upgrade.shutil, "disk_usage", lambda p: SimpleNamespace(free=10))
        case "during-copy":
            original = upgrade._hash
            def changed(path, dest=None):
                data = original(path, dest)
                if dest is None and path.parent == old:
                    return b"changed"
                return data
            monkeypatch.setattr(upgrade, "_hash", changed)
        case "interrupted":
            def stop(*args):
                raise PermissionError()
            monkeypatch.setattr(upgrade, "_validate", stop)
        case "concurrent":
            (prev / "profile-v2").write_text("fresh")
            with pytest.raises(ValueError):
                run(api)
            assert upgrade._choice(prev) == ("fresh", "")
    if issue != "concurrent":
        assert run(api)["state"] == "error"
        assert not (prev / "profile-v2").exists()
    assert hashes(old) == start
    assert seconds(api) == [299]
    assert not list((prev / "imports").glob("*"))
    api.close()


def test_all_accounts_and_secondary_vault_preserved(pair, monkeypatch):
    old, base, prev, _ = pair
    seed(old, 430, "test-parent-42")
    second = old / "account-profiles" / ("b" * 64)
    seed(second, 980, "test-second-42")
    (second / "account-owner").write_text(second.name)
    (old / "account-active").write_text(second.name)
    start = hashes(old)
    api = EngineAPI(base)
    result = run(api, "test-second-42")
    assert result["state"] == "verified", result
    dest = api.upgrade.stage / "Roaming" / upgrade.DATA
    assert (dest / "learning.db").read_bytes() == (old / "learning.db").read_bytes()
    assert (dest / "account-active").read_text() == second.name
    assert hashes(old) == start
    api.close()


@pytest.mark.skipif(sys.platform != "win32", reason="Windows sharing")
def test_open_writer_blocks_until_old_application_exits(pair):
    old, base, prev, _ = pair
    seed(old)
    api = EngineAPI(base)
    with (old / "learning.db").open("r+b"):
        assert run(api)["state"] == "error"
        assert not (prev / "profile-v2").exists()
    api.upgrade.next_retry = 0
    assert run(api)["state"] == "verified"
    api.close()


@pytest.mark.parametrize("cancel", ["later", "fresh", "quit"])
def test_discard_exclusively_our_unselected_snapshot(pair, cancel):
    old, base, prev, _ = pair
    seed(old)
    before = hashes(old)
    api = EngineAPI(base)
    sibling = prev / "imports" / ("b" * 32)
    sibling.mkdir(parents=True)
    (sibling / "untouched").write_bytes(b"separate")
    assert run(api)["state"] == "verified"
    draft = api.upgrade.stage
    if cancel != "quit":
        api.dispatch(f"legacy.{cancel}", {})
        with pytest.raises(ValueError):
            api.dispatch("legacy.switch", {"confirm": True})
    api.close()
    assert not draft.exists()
    assert (sibling / "untouched").read_bytes() == b"separate"
    assert before == hashes(old)


@pytest.mark.parametrize("item", ["source", "copy", "settings", "unrelated-db"])
def test_reject_changes_before_activation(pair, item):
    old, base, prev, _ = pair
    seed(old)
    seed(base, 670)
    if item == "settings":
        (old / "settings.json").write_text('{"active_db":"../learning.db"}')
    if item == "unrelated-db":
        import sqlite3
        db = sqlite3.connect(old / "other.db")
        db.execute("CREATE TABLE test (col INTEGER)")
        db.close()
        (old / "settings.json").write_text('{"active_db":"other.db"}')
    api = EngineAPI(base)
    try:
        before = hashes(old)
        status = run(api)
        if item in ("settings", "unrelated-db"):
            assert status["state"] == "error"
        else:
            assert status["state"] == "verified"
            target = old if item == "source" else api.upgrade.stage / "Roaming" / upgrade.DATA
            (target / "changes.json").write_text("{}")
            before = hashes(old)
        with pytest.raises(ValueError):
            api.dispatch("legacy.switch", {"confirm": True})
        assert not (prev / "profile-v2").exists()
        assert seconds(api) == [670]
        assert hashes(old) == before
    finally:
        api.close()
