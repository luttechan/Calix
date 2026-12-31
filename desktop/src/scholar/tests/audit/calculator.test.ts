import { describe, it, expect } from "vitest";
import {
  calculate,
  convert,
  radix,
  bitValue,
  decibel,
  literal,
  renderNum,
} from "../../calculator/compute";
import { evaluateQuantity, parseQuantities, piGroups } from "../../calculator/dimensions";
const real = (x: string) => calculate(x).re;
const cm = (x: string) => calculate(x, false, true);

describe("공학계산기와 차원 해석", () => {
  it("S031 단항 부호와 제곱의 우선순위", () => {
    expect(real("−2^2+(−2)^2")).toBe(0);
  });
  it("S032 음수의 홀수근", () => {
    expect(real("root(-32,5)")).toBeCloseTo(-2, 12);
  });
  it("S033 서로 다른 표기의 암묵적 곱셈", () => {
    expect(real("2π(1+1)")).toBeCloseTo(4 * Math.PI, 10);
  });
  it("S034 아랍어 숫자와 소수점", () => {
    expect(real("١٫٢٥ × ۴")).toBe(5);
  });
  it("S035 아주 작은 양수의 보수오차함수", () => {
    expect(real("erfc(8)") / 1.1224297172982927e-29).toBeCloseTo(1, 8);
  });
  it("S036 도가 적용된 역탄젠트의 사분면", () => {
    expect(calculate("atan2(1,-1)", true).re).toBeCloseTo(135);
  });
  it("S037 좌표 원점의 방향각", () => {
    expect(() => real("atan2(0,0)")).toThrow();
  });
  it("S038 실수 모드의 0 편각", () => {
    expect(() => real("arg(0)")).toThrow();
  });
  it("S039 음의 실수의 주 제곱근", () => {
    expect(cm("sqrt(-9)")).toMatchObject({ re: 0, im: 3 });
  });
  it("S040 복소수의 극좌표 입력과 도 단위", () => {
    const z = calculate("polar(2,90)", true, true);
    expect(z.re).toBeCloseTo(0, 12);
    expect(z.im).toBeCloseTo(2);
    expect(z.phase).toBeCloseTo(90);
  });
  it("S041 복소수 리터럴의 지수 표기 재입력", () => {
    const z = { re: 3e-16, im: -4e12 };
    expect(cm(literal(z))).toMatchObject(z);
  });
  it("S042 공학 표기 반올림 후 지수 승급", () => {
    expect(renderNum({ re: 999.9999, im: 0 }, "eng", 4)).toMatch(/^1(?:\.0+)?(?:e\+?3|\s*×\s*10\^3)$/);
  });
  it("S043 8비트 음수의 부호 비트 반전", () => {
    expect(bitValue("-128", 10, 8, true, 7)).toBe("0");
  });
  it("S044 128비트 16진수 정밀도", () => {
    expect(radix("F".repeat(32), 16, 128, true).signed).toBe("-1");
  });
  it("S045 이중 부호가 붙은 정수", () => {
    expect(() => radix("+-1", 10, 8, true)).toThrow();
  });
  it("S046 진법 변환의 현지 숫자", () => {
    expect(radix("١٢", 10, 8).hex).toBe("0C");
  });
  it("S047 섭씨와 화씨의 교차점", () => {
    expect(convert("온도", "°C", "°F", -40)).toBeCloseTo(-40, 10);
  });
  it("S048 온도 차와 절대 온도 구분", () => {
    expect(convert("온도 차이", "Δ°F", "Δ°C", 18)).toBeCloseTo(10);
  });
  it("S049 이진 접두사와 십진 접두사", () => {
    expect(convert("데이터", "MiB", "kB", 1)).toBeCloseTo(1048.576, 8);
  });
  it("S050 전력과 RMS 전압 변환", () => {
    const x = decibel(0, "dBm", 600);
    expect(x.V).toBeCloseTo(Math.sqrt(0.6), 10);
    expect(x.dBu).toBeCloseTo(0, 10);
  });
  it("S051 표현 범위가 작은 저항과 전력", () => {
    const r = decibel(1e-200, "W", 1e-200);
    expect(r.V / 1e-200).toBeCloseTo(1);
    expect(r.dBV).toBeCloseTo(-4000);
  });
  it("S052 차원이 다른 물리량 덧셈", () => {
    expect(() => evaluateQuantity("d+t", parseQuantities("d=2 m;t=3 s"), "")).toThrow();
  });
  it("S053 유도 단위로 결과 변환", () => {
    expect(evaluateQuantity("m*a", parseQuantities("m=500 g;a=2 m/s^2"), "N").value).toBeCloseTo(1);
  });
  it("S054 표준불확도와 접두사의 동시 변환", () => {
    expect(parseQuantities("l=30±1 mm")[0]).toMatchObject({ number: 0.03, u: 0.001 });
  });
  it("S055 무차원군의 독립성", () => {
    const groups = piGroups(parseQuantities("v=2 m/s;l=6 m;t=3 s"));
    expect(groups.rank).toBe(2);
    expect(groups.sets).toHaveLength(1);
  });
});
