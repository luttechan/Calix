import { describe, it, expect } from "vitest";
import { beam, darcy, pipe, stress, seriesRLC } from "../engineering/loads";
import { control, locus } from "../engineering/lti";
import {
  measured,
  inputTable,
  generate,
  analyseSignal,
  envelope,
} from "../engineering/analysis";

describe("공학 해석", () => {
  const base = {
    length: 3,
    E: 2e11,
    I: 9e-6,
    c: 0.04,
    force: 4200,
    uniform: 0,
    location: 1.5,
  };
  it("단순 지지 중앙 집중하중과 분포하중의 처짐", () => {
    const r = beam({ ...base, support: "simple" });
    expect(r.deflection.y).toBeCloseTo(
      (-4200 * 27) / (48 * base.E * base.I),
      12,
    );
    expect(r.A).toBe(2100);
    expect(r.B).toBe(2100);
    expect(r.momentPeak.M).toBeCloseTo(3150);
    const s = beam({ ...base, force: 0, uniform: 800, support: "simple" });
    expect(s.deflection.y).toBeCloseTo(
      (-5 * 800 * 3 ** 4) / (384 * base.E * base.I),
      12,
    );
  });
  it("외팔보 끝 하중의 처짐과 하중 평형", () => {
    const r = beam({ ...base, support: "cantilever", location: 3 });
    expect(r.deflection.y).toBeCloseTo(
      (-4200 * 27) / (3 * base.E * base.I),
      12,
    );
    expect(r.moment).toBe(12600);
    expect(r.closure).toBe(0);
  });
  it("주축과 미제스 등가응력", () => {
    const r = stress({ sx: 20, sy: 20, txy: 15, theta: 45 });
    expect(r.first).toBe(35);
    expect(r.second).toBe(5);
    expect(r.tau).toBeCloseTo(0);
    expect(r.tx).toBe(35);
    expect(r.max3).toBe(17.5);
    expect(r.mises ** 2).toBeCloseTo(20 ** 2 + 3 * 15 ** 2);
  });
  it("레이놀즈수와 천이 구간", () => {
    expect(darcy(2000, 0.02).f).toBeCloseTo(0.032);
    expect(darcy(3000, 0.02).f).toBeNull();
    expect(darcy(1e5, 0.0002).f).toBeCloseTo(0.01900543522, 8);
    const s = pipe({
      length: 12,
      diameter: 0.04,
      roughness: 0,
      flow: ((Math.PI * 0.04 ** 2) / 4) * 0.02,
      rho: 1000,
      mu: 0.001,
      minor: 0,
      lift: 0,
      eff: 0.9,
    });
    expect(s.point.pressure).toBeCloseTo(
      (32 * 0.001 * 12 * 0.02) / 0.04 ** 2,
      11,
    );
  });
  it("RLC 공진에서의 위상, 반전력 대역폭과 전력", () => {
    const L = 0.1,
      C = 1e-6,
      R = 25,
      f = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const r = seriesRLC({ R, L, C, f, volts: 10 });
    expect(r.point.phase).toBeCloseTo(0, 9);
    expect(r.high - r.low).toBeCloseTo(R / (2 * Math.PI * L), 10);
    expect(r.point.P).toBeCloseTo(4, 10);
    expect(seriesRLC({ R, L, C, f: r.low, volts: 10 }).point.P).toBeCloseTo(
      2,
      10,
    );
  });
  const plan = {
    lo: 0.001,
    hi: 100,
    duration: 10,
    points: 600,
    gain: 1,
    closed: false,
  };
  it("1차 시스템의 단위 계단, 직달항, 음의 피드백", () => {
    const a = control([1], [1, 1], plan);
    expect(a.step[60][1]).toBeCloseTo(1 - Math.exp(-1), 11);
    expect(a.dc).toBe(1);
    const b = control([1, 2], [1, 1], plan);
    expect(b.step[0][1]).toBe(1);
    expect(b.step.at(-1)![1]).toBeCloseTo(2 - Math.exp(-10), 10);
    const c = control([2], [1, 0], { ...plan, closed: true });
    expect(c.dc).toBe(1);
    expect(c.step[60][1]).toBeCloseTo(1 - Math.exp(-2), 11);
    expect(c.margin.phase[0].deg).toBeCloseTo(90);
    expect(locus([1], [1, 1], 3).at(-1)?.re).toBeCloseTo(-4);
  });
  it("허수축 근접과 우반평면 극점, 여유", () => {
    expect(control([1], [1, 0, 4], plan).stable).toBe("허수축 근접");
    expect(control([1], [1, -1], plan).stable).toBe("불안정");
    const a = control([1], [1, 3, 2, 0], plan);
    expect(a.margin.gain[0].w).toBeCloseTo(Math.SQRT2, 8);
    expect(a.margin.gain[0].db).toBeCloseTo(20 * Math.log10(6), 8);
    expect(() => control([1, 1, 1], [1, 1], plan)).toThrow();
  });
  it("시각 열에서 주파수를 추출하며 비균일 표본을 거부한다", () => {
    const csv = inputTable("t,y\n0,1\n1,2\n2,3\n3,4", true);
    expect(measured(csv, 1, 0, 0, 0.001).fs).toBe(1000);
    csv.r[3][0] = "3.1";
    expect(() => measured(csv, 1, 0, 0, 0.001)).toThrow();
  });
  it("FFT와 Welch, 구간 최댓값 보존", () => {
    const x = analyseSignal(
      generate(1024, 2048, 50, 200, 0.25, 0, 1),
      "hann",
      true,
      1,
      512,
      50,
    );
    expect(x.peak.freq).toBe(50);
    expect(x.peak.amplitude).toBeCloseTo(1, 10);
    expect(x.main.bins[400].amplitude).toBeCloseTo(0.25, 10);
    expect(x.smooth?.count).toBe(7);
    expect(
      envelope(
        Array.from({ length: 5103 }, (_, i) => [i, i === 2555 ? 810 : -1]),
      ),
    ).toContainEqual([2555, 810]);
  });
});
