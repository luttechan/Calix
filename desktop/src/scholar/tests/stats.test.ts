import { describe, it, expect } from "vitest";
import {
  sampleData,
  dataset,
  columns,
  describe as summarise,
  compare,
  ranks,
  resample,
  anova,
  groupsOf,
  contingency,
  correlation,
  histogram,
} from "../statistics/stats";
import { ols, pca } from "../statistics/regression";
import {
  incBeta,
  gammaUpper,
  tTwo,
  tCritical,
  fUpper,
  fisher,
  holm,
} from "../statistics/distributions";
const a = dataset(sampleData, true, ""),
  table = columns(
    a,
    ["group", "pre", "post", "hours", "result"],
    ["group", "result"],
  );
const x = table.rows.map((r) => [r[1], r[3]]),
  y = table.series(2);
describe("연구 통계", () => {
  it("항목별 결측을 분리하고 레코드 번호를 보존한다", () => {
    const d = dataset("id\tx\ty\n가\t1\t2\n나\t.\t3\n다\t4\tNA", true, "\t");
    expect(d.num).toEqual(["x", "y"]);
    expect(columns(d, ["y"]).ids).toEqual([2, 3]);
    expect(columns(d, ["x", "y"]).excluded).toEqual([3, 4]);
    expect(() => dataset("a,a\n1,2", true, ",")).toThrow();
    expect(() => columns(d, ["x", "x"])).toThrow();
    expect(() => columns(d, ["id", "y"])).toThrow();
  });
  it("중앙값과 산포, 히스토그램 끝값을 처리한다", () => {
    const s = summarise([0, 1, 2, 3]);
    expect(s.median).toBe(1.5);
    expect(s.sd).toBeCloseTo(Math.sqrt(5 / 3), 10);
    expect(s.q1).toBe(0.75);
    expect(s.mad).toBe(1);
    expect(histogram([0, 0.5, 0.8, 1], 2).map((r) => r[3])).toEqual([1, 3]);
    expect(histogram([3, 3, 3], 8)).toHaveLength(1);
    expect(summarise([0]).se).toBeNull();
  });
  it("분포의 양쪽 꼬리도 직접 계산한다", () => {
    expect(incBeta(0.5, 2, 2)).toBeCloseTo(0.5, 13);
    expect(Math.log(gammaUpper(1, 600))).toBeCloseTo(-600, 10);
    expect(tTwo(1, 1)).toBeCloseTo(0.5, 13);
    expect(tCritical(10)).toBeCloseTo(2.2281388519649385, 9);
    expect(tCritical(50000)).toBeCloseTo(1.96001143, 5);
    expect(fUpper(1, 5, 5)).toBeCloseTo(0.5, 12);
    expect(fisher(1, 9, 11, 3)).toBeCloseTo(0.00275945618522, 12);
    expect(holm([0.01, 0.005, 0.03])).toEqual([0.02, 0.015, 0.03]);
  });
  it("대응표본은 같은 행끼리 차이를 내고 상수열은 오류를 알린다", () => {
    const b = compare(y, table.series(1), "paired"),
      c = compare(
        y.map((v, i) => v - x[i][0]),
        [],
        "one",
      );
    expect(b.t).toBeCloseTo(c.t, 10);
    expect(b.low).toBeCloseTo(c.low, 10);
    expect(() => compare([1, 2], [1, 2], "paired")).toThrow();
    expect(compare([1, 2, 3], [2, 3, 4], "welch").df).toBe(4);
    expect(ranks([12, -1, 12, 8])).toEqual([3.5, 1, 3.5, 2]);
    expect(correlation([1, 1, 3], [3, 3, 1], true).r).toBeCloseTo(-1, 13);
  });
  it("교차표와 분산 분석의 자유도와 합계를 보존한다", () => {
    const v = anova(groupsOf(table.str(0), y));
    expect(v.df1).toBe(2);
    expect(v.df2).toBe(21);
    expect(v.pairs.length).toBe(3);
    expect(v.between + v.within).toBeCloseTo(summarise(y).sd! ** 2 * 23, 9);
    const c = contingency(table.str(0), table.str(4));
    expect(c.df).toBe(2);
    expect(c.expected.flat().reduce((x, y) => x + y, 0)).toBeCloseTo(24);
  });
  it("일반회귀와 HC3에서 계수와 레버리지가 같고 표준오차는 다르다", () => {
    const r = ols(x, y),
      s = ols(x, y, true);
    expect(r.coef).toEqual(s.coef);
    expect(r.coefficients[1].se).not.toBe(s.coefficients[1].se);
    expect(r.obs.reduce((a, b) => a + b.leverage, 0)).toBeCloseTo(3, 12);
    expect(r.obs.reduce((a, b) => a + b.resid, 0)).toBeCloseTo(0, 10);
    expect(
      ols(
        x,
        x.map(([v, w]) => 2 * v + w),
      ).saturated,
    ).toBe(true);
    expect(() =>
      ols(
        x.map(([v]) => [v, 2 * v]),
        y,
      ),
    ).toThrow(/선형종속/);
    expect(() => ols([[0], [0], [1]], [1, 2, 3], true)).toThrow(/레버리지/);
  });
  it("주성분으로 원래 자료를 복원한다", () => {
    for (const standard of [true, false]) {
      const c = pca(x, standard);
      expect(c.parts.at(-1)?.cumulative).toBeCloseTo(1, 12);
      for (let i = 0; i < x.length; i++)
        for (let j = 0; j < 2; j++) {
          const z = c.scores[i].reduce((a, t, k) => a + t * c.weights[j][k], 0);
          expect(z * c.units[j] + c.center[j]).toBeCloseTo(x[i][j], 10);
        }
    }
    expect(
      pca([
        [1, 2, 3, 4],
        [2, 4, 6, 8],
        [4, 5, 7, 1],
      ]).parts.length,
    ).toBe(2);
  });
  it("부트스트랩은 같은 시드로 재현한다", () => {
    expect(resample(y, 42, 100, "median")).toEqual(
      resample(y, 42, 100, "median"),
    );
    expect(resample(y, 1, 100, "mean").reps).not.toEqual(
      resample(y, 2, 100, "mean").reps,
    );
  });
});
