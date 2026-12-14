from hashlib import sha256
import json
from itertools import count
import sys
from pathlib import Path

import pytest

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from learning_calendar import focus_admin, master_protocol, qa_badge

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows DPAPI")
def test_master_kit_requires_its_live_signed_process_and_blocks_old_tester(tmp_path, monkeypatch):
    tester = EngineAPI(tmp_path)
    executable = tmp_path / "kit.exe"
    binary = b"approved-kit"
    executable.write_bytes(binary)
    key = Ed25519PrivateKey.generate()
    monkeypatch.setattr(focus_admin, "_host_identity", lambda pid: key.public_key().public_bytes_raw() if pid == 17 else None)
    monkeypatch.setattr(focus_admin, "APPROVED_KIT_SHA256", sha256(binary).hexdigest())
    initial_start_time = (1, 0)
    start_time = initial_start_time
    monkeypatch.setattr(focus_admin, "_process_identity", lambda pid: (executable, start_time) if pid == 17 else None)
    monkeypatch.setattr(focus_admin, "time", lambda: 100.0)
    legacy = tmp_path / "focus-tester-17.dpapi"
    ticket = tmp_path / f"{master_protocol.PREFIX}17.dpapi"
    request = ticket.with_suffix(".request")
    reply = ticket.with_suffix(".response")
    sequence = count(1)

    def pulse(at=100, signer=key):
        master_protocol.write_signed(ticket, {"kind": "pulse", "pid": 17, "exe": str(executable), "time": at}, signer)

    def send(action, value):
        identifier = f"{next(sequence):032x}"
        record = {"kind": "request", "pid": 17, "id": identifier, "time": 100, "action": action, "value": value}
        master_protocol.write_signed(request, record, key)
        outcome = tester.dispatch("focus.admin.poll", {})
        assert outcome["enabled"] and not request.exists()
        result = json.loads(focus_admin._protect(reply.read_bytes(), decrypt=True))
        assert result["id"] == identifier
        return result

    monkeypatch.setattr(qa_badge, "recipient_code", lambda: "a" * 64)
    qa_request = ticket.with_suffix(".qa-request")

    def send_qa(action):
        record = {"kind": "request", "pid": 17, "id": f"{next(sequence):032x}", "time": 100,
                  "action": action, "value": None}
        master_protocol.write_signed(qa_request, record, key)
        return tester.dispatch("focus.qa.status", {})

    try:
        with pytest.raises(ValueError, match="Developer Mode"):
            tester.dispatch("focus.admin.enable", {})
        pulse()
        assert send_qa("qa-grant")
        assert tester.dispatch("focus.orchard.badges", {})["qa_tester"]
        assert send_qa("qa-revoke") is None
        executable.write_bytes(b"tampered-token")
        assert send_qa("qa-grant") is None
        executable.write_bytes(binary)
        qa_request.unlink()
        ticket.unlink()
        tester.settings.update(developer_mode=True, developer_acknowledged=True)
        legacy.write_bytes(focus_admin._protect(json.dumps({"exe":str(executable),"grant":"00","time":100}).encode()))
        with pytest.raises(ValueError, match="연결 대기"):
            tester.dispatch("focus.admin.enable", {})
        pulse(at=93)
        with pytest.raises(ValueError, match="연결 대기"):
            tester.dispatch("focus.admin.enable", {})
        pulse(signer=Ed25519PrivateKey.generate())
        with pytest.raises(ValueError, match="연결 대기"):
            tester.dispatch("focus.admin.enable", {})
        pulse()
        assert not tester.dispatch("focus.admin.status", {})["enabled"]
        assert not tester.dispatch("focus.developer.badge", {})
        assert tester.dispatch("focus.admin.enable", {})["enabled"]
        assert tester.dispatch("focus.developer.badge", {})
        badges = tester.dispatch("focus.orchard.badges", {})
        assert badges["overrides"]["calix-developer"] == "grant"
        assert not badges["qa_tester"]
        with pytest.raises(ValueError, match="Unknown Calix Master Developer Kit"):
            tester.dispatch("focus.admin.points", {"operation": "set", "amount": 999})

        initial = tester.dispatch("focus.rewards", {})
        assert send("add", 20)["status"]["balance"] == 20
        assert send("remove", 3)["status"]["balance"] == 17
        assert "exceeds" in send("remove", 18)["error"]
        assert "whole point" in send("set", True)["error"]
        assert send("set", 4)["status"]["balance"] == 4
        assert send("chests-add", 20)["status"]["boxes"] == 20
        assert send("chests-remove", 3)["status"]["boxes"] == 17
        assert send("chests-set", 4)["status"]["boxes"] == 4
        assert send("status", None)["status"]["rarity"]["transcendent"] == 0.2
        adjusted = tester.dispatch("focus.rewards", {})
        assert (adjusted["points"], adjusted["growth"], adjusted["free"]) == (
            initial["points"], initial["growth"], initial["free"]
        )
        room = {"assistant": "clone"}
        overview = tester.dispatch("focus.home.read", room)
        assert overview["progress"]["fruit"] == 1
        overlook = {**room, "action": "region", "item": "overlook"}
        with pytest.raises(ValueError):
            tester.dispatch("focus.home.interact", overlook)
        assert send("level", 7)["status"]["level"] == 7
        assert tester.dispatch("focus.home.read", room)["progress"]["fruit"] == 8
        assert tester.dispatch("focus.home.interact", overlook)["region"] == "overlook"

        destination = {**room, "action": "space", "item": "rima-caeli"}
        assert send("level", 8)["status"]["visibleLevel"] == 9
        assert not tester.dispatch("focus.home.read", room)["space"]["chapters"]
        with pytest.raises(ValueError):
            tester.dispatch("focus.home.interact", destination)
        assert send("level", 9)["status"]["visibleLevel"] == 10
        chart = tester.dispatch("focus.home.read", room)["space"]
        assert chart["chapters"][0]["destinations"][0]["id"] == "rima-caeli"
        assert tester.dispatch("focus.home.interact", destination)["space"]["current"] == "rima-caeli"

        assert send("level", None)["status"]["level"] is None
        restored = tester.dispatch("focus.home.read", room)
        assert restored["progress"]["fruit"] == 1 and restored["region"] == "orchard"
        assert not restored["space"]["chapters"] and restored["space"]["current"] is None
        restored_rewards = tester.dispatch("focus.rewards", {})
        assert (restored_rewards["earnedTier"], restored_rewards["growth"]) == (initial["earnedTier"], initial["growth"])
        assert send("scenery", 365)["status"]["scenery"] == 365
        assert send("hyper", 300)["status"]["hyper"] == 300
        assert "oath" not in tester.dispatch("focus.achievements", {})
        assert send("oath", 320)["status"]["oath"] == 320
        assert tester.dispatch("focus.achievements", {})["oath"]["rank"] == 1
        assert send("oath", 700)["status"]["oath"] == 700
        assert tester.dispatch("focus.achievements", {})["oath"]["rank"] == 2
        assert send("oath", 1200)["status"]["oath"] == 1200
        progress = tester.dispatch("focus.achievements", {})
        assert progress["oath"]["rank"] == 3 and progress["oath"]["preview"]
        assert progress["total_seconds"] == 0
        assert "whole number" in send("oath", 1201)["error"]
        assert send("oath", None)["status"]["oath"] is None
        assert "oath" not in tester.dispatch("focus.achievements", {})
        assert tester.dispatch("focus.achievements", {})["active_days"] == 0
        assert "whole number" in send("hyper", 301)["error"]
        assert send("scenery", None)["status"]["scenery"] is None
        assert send("hyper", None)["status"]["hyper"] is None
        # The single-instance pipe can be temporarily busy after the initial handshake.
        with monkeypatch.context() as connection:
            connection.setattr(focus_admin, "_host_identity", lambda pid: None)
            assert send("growth-rate", 50)["status"]["score"] == 12
            assert tester.dispatch("focus.admin.status", {})["enabled"]
            assert send("growth-rate", 75)["status"]["score"] == 18
            assert send("status", None)["status"]["score"] == 18
            assert "사이의 수치" in send("growth-rate", 101)["error"]
            assert tester.dispatch("focus.admin.status", {})["enabled"]
        assert tester.dispatch("focus.rewards", {})["growth"] == 0
        assert send("growth-score", 200)["status"]["visibleLevel"] == 4
        assert send("growth-score", None)["status"]["visibleLevel"] == 1
        assert send("badge", {"badge":"hardcore-5", "state":"grant"})["status"]["overrides"] == {"calix-developer":"grant", "hardcore-5":"grant"}
        assert send("badge", {"badge":"hardcore-5", "state":"revoke"})["status"]["overrides"] == {"calix-developer":"grant", "hardcore-5":"revoke"}
        assert send("badge", {"badge":"hardcore-5", "state":"auto"})["status"]["overrides"] == {"calix-developer":"grant"}
        assert "배지" in send("badge", {"badge":"unknown", "state":"grant"})["error"]
        # A recycled PID cannot inherit a previously authenticated key.
        start_time = (1, 1)
        assert not tester.dispatch("focus.admin.status", {})["enabled"]
        start_time = initial_start_time
        assert tester.dispatch("focus.admin.enable", {})["enabled"]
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


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows file sharing")
def test_kit_packet_retries_when_a_reader_blocks_heartbeat_replacement(tmp_path, monkeypatch):
    path = tmp_path / "pulse"
    path.write_bytes(b"previous")
    reader = path.open("rb")
    waits = []

    def release_reader(delay):
        waits.append(delay)
        reader.close()

    with reader:
        monkeypatch.setattr(master_protocol, "sleep", release_reader)
        master_protocol.write_packet(path, b"next")

    assert len(waits) == 1
    assert path.read_bytes() == b"next"
    assert list(tmp_path.iterdir()) == [path]


@pytest.mark.skipif(sys.platform != "win32", reason="Uses Windows DPAPI")
def test_live_kit_recovers_delayed_heartbeat_without_using_it_to_authorize_requests(tmp_path, monkeypatch):
    key = Ed25519PrivateKey.generate()
    executable = tmp_path / "kit.exe"
    executable.write_bytes(b"approved-kit")
    monkeypatch.setattr(focus_admin, "APPROVED_KIT_SHA256", sha256(executable.read_bytes()).hexdigest())
    monkeypatch.setattr(focus_admin, "_host_identity", lambda pid: key.public_key().public_bytes_raw())
    monkeypatch.setattr(focus_admin, "_process_identity", lambda pid: (executable, (1, 0)))
    now = 100.0
    monkeypatch.setattr(focus_admin, "time", lambda: now)
    monkeypatch.setattr(focus_admin, "monotonic", lambda: now)
    admin = focus_admin.FocusAdmin(tmp_path)
    ticket = tmp_path / f"{master_protocol.PREFIX}17.dpapi"
    request = ticket.with_suffix(".request")

    def pulse():
        master_protocol.write_signed(ticket, {"kind": "pulse", "pid": 17, "exe": str(executable), "time": now}, key)

    pulse()
    admin.enable()
    now += 7
    master_protocol.write_signed(request, {"kind": "request", "pid": 17, "id": "f" * 32,
                                            "time": now, "action": "status", "value": None}, key)
    assert admin.enabled()
    assert admin.poll(None, True) == {"enabled": True, "changed": False, "issue": "pulse-delay"}
    assert request.exists()
    pulse()
    response = admin._request(request, ticket, admin._check_link(verify_file=True)[1].public_key)
    assert response["action"] == "status" and admin.enabled()

    read_signed = focus_admin.read_signed
    sharing_error = PermissionError("The heartbeat is temporarily locked")
    sharing_error.winerror = 32
    with monkeypatch.context() as reader:
        def blocked(path, kind, key):
            if kind == "pulse":
                raise sharing_error
            return read_signed(path, kind, key)

        reader.setattr(focus_admin, "read_signed", blocked)
        assert admin.enabled()
    assert admin.enabled()
    now += focus_admin.PULSE_RETRY_WINDOW + 1
    assert not admin.enabled()
