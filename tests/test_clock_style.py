import base64
from copy import deepcopy
import pytest

from learning_calendar import clock_style as style
from learning_calendar.storage import Store


def chunk(kind, data):
    return kind + len(data).to_bytes(4, "little") + data + bytes(len(data) % 2)


def frame_data(width=960, height=336, profile=False):
    # Header fixtures only. The UI exercises the image decoder and canvas export.
    payload = b"WEBP"
    if profile:
        payload += chunk(b"VP8X", b"\x20\0\0\0" + (width-1).to_bytes(3, "little") + (height-1).to_bytes(3, "little"))
        payload += chunk(b"ICCP", bytes(36)+b"acsp"+bytes(88))
    payload += chunk(b"VP8 ", b"\x70\x01\x00\x9d\x01\x2a" + width.to_bytes(2, "little") + height.to_bytes(2, "little") + bytes(30))
    return style.PREFIX + base64.b64encode(chunk(b"RIFF", payload)).decode()


@pytest.mark.parametrize(("width", "height", "exam"), [
    (960, 336, False), (1440, 504, False), (1920, 672, False),
    (960, 540, True), (1440, 810, True), (1920, 1080, True),
])
def test_backgrounds_are_independent_and_content_addressed(width, height, exam):
    store = Store(":memory:")
    try:
        photo = frame_data(width, height, True)
        other = style.export_scene(store, not exam)
        with store.db:
            style.save(store, dict(style.DEFAULT, scene="photo"), photo, exam)
        config = style.read(store, exam)
        key = config["photoKey"]
        assert key and style.photo(store, key, exam) == photo
        assert style.export_scene(store, not exam) == other
        with pytest.raises(ValueError):
            style.photo(store, key, not exam)
        with store.db:
            style.save(store, dict(config, effect="warm", blur=7), exam=exam)
        assert style.export_scene(store, exam) == dict(settings=dict(config, effect="warm", blur=7), photo=photo)
        with pytest.raises(ValueError), store.db:
            style.save(store, style.DEFAULT, "", exam)
        original = style.export_scene(store, exam)
        with store.db:
            style.save(store, dict(config, scene="auto"), "", exam)
        with pytest.raises(ValueError):
            style.photo(store, key, exam)
        with store.db:
            style.restore_scene(store, original, exam)
        assert style.export_scene(store, exam) == original
        assert style.export_scene(store, not exam) == other
    finally:
        store.close()


@pytest.mark.parametrize("raw", [
    "", "data:image/webp;base64,////", "file:///example", frame_data(960, 540),
    frame_data(30000, 8000), frame_data()[:-5], style.PREFIX+"?"*64, pytest.param(style.PREFIX+"a"*1_400_000, id="oversize"),
])
def test_invalid_home_images(raw):
    with pytest.raises(ValueError):
        style._check_image(raw)


@pytest.mark.parametrize("patch", [
    {"blur": True}, {"shade": -1}, {"photoKey": "x"*64},
    {"scene": "photo"}, {"start": "url(test)"}, {"effect": "none"},
    {"pixelate": True}, {"brightness": 100.1}, {"ink": "yellow"},
])
def test_reject_invalid_snapshot(patch):
    with pytest.raises(ValueError):
        style.validate_scene(dict(settings=dict(style.DEFAULT, **patch), photo=""))


def test_clock_backup_restores_both_scenes_or_neither(tmp_path, monkeypatch):
    from pathlib import Path
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "desktop"))
    from engine_api import EngineAPI
    from learning_calendar.local_backup import read_backup, restore_backup
    api = EngineAPI(tmp_path)
    try:
        store = api.store
        with store.db:
            style.save(store, dict(style.DEFAULT, scene="photo"), frame_data())
            style.save(store, dict(style.DEFAULT, scene="photo"), frame_data(1920, 1080, True), True)
        original = [style.export_scene(store, n) for n in (False, True)]
        archive = tmp_path / "clocks.calix"
        api.dispatch("backup.export", {"path": str(archive)})
        payload = read_backup(archive)
        for exam in (False, True):
            with store.db:
                style.save(store, dict(style.read(store, exam), scene="ink"), "", exam)
        bad = deepcopy(payload)
        scenes = [k for k, v in bad.items() if isinstance(v, dict) and "photo" in v and "settings" in v]
        assert len(scenes) == 2
        bad[scenes[1]]["photo"] = ""
        with pytest.raises(ValueError):
            restore_backup(bad, store, tmp_path)
        assert style.read(store)["scene"] == "ink"
        restore_backup(payload, store, tmp_path)
        assert [style.export_scene(store, n) for n in (False, True)] == original
        for k in scenes:
            del payload[k]
        restore_backup(payload, store, tmp_path)
        assert [style.export_scene(store, n) for n in (False, True)] == original
    finally:
        api.close()
