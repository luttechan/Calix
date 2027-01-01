"""Profile-local finance: ledger and job/shift persistence with rollback tests."""
import copy
import json
from pathlib import Path
import webbrowser

import pytest

from learning_calendar import cloud_snapshot, household as book, local_backup, planner, work_pay as payroll
from learning_calendar.storage import Store

DAY = "2026-12-31"
JOB, SHIFT, ACCOUNT, ENTRY, AWARD, PRODUCT = [str(i) * 32 for i in range(6)]


@pytest.fixture
def store(tmp_path):
    db = Store(tmp_path / "learning.db")
    yield db
    db.close()


def job():
    terms = dict(basis="hour", minimum=True, amount=0, deduction=330, holiday="auto",
                 days=3, normalDays=5, start="16:00", end="21:30", pause=30)
    terms["from"] = "1900-01-01"
    return dict(id=JOB, name="근무지 비공개", kind="job", archived=False, terms=[terms])


def shift(**opts):
    return dict(dict(id=SHIFT, job=JOB, day=DAY, start="16:00", end="21:30", pause=30,
                     pauseAt=150, overtime=None, adjustment=0, done=False, cover=False,
                     reason="", note="최초 기록"), **opts)


def account():
    return dict(id=ACCOUNT, name="내 계좌", kind="bank", opening=1000000, payday=12, archived=False)


def entry(**opts):
    return dict(dict(id=ENTRY, day=DAY, kind="in", title="생활비", amount=120000, principal=0,
                     category="장학금", account="", to="", origin="manual", ref="", stamp="",
                     note="가계부 비공개", removed=False), **opts)


def award(**opts):
    return dict(dict(id=AWARD, name="학부 생활장학", term="2027-1", kind="school", purpose="living", method="cash",
                     state="won", amount=120000, due="2027-01-07", papers="2027-01-14", payment=DAY,
                     documents=False, consent=False, wantsConsent=True, archived=False, note="개인 내용"), **opts)


def product(**opts):
    return dict(dict(id=PRODUCT, kind="saving", name="저금", start=DAY, amount=100000, months=2,
                     rate=330, method="simple", grace=0, tax=1540, support=0, account="", note="", archived=False), **opts)


def call(store, module, change=None, rev=None):
    name = "ledger" if module == book else "workPay"
    context = planner.context(store)
    if change is None:
        return module.dispatch(store, name + ".read", dict(context=context))
    if rev is None:
        rev = call(store, module)["rev"]
    return module.dispatch(store, name + ".change", dict(context=context, change=change, rev=rev))


def write(store, *rows):
    return call(store, book, dict(writes=[dict(table=t, record=r) for t, r in rows]))


@pytest.mark.parametrize("module, method, change", [
    (book, "ledger.read", {"writes": [dict(table="accounts", record=account())]}),
    (payroll, "workPay.read", {"job": job()}),
])
def test_scope_and_revision(store, module, method, change):
    before = call(store, module)
    assert not store.get_meta(module.KEY)
    with pytest.raises(ValueError):
        module.dispatch(store, method, {"context": "other"})
    after = call(store, module, change)
    assert before["rev"] != after["rev"]
    with pytest.raises(ValueError):
        call(store, module, change, before["rev"])
    assert after == call(store, module)


def test_batch_only_modifies_checked_shifts(store):
    call(store, payroll, {"job": job()})
    a, b, c = [shift(id=ch*32, day="2027-01-0"+str(i)) for i, ch in enumerate("abc", 1)]
    before = call(store, payroll, {"addShifts": [a, b, c]})
    changed = [dict(a, reason="deleted"), dict(c, reason="deleted")]
    after = call(store, payroll, {"editShifts": changed})
    assert after["shifts"] == [changed[0], b, changed[1]]
    assert after["jobs"] == before["jobs"]
    with pytest.raises(ValueError):
        call(store, payroll, {"editShifts": [a, c]}, before["rev"])
    assert after == call(store, payroll)
    assert call(store, payroll, {"editShifts": [c, a]})["shifts"] == [a, b, c]


def test_batch_rolls_back_unknown_ids_bad_times_and_conflicts(store):
    call(store, payroll, {"job": job()})
    a, b = shift(), shift(id="b"*32, day="2027-01-01")
    before = call(store, payroll, {"addShifts": [a, b]})
    for change in [
        {"editShifts": [dict(a, done=True), dict(b, id="e"*32)]},
        {"editShifts": [dict(a, done=True), dict(b, pause=900)]},
        {"editShifts": [dict(a, start="22:00", end="04:00"), dict(b, start="03:00")]},
        {"editShifts": [a, dict(a, day="2027-02-01")]},
        {"editShifts": []}, {"addShifts": [a]}, {"shifts": [a, b]},
        {"editShifts": [a], "addShifts": [b]},
    ]:
        with pytest.raises(ValueError):
            call(store, payroll, change)
        assert before == call(store, payroll)
    swapped = [dict(a, day=b["day"]), dict(b, day=a["day"])]
    assert call(store, payroll, {"editShifts": swapped})["shifts"] == swapped


def test_ledger_record_selection_and_restore(store):
    a, b, c = [entry(id=k*32) for k in "abc"]
    before = write(store, ("entries", a), ("entries", b), ("entries", c))
    def status(ids, removed):
        return call(store, book, {"entrySelection": {"ids": [i*32 for i in ids], "removed": removed}})
    for ids in ["", "aa", "ad"]:
        with pytest.raises(ValueError):
            status(ids, True)
        assert call(store, book) == before
    after = status("ac", True)
    assert after["entries"] == [dict(a, removed=True), b, dict(c, removed=True)]
    with pytest.raises(ValueError):
        status("ab", False)
    assert call(store, book) == after
    assert status("ca", False)["entries"] == before["entries"]


def test_shift_collisions_cancel_and_restore(store):
    call(store, payroll, {"job": job()})
    overnight = shift(start="22:00", end="02:00", pauseAt=100, overtime=dict(start="02:00", end="02:50", factor=150,
                     rate=0, pause=0, pauseAt=25))
    second = shift(id="a"*32, day="2027-01-01", start="02:30", end="04:00", pause=0, pauseAt=0)
    with pytest.raises(ValueError, match="겹칩니다"):
        call(store, payroll, {"shifts": [overnight, second]})
    assert not call(store, payroll)["shifts"]
    call(store, payroll, {"shifts": [dict(overnight, reason="sick"), second]})
    with pytest.raises(ValueError, match="겹칩니다"):
        call(store, payroll, {"shifts": [overnight]})
    call(store, payroll, {"shifts": [dict(second, reason="cancelled")]})
    after = call(store, payroll, {"shifts": [dict(overnight, done=True, cover=True)]})
    assert after["shifts"][0]["done"] and after["shifts"][0]["cover"]
    assert after["shifts"][0]["note"] == "최초 기록"
    assert after["shifts"][1]["reason"] == "cancelled"


def test_rates_are_independent_and_restorable(store):
    for key, val in [("2028", 11100), ("2028:offsite", 13350), ("2028:campus", 11400)]:
        call(store, payroll, dict(rate=dict(year=key, value=val)))
    value = call(store, payroll, dict(rate=dict(year="2028:offsite", value=None)))
    assert value["rates"] == {"2028": 11100, "2028:campus": 11400}
    with pytest.raises(ValueError):
        call(store, payroll, dict(rate=dict(year="2028", value=-1)))
    assert call(store, payroll) == value


@pytest.mark.parametrize("changes", [
    dict(day="2026-02-29"), dict(day="2026-12-31+00"), dict(pause=330), dict(pauseAt=301), dict(start="24:00"),
    dict(end="16:00"), dict(done=1), dict(reason="annual"), dict(job="f"*32), dict(unknown=True),
    dict(overtime=dict(start="20:00", end="22:00", pause=0, pauseAt=0, factor=150, rate=0)),
    dict(overtime=dict(start="21:30", end="23:00", pause=0, pauseAt=0, factor=0, rate=0)),
])
def test_invalid_shift_is_not_written(store, changes):
    before = call(store, payroll, {"job": job()})
    with pytest.raises(ValueError):
        call(store, payroll, {"shifts": [shift(**changes)]})
    assert call(store, payroll) == before


def test_award_and_payment_are_atomic(store):
    before = write(store, ("awards", award()))
    cash = entry(origin="award", ref=AWARD)
    for row in [cash, dict(cash, amount=-1), dict(cash, ref=ENTRY)]:
        with pytest.raises(ValueError):
            write(store, ("accounts", account()), ("entries", row))
    assert call(store, book) == before
    paid = write(store, ("entries", cash), ("awards", award(state="paid")))
    assert len(paid["entries"]) == 1 and paid["awards"][0]["state"] == "paid"
    with pytest.raises(ValueError):
        write(store, ("entries", dict(cash, id="b"*32)))
    with pytest.raises(ValueError):
        write(store, ("awards", award(state="paid", amount=125000)))
    assert call(store, book) == paid
    removed = write(store, ("entries", dict(cash, removed=True)), ("awards", award()))
    assert removed["entries"][0]["removed"] and removed["awards"][0]["state"] == "won"
    assert write(store, ("entries", cash), ("awards", award(state="paid")))["entries"] == [cash]


def test_partial_scholarship_preserves_principal_and_reopens_on_reversal(store):
    first = entry(origin="award", ref=AWARD, stamp=ENTRY, amount=55000)
    final = entry(id="d"*32, origin="award", ref=AWARD, stamp="d"*32, amount=65000, day="2027-01-06")
    partial = write(store, ("awards", award()), ("entries", first))
    for row in [final, dict(final, amount=65001), dict(final, stamp="unrelated")]:
        with pytest.raises(ValueError):
            write(store, ("entries", row))
    assert call(store, book) == partial
    with pytest.raises(ValueError):
        write(store, ("awards", award(state="paid")))
    with pytest.raises(ValueError):
        write(store, ("awards", award(state="paid")), ("entries", final))
    full = write(store, ("awards", award(state="paid", payment="2027-01-06")), ("entries", final))
    assert full["awards"][0]["amount"] == 120000
    removed = write(store, ("entries", dict(first, removed=True)), ("awards", award(payment="")))
    assert removed["awards"][0]["state"] == "won"
    restored = write(store, ("entries", first), ("awards", award(state="paid", payment="2027-01-06")))
    assert restored["entries"] == full["entries"]


def test_batch_scholarship_reconciles_partial_payments(store):
    a = entry(origin="award", ref=AWARD, stamp=ENTRY, amount=55000)
    b = entry(id="d"*32, origin="award", ref=AWARD, stamp="d"*32, amount=65000, day="2027-01-06")
    other = entry(id="e"*32, title="식비", kind="out", amount=5200)
    write(store, ("awards", award(state="paid", payment=b["day"])), ("entries", a),
          ("entries", b), ("entries", other))

    def select(removed, *rows):
        data = call(store, book)
        change = {"entrySelection": {"ids": [r["id"] for r in rows], "removed": removed}}
        return call(store, book, change, data["rev"])

    reduced = select(True, a, other)
    assert reduced["awards"][0]["state"] == "won"
    assert reduced["awards"][0]["amount"] == 120000
    assert reduced["entries"][1] == b
    full = select(False, other, a)
    assert full["awards"][0]["state"] == "paid"
    assert full["awards"][0]["payment"] == b["day"]
    assert full["entries"] == [a, b, other]
    assert select(True, a, b)["awards"][0]["payment"] == ""
    assert select(False, b, a)["awards"][0]["payment"] == b["day"]


def test_cashless_scholarships_cannot_post_income(store):
    for a in [award(purpose="tuition", method="discount"), award(purpose="tuition", method="loan"),
              award(purpose="work", kind="work", method="wage")]:
        write(store, ("awards", a))
        with pytest.raises(ValueError):
            write(store, ("awards", dict(a, state="paid")), ("entries", entry(origin="award", ref=AWARD)))
    assert not call(store, book)["entries"]


def test_agenda_does_not_reveal_amounts_people_notes_or_account_labels(store):
    write(store, ("awards", award()), ("accounts", account()), ("products", product()),
          ("entries", entry(account=ACCOUNT, amount=567890)))
    call(store, payroll, {"job": job()})
    agenda = book.dispatch(store, "ledger.agenda", {"context": planner.context(store)})
    assert agenda["awards"][0]["papers"] == "2027-01-14"
    assert "entries" not in agenda
    for text in ["내 계좌", "567890", "생활비", "생활장학", "개인 내용", "비공개", "amount", "opening", "note"]:
        assert text not in json.dumps(agenda, ensure_ascii=False)
    shared = cloud_snapshot.capture(store)
    assert "household" not in shared["records"] and "work_pay" not in shared["records"]
    assert "비공개" not in json.dumps(shared, ensure_ascii=False)


def test_rc06_agenda_skips_unpayable_grace_months_without_amounts(store):
    write(store, ("products", product(kind="loan", method="bullet", rate=0, tax=0, months=6)))
    agenda = book.dispatch(store, "ledger.agenda", {"context": planner.context(store)})
    assert agenda["products"] == [dict(id=PRODUCT, kind="loan", start=DAY, months=6, firstPayment=6)]


def test_card_payment_controls_calendar_without_disclosing_its_amount(store):
    card = dict(account(), kind="credit", opening=-10000)
    bill = entry(kind="transfer", origin="card", ref=ACCOUNT, to=ACCOUNT, stamp="2026-12", amount=10000)
    with pytest.raises(ValueError):
        write(store, ("accounts", account()), ("entries", bill))
    write(store, ("accounts", card), ("entries", bill))
    agenda = lambda: book.dispatch(store, "ledger.agenda", {"context": planner.context(store)})
    assert agenda()["posted"] == [f"card:{ACCOUNT}:2026-12"]
    assert "10000" not in json.dumps(agenda())
    with pytest.raises(ValueError):
        write(store, ("entries", dict(bill, id="b"*32)))
    with pytest.raises(ValueError):
        write(store, ("accounts", account()))
    write(store, ("entries", dict(bill, removed=True)))
    assert agenda()["posted"] == []


def test_unique_job_months(store):
    cash = entry(origin="job", ref=JOB, stamp="2026-12")
    write(store, ("entries", cash))
    with pytest.raises(ValueError):
        write(store, ("entries", dict(cash, id="e"*32)))
    write(store, ("entries", dict(cash, id="f"*32, stamp="2027-01")))
    assert len(call(store, book)["entries"]) == 2


def test_multiple_earnings_in_one_month_require_a_matching_receipt_id(store):
    first = entry(origin="job", ref=JOB, stamp="2026-12:"+ENTRY, amount=70000)
    second = entry(id="e"*32, origin="job", ref=JOB, stamp="2026-12:"+"e"*32, day="2027-01-04")
    saved = write(store, ("entries", first), ("entries", second))
    assert len(saved["entries"]) == 2
    for stamp in ("2026-12:", "2026-12:"+ENTRY, "2026-13:"+"d"*32, "202612:"+"d"*32):
        with pytest.raises(ValueError):
            write(store, ("entries", dict(second, id="d"*32, stamp=stamp)))
    assert call(store, book) == saved


def test_account_and_amount_checks(store):
    invalid = [entry(amount=0), entry(amount=-1), entry(amount=True), entry(principal=1),
               entry(account=ACCOUNT), entry(kind="transfer"), entry(amount=10**12), entry(note="a"*481)]
    for row in invalid:
        with pytest.raises(ValueError):
            write(store, ("entries", row))
    after = write(store, ("accounts", account()), ("entries", entry(kind="transfer", to=ACCOUNT)))
    assert after["entries"][0]["to"] == ACCOUNT


def test_products_with_unrecordable_payments_are_rejected(store):
    for row in (product(amount=600000000000), product(method="compound", rate=10000, months=600),
                product(kind="loan", amount=book.MAX_WON, rate=200, method="even", tax=0),
                product(kind="deposit", amount=book.MAX_WON, rate=400, months=12, tax=0)):
        with pytest.raises(ValueError):
            write(store, ("products", row))
    assert not call(store, book)["products"]


def test_program_savings_terms(store):
    future = product(program="future", rate=700, amount=500000, months=36, tax=0, support=600)
    busan = product(id="d"*32, program="busan", months=24, support=10000)
    write(store, ("products", future), ("products", busan))
    for row in [dict(future, amount=500001), dict(future, months=48), dict(future, tax=1540),
                dict(future, rate=801), dict(future, support=2000), dict(busan, amount=90000),
                dict(busan, months=35), dict(busan, program="unknown")]:
        with pytest.raises(ValueError):
            write(store, ("products", row))
    assert book.export_local(store)["products"] == [future, busan]


def test_installments_and_redemption(store):
    first = entry(origin="product", ref=PRODUCT, stamp="0", kind="save", amount=100000, principal=100000)
    second = dict(first, id="b"*32, stamp="1", day="2027-01-31")
    redeem = dict(first, id="a"*32, stamp="maturity", kind="redeem", amount=200300, principal=200000, day="2027-02-28")
    write(store, ("products", product()), ("entries", first))
    with pytest.raises(ValueError):
        write(store, ("products", product(rate=450)))
    with pytest.raises(ValueError):
        write(store, ("entries", redeem))
    with pytest.raises(ValueError):
        write(store, ("entries", dict(second, stamp="2")))
    good = write(store, ("entries", second), ("entries", redeem))
    with pytest.raises(ValueError):
        write(store, ("entries", dict(first, removed=True)))
    assert call(store, book) == good


def test_loan_draw_and_principal_cap(store):
    loan = product(kind="loan", tax=0, method="even")
    cash = entry(origin="product", ref=PRODUCT, stamp="draw", kind="draw", amount=100000, principal=100000)
    paid = dict(cash, id="a"*32, kind="repay", stamp="0", amount=70500, principal=70000)
    write(store, ("products", loan), ("entries", cash), ("entries", paid))
    with pytest.raises(ValueError):
        write(store, ("entries", dict(paid, id="b"*32, stamp="1")))
    assert len(call(store, book)["entries"]) == 2


def test_archive_and_restore_only_in_explicit_local_backup(store, tmp_path):
    write(store, ("awards", award()), ("entries", entry()))
    call(store, payroll, {"job": job()})
    call(store, payroll, {"shifts": [shift()]})
    file = tmp_path / "personal.calix"
    local_backup.write_backup(file, store, tmp_path)
    backup = local_backup.read_backup(file)
    assert backup["work_pay"] == payroll.export_local(store)
    assert backup["household"] == book.export_local(store)
    updated = write(store, ("entries", entry(title="나중에 수정")))
    changed = call(store, payroll, {"shifts": [shift(done=True)]})
    bad = copy.deepcopy(backup)
    bad["household"]["entries"][0]["amount"] = 0
    with pytest.raises(ValueError):
        local_backup.restore_backup(bad, store, tmp_path)
    assert call(store, book) == updated
    local_backup.restore_backup(backup, store, tmp_path, cloud=True)
    assert call(store, book) == updated and call(store, payroll) == changed
    local_backup.restore_backup({k:v for k,v in backup.items() if k not in ("work_pay","household")}, store, tmp_path)
    assert call(store, book) == updated
    local_backup.restore_backup(backup, store, tmp_path)
    assert book.export_local(store) == backup["household"]
    assert payroll.export_local(store) == backup["work_pay"]
    assert call(store, book)["rev"] != updated["rev"]


def test_only_reviewed_external_links_can_be_opened(store, monkeypatch):
    opened = []
    monkeypatch.setattr(webbrowser, "open", lambda url: opened.append(url) or True)
    household_keys = tuple(book.SOURCES)
    for key in household_keys:
        assert book.dispatch(store, "ledger.source", {"context": planner.context(store), "key": key})
    for key in ["http://example.invalid", None, "../file", ""]:
        with pytest.raises(ValueError):
            book.dispatch(store, "ledger.source", {"context": planner.context(store), "key": key})
    assert len(opened) == len(household_keys) and all(u.startswith("https://") for u in opened)


def test_engine_denies_locked_profile(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "desktop"))
    from engine_api import EngineAPI

    api = EngineAPI(tmp_path)
    try:
        api.dispatch("security.setup", dict(password="fixture-only-pass", mode="password",
                     policy=dict(api.security.policy, main=True)))
        params = dict(context=planner.context(api.store))
        assert api.dispatch("ledger.read", params)["entries"] == []
        assert api.dispatch("security.lock", {"scope":"main"})["locked"]
        for key in ("ledger.read", "ledger.change", "ledger.agenda", "ledger.source", "workPay.read", "workPay.change"):
            with pytest.raises(ValueError):
                api.dispatch(key, params)
    finally:
        api.close()
