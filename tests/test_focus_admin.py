from hashlib import sha256
import json
import sys
from pathlib import Path

import pytest

from learning_calendar import focus_admin

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows DPAPI")
def test_growth_tester_requires_live_token_and_processes_only_its_requests(tmp_path, monkeypatch):
    tester = EngineAPI(tmp_path)
    executable = tmp_path / "token.exe"
    binary = b"approved-token"
    executable.write_bytes(binary)
    grant = bytes(range(32))
    monkeypatch.setattr(focus_admin, "GRANT_SHA256", sha256(grant).hexdigest())
    monkeypatch.setattr(focus_admin, "APPROVED_TOKENS", {len(binary): sha256(binary).hexdigest()})
    monkeypatch.setattr(focus_admin, "_process_image", lambda pid: executable if pid == 17 else None)
    monkeypatch.setattr(focus_admin, "time", lambda: 100.0)
    ticket = tmp_path / "focus-tester-17.dpapi"
    request = ticket.with_suffix(".request")
    reply = ticket.with_suffix(".response")

    def pulse(at=100, proof=grant):
        record = json.dumps({"exe": str(executable), "grant": proof.hex(), "time": at})
        ticket.write_bytes(focus_admin._protect(record.encode()))

    def send(action, value):
        record = {"id": "f" * 32, "grant": grant.hex(), "time": 100, "action": action, "value": value}
        request.write_bytes(focus_admin._protect(json.dumps(record).encode()))
        outcome = tester.dispatch("focus.admin.poll", {})
        assert outcome["enabled"] and not request.exists()
        result = json.loads(focus_admin._protect(reply.read_bytes(), decrypt=True))
        assert result["id"] == record["id"]
        return result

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
        assert tester.dispatch("focus.admin.enable", {})["enabled"]
        with pytest.raises(ValueError, match="Unknown Growth Tester"):
            tester.dispatch("focus.admin.points", {"operation": "set", "amount": 999})

        initial = tester.dispatch("focus.rewards", {})
        assert send("add", 20)["status"]["balance"] == 20
        assert send("remove", 3)["status"]["balance"] == 17
        assert "exceeds" in send("remove", 18)["error"]
        assert "whole point" in send("set", True)["error"]
        assert send("set", 4)["status"]["balance"] == 4
        adjusted = tester.dispatch("focus.rewards", {})
        assert (adjusted["points"], adjusted["growth"], adjusted["free"]) == (
            initial["points"], initial["growth"], initial["free"]
        )
        assert send("level", 7)["status"]["level"] == 7
        assert send("level", None)["status"]["level"] is None
        assert send("scenery", 365)["status"]["scenery"] == 365
        assert send("hyper", 300)["status"]["hyper"] == 300
        assert "oath" not in tester.dispatch("focus.achievements", {})
        assert send("oath", 1000)["status"]["oath"] == 1000
        assert tester.dispatch("focus.achievements", {})["oath"]["rank"] == 1
        assert send("oath", 2500)["status"]["oath"] == 2500
        assert tester.dispatch("focus.achievements", {})["oath"]["rank"] == 2
        assert send("oath", 5000)["status"]["oath"] == 5000
        progress = tester.dispatch("focus.achievements", {})
        assert progress["oath"]["rank"] == 3 and progress["oath"]["preview"]
        assert progress["total_seconds"] == 0
        assert "whole number" in send("oath", 5001)["error"]
        assert send("oath", None)["status"]["oath"] is None
        assert "oath" not in tester.dispatch("focus.achievements", {})
        assert tester.dispatch("focus.achievements", {})["active_days"] == 0
        assert "whole number" in send("hyper", 301)["error"]
        assert send("scenery", None)["status"]["scenery"] is None
        assert send("hyper", None)["status"]["hyper"] is None
        executable.write_bytes(b"tampered-token")
        request.write_bytes(b"untrusted")
        assert not tester.dispatch("focus.admin.poll", {})["enabled"]
        executable.write_bytes(binary)
        assert tester.dispatch("focus.admin.enable", {})["enabled"]
        ticket.unlink()
        assert not tester.dispatch("focus.admin.status", {})["enabled"]
        assert tester.dispatch("focus.rewards", {})["paidBalance"] == 4
    finally:
        tester.close()
