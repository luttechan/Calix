import sys
from pathlib import Path

import pytest

from learning_calendar import focus_admin

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows DPAPI")
def test_growth_admin_is_local_gated_and_reversible(tmp_path, monkeypatch):
    password = "Local test credential"
    administrator = EngineAPI(tmp_path)
    moments = [1.]
    monkeypatch.setattr(focus_admin, "monotonic", lambda: moments[0])
    try:
        with pytest.raises(ValueError, match="Developer Mode"):
            administrator.dispatch("focus.admin.status", {})
        administrator.settings.update(developer_mode=True, developer_acknowledged=True)
        assert administrator.dispatch("focus.admin.status", {})["enabled"] is False
        with pytest.raises(ValueError, match="unavailable"):
            administrator.dispatch("focus.admin.set", {"level": 7, "password": password})
        focus_admin.provision(tmp_path, password)
        assert password.encode() not in (tmp_path / focus_admin.FILENAME).read_bytes()
        assert administrator.dispatch("focus.admin.status", {})["enabled"] is True
        with pytest.raises(ValueError, match="Incorrect"):
            administrator.dispatch("focus.admin.set", {"level": 7, "password": "Wrong test credential"})
        with pytest.raises(ValueError, match="Wait"):
            administrator.dispatch("focus.admin.set", {"level": 7, "password": password})
        moments[0] += 2
        with pytest.raises(ValueError, match="Invalid growth"):
            administrator.dispatch("focus.admin.set", {"level": 200, "password": password})
        forced = administrator.dispatch("focus.admin.set", {"level": 7, "password": password})
        assert (forced["tier"], forced["growth"]) == (7, 0)
        assert administrator.dispatch("focus.rewards", {})["tier"] == 7
        automatic = administrator.dispatch("focus.admin.set", {"level": None, "password": password})
        assert (automatic["tier"], automatic["growth"]) == (0, 0)
    finally:
        administrator.close()
