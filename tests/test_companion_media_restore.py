import hashlib
import json

import pytest

from desktop.tools import prepare_companion as media


def test_update_only_an_untouched_menu_bank(tmp_path, monkeypatch):
    def pin(data):
        return [len(data), hashlib.sha256(data).hexdigest()]

    old, current = b"1.0.3", b"1.0.4-new"
    monkeypatch.setattr(media, "PREVIOUS_MENU", tuple(pin(old)))
    dest, source = tmp_path / "checkout", tmp_path / "source"
    dest.mkdir()
    (source / "assets").mkdir(parents=True)
    local = dest / media.MENU
    upstream = source / "assets" / media.MENU
    lock = tmp_path / "lock.json"
    lock.write_text(json.dumps({"version": "1.0.4", "files": {media.MENU: pin(current)}}))
    local.write_bytes(old)
    upstream.write_bytes(b"incomplete")
    with pytest.raises(ValueError):
        media.restore(source, dest, lock)
    assert local.read_bytes() == old
    upstream.write_bytes(current)
    local.write_bytes(b"local")
    with pytest.raises(ValueError):
        media.restore(source, dest, lock)
    assert local.read_bytes() == b"local"
    local.write_bytes(old)
    media.restore(source, dest, lock)
    media.restore(None, dest, lock)
    assert local.read_bytes() == current
