import { describe, it, expect } from "vitest";
import { calculate } from "../../calculator/compute";
import { calculus } from "../../mathematics/methods";
const calc = (s: string) => calculate(s, false).re;
const bounds = { l: "0", r: "1", x: "0", tol: "1e-9" };
const params = { a: "1", b: "3" };

describe("적분과 극한", () => {
  it("S001 함수 합성 후 차의 적분", () => {
    expect(calc("f(x)=2x+1;g(x)=x^2;int(f(g(x))-g(f(x)),0,2)")).toBeCloseTo(-40 / 3, 8);
  });
  it("S002 넓이 계산 중 구간 내부 교점", () => {
    expect(calc("f(x)=x^2;g(x)=1;int(|f(x)-g(x)|,-2,2)")).toBeCloseTo(4, 8);
  });
  it("S003 상하한이 괄호식인 영문 적분", () => {
    expect(calc("integrate (sin(x)) from (0) to (pi/2)")).toBeCloseTo(1, 8);
  });
  it("S004 미분 기호가 붙은 단항식", () => {
    expect(calc("∫_0^1 xdx")).toBeCloseTo(0.5, 8);
  });
  it("S005 치환 변수와 음의 무한대", () => {
    expect(calc("integrate e^t dt from -infinity to -1")).toBeCloseTo(1 / Math.E, 8);
  });
  it("S006 큰 지수의 역수가 있는 무한적분", () => {
    expect(calc("int(1/(1+exp(x)),0,inf)")).toBeCloseTo(Math.LN2, 8);
  });
  it("S007 무한구간에서 지수 함수와 다항식의 비", () => {
    expect(calc("int(x/(exp(x)-1),0,inf)")).toBeCloseTo(Math.PI ** 2 / 6, 8);
  });
  it("S008 좁은 가우스 봉우리와 넓은 구간", () => {
    expect(calc("int(exp(-10000*(x-100)^2),-1000,1000)")).toBeCloseTo(Math.sqrt(Math.PI) / 100, 8);
  });
  it("S009 하한에 집중된 지수 감쇠", () => {
    expect(calc("int(exp(-100000*x),0,1)")).toBeCloseTo(1e-5, 11);
  });
  it("S010 무한구간에서 중심이 이동한 정규 곡선", () => {
    expect(calc("int(exp(-(x-80)^2),-inf,inf)")).toBeCloseTo(Math.sqrt(Math.PI), 8);
  });
  it("S011 내부 극의 발산을 유한값으로 표시하지 않기", () => {
    expect(() => calc("int(1/(x-0.375)^2,0,1)")).toThrow();
  });
  it("S012 양쪽 무한구간의 홀함수 발산", () => {
    expect(() => calc("int(x/(1+x^2),-inf,inf)")).toThrow();
  });
  it("S013 순서가 뒤집힌 무한 적분", () => {
    expect(calc("int(1/(1+x^2),infinity,1)")).toBeCloseTo(-Math.PI / 4, 8);
  });
  it("S014 삼각 영역의 이중적분", () => {
    expect(calc("int2(x*y,0,1,0,1-x)")).toBeCloseTo(1 / 24, 8);
  });
  it("S015 안쪽 상하한을 바꾼 이중적분", () => {
    expect(calc("int2(cos(x)*y,0,pi/2,2,0)")).toBeCloseTo(-2, 8);
  });
  it("S016 두 적분값을 포함한 단일 식", () => {
    expect(calc("(int(x^2,-1,1)+int(2*x,0,1))^2")).toBeCloseTo(25 / 9, 8);
  });
  it("S017 극한에서 좌우 상쇄 오차", () => {
    expect(calc("limit(expm1(x)/x,0)")).toBeCloseTo(1, 8);
  });
  it("S018 일정한 간격에서 우연히 0인 진동 극한", () => {
    expect(() => calc("limit(sin(pi/x),0)")).toThrow();
  });
  it("S019 음의 무한대로 보낸 유리식", () => {
    expect(calc("limit((3*x^2+2*x+1)/(x^2-1),-infinity)")).toBeCloseTo(3, 8);
  });
  it("S020 원점에서 고계 도함수", () => {
    expect(calc("diff(x^5,0,5)")).toBeCloseTo(120, 8);
  });
  it("S021 상수 계수 합성함수의 편미분 검산", () => {
    expect(calc("diff(exp(-x^2),0,4)")).toBeCloseTo(12, 8);
  });
  it("S022 교대 조화급수", () => {
    expect(calc("sum((-1)^(k-1)/k,k,1,inf)")).toBeCloseTo(Math.LN2, 8);
  });
  it("S023 음수에서 시작한 유한급수", () => {
    expect(calc("∑(k^2,k,-3,3)")).toBeCloseTo(28, 8);
  });
  it("S024 교대하지만 항이 사라지지 않는 급수", () => {
    expect(() => calc("sum((-1)^k*(1+1/k),k,1,∞)")).toThrow();
  });
  it("S025 음수가 포함된 유한 곱", () => {
    expect(calc("∏(n^2-2,n,1,4)")).toBeCloseTo(-196, 8);
  });
  it("S026 사용하지 않은 계수의 입력 오류 격리", () => {
    expect(calculate("int(x,0,1)", false, false, undefined, { a: "" }).re).toBeCloseTo(0.5);
  });
  it("S027 비어 있는 미분점의 적분값 보존", () => {
    const r = calculus("x^3", { ...bounds, x: "" }, params);
    expect(r.value).toMatchObject({ ok: true, value: { value: expect.closeTo(0.25, 8) } });
    expect(r.at.ok).toBe(false);
  });
  it("S028 적분 경계 안의 분할점", () => {
    const r = calculus("1/sqrt(abs(x-0.25))", bounds, params, { points: "0.25" });
    expect(r.value).toMatchObject({ ok: true, value: { value: expect.closeTo(1 + Math.sqrt(3), 7) } });
  });
  it("S029 적분 범위 밖의 분할점", () => {
    expect(calculus("x", bounds, params, { points: "2" }).value.ok).toBe(false);
  });
  it("S030 계수까지 있는 함수와 변수 이름 바꾸기", () => {
    expect(
      calculate("int(f(t)-g(t),t,0,1)", false, false, undefined, { f: "a*x^2", g: "b*x", ...params }).re,
    ).toBeCloseTo(-7 / 6, 9);
  });
});
