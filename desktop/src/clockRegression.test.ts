import { afterEach, expect, it, vi } from "vitest";
import { languageOptions, setLanguage, t } from "./i18n";
import { readTime } from "./TimeField";
import { busyDates, studyPlan } from "./planningState";
import { matchesEventFilter } from "./eventFilters";
import { courseProgress, deadlineGroup } from "./overviewState";
import {
  deadlineDay,
  deadlineTime,
  dueText,
  localInput,
  normalizeEventTiming,
  remaining,
  weeklyMetrics,
} from "./dates";
import type { EventItem } from "./types";

vi.mock("./App", () => ({ Modal: () => null }));
afterEach(() => setLanguage("ko"));

it("RC07 accepts the same am/pm labels the user sees, in both positions", () => {
  for (const [language] of languageOptions) {
    setLanguage(language);
    expect(readTime(t("오후") + " 03:48", ""), language).toBe("15:48");
    expect(readTime("12:05 " + t("오전"), "07:50"), language).toBe("00:05");
    expect(readTime(t("오후"), "07:50"), language).toBe("19:50");
  }
  expect(readTime("AM", "")).toBeNull();
  expect(readTime("PM 00:05", "")).toBeNull();
});
it("RC08 accepts native digits and mobile keyboards without discarding minutes", () => {
  expect(readTime("١٤:٣٥", "")).toBe("14:35");
  expect(readTime("۰۹۴۷", "")).toBe("09:47");
  expect(readTime("１２：３４", "")).toBe("12:34");
  expect(readTime("٢٤:٠٠", "")).toBeNull();
  expect(readTime("١٢:٦٠", "")).toBeNull();
});
it("RC09 rejects impossible imported deadlines instead of moving them to March", () => {
  const value = "2027-02-29T13:00:00+09:00";
  const event = { due_at: value, start_at: value } as EventItem;
  expect(normalizeEventTiming(event)).toMatchObject({ due_at: null, start_at: null });
  expect(deadlineDay(event)).toBe("");
  expect(localInput(value)).toBe("");
  expect(dueText(value)).toBe(t("기한 없음"));
  expect(deadlineDay({ due_at: "2028-02-29T13:00:00+09:00" })).toBe("2028-02-29");
});
it("RC10 interprets offset-free imports as UTC, like the engine, on any host", () => {
  const value = "2026-12-31T16:15:00";
  const event = { due_at: value, start_at: "2026-12-31 13:00:00" } as EventItem;
  const normalized = normalizeEventTiming(event);
  expect(normalized.due_at?.endsWith("Z")).toBe(true);
  expect(normalized.start_at?.endsWith("Z")).toBe(true);
  expect(deadlineTime(event)).toBe(Date.parse(value + "Z"));
  expect(deadlineDay(event)).toBe("2027-01-01");
  expect(localInput(value)).toBe("2027-01-01T01:15");
  expect(dueText(value)).toBe(dueText(value + "Z"));
  expect(normalizeEventTiming(normalized)).toBe(normalized);
});
it("RC11 keeps excused classes out of pending lists even with a stale completion flag", () => {
  const video = {
    kind: "movie",
    due_at: "2027-01-03T00:00:00Z",
    completed: false,
    lms_data: { attendance_status: "excused" },
  } as EventItem;
  const regular = { ...video, lms_data: undefined };
  expect(weeklyMetrics([video, regular], "2027-01-01", "2027-01-07").pending).toBe(1);
  expect(remaining([video, regular], 0)).toEqual([regular]);
  expect(matchesEventFilter(video, "overdue", Date.parse("2027-02-01"))).toBe(false);
  expect(courseProgress([video, regular]).videos).toBe("1/2");
  expect(deadlineGroup(video, new Date(0))).toBe("completed");
  expect(studyPlan([video, regular], new Date(0), 60, 10)).toEqual([regular]);
});
it("RC12 groups crowded school deadlines by Seoul date when the computer is abroad", () => {
  const events = ["2026-12-31T15:00:00Z", "2027-01-01T03:00:00Z", "2027-01-01T14:59:59Z"].map(
    (due_at) => ({ completed: false, due_at }) as EventItem,
  );
  expect(busyDates(events, new Date("2026-12-01"))).toEqual([["2027-01-01", events]]);
});
