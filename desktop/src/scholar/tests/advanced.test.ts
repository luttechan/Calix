import { it, expect } from "vitest";
import { glm, randomIntercept, normalCritical } from "../statistics/advanced";
import { tableProject } from "../bridge";
import { dataset } from "../statistics/stats";
import { make } from "../model";
it("uses likelihood-compatible intercept fits including exposure", () => {
  const x = Array.from({ length: 6 }, () => []),
    y = [1, 2, 3, 4, 9, 2];
  expect(glm(x, [0, 1, 1, 1, 0, 1], "binomial").coef[0].value).toBeCloseTo(
    Math.log(2),
    12,
  );
  expect(glm(x, y, "poisson", [2, 2, 5, 1, 3, 7]).coef[0].value).toBeCloseTo(
    Math.log(21 / 20),
    12,
  );
  expect(normalCritical(0.95)).toBeCloseTo(1.959963984540054, 12);
  expect(normalCritical(0.99)).toBeCloseTo(2.5758293035489, 11);
});
it("rejects complete separation, collinearity, invalid counts and missing exposure", () => {
  expect(() => glm([[1], [2], [3], [4]], [0, 0, 1, 1], "binomial")).toThrow();
  expect(() =>
    glm(
      [
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ],
      [1, 0, 2, 1],
      "poisson",
    ),
  ).toThrow();
  expect(() => glm([[], [], []], [1, 1.5, 0], "poisson")).toThrow();
  expect(() => glm([[], [], []], [1, 2, 3], "poisson", [3, 0, 2])).toThrow();
});
it("balanced random-intercept REML agrees with one-way ANOVA moments", () => {
  const y = [2, 4, 3, 6, 8, 7, 7, 9, 8];
  const g = ["A", "A", "A", "B", "B", "B", "C", "C", "C"];
  const r = randomIntercept(
    y.map(() => []),
    y,
    g,
  );
  expect(r.sigma2).toBeCloseTo(1, 6);
  expect(r.variance).toBeCloseTo((21 - 1) / 3, 5);
  expect(r.coef[0].value).toBeCloseTo(6, 8);
  expect(r.effects[0].value).toBeCloseTo((-3 * 20) / 21, 6);
  expect(
    randomIntercept(
      y.map(() => []),
      [2, 4, 3, 2, 4, 3, 2, 4, 3],
      g,
    ).variance,
  ).toBe(0);
  expect(() =>
    randomIntercept(
      y.map(() => []),
      y,
      g.map((_, i) => String(i)),
    ),
  ).toThrow();
});
it("transfers tables without spreadsheet quoting or changing the source", () => {
  const src = make("인용, 예제", "physics");
  const dest = tableProject(
    src,
    "physics",
    "wave",
    "결과",
    ["A", "문장"],
    [
      [1.2, "=기록"],
      [2.76, '"A" \n나,다'],
    ],
  );
  expect(dataset(dest.data["statistics.raw"] as string, true, ",").src).toEqual(
    [
      ["1.2", "=기록"],
      ["2.76", '"A" \n나,다'],
    ],
  );
  expect(src.data).toEqual({});
  expect(src.id).not.toBe(dest.id);
});
