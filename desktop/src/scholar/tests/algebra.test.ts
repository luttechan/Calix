import { test, expect, describe } from "vitest";
import { analyseMatrix, matrixOp, eigen } from "../math/algebra";
import { fourier, taylor, minimize, solveSystem } from "../mathematics/methods";
describe("선형대수", () => {
  test("과결정 최소제곱", () => {
    const r = analyseMatrix(
      [
        [1, 0],
        [1, 1],
        [1, 2],
        [1, 3],
      ],
      [[2], [3], [4], [5]],
    );
    expect(r.rank).toBe(2);
    expect(r.solution[0][0]).toBeCloseTo(2, 12);
    expect(r.solution[1][0]).toBeCloseTo(1, 12);
    expect(r.error[0]).toBeLessThan(1e-12);
  });
  test("미결정 최소노름", () => {
    const r = analyseMatrix(
      [
        [1, 0, 1],
        [0, 1, 1],
      ],
      [[2], [1]],
    );
    expect(r.solution.flat()[0]).toBeCloseTo(1, 12);
    expect(r.solution.flat()[1]).toBeCloseTo(0, 12);
    expect(r.solution.flat()[2]).toBeCloseTo(1, 12);
    expect(r.relative).toBeLessThan(1e-12);
  });
  test("비정칙과 영행렬", () => {
    expect(
      analyseMatrix([
        [1, 2],
        [2, 4],
      ]).rank,
    ).toBe(1);
    expect(
      analyseMatrix(
        [
          [0, 0],
          [0, 0],
        ],
        [[1], [1]],
      ).rank,
    ).toBe(0);
    expect(analyseMatrix([[2]]).inverse[0][0]).toBeCloseTo(0.5, 12);
    expect(() => matrixOp([[1, 2]], [[1]], "product")).toThrow();
  });
  test("회전의 고유값과 잔차", () => {
    const r = eigen([
      [0, -1],
      [1, 0],
    ]);
    expect(r.values.map((x) => x.im)).toEqual([1, -1]);
    expect(r.values.every((x) => x.error < 1e-12)).toBe(true);
  });
});
describe("연속 수학", () => {
  test("미분방정식", () => {
    const end = solveSystem(["y", "-x"], [1, 0], 0, 2 * Math.PI, 200).end;
    expect(end.v[0]).toBeCloseTo(1, 8);
    expect(end.error).toBeLessThan(1e-8);
  });
  test("급수", () => {
    expect(
      fourier("2sin(x)+cos(3x)", 0, 2 * Math.PI, 128, 4).coeffs[1].B,
    ).toBeCloseTo(2, 12);
    expect(taylor("exp(x)", 0, 8, 0.1).approx).toBeCloseTo(Math.exp(0.1), 11);
  });
  test("BFGS 수렴과 기울기", () => {
    const result = minimize("(1-x)^2+100(y-x^2)^2", [-1.2, 1]);
    expect(result.z).toBeLessThan(1e-12);
    expect(result.p[0]).toBeCloseTo(1, 6);
    expect(result.p[1]).toBeCloseTo(1, 6);
  });
});
