"""T11 — two independent reading histories and an approved Aurora exchange."""
import json
from hashlib import sha256
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar.reader_progress import FILE, reconcile_positions, validate
from learning_calendar.vesper_records import reconcile


DOCUMENT = sha256(b"%PDF-1.7\nTest source text that must remain local").hexdigest()


def point(page, a, v, ms):
    return dict(aurora=a, vesper=v, pageIndex=page, offset=125000, updatedAt=ms)


def test_conflict_resolution_round_trip(tmp_path):
    a, v = tmp_path / "aurora", tmp_path / "vesper"
    one = {DOCUMENT: [point(8, 1, 0, 101)]}
    reconcile_positions(a, one)
    reconcile_positions(v, reconcile_positions(a, {}))
    # Both devices went offline. An older wall clock is not a losing vote.
    local = point(0, 2, 0, 130)
    mobile = point(3, 1, 1, 23)
    reconcile_positions(a, {DOCUMENT: [local]})
    reconcile_positions(v, {DOCUMENT: [mobile]})
    now = reconcile_positions(a, reconcile_positions(v, {}))
    assert reconcile_positions(v, now) == now == {DOCUMENT: [local, mobile]}
    chosen = point(3, 3, 1, 144)
    assert reconcile_positions(v, reconcile_positions(a, {DOCUMENT: [chosen]})) == {DOCUMENT: [chosen]}
    # No resurrection when an older transfer is retried.
    for folder in (a, v):
        assert reconcile_positions(folder, now) == {DOCUMENT: [chosen]}
    # Independently reaching the same location merges without a conflict.
    same = point(3, 2, 2, 153)
    assert reconcile_positions(a, {DOCUMENT: [same]}) == {DOCUMENT: [point(3, 3, 2, 153)]}


def test_approved_only_and_no_pdf_payload(tmp_path):
    api = EngineAPI(tmp_path / "profile")
    api.reader_library = tmp_path / "reader"
    try:
        offer = {"changes": {}, "readerVersion": 1, "readerProgress": {DOCUMENT: [point(1, 0, 1, 40)]}}
        assert "readerProgress" not in reconcile(api, offer)
        assert not api.reader_library.exists()
        assert "readerProgress" not in reconcile(api, {"changes": {}}, share_reader=True)
        response = reconcile(api, offer, share_reader=True)
        assert response["readerProgress"] == offer["readerProgress"]
        assert response["readerSkipped"] is False
        path = api.reader_library / FILE
        before = path.read_bytes()
        assert json.loads(before) == offer["readerProgress"]
        assert b"%PDF" not in before and b"path" not in before and b"text" not in before
        offer["readerProgress"][DOCUMENT][0]["path"] = "C:/private/not-for-transfer.pdf"
        reject = reconcile(api, offer, share_reader=True)
        assert "readerProgress" not in reject and reject["readerSkipped"]
        assert path.read_bytes() == before
        path.write_bytes(b"oops")
        offer["readerProgress"] = {}
        reject = reconcile(api, offer, share_reader=True)
        assert "readerProgress" not in reject and reject["readerSkipped"]
        assert path.read_bytes() == b"oops"
    finally:
        api.close()


def test_no_position_disclosure_or_silent_deletion(tmp_path):
    for row in (dict(offset=1.5), dict(updatedAt=0), dict(pageIndex=True), dict(pageIndex=20_000),
                dict(offset=1_000_001), dict(aurora=-1), dict(quote="private"), dict(text="private")):
        with pytest.raises(ValueError):
            validate({DOCUMENT: [{**point(8, 1, 0, 101), **row}]})
    for raw in (None, [], {DOCUMENT: []}, {"lecture.pdf": [point(1, 2, 0, 1)]}, {DOCUMENT: [point(1, 0, 0, 1)]}):
        with pytest.raises(ValueError):
            validate(raw)
    initial = {DOCUMENT: [point(2, 2, 0, 12), point(3, 0, 2, 12)]}
    reconcile_positions(tmp_path, initial)
    with pytest.raises(ValueError):
        reconcile_positions(tmp_path, {DOCUMENT: [point(4, 1, 1, 13)]})
    assert reconcile_positions(tmp_path, {}) == initial


def test_reader_only_round_trip_over_approved_encrypted_link(tmp_path, monkeypatch):
    """A progress-only exchange cannot fall back to sharing academic records."""
    import base64
    from http.client import HTTPConnection
    from secrets import token_bytes
    from types import SimpleNamespace
    from urllib.parse import parse_qs, urlsplit

    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from learning_calendar import vesper_transfer

    # This fixture has no school, calendar or grades store, by design.
    api = SimpleNamespace(reader_library=tmp_path)
    local, mobile = point(8, 2, 0, 302), point(2, 1, 1, 303)
    reconcile_positions(tmp_path, {DOCUMENT: [local]})
    monkeypatch.setattr(vesper_transfer, "local_address", lambda address: address == "127.0.0.1")
    transfer = vesper_transfer.Transfer("127.0.0.1", "b" * 32)
    try:
        params = parse_qs(urlsplit(transfer.code()["uri"]).query)
        key = AESGCM(base64.urlsafe_b64decode(params["key"][0] + "="))

        def send(action, body, status=200):
            aad = f"calix-vesper-v3:{action}".encode()
            nonce = token_bytes(12)
            data = nonce + key.encrypt(nonce, json.dumps(body).encode(), aad)
            connection = HTTPConnection("127.0.0.1", int(params["port"][0]), timeout=3)
            try:
                connection.request("POST", "/" + action, data, {"Content-Type": "application/octet-stream"})
                response = connection.getresponse()
                raw = response.read()
                assert response.status == status
                if status == 200:
                    return json.loads(key.decrypt(raw[:12], raw[12:], b"calix-vesper-v3:reply"))
            finally:
                connection.close()

        token = {"receipt": "f" * 32}
        offer = dict(token, name="Calix Vesper", changes={}, readerVersion=1,
                     readerProgress={DOCUMENT: [mobile]})
        send("reader-offer", dict(offer, filename="notes.pdf"), 400)
        send("reader-offer", dict(offer, changes={"lesson": {}}), 400)
        send("offer", dict(offer, readerOnly=True), 400)
        assert transfer.status()["phase"] == "waiting"
        assert send("reader-offer", offer)["phase"] == "approval"
        assert transfer.status()["readerOnly"]
        assert "snapshot" not in send("result", token)
        with pytest.raises(ValueError):
            transfer.approve(lambda packet: reconcile(api, packet, share_reader=False))
        assert reconcile_positions(tmp_path, {}) == {DOCUMENT: [local]}
        status = transfer.approve(lambda packet: reconcile(api, packet, share_reader=True))
        assert status["readerConflicts"] == 1
        response = send("result", token)["snapshot"]
        assert response == dict(records={}, conflicts=[], school=[], attendance=[], owner="", mainTerm="",
                                readerVersion=1, readerSkipped=False, readerProgress={DOCUMENT: [local, mobile]})
        assert send("received", token)["phase"] == "received"
    finally:
        transfer.close()
