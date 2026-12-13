from pathlib import Path

import pytest

from learning_calendar import preferences


@pytest.mark.parametrize("winerror,fail_for,retries", [(5, 2, 2), (32, 1, 1), (33, 4, 4), (5, 9, 4), (65, 9, 0)])
def test_retry_only_transient_windows_settings_locks(tmp_path, monkeypatch, winerror, fail_for, retries):
    path = tmp_path / "settings.json"
    preferences.write_settings(path, {"theme": "sky"})
    other = tmp_path / "settings.tmp"
    other.write_bytes(b"other writer")
    original = Path.replace
    pauses = []
    writes = []

    def replace(staging, destination):
        if destination == path:
            writes.append(staging)
            assert staging.parent == path.parent
            assert preferences.read_settings(path)["theme"] == "sky"
            if len(writes) <= fail_for:
                failure = PermissionError("locked")
                failure.winerror = winerror
                raise failure
        return original(staging, destination)

    monkeypatch.setattr(preferences, "sleep", pauses.append)
    monkeypatch.setattr(Path, "replace", replace)
    if fail_for > retries:
        with pytest.raises(PermissionError):
            preferences.write_settings(path, {"theme": "mint"})
        assert preferences.read_settings(path)["theme"] == "sky"
    else:
        preferences.write_settings(path, {"theme": "mint"})
        assert preferences.read_settings(path)["theme"] == "mint"
    assert len(pauses) == retries
    assert len(writes) == retries + 1
    assert all(not stage.exists() for stage in writes)
    assert other.read_bytes() == b"other writer"
