import { weekColumn, type WeekStart } from "./weekOrder";
import {
  addDays,
  blockConflicts,
  clockTime,
  dateFrom,
  minutes,
  weekday,
  weekDays,
  type Block,
  type Color,
} from "./plannerData";

export type Folder = { name: string; color: Color };
export type MonthBoard = { blocks: Block[]; projects: Folder[] };
export type BoardMode = "matrix" | "week" | "day" | "month";
export const quadrants = [
  { label: "중요하고 긴급한 일", priority: true, urgent: true, color: "rose" },
  { label: "중요한 일", priority: true, urgent: false, color: "sky" },
  { label: "긴급한 일", priority: false, urgent: true, color: "amber" },
  { label: "나중에 할 일", priority: false, urgent: false, color: "mint" },
] as const;
export const placement = (block: Partial<Block>) =>
  (block.priority ? 0 : 2) + (block.urgent ? 0 : 1);
export function monthDays(day: string, origin: WeekStart = "monday") {
  const first = day.slice(0, 7) + "-01";
  const end = dateFrom(first);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  const offset = weekColumn(weekday(first),origin);
  const length = Math.ceil((offset + end.getUTCDate()) / 7) * 7;
  return Array.from({ length }, (_, i) => addDays(first, i - offset));
}
export function inWindow(rows: Block[], day: string, mode: BoardMode) {
  if (mode === "day") return rows.filter((b) => b.day === day);
  if (mode === "month") return rows.filter((b) => b.day.slice(0, 7) === day.slice(0, 7));
  const days = weekDays(day);
  return rows.filter((b) => b.day >= days[0] && b.day <= days[6]);
}
export const byOrder = (a: Block, b: Block) =>
  a.day.localeCompare(b.day) ||
  Number(a.done) - Number(b.done) ||
  (a.at || "99").localeCompare(b.at || "99") ||
  placement(a) - placement(b) ||
  a.title.localeCompare(b.title);
export function canPlace(
  all: Block[],
  entry: Pick<Block, "day" | "duration" | "id" | "at">,
  current: string,
) {
  if (entry.day < "1900-01-01" || entry.day > "2199-12-31") return "날짜를 확인하세요.";
  const existing = all.find((r) => r.id === entry.id);
  if (existing?.done && entry.day > current) return "완료한 계획은 미래로 옮길 수 없습니다.";
  if (!entry.at) return "";
  if (minutes(entry.at) + entry.duration > 1440)
    return "자정을 넘기는 계획은 날짜별로 나눠 등록하세요.";
  if (
    blockConflicts(
      entry,
      all.filter((r) => r.day === entry.day),
    ).length
  )
    return "시간이 겹치는 계획";
  return "";
}
export function nextGap(rows: Block[], day: string, span: number) {
  for (let at = 9 * 60; at <= 1440 - span; at += 15) {
    const slot = clockTime(at);
    if (!canPlace(rows, { id: "", duration: span, day, at: slot }, day)) return slot;
  }
  return "";
}
