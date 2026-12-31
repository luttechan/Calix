import { describe, it, expect } from "vitest";
import {
  awardReceipts,
  entryWrites,
  paymentsBySite,
  remainingAward,
  studyReport,
  studyWindow,
  wageReceipts,
} from "./ledgerData";
import { defaultTerms, newShift, type Job } from "./workPay";
import {
  academicCheck,
  distributeHousing,
  housingRows,
  scholarshipHistory,
  standardLimits,
  studyHours,
  type GradeInput,
} from "./ledgerAid";
import {
  accountsAt,
  aidLimit,
  college,
  currentTerm,
  emptyLedger,
  entriesFor,
  ledgerEntry,
  newEntry,
  totals,
  type Award,
  type Entry,
  type Product,
} from "./ledgerData";
import { afterMonths, scheduleItems, scheduleRecords } from "./ledgerSchedule";
import {
  bracketTax,
  loanPlan,
  pendingPrincipal,
  productPayments,
  savingPlan,
  severance,
  simpleSettlement,
  tuitionCredit,
  validProduct,
  vat,
  withholding,
} from "./ledgerMath";
const day = "2026-12-31",
  term = "2027-1";
const span = { from: "2026-12-01", to: "2027-03-31" };
const entry = (n: number, kind: Entry["kind"], patch: Partial<Entry> = {}): Entry => ({
  ...newEntry(day, kind),
  amount: n,
  title: "기록",
  ...patch,
});
const award = (patch: Partial<Award> = {}): Award => ({
  id: "s",
  name: "장학",
  term,
  kind: "national",
  purpose: "tuition",
  method: "discount",
  state: "planned",
  amount: 1800000,
  due: "2027-01-07",
  papers: "2027-01-14",
  payment: "2027-03-02",
  documents: false,
  consent: false,
  wantsConsent: true,
  note: "",
  archived: false,
  ...patch,
});
const product = (patch: Partial<Product> = {}): Product => ({
  id: "p",
  name: "대출",
  kind: "loan",
  start: day,
  amount: 1200000,
  months: 12,
  rate: 1200,
  grace: 0,
  tax: 0,
  support: 0,
  account: "",
  method: "flat",
  note: "",
  archived: false,
  ...patch,
});

describe("급여 입금액", () => {
  it("dismisses only a paid card month and restores reminders after undo", () => {
    const data = emptyLedger();
    data.accounts = [
      { id: "card", name: "교통", kind: "credit", opening: -15000, payday: 31, archived: false },
    ];
    data.entries = [entry(15000, "transfer", { origin: "card", ref: "card", to: "card", stamp: "2026-12" })];
    const due = () => scheduleItems(scheduleRecords(data), span).map((i) => i.day);
    expect(due()).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(totals(data.entries).net).toBe(0);
    data.entries[0].removed = true;
    expect(due()[0]).toBe("2026-12-31");
  });
  const pay = { origin: "job", ref: "A", stamp: "2026-12", day: "2027-01-05" } as const;
  const rows = [
    entry(530000, "in", pay),
    entry(65000, "in", { ...pay, ref: "B" }),
    entry(89000, "in", { ...pay, removed: true }),
    entry(7000, "in"),
    entry(1000, "in", { ...pay, day: "2027-02-01", stamp: "2027-01" }),
  ];
  it("uses pay period for statements, transfer date for date range and cash flow", () => {
    expect(wageReceipts(rows, day, "")).toMatchObject({ total: 0, count: 0 });
    expect(wageReceipts(rows, "2027-01-10", "A", "2026-12")).toMatchObject({ total: 530000, count: 1 });
    expect(wageReceipts(rows, "2027-01-10", "A", "2027-01").count).toBe(0);
    expect(wageReceipts(rows, "2027-01-10", "", { from: "2027-01-01", to: "2027-01-08" }).total).toBe(595000);
  });
  it("adds only active pay deposits for all employers and work years", () => {
    expect(wageReceipts(rows, "2027-02-01", "")).toEqual({
      count: 3,
      total: 596000,
      years: new Map([
        ["2026", 595000],
        ["2027", 1000],
      ]),
    });
  });
  it("adds weekly receipts to their work month while retaining their actual bank dates", () => {
    const part = (day: string, id: string) => entry(50000, "in", { ...pay, id, day, stamp: "2026-12:" + id });
    const parts = [
      part("2027-01-02", "b"),
      part("2026-12-23", "a"),
      { ...part("2026-12-07", "c"), removed: true },
    ];
    expect(
      paymentsBySite(parts, "2026-12", day)
        .get("A")
        ?.map((e) => e.id),
    ).toEqual(["a"]);
    expect(
      paymentsBySite(parts, "2026-12", "2027-01-03")
        .get("A")
        ?.map((e) => e.id),
    ).toEqual(["a", "b"]);
    expect(wageReceipts(parts, "2027-01-03", "A", "2026-12")).toMatchObject({ total: 100000, count: 2 });
    expect(wageReceipts(parts, "2027-01-03", "A", { from: "2027-01-01", to: "2027-01-03" }).total).toBe(
      50000,
    );
  });
});

describe("장학금과 학기", () => {
  it("records parts, settles at the last receipt date, and reopens without shrinking the award", () => {
    const data = emptyLedger();
    data.awards = [
      award({ amount: 300000, method: "cash", purpose: "living", state: "won", payment: "2027-04-05" }),
    ];
    const receipt = (id: string, day: string, n: number) =>
      entry(n, "in", { id, origin: "award", stamp: id, ref: "s", day });
    const apply = (e: Entry) => {
      const writes = entryWrites(data, e);
      expect(writes).toHaveLength(2);
      data.entries = [...data.entries.filter((r) => r.id !== e.id), e];
      data.awards = [writes[1].record as Award];
    };
    const first = receipt("a", "2027-03-01", 100000);
    const second = receipt("b", "2027-04-01", 200000);
    apply(first);
    expect(remainingAward(data.awards[0], awardReceipts(data.entries).get("s"))).toBe(200000);
    expect(college(data, term)).toMatchObject({ living: 300000, paid: 100000 });
    expect(scholarshipHistory(data)[0]).toMatchObject({ living: 300000, pending: 200000, received: 100000 });
    expect(entryWrites(data, { ...second, amount: 200001 })).toHaveLength(0);
    apply(second);
    expect(data.awards[0]).toMatchObject({ state: "paid", payment: "2027-04-01", amount: 300000 });
    apply({ ...second, day: "2027-02-01" });
    expect(data.awards[0].payment).toBe("2027-03-01");
    apply({ ...first, removed: true });
    expect(data.awards[0]).toMatchObject({ state: "won", payment: "", amount: 300000 });
    expect(totals(data.entries).received).toBe(200000);
    apply(first);
    expect(scholarshipHistory(data)[0]).toMatchObject({ received: 300000, pending: 0 });
    expect(totals(data.entries).received).toBe(300000);
  });
  it("checks the first semester, credit and percentile exceptions separately", () => {
    const g: GradeInput = {
      status: "regular",
      exemption: "none",
      credits: 11,
      score: 82,
      band: "a",
      warnings: 0,
    };
    expect(academicCheck(g)).toBe("credits");
    expect(academicCheck({ ...g, status: "first" })).toBe("exempt");
    expect(academicCheck({ ...g, exemption: "both" })).toBe("exempt");
    expect(academicCheck({ ...g, exemption: "grade" })).toBe("credits");
    expect(academicCheck({ ...g, status: "final" })).toBe("meets");
    expect(academicCheck({ ...g, status: "final", score: NaN })).toBe("incomplete");
    expect(academicCheck({ ...g, credits: 12, score: 80 })).toBe("meets");
  });
  it("applies the I-type C warning only to the correct 2027 band", () => {
    const g: GradeInput = {
      status: "regular",
      exemption: "none",
      credits: 12,
      score: 70,
      band: "a",
      warnings: 1,
    };
    expect(academicCheck(g)).toBe("warning");
    expect(academicCheck({ ...g, warnings: 2 })).toBe("warningLimit");
    expect(academicCheck({ ...g, score: 69.99 })).toBe("low");
    expect(academicCheck({ ...g, band: "base" })).toBe("meets");
    expect(academicCheck({ ...g, band: "b" })).toBe("low");
  });
  it("shows housing spend separately and applies caps per month, not over the whole semester", () => {
    const data = emptyLedger();
    data.entries = [
      entry(450000, "out", { day: "2026-12-31", category: "주거" }),
      entry(11000, "out", { category: "주거", removed: true }),
      entry(50000, "out"),
    ];
    const amounts = { "2026-11": 150000, "2026-12": 450000, "2027-01": 50000 };
    const rows = housingRows(data, "2026-2", false, amounts);
    expect(rows[3]).toMatchObject({ total: 450000, month: "2026-12", amount: 200000 });
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(350000);
    expect(housingRows(data, "2026-2", true, amounts).reduce((s, r) => s + r.amount, 0)).toBe(400000);
    expect(housingRows(data, "2026-2", true, {})[3].amount).toBe(0);
  });
  it("compares terms without including work earnings or counting incoming cash twice", () => {
    const data = emptyLedger();
    data.awards = [
      award({ state: "won" }),
      award({ state: "paid", archived: true, method: "cash", purpose: "living", amount: 250000 }),
      award({ kind: "work", method: "wage", purpose: "work", state: "paid" }),
      award({ state: "lost" }),
      award({ state: "paid", term: "2026-2" }),
    ];
    expect(scholarshipHistory(data)).toEqual([
      { term, count: 2, tuition: 1800000, living: 250000, pending: 1800000, received: 250000 },
      { term: "2026-2", count: 1, tuition: 1800000, living: 0, pending: 0, received: 0 },
    ]);
  });
  it("covers the spring and fall work terms including a leap day, independent of ordinary jobs", () => {
    expect(studyWindow("2027-1")).toEqual({ from: "2027-03-01", to: "2027-08-31" });
    expect(studyWindow("2027-2")).toEqual({ from: "2027-09-01", to: "2028-02-29" });
    const job: Job = {
      id: "s",
      name: "도서관",
      kind: "scholarship",
      archived: true,
      terms: [{ ...defaultTerms(), scale: "campus", holiday: "none" }],
    };
    const regular: Job = { ...job, id: "r", kind: "job" };
    const rows = [newShift(job, "2027-03-01"), newShift(job, "2027-09-01"), newShift(regular, "2027-03-04")];
    const payments = [
      entry(41000, "in", { origin: "job", ref: "s", stamp: "2027-08:third", day: "2027-09-10" }),
      entry(50000, "in", { origin: "job", ref: "r", stamp: "2027-03" }),
      entry(44000, "in", { origin: "job", ref: "s", stamp: "2027-09" }),
    ];
    const report = studyReport(
      { jobs: [job, regular], rev: "", shifts: rows, rates: {} },
      payments,
      "2027-1",
      "2027-09-15",
    );
    expect(report.received).toBe(41000);
    expect(report.summary.count).toBe(1);
    expect(report.summary.total.net).toBe(53500);
  });
  it("splits dormitory charges across the selected months without rounding away won", () => {
    const months = ["2027-03", "2027-04", "2027-05", "2027-06"];
    expect(Object.values(distributeHousing(800001, months))).toEqual([200001, 200000, 200000, 200000]);
    expect(
      housingRows(emptyLedger(), term, false, distributeHousing(800001, months)).reduce(
        (n, r) => r.amount + n,
        0,
      ),
    ).toBe(800000);
    expect(distributeHousing(0, months)).toEqual({});
    expect(distributeHousing(150000, [])).toEqual({});
  });
  it("checks study limits across campus jobs and ignores non-work study and excluded shifts", () => {
    const a: Job = { id: "a", name: "교내", kind: "scholarship", archived: false, terms: [defaultTerms()] };
    const b: Job = { ...a, id: "b", name: "교외" };
    const other: Job = { ...a, id: "c", kind: "job" };
    const shifts = [
      { ...newShift(a, "2027-03-02"), start: "08:00", end: "13:30", done: true },
      newShift(b, "2027-03-02"),
      newShift(other, "2027-03-03"),
      { ...newShift(b, "2027-03-04"), reason: "sick" as const },
    ];
    const work = { jobs: [a, b, other], rates: {}, shifts, rev: "" };
    expect(studyHours(work, term, "2027-07-01")).toMatchObject({
      minutes: 600,
      completed: 300,
      remaining: 630 * 60,
      over: [{ key: "2027-03-02", kind: "day", extra: 120 }],
    });
  });
  it("uses vacation weeks Mon–Sun and keeps monthly and semester exceptions independent", () => {
    const job: Job = {
      id: "a",
      name: "교내",
      kind: "scholarship",
      archived: false,
      terms: [{ ...defaultTerms(), start: "09:00", end: "18:00", pause: 60 }],
    };
    const days = (month: string, first: number, n: number) =>
      Array.from({ length: n }, (_, i) => newShift(job, month + "-" + String(first + i).padStart(2, "0")));
    const work = {
      jobs: [job],
      rates: {},
      shifts: [...days("2027-03", 1, 11), ...days("2027-07", 5, 6), ...days("2027-07", 12, 1)],
      rev: "",
    };
    expect(studyHours(work, term, "2027-07-01").over).toEqual([
      { key: "2027-03", kind: "month", extra: 480 },
      { key: "2027-07-05", kind: "week", extra: 480 },
    ]);
    expect(studyHours(work, term, "2027-07-01", { ...standardLimits, month: 160 }).over).toHaveLength(1);
    work.shifts = ["03", "04", "05", "06"].flatMap((m) => days("2027-" + m, 1, 21));
    expect(studyHours(work, term, "2027-07-01").over.find((r) => r.kind === "term")?.extra).toBe(32 * 60);
    expect(studyHours(work, term, "2027-07-01", { ...standardLimits, term: 800 }).remaining).toBe(128 * 60);
  });
  it("splits unpaid breaks across semesters before checking study hours", () => {
    const job: Job = { id: "a", name: "교내", kind: "scholarship", archived: false, terms: [defaultTerms()] };
    const shifts = [{ ...newShift(job, "2027-08-31"), start: "23:00", end: "02:00", pause: 30, pauseAt: 45 }];
    const work = { jobs: [job], rates: {}, shifts, rev: "" };
    expect(studyHours(work, term, "2027-07-01").minutes).toBe(45);
    expect(studyHours(work, "2027-2", "2028-01-01").minutes).toBe(105);
  });
  it("keeps both school vacations with their work terms through the last day", () => {
    expect(currentTerm("2027-01-31")).toBe("2026-2");
    expect(currentTerm("2027-03-01")).toBe(term);
    expect(currentTerm("2027-08-31")).toBe(term);
    expect(currentTerm("2027-09-01")).toBe("2027-2");
    expect(currentTerm("2028-02-29")).toBe("2027-2");
  });
  it("only applies the known term tables and caps at remaining tuition", () => {
    expect(aidLimit(term, "standard", "b")).toBe(2200000);
    expect(aidLimit("2026-2", "first", "c")).toBe(2325000);
    expect(aidLimit(term, "third", "c", 3400000)).toBe(3400000);
    expect(aidLimit(term, "third", "d", 1350000)).toBe(1000000);
    expect(aidLimit("2026-1", "standard", "base")).toBe(Infinity);
    expect(aidLimit(term, "standard", "e")).toBe(0);
    expect(aidLimit("2028-1", "standard", "a")).toBeUndefined();
  });
  it("separates discounts from cash, living expenses, work scholarships and missed awards", () => {
    const data = emptyLedger();
    data.tuition.push({ id: "u", term, amount: 3400000, loans: 600000 });
    data.awards.push(
      award({ state: "paid" }),
      award({ method: "cash", amount: 250000, state: "paid", purpose: "living" }),
      award({ method: "wage", purpose: "work", kind: "work", amount: 100000, state: "won" }),
      award({ archived: true, method: "loan", state: "paid", amount: 400000 }),
      award({ state: "lost" }),
      award({ term: "2026-2", state: "paid" }),
      award({ state: "submitted", amount: 550000 }),
    );
    expect(college(data, term)).toMatchObject({
      balance: 600000,
      tuition: 2200000,
      paid: 250000,
      work: 100000,
      living: 250000,
      repaid: 400000,
      over: 0,
      planned: 550000,
    });
    data.awards.push(award({ state: "won", amount: 900000 }));
    expect(college(data, term)).toMatchObject({ balance: 0, over: 300000 });
    expect(college(data, "2026-2").over).toBe(0);
  });
  it("separates deadlines, removes completed tasks, and never posts estimates", () => {
    const data = emptyLedger(),
      a = award();
    data.awards.push(a);
    const tasks = () => scheduleItems(scheduleRecords(data), span).map((i) => i.title);
    expect(tasks()).toEqual(["장학금 신청 마감", "장학금 서류 마감", "가구원 동의 마감"]);
    a.state = "submitted";
    a.documents = true;
    expect(tasks()).toEqual(["가구원 동의 마감"]);
    a.consent = true;
    expect(tasks()).toEqual([]);
    a.state = "won";
    expect(tasks()).toEqual(["장학금 지급 예정"]);
    a.state = "paid";
    expect(tasks()).toEqual([]);
    a.state = "lost";
    expect(tasks()).toEqual([]);
    a.state = "planned";
    a.archived = true;
    expect(tasks()).toEqual([]);
    expect(data.entries).toEqual([]);
  });
});
describe("가계부와 달력", () => {
  it("treats transfers as neutral and card payments without duplicate expense", () => {
    const d = emptyLedger();
    d.accounts.push({ id: "card", name: "신용", kind: "credit", opening: 0, payday: 31, archived: false });
    d.entries.push(
      entry(100000, "in"),
      entry(13000, "out", { account: "card" }),
      entry(13000, "transfer", { to: "card" }),
      entry(1200, "out", { removed: true }),
      entry(700, "in", { day: "2027-01-01" }),
    );
    expect(accountsAt(d, day).get("")).toBe(87000);
    expect(accountsAt(d, day).get("card")).toBe(0);
    expect(entriesFor(d, undefined, true)).toHaveLength(1);
    expect(totals(entriesFor(d, { from: day, to: day }))).toMatchObject({
      received: 100000,
      spent: 13000,
      net: 87000,
      capital: 87000,
    });
    expect(scheduleItems(scheduleRecords(d), span).map((i) => i.day)).toEqual([
      day,
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });
  it("does not count borrowed principal or savings transfers as income or spending", () => {
    const d = emptyLedger();
    d.entries.push(
      entry(100000, "draw", { principal: 100000 }),
      entry(20500, "repay", { principal: 20000, category: "대출이자" }),
      entry(10000, "save", { principal: 10000 }),
      entry(10800, "redeem", { principal: 10000 }),
    );
    expect(totals(d.entries)).toMatchObject({ received: 800, spent: 500, net: 300, capital: 80300 });
    expect(accountsAt(d, day).get("")).toBe(80300);
  });
  it("retains day-of-month across short months and supports end dates", () => {
    expect(afterMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(afterMonths("2027-01-31", 2)).toBe("2027-03-31");
    const d = emptyLedger();
    d.plans.push({
      id: "a",
      name: "정기",
      kind: "out",
      category: "구독",
      account: "",
      start: day,
      end: "2027-03-01",
      amount: 1000,
      interval: 2,
      archived: false,
    });
    const rows = () => scheduleItems(scheduleRecords(d), span).map((i) => i.day);
    expect(rows()).toEqual([day, "2027-02-28"]);
    const e = entry(1000, "out", { origin: "rule", ref: "a", stamp: day });
    d.entries.push(e);
    expect(ledgerEntry(d, "rule", "a", day)).toBe(e);
    expect(rows()).toEqual(["2027-02-28"]);
    e.removed = true;
    expect(ledgerEntry(d, "rule", "a", day)).toBeUndefined();
    expect(rows()).toEqual([day, "2027-02-28"]);
  });
  it("posts exactly one monthly payment per stamp and keeps maturity separate", () => {
    const d = emptyLedger();
    d.products.push(
      product({ months: 2 }),
      product({ id: "s", months: 2, kind: "saving", method: "simple" }),
    );
    d.entries.push(entry(120000, "save", { origin: "product", ref: "s", stamp: "0" }));
    const due = scheduleItems(scheduleRecords(d), span);
    expect(due.filter((d) => d.tab === "loans").map((d) => d.stamp)).toEqual(["0", "1"]);
    expect(due.filter((d) => d.tab === "savings").map((d) => d.stamp)).toEqual(["1", "maturity"]);
    d.products[0].archived = true;
    expect(scheduleItems(scheduleRecords(d), span).filter((d) => d.tab === "loans")).toEqual([]);
  });
});
describe("상환과 저축", () => {
  it("computes level principal, level payment, and bullet under fixed interest", () => {
    const loan = loanPlan(product());
    expect(loan.interest).toBe(78000);
    expect(loan.total).toBe(1278000);
    expect(loan.rows[0]).toMatchObject({
      amount: 112000,
      principal: 100000,
      interest: 12000,
      day: "2027-01-31",
    });
    expect(loan.rows.at(-1)!.balance).toBe(0);
    const even = loanPlan(product({ method: "even", grace: 2 }));
    expect(even.rows[0].amount).toBe(12000);
    expect(even.rows[1].principal).toBe(0);
    expect(even.rows[2].amount).toBe(even.rows[9].amount);
    expect(loanPlan(product({ method: "bullet" }))).toMatchObject({ interest: 144000, total: 1344000 });
  });
  it("conserves principal including won rounding, low amounts, zero rates and long terms", () => {
    for (const method of ["even", "flat", "bullet"] as const)
      for (const rate of [0, 1, 170, 1500])
        for (const months of [1, 2, 61, 600]) {
          const r = loanPlan(product({ method, rate, months, amount: 123451 }));
          expect(r.rows.reduce((a, i) => a + i.principal, 0)).toBe(123451);
          expect(r.rows.every((x) => x.principal >= 0 && x.balance >= 0)).toBe(true);
          expect(r.rows.at(-1)!.balance).toBe(0);
          expect(r.rows.reduce((a, i) => a + i.amount, 0)).toBe(r.total);
        }
  });
  it("accounts for booked principal only, not scheduled or hidden payments", () => {
    const p = product();
    const paid = productPayments([
      entry(1200000, "draw", { origin: "product", ref: "p", stamp: "draw", principal: 1200000 }),
      entry(112000, "repay", {
        origin: "product",
        ref: "p",
        stamp: "0",
        principal: 100000,
        day: "2027-01-31",
      }),
      entry(109000, "repay", {
        origin: "product",
        ref: "p",
        stamp: "1",
        principal: 100000,
        day: "2027-02-28",
        removed: true,
      }),
    ]);
    expect(pendingPrincipal(p, paid.get("p"), "2026-12-30")).toBe(0);
    expect(pendingPrincipal(p, paid.get("p"), day)).toBe(1200000);
    expect(pendingPrincipal(p, paid.get("p"), "2027-03-01")).toBe(1100000);
  });
  it("distinguishes deposit vs instalments, tax and matching support", () => {
    const deposit = product({ kind: "deposit", method: "simple", tax: 1540 });
    expect(savingPlan(deposit)).toMatchObject({ interest: 144000, tax: 22176, total: 1321824 });
    const saving = { ...deposit, kind: "saving" as const, amount: 100000 };
    expect(savingPlan(saving)).toMatchObject({
      principal: 1200000,
      interest: 78000,
      tax: 12012,
      total: 1265988,
    });
    expect(savingPlan({ ...saving, method: "compound" }).interest).toBeGreaterThan(78000);
    expect(savingPlan({ ...saving, tax: 0, support: 1200, months: 36, amount: 500000 }).support).toBe(
      2160000,
    );
  });
  it("uses base interest on program contributions separately from personal savings", () => {
    const p = product({
      kind: "saving",
      method: "simple",
      program: "future",
      amount: 500000,
      months: 36,
      rate: 700,
      support: 600,
      tax: 0,
    });
    expect(validProduct(p)).toBe(true);
    const r = savingPlan(p);
    expect(r).toMatchObject({
      principal: 18000000,
      support: 1080000,
      matchingInterest: 78750,
      tax: 0,
      interest: 2021250,
      total: 21101250,
    });
    expect(r.rows.reduce((n, r) => n + r.interest, 0)).toBe(r.interest);
    expect(savingPlan({ ...p, support: 0 }).matchingInterest).toBe(0);
    expect(savingPlan({ ...p, support: 1200 }).support).toBe(2160000);
    for (const patch of [{ amount: 500001 }, { months: 24 }, { rate: 810 }, { tax: 1540 }, { support: 1199 }])
      expect(validProduct({ ...p, ...patch })).toBe(false);
  });
  it("keeps the Busan fixed contribution separate from generic savings", () => {
    const p = product({
      kind: "saving",
      method: "simple",
      program: "busan",
      amount: 100000,
      months: 24,
      rate: 0,
      support: 10000,
    });
    expect(validProduct(p)).toBe(true);
    expect(savingPlan(p).total).toBe(4800000);
    expect(savingPlan({ ...p, months: 36 }).total).toBe(7200000);
    expect(validProduct({ ...p, months: 25 })).toBe(false);
    expect(validProduct({ ...p, amount: 110000 })).toBe(false);
  });
  it("rejects out-of-range rates, terms and unsafe products", () => {
    expect(validProduct(product())).toBe(true);
    for (const p of [
      { months: 0 },
      { months: 601 },
      { amount: NaN },
      { grace: 12 },
      { rate: 10001 },
      { start: "2200-12-31" },
    ])
      expect(validProduct(product(p))).toBe(false);
    expect(validProduct(product({ method: "compound", kind: "saving", rate: 10000, months: 600 }))).toBe(
      false,
    );
  });
});
describe("세금과 공제", () => {
  it("uses progressive rates on the taxable base", () => {
    expect(bracketTax(0).national).toBe(0);
    expect(bracketTax(14000000).national).toBe(840000);
    expect(bracketTax(50000000).national).toBe(6240000);
    expect(bracketTax(88000000).national).toBe(15360000);
    expect(bracketTax(1000000000).national).toBe(384060000);
    expect(bracketTax(1001000000).national).toBe(384510000);
    expect(simpleSettlement(20000000, 0, 660000)).toMatchObject({
      national: 1740000,
      total: 1914000,
      delta: 1254000,
    });
    expect(simpleSettlement(1000000, 90000, 50000).delta).toBe(-50000);
  });
  it("separates service withholding, education credits and VAT", () => {
    expect(withholding(1000000, 330)).toEqual({ amount: 33000, net: 967000 });
    expect(vat(110000, true)).toEqual(vat(100000, false));
    expect(tuitionCredit(10000000, true)).toBe(1500000);
    expect(tuitionCredit(10000000, false)).toBe(1350000);
  });
  it("applies three-month bonus prorating and the higher daily wage", () => {
    expect(severance(365, 90, 9000000, 3600000, 0, 0)).toEqual({
      average: 110000,
      daily: 110000,
      gross: 3300000,
    });
    expect(severance(730, 90, 9000000, 0, 0, 120000).gross).toBe(7200000);
  });
});
