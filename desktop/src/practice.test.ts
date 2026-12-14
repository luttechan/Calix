import { describe, it, expect } from "vitest";
import { papers, byCode, categories } from "./practiceCatalogue";
import {
  stage,
  field,
  validatePaper,
  blankGrade,
  blankMark,
  paperSlice,
  copyPaper,
  customPaper,
  type Paper,
} from "./practiceModel";
import {
  schedule,
  dueCue,
  clockText,
  elapsedAt,
  hhmm,
  isCsat,
  minute,
  periodNumber,
  phaseAt,
  referenceStart,
  worked,
} from "./practiceTime";
import { cueGain, broadcastCount, slotIds } from "./practiceAudio";
import { report, tokens, evaluate } from "./practiceScore";
import { cropWindow } from "./clockStyle";
import { standardClocks, clockNames, clockParts } from "./clockThemes";

const preset = (code: string) => copyPaper(byCode.get(code)!);
const parts = (p: Paper) => schedule(p).phases.filter((part) => part.kind === "exam");
const starts = (p: Paper) =>
  parts(p)
    .map((part) => hhmm(referenceStart(p) + part.start / minute))
    .join(" ");
const marked = (...values: number[]) => ({
  ...blankGrade(),
  marks: values.map((value) => ({ ...blankMark(), value })),
});
describe("practice templates", () => {
  it("keeps a unique, usable schedule with sources for each variant", () => {
    expect(papers.length).toBeGreaterThanOrEqual(150);
    expect(papers.length).toBe(byCode.size);
    for (const p of papers) {
      expect(p.code).toMatch(/^[a-z0-9-]{1,55}$/);
      expect(categories[p.category]).toBeTruthy();
      expect(p.refs.length).toBeGreaterThan(0);
      for (const url of p.refs) expect(url, p.code).toMatch(/^https?:\/\//);
      expect(validatePaper(p), p.code).toBe("");
      const clock = schedule(p);
      expect(clock.end, p.code).toBeLessThanOrEqual(1440 * minute);
      expect(clock.phases.at(-1)?.kind).toBe("exam");
      expect(clock.phases.at(-1)?.end).toBe(clock.end);
      expect(worked(clock, clock.end)).toBe(clock.work);
      expect(clock.cues.map((c) => c.at)).toEqual(clock.cues.map((c) => c.at).sort((a, b) => a - b));
      expect(clock.cues.every((c) => c.at >= 0 && c.at <= clock.end)).toBe(true);
      expect(phaseAt(clock, clock.end)).toBe(-1);
      if (isCsat(p)) {
        expect(clock.cues.some((c) => c.clip === "maiden" || c.clip === "west")).toBe(false);
      } else {
        expect(clock.cues[0]).toMatchObject({ at: 0, clip: "maiden" });
        expect(clock.cues.at(-1)).toMatchObject({ at: clock.end, clip: "west" });
      }
    }
  });
  it("gives TEPS one uninterrupted 65-minute written block", () => {
    const p = preset("teps");
    const clock = schedule(p);
    expect(clock.phases.map(({ kind, start, end }) => [kind, start / minute, end / minute])).toEqual([
      ["exam", 0, 40],
      ["exam", 40, 105],
    ]);
    expect(clock.work).toBe(105 * minute);
    expect(clock.cues.map(({ at }) => at / minute)).toEqual([0, 40, 105]);
    expect(p.fields.map(({ name }) => name)).toEqual(["청해", "어휘", "문법", "독해"]);
  });
  it("copies templates and omits skipped periods and the final break", () => {
    const p = preset("toeic-lr");
    p.stages[0].minutes = 1;
    p.stages[0].rest = 3;
    p.stages[0].prep = 1;
    p.stages[1].rest = 240;
    expect(preset("toeic-lr").stages[0].minutes).toBe(45);
    expect(schedule(p).end).toBe(80 * minute);
    expect(schedule(paperSlice(p, 1, false)).end).toBe(75 * minute);
    expect(schedule(paperSlice(p, 0, true)).end).toBe(minute);
    expect(paperSlice(p, 0, true).fields.length).toBe(1);
  });
  it("matches both CSAT timetables and single elective start", () => {
    const p = preset("csat-2027");
    expect(starts(p)).toBe("08:40 10:30 13:10 14:50 15:35 16:07 17:05");
    expect(starts(preset("csat-2027-one"))).toBe("08:40 10:30 13:10 14:50 16:07 17:05");
    expect(starts(preset("csat-2028"))).toBe("08:40 10:30 13:10 14:50 15:35 16:30 17:35");
    expect(starts(preset("csat-2028-career"))).toBe("08:40 10:30 13:10 14:50 15:35 17:35");
    expect(starts(paperSlice(p, 2, true))).toBe("13:10");
    expect(periodNumber(paperSlice(p, 2, true), 0)).toBe(3);
    expect(referenceStart(paperSlice(preset("csat-2028"), 6, true))).toBe(1055);
    expect(periodNumber(p, 5)).toBe(4);
    expect(periodNumber(p, 6)).toBe(5);
    const m = preset("csat-2027");
    m.intro = 0;
    expect(schedule(m).cues[0]).toMatchObject({ clip: 5, at: 0 });
    m.stages[0].rest = 2;
    m.stages[0].prep = 0;
    expect(
      schedule(m)
        .cues.filter((c) => c.stage === 1)
        .map((c) => c.clip),
    ).toEqual([11, 12, 13]);
  });
  it("maps all supplied broadcasts once without an invented listening track", () => {
    const p = preset("csat-2027"),
      clock = schedule(p);
    const events = clock.cues.filter((c) => typeof c.clip === "number");
    expect(broadcastCount()).toBe(31);
    expect(events.map((c) => c.clip)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(events.map((c) => hhmm(referenceStart(p) + c.at / minute)).join(" ")).toBe(
      "08:05 08:10 08:25 08:35 08:40 09:50 10:00 10:15 10:20 10:25 10:30 12:00 12:10 " +
        "12:55 13:00 13:05 14:10 14:20 14:35 14:40 14:45 14:50 15:15 15:20 15:30 15:35 16:00 16:05 16:07 16:32 16:37",
    );
    expect(clock.cues.find((c) => c.clip === "english")?.at).toBe(305 * minute);
    expect(slotIds).toHaveLength(11);
  });
  it("sets both default tones to the same measured loudness and keeps CSAT untouched", () => {
    expect(-22.184 + 20 * Math.log10(cueGain("maiden"))).toBeCloseTo(-20, 3);
    expect(-28.535 + 20 * Math.log10(cueGain("west"))).toBeCloseTo(-20, 3);
    expect(cueGain(3)).toBe(1);
    expect(cueGain("slot7")).toBe(1);
  });
  it("never doubles a bell and respects per-period overrides", () => {
    const p = preset("toeic-lr");
    expect(schedule(p).cues.map((c) => c.clip)).toEqual(["maiden", "west", "west"]);
    p.stages[0].sound = "slot7";
    p.stages[0].rest = 1;
    p.stages[1].sound = "silent";
    const clock = schedule(p);
    expect(clock.cues.map((c) => c.clip)).toEqual(["maiden", "slot7", "maiden"]);
    expect(dueCue(clock, -1, 1)?.clip).toBe("maiden");
    expect(dueCue(clock, 1, 2)).toBeUndefined();
    expect(dueCue(clock, 5, 46 * minute + 200)?.clip).toBe("maiden");
    expect(dueCue(clock, 5, 46 * minute + 4999)).toBeUndefined();
    expect(worked(clock, 45 * minute + 5000)).toBe(45 * minute);
  });
  it("computes elapsed from the deadline across sleep and stops while paused", () => {
    const run = {
      paper: preset("toeic-lr"),
      offset: 0,
      since: 1000,
      id: "",
      stamp: 1000,
      rev: "",
      omitted: 0,
      label: "",
    };
    expect(elapsedAt(run, 500)).toBe(0);
    expect(elapsedAt(run, 1000 + 99 * minute)).toBe(99 * minute);
    expect(elapsedAt({ ...run, offset: 302, since: 0 }, 99999999)).toBe(302);
    expect(clockText(100 * minute)).toBe("100:00");
    expect(clockText(1)).toBe("00:01");
    expect(clockText(-2)).toBe("00:00");
  });
  it("refuses invalid timing edits", () => {
    const p = customPaper();
    expect(validatePaper(p)).toBeTruthy();
    p.title = "test";
    expect(validatePaper(p)).toBe("");
    p.stages[0].minutes = 0;
    expect(validatePaper(p)).toBeTruthy();
    p.stages = [stage("a", 720, 3), stage("b", 720)];
    expect(validatePaper(p)).toBeTruthy();
    p.stages[0].rest = 0;
    expect(validatePaper(p)).toBe("");
    p.stages[0].rest = -1;
    expect(validatePaper(p)).toBeTruthy();
  });
});

describe("self-marking", () => {
  it("compares compact OMR, fullwidth text, separated numeric responses and blanks", () => {
    expect(tokens("①23 ４5", 5)).toEqual(["1", "2", "3", "4", "5"]);
    expect(tokens("102,  14, -", 3)).toEqual(["102", "14", "-"]);
    const answers = { ...blankMark(), key: "12345*", answers: "1-345A" };
    const row = evaluate(field("a", 6, 100, "equal"), answers);
    expect(row.wrong).toEqual([2]);
    expect(row.value).toBeCloseTo(83.333);
    expect(row.error).toBe("");
    const weighed = evaluate(field("a", 6, 13, "points"), { ...answers, weights: "2 3 2 2 2 2" });
    expect(weighed.value).toBe(10);
    expect(evaluate(field("a", 6, 13, "points"), { ...answers, weights: "111222" }).error).toBeTruthy();
    expect(evaluate(field("a", 6), { ...answers, key: "1234" }).error).toBeTruthy();
  });
  it("does not present raw or partial values as scaled scores", () => {
    const p = preset("toeic-lr");
    expect(
      report(p, {
        ...blankGrade(),
        marks: [
          { ...blankMark(), hits: 100 },
          { ...blankMark(), hits: 89 },
        ],
      }).score,
    ).toBeNull();
    expect(report(p, marked(470)).score).toBeNull();
    expect(report(p, marked(470, 420)).score).toBe(890);
    expect(report(p, marked(580, 110)).error).toBeTruthy();
    expect(report(preset("csat-2027"), marked(87, 95, 63, 40, 21, 44, 26)).score).toBeNull();
  });
  it("checks minimums and group scores, independent of overall", () => {
    const p = preset("jlpt-n2");
    expect(report(p, marked(55, 18, 52)).pass).toBe(false);
    expect(report(p, marked(55, 19, 52)).pass).toBe(true);
    expect(report(p, marked(20, 20, 20)).pass).toBe(false);
    expect(report(p, { ...blankGrade(), overall: 110 }).pass).toBeNull();
    expect(report(preset("dele-b2"), marked(15, 25, 14, 25)).pass).toBe(false);
    expect(report(preset("dele-b2"), marked(15, 15, 15, 15)).pass).toBe(true);
  });
  it("handles band rounding, revision-specific scales and local grading", () => {
    expect(report(preset("ielts-0-1"), marked(6, 7, 7, 7)).score).toBe(7);
    expect(report(preset("toefl-26"), marked(5, 6, 5, 5)).score).toBe(5.5);
    expect(report(preset("toefl-26"), marked(5.7, 6, 5, 5)).error).toBeTruthy();
    expect(report(preset("topik-paper-1"), { ...blankGrade(), overall: 230 }).level).toBe("6");
    expect(report(preset("history-1"), marked(80)).level).toBe("1");
  });
});
describe("home and exam clocks", () => {
  it("has 10 standard faces, reading the correct Korean day across midnight", () => {
    expect(Object.keys(standardClocks)).toHaveLength(10);
    expect(Object.keys(clockNames)).toHaveLength(24);
    expect(clockParts(Date.UTC(2026, 11, 13, 15))).toMatchObject({ time: "00:00:00", weekday: 1 });
  });
  it("keeps each crop in bounds, without stretching", () => {
    for (const exam of [true, false])
      for (const [w, h] of [
        [1920, 1080],
        [640, 2731],
        [4096, 500],
      ])
        for (const zoom of [1, 1.63, 5]) {
          const rect = cropWindow(w, h, zoom, 100, 100, exam);
          expect(rect.x + rect.width).toBeCloseTo(w);
          expect(rect.y + rect.height).toBeCloseTo(h);
          expect(rect.x).toBeGreaterThanOrEqual(-0.001);
          expect(rect.y).toBeGreaterThanOrEqual(-0.001);
          expect(rect.width / rect.height).toBeCloseTo(exam ? 16 / 9 : 20 / 7);
        }
  });
});
