import { describe, it, expect } from "vitest";
import { dateKey, deadlineDay, orderByDeadline, dueText, localInput, monthGrid, normalizeEventTiming, nextDeskRows, nextDeadlineChange, remaining, status, weeklyMetrics } from "./dates";
import type { EventItem } from "./types";
const event = (values: Partial<EventItem> = {}): EventItem => ({
  key: "a",
  course_id: 1,
  course_name: "수업",
  kind: "assignment",
  title: "과제",
  due_at: "2026-11-01T23:59:00+09:00",
  completed: false,
  url: "",
  note: "",
  type_id: null,
  type_name: "",
  type_color: "",
  manual: false,
  completion_verified: true,
  week: "",
  source_title: "",
  ...values,
});
describe("calendar dates", () => {
  it("reorders at the actual start of a class and leaves a quiet desk asleep", () => {
    const now = Date.parse("2027-02-01T00:00Z");
    const rows = [{stamp:""}, {stamp:"08:30"}, {stamp:"09:00"}, {stamp:"09:30",done:true}, {stamp:"11:00"}];
    const atStart = nextDeskRows(rows, "2027-02-01", now);
    expect(atStart.next).toBe(now);
    expect(atStart.ordered).toEqual([rows[2],rows[4],rows[0],rows[1],rows[3]]);
    const after = nextDeskRows(rows, "2027-02-01", now + 1);
    expect(after.ordered[0]).toBe(rows[4]);
    expect(after.next).toBe(now + 7200000);
    expect(nextDeskRows(rows, "2027-02-01", now + 7200001)).toEqual({ ordered: rows, next: undefined });
  });
  it("sorts stably across time zones, keeps undated events and updates edited deadlines", () => {
    const a = event({ due_at: "2026-11-01T15:00:00Z" });
    const b = event({ due_at: "2026-11-02T00:00:00+09:00" });
    const none = event({ due_at: null });
    const invalid = event({ due_at: "unknown" });
    const rows = [none, a, invalid, b];
    expect(orderByDeadline(rows)).toEqual([a, b, none, invalid]);
    expect(rows[0]).toBe(none);
    expect(deadlineDay(a)).toBe("2026-11-02");
    expect(deadlineDay(invalid)).toBe("");
    a.due_at = "2026-11-01T14:59:00Z";
    expect(deadlineDay(a)).toBe("2026-11-01");
    expect(remaining(rows, Date.parse(a.due_at))).toEqual([none, invalid, b]);
  });
  it("counts local submissions and viewings until revoked, excluding unverified LMS completions", () => {
    const manual = event({ completed: true, completion_verified: false, manually_completed: true });
    const metrics = weeklyMetrics([
      manual, { ...manual, kind: "movie" }, { ...manual, manually_completed: false, completed: false },
      event({ completed: true, completion_verified: false }),
      event({ kind: "movie", lms_data: { attendance_status: "excused" } }),
      event({ manual: true }), event({ due_at: "invalid" }),
    ], "2026-10-26", "2026-11-01");
    expect(metrics).toEqual({
      videos: { total: 2, done: 2, percent: 100 },
      assignments: { total: 3, done: 1, percent: 33 },
      pending: 2,
    });
  });
  it("uses inclusive Korean week boundaries for deadlines", () => {
    const metrics = weeklyMetrics(["2026-10-25T14:59:59Z", "2026-10-25T15:00:00Z",
      "2026-11-01T14:59:59Z", "2026-11-01T15:00:00Z"].map(due_at => event({ due_at })), "2026-10-26", "2026-11-01");
    expect(metrics.pending).toBe(2);
  });
  it("uses Korea dates at the UTC midnight boundary", () =>
    expect(dateKey("2026-10-30T16:00:00Z")).toBe("2026-10-31"));
  it("keeps Monday-first dates aligned when the month starts on Sunday", () => {
    const cells = monthGrid("2026-11");
    expect(cells).toHaveLength(42);
    expect(cells[0]).toBe("2026-10-26");
    expect(cells[6]).toBe("2026-11-01");
    expect(new Set(cells).size).toBe(42);
  });
  it("updates at the next visible countdown boundary and at the exact deadline", () => {
    const now = Date.parse("2026-11-01T10:00:00+09:00");
    const due = (ms: number) => event({ due_at: new Date(now + ms).toISOString() });
    const next = (ms: number) => nextDeadlineChange([due(ms)], now, true) - now;
    expect(next(3_500)).toBe(3_500);
    expect(next(62_000)).toBe(2_000);
    expect(next(3_600_000)).toBe(1);
    expect(next(3_600_300)).toBe(300);
    expect(next(86_400_500)).toBe(501);
    expect(nextDeadlineChange([due(62_000), due(23_000)], now, false)).toBe(now + 23_000);
    expect(nextDeadlineChange([due(0), due(-1), event({ due_at: null }),
      event({ due_at: "invalid" }), event({ completed: true })], now, true)).toBe(Infinity);
  });
  it("does not include past or completed schedules in remaining counts", () => {
    const now = new Date("2026-10-30T12:00:00+09:00").getTime();
    expect(
      remaining(
        [
          event({ key: "past", due_at: "2026-10-29T12:00:00+09:00" }),
          event({ key: "done", completed: true }),
          event({ key: "future" }),
          event({ key: "none", due_at: null }),
        ],
        now,
      ).map((e) => e.key),
    ).toEqual(["future", "none"]);
  });
  it("keeps an imported event usable when its timestamps are invalid", () => {
    const imported = event({ due_at: "unknown", start_at: "unknown" });
    expect(normalizeEventTiming(imported)).toEqual({ ...imported, due_at: null, start_at: null });
    expect(dueText(imported.due_at)).toBe("기한 없음");
    expect(localInput(imported.due_at)).toBe("");
    expect(status(imported)).toBe("기한 없음");
    expect(remaining([imported])).toEqual([imported]);
    const valid = event();
    expect(normalizeEventTiming(valid)).toBe(valid);
  });
  it("marks overdue unsubmitted assignments and keeps unverified videos distinct", () => {
    const now = new Date("2026-11-02T12:00:00+09:00").getTime();
    expect(status(event(), now)).toBe("미완료");
    expect(
      status(event({ kind: "movie", completion_verified: false }), now),
    ).toBe("시청 미확인");
    expect(status(event({ kind: "movie", completed: true }), now)).toBe(
      "시청 완료",
    );
  });
});
