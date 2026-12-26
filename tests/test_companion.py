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


def test_grape_and_themes(profile):
    profile.store.values["focus_grape"] = "1"
    change(profile, buddy="grape", theme="cottage", companionTheme="orchard")
    row = change(profile, assistant="clone", resident="gana")
    assert row["buddy"] == "grape"
    assert row["theme"] != row["companionTheme"]
    assert row["resident"] == "gana"
    assert load(profile) == row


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
    descriptor.write_bytes(b"[]")
    assert not cp._registered(folder, index)
