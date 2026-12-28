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

export function monthName(month: number) {
  return new Intl.DateTimeFormat(locale(), { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(2000, month - 1)));
}

export function monthTitle(year: string | number, month: string | number) {
  return new Intl.DateTimeFormat(locale(), { year: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(Date.UTC(Number(year), Number(month) - 1)));
}
export function dateKey(value: Date | string = new Date()): string {
  return dayFormatter.format(new Date(value));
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
    cached = { source, time: Date.parse(source) };
    deadlines.set(row, cached);
  }
  return Number.isFinite(cached.time) ? cached : undefined;
}

export function deadlineDay(row: Dated) {
  const due = deadline(row);
  return due ? (due.day ??= dayFormatter.format(due.time)) : "";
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
function validTimestamp(value: string | null | undefined): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function normalizeEventTiming(event: EventItem): EventItem {
  const due_at = validTimestamp(event.due_at) ? event.due_at : null;
  const start_at = !event.start_at || validTimestamp(event.start_at) ? event.start_at : null;
  return event.due_at === due_at && event.start_at === start_at ? event : { ...event, due_at, start_at };
}

export function localInput(value: string | null) {
  return validTimestamp(value)
    ? new Date(Date.parse(value) + 9 * 3600000).toISOString().slice(0, 16)
    : "";
}
export function dueText(value: string | null) {
  if (!validTimestamp(value)) return t("기한 없음");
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
  return formatter.format(new Date(value));
}
export function isExcusedMovie(event: EventItem) {
  return event.kind === "movie" && event.lms_data?.attendance_status === "excused";
}
export function weeklyMetrics(events: EventItem[], start: string, end: string) {
  const rows = events.filter(e => {
    if (e.manual || !validTimestamp(e.due_at)) return false;
    const day = dateKey(e.due_at);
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
  if (!validTimestamp(event.due_at)) return t("기한 없음");
  const diff = Date.parse(event.due_at) - now;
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
    if (event.completed || !event.due_at) continue;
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
    (e) => !e.completed && (deadline(e)?.time ?? Infinity) > now,
  );
}
