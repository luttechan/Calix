import { describe, it, expect } from "vitest";
import { quadrature } from "../math/quadrature";

describe("oriented and improper integration", () => {
  const g = Math.sqrt(Math.PI);
  const fixtures: [string, (x: number) => number, number, number, number][] = [
    ["polynomial", (x) => x * x, 1, 0, -1 / 3],
    ["repeated endpoint", Math.log, 0, 0, 0],
    ["root", (x) => 1 / Math.sqrt(x), 0, 1, 2],
    ["right root", (x) => 1 / Math.sqrt(1 - x), 0, 1, 2],
    ["beta", (x) => 1 / Math.sqrt(x * (1 - x)), 0, 1, Math.PI],
    ["logarithm", Math.log, 0, 1, -1],
    ["removable", (x) => Math.sin(x) / x, -1, 1, 1.892166140734366],
    ["Gaussian", (x) => Math.exp(-x * x), -Infinity, Infinity, g],
    ["reversed Gaussian", (x) => Math.exp(-x * x), Infinity, -Infinity, -g],
    ["Cauchy", (x) => 1 / (1 + x * x), -Infinity, Infinity, Math.PI],
    ["left tail", Math.exp, -Infinity, 0, 1],
    ["right tail", (x) => Math.exp(-x), 0, Infinity, 1],
    ["both open", (x) => Math.exp(-x) / Math.sqrt(x), 0, Infinity, g],
    ["algebraic tail", (x) => x ** -1.5, 1, Infinity, 2],
    ["absolute area", (x) => Math.abs(x * x - x), -1, 1, 1],
    ["improper integral of a derivative", (x) => -2 * x * Math.exp(-x * x), -Infinity, Infinity, 0],
  ];
  it.each(fixtures)("%s", (_, f, a, b, wanted) => {
    const result = quadrature(f, a, b, 1e-9);
    expect(result.value).toBeCloseTo(wanted, 8);
    expect(result.error).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(result.value)));
    expect(result.calls).toBeLessThan(100000);
  });
  it("accelerates convergent sine tails but not nondecaying waves", () => {
    const period = 2 * Math.PI;
    expect(quadrature((x) => Math.sin(x) / x, 0, Infinity, 1e-9, { period }).value).toBeCloseTo(
      Math.PI / 2,
      8,
    );
    expect(quadrature((x) => Math.sin(x) / x, -Infinity, Infinity, 1e-9, { period }).value).toBeCloseTo(
      Math.PI,
      8,
    );
    expect(() => quadrature(Math.sin, 0, Infinity, 1e-8, { period })).toThrow();
  });
  it("does not silently take a principal value or truncate a divergent integral", () => {
    expect(() => quadrature((x) => 1 / x, -1, 1)).toThrow();
    expect(() => quadrature((x) => 1 / (x - 0.3), 0, 1)).toThrow();
    expect(() => quadrature((x) => 1 / (1 + x), 0, Infinity)).toThrow();
    expect(() => quadrature((x) => x / (x * x + 1), -Infinity, Infinity)).toThrow();
    expect(() => quadrature(() => 1, 0, Infinity)).toThrow();
    expect(() => quadrature((x) => Math.sqrt(x), -1, 0)).toThrow();
    expect(() => quadrature(Math.sin, 0, Infinity)).toThrow();
    expect(() => quadrature((x) => x, Infinity, Infinity)).toThrow();
    expect(() => quadrature((x) => x, 0, 1, 1e-9, { maxCalls: 10 })).toThrow();
  });
  it("uses explicit interior split points for jumps and singularities", () => {
    expect(quadrature((x) => (x > 0.3 ? 3 : 0), 0, 1, 1e-10, { points: [0.3] }).value).toBeCloseTo(
      2.1,
      9,
    );
    expect(
      quadrature((x) => 1 / Math.sqrt(Math.abs(x - 0.5)), 0, 1, 1e-9, { points: [0.5] }).value,
    ).toBeCloseTo(Math.sqrt(8), 8);
    expect(() => quadrature((x) => x, 0, 1, 1e-9, { points: [2] })).toThrow();
  });
});
