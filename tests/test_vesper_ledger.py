"""Check Vesper's optional ledger against a real temporary EngineAPI and a fake mailbox."""
from copy import deepcopy

import pytest

from learning_calendar import calix_cloud_client as client
from learning_calendar import cloud_finance, cloud_snapshot as snap, vesper_cloud as mobile
from test_calix_cloud import UID, call, devices, login
from test_cloud_finance import sample, save


def consent(api, *, include=True, finance=True):
    status = call(api, "consent", version=snap.NOTICE, allowed=True, transfer=True, age=True,
                  health=False, finance=finance, vesperFinance=include)
    assert status["state"] == "saved"
    assert call(api, "privacy")["vesperFinance"] is (include and finance)


def test_phone_ledger_is_a_separate_grant(devices):
    pc, untouched, _ = devices
    data = sample()
    save(pc, data)
    for enabled, phone in ((False, False), (True, False), (False, True), (True, True), (True, False)):
        consent(pc, include=phone, finance=enabled)
        packet = mobile.capture(pc, {}, [])
        if enabled and phone:
            assert packet["extra"]["finance"] == data
            assert packet["versions"]["finance/ledger"] == client.fingerprint(data)
        else:
            assert "finance" not in packet["extra"]
            assert "finance/ledger" not in packet["versions"]
        assert "finance" not in mobile.capture(untouched, {}, [])["extra"]
    assert cloud_finance.capture(pc.store) == data


@pytest.mark.parametrize("reason", ["revoked", "stale", "invalid", "absent", "duplicate", "badID"])
def test_phone_edit_never_replaces_a_changed_or_private_book(devices, reason):
    api = devices[0]
    consent(api)
    data = sample()
    save(api, data)
    change = deepcopy(data)
    change["household"]["entries"][0]["amount"] = 34567
    base = client.fingerprint(data)
    if reason == "stale":
        base = "a" * 64
    elif reason == "revoked":
        consent(api, include=False)
    elif reason == "invalid":
        change["work_pay"]["shifts"][0]["job"] = "z"
    elif reason == "absent":
        change = None
    elif reason == "duplicate":
        change["household"]["entries"] *= 2
    with pytest.raises(ValueError), api.store.db:
        mobile._apply_ledger(api.store, "ledger" if reason != "badID" else "other", base, change)
    assert cloud_finance.capture(api.store) == data


def test_authenticated_ledger_exchange_and_replay(devices, monkeypatch):
    pc, _, _ = devices
    login(pc)
    consent(pc)
    data = sample()
    save(pc, data)
    box = {"revision": 0}

    def rpc(path, payload, token):
        assert token == "test-access"
        if path.endswith("mobile_read"):
            return box.copy()
        assert path.endswith("mobile_write") and box["revision"] == payload["p_expected"]
        box.update(revision=box["revision"] + 1, side="aurora", body=payload["p_body"])
        return box["revision"]

    monkeypatch.setattr(client, "request", rpc)
    key = call(pc, "mobile", confirm=True)["mobileKey"]
    packet = mobile.unseal(box, key, UID)
    assert packet["extra"]["finance"] == data
    base = packet["versions"]["finance/ledger"]

    def request(revision, changes):
        offer = {"receipt": f"ledger-{revision}", "changes": {}}
        edit = dict(kind="finance", id="ledger", base=base, value=changes)
        reply = dict(workspace=packet["workspace"], offer=offer, edits=[edit])
        box.update(revision=revision, side="vesper", body=mobile.seal(reply, key, UID, "vesper", revision))
        status = call(pc, "mobile", confirm=True)
        assert status["state"] == "mobileSaved", status.get("error")
        synced = mobile.unseal(box, key, UID)
        assert synced["acknowledged"] == offer["receipt"]
        return synced

    changed = deepcopy(data)
    changed["household"]["entries"][0]["amount"] = 84000
    changed["work_pay"]["rates"]["2027:campus"] = 16800
    changed["work_pay"]["shifts"][0]["reason"] = "deleted"
    ack = request(2, changed)
    assert ack["extra"]["finance"] == changed
    assert not ack["snapshot"]["conflicts"]
    assert ack["versions"]["finance/ledger"] != base
    assert cloud_finance.capture(pc.store) == changed
    assert list(pc.folder.glob("recovery-vesper-*.calix"))
    assert not request(4, changed)["snapshot"]["conflicts"]
    old = request(6, data)
    assert "planner/finance/ledger" in old["snapshot"]["conflicts"]
    assert cloud_finance.capture(pc.store) == changed


def test_ledger_missing_rows_do_not_mean_delete(devices):
    pc = devices[0]
    consent(pc)
    data = sample()
    save(pc, data)
    incoming = deepcopy(data)
    incoming["household"]["entries"].clear()
    incoming["work_pay"]["shifts"].clear()
    with pc.store.db:
        mobile._apply_ledger(pc.store, "ledger", client.fingerprint(data), incoming)
    assert cloud_finance.capture(pc.store) == data
