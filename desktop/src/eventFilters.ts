import type { EventItem } from "./types";
import { deadlineTime } from "./dates";
export type EventFilter = "all" | "pending" | "done" | "overdue";
export function matchesEventFilter(
  event: EventItem,
  filter: EventFilter,
  now = Date.now(),
) {
  if (filter === "all") return true;
  if (filter === "done") return event.completed;
  if (filter === "pending") return !event.completed;
  return (
    !event.completed &&
    (deadlineTime(event) ?? Infinity) <= now
  );
}
