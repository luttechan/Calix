import { describe, expect, it } from "vitest";
import { subjectTones, dailyRail, hour, planIntervals, timeRange } from "./studyTimeline";
import { type Block } from "./plannerData";

describe("day planner timeline", () => {
  it("anchors a quiet day at 05:00 and ends at 24:00 without extrapolating past totals", () => {
    const rail = dailyRail([], 4150);
    expect(rail.hours.map((h) => h.at / hour)).toEqual(Array.from({ length: 20 }, (_, i) => i + 5));
    expect(rail.entries).toEqual([]);
    expect(rail.untimed).toBe(4150);
    expect(rail.position(5 * hour)).toBe(0);
    expect(rail.position(24 * hour)).toBe(100);
  });

  it("includes pre-dawn sessions on their actual calendar day", () => {
    const spans = [
      { title: "A", start: 23 * hour, end: 24 * hour },
      { title: "B", start: 45, end: 62 },
    ];
    const rail = dailyRail(spans, hour + 17);
    expect(rail.hours[0].at).toBe(0);
    expect(rail.untimed).toBe(0);
    expect(rail.entries[0].title).toBe("B");
    expect(spans[0].title).toBe("A");
    expect(rail.hours[0].active).toBe(true);
    expect(rail.hours[1].active).toBe(false);
    expect(rail.hours[23].active).toBe(true);
    expect(rail.hours[24].active).toBe(false);
    expect(timeRange(rail.entries[0])).toBe("00:00:45 – 00:01:02");
    expect(timeRange(rail.entries[1])).toBe("23:00 – 24:00");
  });

  it("merges only the painted part and preserves separate sessions and pauses", () => {
    const spans = [
      { title: "A", start: 7 * hour, end: 7 * hour + 900 },
      { title: "B", start: 7 * hour + 800, end: 7 * hour + 1200 },
      { title: "C", start: 7 * hour + 1800, end: 8 * hour },
    ];
    const rail = dailyRail(spans, 3100 + 90);
    expect(rail.hours[2].entries).toEqual(spans);
    expect(rail.untimed).toBe(90);
    expect(rail.bands).toEqual([
      { start: 7 * hour, end: 7 * hour + 1200, title: null },
      { start: 7 * hour + 1800, end: 8 * hour, title: "C" },
    ]);
  });

  it("preserves the colour break where different subjects touch and a single point for simultaneous tasks", () => {
    const spans = [
      { title: "A", start: 0, end: 1000 },
      { title: "B", start: 1000, end: 1500 },
      { title: "B", start: 1500, end: 1800 },
      { title: "C", start: hour, end: hour },
      { title: "D", start: hour, end: hour },
    ];
    const rail = dailyRail(spans, 1800);
    expect(rail.bands.map((b) => b.title)).toEqual(["A", "B", null]);
    expect(rail.hours[1].entries).toHaveLength(2);
    expect(rail.hours[1].active).toBe(false);
  });

  it("does not fabricate slots for untimed plans, including quick entries", () => {
    const tasks = [
      { title: "A", at: "04:17", duration: 0 },
      { title: "B", at: "", duration: 30 },
      { title: "C", at: "", duration: 0 },
      { title: "D", at: "14:00", duration: 15 },
    ] as Block[];
    const rail = dailyRail(planIntervals(tasks), 45 * 60);
    expect(rail.hours[0].at).toBe(4 * hour);
    expect(rail.entries.map(timeRange)).toEqual(["04:17", "14:00 – 14:15"]);
    expect(rail.untimed).toBe(30 * 60);
  });

  it("reuses subject and task colours, keeping repeated sessions together", () => {
    const tasks = [
      { title: "열역학 문제", subject: "물리", color: "mint" },
      { title: "독해", subject: "영어", color: "iris" },
    ] as Block[];
    const entries = ["통계학", "물리", "열역학 문제", "자료구조", "독해", "통계학"].map((title, i) => ({
      title,
      start: i * 60,
      end: (i + 1) * 60,
    }));
    const ink = subjectTones(tasks, entries);
    expect(ink.get("물리")).toBe("mint");
    expect(ink.get("열역학 문제")).toBe("mint");
    expect(ink.get("독해")).toBe("iris");
    expect(new Set(ink.values()).size).toBe(4);
  });
});
