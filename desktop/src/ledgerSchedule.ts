import type { Account, Award, LedgerData, Plan, Product } from "./ledgerData";
import type { LedgerTab } from "./ledgerMenu";
import type { Range } from "./workPay";
import { paidKey, settled } from "./ledgerData";
import { shiftMonth } from "./dates";

export type AgendaRecords = {
  accounts: Pick<Account, "id" | "kind" | "payday">[];
  plans: Pick<Plan, "id" | "kind" | "start" | "end" | "interval">[];
  products: (Pick<Product, "id" | "kind" | "start" | "months"> & { firstPayment?: number })[];
  awards: Pick<
    Award,
    "id" | "state" | "due" | "papers" | "payment" | "documents" | "consent" | "wantsConsent"
  >[];
  posted: string[] | Set<string>;
};
export type Due = {
  day: string;
  ref: string;
  tab: LedgerTab;
  title: string;
  stamp: string;
};
export function scheduleRecords(data: LedgerData): AgendaRecords {
  const active = (r: { archived: boolean }) => !r.archived;
  return {
    accounts: data.accounts.filter(active),
    plans: data.plans.filter(active),
    products: data.products.filter(active).map((p) => ({
      id: p.id, kind: p.kind, start: p.start, months: p.months,
      firstPayment: p.kind === "loan" && p.amount * p.rate < 60000
        ? p.method === "bullet" ? p.months : p.grace + 1
        : 1,
    })),
    awards: data.awards.filter(active),
    posted: settled(data),
  };
}
export function dayOfMonth(month: string, number: number) {
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return month + "-" + String(Math.min(number, last)).padStart(2, "0");
}
export const afterMonths = (date: string, n: number) =>
  dayOfMonth(shiftMonth(date.slice(0, 7), n), Number(date.slice(8)));
const monthIndex = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
export function scheduleItems(data: AgendaRecords, range: Range) {
  const items: Due[] = [];
  const push = (day: string, ref: string, tab: LedgerTab, title: string, stamp = day) => {
    if (day && day >= range.from && day <= range.to) items.push({ day, ref, tab, title, stamp });
  };
  const posted = data.posted instanceof Set ? data.posted : new Set(data.posted);
  const start = monthIndex(range.from),
    end = monthIndex(range.to);
  for (const a of data.awards) {
    if (a.state === "lost" || a.state === "paid") continue;
    if (a.state === "planned") push(a.due, a.id, "awards", "장학금 신청 마감");
    if (a.state !== "won") {
      if (!a.documents) push(a.papers, a.id, "awards", "장학금 서류 마감");
      if (a.wantsConsent && !a.consent) push(a.papers, a.id, "awards", "가구원 동의 마감");
    }
    if (a.state === "won") push(a.payment, a.id, "awards", "장학금 지급 예정");
  }
  for (let m = start; m <= end; m++) {
    const month = shiftMonth(range.from.slice(0, 7), m - start);
    for (const a of data.accounts)
      if (a.kind === "credit" && !posted.has(paidKey("card", a.id, month)))
        push(dayOfMonth(month, a.payday), a.id, "accounts", "카드 결제일", month);
    for (const p of data.plans) {
      const index = m - monthIndex(p.start);
      if (index < 0 || index % p.interval) continue;
      const day = dayOfMonth(month, Number(p.start.slice(8)));
      if ((p.end && day > p.end) || posted.has(paidKey("rule", p.id, day))) continue;
      push(day, p.id, "entries", p.kind === "in" ? "정기 수입" : "정기 지출");
    }
    for (const p of data.products) {
      const n = m - monthIndex(p.start);
      if (n < 0 || n > p.months) continue;
      const day = dayOfMonth(month, Number(p.start.slice(8)));
      const loan = p.kind === "loan",
        mature = !loan && n === p.months;
      if ((loan && n < (p.firstPayment ?? 1)) || (p.kind === "deposit" && n !== 0 && !mature)) continue;
      const stamp = mature ? "maturity" : String(loan ? n - 1 : n);
      if (posted.has(paidKey("product", p.id, stamp))) continue;
      push(
        day,
        p.id,
        loan ? "loans" : "savings",
        loan ? "대출 상환일" : mature ? "예적금 만기" : p.kind === "saving" ? "적금 납입일" : "예금 예치일",
        stamp,
      );
    }
  }
  return items.sort((a, b) => a.day.localeCompare(b.day));
}
