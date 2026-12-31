import { expect, it } from "vitest";
import { scientific } from "../math/scientific";

function check(source: string, expected: number, tolerance = 1e-8) {
  const result = scientific(source);
  expect(Number.isFinite(result.value), source).toBe(true);
  const relative = Math.abs(result.value - expected) / (Math.abs(expected) || 1);
  expect(relative, source).toBeLessThan(tolerance);
}

it("checks Laplace moments for several decay scales and both orientations", () => {
  for (const rate of [0.001, 0.5, 1, 1.7, 10, 1000]) {
    let coefficient = 1;
    for (let n = 0; n < 6; n++) {
      if (n) coefficient *= n;
      const expected = coefficient / rate ** (n + 1);
      const expr = "x^" + n + "*exp(-" + rate + "*x)";
      check("int(" + expr + ",0,infinity)", expected);
      check("int(" + expr + ",infinity,0)", -expected);
    }
  }
});
it("keeps the area of a translated and rescaled Gaussian", () => {
  for (const center of [-82, -3, 0, 0.49, 64, 190]) {
    for (const width of [0.008, 0.1, 1, 7]) {
      check("int(exp(-((x-(" + center + "))/" + width + ")^2),-inf,inf)", Math.sqrt(Math.PI) * width);
    }
  }
});
it("integrates reciprocal powers including slowly converging tails", () => {
  for (const p of [1.2, 1.25, 1.5, 2, 2.5, 4, 8, 16]) {
    for (const a of [0, 1, 2, 5]) {
      check("int((1+x)^(-" + p + ")," + a + ",inf)", (1 + a) ** (1 - p) / (p - 1));
    }
  }
});
it("handles weak singularities with the same accuracy at both endpoints", () => {
  for (const p of [0.125, 0.2, 0.25, 0.4, 0.5, 0.6, 2 / 3, 0.75]) {
    for (const body of ["x", "(1-x)"]) check("int(" + body + "^(-" + p + "),0,1)", 1 / (1 - p));
  }
});
it("matches elementary signed polynomial areas after function substitution", () => {
  for (let n = 1; n <= 8; n++) {
    for (const t of [0.25, 0.625, 1, 1.75, 2]) {
      check("f(x)=x^" + n + ";g(x)=2x;int(f(x)-g(x),0," + t + ")", t ** (n + 1) / (n + 1) - t * t);
    }
  }
});
it("checks finite and infinite Cauchy integrals at different scales", () => {
  for (const width of [0.01, 0.3, 1, 1.2, 10, 100]) {
    const f = "1/(1+(x/" + width + ")^2)";
    check("int(" + f + ",-inf,inf)", width * Math.PI);
    check("int(" + f + ",-1,1)", 2 * width * Math.atan(1 / width));
  }
});
it("matches triangular integration of mixed monomials", () => {
  for (let p = 0; p < 4; p++)
    for (let q = 0; q < 4; q++) {
      check("int2(x^" + p + "*y^" + q + ",0,1,0,x)", 1 / ((q + 1) * (q + p + 2)));
    }
});
