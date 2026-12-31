import { expect, it } from "vitest";
import { blankGrade, blankMark, customPaper, field, paperSlice, stage } from "./practiceModel";
import { displayPoint, evaluate, maximum, report, tokens } from "./practiceScore";

const marked = (...values: number[]) => ({
  ...blankGrade(),
  marks: values.map((value) => ({ ...blankMark(), value })),
});

it("RC54 ignores a hidden aggregate target after switching to separate sections", () => {
  const paper = {
    ...customPaper(),
    rule: "separate" as const,
    target: 160,
    fields: [field("A", 0), field("B", 0)],
  };
  expect(report(paper, marked(71, 76)).pass).toBeNull();
  paper.fields[0].cut = 70;
  expect(report(paper, marked(71, 76)).pass).toBe(true);
  expect(report(paper, marked(69, 100)).pass).toBe(false);
});

it("RC55 shows the same three-decimal score used to evaluate the cutoff", () => {
  const result = report({ ...customPaper(), target: 60 }, marked(59.999));
  expect(result.pass).toBe(false);
  expect(displayPoint(result.score!)).toBe("59.999");
  expect(displayPoint(60)).toBe("60");
  expect(displayPoint(80 / 3)).toBe("26.667");
});

it("RC56 recognizes equivalent answer digits, separators and weights on Arabic keyboards", () => {
  expect(tokens("١٢٣ ٤٥", 5)).toEqual(["1", "2", "3", "4", "5"]);
  const result = evaluate(field("A", 3, 5, "points"), {
    ...blankMark(),
    key: "123",
    answers: "۱، ٢؛ 4",
    weights: "١٫٥ ٢ ١٫٥",
  });
  expect(result).toMatchObject({ error: "", hits: 2, value: 3.5, wrong: [3] });
});

it("RC57 uses the achievable mean as the maximum for unequal sections", () => {
  const paper = {
    ...customPaper(),
    rule: "mean" as const,
    fields: [field("A", 0, 50), field("B", 0, 100)],
  };
  expect(maximum(paper)).toBe(75);
  expect(report(paper, marked(50, 100))).toMatchObject({ max: 75, score: 75 });
  expect(report(paper, { ...blankGrade(), overall: 76 }).error).toBeTruthy();
  expect(maximum({ ...paper, rule: "sum" })).toBe(150);
});

it("RC58 slicing a paper never truncates half a character into the stored session name", () => {
  const title = "가".repeat(86);
  const part = paperSlice(
    { ...customPaper(), title, stages: [stage("🎓수학", 40), stage("영어", 40)] },
    0,
    true,
  );
  expect(part.title).toBe(title + " / 🎓");
});
