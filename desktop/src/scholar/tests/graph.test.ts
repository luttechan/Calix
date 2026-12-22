import { expect, test, describe } from "vitest";
import { parse, compile, derive, fn1 } from "../math/expressions";
import { roots, integrate, slope, rk4, engineering } from "../math/numeric";
import { scalar, pairs } from "../math/input";
import { surface, curve, parametric, contour } from "../graph/curves";
describe("수식 입력과 수치 근사", () => {
  test.each([
    ["-2^2", -4],
    ["2^3^2", 512],
    ["sin(π/6)", 0.5],
    ["3!-5%", 5.95],
    ["10^-3", 0.001],
    ["ncr(12,4)", 495],
    ["ln(e)+log(100)", 3],
    ["root(-27,3)", -3],
    ["log(81,3)", 4],
    ["2(3+5)", 16],
  ])("%s", (str, n) =>
    expect(scalar(str as string)).toBeCloseTo(n as number, 12),
  );
  test("허용된 수식만 해석", () => {
    for (const s of [
      "fetch(1)",
      "new Function()",
      "3.x",
      "a=2",
      "constructor",
      "2 4",
      "sin x",
      "1/0",
      "2^10000",
      "(x",
      "log(-1)",
    ])
      expect(() => scalar(s)).toThrow();
    expect(fn1("sin(bx) + 2a x", { a: 3, b: 2 }, true)(45)).toBeCloseTo(
      271,
      11,
    );
    expect(compile(derive(parse("sin(x)exp(x)")))({ x: 1 })).toBeCloseTo(
      (Math.sin(1) + Math.cos(1)) * Math.E,
      9,
    );
  });
  test("과학 표기와 입력 자료", () => {
    expect(engineering(12345)).toBe("12.345e3");
    expect(pairs("time,voltage\n0,1\n1,4")).toEqual([
      [0, 1],
      [1, 4],
    ]);
    expect(() => pairs("1,2\n2,x")).toThrow();
  });
  test("근, 불연속, 접점", () => {
    const r = roots(fn1("(x-.33333)^2*(x+1)"), -2, 2);
    expect(r.length).toBe(2);
    expect(r[1]).toBeCloseTo(0.33333, 8);
    expect(roots(fn1("tan(x)"), -2, 2)).toEqual([0]);
    expect(roots(fn1("1/(x-.23)"), -2, 2)).toEqual([]);
    expect(() => slope(Math.abs, 0)).toThrow();
    expect(slope(Math.sin, Math.PI)).toBeCloseTo(-1, 9);
  });
  test("정적분", () => {
    expect(integrate(Math.sin, 0, Math.PI).value).toBeCloseTo(2, 9);
    expect(integrate((x) => Math.exp(-x * x), -8, 8).value).toBeCloseTo(
      Math.sqrt(Math.PI),
      8,
    );
    expect(() => integrate((x) => 1 / x, -1, 1)).toThrow();
  });
  test("초기값 문제", () => {
    const r = rk4((_t, [x, y]) => [y, -x], 0, [1, 0], 2 * Math.PI, 500);
    expect(r.at(-1)!.v[0]).toBeCloseTo(1, 9);
    expect(r.at(-1)!.v[1]).toBeCloseTo(0, 8);
  });
});
describe("함수 그래프", () => {
  test("점근선이 이어지지 않는다", () => {
    const line = curve((x) => 1 / (x - 0.023), [-1, 1], 125);
    expect(line.some((p) => isNaN(p[1]))).toBe(true);
    expect(
      curve((x) => x ** 3, [-1, 1], 125).every((p) => isFinite(p[1])),
    ).toBe(true);
  });
  test("음함수 원과 극점", () => {
    const z = contour("x^2+y^2", [-2, 2], [-2, 2], 91, 1);
    expect(z.segments.length).toBeGreaterThan(158);
    for (const [x, y] of z.segments) expect(x * x + y * y).toBeCloseTo(1, 6);
    expect(() => contour("1/(x-.23)", [-2, 2], [-2, 2], 61)).toThrow();
  });
  test("곡면과 매개곡선", () => {
    expect(surface("sinc(2sqrt(x^2+y^2))", [-5, 5], [-5, 5], 49).hi).toBe(1);
    expect(
      parametric("2cos(3t)", "", [0, 2 * Math.PI], 13, true)[4].x,
    ).toBeCloseTo(-1, 10);
  });
});
