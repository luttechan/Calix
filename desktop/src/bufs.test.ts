import { describe, it, expect } from "vitest";
import {
  catalogue,
  majorPoints,
  newPolicy,
  pathChoices,
  requirements,
  years,
  type Policy,
} from "./bufsModel";
import { fromGrades, project, registeredLoad } from "./bufsPlan";
import { batchError, parseReport, type GridPage } from "./bufsReport";
import {
  blankCourse,
  blankSheet,
  evaluatePlan,
  type Candidate,
} from "./enrollment";

const fall = "2026학년도 2학기";
const targets = (p: Policy, term = fall) =>
  Object.fromEntries(catalogue(p, term).map((m) => [m.key, m.target]));
function course(
  name: string,
  extra: Partial<NonNullable<Candidate["school"]>> = {},
): Candidate {
  return {
    ...blankCourse("default-1", "A"),
    title: name,
    mode: "online",
    slots: [],
    school: {
      area: "elective",
      prior: "",
      included: false,
      bonus: "normal",
      ...extra,
    },
  };
}
describe("BUFS cohort, curriculum and planned term are independent", () => {
  it.each(years)("applies the rules for %i", (y) => {
    const p = newPolicy(y);
    p.major = "영어전공";
    const spec = targets(p);
    expect(spec.total).toBe(y < 2023 ? 130 : 120);
    expect(spec.general).toBe(
      y === 2016 ? 35 : y <= 2020 ? 43 : y <= 2022 ? 40 : 30,
    );
    expect(spec.basic).toBe(
      y === 2016 ? undefined : y <= 2022 ? 14 : y === 2023 ? 8 : 6,
    );
    expect(spec.balance).toBe(
      y === 2016
        ? undefined
        : y <= 2020
          ? 24
          : y <= 2022
            ? 21
            : y === 2023
              ? 18
              : 15,
    );
    expect(spec.major).toBe(36);
    expect(spec.global).toBe(y < 2023 ? undefined : 6);
    expect(spec.career).toBe(y < 2024 ? undefined : 2);
    expect(targets({ ...p, path: "double" }).double).toBe(
      y === 2016 ? 36 : y < 2022 ? 33 : y === 2023 ? 27 : 30,
    );
    expect(pathChoices(p).includes("single")).toBe(y < 2022);
    expect(pathChoices(p).includes("minor")).toBe(y <= 2023);
    expect(pathChoices(p)).toContain("micro");
    expect(requirements(p).includes("points")).toBe(y >= 2017 && y <= 2023);
    expect(registeredLoad([], p, fall).limit).toBe(y <= 2022 ? 19 : 18);
    expect(targets(p, "2027학년도 1학기").total).toBe(120);
  });
  it("switches study requirements without rewriting the initial cohort's quota", () => {
    const p: Policy = { ...newPolicy(2017), basis: 2025, major: "경영전공" };
    expect(targets(p)).toMatchObject({
      major: 42,
      total: 130,
      general: 30,
      global: 6,
    });
    expect(registeredLoad([], p, fall).limit).toBe(19);
    expect(requirements(p)).toContain("returning");
    expect(targets({ ...p, basis: 2017, major: "" })).toMatchObject({
      major: 36,
      total: 130,
      general: 43,
    });
  });
  it("accounts for exemptions, adult programs, foreign students and transfers", () => {
    const p = newPolicy(2025);
    expect(
      targets({ ...p, kind: "adult", path: "single" }, "2027학년도 1학기"),
    ).toEqual({ total: 110, major: 30 });
    expect(
      targets({
        ...p,
        kind: "foreign",
        path: "single",
        major: "Global Studies",
      }),
    ).toMatchObject({ general: 15, major: 72 });
    expect(majorPoints({ ...p, major: "프랑스어전공" })).toBe(30);
    expect(targets({ ...p, kind: "transfer", path: "single" })).toEqual({
      total: 120,
      major: 30,
    });
    expect(
      targets({ ...newPolicy(2023), kind: "fourth", path: "minor" }),
    ).toEqual({ total: 120, major: 27, minor: 18, job: 0.5 });
    expect(
      targets({ ...newPolicy(2021), kind: "transfer", path: "double" }),
    ).toMatchObject({ total: 130, major: 33, double: 33, job: 1 });
    expect(requirements({ ...p, path: "exempt" })).toContain("exempt");
    expect(requirements({ ...p, kind: "foreign" })).toContain("language");
    expect(requirements({ ...p, kind: "overseas" })).not.toContain("language");
  });
  it("counts replacement liberal arts and nested major credits only once", () => {
    const p = newPolicy(2019);
    const c = course("A", { area: "global" });
    expect(
      project(p, fall, [c], [])
        .results.filter((r) => r.delta > 0)
        .map((r) => r.key),
    ).toEqual(["total", "general", "basic"]);
    expect(
      fromGrades({ 전공선택: 3, 글로벌소통역량: 3, 임의: 2 }, 8, 2019),
    ).toMatchObject({
      scores: { total: 8, major: 3, elective: 3, general: 3, basic: 3 },
      unknown: ["임의"],
    });
    expect(
      fromGrades({ 글로벌소통역량: 3 }, 3, 2025).scores.general,
    ).toBeUndefined();
  });
});

describe("application limits", () => {
  const limit = (p: Policy) => registeredLoad([], p, fall).limit;
  it("caps unused credits and does not stack incompatible allowances", () => {
    const p = { ...newPolicy(2022), carry: true, previous: 14 };
    expect(limit(p)).toBe(22);
    expect(limit({ ...p, previous: 16.75 })).toBe(21);
    expect(limit({ ...p, previous: 18.5, gpa: 4 })).toBe(22);
    expect(limit({ ...p, caution: true })).toBe(17);
    expect(limit({ ...p, cohort: 2023 })).toBe(18);
    expect(limit({ ...p, quota: "dual" })).toBe(27);
    expect(
      registeredLoad(
        [],
        { ...p, seasonal: 22.5, special: 27 },
        "2026학년도 겨울 계절학기",
      ).limit,
    ).toBe(1.5);
  });
  it("checks extras, fixed exceptions, seasonal and per-term caps", () => {
    const rows = [
      course("x", { bonus: "ocu" }),
      course("y", { bonus: "ocu" }),
      course("z", { bonus: "service" }),
      { ...course("a", { bonus: "counsel" }), credits: 0.5 },
    ];
    const p = newPolicy(2024);
    expect(registeredLoad(rows, p, fall)).toMatchObject({
      limit: 22.5,
      problems: [],
    });
    expect(
      registeredLoad(
        [...rows, course("w", { bonus: "ocu" })],
        { ...p, ocu: 20 },
        fall,
      ).problems,
    ).toHaveLength(2);
    const warned = { ...p, caution: true };
    expect(
      registeredLoad([{ ...course("복구"), code: "gs1401" }], warned, fall)
        .limit,
    ).toBe(18);
  });
  it("treats F and NP as new credits, blocks B and observes the 2019 retake boundary", () => {
    const sheet = blankSheet(false);
    sheet.bufs = newPolicy(2018);
    sheet.courses = ["F", "NP", "C+"].map((x) => ({
      ...course(x, { prior: x }),
      retake: true,
    }));
    expect(evaluatePlan(sheet, "A", [], fall)).toMatchObject({
      ready: true,
      gain: 6,
      load: 9,
    });
    sheet.bufs = { ...newPolicy(2019), repeated: 19 };
    const r = evaluatePlan(sheet, "A", [], fall);
    expect(r.ready).toBe(false);
    expect(r.issues).toHaveLength(2);
    sheet.courses = [{ ...course("c", { prior: "B" }), retake: true }];
    expect(evaluatePlan(sheet, "A", [], fall).ready).toBe(false);
  });
  it("keeps custom and graduate sheets separate", () => {
    const sheet = blankSheet(false);
    sheet.limit = 7;
    sheet.bufs = newPolicy(2016);
    expect(evaluatePlan(sheet, "A", [], "대학원 " + fall).limit).toBe(7);
    sheet.bufs.enabled = false;
    expect(evaluatePlan(sheet, "A", [], fall).limit).toBe(7);
  });
});

// Synthetic landscape grids, never an exported student's transcript.
const page = (v = 24): GridPage => {
  const doc: GridPage = { items: [], width: 842, height: 595 };
  const cell = (x: number, y: number, s: string) =>
    doc.items.push({ s, x: x - 2, y, w: 4 });
  cell(200, 45, "2026학년도 2학기 학업성적 사정표");
  cell(
    115,
    146,
    "교양 총계 평점 " + (v === 24 ? "제1전공" : v === 23 ? "글로벌" : "주전공"),
  );
  const line = [191, 207.6, 224.2];
  ["졸업(기준)", "취득학점", "부족학점"].forEach((s, i) =>
    cell(15, line[i], s),
  );
  function column(x: number, nums: number[], point = x) {
    nums.forEach((n, k) => cell(k === 1 ? point : x, line[k], String(n)));
  }
  column(v === 24 ? 345 : v === 23 ? 282 : 297, [30, 29, 1]);
  column(v === 24 ? 498 : v === 23 ? 425 : 412, [36, 25, 11]);
  if (v === 24) column(460, [30, 17, 13], 448);
  if (v === 23) {
    cell(676, 191, "120");
    cell(676, 204, "88.");
    cell(676, 211, "5");
    cell(676, 224.2, "31.5");
  } else column(v === 24 ? 781 : 664, [120, 88.5, 31.5]);
  cell(324, 310, "2026/2");
  cell(58, 310, "ZZ123");
  cell(368, 310, "3");
  cell(324, 340, "2026/2");
  cell(58, 340, "ZZ124");
  cell(368, 340, "3");
  cell(402, 340, "A");
  return doc;
};
describe("same record, alternative audit criteria", () => {
  it.each([21, 23, 24])(
    "parses layout %i, including wrapped credit values",
    (v) => {
      const { report, form } = parseReport([page(v)]);
      expect(form).toBe(v);
      expect(report.cells.total).toEqual([120, 88.5, 31.5]);
      expect(report.pending).toEqual(["ZZ123"]);
      expect(report.pendingCredits).toBe(3);
      if (v === 24) expect(report.cells.elective).toEqual([30, 17, 13]);
    },
  );
  it("refuses damaged exports, mixed reports, mismatched years and duplicate years", () => {
    const entry = { ...parseReport([page()]), name: "sample", basis: 2026 };
    expect(() => parseReport([page(), page(21)])).toThrow();
    expect(() => parseReport([{ ...page(), height: 842 }])).toThrow();
    expect(batchError([entry, entry])).toBeTruthy();
    expect(batchError([{ ...entry, basis: 2022 }])).toBeTruthy();
    expect(
      batchError([
        entry,
        { ...entry, basis: 2025, report: { ...entry.report, term: "2026-1" } },
      ]),
    ).toBeTruthy();
  });
  it("does not add pending subjects or merge totals across scenarios", () => {
    const { report } = parseReport([page()]);
    const d = blankSheet(false);
    d.bufs = {
      ...newPolicy(2021),
      reports: { 2024: report, 2025: report },
      mode: "pdf",
      basis: 2025,
    };
    d.courses = [
      { ...course("A"), code: " zz123 " },
      course("B"),
      course("C", { included: true }),
    ];
    const r = evaluatePlan(d, "A", [], fall);
    expect(r).toMatchObject({ load: 9, gain: 3, total: 91.5, limit: 19 });
    expect(r.review?.results.find((x) => x.key === "elective")).toMatchObject({
      remaining: 10,
      earned: 17,
      delta: 3,
    });
    expect(r.review?.results.find((x) => x.key === "major")).toMatchObject({
      remaining: 8,
      earned: 25,
    });
    expect(report.cells.total).toEqual([120, 88.5, 31.5]);
  });
});
