import { describe, it, expect } from "vitest";
import { curve, parametric, surface, contour } from "../../graph/curves";
import { lineFit, relations, verticalValue, horizontalValue } from "../../graph/relation";
import { geometry, projection } from "../../graph/geometry";
import { homeBounds, zoomAt, newRow, newSheet, cellsOf, stepped } from "../../graph/sheetData";
import { fromCalculator, animateValue } from "../../graph/editGraph";
import { observations, curveFit } from "../../graph/fit";
const view = { box: homeBounds, w: 900, h: 540 };
const rows = (...lines: string[]) => lines.map((line, i) => newRow("expression", line, i));

describe("그래프와 곡선 맞춤", () => {
  it("S056 가로 확대 시 기준점 고정", () => {
    const pt: [number, number] = [2, -3];
    const box = zoomAt(homeBounds, pt, 0.5, "x");
    expect(projection({ ...view, box }).screen(pt)).toEqual(projection(view).screen(pt));
    expect(box.top).toBe(homeBounds.top);
  });
  it("S057 옮긴 뒤 화면 좌표 역변환", () => {
    const p = projection(view);
    const [x, y] = p.screen(p.world([37, 98]));
    expect(x).toBeCloseTo(37);
    expect(y).toBeCloseTo(98);
  });
  it("S058 변수와 함수 선언 순서", () => {
    const [g] = relations(rows("g(x)=f(x)+a", "f(x)=x^2", "a=2"));
    expect(verticalValue(g.paths[0], 3)).toBe(11);
  });
  it("S059 열린 구간과 닫힌 구간", () => {
    const p = relations(rows("y=x^2{0<x<=2}"))[0].paths[0];
    expect(verticalValue(p, 0)).toBeNaN();
    expect(verticalValue(p, 2)).toBe(4);
  });
  it("S060 세로선의 가로 교점", () => {
    const p = relations(rows("x=2"))[0].paths[0];
    expect(horizontalValue(p, -4)).toBe(2);
  });
  it("S061 도 단위의 삼각함수 그래프", () => {
    const [r] = relations(rows("2sin(x)"), true);
    expect(verticalValue(r.paths[0], 30)).toBeCloseTo(1);
  });
  it("S062 순환 참조의 영향 범위", () => {
    const r = relations(rows("f(x)=g(x)", "g(x)=f(x)", "y=x+2"));
    expect(r[0].error).toBeTruthy();
    expect(r[1].error).toBeTruthy();
    expect(verticalValue(r[2].paths[0], 3)).toBe(5);
  });
  it("S063 짝수차로 만나는 교점", () => {
    const items = rows("y=x^2", "y=0");
    const f = geometry({ items, view, active: items[0].id, degrees: false, low: false, poi: true });
    expect(f.marks.filter((m) => m.kind === "교점" && Math.hypot(...m.p) < 1e-5)).toHaveLength(1);
  });
  it("S064 수직 점근선 연결 방지", () => {
    const pts = curve((x) => 1 / (x - 0.123), [-1, 1], 87);
    expect(pts.some((p) => !Number.isFinite(p[1]))).toBe(true);
  });
  it("S065 극을 등고선으로 연결하지 않기", () => {
    expect(() => contour("1/(x-0.2)", [-1, 1], [-1, 1], 30)).toThrow();
  });
  it("S066 극좌표 음의 반지름", () => {
    const p = parametric("-2", "", [0, Math.PI], 21, true)[0];
    expect(p.x).toBe(-2);
    expect(p.y).toBeCloseTo(0);
  });
  it("S067 경계가 있는 곡면", () => {
    expect(surface("sqrt(x-y)", [-1, 1], [-1, 1], 11).count).toBe(66);
  });
  it("S068 표의 빈 셀 보존", () => {
    expect(cellsOf("\t2\r\n4\t")).toEqual([
      ["", "2"],
      ["4", ""],
    ]);
  });
  it("S069 아랍어 구분자를 포함한 좌표", () => {
    expect(cellsOf("١،٢")).toEqual([["١", "٢"]]);
  });
  it("S070 슬라이더의 비정수 간격", () => {
    expect(stepped({ min: -1, max: 1, step: 0.3 }, 1)).toBeCloseTo(0.8, 10);
  });
  it("S071 슬라이더 재생 직후의 최댓값", () => {
    expect(animateValue({ name: "a", value: 10, scale: { min: 0, max: 10, step: 0 } }, 0, 1, false)).toBe(
      10,
    );
  });
  it("S072 공학계산기 식을 기존 식 옆에 추가", () => {
    const s = fromCalculator(newSheet(), "x", false);
    const t = fromCalculator(s, "x^2", false);
    expect(s.items).toHaveLength(1);
    expect(t.items.map((r) => r.text)).toEqual(["x", "x^2"]);
  });
  it("S073 회귀 직선의 큰 x좌표", () => {
    const r = lineFit([
      [1e12, 1],
      [1e12 + 1, 3],
      [1e12 + 2, 5],
    ]);
    expect(r.m).toBeCloseTo(2, 8);
    expect(r.b).toBeCloseTo(1 - 2e12, 2);
  });
  it("S074 머리글 없는 아랍어 관측 자료", () => {
    expect(observations("١,٣\n٢,٥\n٣,٧").data).toHaveLength(3);
  });
  it("S075 비선형 곡선 맞춤과 가중치", () => {
    const csv = Array.from({ length: 6 }, (_, i) => [i, 2 * Math.exp(i / 2), 0.1].join(",")).join("\n");
    const r = curveFit("a*exp(b*x)", { a: "1", b: "0.3" }, csv, true);
    expect(r.absoluteSigma).toBe(true);
    expect(r.estimates[0].value).toBeCloseTo(2, 6);
    expect(r.estimates[1].value).toBeCloseTo(0.5, 6);
  });
});
