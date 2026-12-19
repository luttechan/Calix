import { expect, it } from "vitest";
import { rk45 } from "../mathematics/adaptive";
const tol = { rel: 1e-9, abs: 1e-11 };
it("controls embedded error on a harmonic orbit and accepts nonuniform steps", () => {
  const u = rk45((_t, [x, v]) => [v, -4 * x], [1, 0], 0, Math.PI * 10, 4, tol);
  expect(u.end.t).toBe(Math.PI * 10);
  expect(u.rejected).toBeGreaterThan(0);
  expect(u.peakRatio).toBeLessThanOrEqual(1);
  expect(u.calls).toBe(1 + 6 * (u.rejected + u.accepted));
  for (const p of u.points) expect(p.v[0]).toBeCloseTo(Math.cos(2 * p.t), 7);
});
it("avoids steps over a terminal point at nonzero start time", () => {
  const u = rk45((t, [y]) => [-t * y], [1], -2, 2, 5, tol);
  expect(u.end.v[0]).toBeCloseTo(1, 7);
  expect(rk45(() => [0], [2], 0, 1, 10, tol).end.v[0]).toBe(2);
  expect(() => rk45(() => [NaN], [1], 0, 1, 10, tol)).toThrow();
});
