import {
  prepareCurves,
  removeAndRenumber,
  intersections,
  pointAnalysis,
  coordinate,
  segment,
  equation,
} from "../graph/analysis";
import { integratePair } from "../graph/integratePair";
import { describe, it, expect } from "vitest";
import { parse, compile, type Scope } from "../math/expressions";
import { type Extent } from "../math/numeric";
import { scientific } from "../math/scientific";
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
describe("coordinate study", () => {
  it("prepares more than six rows, accepts labels and respects dependencies", () => {
    const { issues, lines } = prepared(
      "y=x^2",
      "f2(x)=2f₁(x)",
      "f_1(x)+f2(x)",
      "x",
      "x",
      "x",
      "x",
      "x",
      "f3(2x)",
    );
    expect(issues.size).toEqual(0);
    expect(lines[8].f(1)).toBe(12);
  });
  it("does not let one unfinished row hide unrelated curves", () => {
    const { issues, lines } = prepared("x", "f2(x)", "x+", "x^3");
    expect([...issues.keys()]).toEqual([1, 2]);
    expect(lines.map((l) => l.i)).toEqual([0, 3]);
  });
  it("can hide the first curve while still using it in a later formula", () => {
    const { lines } = prepareCurves(
      [
        { raw: "x", show: false },
        { raw: "f1(x)+1", show: true },
      ],
      {},
      {},
      false,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].f(4)).toBe(5);
  });
  it("updates row references on removal, but never silently rebinds a used function", () => {
    const rows = ["x", "x^2", "2f2(x)", "f₂(x)+f_3(2x)"].map((raw) => ({ raw, show: true }));
    expect(removeAndRenumber(rows, 1)).toBe(null);
    expect(removeAndRenumber(rows, 0)?.map((r) => r.raw)).toEqual(["x^2", "2f1(x)", "f1(x)+f2(2x)"]);
  });
  it("shows the substituted coefficients in the reusable equation", () => {
    const { lines } = prepared("a sin(x)", "cos(bx)/2");
    const e = equation(lines[0], lines[1]);
    expect(e.text).not.toContain("a*");
    expect(e.text).toContain("2*x");
    formulas(e.math);
  });
  it("preserves closely spaced rational solutions", () => {
    const s = solve("x*(x-0.0000001)");
    expect(s.points.map((p) => p.x.text)).toEqual(["0", "1/10000000"]);
  });
  it("recognizes tangential contact without requiring a sign change", () => {
    const s = solve("x^2", "4x-4");
    expect(s.points.map((p) => p.x.value)).toEqual([2]);
  });
  it("never mistakes a pole for an intersection", () => {
    expect(solve("1/(x-0.10001)").points).toHaveLength(0);
    expect(solve("tan(x)").points).toHaveLength(3);
    expect(solve("floor(x-0.123456)+0.5").points).toHaveLength(0);
    // sign is discontinuous, but sign(0) is defined and is a genuine zero.
    expect(solve("sign(x-0.123456)").points[0].x.value).toBeCloseTo(0.123456, 12);
  });
  it("marks numerical answers with approximation signs", () => {
    const s = solve("x", "cos(x)");
    expect(s.points).toHaveLength(1);
    expect(s.approximate).toBe(true);
    const p = s.points[0];
    expect(p.x.value).toBeCloseTo(0.7390851332151607, 10);
    expect(coordinate(p).text).toContain("≈");
    expect(p.y.value).toBeCloseTo(Math.cos(p.x.value));
  });
  it("flags non-isolated roots", () => {
    const s = solve("abs(x)", "x");
    expect(s.overlap).toBe(true);
  });
  it("identifies repeated roots without returning duplicates", () => {
    expect(solve("(x-1)^2*(x-1)^2").points.map((p) => p.x.value)).toEqual([1]);
  });
  it("checks a point, copying and substituting fraction and radical notation", () => {
    const s = solve("x^2", "x+1");
    for (const p of s.points) {
      expect(calc(p.x.text) ** 2).toBeCloseTo(calc(p.y.text), 12);
      expect(coordinate(p, "P_{12}").text).toMatch(/^P12 = /);
      formulas(coordinate(p).math);
    }
  });
  it("reports distance, midpoint and slope for an arbitrary pair", () => {
    const [p, q] = solve("x^2", "x+2").points;
    expect(segment(p, q)).toMatchObject({ dx: 3, dy: 3, midpoint: [0.5, 2.5], slope: 1 });
    expect(segment(p, q).length).toBeCloseTo(Math.sqrt(18));
  });
});
describe("values and lines", () => {
  function at(src: string, where: string) {
    return pointAnalysis(prepared(src).lines[0], where, calc(where), false);
  }
  it("gives an exact y-intercept and tangent equation", () => {
    const t = at("3x^2+1/3", "0");
    expect(t.point.y.text).toBe("1/3");
    expect(t.tangent?.text).toBe("y = 1/3");
    expect(t.normal?.text).toBe("x = 0");
  });
  it("gives a reusable derivative in text as well as LaTeX", () => {
    const d = at("x^2", "1").derivative!;
    expect(calc(d.text, { x: 3 })).toBe(6);
    formulas(d.math);
  });
  it("does not offer a false horizontal tangent at a corner", () => {
    const t = at("abs(x)", "0");
    expect(t.tangent).toBeNull();
    expect(t.normal).toBeNull();
    expect(t.error.length).toBeGreaterThan(0);
  });
  it("rejects an undefined point before deriving a tangent", () => {
    expect(() => at("1/x", "0")).toThrow();
  });
  it.each([
    ["x^2", "-sqrt(2)"],
    ["x^3-3x+2", "1/2"],
    ["x^2", "(1+sqrt(5))/2"],
  ])("has perpendicular lines for %s at %s", (f, t) => {
    const r = at(f, t),
      x = calc(t);
    expect(r.tangent?.text).toContain(" = ");
    expect(r.normal?.text).toContain(" = ");
    const getLine = (text: string) => (k: number) => calc(text.split(" = ")[1], { x: k });
    const m = getLine(r.tangent!.text),
      n = getLine(r.normal!.text);
    expect(m(x)).toBeCloseTo(r.point.y.value);
    expect(n(x)).toBeCloseTo(m(x));
    expect((m(1) - m(0)) * (n(1) - n(0))).toBeCloseTo(-1);
    formulas(r.normal!.math);
    formulas(r.tangent!.math);
  });
});
describe("areas", () => {
  const area = (a: string, b: string | undefined, x: string, y: string, domain = normal) => {
    const { lines } = prepared(a, ...(b ? [b] : []));
    return integratePair(lines[0], lines[1], x, y, vars, false, domain);
  };
  it("shows the exact integral of a difference and its unsigned area", () => {
    const r = area("x^2", "x", "0", "1");
    expect(r.signed.text).toContain(" = -1/6");
    expect(r.size?.text).toContain(" = 1/6");
    expect(scientific(r.signed.text.split(" = ")[0]).value).toBeCloseTo(-1 / 6);
    formulas(r.signed.math);
    formulas(r.size!.math);
  });
  it("uses the two curves for both edges of the shaded region", () => {
    const r = area("x+3", "x+2", "0", "10", [-1, 1]);
    const polygon = r.polygon.filter((p) => Number.isFinite(p[0]));
    expect(Math.max(...polygon.map((p) => p[0]))).toBe(1);
    expect(polygon[0]).toEqual([0, 3]);
    expect(polygon.at(-1)).toEqual([0, 2]);
    expect(r.integral.value).toBeCloseTo(10);
  });
  it("handles reversed bounds, a crossing and cancellation", () => {
    const r = area("x", "-x", "1", "-1");
    expect(r.integral.value).toBeCloseTo(0);
    expect(r.area.ok && r.area.value.value).toBeCloseTo(2);
  });
  it("keeps improper integrals and rejects interior poles", () => {
    expect(area("exp(-x)", undefined, "0", "infinite").integral.value).toBeCloseTo(1, 8);
    expect(() => area("1/x", "x", "-1", "1")).toThrow();
  });
  it("reuses the exact intersection coordinates as limits", () => {
    const { points } = solve("a sin(x)", "cos(bx)/2", [-2 * Math.PI, 2 * Math.PI]);
    const r = area("a sin(x)", "cos(bx)/2", points[1].x.text, points[2].x.text);
    expect(r.area.ok && r.area.value.value).toBeCloseTo(2.2018347375, 8);
  });
});
