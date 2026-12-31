import { describe, it, expect } from "vitest";
import { calculate } from "../calculator/compute";
import { evaluateSheet } from "../math/scienceJob";
import { defaultBounds } from "../math/notebook";
const value = (raw: string) => calculate(raw, false, false).re;
const params = { a: "1", b: "1" };
describe("scale and conditioning of the engineering desk", () => {
  it.each([
    "int(1e-18/(1+x),0,inf)",
    "int(1e-18/x,0,1)",
    "int(1e-18/x,-1,1)",
    "sum(1e-18/k,k,1,inf)",
    "sum(1e-18*(-1)^k,k,1,inf)",
    "lim(1e-18/x,0)",
    "limit(1e-18*abs(x)/x,0)",
    "limit(1e-18*sin(pi/x),0)",
  ])("does not certify a divergent result after rescaling %s", (raw) => {
    expect(() => value(raw)).toThrow();
  });
  it.each<[string, number]>([
    ["int(1e-18/(1+x^2),0,inf)", Math.PI / 2],
    ["int(1e-18/sqrt(x),0,1)", 2],
    ["sum(1e-18/k^2,k,1,inf)", Math.PI ** 2 / 6],
    ["sum(1e-18*(-1)^(k-1)/k,k,1,inf)", Math.LN2],
    ["limit(1e-18*expm1(x)/x,0)", 1],
  ])("preserves a small answer to %s", (raw, expected) => {
    expect(value(raw) / 1e-18).toBeCloseTo(expected, 7);
  });
  it.each<[string, number]>([
    ["limit((1-cos(x))/x^2,0)", 0.5],
    ["limit((exp(x)-1)/x,0)", 1],
    ["limit(ln(1+x)/x,0)", 1],
    ["limit((sqrt(1+x)-1)/x,0)", 0.5],
  ])("avoids cancellation at a removable singularity in %s", (raw, expected) => {
    expect(value(raw)).toBeCloseTo(expected, 7);
  });
  it("includes the shifted peak of a Gaussian in the graph, not just in the answer", () => {
    const r = evaluateSheet("exp(-(x-80)^2)", { ...defaultBounds, l: "-inf", r: "inf" }, params);
    expect(r.range[0]).toBeLessThan(80);
    expect(r.range[1]).toBeGreaterThan(80);
    expect(r.data.some(([x, y]) => Math.abs(x - 80) < 0.15 && y > 0.97)).toBe(true);
  });
  it("keeps the finite integral when the unused parameters are blank", () => {
    const r = evaluateSheet("x^2", { ...defaultBounds, r: "1" }, { a: "", b: "" });
    expect(r.value.ok && r.value.value.value).toBeCloseTo(1 / 3, 11);
  });
  it("still rejects an empty referenced parameter", () => {
    expect(() => evaluateSheet("a*x", defaultBounds, { a: "", b: "" })).toThrow();
  });
  it("a divergent integral does not replace the derivative result", () => {
    const r = evaluateSheet("1/x", { ...defaultBounds, l: "0", r: "1" }, params);
    expect(r.value.ok).toBe(false);
    expect(r.diff.ok && r.diff.value).toBeCloseTo(-1, 6);
  });
});
