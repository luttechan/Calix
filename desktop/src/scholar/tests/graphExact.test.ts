import { prepareCurves, intersections, pointAnalysis } from "../graph/analysis";
import { segmentForms } from "../graph/chord";
import { signStudy, variation } from "../graph/polynomialStudy";
import { integratePair } from "../graph/integratePair";
import { describe, it, expect } from "vitest";
import { parse, compile, type Scope } from "../math/expressions";
import { type Extent } from "../math/numeric";
import { pieceEquation } from "../graph/polyArea";
import katex from "katex";

const vars = { a: 1, b: 2 };
const normal: Extent = [-4, 4];
const prepared = (...sources: string[]) =>
  prepareCurves(
    sources.map((raw) => ({ raw, show: true })),
    vars,
    { a: "1", b: "2" },
    false,
  );
const calc = (src: string, s: Scope = {}) => compile(parse(src, Object.keys(s)))(s);
const formulas = (s: string) => katex.renderToString(s, { throwOnError: true });
const solve = (a: string, b?: string, bounds: Extent = normal) => {
  const { lines } = prepared(a, ...(b ? [b] : []));
  return intersections(lines[0], lines[1], bounds, false);
};
describe("equations with domain restrictions", () => {
  it.each([
    ["x^3-3x+2", "0", ["-2", "1"]],
    ["x^3-2x", "0", ["-sqrt(2)", "0", "sqrt(2)"]],
    ["2x^3-x^2-4x+2", "0", ["-sqrt(2)", "1/2", "sqrt(2)"]],
    ["x^4-5x^2+6", "0", ["-sqrt(3)", "-sqrt(2)", "sqrt(2)", "sqrt(3)"]],
    ["x^4+2x^2+1", "0", []],
    ["x^4-4x^2", "0", ["-2", "0", "2"]],
    ["1/x", "x", ["-1", "1"]],
    ["1/x", "x/2", ["-sqrt(2)", "sqrt(2)"]],
    ["(x^2-1)/(x-1)", "2", []],
    ["(x^2-1)/(x-1)", "3", ["2"]],
    ["1/(x-2)", "1/(2-x)", []],
    ["sqrt(x+2)", "x", ["2"]],
    ["x", "sqrt(x+2)", ["2"]],
    ["sqrt(2*x^2)", "1", ["-sqrt(2)/2", "sqrt(2)/2"]],
    ["sqrt(x^2)", "-1", []],
    ["abs(x-1)", "2", ["-1", "3"]],
    ["abs(2x-1)", "x", ["1/3", "1"]],
    ["-1", "abs(x+1)", []],
  ] as [string, string, string[]][])("solves %s = %s without spurious points", (a, b, roots) => {
    const out = solve(a, b);
    expect(out.approximate).not.toBe(true);
    expect(out.points.map((p) => p.x.text)).toEqual(roots);
    for (const { x, y } of out.points) {
      expect(calc(x.text)).toBeCloseTo(x.value, 10);
      expect(calc(y.text)).toBeCloseTo(y.value, 10);
      expect(calc(a, { x: x.value })).toBeCloseTo(y.value, 9);
      expect(calc(b, { x: x.value })).toBeCloseTo(y.value, 9);
    }
    for (const step of out.steps) formulas(step.math);
  });
});
describe("area between curves", () => {
  const area = (f: string, g: string, lo: string, hi: string) => {
    const { lines } = prepared(f, g);
    return integratePair(lines[0], lines[1], lo, hi, vars, false, normal);
  };
  it.each([
    ["x^2", "2", "-sqrt(2)", "sqrt(2)", "-8*sqrt(2)/3", "8*sqrt(2)/3", 1],
    ["x^2", "2", "sqrt(2)", "-sqrt(2)", "8*sqrt(2)/3", "8*sqrt(2)/3", 1],
    ["x", "-x", "1", "-1", "0", "2", 2],
    ["x^2", "1", "-2", "2", "4/3", "4", 3],
    ["x^3", "x", "-1", "1", "0", "1/2", 2],
    ["x", "x^2", "0", "1", "1/6", "1/6", 1],
    ["x^2", "x+1", "(1-sqrt(5))/2", "(1+sqrt(5))/2", "-5*sqrt(5)/6", "5*sqrt(5)/6", 1],
  ] as [string, string, string, string, string, string, number][])(
    "integrates %s minus %s from %s to %s",
    (f, g, l, r, integral, areaText, n) => {
      const result = area(f, g, l, r);
      expect(result.signed.text).toContain(" = " + integral);
      expect(result.size?.text).toContain(" = " + areaText);
      expect(result.worked?.pieces).toHaveLength(n);
      for (const piece of result.worked!.pieces) formulas(pieceEquation(piece).math);
      formulas(result.worked!.primitive.math);
      expect(calc(areaText)).toBeCloseTo(result.area.ok ? result.area.value.value : NaN, 10);
    },
  );
});

describe("trig identities and phase shifts", () => {
  it.each([
    ["sin(x+pi/6)", "0", false, ["-pi/6", "5*pi/6"]],
    ["cos(2x-pi/2)", "0", false, ["-pi", "-pi/2", "0", "pi/2", "pi"]],
    ["sin(x)", "cos(x)", false, ["-3*pi/4", "pi/4"]],
    ["sin(2x)", "sin(x)", false, ["-pi", "-pi/3", "0", "pi/3", "pi"]],
    ["cos(x)", "cos(3x)", false, ["-pi", "-pi/2", "0", "pi/2", "pi"]],
    ["sin(x-30)", "1/2", true, ["-180", "60", "180"]],
    ["cos(x+45)", "sin(x+45)", true, ["-180", "0", "180"]],
    ["tan(2x+90)", "1", true, ["-112.5", "-22.5", "67.5", "157.5"]],
  ] as [string, string, boolean, string[]][])("show exact %s = %s, degrees=%s", (left, right, deg, roots) => {
    const { lines } = prepareCurves(
      [left, right].map((raw) => ({ raw, show: true })),
      {},
      {},
      deg,
    );
    const bound = deg ? 180 : Math.PI;
    const result = intersections(lines[0], lines[1], [-bound, bound], deg);
    expect(result.approximate).not.toBe(true);
    expect(result.points.map((pt) => pt.x.value)).toEqual(roots.map((src) => calc(src)));
    for (const p of result.points) {
      expect(compile(parse(p.x.text, []), deg)({})).toBeCloseTo(p.x.value, 12);
      expect(compile(parse(p.y.text, []), deg)({})).toBeCloseTo(p.y.value, 12);
    }
  });
  it.each([
    ["sin(x)", "pi/6", "1/2", "sqrt(3)/2"],
    ["cos(x)", "pi/3", "1/2", "-sqrt(3)/2"],
    ["sin(x)", "-pi/2", "-1", "0"],
    ["exp(x)", "0", "1", "1"],
    ["ln(x)", "1", "0", "1"],
    ["sqrt(x)", "2", "sqrt(2)", "sqrt(2)/4"],
    ["1/x", "sqrt(2)", "sqrt(2)/2", "-1/2"],
  ])("computes exact point and lines for %s at %s", (raw, where, y, m) => {
    const x = calc(where),
      r = pointAnalysis(prepared(raw).lines[0], where, x, false);
    expect(r.point.y.text).toBe(y);
    expect(r.m?.text).toBe(m);
    for (const line of [r.tangent!, r.normal!]) {
      expect(line.text).toContain(" = ");
      formulas(line.math);
      if (line.text.startsWith("y = ")) expect(calc(line.text.slice(4), { x })).toBeCloseTo(calc(y), 9);
    }
  });
  it("keeps the selected inverse sine instead of re-parsing its decimal", () => {
    const { lines } = prepared("sin(x)", "cos(2x)/2");
    const [chosen] = intersections(lines[0], lines[1], normal, false).points;
    const v = pointAnalysis(lines[0], chosen.x.text, chosen.x.value, false, chosen);
    expect(v.point).toEqual(chosen);
  });
});

describe("comparisons from a pair of points", () => {
  const signs = (raw: string, other?: string) => {
    const { lines } = prepared(raw, ...(other ? [other] : []));
    const out = signStudy(lines[0], lines[1], solve(raw, other), normal, ["-4", "4"]);
    if (out?.positive) formulas(out.positive.math);
    if (out?.negative) formulas(out.negative.math);
    return out;
  };
  it("keeps the equation and exact distance of the chord through two rational intersections", () => {
    const [a, b] = solve("x^2", "x+2").points;
    const out = segmentForms(a, b, 0, 1, false);
    expect(out.midpoint.x.text).toBe("1/2");
    expect(out.midpoint.y.text).toBe("5/2");
    expect(out.chord?.text.replace(/\s/g, "")).toBe("y=x+2");
    expect(out.distance.math).toContain("3\\sqrt{2}");
    expect(calc(out.rate.text)).toBe(1);
    expect(calc(out.distance.text)).toBeCloseTo(3 * Math.SQRT2, 10);
    [out.chord!, out.distance, out.rate].forEach((v) => formulas(v.math));
  });
  it("simplifies a horizontal chord with irrational endpoints", () => {
    const [a, b] = solve("x^2", "2").points;
    const out = segmentForms(a, b, 0, 1, false);
    expect(out.midpoint.x.text).toBe("0");
    expect(out.chord?.text).toBe("y = 2");
    expect(out.distance.math).toContain("2\\sqrt{2}");
  });
  it.each([
    ["x", 1],
    ["x^2", 2],
    ["x^3", 3],
    ["x^4", 4],
    ["(x-1)^5", 5],
  ] as const)("finds multiplicity for %s", (expr, m) => {
    const v = signs(expr);
    expect(v?.orders).toEqual([m]);
    expect(!!v?.negative).toBe(m % 2 === 1);
  });
  it("distinguishes the sign of a difference and the sum and product of abscissas", () => {
    const v = signs("x^2", "x+2")!;
    expect(v.positive?.text).toContain("-4 <= x < -1 or 2 < x <= 4");
    expect(v.negative?.text).toContain("-1 < x < 2");
    expect(v.pair?.sum.text).toBe("1");
    expect(v.pair?.product.text).toBe("-2");
  });
  it("excludes both roots at the endpoints from strict inequalities", () => {
    expect(signs("16-x^2")?.positive?.text).toContain("-4 < x < 4");
  });
  it("does not assert a sign table based on sampling", () => {
    expect(signs("sin(x^2)")).toBeUndefined();
    expect(signs("1/x")).toBeUndefined();
  });
  const study = (raw: string) => variation(prepared(raw).lines[0], normal, ["-4", "4"])!;
  it("checks both endpoints and the vertex", () => {
    const result = study("x^2");
    expect(result.axis?.value).toBe(0);
    expect(result.points.map((v) => v.turn)).toEqual(["min"]);
    expect(result.minima[0].point.y.text).toBe("0");
    expect(result.maxima.map((v) => v.point.x.value)).toEqual([-4, 4]);
    expect(result.decreasing?.text).toContain("-4 <= x < 0");
    expect(result.increasing?.text).toContain("0 < x <= 4");
  });
  it("distinguishes local and global extrema", () => {
    const result = study("x^3-3x");
    expect(result.points.map((v) => [v.point.x.text, v.point.y.text, v.turn])).toEqual([
      ["-1", "2", "max"],
      ["1", "-2", "min"],
    ]);
    expect(result.minima[0].point.y.text).toBe("-52");
    expect(result.maxima[0].point.y.text).toBe("52");
  });
  it("a horizontal tangent alone need not be an extremum", () => {
    expect(study("x^3").points[0].turn).toBe("flat");
  });
  it("finds irrational stationary points exactly", () => {
    const result = study("x^3-6x");
    expect(result.points.map((v) => v.point.x.text)).toEqual(["-sqrt(2)", "sqrt(2)"]);
    expect(result.points[1].point.y.text).toBe("-4*sqrt(2)");
  });
});
