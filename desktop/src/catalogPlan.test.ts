import { describe, expect, it } from "vitest";
import {
  applyCandidates,
  courseKey,
  recommend,
  toCandidate,
  type Catalog,
  type SourceCourse,
  type Filters,
} from "./catalogPlan";
import { blankSheet, type Registered } from "./enrollment";

const term = "2026학년도 2학기";
const filter: Filters = {
  unit: "A",
  free: [],
  from: "08:00",
  to: "22:30",
  target: null,
  priority: "compact",
};
const course = (code: string, section: string, day: number): SourceCourse => ({
  title: code,
  code,
  section,
  credits: 3,
  professor: "",
  time: "",
  room: "",
  grade: "2",
  notes: [],
  areas: ["전공"],
  departments: ["국어"],
  views: [{ area: "전공", department: "국어", note: "", method: "" }],
  conflict: false,
  mode: "class",
  slots: [{ day, start: "10:00", end: "11:00", room: "A" }],
});
const first = course("HAN001", "01", 1),
  second = course("HAN001", "02", 2),
  other = course("LIT002", "01", 1);
const catalog: Catalog = {
  term,
  format: "HWP",
  matched: 3,
  sections: 3,
  skipped: 0,
  candidates: [first, second, other],
};
const choose = (c: SourceCourse, pin: number | null = null) => ({
  key: courseKey(c),
  pin,
  required: true,
  dept: "국어",
});

describe("local class schedule recommendations", () => {
  it("chooses a different section to fit both compulsory classes", () => {
    const rows = recommend(
      catalog,
      [choose(first), choose(other)],
      blankSheet(false),
      term,
      [],
      filter,
    ).results;
    expect(rows).toHaveLength(1);
    expect(rows[0].additional.map((c) => c.code + "/" + c.section)).toEqual([
      "LIT002/01",
      "HAN001/02",
    ]);
    expect(rows[0].points).toBe(6);
  });
  it("never relaxes pins, section filters, free days, maximum credits or fixed classes", () => {
    const compulsory = [choose(first), choose(other)];
    const occupied: Registered = {
      title: "수학",
      professor: "",
      room: "",
      is_online: 0,
      day: 2,
      start_time: "10:30",
      end_time: "11:30",
    };
    const run = (f: Partial<Filters>, rows: Registered[] = []) =>
      recommend(catalog, compulsory, blankSheet(false), term, rows, { ...filter, ...f });
    expect(run({}, [occupied]).results).toHaveLength(0);
    expect(run({ free: [2] }).results).toHaveLength(0);
    expect(run({ target: 5 }).results).toHaveLength(0);
    expect(run({ from: "10:15" }).results).toHaveLength(0);
    expect(
      recommend(catalog, [choose(first, 0), choose(other)], blankSheet(false), term, [], filter)
        .results,
    ).toHaveLength(0);
    expect(
      recommend(
        catalog,
        [{ ...choose(first), allowed: [0] }, choose(other)],
        blankSheet(false),
        term,
        [],
        filter,
      ).results,
    ).toHaveLength(0);
  });
  it("preserves an existing annotation, membership and retake flag on reuse", () => {
    const doc = blankSheet(false);
    const c = toCandidate(second, choose(second), doc, term, "B", "prior");
    doc.courses = [{ ...c, memo: "원래 메모", retake: true }];
    const state = recommend(catalog, [choose(second, 1)], doc, term, [], filter).results[0];
    const next = applyCandidates(doc, "A", state.additional);
    expect(next.courses).toEqual([{ ...doc.courses[0], plans: ["A", "B"] }]);
    expect(doc.courses[0].plans).toEqual(["B"]);
    expect(recommend(catalog, [choose(first)], next, term, [], filter).results).toHaveLength(0);
  });
  it("excludes unresolved sections until a user explicitly confirms the time", () => {
    const conflict = { ...first, conflict: true };
    const pending: SourceCourse = { ...second, slots: [], mode: "pending" };
    const list = { ...catalog, candidates: [conflict, pending] };
    const run = (p: ReturnType<typeof choose> & { override?: SourceCourse }) =>
      recommend(list, [p], blankSheet(false), term, [], filter);
    expect(run(choose(first)).results).toHaveLength(0);
    expect(run(choose(first, 0)).results).toHaveLength(1);
    expect(run(choose(first, 1)).results).toHaveLength(0);
    expect(run({ ...choose(first, 1), override: second }).results).toHaveLength(1);
  });
  it("reports omitted electives and doesn't pad proposals with repeated classes", () => {
    const r = recommend(
      catalog,
      [choose(first), { ...choose(other), required: false }],
      blankSheet(false),
      term,
      [],
      { ...filter, target: 3 },
    );
    expect(r.results).toHaveLength(2);
    expect(r.results.every((row) => row.missing[0].key === courseKey(other))).toBe(true);
  });
});
