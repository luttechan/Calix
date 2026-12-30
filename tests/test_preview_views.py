"""Additional app-local browser data beyond school & cloud sign-in."""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path

import pytest

from test_preview_upgrade import EngineAPI, hashes, pair, seed, upgrade
from test_preview_transfer import CONFIRMED, prepare
import engine_upgrade_views as views

pytestmark = pytest.mark.skipif(os.name != "nt", reason="Windows profile hand-off")


def write_store(folder, extra=b""):
    folder.mkdir(exist_ok=False, parents=True)
    (folder / "CURRENT").write_text("MANIFEST-000001\n", encoding="ascii")
    (folder / "000003.log").write_bytes(b"last value" + extra)
    (folder / "MANIFEST-000001").write_bytes(b"manifest")
    (folder / "LOCK").touch()
    (folder / "LOG").write_bytes(b"diagnostic")


def test_web_choices_and_cues_are_independent_for_each_account(pair, monkeypatch):
    old, base, prev, local = pair
    seed(old)
    profile = Path("account-profiles") / ("a" * 64)
    seed(old / profile)
    before = hashes(old)
    refs = []
    for n, account in enumerate([Path(), profile]):
        web = local / views.browser(account)
        settings = web / views.LOCAL
        write_store(settings, str(n).encode())
        raw = hashes(settings)
        cues = web / "IndexedDB" / (views.AUDIO + ".leveldb")
        write_store(cues, str(n).encode())
        blob = web / "IndexedDB" / (views.AUDIO + ".blob") / "1/00/1"
        blob.parent.mkdir(parents=True)
        blob.write_bytes(bytes([n]) * 17000)
        # The foreground app must never copy or remove a campus or other origin.
        other = web / "IndexedDB" / "https_campus.example_0.indexeddb.leveldb"
        write_store(other)
        (web / "Cookies").write_bytes(b"must stay here")
        refs.append((web, account, settings, raw, cues, blob, other))

    def select(work):
        copied = work / views.WEB / views.LOCAL
        assert {file.name for file in copied.iterdir()} == {"CURRENT", "000003.log", "MANIFEST-000001"}
        return {"calix-focus-title": (copied / "000003.log").read_text(encoding="ascii")}

    monkeypatch.setattr(views, "_select", select)
    api = EngineAPI(base)
    try:
        result = prepare(api)
        assert result["state"] == "verified", result
        # Verified sources are pinned against writes and incompatible opens.
        assert all((old / rel).is_file() for rel in before)
        assert not any(prev.glob("view-*"))
        assert api.dispatch("legacy.switch", CONFIRMED) == {"state": "restart"}
    finally:
        api.close()
    _, ident = upgrade._choice(prev)
    active = prev / "imports" / ident
    backup = active / upgrade.RECOVERY
    assert hashes(backup / "Roaming" / upgrade.DATA) == before
    manifest = json.loads((backup / "manifest.json").read_bytes())["sha256"]
    for key, sha in manifest.items():
        assert hashlib.sha256((backup / key).read_bytes()).hexdigest() == sha
    for n, (web, account, settings, raw, cues, blob, other) in enumerate(refs):
        current = active / views.active_location(Path("WebView") / account)
        if n:
            assert current.name == "u-" + "a"*24
            assert (current / "owner.id").read_text() == account.name
        assert hashes(settings) == raw
        assert not (current / views.WEB / views.LOCAL).exists()
        assert not (current / views.WEB / "Cookies").exists()
        assert (web / "Cookies").read_bytes() == b"must stay here"
        assert (other / "CURRENT").exists()
        assert (cues / "LOG").read_bytes() == b"diagnostic" and (cues / "LOCK").exists()
        assert not (cues / "000003.log").exists() and not blob.exists()
        assert json.loads((current / views.DISPLAY).read_bytes()) == {"calix-focus-title": f"last value{n}"}
        assert (current / views.DISPLAY).read_bytes() == (backup / "Display" / account / views.DISPLAY).read_bytes()
        for item in (cues / "000003.log", blob):
            copy = (current / views.WEB / item.relative_to(web)).read_bytes()
            assert (backup / "Local" / item.relative_to(local)).read_bytes() == copy
        assert (current / views.WEB / blob.relative_to(web)).read_bytes() == bytes([n]) * 17000
    assert (active / views.PROFILE_MARK).read_text() == ident
    monkeypatch.setenv("WEBVIEW2_USER_DATA_FOLDER", str(active / views.active_location(Path("WebView") / profile)))
    monkeypatch.setenv("APPDATA", str(active / "Roaming"))
    new = upgrade.Upgrade.for_device(active / "Roaming" / upgrade.DATA)
    assert new and Path(os.environ["WEBVIEW2_USER_DATA_FOLDER"]) == active / "WebView"
    monkeypatch.delenv("WEBVIEW2_USER_DATA_FOLDER")
    new = upgrade.Upgrade.for_device(active / "Roaming" / upgrade.DATA)
    assert new and Path(os.environ["WEBVIEW2_USER_DATA_FOLDER"]) == active / "WebView"


@pytest.mark.parametrize("change", ["timeout", "missing-current", "during-export", "late-write",
                                    "unfinished", "missing-manifest", "invalid-index"])
def test_damaged_or_changing_view_store_stops_before_deletion(pair, monkeypatch, change):
    old, base, prev, local = pair
    seed(old)
    before = hashes(old)
    web = local / views.browser(Path())
    settings = web / views.LOCAL
    write_store(settings)
    cues = web / "IndexedDB" / (views.AUDIO + ".leveldb")
    write_store(cues)
    if change == "missing-current":
        (cues / "CURRENT").unlink()
    if change == "missing-manifest":
        (cues / "MANIFEST-000001").unlink()
    if change == "invalid-index":
        (settings / "CURRENT").write_text("../not-a-manifest")
    if change == "unfinished":
        (settings / "0001.dbtmp").touch()
    def capture(work):
        if change == "timeout":
            raise OSError()
        if change == "during-export":
            (settings / "000003.log").write_bytes(b"modified")
        return {}
    monkeypatch.setattr(views, "_select", capture)
    api = EngineAPI(base)
    try:
        result = prepare(api)
        if change == "late-write":
            assert result["state"] == "verified"
            (settings / "000004.log").write_bytes(b"arrived after snapshot")
            with pytest.raises(upgrade.ImportFailure):
                api.dispatch("legacy.switch", CONFIRMED)
        else:
            assert result["state"] == "error"
    finally:
        api.close()
    assert (cues / "000003.log").exists() and (settings / "000003.log").exists()
    assert not (prev / "profile-v2").exists()
    assert hashes(old) == before
    assert not any(prev.glob("view-*"))


def test_preview_install_probe_never_treats_copied_data_as_permission(pair, monkeypatch):
    from learning_calendar import companion
    _, _, preview, local = pair
    shared = local / "Programs" / "Calix Companion"
    shared.mkdir(parents=True)
    monkeypatch.setenv("CALIX_PREVIEW_ROOT", preview.as_posix())
    seen = []
    monkeypatch.setattr(companion, "_registered", lambda path, _: seen.append(path) or False)
    assert not companion.installed()
    assert seen == [shared]
    assert not (preview / "Local/Programs").exists()
    monkeypatch.delenv("CALIX_PREVIEW_ROOT")
    assert not companion.installed()
    assert seen[-1] == preview / "Local/Programs/Calix Companion"
