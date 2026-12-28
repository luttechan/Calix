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
  // Parse once per item. Large imported timetables can have thousands of rows.
  return events.map(item => {
    const time = Date.parse(item.due_at || "");
    return { item, time: Number.isFinite(time) ? time : Infinity };
  }).sort((a, b) => a.time - b.time || a.item.title.localeCompare(b.item.title, "ko"))
    .map(({ item }) => item);
}

export function groupDeadlines(events: EventItem[], now: Date) {
  const groups = new Map<string, EventItem[]>();
  for (const event of events) {
    const key = deadlineGroup(event, now);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  return groups;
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
    if (!event.completed) group.pending.push(event);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "ko"));
}
