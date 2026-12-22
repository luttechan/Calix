import { expect, it } from "vitest";
import { curveFit } from "../graph/fit";
// NIST StRD Misra1a, https://www.itl.nist.gov/div898/strd/nls/data/LINKS/DATA/Misra1a.dat
const data = [
  [77.6, 10.07],
  [114.9, 14.73],
  [141.1, 17.94],
  [190.8, 23.93],
  [239.9, 29.61],
  [289, 35.18],
  [332.8, 40.02],
  [378.4, 44.82],
  [434.8, 50.76],
  [477.3, 55.05],
  [536.8, 61.01],
  [593.1, 66.4],
  [689.1, 75.47],
  [760, 81.78],
];
it("matches certified Misra1a parameters, SSE and asymptotic errors", () => {
  for (const [a, b] of [
    ["500", "0.0001"],
    ["250", "0.0005"],
  ]) {
    const r = curveFit("a*(1-exp(-b*x))", { a, b }, data.join("\n"));
    expect(r.estimates[0].value).toBeCloseTo(238.94212918, 5);
    expect(r.estimates[0].se).toBeCloseTo(2.7070075241, 5);
    expect(r.estimates[1].value).toBeCloseTo(0.00055015643181, 10);
    expect(r.estimates[1].se).toBeCloseTo(0.0000072668688436, 10);
    expect(r.sse).toBeCloseTo(0.12455138894, 9);
  }
});
it("uses absolute sigma and rejects invalid weights, rank failures and domain errors", () => {
  const r = curveFit(
    "a*x+b",
    { a: "1", b: "1" },
    "x,y,sigma\n1,5,2\n2,7,2\n3,9,2\n4,11,2",
    true,
  );
  expect(r.estimates[0].value).toBeCloseTo(2, 9);
  expect(r.estimates[0].se).toBeCloseTo(2 / Math.sqrt(5), 11);
  expect(r.estimates[1].se).toBeCloseTo(2 * Math.sqrt(1.5), 10);
  expect(() =>
    curveFit("a+b+x", { a: "1", b: "1" }, data.join("\n")),
  ).toThrow();
  expect(() => curveFit("a*x", { a: "1" }, "1,1,0\n2,3,1\n3,5,1")).toThrow();
  expect(() => curveFit("a*ln(-x)", { a: "1" }, data.join("\n"))).toThrow();
});
