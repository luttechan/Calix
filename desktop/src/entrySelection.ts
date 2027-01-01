import { entriesFor, totals, type Entry, type LedgerData, type Origin } from "./ledgerData";
import type { Range } from "./workPay";

export const entryOrigins: Record<Origin, string> = {
  manual: "직접 입력",
  job: "급여",
  rule: "정기 거래",
  award: "장학금",
  product: "금융 상품",
  card: "카드 결제",
};
export const entryOrder = {
  recent: "최신순",
  earliest: "오래된순",
  largest: "높은 금액순",
  smallest: "낮은 금액순",
  name: "이름순",
};
export type EntryFilter = "all" | "in" | "out" | "transfer" | "removed";
export type SelectionOptions = {
  account: string;
  filter: EntryFilter;
  query: string;
  origin: Origin | "*";
  order: keyof typeof entryOrder;
  category: string;
  min: number;
  max: number;
};
export const clearFilter: SelectionOptions = {
  account: "*",
  filter: "all",
  query: "",
  origin: "*",
  order: "recent",
  category: "*",
  min: 0,
  max: 0,
};
export function entryRows(data: LedgerData, range: Range | undefined, opts: SelectionOptions) {
  const { account, filter, query, origin, order, category, min, max } = opts;
  const names = new Map(data.accounts.map((a) => [a.id, a.name]));
  names.set("", "기본 지갑");
  const words = query
    .trim()
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .split(/\s+/)
    .filter(Boolean);
  const rows = entriesFor(data, range, filter === "removed").filter((e) => {
    if (account !== "*" && e.account !== account && !(e.kind === "transfer" && e.to === account))
      return false;
    if (
      (filter === "in" && e.kind !== "in" && e.kind !== "redeem") ||
      (filter === "out" && e.kind !== "out" && e.kind !== "repay") ||
      (filter === "transfer" && e.kind !== "transfer" && e.kind !== "save" && e.kind !== "draw")
    )
      return false;
    if (
      (origin !== "*" && origin !== e.origin) ||
      (category !== "*" && category !== e.category) ||
      e.amount < min ||
      (max > 0 && e.amount > max)
    )
      return false;
    if (!words.length) return true;
    const line = [
      e.title,
      e.note,
      e.category,
      e.day,
      e.day.replaceAll("-", "."),
      e.day.replaceAll("-", "/"),
      entryOrigins[e.origin],
      e.amount + "원",
      names.get(e.account),
      e.kind === "transfer" ? names.get(e.to) : "",
    ]
      .join(" ")
      .normalize("NFKC")
      .toLowerCase();
    return words.every((q) => line.includes(q));
  });
  if (order === "earliest") return rows.reverse();
  if (order === "largest") return rows.sort((a, b) => b.amount - a.amount);
  if (order === "smallest") return rows.sort((a, b) => a.amount - b.amount);
  if (order === "name") return rows.sort((a, b) => a.title.localeCompare(b.title, "ko"));
  return rows;
}
export function selectionStats(entries: Entry[]) {
  const result = totals(entries.map((r) => (r.removed ? { ...r, removed: false } : r)));
  const origins = new Set(entries.filter((e) => e.origin !== "manual").map((e) => e.origin));
  const transfer = entries.filter((e) => e.kind === "transfer").reduce((n, e) => n + e.amount, 0);
  return { ...result, transfer, origins: [...origins] };
}
