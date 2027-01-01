import { describe, it, expect } from "vitest";
import { parse, compile } from "../math/expressions";
import { fn1 } from "../math/expressions";
import { exactMeetings, resolveParameters } from "../graph/exactMeetings";
import { scientific } from "../math/scientific";
import { notebook, defaultBounds } from "../math/notebook";
import { additional, nextName } from "../math/named";
import { expandFormula, integralInput, inX } from "../math/functionInput";
import { evaluateSheet } from "../math/scienceJob";
import { type Extent } from "../math/numeric";
import katex from "katex";

describe("study formulas", () => {
  const solve = (a: string, b: string, bounds: Extent = [-2 * Math.PI, 2 * Math.PI], deg = false) => {
    const params = { a: "1", b: "2" };
    const r = exactMeetings(
      ...([a, b].map((t) => resolveParameters(parse(t, ["x", "a", "b"]), params)) as [
        ReturnType<typeof parse>,
        ReturnType<typeof parse>,
      ]),
      bounds,
      deg,
    );
    if (!r) throw Error("no exact form for " + a + "=" + b);
    for (const s of r.steps) katex.renderToString(s.math, { throwOnError: true });
    for (const { x, y } of r.points) {
      const calc = (s: string) => compile(parse(s, []), deg)({});
      expect(x.value).toBeCloseTo(calc(x.text), 9);
      expect(y.value).toBeCloseTo(calc(y.text), 9);
      expect(fn1(a, { a: 1, b: 2 }, deg)(x.value)).toBeCloseTo(y.value, 9);
      expect(fn1(b, { a: 1, b: 2 }, deg)(x.value)).toBeCloseTo(y.value, 9);
      for (const item of [x, y]) katex.renderToString(item.math, { throwOnError: true });
    }
    return r;
  };
  it("uses the two curves and interval from the initial graph", () => {
    const s = solve("a sin(x)", "cos(bx)/2");
    expect(s.points).toHaveLength(4);
    expect(s.points[0].y.text).toBe("(-1+sqrt(3))/2");
    expect(s.steps[0].text).toBe("u = sin(x)");
    expect(s.steps.some((k) => k.text.includes("asin("))).toBe(true);
  });
  it.each([
    ["x^2", "2", ["-sqrt(2)", "sqrt(2)"]],
    ["x^2-x", "1", ["(1-sqrt(5))/2", "(1+sqrt(5))/2"]],
    ["x^2-2*x+1", "0", ["1"]],
    ["3x", "1", ["1/3"]],
    ["0.1x", "-0.2", ["-2"]],
    ["x^2", "-1", []],
    ["sin(x)", "0", ["-2*pi", "-pi", "0", "pi", "2*pi"]],
    ["cos(x)", "0", ["-3*pi/2", "-pi/2", "pi/2", "3*pi/2"]],
    ["cos(x)", "1", ["-2*pi", "0", "2*pi"]],
    ["sin(x)", "-1", ["-pi/2", "3*pi/2"]],
    ["tan(x)", "1", ["-7*pi/4", "-3*pi/4", "pi/4", "5*pi/4"]],
    ["sin(x)", "cos(x)", ["-7*pi/4", "-3*pi/4", "pi/4", "5*pi/4"]],
    ["(x-3)^2*(x+1)*(x-1)", "0", ["-1", "1", "3"]],
    ["abs(x-5/3)", "0", ["5/3"]],
    ["sqrt(x-2)", "0", ["2"]],
    ["sin(x)", "3/2", []],
  ] as [string, string, string[]][])("exact roots of %s = %s", (a, b, out) => {
    expect(solve(a, b).points.map((p) => p.x.text)).toEqual(out);
  });
  it("checks closed intervals against exact endpoints", () => {
    expect(solve("sin(x)", "0", [0, Math.PI]).points.map((p) => p.x.text)).toEqual(["0", "pi"]);
    expect(solve("sin(x)", "0", [0, Math.PI - 1e-11]).points.map((p) => p.x.text)).toEqual(["0"]);
  });
  it("switches both output and roots to degree mode", () => {
    expect(solve("sin(x)", "1/2", [0, 360], true).points.map((p) => p.x.text)).toEqual(["30", "150"]);
    expect(solve("sin(x)", "cos(2x)/2", [0, 720], true).points).toHaveLength(4);
  });
  it("distinguishes identical functions from a missing solution", () => {
    expect(solve("x+x", "2*x").all).toBe(true);
    expect(solve("x", "x+1").all).toBe(false);
  });
  it("truncates a dense family without looping over the domain", () => {
    const s = solve("sin(1000x)", "0");
    expect(s.overflow).toBe(true);
    expect(s.points).toHaveLength(128);
  });
  it("does not 'recognize' a near fraction as exact", () => {
    const s = solve("x", "0.3333333");
    expect(s.points[0].x.text).toBe("3333333/10000000");
  });
});
describe("named functions", () => {
  const defs = { f: "x^2", g: "x", h: "f(x)-2*g(x)", p: "h(x)+3" };
  it("defines and evaluates four nested functions", () => {
    expect(scientific("p(3)+g(1)", false, 0, defs).value).toBeCloseTo(7);
  });
  it("accepts inline definitions beyond g in a single input", () => {
    expect(scientific("f(x)=x;g(x)=f(x)^2;h(x)=f(x)+g(x);p(x)=2;int(h(x)-p(x),0,1)").value).toBeCloseTo(
      -7 / 6,
    );
  });
  it("differentiates a composed function", () => {
    expect(scientific("diff(p(x),3)", false, 0, defs).value).toBeCloseTo(4);
  });
  it("retains a non-x variable without changing built-in names", () => {
    expect(
      scientific(inX(integralInput("int(h(t),t,0,1)")!).replaceAll("x", "3"), false, 0, defs).value,
    ).toBeCloseTo(3);
  });
  it("rejects self-referencing cycles and unknown functions", () => {
    expect(() => expandFormula("h(x)", { h: "p(x)", p: "h(x)" })).toThrow();
    expect(() => expandFormula("q(x)", defs)).toThrow();
    expect(() => expandFormula("f1(x)", defs)).toThrow();
  });
  it("retains component curves and geometric area for composed definitions", () => {
    const s = evaluateSheet(
      "x^2",
      { ...defaultBounds, l: "0", r: "2" },
      { a: "1", b: "2" },
      { g: "x", functions: additional(defs), expr: "p(x)-h(x)" },
    );
    expect(s.parts.map((p) => p.name).sort()).toEqual(["f(x)", "g(x)", "h(x)", "p(x)"]);
    expect(s.area).toBeCloseTo(6);
  });
  it("round-trips old and new project records", () => {
    expect(
      notebook({ "mathematics.calcRaw": "3x", "mathematics.operator": { g: "1", expr: "f(x)-g(x)" } }),
    ).toMatchObject({ f: "3x", g: "1" });
    expect(
      notebook({ "mathematics.functions": { ...defs, constructor: "2", sin: "3", a: "9", evil: true } }),
    ).toMatchObject({ h: defs.h, p: defs.p, a: "1" });
    const many: Record<string, string> = {};
    for (let i = 0; i < 35; i++) many[nextName(many)] = "x+1";
    expect(Object.keys(additional(many))).toHaveLength(35);
    expect(scientific("f25(3)", false, 0, many).value).toBeCloseTo(4);
  });
});
