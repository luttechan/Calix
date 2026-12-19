import { it, expect } from "vitest";
import { simulate, controls } from "../engineering/state";
it("handles a singular state matrix and exact ZOH double integrator", () => {
  const r = simulate(controls[2]);
  expect(r.stability).toBe("경계 근처");
  expect(r.reachable.rank).toBe(2);
  expect(r.observable.rank).toBe(2);
  for (const p of r.trace) {
    expect(p.x[0]).toBeCloseTo(0.5 * p.t * p.t, 9);
    expect(p.x[1]).toBeCloseTo(p.t, 9);
  }
  expect(simulate(controls[2], true).stability).toBe("점근 안정");
});
it("distinguishes discrete unstable and hidden states, K, D and initial values", () => {
  const f = {
    ...controls[3],
    a: "1.1 0; 0 .1",
    b: "1;0",
    c: "1 0",
    d: ".4",
    u: "1",
    k: ".4 0",
  };
  const r = simulate(f);
  expect(r.reachable.rank).toBe(1);
  expect(r.observable.rank).toBe(1);
  expect(r.stability).toBe("불안정");
  const q = simulate(f, true);
  expect(q.trace[0].y[0]).toBeCloseTo(1.24);
  expect(q.trace[1].x[0]).toBeCloseTo(1.7);
  expect(q.stability).toBe("점근 안정");
  expect(() => simulate({ ...f, b: "1" })).toThrow();
});
