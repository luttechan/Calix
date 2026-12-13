import { describe, it, expect } from "vitest";
import {
  calendarSummary,
  compactTime,
  fileName,
  formats,
  periodDates,
  storyPhotos,
  studyBars,
  tickLabel,
  summaryStats,
  themes,
  validPeriod,
  type CalendarCard,
} from "./storyModel";
import { coverBox } from "./studyPhotos";
import { addDays } from "./plannerData";
const custom = { start: "2028-02-28", end: "2028-03-01" };
const today = "2028-03-01";
const calendar: CalendarCard = {
  kind: "calendar",
  month: "2028-02",
  today,
  selected: "2028-02-27",
  metric: "seconds",
  days: {
    "2028-01-31": { seconds: 100 },
    "2028-02-28": { seconds: 59, pages: 25 },
    "2028-02-29": { seconds: 62, rest: 3400 },
    "2028-03-01": { seconds: 300 },
  },
  photos: {
    "2028-02-27": [
      { id: "c", thumb: "3" },
      { id: "d", thumb: "4" },
    ],
    "2028-02-29": [{ id: "a", thumb: "1" }],
    "2028-03-01": [{ id: "b", thumb: "2" }],
  },
};
describe("study stories", () => {
  it("keeps week, month and rolling periods independent", () => {
    expect(periodDates("week", today, custom).start).toBe("2028-02-28");
    expect(periodDates("today", today, custom)).toEqual({ start: today, end: today });
    expect(periodDates("month", today, custom).start).toBe(today);
    expect(periodDates("seven", today, custom).start).toBe("2028-02-24");
    expect(periodDates("thirty", today, custom).start).toBe("2028-02-01");
    expect(periodDates("custom", today, custom)).toEqual(custom);
  });
  it("rejects impossible dates, reversed intervals, future dates and pre-1900 years", () => {
    expect(validPeriod(custom, today)).toBe(true);
    for (const range of [
      { start: today, end: custom.start },
      { start: "2028-02-30", end: today },
      { start: today, end: "2028-03-02" },
      { start: "1899-01-01", end: today },
      { start: "", end: today },
    ])
      expect(validPeriod(range, today)).toBe(false);
  });
  it("counts real seconds crossing the leap day and keeps empty days visible", () => {
    const scope = {
      ...custom,
      days: { "2028-02-27": 981, "2028-02-28": 60, "2028-03-01": 59, "2028-03-02": 312 },
    };
    expect(studyBars(scope).bins.map((b) => b.seconds)).toEqual([60, 0, 59]);
    expect(summaryStats(scope)).toEqual({ total: 119, active: 2, peak: 60, length: 3 });
  });
  it("never drops the last partial interval or rounds hours before summing", () => {
    const start = "2024-01-01";
    for (const n of [1, 2, 6, 10, 11, 28, 31, 32, 51, 112, 113, 224, 225, 366, 795, 3652]) {
      const end = addDays(start, n - 1);
      const days = Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(start, i), i * 19 + 59]));
      const range = { start, end, days };
      const { bins, step, peak } = studyBars(range);
      expect(bins.length).toBeLessThanOrEqual(31);
      expect(bins.at(-1)?.end).toBe(end);
      expect(bins.reduce((sum, b) => sum + b.seconds, 0)).toBe(summaryStats(range).total);
      expect(step * 4).toBeGreaterThanOrEqual(peak);
    }
  });
  it("uses consistent ticks when the daily total exceeds two hours", () => {
    const scale = studyBars({ ...custom, days: { [today]: 9420 } });
    expect(Array.from({ length: scale.ticks + 1 }, (_, i) => tickLabel(scale.step, i))).toEqual([
      "0",
      "1h",
      "2h",
      "3h",
    ]);
    expect(tickLabel(1800, 3)).toBe("1.5h");
    expect(tickLabel(900, 3)).toBe("45m");
  });
  it("makes a zero period and seconds under one minute legible", () => {
    expect(studyBars({ ...custom, days: {} }).step).toBe(3600);
    expect([0, 1, 60, 3500, 3600, 3601, 720000].map(compactTime)).toEqual([
      "0",
      "1s",
      "0:01",
      "0:58",
      "1:00",
      "1:00",
      "200:00",
    ]);
  });
  it("selects one month and the chosen measure without leaking notes, breaks or out-of-range photos", () => {
    const result = calendarSummary(calendar);
    expect(summaryStats(result)).toEqual({ length: 29, active: 2, peak: 62, total: 121 });
    expect(result.days).toEqual({ "2028-02-28": 59, "2028-02-29": 62 });
    expect(calendarSummary({ ...calendar, metric: "pages" }).days).toEqual({ "2028-02-28": 25 });
    expect(calendarSummary({ ...calendar, today: "2028-02-28" }).days).toEqual({ "2028-02-28": 59 });
    expect(storyPhotos(calendar).map((i) => i.id)).toEqual(["c", "d", "a"]);
    expect(storyPhotos({ ...calendar, today: "2028-02-28" }).map((i) => i.id)).toEqual(["c", "d"]);
  });
  it("names each PNG using dates only, without account data", () => {
    expect(fileName("orchard", custom, "story")).toBe("Calix-Orchard-2028-02-28-2028-03-01-story");
    expect(fileName("calendar", { start: today, end: today }, "portrait")).toBe(
      "Calix-Calendar-2028-03-01-portrait",
    );
    expect(Object.values(formats)).toEqual([1920, 1350, 1080]);
    expect(new Set(themes.map((t) => t.id)).size).toBe(9);
  });
  it("crops from an actual source area with the original aspect ratio intact", () => {
    expect(coverBox(240, 120, 120, 120)).toEqual({ x: 60, y: 0, w: 120, h: 120 });
    expect(coverBox(120, 300, 100, 100, 0, 1, 2)).toEqual({ x: 0, y: 240, w: 60, h: 60 });
    expect(coverBox(120, 300, 1080, 1920).w / coverBox(120, 300, 1080, 1920).h).toBeCloseTo(9 / 16);
  });
});
