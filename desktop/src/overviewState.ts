import type { EventItem } from "./types";
import { dateKey, deadlineDay, deadlineTime, eventResolved } from "./dates";

const titles = new Intl.Collator("ko");
export function deadlineGroup(event: EventItem, now: Date, today = dateKey(now)): string {
  if (eventResolved(event)) return "completed";
  const due = deadlineTime(event);
  if (due === undefined) return "undated";
  if (due <= now.getTime()) return "overdue";
  if (deadlineDay(event) === today) return "today";
  return due - now.getTime() <= 7 * 86_400_000 ? "week" : "later";
}
export function orderByDeadline(events: EventItem[]) {
  return [...events].sort((a, b) =>
    (deadlineTime(a) ?? Infinity) - (deadlineTime(b) ?? Infinity) || titles.compare(a.title, b.title));
}

export function groupDeadlines(events: EventItem[], now: Date) {
  const groups = new Map<string, EventItem[]>();
  const today = dateKey(now);
  for (const event of events) {
    const key = deadlineGroup(event, now, today);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  return groups;
}

export function courseProgress(items: readonly EventItem[]) {
  const counts = { assignment: { done: 0, total: 0 }, movie: { done: 0, total: 0 } };
  for (const item of items) {
    if (item.kind !== "assignment" && item.kind !== "movie") continue;
    const count = counts[item.kind];
    count.total++;
    if (eventResolved(item)) count.done++;
  }
  const label = (value: typeof counts.movie) => value.done + "/" + value.total;
  return { assignments: label(counts.assignment), videos: label(counts.movie) };
}

export function indexCourses(courses: {id: number; name: string}[], events: EventItem[], fallback: string) {
  const empty = (id: number, name: string) => ({
    id, name, items: [] as EventItem[], pending: [] as EventItem[],
  });
  const groups = new Map(courses.map(c => [c.id, empty(c.id, c.name)]));
  for (const event of events) {
    let group = groups.get(event.course_id);
    if (!group) {
      group = empty(event.course_id, event.course_name || fallback);
      groups.set(group.id, group);
    }
    group.items.push(event);
    if (!eventResolved(event)) group.pending.push(event);
  }
  return [...groups.values()].sort((a, b) => titles.compare(a.name, b.name));
}
