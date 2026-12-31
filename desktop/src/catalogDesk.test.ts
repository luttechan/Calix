import { describe, expect, it } from "vitest";
import {
  courseArea,
  courseSearchText,
  courseTokens,
  fromOffering,
  linkedCourse,
  matchingView,
  visibleCatalog,
  offeringTopic,
  proposeCourse,
  savedCatalog,
  withdrawCourse,
} from "./catalogDesk";
import { classMemo, courseText, type SourceCourse } from "./catalogPlan";
import { blankSheet, evaluatePlan, type Registered } from "./enrollment";

const term = "2029학년도 1학기";
const lecture: SourceCourse = {
  title: "행성 관측 실습",
  code: "AST210",
  section: "01",
  credits: 3,
  grade: "2",
  professor: "김가람",
  time: "월2,3 수4",
  room: "E201",
  notes: ["노트 준비"],
  areas: ["전공필수", "교양선택"],
  departments: ["천문우주학과", "교양과정"],
  views: [
    {
      area: "전공필수",
      department: "천문우주학과",
      note: "노트 준비",
      method: "",
    },
    { area: "교양선택", department: "교양과정", note: "실습", method: "대면" },
  ],
  conflict: false,
  mode: "class",
  slots: [
    { day: 0, start: "10:00", end: "11:50", room: "E201" },
    { day: 2, start: "12:00", end: "12:50", room: "E235" },
  ],
};
const empty = blankSheet(false);
const row = fromOffering(lecture, 0, empty, term, "A");
const second = {
  ...row,
  id: "second",
  title: "별과 문학",
  credits: 1.5,
  code: "ART110",
  slots: [{ ...row.slots[0], day: 4 }],
};
const current: Registered = {
  title: lecture.title,
  professor: lecture.professor,
  is_online: 0,
  room: "E235",
  day: 2,
  start_time: "12:00",
  end_time: "12:50",
};
const added = proposeCourse(empty, "A", row, [], term).sheet;

describe("course desk", () => {
  it("counts a section once per course while keeping cross-listing and display order", () => {
    const index = new Map([["ast",[0,2,3]],["calc",[1]]]);
    const rows = [lecture, {...lecture, code:"MA"}, lecture, {...lecture, section:"02"}];
    expect(visibleCatalog(index,rows,()=>true)).toEqual({
      shownGroups:[{key:"ast",indices:[0,2,3]},{key:"calc",indices:[1]}],
      matches:[0,2,3,1],sectionsFound:3,
    });
    expect(visibleCatalog(index,rows,i=>i===3).sectionsFound).toBe(1);
  });
  it("matches combined keywords including classroom and the end of a range", () => {
    const search = courseSearchText(lecture);
    for (const q of [
      "ＡＳＴ２１０-０１ 김가람",
      "관측실습 노트준비",
      "수요일 E235 12:00~12:50",
      "전공 01분반 천문",
    ]) {
      expect(
        courseTokens(q).every((k) => search.includes(k)),
        q,
      ).toBe(true);
    }
  });
  it("filters department and course area in the same cross-listing", () => {
    expect(matchingView(lecture, "교양과정", "topic:major")).toBe(-1);
    expect(matchingView(lecture, "천문", "전공필수", true)).toBe(0);
    const view = matchingView(lecture, "교양과정", "topic:general");
    expect(view).toBe(1);
    const candidate = fromOffering(lecture, view, empty, term, "B");
    expect(courseText(candidate)).toEqual({
      department: "교양과정",
      note: "실습\n대면",
    });
    expect(courseArea(candidate, empty, term).topic).toBe("general");
    expect(candidate.plans).toEqual(["B"]);
  });
  it("restores a manually saved department and legacy notes without a schema change", () => {
    expect(courseText({ memo: "원래 비고\n둘째 줄" })).toEqual({
      department: "",
      note: "원래 비고\n둘째 줄",
    });
    expect(classMemo(" ", "원래 비고")).toBe("원래 비고");
    const saved = savedCatalog(added, term).candidates[0];
    expect(saved.departments).toEqual(["천문우주학과"]);
    expect(saved.notes).toEqual(["노트 준비"]);
    expect(offeringTopic(saved.views[0])).toBe("major");
    expect(
      courseArea(
        row,
        blankSheet(false, (name) => "translated " + name.length),
        term,
      ).topic,
    ).toBe("major");
  });
  it("sums credits once per course, including fractional credits and asynchronous rows", () => {
    const plan = proposeCourse(
      added,
      "A",
      { ...second, mode: "online", slots: [] },
      [],
      term,
    );
    expect(plan.problem).toBe("");
    expect(evaluatePlan(plan.sheet, "A", [], term)).toMatchObject({
      load: 4.5,
      rows: [row, { credits: 1.5 }],
    });
    expect(evaluatePlan(plan.sheet, "B", [], term).load).toBe(0);
    expect(added.courses).toHaveLength(1);
  });
  it("is idempotent, keeps notes and withdraws just one plan", () => {
    const edited = { ...added, courses: [{ ...row, memo: "개인 메모" }] };
    const again = proposeCourse(
      edited,
      "A",
      { ...row, id: "repeat" },
      [],
      term,
    );
    expect(again.sheet).toBe(edited);
    expect(again.existing?.memo).toBe("개인 메모");
    const b = proposeCourse(edited, "B", row, [], term).sheet;
    expect(b.courses).toHaveLength(1);
    const removed = withdrawCourse(b, "A", row.id);
    expect(removed.courses[0].plans).toEqual(["B"]);
    expect(evaluatePlan(removed, "A", [], term).load).toBe(0);
    expect(evaluatePlan(removed, "B", [], term).load).toBe(3);
    expect(withdrawCourse(removed, "B", row.id).courses[0]).toMatchObject({
      plans: [],
      memo: "개인 메모",
    });
  });
  it("rejects time collisions, duplicate sections, over-limit and unresolved times", () => {
    const duplicate = {
      ...row,
      section: "02",
      id: "other",
      slots: second.slots,
    };
    expect(proposeCourse(added, "A", duplicate, [], term).problem).toBe(
      "동일 과목",
    );
    const overlap = proposeCourse(
      added,
      "A",
      { ...second, slots: [row.slots[1]] },
      [],
      term,
    );
    expect(overlap).toMatchObject({ problem: "시간 중복", detail: row.title });
    expect(
      proposeCourse(
        empty,
        "A",
        { ...second, slots: [row.slots[1]] },
        [current],
        term,
      ).problem,
    ).toBe("기존 시간표와 중복");
    expect(
      proposeCourse({ ...added, limit: 4 }, "A", second, [], term).problem,
    ).toBe("신청 한도를 초과했습니다.");
    expect(
      proposeCourse(
        added,
        "A",
        { ...second, mode: "pending", slots: [] },
        [],
        term,
      ).problem,
    ).toBe("시간 확인 필요");
  });
  it("avoids attributing notes to the wrong section of a saved class", () => {
    expect(linkedCourse(added, current)).toBe(added.courses[0]);
    expect(linkedCourse(added, { ...current, room: "E205" })).toBeUndefined();
    expect(
      linkedCourse(
        { ...added, courses: [row, { ...row, id: "other", section: "02" }] },
        current,
      ),
    ).toBeUndefined();
  });
});
