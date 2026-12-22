import json

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from learning_calendar import qa_badge


def test_qa_grant_belongs_to_one_windows_recipient(tmp_path, monkeypatch):
    key = Ed25519PrivateKey.generate()
    code = "a" * 64
    monkeypatch.setattr(qa_badge, "PUBLIC_KEY", key.public_key().public_bytes_raw())
    monkeypatch.setattr(qa_badge, "recipient_code", lambda: code)
    grant = {"recipient": code, "signature": key.sign(qa_badge.grant_message(code)).hex()}
    assert not qa_badge.has_qa_badge(tmp_path)
    path = tmp_path / qa_badge.FILENAME
    path.write_text(json.dumps(grant), encoding="utf-8")
    receipt = qa_badge.qa_badge_receipt(tmp_path)
    assert receipt and qa_badge.has_qa_badge(tmp_path)
    assert not qa_badge.validate_grant(path.read_bytes(), "b" * 64)
    grant["signature"] = "00" * 64
    path.write_text(json.dumps(grant), encoding="utf-8")
    assert not qa_badge.has_qa_badge(tmp_path)
