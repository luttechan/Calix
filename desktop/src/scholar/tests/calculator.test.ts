import { test, expect, describe } from "vitest";
import {
  calculate,
  convert,
  decibel,
  radix,
  bitValue,
  units,
  literal,
} from "../calculator/compute";
describe("공학계산기", () => {
  test("허수와 극좌표, 주값", () => {
    const z = calculate("(3+4i)/(1-2i)", false, true);
    expect(z.re).toBeCloseTo(-1, 12);
    expect(z.im).toBeCloseTo(2, 12);
    expect(calculate(literal(z), false, true).im).toBe(z.im);
    expect(calculate("arg(polar(2,45))", true, true).re).toBeCloseTo(45, 11);
    expect(calculate("sqrt(-4)", false, true).im).toBeCloseTo(2, 12);
    expect(calculate("exp(i*pi)", false, true).re).toBeCloseTo(-1, 12);
    expect(calculate("ans^2", false, true, z).im).toBeCloseTo(-4, 11);
    expect(() => calculate("tan(90)", true)).toThrow();
    expect(() => calculate("1/0", false, true)).toThrow();
  });
  test("단위 변환 왕복", () => {
    expect(convert("온도", "°F", "°C", 32)).toBeCloseTo(0, 10);
    expect(convert("온도", "°C", "K", 100)).toBeCloseTo(373.15, 9);
    expect(() => convert("온도", "°C", "K", -274)).toThrow();
    expect(convert("압력과 응력", "psi", "Pa", 1)).toBeCloseTo(
      6894.757293168,
      8,
    );
    for (const [label, group] of Object.entries(units)) {
      const [base, ...others] = Object.keys(group);
      for (const u of others)
        expect(
          convert(label, u, base, convert(label, base, u, 1.23)),
        ).toBeCloseTo(1.23, 9);
    }
  });
  test("전력 0dBm", () => {
    expect(decibel(0, "dBm", 50).V).toBeCloseTo(Math.sqrt(0.05), 12);
    expect(decibel(1, "V", 50).dBm).toBeCloseTo(13.01029995664, 10);
  });
  test("2의 보수와 128비트 정수", () => {
    expect(radix("ff", 16, 8).signed).toBe("-1");
    expect(radix("-128", 10, 8, true).bin).toBe("10000000");
    expect(() => radix("ff", 10, 8)).toThrow();
    expect(() => radix("256", 10, 8)).toThrow();
    expect(bitValue("0", 10, 128, true, 127)).toBe(String(-(2n ** 127n)));
  });
});
