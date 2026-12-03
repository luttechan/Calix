from hashlib import sha256
import json
import sys
from pathlib import Path

import pytest

from learning_calendar import focus_admin

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows DPAPI")
def test_growth_tester_requires_live_approved_token_and_explicit_enable(tmp_path, monkeypatch):
    tester = EngineAPI(tmp_path)
    executable = tmp_path / "token.exe"
    binary = b"approved-token"
    executable.write_bytes(binary)
    grant = bytes(range(32))
    monkeypatch.setattr(focus_admin, "GRANT_SHA256", sha256(grant).hexdigest())
    monkeypatch.setattr(focus_admin, "TOKEN_SHA256", sha256(binary).hexdigest())
    monkeypatch.setattr(focus_admin, "TOKEN_SIZE", len(binary))
    monkeypatch.setattr(focus_admin, "_process_image", lambda pid: executable if pid == 17 else None)
    monkeypatch.setattr(focus_admin, "time", lambda: 100.0)
    ticket = tmp_path / "focus-tester-17.dpapi"

    def pulse(at=100, proof=grant):
        record = json.dumps({"exe": str(executable), "grant": proof.hex(), "time": at})
        ticket.write_bytes(focus_admin._protect(record.encode()))

    def points(operation, amount):
        return tester.dispatch("focus.admin.points", {"operation": operation, "amount": amount})

    try:
        with pytest.raises(ValueError, match="Developer Mode"):
            tester.dispatch("focus.admin.enable", {})
        tester.settings.update(developer_mode=True, developer_acknowledged=True)
        (tmp_path / "focus-admin.dpapi").write_bytes(focus_admin._protect(grant))
        with pytest.raises(ValueError, match="select Enable"):
            tester.dispatch("focus.admin.enable", {})
        pulse(at=95)
        with pytest.raises(ValueError, match="select Enable"):
            tester.dispatch("focus.admin.enable", {})
        pulse(proof=b"wrong")
        with pytest.raises(ValueError, match="select Enable"):
            tester.dispatch("focus.admin.enable", {})
        pulse()
        assert not tester.dispatch("focus.admin.status", {})["enabled"]
        with pytest.raises(ValueError, match="select Enable"):
            points("add", 20)
        assert tester.dispatch("focus.admin.enable", {})["enabled"]

        initial = tester.dispatch("focus.rewards", {})
        assert points("add", 20)["paidBalance"] == 20
        assert points("remove", 3)["paidBalance"] == 17
        with pytest.raises(ValueError, match="exceeds"):
            points("remove", 18)
        with pytest.raises(ValueError, match="whole point"):
            points("set", True)
        adjusted = points("set", 4)
        assert (adjusted["points"], adjusted["growth"], adjusted["free"]) == (
            initial["points"], initial["growth"], initial["free"]
        )
        assert tester.dispatch("focus.admin.set", {"level": 7})["tier"] == 7
        assert tester.dispatch("focus.admin.set", {"level": None})["tier"] == 0

        def unlock(kind, days):
            return tester.dispatch("focus.admin.unlocks", {"kind": kind, "days": days})

        assert unlock("scenery", 365)["scenery_days"] == 365
        assert unlock("hyper", 300)["hyper_days"] == 300
        assert tester.dispatch("focus.achievements", {})["active_days"] == 0
        with pytest.raises(ValueError, match="whole number"):
            unlock("hyper", 301)
        assert unlock("scenery", None)["scenery_days"] == 0
        assert unlock("hyper", None)["hyper_days"] == 0

        executable.write_bytes(b"tampered-token")
        with pytest.raises(ValueError, match="select Enable"):
            points("set", 0)
        executable.write_bytes(binary)
        assert tester.dispatch("focus.admin.enable", {})["enabled"]
        ticket.unlink()
        assert not tester.dispatch("focus.admin.status", {})["enabled"]
        assert tester.dispatch("focus.rewards", {})["paidBalance"] == 4
    finally:
        tester.close()
