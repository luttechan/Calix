import type { EventItem } from "./types";
import { deadlineTime, eventResolved } from "./dates";
export type EventFilter = "all" | "pending" | "done" | "overdue";
export function matchesEventFilter(
  event: EventItem,
  filter: EventFilter,
  now = Date.now(),
) {
  if (filter === "all") return true;
  if (filter === "done") return eventResolved(event);
  if (filter === "pending") return !eventResolved(event);
  return (
    !eventResolved(event) &&
    (deadlineTime(event) ?? Infinity) <= now
  );
}
