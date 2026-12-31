import { describe as suite, it, expect } from "vitest";
import {
  dataset,
  columns,
  describe,
  histogram,
  compare,
  groupsOf,
  anova,
  ranks,
  pearson,
  correlation,
  resample,
  contingency,
} from "../../statistics/stats";
import { tTwo, tCritical, fisher, holm, fUpper, gammaUpper } from "../../statistics/distributions";
import { pca, ols } from "../../statistics/regression";
import { foldIndex, auc } from "../../statistics/cv";
import { glm } from "../../statistics/advanced";

suite("통계 분석과 모형 검증", () => {
  it("S101 입력 열의 결측값 조합", () => {
    const r = columns(dataset("x,y\n1,NA\n2,3\nNULL,4\n5,6", true, ","), ["x", "y"]);
    expect(r.rows).toEqual([
      [2, 3],
      [5, 6],
    ]);
  });
  it("S102 불필요한 열의 결측값", () => {
    expect(columns(dataset("x,y\n1,NA\n3,4", true, ","), ["x"]).n).toBe(2);
  });
  it("S103 공백을 제외하면 동일한 변수명", () => {
    expect(() => dataset("x, x\n1,2", true, ",")).toThrow();
  });
  it("S104 정확한 지수 표기와 현지 숫자", () => {
    const d = dataset("x,y\n−1.25e2,٢٫٥", true, ",");
    expect(columns(d, d.names).rows).toEqual([[-125, 2.5]]);
  });
  it("S105 표본 1개의 불확실성", () => {
    expect(describe([42])).toMatchObject({ mean: 42, sd: null, se: null, low: null, high: null });
  });
  it("S106 사분위수와 극단값에 강한 산포", () => {
    expect(describe([1, 2, 3, 4, 100])).toMatchObject({ median: 3, mad: 1, q3: 4 });
  });
  it("S107 정규화한 히스토그램의 총면적", () => {
    const h = histogram([7, 7, 7, 7]);
    expect(h.reduce((v, r) => v + (r[1] - r[0]) * r[4], 0)).toBeCloseTo(1);
  });
  it("S108 대응표본의 부호와 자유도", () => {
    expect(compare([3, 6, 9], [1, 2, 3], "paired")).toMatchObject({ estimate: 4, df: 2 });
  });
  it("S109 이분산 t 검정의 척도 불변성", () => {
    const r = compare([1e90, 2e90, 4e90], [2e90, 3e90, 5e90], "welch");
    expect(r.df).toBeCloseTo(4, 8);
    expect(Number.isFinite(r.p)).toBe(true);
    const tiny = compare([1e-90, 2e-90, 4e-90], [2e-90, 3e-90, 5e-90], "welch");
    expect(tiny.df).toBeCloseTo(4, 8);
    expect(tiny.p).toBeCloseTo(r.p, 10);
  });
  it("S110 그룹명과 관측값의 길이 불일치", () => {
    expect(() => groupsOf(["a", "b"], [1, 2, 3])).toThrow();
  });
  it("S111 분산분석의 집단 간 변동", () => {
    expect(
      anova([
        { name: "a", values: [1, 2, 3] },
        { name: "b", values: [4, 5, 6] },
      ]),
    ).toMatchObject({ F: 13.5, df1: 1, df2: 4 });
  });
  it("S112 동순위의 평균 순위", () => {
    expect(ranks([5, 3, 5, 5, 1])).toEqual([4, 2, 4, 4, 1]);
  });
  it("S113 단조 감소의 순위 상관", () => {
    expect(correlation([1, 2, 3, 4], [100, 10, 1, 0], true).r).toBeCloseTo(-1, 12);
  });
  it("S114 길이가 다른 두 열의 피어슨 상관", () => {
    expect(() => pearson([1, 2], [1, 2, 3])).toThrow();
  });
  it("S115 부트스트랩의 재현성", () => {
    const r = () => resample([2, 1, 5, 9, 12, 101], 27, 500, "median");
    expect(r()).toEqual(r());
  });
  it("S116 재표집의 잘못된 신뢰수준", () => {
    expect(() => resample([1, 2, 3], 2, 200, "mean", 1.01)).toThrow();
  });
  it("S117 2×2 독립 분할표", () => {
    const r = contingency(["a", "a", "b", "b"], ["x", "y", "x", "y"]);
    expect(r.stat).toBe(0);
    expect(r.p).toBeCloseTo(1);
    expect(r.exact).toBeCloseTo(1);
  });
  it("S118 피셔 검정의 행 순서 불변성", () => {
    const p = fisher(1, 9, 11, 3);
    expect(p).toBeCloseTo(0.00275945618522, 10);
    expect(fisher(11, 3, 1, 9)).toBeCloseTo(p, 10);
  });
  it("S119 다중비교 조정의 원래 순서", () => {
    expect(holm([0.04, 0.01, 0.02])).toEqual([0.04, 0.03, 0.04]);
  });
  it("S120 극단 신뢰수준의 t 임계값 역검산", () => {
    const level = 1 - 1e-12;
    expect(tTwo(tCritical(1, level), 1) / (1 - level)).toBeCloseTo(1, 6);
  });
  it("S121 F 분포의 대칭 관계", () => {
    expect(fUpper(1, 7, 7)).toBeCloseTo(0.5, 10);
  });
  it("S122 감마분포의 작은 꼬리 확률", () => {
    expect(gammaUpper(1, 60) / Math.exp(-60)).toBeCloseTo(1, 10);
  });
  it("S123 정확히 일치하는 선형 회귀", () => {
    const r = ols([[0], [1], [2], [3]], [2, 5, 8, 11]);
    expect(r.r2).toBeCloseTo(1);
    expect(r.F).toBeNull();
  });
  it("S124 중복 설명변수의 완전 공선성", () => {
    expect(() =>
      ols(
        [
          [0, 0],
          [1, 2],
          [2, 4],
          [3, 6],
        ],
        [1, 4, 2, 7],
      ),
    ).toThrow();
  });
  it("S125 주성분의 누적 설명률과 계수", () => {
    const r = pca([
      [1, 2],
      [2, 4],
      [3, 6],
      [4, 8],
    ]);
    expect(r.rank).toBe(1);
    expect(r.parts[0].ratio).toBeCloseTo(1, 10);
  });
  it("S126 이항 회귀의 절편 모형", () => {
    const r = glm(
      Array.from({ length: 8 }, () => []),
      [0, 1, 0, 0, 0, 1, 0, 0],
      "binomial",
    );
    expect(r.mu.every((m) => Math.abs(m - 0.25) < 1e-8)).toBe(true);
  });
  it("S127 노출량이 다른 포아송 회귀", () => {
    const r = glm([[], [], [], []], [1, 2, 3, 4], "poisson", [1, 1, 1, 2]);
    expect(r.mu).toEqual([2, 2, 2, 4].map((v) => expect.closeTo(v, 7)));
  });
  it("S128 개체별 교차 검증의 정보 유출 방지", () => {
    const idx = foldIndex([1, 2, 1, 2, 1, 2], 3, 22, ["A", "B", "A", "C", "B", "C"]);
    expect(idx[0]).toBe(idx[2]);
    expect(idx[1]).toBe(idx[4]);
    expect(new Set(idx).size).toBe(3);
  });
  it("S129 계층 분할의 소수 클래스 보존", () => {
    expect(new Set(foldIndex([0, 0, 0, 0, 0, 0, 1, 1, 1], 3, 14, undefined, true).slice(6)).size).toBe(3);
  });
  it("S130 동률인 예측 점수의 AUC", () => {
    expect(auc([0, 1, 0, 1], [0.5, 0.5, 0.5, 0.5])).toBeCloseTo(0.5);
  });
});
