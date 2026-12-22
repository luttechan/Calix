import { describe, it, expect } from "vitest";
import { cycle, flight, slits, oscillation } from "../physics/mechanics";
import { gridCheck, hbar2Over2me, stationary } from "../physics/quantum";
import { variables, uncertainty } from "../physics/measurement";
import { addAll } from "../math/numeric";
const initial = {
  speed: 18,
  angle: 46,
  start: 1.8,
  g: 9.80665,
  mass: 0.057,
  area: 0.0035,
  drag: 0.47,
  density: 1.225,
  wind: 0,
  step: 0.005,
};
describe("물리 모형", () => {
  it("진공 운동은 해석해와 일치하고 저항이 있으면 사거리가 감소한다", () => {
    const r = flight({ ...initial, drag: 0 }),
      s = flight(initial);
    expect(r.end.v[0]).toBeCloseTo(r.range, 9);
    expect(r.end.t).toBeCloseTo(r.duration, 10);
    expect(r.top.v[3]).toBeCloseTo(0, 10);
    expect(s.end.v[0]).toBeLessThan(r.end.v[0]);
    expect(s.end.v[1]).toBe(0);
    expect(() => flight({ ...initial, start: 0, angle: -20 })).toThrow();
  });
  it("한 주기 후 에너지와 변위 보존, 무감쇠 공진은 유한 진폭을 보고하지 않는다", () => {
    const r = oscillation({
      mass: 1,
      k: 4,
      b: 0,
      drive: 0,
      freq: 0,
      x0: 1,
      v0: 0,
      duration: Math.PI,
      steps: 600,
    });
    expect(r.data.at(-1)?.E).toBeCloseTo(2, 8);
    expect(r.data.at(-1)?.x).toBeCloseTo(1, 8);
    expect(
      oscillation({
        mass: 1,
        k: 4,
        b: 0,
        drive: 1,
        freq: 1 / Math.PI,
        x0: 0,
        v0: 0,
        duration: 1,
        steps: 600,
      }).response,
    ).toBeNull();
  });
  it("슬릿 간섭과 회절의 중심은 1이고 대칭이다", () => {
    const r = slits({
      lambda: 550e-9,
      width: 20e-6,
      spacing: 0.00012,
      L: 1.4,
      bound: 0.03,
      count: 4,
    });
    expect(r.data[(r.data.length - 1) / 2].intensity).toBeCloseTo(1);
    expect(r.data[5].intensity).toBeCloseTo(r.data.at(-6)!.intensity, 10);
    expect(Math.sin(Math.atan(r.firstNull! / 1.4))).toBeCloseTo(
      550e-9 / 20e-6,
      11,
    );
  });
  it("카르노와 오토의 열효율, 순환 에너지 수지에 맞는다", () => {
    const base = {
      n: 2,
      gamma: 1.4,
      Tc: 300,
      Th: 1400,
      ratio: 7.4,
      volume: 0.01,
    };
    for (const kind of ["otto", "carnot"] as const) {
      const q = cycle({ ...base, kind });
      expect(q.efficiency).toBeCloseTo(
        kind === "otto" ? 1 - 7.4 ** -0.4 : 1 - 300 / 1400,
        11,
      );
      expect(Math.abs(q.closure)).toBeLessThan(1e-9);
      expect(q.legs[3].points.at(-1)!.s).toBeCloseTo(0, 10);
    }
  });
  it("무한 우물의 에너지 수렴 차수, 직교와 규격화를 확인한다", () => {
    const r = gridCheck({
      left: 0,
      right: 1,
      count: 5,
      mass: 1,
      parts: 400,
      potential: () => 0,
    });
    for (const [j, t] of r.states.entries()) {
      const exact = hbar2Over2me * ((j + 1) * Math.PI) ** 2;
      expect((t.energy - exact) / exact).toBeGreaterThan(-0.00014);
      expect(t.energy).toBeLessThan(exact);
      expect(t.energy + r.variations[j] / 3).toBeCloseTo(exact, 5);
      expect(t.center).toBeCloseTo(0.5, 8);
      expect(addAll(t.density) * r.h).toBeCloseTo(1, 11);
      for (const prev of r.states.slice(0, j))
        expect(addAll(t.psi.map((p, k) => p * prev.psi[k])) * r.h).toBeCloseTo(
          0,
          11,
        );
    }
  });
  it("조화 퍼텐셜의 바닥상태와 에너지 간격", () => {
    const r = stationary({
      left: -4,
      right: 4,
      count: 3,
      mass: 1,
      parts: 960,
      potential: (x) => 0.5 * x * x,
    });
    for (let i = 0; i < 3; i++)
      expect(r.states[i].energy).toBeCloseTo(
        (i + 0.5) * Math.sqrt(2 * hbar2Over2me),
        4,
      );
  });
  it("상관에 따른 증감과 특이 상관행렬을 처리한다", () => {
    const v = variables("a 10 1\nb 20 1");
    expect(uncertainty("a+b", v, "", 2).uc).toBeCloseTo(Math.SQRT2, 10);
    expect(uncertainty("a+b", v, "1 .5;.5 1", 2).uc).toBeCloseTo(
      Math.sqrt(3),
      10,
    );
    expect(uncertainty("a-b", v, "1 1;1 1", 2, 1000).mc?.u).toBeLessThan(1e-7);
    expect(() => uncertainty("a+b", v, "1 2;2 1", 2)).toThrow();
    expect(() =>
      uncertainty(
        "a+b",
        variables("a 1 1\nb 1 1\nc 4 2"),
        "1 -.8 -.8;-.8 1 -.8;-.8 -.8 1",
        2,
      ),
    ).toThrow();
  });
  it("불확도 예산과 몬테카를로 추정을 비교한다", () => {
    const r = uncertainty(
      "v/i",
      variables("v 10 .1\ni 2 .02"),
      "",
      2,
      10000,
      500,
    );
    expect(r.y).toBe(5);
    expect(r.uc).toBeCloseTo(Math.sqrt(0.005), 12);
    expect(r.mc?.u).toBeCloseTo(r.uc, 2);
  });
});
