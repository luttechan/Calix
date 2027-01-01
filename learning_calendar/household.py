"""Local household book. Expected income never creates a transaction."""
from __future__ import annotations

from contextlib import nullcontext
import json
import re
import uuid

from . import planner
from .work_pay import _date

KEY = "household_book_v1"
TABLES = ("accounts", "entries", "plans", "awards", "tuition", "budgets", "products")
STALE = "다른 창에서 가계부를 변경했습니다. 다시 불러오세요."
INVALID = "가계부 입력값을 확인하세요."
MAX_WON = 999_999_999_999
SOURCES = {
    "bufs": "https://www.bufs.ac.kr/bbs/board.php?bo_table=notice_sch",
    "humanities": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_07_01&ttab1=0",
    "mentor": "https://www.kosaf.go.kr/ko/mkinfo.do?pg=PTMKKsSrvMntoringGive_01M&ttab1=4",
    "academic": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_01_01&ttab1=0",
    "national2": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_01_02&ttab1=0",
    "ladder": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_14_01&ttab1=0",
    "regional": "https://www.kosaf.go.kr/ko/scholar.do?naviParam=JH%2C02%2C06%2C05&pg=scholarship05_12_11",
    "returning": "https://www.kosaf.go.kr/ko/scholar.do?naviParam=JH%2C03%2C03%2C09&pg=scholarship05_16_01",
    "science": "https://www.kosaf.go.kr/ko/scholar.do?naviParam=JH%2C04%2C02%2C15&pg=scholarship05_05_01",
    "stem": "https://www.kosaf.go.kr/ko/scholar.do?naviParam=JH%2C04%2C03%2C11&pg=scholarship05_06_01",
    "art": "https://www.kosaf.go.kr/ko/scholar.do?naviParam=JH%2C04%2C05%2C08&pg=scholarship05_15_01",
    "national": "https://www.kosaf.go.kr/ko/notice.do?mode=view&seqNo=21508",
    "bands": "https://www.kosaf.go.kr/ko/tuition.do?pg=tuition04_09_01",
    "aid26": "https://m.korea.kr/news/policyNewsView.do?newsId=148955036",
    "aid27": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_01_01&ttab1=1",
    "family": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_10&ttab1=1",
    "residence": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_18&ttab1=2",
    "duplicate": "https://www.kosaf.go.kr/ko/tuition.do?pg=tuition04_03&ttab1=1",
    "studentWork": "https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_04_01&ttab1=4",
    "rate27": "https://khcu.ac.kr/notice/detail.do?page=1&seq=200385871",
    "tuition": "https://www.kosaf.go.kr/ko/tuition.do?pg=tuition04_02_01&ttab1=0",
    "incomeLoan": "https://www.kosaf.go.kr/ko/tuition.do?pg=tuition04_01_01&ttab1=0",
    "loanAid": "https://www.busan.go.kr/nbnews/1738070",
    "youthLoan": "https://www.kinfa.or.kr/financialProduct/hessalLoanYoos.do",
    "housingLoan": "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05020301.jsp",
    "home": "https://nhuf.molit.go.kr/FP/FP07/FP0701/FP07010301.jsp",
    "protection": "https://www.fsc.go.kr/no010101/85200",
    "busan": "https://young.busan.go.kr/index.nm?menuCd=53",
    "future": "https://www.fsc.go.kr/no010101/87820",
    "eic": "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7783&mi=2452",
    "salary": "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=239024&mi=6596",
    "withhold": "https://nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=239072&mi=41095",
    "income": "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1026637493",
    "filing": "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7665&mi=2225",
    "vat": "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7693&mi=2401",
    "minimum": "https://www.minimumwage.go.kr/minWage/policy/decisionMain.do",
    "holiday": "https://1350.moel.go.kr/home/hp/data/faqView.do?faq_idx=1000000822",
    "extra": "https://1350.moel.go.kr/rtmview.do?id=1000279326&page=2&type=ALL",
    "severance": "https://www.moel.go.kr/retirementpayCal.do",
    "eligible": "https://1350.moel.go.kr/rtmview.do?id=1000326116",
}


def _need(ok, message=INVALID):
    if not ok:
        raise ValueError(message)


def _pattern(value, pattern):
    _need(isinstance(value, str) and re.fullmatch(pattern, value))


def _fields(record, names):
    _need(isinstance(record, dict) and set(record) == set(names.split()))


def _plain(row, fields):
    for field in fields.split():
        planner._text(row[field], 60, required=True)


def _term(row):
    _pattern(row["term"], r"(?:19[0-9]{2}|2[01][0-9]{2}|2200)-[12]")


def _check_record(key, row):
    if key == "accounts":
        _fields(row, "id name kind opening payday archived")
        _plain(row, "name")
        planner._choice(row["kind"], ("bank", "credit", "cash", "prepaid"))
        planner._integer(row["opening"], -MAX_WON, MAX_WON)
        planner._integer(row["payday"], 1, 31)
    elif key == "entries":
        _fields(row, "id day kind title amount principal category account to origin ref stamp note removed")
        _plain(row, "title category")
        _date(row["day"])
        kind = planner._choice(row["kind"], ("in", "out", "transfer", "draw", "repay", "save", "redeem"))
        planner._integer(row["amount"], 1, MAX_WON)
        planner._integer(row["principal"], 0, row["amount"])
        planner._flag(row["removed"])
        origin = planner._choice(row["origin"], ("manual", "job", "rule", "award", "product", "card"))
        if origin == "manual":
            _need(row["ref"] == "" and row["stamp"] == "")
        else:
            planner._id(row["ref"])
        if origin == "award":
            # The original one-payment format used an empty stamp.
            _need(row["stamp"] in ("", row["id"]) and kind == "in")
        if origin in ("job", "card"):
            # A workplace can pay several times in one month. The suffix
            # identifies that receipt, never a different job or card.
            _need(isinstance(row["stamp"], str))
            month, separator, receipt = row["stamp"].partition(":")
            _need(not separator or origin == "job" and receipt == row["id"])
            _pattern(month, r"[0-9]{4}-(0[1-9]|1[0-2])")
            _date(month + "-01")
            if origin == "job":
                _need(kind == "in")
            else:
                _need(kind == "transfer" and row["ref"] == row["to"])
        if origin == "rule":
            _date(row["stamp"])
            _need(kind in ("in", "out"))
        if origin == "product":
            _pattern(row["stamp"], r"(?:[0-9]{1,3}|maturity|draw)")
            _need(kind in ("repay", "save", "redeem", "draw"))
        else:
            _need(row["principal"] == 0 and kind in ("in", "out", "transfer"))
        if kind == "transfer":
            _need(row["account"] != row["to"], "출금 계좌와 입금 계좌가 같습니다.")
        else:
            _need(row["to"] == "")
    elif key == "plans":
        _fields(row, "id name kind amount category account start end interval archived")
        _plain(row, "name category")
        planner._integer(row["amount"], 1, MAX_WON)
        planner._choice(row["kind"], ("in", "out"))
        _date(row["start"])
        _need(row["end"] == "" or _date(row["end"]) >= row["start"])
        planner._integer(row["interval"], 1, 12)
    elif key == "awards":
        _fields(row, "id name term kind purpose method state amount due papers payment documents consent wantsConsent note archived")
        _plain(row, "name")
        _term(row)
        planner._choice(row["kind"], ("national", "school", "external", "work"))
        purpose = planner._choice(row["purpose"], ("tuition", "living", "work"))
        method = planner._choice(row["method"], ("discount", "cash", "loan", "wage"))
        _need((purpose == "work") == (method == "wage") == (row["kind"] == "work"))
        _need(purpose != "living" or method == "cash")
        planner._choice(row["state"], ("planned", "submitted", "won", "paid", "lost"))
        planner._integer(row["amount"], 0, MAX_WON)
        for key_day in ("due", "papers", "payment"):
            if row[key_day] != "":
                _date(row[key_day])
        for flag in ("documents", "consent", "wantsConsent"):
            planner._flag(row[flag])
    elif key == "tuition":
        _fields(row, "id term amount loans")
        _term(row)
        planner._integer(row["amount"], 0, MAX_WON)
        planner._integer(row["loans"], 0, MAX_WON)
    elif key == "budgets":
        _fields(row, "id month category amount")
        _date(row["month"] + "-01" if isinstance(row["month"], str) else "")
        planner._text(row["category"], 60)
        planner._integer(row["amount"], 0, MAX_WON)
    elif key == "products":
        _fields(row, "id kind name start amount months rate method grace tax support account note archived" +
                (" program" if isinstance(row, dict) and "program" in row else ""))
        _plain(row, "name")
        _date(row["start"])
        planner._integer(row["amount"], 1, MAX_WON)
        planner._integer(row["months"], 1, 600)
        planner._integer(row["rate"], 0, 10000)
        planner._integer(row["tax"], 0, 10000)
        planner._integer(row["support"], 0, 10000)
        planner._integer(row["grace"], 0, row["months"]-1)
        kind = planner._choice(row["kind"], ("loan", "deposit", "saving"))
        if "program" in row:
            program = planner._choice(row["program"], ("future", "busan"))
            _need(kind == "saving")
            if program == "future":
                _need(row["amount"] <= 500000 and row["months"] == 36 and row["method"] == "simple")
                _need(row["tax"] == 0 and row["support"] in (0, 600, 1200) and 500 <= row["rate"] <= 800)
            else:
                _need(row["amount"] == 100000 and row["months"] in (24, 36) and row["support"] == 10000)
        if kind == "loan":
            planner._choice(row["method"], ("even", "flat", "bullet"))
            _need(not row["support"] and not row["tax"])
            _need(row["amount"] + (row["amount"] * row["rate"] + 60000) // 120000 <= MAX_WON)
        else:
            planner._choice(row["method"], ("simple", "compound"))
            _need(not row["grace"])
            _check_saving_limit(row)
        _need(int(row["start"][:4])*12 + int(row["start"][5:7]) + row["months"] <= 2200*12+12)
    else:
        raise ValueError(INVALID)
    if "archived" in row:
        planner._flag(row["archived"])
    if "note" in row:
        planner._text(row["note"], 480, lines=True)
    return planner._id(row["id"])


def _check_saving_limit(row):
    """Reject records whose simulated redemption cannot fit in a transaction."""
    amount, months = row["amount"], row["months"]
    count = 1 if row["kind"] == "deposit" else months
    principal = amount * count
    _need(principal <= MAX_WON)
    rate = row["rate"] / 120000
    if row["method"] == "compound":
        from math import expm1, log1p
        base = log1p(rate)
        interest = sum(amount * expm1(base * (months-i)) for i in range(count))
    else:
        interest = principal * row["rate"] * (2*months-count+1) / 240000
    if row.get("program") == "future":
        interest += principal * row["support"] * (months-1) / 4800000
    gross = int(interest + 0.5)
    _need(gross < 2**53)
    tax = (gross * row["tax"] + 5000) // 10000
    support = (principal * row["support"] + 5000) // 10000
    _need(principal + gross - tax + support <= MAX_WON)


def validate(records):
    _fields(records, " ".join(TABLES))
    index = {}
    for key in TABLES:
        rows = planner._list(records[key], 40000 if key == "entries" else 5000)
        index[key] = {_check_record(key, row): row for row in rows}
        _need(len(index[key]) == len(rows))
    _need(len({row["term"] for row in records["tuition"]}) == len(records["tuition"]))
    _need(len({(row["month"],row["category"]) for row in records["budgets"]}) == len(records["budgets"]))
    for table in ("entries", "plans", "products"):
        for row in records[table]:
            for account in (row["account"], row.get("to", "")):
                _need(isinstance(account, str) and (not account or account in index["accounts"]), "계좌를 확인하세요.")
    posted = set()
    payments = {}
    award_payments = {}
    for row in records["entries"]:
        if row["removed"] or row["origin"] == "manual":
            continue
        key = row["origin"], row["ref"], row["stamp"]
        _need(key not in posted, "이미 입금 또는 납부를 기록했습니다.")
        posted.add(key)
        if row["origin"] == "card":
            _need(index["accounts"][row["ref"]]["kind"] == "credit", "결제 카드가 변경됐습니다.")
        if row["origin"] == "award":
            award = index["awards"].get(row["ref"])
            _need(award and award["method"] == "cash" and award["state"] in ("won", "paid"),
                  "장학금 입금 기록을 먼저 확인하세요.")
            award_payments.setdefault(row["ref"], []).append(row)
        if row["origin"] == "rule":
            _need(row["ref"] in index["plans"])
        if row["origin"] == "product":
            product = index["products"].get(row["ref"])
            _need(product is not None)
            payments.setdefault(row["ref"], {})[row["stamp"]] = row
            _need(row["day"] >= product["start"], "거래일이 계약일보다 빠릅니다.")
            if row["stamp"] == "draw":
                _need(product["kind"] == "loan" and row["kind"] == "draw")
                _need(row["amount"] == row["principal"] == product["amount"])
            elif row["stamp"] == "maturity":
                _need(product["kind"] != "loan" and row["kind"] == "redeem")
            else:
                _need(row["stamp"] == str(int(row["stamp"])))
                _need(int(row["stamp"]) < (1 if product["kind"] == "deposit" else product["months"]))
                _need(row["kind"] == ("repay" if product["kind"] == "loan" else "save"))
                if row["kind"] == "save":
                    _need(row["amount"] == row["principal"] == product["amount"])
    for ref, recorded in payments.items():
        product = index["products"][ref]
        if product["kind"] == "loan":
            repaid = sum(e["principal"] for k, e in recorded.items() if k != "draw")
            _need(repaid <= product["amount"], "상환액이 대출 원금을 초과합니다.")
        elif "maturity" in recorded:
            redeemed = recorded["maturity"]
            count = 1 if product["kind"] == "deposit" else product["months"]
            _need(len(recorded) == count + 1 and redeemed["principal"] == product["amount"] * count,
                  "만기 수령 전에는 모든 납입이 필요합니다. 납입을 취소하려면 만기 수령 기록부터 취소하세요.")
            _need(all(r["day"] <= redeemed["day"] for r in recorded.values()), "수령일이 마지막 납입일보다 빠릅니다.")
    for award in records["awards"]:
        if award["method"] != "cash":
            continue
        receipts = award_payments.get(award["id"], [])
        received = sum(r["amount"] for r in receipts)
        _need(received <= award["amount"], "장학금 입금 누계가 선발액을 초과합니다.")
        if award["state"] == "paid":
            _need(receipts and award["amount"] == received, "장학금 입금을 기록하세요.")
            _need(award["payment"] == max(r["day"] for r in receipts))
        elif receipts:
            _need(received < award["amount"], "남은 지급액을 확인하세요.")
    return records


def export_local(store):
    raw = store.get_meta(KEY)
    if not raw:
        return {key: [] for key in TABLES}
    return json.loads(raw)["records"]


def restore(store, records):
    rev = uuid.uuid4().hex
    payload = json.dumps(dict(rev=rev, records=validate(records)), ensure_ascii=False, separators=(",", ":"))
    store.set_meta(KEY, payload, _commit=False)
    return rev


def _save(records, change):
    if isinstance(change, dict) and "entrySelection" in change:
        _fields(change, "entrySelection")
        selection = change["entrySelection"]
        _fields(selection, "ids removed")
        ids = planner._list(selection["ids"], 40000)
        removed = planner._flag(selection["removed"])
        for ident in ids:
            planner._id(ident)
        wanted = set(ids)
        _need(wanted and len(wanted) == len(ids))
        selected = [row for row in records["entries"] if row["id"] in wanted]
        if len(selected) != len(wanted) or any(row["removed"] == removed for row in selected):
            raise ValueError(STALE)
        for row in selected:
            row["removed"] = removed
        changed_awards = {row["ref"] for row in selected if row["origin"] == "award"}
        receipts = {}
        for receipt in records["entries"]:
            if (receipt["origin"] == "award" and receipt["ref"] in changed_awards
                    and not receipt["removed"]):
                receipts.setdefault(receipt["ref"], []).append(receipt)
        for award in records["awards"]:
            if award["id"] not in changed_awards:
                continue
            _need(award["method"] == "cash" and award["state"] in ("won", "paid"),
                  "장학금의 지급 방식을 확인하세요.")
            paid = receipts.get(award["id"], [])
            received = sum(item["amount"] for item in paid)
            last = max((item["day"] for item in paid), default="")
            if received and received == award["amount"]:
                award.update(state="paid", payment=last)
            elif award["state"] == "paid":
                award.update(state="won", payment="")
            elif paid and award["payment"] <= last:
                award["payment"] = ""
        return
    _fields(change, "writes")
    changed = set()
    writes = planner._list(change["writes"], 32)
    _need(writes)
    for write in writes:
        _fields(write, "table record")
        table = planner._choice(write["table"], TABLES)
        row = write["record"]
        ident = _check_record(table, row)
        _need((table, ident) not in changed)
        changed.add((table, ident))
        rows = records[table]
        for i, old in enumerate(rows):
            if old["id"] == ident:
                if table == "products" and any(not e["removed"] and e["origin"] == "product"
                        and e["ref"] == ident for e in records["entries"]):
                    _need(all(old.get(k) == row.get(k) for k in (old.keys() | row.keys())
                              if k not in ("name", "note", "archived", "account")),
                          "입출금이 기록된 상품은 계약 조건을 변경할 수 없습니다.")
                rows[i] = row
                break
        else:
            rows.append(row)


def _agenda(records):
    # No amounts, account names, receipts or memos in the calendar response.
    columns = {
        "accounts": "id kind payday",
        "products": "id kind start months",
        "plans": "id kind start end interval",
        "awards": "id state due papers payment documents consent wantsConsent",
    }
    data = {k:[{field:r[field] for field in fields.split()} for r in records[k] if not r["archived"]]
            for k, fields in columns.items()}
    for row, product in zip(data["products"], (p for p in records["products"] if not p["archived"])):
        if product["kind"] == "loan" and product["rate"] * product["amount"] < 60000:
            row["firstPayment"] = product["months"] if product["method"] == "bullet" else product["grace"] + 1
    data["posted"] = [":".join((e["origin"], e["ref"], e["stamp"])) for e in records["entries"]
                      if not e["removed"] and e["origin"] in ("rule", "product", "card")]
    return data


def dispatch(store, method, p):
    context = planner.context(store)
    if p.get("context") != context:
        raise ValueError(planner.STALE)
    if method == "ledger.source":
        import webbrowser
        key = planner._choice(p.get("key"), tuple(SOURCES))
        try:
            if webbrowser.open(SOURCES[key]):
                return True
        except (OSError, webbrowser.Error):
            pass
        raise ValueError("안내 페이지를 열 수 없습니다.")
    if method == "ledger.agenda":
        return _agenda(export_local(store))
    _need(method in ("ledger.read", "ledger.change"))
    writing = method == "ledger.change"
    own_transaction = writing and not store.db.in_transaction
    with store.db if own_transaction else nullcontext():
        if own_transaction:
            store.db.execute("BEGIN IMMEDIATE")
        raw = store.get_meta(KEY)
        stored = json.loads(raw) if raw else dict(rev="", records={key: [] for key in TABLES})
        records, rev = stored["records"], stored["rev"]
        if writing:
            if p.get("rev") != context + rev:
                raise ValueError(STALE)
            _save(records, p.get("change"))
            rev = restore(store, records)
        return dict(rev=context + rev, **records)
