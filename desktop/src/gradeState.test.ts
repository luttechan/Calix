import { expect, test } from "vitest";
import {
  applyGradeSave,
  changeCount,
  gradeChanges,
  createSheet,
  emptyGradeDrafts,
  newManualGrade,
  creditValue,
  previewGrades,
  validateSheet,
  type GradeData,
} from "./gradeState";
test("deleted drafts do not inflate the dirty count after multiple removals", () => {
  const sheet = createSheet(data);
  const row = sheet.items[0];
  const removed = { ...sheet, items: [], deleted: [row, { ...row, id:"new-row" }] };
  expect(gradeChanges(removed)).toEqual({ items:[], count:1 });
  expect(gradeChanges({...removed,scale:"4.3"}).count).toBe(2);
  expect(gradeChanges({...sheet,items:[{...row,title:"renamed"}]}).items).toHaveLength(1);
});

const data: GradeData = {
  semester: "2026학년도 2학기",
  scale: "4.5",
  revision: "test",
  grades: [],
  items: [
    {
      id: "one",
      title: "과목",
      credits: 3,
      grade: "A+",
      category: "전공",
      excluded: 0,
      linked: false,
    },
  ],
  summary: {
    gpa: "4.50",
    graded_credits: 3,
    earned_credits: 3,
    registered_credits: 3,
    pending: 0,
  },
};
test("only a blank, unsaved manual placeholder is disposable on navigation", () => {
  const sheet = createSheet({ ...data, items: [{ ...data.items[0], id: "manual:existing" }] });
  sheet.items[0] = newManualGrade("manual:existing");
  const added = newManualGrade("manual:fresh");
  sheet.items.push(added);
  expect(emptyGradeDrafts(sheet)).toEqual([added]);
  expect(validateSheet(sheet)["manual:existing"].title).toBeTruthy();
  for (const patch of [{ credits: "1" }, { category: "전공" }, { grade: "A" },
    { excluded: 1 }, { title: "언어학" }, { linked: true }]) {
    sheet.items[1] = { ...added, ...patch };
    expect(emptyGradeDrafts(sheet)).toEqual([]);
  }
});
test("live weighted GPA uses half-up decimal rounding, P/NP and exclusions", () => {
  const sheet = createSheet(data);
  sheet.items.push(
    { ...sheet.items[0], id: "two", credits: "2", grade: "B" },
    { ...sheet.items[0], id: "p", credits: "2", grade: "P" },
    { ...sheet.items[0], id: "np", credits: "3", grade: "NP" },
    { ...sheet.items[0], id: "f", grade: "F", excluded: 1 },
  );
  expect(previewGrades(sheet)).toEqual({
    gpa: "3.90",
    graded_credits: 5,
    earned_credits: 7,
    registered_credits: 10,
    pending: 0,
  });
  sheet.scale = "4.3";
  expect(previewGrades(sheet).gpa).toBe("3.78");
  sheet.scale = "4.0";
  expect(previewGrades(sheet).gpa).toBe("3.60");
  sheet.items[0].credits = "";
  expect(previewGrades(sheet).gpa).toBe(null);
});
test("empty credit is invalid and dirty, decimal half credits are supported", () => {
  const sheet = createSheet(data);
  expect(changeCount(sheet)).toBe(0);
  sheet.items[0].credits = "3.0";
  expect(changeCount(sheet)).toBe(0);
  sheet.items[0].credits = "";
  expect(changeCount(sheet)).toBe(1);
  expect(validateSheet(sheet).one.credits).toBeTruthy();
  expect(creditValue(".5")).toBe(0.5);
  expect(creditValue("12.5")).toBe(12.5);
  for (const value of ["", "NaN", "1e1", "-1", "30.5", "1.1"])
    expect(creditValue(value)).toBeNull();
});
test("unsupported scale choices remain visible and need correction before saving", () => {
  const sheet = createSheet(data);
  sheet.items[0].grade = "A-";
  expect(validateSheet(sheet).one.grade).toBeTruthy();
  expect(sheet.items[0].grade).toBe("A-");
  sheet.scale = "4.3";
  expect(validateSheet(sheet)).toEqual({});
  expect(previewGrades(sheet).gpa).toBe("3.70");
});

test("grade save keeps new edits while accepting server normalization, deletion and revision", () => {
  const sent = createSheet(data);
  sent.items[0].title = "Lingu ";
  sent.items[0].credits = "3.0";
  sent.deleted.push({ ...sent.items[0], id: "removed" });
  const draft = { ...sent, items: [{ ...sent.items[0], title: "Linguistics", grade: "A", category: "선택", excluded: 1 }] };
  const accepted = { ...data, items: [{ ...data.items[0], title: "Lingu" }], revision: "next" };
  const saved = applyGradeSave(sent, draft, accepted);
  expect(saved.base).toBe(accepted);
  expect(saved.items).toEqual([{ ...draft.items[0], credits: "3" }]);
  expect(saved.deleted).toEqual([]);
  expect(changeCount(saved)).toBe(1);
  expect(changeCount(applyGradeSave(sent, sent, accepted))).toBe(0);
  expect(applyGradeSave(sent, { ...draft, base: { ...data } }, accepted)).toEqual(createSheet(accepted));
});

test("a credit cell temporarily emptied during a save remains editable and invalid", () => {
  const sent = createSheet(data);
  const draft = { ...sent, items: [{ ...sent.items[0], credits: "" }] };
  const saved = applyGradeSave(sent, draft, { ...data, revision: "next" });
  expect(saved.items[0].credits).toBe("");
  expect(validateSheet(saved).one.credits).toBeTruthy();
  expect(changeCount(saved)).toBe(1);
});
