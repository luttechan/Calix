import { describe, it, expect } from "vitest";
import { fft, spectrum, welch, resampleBandlimited, parsePCM, waveFile } from "../../math/signal";
import { inputTable, measured } from "../../engineering/analysis";
import { beam, darcy, seriesRLC, stress } from "../../engineering/loads";
import { frequency, stepResponse, poles } from "../../engineering/lti";
import { simulate, controls } from "../../engineering/state";

describe("공학, 제어와 신호 처리", () => {
  it("S131 양단 지지보의 중앙 집중하중", () => {
    const r = beam({
      length: 4,
      E: 4,
      I: 2,
      c: 1,
      force: 12,
      location: 2,
      uniform: 0,
      support: "simple",
    });
    expect(r.A).toBe(6);
    expect(r.B).toBe(6);
    expect(r.deflection.y).toBeCloseTo(-2, 7);
  });
  it("S132 등분포 하중을 받는 외팔보", () => {
    const r = beam({
      length: 2,
      E: 4,
      I: 2,
      c: 1,
      force: 0,
      location: 2,
      uniform: 4,
      support: "cantilever",
    });
    expect(r.A).toBe(8);
    expect(r.deflection.y).toBeCloseTo(-1);
  });
  it("S133 관내 흐름의 천이 구간", () => {
    expect(darcy(3000, 0.001).f).toBeNull();
  });
  it("S134 난류 마찰계수의 잔차", () => {
    const u = 1 / Math.sqrt(darcy(1e5, 0.001).f!);
    expect(Math.abs(u + 2 * Math.log10(0.001 / 3.7 + (2.51 * u) / 1e5))).toBeLessThan(1e-8);
  });
  it("S135 직렬 RLC의 공진", () => {
    const r = seriesRLC({ R: 4, L: 1, C: 0.25, f: 1 / Math.PI, volts: 8 });
    expect(r.point.I).toBeCloseTo(2);
    expect(r.point.PF).toBeCloseTo(1);
    expect(r.high - r.low).toBeCloseTo(r.width, 9);
  });
  it("S136 순수 전단의 축 회전", () => {
    expect(stress({ sx: 0, sy: 0, txy: 6, theta: 45 })).toMatchObject({
      tx: expect.closeTo(6),
      ty: expect.closeTo(-6),
      tau: expect.closeTo(0),
    });
  });
  it("S137 필터 영점의 복소 응답", () => {
    const r = frequency({ num: [1, 0], den: [1, 1] }, 0);
    expect(Math.hypot(r.re, r.im)).toBe(0);
    expect(r.angle).toBeNaN();
  });
  it("S138 정규화되지 않은 전달함수", () => {
    expect(stepResponse({ num: [2], den: [2, 2] }, 200, 1).at(-1)?.[1]).toBeCloseTo(1 - Math.exp(-1), 10);
  });
  it("S139 복소 공액 극의 감쇠비", () => {
    const p = poles([1, 2, 4]);
    expect(p).toHaveLength(2);
    expect(p.every((x) => Math.abs(x.damping! - 0.5) < 1e-10)).toBe(true);
  });
  it("S140 연속 상태공간의 영차 유지", () => {
    const r = simulate({
      ...controls[0],
      a: "0",
      b: "1",
      c: "1",
      d: "0",
      init: "0",
      sample: "0.1",
      steps: "20",
      u: "1",
    });
    expect(r.Ad[0][0]).toBeCloseTo(1);
    expect(r.Bd[0][0]).toBeCloseTo(0.1);
    expect(r.trace.at(-1)?.y[0]).toBeCloseTo(2);
  });
  it("S141 FFT와 역변환", () => {
    const x = Float64Array.from([1, 0, -1, 0, 0, 4, 0, 1]),
      y = Float64Array.from([0, 1, 2, 3, 1, 0, 0, 0]);
    const old = [...x, ...y];
    fft(x, y);
    fft(x, y, true);
    expect([...x, ...y]).toEqual(old.map((v) => expect.closeTo(v, 10)));
  });
  it("S142 단측 스펙트럼의 끝점 배율", () => {
    expect(
      spectrum(
        Array.from({ length: 16 }, (_, i) => (i % 2 ? -2 : 2)),
        16,
        "rect",
      ).bins[8].amplitude,
    ).toBeCloseTo(2);
  });
  it("S143 웰치 스펙트럼의 남는 표본 수", () => {
    expect(welch(Array(23).fill(2), 10, "hann", true, 8, 4)).toMatchObject({ count: 4, tail: 3 });
  });
  it("S144 재표집의 동일한 잘못된 주파수", () => {
    expect(() => resampleBandlimited([1, 2, 3], 0, 0)).toThrow();
  });
  it("S145 WAV 음수와 양수의 정수 한계", () => {
    const r = parsePCM(waveFile([-1, 0, 1], 48000).buffer);
    expect(r?.sr).toBe(48000);
    expect(Array.from(r!.channels[0])).toEqual([-1, 0, 32767 / 32768]);
  });
  it("S146 WAV가 표기한 길이보다 짧은 파일", () => {
    expect(() => parsePCM(waveFile([0, 1, 0], 8000).slice(0, -1).buffer)).toThrow();
  });
  it("S147 시각 열 단위 환산", () => {
    const t = inputTable("t,y\n20,2\n22,1\n24,0\n26,1", true);
    const r = measured(t, 1, 0, 1, 0.001);
    expect(r.fs).toBeCloseTo(500);
    expect(r.start).toBeCloseTo(0.02);
  });
  it("S148 누락된 시각 검출", () => {
    expect(() => measured(inputTable("0,1\n1,2\n3,3\n4,0", false), 1, 0, 10, 1)).toThrow();
  });
});
