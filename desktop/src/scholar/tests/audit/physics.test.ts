import { describe, it, expect } from "vitest";
import { flight, oscillation, slits, cycle } from "../../physics/mechanics";
import { stationary, gridCheck } from "../../physics/quantum";
import { variables, uncertainty } from "../../physics/measurement";
const launch = {
  speed: 10,
  angle: 45,
  start: 0,
  g: 10,
  mass: 1,
  area: 1,
  drag: 0,
  density: 1,
  wind: 0,
  step: 0.01,
};
const osc = { mass: 1, k: 4, b: 0, drive: 0, freq: 0, x0: 1, v0: 0, duration: Math.PI, steps: 600 };
const slit = { lambda: 500e-9, width: 20e-6, spacing: 50e-6, L: 1, bound: 0.08, count: 2 };
const gas = { n: 1, gamma: 1.4, Tc: 300, Th: 1500, ratio: 8, volume: 0.01 };
const well = { left: 0, right: 1, mass: 1, count: 3, parts: 240, potential: () => 0 };

describe("물리학과 측정 불확도", () => {
  it("S149 진공 속 수평 도달거리", () => {
    const r = flight(launch);
    expect(r.end.v[0]).toBeCloseTo(10, 8);
    expect(r.top.v[1]).toBeCloseTo(2.5, 8);
  });
  it("S150 높은 곳에서 낙하", () => {
    const r = flight({ ...launch, start: 20, speed: 0 });
    expect(r.end.t).toBeCloseTo(2, 8);
    expect(r.top.t).toBe(0);
  });
  it("S151 공기 저항이 있는 수직 발사", () => {
    const r = flight({ ...launch, angle: 90, drag: 1 });
    expect(r.end.v[0]).toBeCloseTo(0, 10);
    expect(r.terminal).toBeCloseTo(Math.sqrt(20));
  });
  it("S152 자유진동의 한 주기", () => {
    const r = oscillation(osc);
    expect(r.data.at(-1)?.x).toBeCloseTo(1, 8);
    expect(r.data.at(-1)?.E).toBeCloseTo(2, 8);
  });
  it("S153 외력 없이 공진 주파수 입력", () => {
    expect(oscillation({ ...osc, freq: 1 / Math.PI }).response).toBe(0);
  });
  it("S154 임계 감쇠", () => {
    expect(oscillation({ ...osc, b: 4 })).toMatchObject({ zeta: 1, wd: null, wr: null });
  });
  it("S155 슬릿의 중앙 밝기와 좌우 대칭", () => {
    const r = slits(slit).data;
    expect(r[(r.length - 1) / 2].intensity).toBeCloseTo(1, 10);
    expect(r[0].intensity).toBeCloseTo(r.at(-1)!.intensity, 12);
  });
  it("S156 단일 슬릿의 간섭 무늬", () => {
    const r = slits({ ...slit, count: 1 });
    expect(r.firstOrder).toBeNull();
    expect(r.firstNull).toBeGreaterThan(0);
  });
  it("S157 겹치는 슬릿 입력", () => {
    expect(() => slits({ ...slit, width: 2 * slit.spacing })).toThrow();
  });
  it("S158 카르노 사이클의 에너지 보존", () => {
    const r = cycle({ ...gas, kind: "carnot" });
    expect(r.efficiency).toBeCloseTo(0.8, 10);
    expect(r.closure).toBeCloseTo(0, 7);
  });
  it("S159 오토 사이클의 압축비", () => {
    expect(cycle({ ...gas, kind: "otto" }).efficiency).toBeCloseTo(1 - 8 ** -0.4, 10);
  });
  it("S160 파동함수의 경계와 정규화", () => {
    const r = stationary(well);
    for (const s of r.states) {
      expect(s.psi[0]).toBe(0);
      expect(s.psi.at(-1)).toBe(0);
      expect(s.density.reduce((a, b) => a + b, 0) * r.h).toBeCloseTo(1, 8);
    }
  });
  it("S161 퍼텐셜의 기준 이동", () => {
    const a = stationary(well).states[0],
      b = stationary({ ...well, potential: () => 2 }).states[0];
    expect(b.energy - a.energy).toBeCloseTo(2, 7);
    expect(b.center).toBeCloseTo(a.center, 8);
  });
  it("S162 격자 세분화에 따른 에너지 수렴", () => {
    const a = gridCheck(well),
      b = gridCheck({ ...well, parts: 480 });
    expect(a.variations[0] / b.variations[0]).toBeCloseTo(4, 2);
  });
  it("S163 완전 상관 오차의 상쇄", () => {
    expect(uncertainty("a-b", variables("a 3 1\nb 2 1"), "1 1\n1 1", 2).uc).toBeCloseTo(0, 10);
  });
  it("S164 타당하지 않은 상관행렬", () => {
    expect(() =>
      uncertainty("a+b+c", variables("a 1 1\nb 1 1\nc 1 1"), "1 .9 .9\n.9 1 -.9\n.9 -.9 1", 2),
    ).toThrow();
  });
  it("S165 몬테카를로 오차 전파", () => {
    const r = uncertainty("2*a", variables("a 3 0.5"), "", 2, 5000, 13);
    expect(r.uc).toBeCloseTo(1);
    expect(r.U).toBeCloseTo(2);
    expect(Math.abs(r.mc!.u - 1)).toBeLessThan(0.05);
  });
  it("S166 단위가 매우 작은 독립 불확도", () => {
    const r = uncertainty("a+b", variables("a 1 3e-200\nb 1 4e-200"), "", 1);
    expect(r.uc / 1e-200).toBeCloseTo(5, 9);
  });
});
