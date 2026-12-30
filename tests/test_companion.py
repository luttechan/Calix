from pathlib import Path
from types import SimpleNamespace

import pytest
from learning_calendar import companion as cp


@pytest.fixture
def profile(tmp_path):
    class Store:
        def get_meta(self, key, default=""):
            return self.values.get(key, default)
    store = Store()
    store.values = {"focus_stage": "1"}
    store.path = tmp_path / "learning.db"
    return SimpleNamespace(folder=tmp_path, store=store)


def load(p):
    return cp.read(p.folder, p.store)


def change(p, **fields):
    return cp.update(p.folder, p.store, load(p)["revision"], fields)


def test_story_bookmarks_survive_restart_and_are_private_to_profile(profile, monkeypatch):
    monkeypatch.setattr(cp.focus_assistant, "has_gana_patch", lambda path: False)
    def namespace(folder):
        context = cp.planner.context(profile.store)
        return cp.dispatch(folder, profile.store, "companion.read", {"context": context})["storyKey"]

    key = namespace(profile.folder)
    assert len(key) == 32 and int(key, 16) > 0
    del profile.store._planner_context
    assert namespace(profile.folder) == key
    assert namespace(profile.folder / "second") != key
    profile.store.values["canvas_user_id"] = "second"
    assert namespace(profile.folder) != key
    del profile.store.values["canvas_user_id"]
    assert namespace(profile.folder) == key
    with pytest.raises(ValueError):
        change(profile, storyKey=key)
    assert "storyKey" not in load(profile)


def test_default_is_not_the_equipped_pet(profile):
    profile.store.values["focus_pet_appearance"] = "1"
    assert load(profile)["buddy"] == "0"
    assert load(profile)["assistant"] == "fruit"
    assert not load(profile)["publicMode"]
    assert not load(profile)["autoTime"]
    change(profile, buddy="1", assistant="off")
    profile.store.values["focus_stage"] = "29"
    assert load(profile)["buddy"] == "1"
    assert load(profile)["assistant"] == "off"
    assert profile.store.values["focus_pet_appearance"] == "1"


@pytest.mark.parametrize("bad", [
    {"buddy": "grape"}, {"buddy": "-1"}, {"buddy": "2"}, {"buddy": "01"},
    {"buddy": 0}, {"assistant": "admin"}, {"publicMode": 1}, {"start": "24:00"},
    {"start": "11:60"}, {"theme": "light"}, {"linked": True}, {"installed": True},
    {"assistant": "gana"}, {"resident": "gana"}, {"ganaUnlocked": True},
    {"verified": True}, {"generation": "../fake"}, {"unknown": True}, {"mode": "studio"},
])
def test_invalid_or_locked_choice(profile, bad):
    with pytest.raises(ValueError):
        change(profile, **bad)
    assert load(profile)["revision"] == 0


def test_generation_and_account_separation(profile):
    current = change(profile, buddy="1", publicMode=True, theme="cottage", assistant="off")
    with pytest.raises(ValueError):
        cp.update(profile.folder, profile.store, current["revision"] - 1, {"assistant": "clone"})
    assert load(profile) == current
    profile.store.values["canvas_user_id"] = "other"
    assert load(profile)["revision"] == 0 and load(profile)["buddy"] == "0"
    profile.store.values.pop("canvas_user_id")
    assert load(profile) == current
    assert cp.read(profile.folder / "different", profile.store)["revision"] == 0


def test_grape_and_themes(profile, monkeypatch):
    monkeypatch.setattr(cp.focus_assistant, "has_gana_patch", lambda _: True)
    profile.store.values["focus_grape"] = "1"
    change(profile, buddy="grape", theme="cottage", companionTheme="orchard")
    row = change(profile, assistant="clone", resident="gana")
    assert row["buddy"] == "grape"
    assert row["theme"] != row["companionTheme"]
    assert row["resident"] == "gana"
    assert load(profile) == row


def test_grant_is_local_and_revocation_is_non_destructive(profile, monkeypatch):
    device = profile.folder / "machine"
    context = {"context": "local"}
    monkeypatch.setattr(cp.planner, "context", lambda _: "local")
    monkeypatch.setattr(cp, "installed", lambda: True)
    monkeypatch.setattr(cp.focus_assistant, "has_gana_patch", lambda path: path == device)

    def dispatch(method, folder, **request):
        return cp.dispatch(profile.folder, profile.store, "companion." + method,
                           {**context, **request}, device_folder=folder)

    wrong = profile.folder / "other"
    choose = dict(assistant="gana", resident="gana")
    assert dispatch("read", wrong, ganaUnlocked=True)["ganaUnlocked"] is False
    with pytest.raises(ValueError):
        dispatch("save", wrong, revision=0, patch=choose, ganaUnlocked=True)
    assert dispatch("save", device, revision=0, patch=choose)["ganaUnlocked"]
    assert "ganaUnlocked" not in load(profile)
    locked = dispatch("read", wrong)
    assert locked["resident"] == locked["assistant"] == "lisette"
    assert locked["revision"] == 1
    result = dispatch("save", wrong, revision=1, patch={"theme": "cottage"})
    assert not result["ganaUnlocked"] and result["resident"] == "lisette"
    restored = dispatch("read", device)
    assert restored["resident"] == restored["assistant"] == "gana"
    assert restored["theme"] == "cottage" and restored["revision"] == 2


def test_kit_requires_exact_marker_and_both_assets(tmp_path, monkeypatch):
    from hashlib import sha256
    import json
    fa = cp.focus_assistant
    marker = tmp_path / "orchard-assistant.dpapi"
    marker.write_bytes(b"protected")
    monkeypatch.setattr(fa, "load_session", lambda _: json.dumps(pack))
    pack = dict(fa._KIT_PACK)
    assert not fa.has_gana_patch(tmp_path)
    for name in (fa.ARTWORK_NAME, fa.ARRIVAL_NAME):
        data = name.encode() * 2
        (tmp_path / name).write_bytes(data)
        assert not fa.has_gana_patch(tmp_path)
        monkeypatch.setitem(fa._KIT_FILES, name, (128, sha256(data).hexdigest()))
    assert fa.has_gana_patch(tmp_path)
    for field, value in (("name", "예린"), ("name", "other"), ("arrival", False),
                         ("style", "twintails"), ("schema", True), ("artwork", 1)):
        pack = {**fa._KIT_PACK, field: value}
        assert not fa.has_gana_patch(tmp_path)
    pack = dict(fa._KIT_PACK)
    for name in (fa.ARTWORK_NAME, fa.ARRIVAL_NAME):
        path = tmp_path / name
        data = path.read_bytes()
        path.write_bytes(data[::-1])
        assert not fa.has_gana_patch(tmp_path)
        path.write_bytes(data)
        assert fa.has_gana_patch(tmp_path)
    marker.unlink()
    assert not fa.has_gana_patch(tmp_path)


def test_older_unlock_and_malformed_file_do_not_erase_preferences(profile):
    row = change(profile, buddy="1")
    profile.store.values["focus_stage"] = "0"
    assert change(profile, publicMode=True)["buddy"] == "1"
    path = cp._path(profile.folder, profile.store)
    path.write_text("{", encoding="utf-8")
    with pytest.raises(ValueError):
        load(profile)
    assert path.read_text() == "{"


def test_install_needs_local_receipt_and_intact_descriptor(tmp_path):
    from hashlib import sha256
    import json
    folder = tmp_path / "test-install"
    folder.mkdir()
    descriptor = folder / "companion.json"
    descriptor.write_bytes(b"{}")
    index = tmp_path / "pinned.json"
    index.write_text(json.dumps({"companion.json": [2, sha256(b"{}").hexdigest()]}))
    assert not cp._registered(folder, index)
    (folder / "install.id").write_text("{12345678-1234-1234-1234-123456789AC0}")
    assert cp._registered(folder, index)
    for name in ("removed", "updating"):
        flag = folder / name
        flag.touch()
        assert not cp._registered(folder, index)
        flag.unlink()
    # Same version label, different signed-off content index. Do not match by version alone.
    preview = b'{"manifest":"432fbc861bf8f1936096bca4011af039c07f3248b61d63b3d1f24d9917279878","product":"Calix Companion","version":"1.0.2"}'
    descriptor.write_bytes(preview)
    assert cp._registered(folder, index)
    descriptor.write_bytes(preview.replace(b"432f", b"432e"))
    assert not cp._registered(folder, index)
    descriptor.write_bytes(b"[]")
    assert not cp._registered(folder, index)
