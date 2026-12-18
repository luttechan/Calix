import { expect, test } from "vitest";
import { filterSemester, type SemesterRecord } from "./semesterHistory";

const term: SemesterRecord = {
  name: "2026학년도 2학기", savedAt: "2026-12-17T17:00:30+09:00",
  subjects: ["선형대수"], tasks: ["과제 정리"],
  courses: [{
    id: 2, name: "자료 구조",
    items: [{ title: "중간 과제", week: "7주차", kind: "assignment", done: true,
      due: "2026-10-18T16:00:00Z", verified: true, removed: true, note: "트리 순회" }],
    attendance: [{ title: "5주차", date: "2026-10-05", status: "late" }],
  }],
  study: [
    { day: "2026-10-16", title: "복습", seconds: 1800, courseId: 2 },
    { day: "2026-10-14", title: "Anki / N2", seconds: 300, courseId: 0 },
    { day: "2026-10-14", title: "", seconds: 500, courseId: 0 },
  ],
};
const search = (query: string) => filterSemester(term, query, "개인 학습");

test("matches withdrawn assignments by note, Korean initials and Korean local date", () => {
  expect(search("ㅈㄹ 트리순회 2026/10/19").courses[0].items).toEqual(term.courses[0].items);
  expect(search("자료 2026.10.18").courses).toEqual([]);
  const course = search("20261005").courses[0];
  expect(course.items).toEqual([]);
  expect(course.attendance).toEqual(term.courses[0].attendance);
  expect(search("자료구조 복습").study).toEqual([term.study[0]]);
  expect(search("자료구조").courses).toEqual(term.courses);
});

test("keeps the original semester intact across searches", () => {
  expect(search("anki 10.14").study).toEqual([term.study[1]]);
  expect(search("개인학습").study).toEqual([term.study[2]]);
  expect(search("선형").subjects).toEqual(term.subjects);
  expect(search("과제").tasks).toEqual(term.tasks);
  expect(search("   ")).toBe(term);
  expect(term.study).toHaveLength(3);
  expect(term.courses[0].items).toHaveLength(1);
});
