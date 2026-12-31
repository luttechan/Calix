import type { Entry, Product } from "./ledgerData";
import { afterMonths } from "./ledgerSchedule";

export type ScheduleRow = {
  day: string;
  index: number;
  principal: number;
  interest: number;
  amount: number;
  balance: number;
};
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function policyIssue(p: Product) {
  if (p.program === "future") {
    if (p.kind !== "saving" || p.months !== 36 || p.amount > 500000)
      return "청년미래적금은 36개월, 월 최대 50만 원입니다.";
    if (p.tax !== 0 || ![0, 600, 1200].includes(p.support) || p.method !== "simple")
      return "가입 유형과 비과세 조건을 확인하세요.";
    if (p.rate < 500 || p.rate > 800) return "기본금리와 은행 우대금리 합계는 연 5~8% 범위에서 입력하세요.";
  }
  if (
    p.program === "busan" &&
    (p.kind !== "saving" || ![24, 36].includes(p.months) || p.amount !== 100000 || p.support !== 10000)
  )
    return "부산청년 기쁨두배통장은 월 10만 원, 24개월 또는 36개월입니다.";
  return "";
}
export function validProduct(p: Product) {
  if (policyIssue(p)) return false;
  if (
    !whole(p.amount) ||
    p.amount < 1 ||
    p.amount > 999999999999 ||
    !whole(p.rate) ||
    p.rate > 10000 ||
    !whole(p.months) ||
    p.months < 1 ||
    p.months > 600 ||
    !whole(p.grace) ||
    p.grace >= p.months ||
    !whole(p.tax) ||
    p.tax > 10000 ||
    !whole(p.support) ||
    p.support > 10000 ||
    !p.start ||
    afterMonths(p.start, p.months) > "2200-12-31"
  )
    return false;
  if (p.kind === "loan")
    return (
      ["even", "flat", "bullet"].includes(p.method) &&
      p.amount + Math.round((p.amount * p.rate) / 120000) <= 999999999999
    );
  if (!["simple", "compound"].includes(p.method)) return false;
  const count = p.kind === "deposit" ? 1 : p.months;
  if (p.amount * count > 999999999999) return false;
  const plan = savingPlan(p);
  return (
    Number.isSafeInteger(plan.interest) && Number.isSafeInteger(plan.total) && plan.total <= 999999999999
  );
}

// Monthly, end-of-period repayments. The last instalment absorbs won-rounding.
export function loanPlan(p: Product) {
  const rate = p.rate / 120000;
  const amortized = p.months - p.grace;
  const payment = rate
    ? (p.amount * rate) / -Math.expm1(-amortized * Math.log1p(rate))
    : p.amount / amortized;
  const rows: ScheduleRow[] = [];
  let balance = p.amount,
    interest = 0;
  for (let i = 1; i <= p.months; i++) {
    const fee = Math.round((balance * p.rate) / 120000);
    let principal = 0;
    if (i === p.months) principal = balance;
    else if (i > p.grace && p.method !== "bullet")
      principal = Math.max(
        0,
        Math.min(balance, Math.round(p.method === "flat" ? p.amount / amortized : payment - fee)),
      );
    balance -= principal;
    interest += fee;
    rows.push({
      day: afterMonths(p.start, i),
      index: i - 1,
      principal,
      interest: fee,
      amount: principal + fee,
      balance,
    });
  }
  return { rows, interest, principal: p.amount, total: p.amount + interest, end: rows.at(-1)!.day };
}

// Deposits pay at opening. The first savings instalment earns n months, the last earns one.
// The Future Savings simulation uses the published 5% base rate on matching
// contributions, assuming they are credited one month after each deposit.
export function savingPlan(p: Product) {
  const rows: ScheduleRow[] = [];
  const count = p.kind === "deposit" ? 1 : p.months;
  let compound = 0,
    interest = 0,
    matchingInterest = 0;
  const monthly = p.rate / 120000;
  for (let i = 0; i < count; i++) {
    const duration = p.months - i;
    const months = ((i + 1) * (p.months + duration)) / 2;
    const previous = interest;
    if (p.program === "future") matchingInterest = (p.amount * p.support * (months - i - 1)) / 2400000;
    if (p.method === "compound") {
      compound += p.amount * Math.expm1(Math.log1p(monthly) * duration);
      interest = compound + matchingInterest;
    } else {
      // Accumulate whole deposit-months before division so half-won ties stay exact.
      interest = (p.amount * p.rate * months) / 120000 + matchingInterest;
    }
    const rounded = Math.round(interest) - Math.round(previous);
    rows.push({
      index: i,
      day: afterMonths(p.start, i),
      principal: p.amount,
      amount: p.amount,
      interest: rounded,
      balance: p.amount * (i + 1),
    });
  }
  const principal = p.amount * count;
  interest = Math.round(interest);
  const tax = Math.round((interest * p.tax) / 10000);
  const support = Math.round((principal * p.support) / 10000);
  return {
    rows,
    principal,
    interest,
    matchingInterest: Math.round(matchingInterest),
    tax,
    support,
    total: principal + interest - tax + support,
    end: afterMonths(p.start, p.months),
  };
}
export function productPayments(entries: Entry[]) {
  const result = new Map<string, Map<string, Entry>>();
  for (const e of entries) {
    if (e.origin !== "product" || e.removed) continue;
    const map = result.get(e.ref) ?? new Map<string, Entry>();
    map.set(e.stamp, e);
    result.set(e.ref, map);
  }
  return result;
}
export function pendingPrincipal(p: Product, records: Map<string, Entry> | undefined, asOf: string) {
  if (p.start > asOf) return 0;
  let balance = p.kind === "loan" ? p.amount : 0;
  for (const e of records?.values() ?? []) {
    if (e.day <= asOf && e.kind !== "draw") balance += e.kind === "save" ? e.principal : -e.principal;
  }
  return Math.max(0, balance);
}

// 소득세법 제55조. Input is the taxable base after deductions, not gross salary.
export const brackets = [
  [14000000, 6],
  [50000000, 15],
  [88000000, 24],
  [150000000, 35],
  [300000000, 38],
  [500000000, 40],
  [1000000000, 42],
  [Infinity, 45],
] as const;
export function bracketTax(base: number) {
  let previous = 0,
    national = 0;
  const rows: { taxable: number; rate: number; tax: number }[] = [];
  for (const [limit, rate] of brackets) {
    if (previous >= base) break;
    const taxable = Math.min(limit, base) - previous;
    const tax = Math.floor((taxable * rate) / 100);
    national += tax;
    rows.push({ taxable, rate, tax });
    previous = limit;
  }
  return { rows, national };
}
export function withholding(base: number, basisPoints: number) {
  const amount = Math.round((base * basisPoints) / 10000);
  return { amount, net: base - amount };
}
export function vat(value: number, included: boolean) {
  const supply = included ? Math.round(value / 1.1) : value;
  const amount = included ? value - supply : Math.round(value / 10);
  return { supply, amount, total: supply + amount };
}
export function simpleSettlement(taxBase: number, credit: number, paid: number) {
  const { national, rows } = bracketTax(taxBase);
  const net = Math.max(0, national - credit);
  const local = Math.floor(net / 10);
  return { rows, national, local, total: net + local, delta: net + local - paid };
}
export function tuitionCredit(eligible: number, self: boolean) {
  return Math.floor((Math.min(eligible, self ? Infinity : 9000000) * 15) / 100);
}
export function severance(
  days: number,
  periodDays: number,
  wages: number,
  bonus: number,
  annual: number,
  ordinary: number,
) {
  const average = periodDays > 0 ? (wages + (bonus + annual) / 4) / periodDays : 0;
  const daily = Math.max(average, ordinary);
  return {
    daily: Math.round(daily),
    average: Math.round(average),
    gross: Math.round((daily * 30 * days) / 365),
  };
}
