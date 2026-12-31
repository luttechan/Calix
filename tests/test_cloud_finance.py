"""Aurora ledger sync against the local, encrypted multi-device test server."""
from copy import deepcopy
from uuid import uuid4

import pytest

from learning_calendar import cloud_finance as finance, household, work_pay
from learning_calendar.calix_cloud_client import CloudError
from test_account_profiles import (ADA, add, login, pc, restart, send, server, snap, sync, times, _take)
from test_household import (ACCOUNT, AWARD, DAY, JOB, account, award, entry, job, product, shift)


def enable(api, on=True):
    reply = send(api, "consent", version=snap.NOTICE, allowed=True, age=True, transfer=True, finance=on)
    assert reply["state"] == "saved"
    assert api.dispatch("cloud.privacy", {})["finance"] is on


def sample():
    book = {table: [] for table in household.TABLES}
    book["accounts"].append(account())
    book["entries"].append(entry(account=ACCOUNT))
    book["plans"].append(dict(id=uuid4().hex, name="월세", kind="out", amount=300000, category="주거",
                              account=ACCOUNT, start=DAY, end="", interval=1, archived=False))
    book["awards"].append(award())
    book["tuition"].append(dict(id=uuid4().hex, term="2027-1", amount=4000000, loans=2000000))
    book["budgets"].append(dict(id=uuid4().hex, month="2027-01", category="식비", amount=250000))
    book["products"].append(product(account=ACCOUNT))
    return finance.validate(dict(household=book, work_pay=dict(jobs=[job()], shifts=[shift()],
                                                             rates={"2027:campus": 13500})))


def save(api, value):
    with api.store.db:
        household.restore(api.store, value["household"])
        work_pay.restore(api.store, value["work_pay"])


def pair(pc):
    a, b = pc("home"), pc("lab")
    for machine in (a, b):
        enable(machine)
        login(machine)
    save(a, sample())
    assert sync(a)["state"] == "uploaded"
    assert sync(b)["state"] == "downloaded"
    assert finance.capture(a.store) == finance.capture(b.store)
    return a, b


def test_ledger_sync_private_by_default_then_three_pcs_and_restart(pc, server):
    a, b, c = pc("home"), pc("lab"), pc("library")
    for machine in a, b, c:
        login(machine)
    original = sample()
    save(a, original)
    assert finance.capture(a.store) is None
    assert "finance" not in snap.capture(a.store, a, records_only=True)["records"]["transfer"]
    assert sync(a)["state"] == "uploaded"
    enable(b)
    assert not sync(b).get("error")
    assert finance.capture(b.store) is None
    enable(a)
    assert not sync(a).get("error")
    assert "가계부 비공개" not in str(server.saved) + str(server.chunks)
    assert sync(b)["state"] == "downloaded"
    assert finance.capture(b.store) == original
    # A third machine can update non-financial data without seeing or wiping the book.
    private = sample()
    private["household"]["entries"][0]["note"] = "local only"
    save(c, private)
    add(c, 123)
    assert not sync(c).get("error")
    assert household.export_local(c.store) == private["household"]
    assert not sync(a).get("error")
    assert times(a) == [123]
    assert finance.capture(a.store) == original
    restart(b)
    b = pc("lab")
    assert finance.capture(b.store) == original
    assert not sync(b).get("error")
    count = len(server.writes)
    assert all(sync(device)["state"] == "current" for device in (a, b, c))
    assert len(server.writes) == count


def test_consent_reenable_never_uses_a_skipped_server_book_as_local_baseline(pc, server):
    a, b = pair(pc)
    enable(b, False)
    other = finance.capture(a.store)
    other["household"]["entries"][0]["amount"] = 9850
    save(a, other)
    assert not sync(a).get("error")
    assert not sync(b).get("error")
    assert household.export_local(b.store)["entries"][0]["amount"] == 120000
    enable(b)
    result = sync(b)
    assert result["conflict"]["reason"] == "financeConflict"
    assert not _take(b, result, "download").get("error")
    assert finance.capture(b.store) == other


def test_independent_edits_omissions_and_soft_deletes(pc, server):
    a, b = pair(pc)
    x, y = finance.capture(a.store), finance.capture(b.store)
    x["household"]["entries"][0]["amount"] = 8800
    x["household"]["entries"].append(entry(id=uuid4().hex, amount=321))
    x["work_pay"]["rates"].clear()
    y["household"]["entries"][0]["note"] = "카페"
    y["household"]["entries"].append(entry(id=uuid4().hex, amount=123))
    y["work_pay"]["shifts"][0]["reason"] = "sick"
    y["work_pay"]["rates"]["2028"] = 12500
    y["household"]["plans"].clear()
    save(a, x)
    save(b, y)
    assert not sync(a).get("error")
    assert not sync(b).get("error")
    assert not sync(a).get("error")
    result = finance.capture(a.store)
    assert result == finance.capture(b.store)
    rows = result["household"]["entries"]
    assert sorted(e["amount"] for e in rows) == [123, 321, 8800]
    assert rows[0]["note"] == "카페"
    assert result["household"]["plans"] == x["household"]["plans"]
    assert result["work_pay"]["rates"] == {"2028": 12500}
    assert result["work_pay"]["shifts"][0]["reason"] == "sick"
    rows[0]["removed"] = True
    save(a, result)
    assert not sync(a).get("error")
    assert not sync(b).get("error")
    assert finance.capture(b.store) == result


@pytest.mark.parametrize("direction,expected", [("upload", 32000), ("download", 15000)])
def test_finance_choice_uses_only_disputed_field(pc, server, direction, expected):
    a, b = pair(pc)
    for machine, amount in ((a, 15000), (b, 32000)):
        data = finance.capture(machine.store)
        data["household"]["entries"][0]["amount"] = amount
        data["household"]["entries"].append(entry(id=uuid4().hex, amount=amount + 1))
        save(machine, data)
    assert not sync(a).get("error")
    result = sync(b)
    assert result["conflict"]["reason"] == "financeConflict"
    assert result["conflict"]["pc"]["entries"] == 2
    assert "가계부 비공개" not in str(result)
    assert not _take(b, result, direction).get("error")
    assert not sync(a).get("error")
    assert finance.capture(a.store) == finance.capture(b.store)
    assert sorted(e["amount"] for e in household.export_local(a.store)["entries"]) == sorted([15001, 32001, expected])


def test_overlaps_refuse_write_and_stale_previews_cancel(pc, server):
    a, b = pair(pc)
    for machine, start in ((a, "14:00"), (b, "15:00")):
        data = finance.capture(machine.store)
        data["work_pay"]["shifts"].append(shift(id=uuid4().hex, day="2027-01-02", start=start))
        save(machine, data)
    assert not sync(a).get("error")
    previous = deepcopy(server.saved[ADA])
    result = sync(b)
    assert result.get("error") == "financeReview", result
    assert server.saved[ADA] == previous
    assert finance.capture(b.store) == data
    data["work_pay"]["shifts"][-1]["reason"] = "cancelled"
    save(b, data)
    preview = send(b, "check", reconcile=True, display={})
    data["household"]["entries"][0]["amount"] = 5000
    save(b, data)
    result = send(b, "apply", token=preview["token"], display={}, reconcile=True)
    assert result.get("error") == "stale"
    assert server.saved[ADA] == previous
    assert finance.capture(b.store) == data


def test_receipts_installments_and_pay_changes():
    base = sample()
    a, b = deepcopy(base), deepcopy(base)
    for copy, day, amount in ((a, "2027-02-01", 70000), (b, "2027-02-02", 50000)):
        uid = uuid4().hex
        copy["household"]["entries"].append(entry(id=uid, amount=amount, day=day, origin="award", ref=AWARD, stamp=uid))
        copy["household"]["entries"].append(entry(id=uuid4().hex, amount=300000, kind="out", origin="rule",
                                                ref=base["household"]["plans"][0]["id"], stamp="2027-02-03"))
        terms = copy["work_pay"]["jobs"][0]["terms"]
        terms.append({**terms[0], "from":day, "minimum":False, "amount":amount})
        finance.validate(copy)
    combined = finance.merge(a, b, base)
    assert len(combined["work_pay"]["jobs"][0]["terms"]) == 3
    active = [e for e in combined["household"]["entries"] if not e["removed"]]
    assert len(active) == 4
    assert combined["household"]["awards"][0]["state"] == "paid"
    assert combined["household"]["awards"][0]["payment"] == "2027-02-02"
    b["household"]["entries"][1]["amount"] += 1
    with pytest.raises(CloudError, match="financeReview"):
        finance.merge(a, b, base)


def test_natural_keys_and_invalid_records():
    a = sample()
    b = deepcopy(a)
    for key in "budgets", "tuition":
        b["household"][key][0]["id"] = uuid4().hex
    combined = finance.merge(a, b, None)
    assert combined == b
    b["household"]["entries"][0].update(origin="job", ref=uuid4().hex, stamp="2027-01")
    with pytest.raises(CloudError, match="invalid"):
        finance.validate(b)
    with pytest.raises(CloudError, match="invalid"):
        finance.validate(dict(a, token=JOB))
