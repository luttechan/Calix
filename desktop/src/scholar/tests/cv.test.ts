import { expect, it } from "vitest";
import { auc, validateModel, foldIndex } from "../statistics/cv";
import { design } from "../statistics/design";
import { dataset, sampleData } from "../statistics/stats";
it("replicates reference and sum contrasts, with interactions under treatment releveling", () => {
  const d = dataset(sampleData, true, ",");
  const withCoding = (coding: "reference" | "sum") =>
    design(
      d,
      {
        continuous: ["hours"],
        factors: [{ name: "group", coding, reference: "A" }],
        pairs: [["hours", "group"]],
      },
      { column: "post" },
    );
  expect(withCoding("reference").matrix[0]).toEqual([2.3, 0, 0, 0, 0]);
  expect(withCoding("sum").matrix[0]).toEqual([2.3, -1, -1, -2.3, -2.3]);
  // S09 belongs to B (3.8 h), S17 to C (4.2 h).
  expect(withCoding("sum").matrix[8]).toEqual([3.8, 1, 0, 3.8, 0]);
  expect(withCoding("sum").matrix[16]).toEqual([4.2, 0, 1, 0, 4.2]);
});
it("rejects nonfinite predictions and nonbinary AUC labels", () => {
  expect(() => auc([1, 0], [Number.NaN, 0.6])).toThrow();
  expect(() => auc([1, -1], [0.7, 0.6])).toThrow();
  expect(() => auc([0, 1], [0.8])).toThrow();
});
it("never uses incomplete records or quietly changes a reference level", () => {
  const d = dataset("id,x,group,y\nP1,,A,2\nP2,0,B,3\nP2,4,C,4", true, ",");
  expect(() =>
    design(
      d,
      {
        continuous: ["x"],
        pairs: [],
        factors: [{ name: "group", coding: "sum", reference: "A" }],
      },
      { column: "y" },
    ),
  ).toThrow(/기준/);
  const v = design(
    d,
    { continuous: ["x"], pairs: [], factors: [] },
    { column: "y", cluster: "id" },
  );
  expect(v.g).toEqual(["P2", "P2"]);
  expect(v.rows.ids).toEqual([3, 4]);
});
it("supports stratification and keeps unseen speakers separate", () => {
  const y = Array.from({ length: 45 }, (_, i) => +(i % 3 === 0)),
    groups = y.map((_, i) => "P" + (i % 9));
  const f = foldIndex(y, 3, 555, groups);
  expect(f).toEqual(foldIndex(y, 3, 555, groups));
  for (let i = 0; i < 9; i++)
    expect(new Set(f.filter((_, j) => j % 9 === i)).size).toBe(1);
  const g = foldIndex(y, 5, 555, undefined, true);
  for (let i = 0; i < 5; i++)
    expect(g.filter((a, j) => a === i && y[j]).length).toBe(3);
  expect(() => foldIndex(y, 10, 1, groups)).toThrow();
  expect(auc([0, 0, 1, 1], [0.6, 0.5, 0.6, 0.8])).toBe(0.875);
  expect(auc([1, 0], [0.5, 0.5])).toBe(0.5);
  expect(auc([1, 1], [0, 1])).toBeNull();
});
it("predicts every row once with the intercept and coefficients learned on training data only", () => {
  const y = Array.from({ length: 30 }, (_, i) => i * 2 + 1);
  const fit = validateModel({
    x: y.map((_, i) => [i]),
    y,
    model: "ols",
    folds: 5,
    seed: 21,
  });
  expect(fit.rmse).toBeLessThan(1e-10);
  expect(fit.parts.map((p) => p.held)).toEqual([6, 6, 6, 6, 6]);
  const i = fit.f[0],
    train = y.filter((_, j) => fit.f[j] !== i);
  expect(fit.base[0]).toBeCloseTo(
    train.reduce((a, b) => a + b, 0) / train.length,
    10,
  );
});
