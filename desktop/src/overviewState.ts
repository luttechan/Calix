import type { EventItem } from "./types";
import { dateKey } from "./dates";
export function deadlineGroup(event: EventItem, now: Date): string {
  if (event.completed) return "completed";
  const due = event.due_at ? new Date(event.due_at) : null;
  if (!due || !Number.isFinite(due.getTime())) return "undated";
  if (due <= now) return "overdue";
  if (dateKey(due) === dateKey(now)) return "today";
  return due.getTime() - now.getTime() <= 7 * 86_400_000 ? "week" : "later";
}
export function orderByDeadline(events: EventItem[]) {
  const time = (e: EventItem) => {
    const value = Date.parse(e.due_at || "");
    return Number.isFinite(value) ? value : Infinity;
  };
  return [...events].sort(
    (a, b) => time(a) - time(b) || a.title.localeCompare(b.title, "ko"),
  );
}
