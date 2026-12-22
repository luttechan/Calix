import { expect, it } from "vitest";
import {
  parseUnit,
  parseQuantities,
  piGroups,
  evaluateQuantity,
} from "../calculator/dimensions";
function eq(a: string, b: string, ratio = 1) {
  const u = parseUnit(a),
    v = parseUnit(b);
  expect(u.d).toEqual(v.d);
  expect(u.number / v.number / ratio).toBeCloseTo(1, 12);
}
it("uses composite SI units and case-sensitive prefixes", () => {
  eq("1/s", "Hz");
  eq("J/C", "V");
  eq("N/(m^2)", "Pa");
  eq("kg*m/s²", "N");
  eq("g/cm³", "kg/m^3", 1000);
  eq("kg m^2 / (s^3 A^2)", "Ω");
  eq("mW", "MW", 1e-9);
  eq("mPa s", "Pa s", 1e-3);
  eq("V/µm", "N/C", 1e6);
  eq("kWh", "J", 3.6e6);
  expect(() => parseUnit("m//s")).toThrow();
  expect(() => parseUnit("MCa")).toThrow();
  expect(() => parseUnit("°C")).toThrow();
});
it("checks dimensions in formulas including physical constants and exponents", () => {
  expect(
    evaluateQuantity(".5*m*v^2", parseQuantities("m=1500 g;v=72 km/h"), "J")
      .value,
  ).toBeCloseTo(300);
  expect(
    evaluateQuantity("2*pi*sqrt(l/g0)", parseQuantities("l=9.80665 m"), "s")
      .value,
  ).toBeCloseTo(2 * Math.PI);
  expect(
    evaluateQuantity("hp*c0/l", parseQuantities("l=500 nm"), "eV").value,
  ).toBeCloseTo(2.47968397, 7);
  expect(() =>
    evaluateQuantity("l+t", parseQuantities("l=1 m;t=2 s"), ""),
  ).toThrow();
  expect(() =>
    evaluateQuantity("sin(m)", parseQuantities("m=1 kg"), ""),
  ).toThrow();
  expect(() =>
    evaluateQuantity("l^n", parseQuantities("l=1 m;n=2 1"), ""),
  ).toThrow();
});
it("constructs independent Buckingham dimensionless groups", () => {
  const v = parseQuantities("rho=1000 kg/m³;v=2 m/s;d=25 mm;mu=1 mPa s");
  const p = piGroups(v);
  expect(p.rank).toBe(3);
  expect(p.sets).toHaveLength(1);
  expect(p.sets[0].value).toBeCloseTo(1 / 50000, 10);
  expect(piGroups(parseQuantities("x=1 1;y=1 1;z=1 1")).sets).toHaveLength(3);
});
