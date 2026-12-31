import { matchesEventFilter, type EventFilter } from "./eventFilters";
import { findDated } from "./quickFind";
import type { EventItem } from "./types";

export const splitKey = "calix.pc.schedule.width.1";
export const smallestList = 640;
export const smallestDrawer = 360;
export const skeletonDelay = 180;

// available is the content box with the side rail, gutters and scrollbar
// deducted. The grip is part of the drawer, not an extra column.
export function splitLayout(available: number, viewport: number, preference?: number) {
  const initial = Math.max(smallestDrawer, Math.min(460, Math.round(viewport * .32)));
  const max = Math.min(560, Math.floor(available - smallestList));
  const pinned = max >= smallestDrawer;
  const width = pinned
    ? Math.min(max, Math.max(smallestDrawer, Math.round(preference && Number.isFinite(preference) ? preference : initial)))
    : Math.min(420, viewport);
  return { pinned, width, max, initial };
}

export function readWidth(value: string | null): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n >= smallestDrawer && n <= 560 ? n : undefined;
}

export function nextWidth(width: number, key: string, max: number, rtl = false) {
  if (key === "Home") return smallestDrawer;
  if (key === "End") return max;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return;
  return Math.max(smallestDrawer, Math.min(max, width + ((key === "ArrowLeft") !== rtl ? 16 : -16)));
}

// No stripping arbitrary numerals ("A-1", "1.2", or course codes).
// Show a date chip only for a single unambiguous, whitespace-delimited
// full date that the existing date search can remove losslessly.
export function dateChip(q: string) {
  const matches = [...q.matchAll(/(?:^|\s)(\d{4})([.\/-])(\d{1,2})\2(\d{1,2})(?=\s|$)/g)];
  if (matches.length !== 1) return;
  const [raw, y, , m, d] = matches[0];
  const date = new Date(Date.UTC(+y,+m-1,+d));
  if (date.getUTCMonth() !== +m-1 || date.getUTCDate() !== +d || date.getUTCFullYear() !== +y) return;
  return {label:raw.trim(), rest:(q.slice(0,matches[0].index) + q.slice(matches[0].index + raw.length)).trim()};
}

export function searchSchedule(source: EventItem[], course: string, query: string, day: (row: EventItem) => string) {
  const text = query.trim();
  const dated = /\d/.test(text.normalize("NFKC"));
  const find = findDated(text);
  const searched = !text ? source :
    source.filter(e => find(dated ? day(e) : "", e.title, e.course_name ?? ""));
  const rows = course === "all" ? searched : searched.filter(e => String(e.course_id) === course);
  return { rows, empty: !source.length, noMatch: !searched.length };
}

export function filterSchedule(search: ReturnType<typeof searchSchedule>, filter: EventFilter, now: number) {
  const { rows } = search;
  const filtered = filter === "all" ? rows : [];
  const totals = { all: rows.length, done: 0, pending: 0, overdue: 0 };
  for (const row of rows) {
    const overdue = matchesEventFilter(row, "overdue", now);
    if (row.completed) totals.done++;
    else totals.pending++;
    if (overdue) totals.overdue++;
    if (filter === "overdue" ? overdue : filter === "done" ? row.completed : filter === "pending" && !row.completed)
      filtered.push(row);
  }
  const reason = filtered.length ? null : search.empty ? "empty" : search.noMatch ? "query" : "filter";
  return { rows, filtered, reason, totals };
}

export function scheduleResults(events: EventItem[], kind: string, course: string, query: string,
  filter: EventFilter, date: (s: string) => string, now: number) {
  const source = events.filter(e => e.kind === kind);
  const search = searchSchedule(source, course, query, e => e.due_at ? date(e.due_at) : "");
  const { rows, filtered, reason } = filterSchedule(search, filter, now);
  return { rows, filtered, reason };
}

export function listNotice(error: boolean, cached: boolean, loading: boolean) {
  if (loading && !cached) return "loading";
  return error ? cached ? "stale" : "failed" : "ready";
}

export function allowResultKey(event: { repeat: boolean; isComposing: boolean; keyCode?: number }) {
  return !event.repeat && !event.isComposing && event.keyCode !== 229;
}

export function commandText(value: string, settingsOnly?: boolean) {
  return !settingsOnly && value.startsWith(">") ? value.slice(1).trim() : null;
}

// Same gate is used from the row, keyboard, close button and menu. A new
// intent never steals an earlier pending decision or an in-flight save.
export type Visit = () => void;
export function draftGate() {
  let waiting: Visit | undefined;
  return {
    ask(visit: Visit, saving: boolean, modified: boolean) {
      if (saving || waiting) return "blocked";
      if (modified) { waiting = visit; return "confirm"; }
      visit();
      return "done";
    },
    resume() { waiting = undefined; },
    discard() { const next = waiting; waiting = undefined; next?.(); },
  };
}

export function rowTarget(order: string[], id: string, present: Set<string>) {
  const i = order.indexOf(id);
  if (present.has(id)) return id;
  if (i < 0) return;
  return order.slice(i + 1).find(e=>present.has(e)) ??
    order.slice(0,i).reverse().find(e=>present.has(e));
}
