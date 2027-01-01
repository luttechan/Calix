import type { Range, WorkData } from "./workPay";
import { newId, payPeriod, won } from "./workPay";
import { addDays, dayDiff } from "./plannerData";

export type Account = {
  id: string;
  name: string;
  kind: "bank" | "credit" | "cash" | "prepaid";
  opening: number;
  payday: number;
  archived: boolean;
};
export type EntryKind = "in" | "out" | "transfer" | "draw" | "repay" | "save" | "redeem";
export type Origin = "manual" | "job" | "rule" | "award" | "product" | "card";
export type Entry = {
  id: string;
  day: string;
  kind: EntryKind;
  title: string;
  amount: number;
  principal: number;
  category: string;
  account: string;
  to: string;
  origin: Origin;
  ref: string;
  stamp: string;
  note: string;
  removed: boolean;
};
export type Plan = {
  id: string;
  name: string;
  kind: "in" | "out";
  amount: number;
  account: string;
  category: string;
  start: string;
  end: string;
  interval: number;
  archived: boolean;
};
export type Award = {
  id: string;
  name: string;
  term: string;
  kind: "national" | "school" | "external" | "work";
  purpose: "tuition" | "living" | "work";
  method: "cash" | "discount" | "loan" | "wage";
  state: "planned" | "submitted" | "won" | "paid" | "lost";
  amount: number;
  due: string;
  papers: string;
  payment: string;
  documents: boolean;
  consent: boolean;
  wantsConsent: boolean;
  note: string;
  archived: boolean;
};
export type Tuition = { id: string; term: string; amount: number; loans: number };
export type Budget = { id: string; month: string; category: string; amount: number };
export type ProductKind = "loan" | "deposit" | "saving";
export type Product = {
  program?: "future" | "busan";
  id: string;
  kind: ProductKind;
  name: string;
  start: string;
  amount: number;
  months: number;
  rate: number;
  method: "even" | "flat" | "bullet" | "simple" | "compound";
  grace: number;
  tax: number;
  support: number;
  account: string;
  note: string;
  archived: boolean;
};
export type LedgerRecords = {
  accounts: Account[];
  entries: Entry[];
  plans: Plan[];
  awards: Award[];
  tuition: Tuition[];
  budgets: Budget[];
  products: Product[];
};
export type LedgerData = LedgerRecords & { rev: string };
export type LedgerTable = keyof LedgerRecords;
export type LedgerWrite = { [K in LedgerTable]: { table: K; record: LedgerRecords[K][number] } }[LedgerTable];
export type LedgerChange = { writes: LedgerWrite[] } | { entrySelection: {ids:string[];removed:boolean} };
export const emptyLedger = (): LedgerData => ({
  accounts: [],
  entries: [],
  plans: [],
  awards: [],
  tuition: [],
  budgets: [],
  products: [],
  rev: "",
});
export const categories = {
  in: ["급여", "장학금", "용돈", "생활비", "지원금", "환급", "이자", "기타 수입"],
  out: [
    "식비",
    "교통",
    "주거",
    "등록금",
    "학업",
    "통신",
    "구독",
    "쇼핑",
    "의료",
    "문화",
    "경조사",
    "세금",
    "대출이자",
    "기타 지출",
  ],
};
export const accountKinds = { bank: "계좌", credit: "신용카드", cash: "현금", prepaid: "선불 및 간편결제" };
export const entryKinds = {
  in: "수입",
  out: "지출",
  transfer: "이체",
  draw: "대출금 입금",
  repay: "대출 상환",
  save: "예적금 납입",
  redeem: "만기 수령",
};
export const awardKinds = { national: "국가", school: "교내", external: "교외", work: "근로" };
export const purposes = { tuition: "등록금", living: "생활비", work: "근로" };
export const awardMethods = {
  cash: "계좌 입금",
  discount: "등록금 감면",
  loan: "학자금대출 상환",
  wage: "근로장학 급여 연동",
};
export const awardStates = {
  planned: "신청 전",
  submitted: "신청 완료",
  won: "선발",
  paid: "지급 완료",
  lost: "미선발",
};
export const productKinds = { loan: "대출", deposit: "예금", saving: "적금" };
export const methods = {
  even: "원리금균등",
  flat: "원금균등",
  bullet: "만기일시",
  simple: "단리",
  compound: "월복리",
};
export const monthStamp = (date: string) => date.slice(0, 7);
export const currentTerm = (day: string) => {
  const month = Number(day.slice(5, 7));
  return String(Number(day.slice(0, 4)) - (month < 3 ? 1 : 0)) + "-" + (month < 3 || month >= 9 ? 2 : 1);
};
export const termLabel = (term: string) => term.slice(0, 4) + "년 " + term.slice(5) + "학기";
export function studyWindow(term: string): Range {
  const year = Number(term.slice(0, 4));
  return term.endsWith("-1")
    ? { from: year + "-03-01", to: year + "-08-31" }
    : { from: year + "-09-01", to: addDays(year + 1 + "-03-01", -1) };
}
export function studyReport(work: WorkData, entries: Entry[], term: string, today: string) {
  const range = studyWindow(term);
  const jobs = work.jobs.filter((j) => j.kind === "scholarship");
  const ids = new Set(jobs.map((j) => j.id));
  const summary = payPeriod({ ...work, jobs, shifts: work.shifts.filter((s) => ids.has(s.job)) }, range);
  const received = wageReceipts(
    entries.filter(
      (e) => ids.has(e.ref) && payStamp(e) >= range.from.slice(0, 7) && payStamp(e) <= range.to.slice(0, 7),
    ),
    today,
    "",
  ).total;
  return { summary, received };
}
// 한국장학재단 학기당 기본 상한. 2027년은 예산안 기준이며 추가지원은 별도 심사.
export const aidTypes = { standard: "Ⅰ유형", first: "다자녀 첫째와 둘째", third: "다자녀 셋째 이상" };
export const aidBands = {
  2026: { base: "기초 및 차상위", a: "1~3구간", b: "4~6구간", c: "7~8구간", d: "9구간", e: "10구간" },
  2027: { base: "기초 및 차상위", a: "가 구간", b: "나 구간", c: "다 구간", d: "라 구간", e: "마 구간" },
};
export type AidBand = keyof (typeof aidBands)[2027];
export function aidLimit(term: string, type: keyof typeof aidTypes, band: AidBand, tuition?: number) {
  if (!/^(2026|2027)-[12]$/.test(term)) return undefined;
  const caps = {
    standard: { base: Infinity, a: 3000000, b: 2200000, c: 1800000, d: 500000, e: 0 },
    first: { base: Infinity, a: 3050000, b: 2525000, c: 2325000, d: 675000, e: 0 },
    third: { base: Infinity, a: Infinity, b: Infinity, c: Infinity, d: 1000000, e: 0 },
  };
  return Math.min(caps[type][band], tuition ?? Infinity);
}
export const deadline = (day: string, today: string) => {
  const difference = dayDiff(today, day);
  return difference === 0 ? "오늘" : difference > 0 ? "D−" + difference : "마감";
};
export function newEntry(day: string, kind: EntryKind = "out"): Entry {
  return {
    id: newId(),
    day,
    kind,
    title: "",
    amount: 0,
    principal: 0,
    category: kind === "in" ? "급여" : kind === "out" ? "식비" : "이체",
    account: "",
    to: "",
    origin: "manual",
    ref: "",
    stamp: "",
    note: "",
    removed: false,
  };
}
export const ledgerEntry = (data: LedgerData, origin: Origin, ref: string, stamp = "") =>
  data.entries.find((e) => !e.removed && e.origin === origin && e.ref === ref && e.stamp === stamp);
// A December paycheck can arrive in January. Pay summaries use the work month,
// cash-flow reports and custom receipt date ranges use the transaction date.
export const payStamp = (e: Entry) => e.stamp.slice(0, 7);
export function paymentsBySite(entries: Entry[], month: string, today: string) {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.removed || e.origin !== "job" || e.day > today || payStamp(e) !== month) continue;
    const rows = groups.get(e.ref) ?? [];
    rows.push(e);
    groups.set(e.ref, rows);
  }
  for (const rows of groups.values()) rows.sort((a, b) => a.day.localeCompare(b.day));
  return groups;
}
export function wageReceipts(entries: Entry[], today: string, filter: string, period?: Range | string) {
  let count = 0,
    total = 0;
  const years = new Map<string, number>();
  for (const e of entries) {
    if (e.origin !== "job" || e.kind !== "in" || e.removed || e.day > today || (filter && e.ref !== filter))
      continue;
    if (
      typeof period === "string"
        ? payStamp(e) !== period
        : period && (e.day < period.from || e.day > period.to)
    )
      continue;
    const year = e.stamp.slice(0, 4);
    years.set(year, (years.get(year) ?? 0) + e.amount);
    total += e.amount;
    count++;
  }
  return { total, count, years };
}
export const paidKey = (origin: Origin, ref: string, stamp: string) => [origin, ref, stamp].join(":");
export function settled(data: LedgerData) {
  return new Set(
    data.entries
      .filter((e) => !e.removed && e.origin !== "manual")
      .map((e) => paidKey(e.origin, e.ref, e.stamp)),
  );
}
export const income = (e: Entry) =>
  e.kind === "in" ? e.amount : e.kind === "redeem" ? e.amount - e.principal : 0;
export const expense = (e: Entry) =>
  e.kind === "out" ? e.amount : e.kind === "repay" ? e.amount - e.principal : 0;
export const flow = (e: Entry) =>
  e.kind === "in" || e.kind === "redeem" || e.kind === "draw" ? e.amount : -e.amount;
export const shownAmount = (e: Entry) =>
  (e.kind === "transfer" ? "" : flow(e) > 0 ? "+" : "−") + won(e.amount);
export function accountsAt(data: LedgerData, asOf: string) {
  const balances = new Map<string, number>(data.accounts.map((a) => [a.id, a.opening]));
  balances.set("", 0);
  for (const e of data.entries) {
    if (e.removed || e.day > asOf) continue;
    balances.set(e.account, (balances.get(e.account) ?? 0) + flow(e));
    if (e.kind === "transfer") balances.set(e.to, (balances.get(e.to) ?? 0) + e.amount);
  }
  return balances;
}
export function entriesFor(data: LedgerData, range?: Range, removed = false) {
  return data.entries
    .filter((e) => e.removed === removed && (!range || (e.day >= range.from && e.day <= range.to)))
    .reverse()
    .sort((a, b) => b.day.localeCompare(a.day));
}
export function totals(entries: Entry[]) {
  let received = 0,
    spent = 0,
    capital = 0;
  const byCategory = new Map<string, number>();
  for (const row of entries) {
    if (row.removed) continue;
    const cost = expense(row);
    received += income(row);
    spent += cost;
    if (cost) byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + cost);
    if (row.kind !== "transfer") capital += flow(row);
  }
  return { received, spent, net: received - spent, capital, byCategory };
}
export type AwardReceipts = { total: number; last: string; rows: Entry[] };
export function awardReceipts(entries: Entry[]) {
  const byAward = new Map<string, AwardReceipts>();
  for (const e of entries) {
    if (e.removed || e.origin !== "award") continue;
    const group: AwardReceipts = byAward.get(e.ref) ?? { total: 0, last: "", rows: [] };
    group.total += e.amount;
    if (e.day > group.last) group.last = e.day;
    group.rows.push(e);
    byAward.set(e.ref, group);
  }
  return byAward;
}
export function remainingAward(a: Award, receipts?: AwardReceipts) {
  return a.state === "won" ? Math.max(0, a.amount - (receipts?.total ?? 0)) : 0;
}
// Updating an instalment must not replace the grant's original award amount.
// The linked payment and the status are committed as one revision.
export function entryWrites(data: LedgerData, e: Entry): LedgerWrite[] {
  const writes: LedgerWrite[] = [{ table: "entries", record: e }];
  if (e.origin !== "award") return writes;
  const a = data.awards.find((r) => r.id === e.ref);
  if (!a || a.method !== "cash" || (a.state !== "won" && a.state !== "paid")) return [];
  let received = e.removed ? 0 : e.amount;
  let last = e.removed ? "" : e.day;
  for (const r of data.entries) {
    if (r.removed || r.origin !== "award" || r.ref !== a.id || r.id === e.id) continue;
    received += r.amount;
    if (r.day > last) last = r.day;
  }
  const amount = a.amount || received;
  if (received > amount) return [];
  const complete = received > 0 && received === amount;
  writes.push({
    table: "awards",
    record: {
      ...a,
      amount,
      state: complete ? "paid" : "won",
      payment: complete ? last : a.state === "paid" || a.payment <= last ? "" : a.payment,
    },
  });
  return writes;
}
export function college(data: LedgerData, term: string, receipts = awardReceipts(data.entries)) {
  const row = data.tuition.find((r) => r.term === term);
  const awards = data.awards.filter((a) => a.term === term);
  let planned = 0,
    tuition = 0,
    living = 0,
    paid = 0,
    work = 0,
    repaid = 0;
  for (const a of awards) {
    if (a.state === "won" || a.state === "paid") {
      if (a.purpose === "tuition") tuition += a.amount;
      if (a.purpose === "living") living += a.amount;
      if (a.purpose === "work") work += a.amount;
      if (a.method === "cash") paid += receipts.get(a.id)?.total ?? (a.state === "paid" ? a.amount : 0);
      if (a.state === "paid" && a.method === "loan") repaid += a.amount;
    } else if (!a.archived && a.state !== "lost") planned += a.amount;
  }
  const total = row?.amount ?? 0;
  const loans = row?.loans ?? 0;
  return {
    row,
    awards,
    planned,
    tuition,
    living,
    paid,
    work,
    repaid,
    total,
    loans,
    balance: Math.max(0, total - tuition - loans),
    over: row ? Math.max(0, tuition + loans - total) : 0,
  };
}
