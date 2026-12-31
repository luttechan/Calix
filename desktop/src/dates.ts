import { displayMonth } from "./dateEra";
import { weekColumn, type WeekStart } from "./weekOrder";
import type { EventItem } from "./types";
import { locale, t } from "./i18n";
export const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dueFormatters = new Map<string, Intl.DateTimeFormat>();

// One formatter per locale and shape, shared across all calendar cells and selectors.
const months = new Map<string, Intl.DateTimeFormat>();
export function monthName(month: number) {
  const language = locale();
  let format = months.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language, { month: "short", timeZone: "UTC" });
    months.set(language, format);
  }
  return format.format(Date.UTC(2000, month - 1));
}

export function monthTitle(year: string | number, month: string | number) {
  return displayMonth(year + "-" + String(month).padStart(2, "0"));
}
export function dateKey(value: Date | string = new Date()): string {
  return dayFormatter.format(value instanceof Date ? value : new Date(value));
}
// Dates are scoped to the event objects, so closing a workspace releases the
// index as well. Recheck the source value for rows edited in place.
type Dated = { due_at?: string | null };
const deadlines = new WeakMap<Dated, { source: string; time: number; day?: string }>();
function deadline(row: Dated) {
  const source = row.due_at;
  if (!source) return;
  let cached = deadlines.get(row);
  if (cached?.source !== source) {
    cached = { source, time: eventTime(source) };
    deadlines.set(row, cached);
  }
  return Number.isFinite(cached.time) ? cached : undefined;
}

export function deadlineTime(row: Dated) {
  return deadline(row)?.time;
}

export function deadlineDay(row: Dated) {
  const due = deadline(row);
  return due ? (due.day ??= dayFormatter.format(due.time)) : "";
}

// Keep unfinished items ahead of elapsed/untimed ones and wake the desk
// only at the next actual change. Stamps are school time, not host time.
export function nextDeskRows<T extends { stamp: string; done?: boolean }>(rows: readonly T[], day: string, now: number) {
  const future: T[] = [], earlier: T[] = [];
  let next: number | undefined;
  for (const row of rows) {
    const at = row.stamp && !row.done ? Date.parse(day + "T" + row.stamp.slice(0, 5) + ":00+09:00") : NaN;
    if (at >= now) {
      future.push(row);
      if (next === undefined || at < next) next = at;
    } else earlier.push(row);
  }
  return { ordered: future.concat(earlier), next };
}

export function orderByDeadline(events: readonly EventItem[]) {
  return [...events].sort((a, b) => (deadline(a)?.time ?? Infinity) - (deadline(b)?.time ?? Infinity));
}

export function monthGrid(month: string, origin: WeekStart = "monday"): string[] {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  first.setUTCDate(first.getUTCDate() - weekColumn((first.getUTCDay() + 6) % 7, origin));
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}
export function shiftMonth(month: string, step: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 7);
}
// Imported dates follow models.parse_datetime: no offset means UTC.
function eventStamp(value: string): string {
  if (/^\d{4}-\d\d-\d\d[Tt ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(value))
    return value.slice(0,10) + "T" + value.slice(11) + "Z";
  return value;
}
function eventTime(value: string | null | undefined) {
  if (!value || typeof value !== "string") return NaN;
  const date = /^(\d{4})-(\d\d)-(\d\d)(?:[Tt ]|$)/.exec(value);
  if (date) {
    const y = +date[1], m = +date[2], d = +date[3];
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const limit = m === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
    if (!y || !m || m > 12 || !d || d > limit) return NaN;
  }
  return Date.parse(eventStamp(value));
}

export function normalizeEventTiming(event: EventItem): EventItem {
  const due_at = event.due_at && Number.isFinite(eventTime(event.due_at)) ? eventStamp(event.due_at) : null;
  const start_at = !event.start_at ? event.start_at : Number.isFinite(eventTime(event.start_at)) ? eventStamp(event.start_at) : null;
  return event.due_at === due_at && event.start_at === start_at ? event : { ...event, due_at, start_at };
}

export function localInput(value: string | null) {
  const time = eventTime(value);
  return Number.isFinite(time)
    ? new Date(time + 9 * 3600000).toISOString().slice(0, 16)
    : "";
}
export function dueText(value: string | null) {
  const time = eventTime(value);
  if (!Number.isFinite(time)) return t("기한 없음");
  const language = locale();
  let formatter = dueFormatters.get(language);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, {
      timeZone: "Asia/Seoul",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    dueFormatters.set(language, formatter);
  }
  return formatter.format(time);
}
export function isExcusedMovie(event: EventItem) {
  return event.kind === "movie" && event.lms_data?.attendance_status === "excused";
}
export function eventResolved(event: EventItem) {
  return event.completed || !!event.manually_completed || isExcusedMovie(event);
}
export function weeklyMetrics(events: EventItem[], start: string, end: string) {
  const rows = events.filter(e => {
    if (e.manual) return false;
    const day = deadlineDay(e);
    if (!day) return false;
    return day >= start && day <= end;
  });
  const isDone = (e: EventItem) => e.manually_completed || isExcusedMovie(e) || (e.completed && e.completion_verified);
  const ratio = (kind: string) => {
    const all = rows.filter((e) => e.kind === kind),
      done = all.filter(isDone).length;
    return {
      total: all.length,
      done,
      percent: all.length ? Math.round((done / all.length) * 100) : null,
    };
  };
  return {
    videos: ratio("movie"),
    assignments: ratio("assignment"),
    pending: rows.filter((e) => !isDone(e)).length,
  };
}

export function status(event: EventItem, now = Date.now()): string {
  if (isExcusedMovie(event)) return t("공결");
  if (event.manually_completed && !event.source_completed)
    return t(event.kind === "movie" ? "수동 시청" : "수동 제출");
  if (!event.completion_verified && !event.manual)
    return t(event.kind === "movie" ? "시청 미확인" : "제출 미확인");
  if (event.kind === "movie" && event.lms_data?.attendance_status === "late")
    return t("지각 시청");
  if (event.kind === "assignment" && event.lms_data?.status) {
    const state = event.lms_data.status;
    if (state === "graded")
      return t(event.lms_data.late ? "채점 완료 (지각 제출)" : "채점 완료");
    if (state === "late") return t("지각 제출");
    if (state === "submitted") return t("제출 완료");
    if (state === "missing") return t("미제출");
  }
  if (event.completed) return t(event.kind === "movie" ? "시청 완료" : "완료");
  const due = deadlineTime(event);
  if (due === undefined) return t("기한 없음");
  const diff = due - now;
  if (diff <= 0) return t(event.kind === "assignment" ? "미완료" : "기한 경과");
  if (diff < 3600000) return t("{0}분 남음", [Math.max(1, Math.ceil(diff / 60000))]);
  if (diff < 86400000) return t("{0}시간 남음", [Math.ceil(diff / 3600000)]);
  return t("{0}일 남음", [Math.max(1, Math.floor(diff / 86400000))]);
}
// Schedule the next visible change, even when the user leaves a list open.
// Under a day status() rounds up, while whole days round down.
export function nextDeadlineChange(events: readonly EventItem[], now: number, countdown: boolean) {
  let next = Infinity;
  for (const event of events) {
    if (eventResolved(event) || !event.due_at) continue;
    const due = deadline(event)?.time;
    if (due === undefined) continue;
    const left = due - now;
    if (!(left > 0)) continue;
    next = Math.min(next, due);
    if (!countdown) continue;
    if (left >= 86_400_000) {
      next = Math.min(next, now + left % 86_400_000 + 1);
    } else {
      const unit = left >= 3_600_000 ? 3_600_000 : 60_000;
      next = Math.min(next, now + (left % unit || unit));
      if (unit === 3_600_000) next = Math.min(next, due - unit + 1);
    }
  }
  return next;
}

export function remaining(events: EventItem[], now = Date.now()) {
  return events.filter(
    (e) => !eventResolved(e) && (deadline(e)?.time ?? Infinity) > now,
  );
}
