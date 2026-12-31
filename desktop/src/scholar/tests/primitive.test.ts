import { describe, expect, it } from "vitest";
import { evaluateSheet } from "../math/scienceJob";
import { scientific } from "../math/scientific";
import { parse } from "../math/expressions";
import { polynomialIntegral } from "../math/primitive";
import { defaultBounds } from "../math/notebook";
describe("exact checks alongside definite integrals", () => {
  it.each([
    ["f(x)=x^2;g(x)=x;int(f(x)-g(x),0,1)", "-1/6"],
    ["int(abs(x^2-x),0,1)", "1/6"],
    ["int(abs(x^2-x),1,0)", "-1/6"],
    ["int(x,1/3,2/3)", "1/6"],
    ["int((x-2)^3,0,4)", "0"],
    ["int((1-x)^5,0,1)", "1/6"],
    ["int(0.1*x+0.2,0,1)", "1/4"],
    ["int(.12e-2*x,0,10)", "3/50"],
    ["int(x^12,0,1)", "1/13"],
    ["int(0,-1,3)", "0"],
    ["int(v^2,v,0,3)", "9"],
  ])("%s has independent value %s", (raw, expected) => {
    expect(scientific(raw).primitive?.exact?.text).toBe(expected);
  });
  it("uses the input variable and a single integration constant", () => {
    expect(scientific("int(v^2,v,0,3)").primitive?.formula).toBe("\\frac{v^{3}}{3}+C");
    const desk = evaluateSheet(
      "x^2",
      { ...defaultBounds, r: "1" },
      { a: "1", b: "2" },
      { g: "x", expr: "f(x)-g(x)" },
    );
    expect(desk.primitive).toEqual({
      formula: "\\frac{x^{3}}{3}-\\frac{x^{2}}{2}+C",
      exact: { text: "-1/6", tex: "-\\frac{1}{6}" },
    });
  });
  it("keeps the numerical area of a sign-changing function without claiming a fraction", () => {
    const area = scientific("int(abs(x^2-x),0,2)");
    expect(area.value).toBeCloseTo(1, 9);
    expect(area.primitive).toEqual({});
  });
  it.each(["int(sin(x),0,pi)", "int(x,0,pi)", "int(x^33,0,1)", "int(exp(-x),0,inf)"])(
    "does not guess exact digits from a decimal %s",
    (raw) => expect(scientific(raw).primitive?.exact).toBeUndefined(),
  );
  it("rejects a value that disagrees with the independently measured answer", () => {
    const def = { integrand: "x", variable: "x", lower: "0", upper: "1" };
    expect(polynomialIntegral(parse("x"), def, { value: 0.499999, error: 0 }).exact).toBeUndefined();
  });
  it("rejects literal underflow before use in the approximate calculation", () => {
    expect(() => parse("1e-999")).toThrow();
    expect(() => parse("0.00e-999")).not.toThrow();
  });
});
