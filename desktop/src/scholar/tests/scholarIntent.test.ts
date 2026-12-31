import { expect, it } from "vitest";
import { calculate } from "../calculator/compute";
import { calculus } from "../mathematics/methods";
import { expression } from "../math/expressions";

const parameters = { a: "1", b: "2" };
const options = { l: "0", r: "1", x: "0.5", tol: "1e-9" };

it("does not raise an implicit coefficient to the power of the last factor", () => {
  expect(expression("ax^2", ["a", "x"])({ a: 3, x: 4 })).toBe(48);
  expect(expression("(ax)^2", ["a", "x"])({ a: 3, x: 4 })).toBe(144);
});

it("computes the signed integral for a reversed or zero-length interval", () => {
  const res = calculus("x^2", { ...options, l: "1", r: "0" }, parameters);
  expect(res.value).toMatchObject({ ok: true, value: { value: expect.closeTo(-1 / 3, 9) } });
  expect(calculus("x", { ...options, l: "1" }, parameters).value).toMatchObject({
    ok: true,
    value: { value: 0 },
  });
});

it("does not discard a convergent integral because an endpoint is singular", () => {
  expect(calculus("1/sqrt(x)", options, parameters).value).toMatchObject({
    ok: true,
    value: { value: expect.closeTo(2, 8) },
  });
});

it("accepts an infinite bound in the calculus view", () => {
  expect(calculus("exp(-x)", { ...options, r: "infinite" }, parameters).value).toMatchObject({
    ok: true,
    value: { value: expect.closeTo(1, 8) },
  });
});

it("can type a complete improper integral into the scientific calculator", () => {
  expect(calculate("integral 0 to infinite exp(-x) dx").re).toBeCloseTo(1, 8);
});

it("does not confuse the derivative of a variable-base logarithm with a constant", () => {
  const answer = calculus("log(x, x+1)", { ...options, x: "1" }, parameters);
  expect(answer.analytic).toMatchObject({
    ok: true,
    value: { symbolic: { ok: true, value: expect.closeTo(1 / Math.LN2, 8) } },
  });
});
