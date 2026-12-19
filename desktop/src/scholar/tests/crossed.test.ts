import { it, expect } from "vitest";
import { crossedIntercept } from "../statistics/crossed";
import { randomIntercept } from "../statistics/advanced";
import { dataset } from "../statistics/stats";
import { design } from "../statistics/design";
import { modelPacket } from "../statistics/audit";
import { validateModel } from "../statistics/cv";

// Orthogonal two-way balanced layout. With one observation per cell, the
// residual mean square comes from the double-centred interaction.
function layout(flat = false) {
  const y: number[] = [],
    x: number[][] = [],
    a: string[] = [],
    b: string[] = [];
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 6; j++) {
      const res = (i - 4) * (j - 2.5) * 0.11;
      y.push(17 + (i - 4) * 0.9 + (flat ? 0 : (j - 2.5) * 1.6) + res);
      x.push([]);
      a.push("reader-" + i);
      b.push("item-" + j);
    }
  return { x, y, a, b };
}
it("agrees with balanced two-way random-intercept ANOVA mean squares", () => {
  const { x, y, a, b } = layout();
  const fit = crossedIntercept(x, y, a, b);
  const mse = (0.11 ** 2 * 60 * 17.5) / (8 * 5);
  const speaker = (0.9 ** 2 * 60) / 8 - mse / 6,
    item = (1.6 ** 2 * 17.5) / 5 - mse / 9;
  expect(fit.coef[0].value).toBeCloseTo(17, 9);
  expect(fit.variance).toBeCloseTo(speaker, 4);
  expect(fit.second?.variance).toBeCloseTo(item, 4);
  expect(fit.sigma2).toBeCloseTo(mse, 6);
  expect(fit.coef[0].se).toBeCloseTo(
    Math.sqrt(speaker / 9 + item / 6 + mse / 54),
    5,
  );
  expect(fit.effects[0].value).toBeCloseTo(
    (-4 * 0.9 * speaker) / (speaker + mse / 6),
    6,
  );
  expect(fit.second?.pairs).toEqual(54);
  expect(fit.aic).toBeNull();
});
it("is invariant to factor order, row order and change of response units", () => {
  const { x, y, a, b } = layout();
  x.forEach((row, i) => row.push(Math.sin(i * 0.43)));
  y.forEach((v, i) => (y[i] = v + 2 * x[i][0]));
  const keep = y
    .map((_, i) => i)
    .filter((i) => i % 13)
    .reverse();
  const f = crossedIntercept(
    keep.map((i) => x[i]),
    keep.map((i) => y[i]),
    keep.map((i) => a[i]),
    keep.map((i) => b[i]),
    false,
  );
  keep.reverse();
  const v = crossedIntercept(
    keep.map((i) => x[i]),
    keep.map((i) => 100 * y[i] + 500),
    keep.map((i) => b[i]),
    keep.map((i) => a[i]),
    false,
  );
  expect(f.coef[0].value).toBeCloseTo((v.coef[0].value - 500) / 100, 5);
  expect(f.coef[1].se).toBeCloseTo(v.coef[1].se / 100, 5);
  expect(f.variance).toBeCloseTo(v.second!.variance / 1e4, 4);
  expect(f.second!.variance).toBeCloseTo(v.variance / 1e4, 4);
  expect(v.fitted[0]).toBeCloseTo(f.fitted.at(-1)! * 100 + 500, 3);
  expect(f.aic).toBeCloseTo(-2 * f.ll + 2 * 5, 10);
});
it("keeps the zero-variance boundary and the original single grouping result", () => {
  const { x, y, a, b } = layout(true);
  const full = crossedIntercept(x, y, a, b),
    single = randomIntercept(x, y, a);
  expect(full.second?.variance).toBe(0);
  expect(full.second?.effects.every((v) => !v.value && !v.conditionalSD)).toBe(
    true,
  );
  expect(full.variance).toBeCloseTo(single.variance, 5);
  expect(full.ll).toBeCloseTo(single.ll, 8);
  expect(full.coef[0].se).toBeCloseTo(single.coef[0].se, 5);
});
it("explains invalid, nested and singular designs", () => {
  const { x, y, a, b } = layout();
  expect(() => crossedIntercept(x, y, a, a)).toThrow(/교차/);
  expect(() =>
    crossedIntercept(
      x,
      y,
      a,
      b.map(() => ""),
    ),
  ).toThrow(/식별자/);
  expect(() =>
    crossedIntercept(
      x,
      y,
      a,
      b.map(() => "a"),
    ),
  ).toThrow(/반복/);
  expect(() =>
    crossedIntercept(
      x.map((_, i) => [i, i]),
      y,
      a,
      b,
    ),
  ).toThrow(/선형종속/);
  expect(() =>
    crossedIntercept(
      x,
      y,
      a,
      a.map((_, i) => "class-" + Math.floor(i / 18)),
    ),
  ).toThrow(/교차/);
});
it("excludes missing factor keys and remaps each identifier independently for the reproducible packet", () => {
  const { a, b, y } = layout();
  const d = dataset(
    [
      "y,first,second",
      ...a.map((s, i) => [y[i], s, b[i]].join(",")),
      "13,foo,NA",
      "21,,bar",
    ].join("\n"),
    true,
    ",",
  );
  const fit = design(
    d,
    { continuous: [], factors: [], pairs: [] },
    { column: "y", cluster: "first", cluster2: "second" },
  );
  expect(fit.rows.n).toBe(54);
  expect(fit.g2).toEqual(b);
  const value = crossedIntercept(fit.matrix, fit.y, fit.g, fit.g2);
  const p = modelPacket(fit, { type: "mixed", value }, 0.95);
  expect(p.schema).toBe("calix.scholar.regression/2");
  expect(JSON.stringify(p)).not.toMatch(/reader-|item-/);
  expect(p.rows.group?.slice(0, 7)).toEqual([1, 1, 1, 1, 1, 1, 2]);
  expect(p.rows.group2?.slice(0, 7)).toEqual([1, 2, 3, 4, 5, 6, 1]);
  expect(p.estimates.variance?.between2).toBe(value.second!.variance);
});
it("holds out entire groups, fitting both variances only on the training observations", () => {
  const { x, y, a, b } = layout();
  const v = validateModel({
    model: "mixed",
    x,
    y,
    groups: a,
    groups2: b,
    folds: 3,
    seed: 45,
  });
  for (const id of new Set(a)) {
    const ix = a.map((t, i) => (t === id ? i : -1)).filter((t) => t >= 0);
    expect(new Set(ix.map((i) => v.f[i])).size).toBe(1);
    const fold = v.f[ix[0]];
    const train = y.filter((_, i) => v.f[i] !== fold);
    expect(v.prediction[ix[0]]).toBeCloseTo(
      train.reduce((m, s) => m + s, 0) / train.length,
      7,
    );
  }
});
