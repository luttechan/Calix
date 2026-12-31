import { expect, it } from "vitest";
import { calculate } from "../calculator/compute";
import { compile, derive, parse } from "../math/expressions";
import { addAll, bisect, lin, number, roots, slope } from "../math/numeric";
import { describe, histogram } from "../statistics/stats";

it("RC34 rejects the invalid log base zero", () => {
  expect(() => calculate("log(8,0)")).toThrow();
  expect(calculate("log(8,2)").re).toBeCloseTo(3, 12);
});
it("RC35 computes finite binomial coefficients with large intermediate products", () => {
  const v = calculate("ncr(1024,512)").re;
  expect(v / 4.481254552098971e306).toBeCloseTo(1, 11);
  expect(calculate("ncr(80,2)").re).toBe(3160);
  expect(() => calculate("ncr(1500,750)")).toThrow();
});
it("RC36 preserves small nonzero angles near reciprocal trigonometric poles", () => {
  expect(calculate("csc(1e-16)").re / 1e16).toBeCloseTo(1, 12);
  expect(calculate("cot(-1e-16)").re / 1e16).toBeCloseTo(-1, 12);
  expect(() => calculate("csc(pi)")).toThrow();
  expect(() => calculate("tan(450)", true)).toThrow();
});
it("RC37 differentiates negative integer powers on the negative axis", () => {
  const d = derive(parse("x^(-2)"));
  expect(compile(d)({ x: -2 })).toBeCloseTo(0.25, 11);
  expect(compile(derive(d))({ x: -2 })).toBeCloseTo(0.375, 11);
});
it("RC38 detects a symmetric jump rather than displaying a finite derivative", () => {
  expect(() => slope(Math.sign, 0)).toThrow();
  expect(slope((x) => 1e8 * x, 0) / 1e8).toBeCloseTo(1, 9);
  expect(slope(Math.sin, 0)).toBeCloseTo(1, 9);
});
it("RC39 a scaled step discontinuity is not an isolated zero", () => {
  const step = (x: number) => (x < 0.1234567 ? -1e-16 : 1e-16);
  expect(() => bisect(step, 0, 1)).toThrow();
  expect(roots(step, 0, 1)).toEqual([]);
  expect(bisect((x) => 1e-16 * (x - 0.123), 0, 1)).toBeCloseTo(0.123, 9);
});
it("RC40 balanced scientific data does not lose the residual or change its mean", () => {
  const values = [1e16, 1, -1e16];
  expect(addAll(values)).toBe(1);
  expect(describe(values).mean).toBeCloseTo(1 / 3, 12);
  expect(addAll(values.slice().reverse())).toBe(1);
});
it("RC41 decimal histogram boundaries enter their right-hand bin", () => {
  const hist = histogram([0, 0.29999, 0.3, 1], 10);
  expect(hist.map((row) => row[3])).toEqual([1, 0, 1, 1, 0, 0, 0, 0, 0, 1]);
});
it("RC42 pasted negative exponents support a typographic minus in both positions", () => {
  expect(number("−1.5e−3")).toBe(-0.0015);
  expect(() => number("−1.5e−−3")).toThrow();
});
it("RC43 implicit multiplication cannot discard the imaginary component of ans", () => {
  const ans = { re: 2, im: 3 };
  expect(() => calculate("2ans", false, false, ans)).toThrow();
  expect(calculate("2ans", false, true, ans)).toMatchObject({ re: 4, im: 6 });
  expect(calculate("2", false, false, ans).re).toBe(2);
});
it("RC44 graph samples within the finite end points remain finite", () => {
  const grid = lin(0, 1e308, 11);
  expect(grid.every(Number.isFinite)).toBe(true);
  expect(grid[5]).toBe(5e307);
  expect(grid.at(-1)).toBe(1e308);
});
