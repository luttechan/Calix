import { describe, it, expect } from "vitest";
import { analyseMatrix, matrixOp, eigen } from "../../math/algebra";
import { bisect, roots, slope } from "../../math/numeric";
import { solveSystem, taylor, fourier, minimize } from "../../mathematics/methods";

describe("선형대수, 방정식, 미분방정식과 최적화", () => {
  it("S076 부족결정 연립방정식의 최소 노름 해", () => {
    const r = analyseMatrix([[1, 2]], [[5]]);
    expect(r.solution[0][0]).toBeCloseTo(1);
    expect(r.solution[1][0]).toBeCloseTo(2);
  });
  it("S077 서로 다른 두 우변의 연립방정식", () => {
    const r = analyseMatrix(
      [
        [2, 0],
        [0, 3],
      ],
      [
        [1, 0],
        [0, 1],
      ],
    );
    expect(r.solution[1][1]).toBeCloseTo(1 / 3);
    expect(r.error).toHaveLength(2);
  });
  it("S078 과결정식의 최소제곱 잔차", () => {
    const r = analyseMatrix([[1], [1], [1]], [[1], [2], [3]]);
    expect(r.solution[0][0]).toBeCloseTo(2);
    expect(r.error[0]).toBeCloseTo(Math.SQRT2);
  });
  it("S079 영행렬의 일반화 역행렬", () => {
    const r = analyseMatrix([
      [0, 0, 0],
      [0, 0, 0],
    ]);
    expect(r.rank).toBe(0);
    expect(r.inverse).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
  });
  it("S080 수치 계수의 상대 임계값", () => {
    expect(
      analyseMatrix(
        [
          [1, 0],
          [0, 1e-10],
        ],
        null,
        1e-8,
      ).rank,
    ).toBe(1);
  });
  it("S081 정사각행렬의 행 교환", () => {
    expect(
      analyseMatrix([
        [0, 3],
        [2, 0],
      ]).det,
    ).toBe(-6);
  });
  it("S082 그람 행렬의 크기와 대칭성", () => {
    expect(
      matrixOp(
        [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
        [],
        "gram",
      ),
    ).toEqual([
      [35, 44],
      [44, 56],
    ]);
  });
  it("S083 저장본에 알 수 없는 행렬 연산", () => {
    expect(() => matrixOp([[5]], [[2]], "unknown")).toThrow();
  });
  it("S084 복소 고유벡터 잔차", () => {
    const r = eigen([
      [0, -2],
      [2, 0],
    ]);
    expect(r.values.map((x) => x.im).sort((a, b) => a - b)).toEqual([-2, 2]);
    expect(r.values.every((x) => x.error < 1e-12)).toBe(true);
  });
  it("S085 거리상 가까운 중근 탐색", () => {
    expect(roots((x) => (x - 0.1234567) ** 2, -1, 1, 801)).toEqual([expect.closeTo(0.1234567, 7)]);
  });
  it("S086 격자점과 일치하는 근의 개수 제한", () => {
    expect(roots((x) => x % 1, 0, 200, 401).length).toBeLessThanOrEqual(128);
  });
  it("S087 계단형 변화가 있는 이분 탐색", () => {
    expect(() => bisect((x) => (x < 0.17 ? -1 : 2), -1, 1)).toThrow();
  });
  it("S088 원점의 수직 접선", () => {
    expect(() => slope(Math.cbrt, 0)).toThrow();
  });
  it("S089 부드러운 고차 평탄점", () => {
    expect(slope((x) => x ** 4, 0)).toBeCloseTo(0, 12);
  });
  it("S090 매개변수가 있는 1계 감쇠", () => {
    expect(solveSystem(["-a*x"], [3], 0, 1, 100, { a: 2 }).end.v[0]).toBeCloseTo(3 * Math.exp(-2), 8);
  });
  it("S091 적응형 적분의 운동량 진폭", () => {
    const r = solveSystem(["y", "-x"], [1, 0], 0, 2 * Math.PI, 40, {}, { abs: 1e-10, rel: 1e-9 });
    expect(r.adaptive).toBe(true);
    expect(r.end.v).toEqual([expect.closeTo(1, 7), expect.closeTo(0, 7)]);
  });
  it("S092 외부 강제항과 진행 시각", () => {
    expect(solveSystem(["t"], [0], 2, 4, 8).end.v[0]).toBeCloseTo(6, 10);
  });
  it("S093 초깃값과 식의 개수 불일치", () => {
    expect(() => solveSystem(["y", "-x"], [2], 0, 1, 32)).toThrow();
  });
  it("S094 시간 간격이 부동소수점보다 작은 경우", () => {
    expect(() => solveSystem(["1"], [0], 1e16, 1e16 + 2, 100)).toThrow();
  });
  it("S095 테일러 급수의 이동된 중심", () => {
    expect(taylor("ln(x)", 2, 3, 2.2).coefficients[3]).toBeCloseTo(1 / 24, 10);
  });
  it("S096 미분 불가능한 점의 테일러 전개", () => {
    expect(() => taylor("abs(x)", 0, 3, 0.1)).toThrow();
  });
  it("S097 푸리에 상수항의 배율", () => {
    const r = fourier("-3+2cos(2x)", -Math.PI, Math.PI, 128, 4);
    expect(r.coeffs[0].A / 2).toBeCloseTo(-3);
    expect(r.coeffs[2].amplitude).toBeCloseTo(2);
    expect(r.error).toBeLessThan(1e-12);
  });
  it("S098 나이퀴스트 경계의 중복 성분 차단", () => {
    expect(() => fourier("sin(x)", 0, 1, 32, 16)).toThrow();
  });
  it("S099 이차 최적화와 헤세 행렬", () => {
    const r = minimize("(x-3)^2+4*(y+2)^2", [0, 0]);
    expect(r.p).toEqual([expect.closeTo(3, 5), expect.closeTo(-2, 5)]);
    expect(r.hessian).toMatchObject({
      ok: true,
      value: { lo: expect.closeTo(2, 4), hi: expect.closeTo(8, 4) },
    });
  });
  it("S100 안장점을 나타내는 헤세 행렬", () => {
    const r = minimize("x^2-y^2", [0, 0]);
    expect(r.hessian).toMatchObject({
      ok: true,
      value: { lo: expect.closeTo(-2, 5), hi: expect.closeTo(2, 5) },
    });
  });
});
