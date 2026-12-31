import { it, expect } from "vitest";
import { evaluateSheet } from "../math/scienceJob";
import { defaultBounds } from "../math/notebook";
import { inX, integralInput } from "../math/functionInput";
import { expression } from "../math/expressions";
const args = { a: "1", b: "2" };
it.each([
  ["-1", "1", "f(x)-g(x)", 0, 1],
  ["1", "-1", "abs(f(x)-g(x))", -1, 1],
  ["1", "0", "g(x)-f(x)", 0.5, 0.5],
  ["0", "1", "g(x)-f(x)", -0.5, 0.5],
] as const)(
  "separates the signed integral from geometry %s to %s, %s",
  (l, r, expr, signed, expected) => {
    const d = evaluateSheet("x", { ...defaultBounds, l, r }, args, { g: "0", expr });
    expect(d.value.ok && d.value.value.value).toBeCloseTo(signed, 10);
    expect(d.area).toBeCloseTo(expected, 10);
  },
);
it("does not mislabel the integral of a composition as the area between drawn components", () => {
  const d = evaluateSheet("x^2", defaultBounds, args, { g: "exp(x)", expr: "f(g(x))-g(x)" });
  expect(d.area).toBeUndefined();
});
it("keeps a conditionally convergent integral when there is no finite geometric area", () => {
  const d = evaluateSheet("sin(x)/x", { ...defaultBounds, r: "inf" }, args, {
    g: "0",
    expr: "f(x)-g(x)",
  });
  expect(d.value.ok && d.value.value.value).toBeCloseTo(Math.PI / 2, 8);
  expect(d.area).toBeUndefined();
});
it.each(["int(2t,t,0,1)", "int(t+t,t,0,1)", "int(2sqrt(t^2),t,0,1)"])(
  "does not rename parts of function names in %s",
  (raw) => {
    expect(expression(inX(integralInput(raw)!))({ x: 2 })).toBeCloseTo(4);
  },
);
it.each(["(1-x)^(-1)", "1/(x-1)^2", "1/(1-x)^(1.1)"])(
  "rejects nonintegrable right endpoints in %s",
  (raw) => {
    const d = evaluateSheet(raw, { ...defaultBounds, r: "1" }, args);
    expect(d.value.ok).toBe(false);
  },
);
