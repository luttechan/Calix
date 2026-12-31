import { it, expect } from "vitest";
import { graphArea } from "../graph/curves";
it("분석 구간과 보이는 그래프의 범위를 구분한다", () => {
  const r = graphArea("exp(-a*x)", "0", "inf", { a: 2 }, false, [-2, 3]);
  expect(r.integral.value).toBeCloseTo(0.5, 9);
  expect(r.highlight[0][0]).toBe(0);
  expect(r.highlight.at(-1)?.[0]).toBe(3);
});
it("방향이 바뀌어도 실제 넓이는 음수가 되지 않는다", () => {
  const r = graphArea("x", "2", "-1", {}, false, [-3, 3]);
  expect(r.integral.value).toBeCloseTo(-1.5);
  expect(r.area).toMatchObject({ ok: true, value: { value: expect.closeTo(2.5, 8) } });
});
it("같은 두 경계는 0, 발산하는 적분은 오류다", () => {
  expect(graphArea("x", "1", "1", {}, false, [0, 2]).integral.value).toBe(0);
  expect(() => graphArea("1/x", "-1", "1", {}, false, [-2, 2])).toThrow();
});
it("도 단위 적분도 도 단위로 계산한다", () => {
  expect(graphArea("sin(x)", "0", "180", {}, true, [0, 1]).integral.value).toBeCloseTo(360 / Math.PI, 8);
});
