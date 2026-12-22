import { describe, it, expect } from "vitest";
import {
  blankCourse,
  blankSheet,
  evaluatePlan,
  mergeAreas,
  parseAudit,
  toggled,
  type Registered,
} from "./enrollment";

const saved: Registered = {
  day: 0,
  start_time: "09:00",
  end_time: "10:00",
  title: "문법",
  professor: "",
  is_online: 0,
  room: "",
};
function sheet() {
  const d = blankSheet(false);
  d.courses = [
    { ...blankCourse(d.areas[0].id, "A"), title: "문법", code: "AA01" },
  ];
  d.earned = 12.5;
  return d;
}

describe("enrollment planning", () => {
  it("calculates alternative plans independently of reserve and already earned credits", () => {
    const d = sheet();
    d.courses[0].plans = toggled(d.courses[0].plans, "C");
    d.courses.push({
      ...blankCourse(d.areas[1].id, "A"),
      title: "논문",
      credits: 1.5,
      mode: "online",
      slots: [],
      retake: true,
    });
    d.courses.push({
      ...blankCourse(d.areas[2].id, "B"),
      title: "예비",
      plans: [],
    });
    d.limit = 4;
    expect(evaluatePlan(d, "A", [])).toMatchObject({
      load: 4.5,
      excess: true,
      ready: false,
      gain: 3,
      total: 15.5,
    });
    expect(evaluatePlan(d, "B", [])).toMatchObject({ load: 0, ready: false });
    expect(evaluatePlan(d, "C", [])).toMatchObject({
      load: 3,
      excess: false,
      ready: true,
    });
  });
  it("flags duplicate subjects, collisions, pending times and changed groups", () => {
    const d = sheet();
    const c = blankCourse(d.areas[0].id, "A");
    d.courses.push({ ...c, title: "언어학" });
    expect(evaluatePlan(d, "A", []).issues[0].label).toBe("시간 중복");
    d.courses[1].slots[0] = { ...c.slots[0], start: "10:00", end: "11:00" };
    expect(evaluatePlan(d, "A", [saved]).ready).toBe(true);
    d.courses[1].code = "aa 01";
    expect(evaluatePlan(d, "A", []).issues[0].label).toBe("동일 과목");
    d.courses.pop();
    expect(evaluatePlan(d, "A", [saved])).toMatchObject({
      kept: new Set([d.courses[0].id]),
      ready: false,
    });
    expect(evaluatePlan(d, "A", [{ ...saved, day: 3 }]).issues[0].label).toBe(
      "기존 분반 확인",
    );
    expect(
      evaluatePlan(d, "A", [{ ...saved, title: "다른 과목" }]).issues[0].label,
    ).toBe("기존 시간표와 중복");
    d.courses[0].mode = "pending";
    expect(evaluatePlan(d, "A", []).ready).toBe(false);
  });
  it("accepts only designated columns, retains area identity and independent curricula", () => {
    const old = sheet().areas;
    old[0].year = 2021;
    const parsed = parseAudit(
      "이수 구분\t졸업학점\t취득학점\r\n교양\t30\t24.5\r\n복수전공\t36\t15\r\n합계\t128\t88",
    );
    const merged = mergeAreas(old, parsed.areas);
    expect(merged[0]).toMatchObject({
      id: old[0].id,
      year: 2021,
      target: 30,
      earned: 24.5,
    });
    expect(old[0].earned).toBeNull();
    expect(merged[4].name).toBe("복수전공");
    expect(parsed.totals).toEqual({ target: 128, earned: 88 });
    for (const raw of [
      "학번\t000000",
      "교양\t\t4",
      "교양\t10\t7\n교 양\t10\t3",
      "교양\t1\t0\t3",
      "합계\t10\t7\n총계\t10\t7",
    ])
      expect(() => parseAudit(raw)).toThrow();
    expect(blankSheet(true).areas[0].name).not.toBe(old[0].name);
  });
});
