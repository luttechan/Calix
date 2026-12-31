import { describe, expect, it } from "vitest";
import { calculate } from "../calculator/compute";
import { calculus } from "../mathematics/methods";
import { expandFormula, integralInput, sourceOf } from "../math/functionInput";
import { compile, expression } from "../math/expressions";

const defs = { f: "x^2", g: "x", a: "2", b: "3" };
const u = { l: "0", r: "1", x: "0.5", tol: "1e-10" };
const calc = (raw: string) => calculate(raw, false, false, undefined, defs).re;

describe("function arithmetic and user notation", () => {
  it.each([
    "integral 0 to 1 f(x) - g(x) dx",
    "int(f(x)-g(x),0,1)",
    "integrate(f(x)-g(x),x,0,1)",
    "integral from 0 to 1 of f(x)-g(x) dx",
    "integrate f(t)-g(t) dt from 0 to 1",
    "integrate (f(x)-g(x)) from 0 to 1",
    "∫[0,1] f(x)-g(x) dx",
    "∫_0^1 (f(x)−g(x)) dx",
    "∫ 0 to 1 f(x) - g(x) dx",
    "적분 0 to 1 f(x)-g(x) dx",
  ])("signed area for %s", (raw) => expect(calc(raw)).toBeCloseTo(-1 / 6, 9));
  it("evaluates definitions in nested and repeated uses with the right variable", () => {
    expect(calc("f(g(2)+1) + g(2)")).toBe(11);
    expect(calc("f(x)=x+1;g(x)=f(x)^2;int(g(x),0,1)")).toBeCloseTo(7 / 3, 9);
    expect(calc("f(x)=x^2;g(x)=2x;integral 0 to 1 f(x)-g(x) dx")).toBeCloseTo(-2 / 3, 9);
    expect(calc("int(|f(x)-g(x)|,0,1)")).toBeCloseTo(1 / 6, 9);
    expect(calc("int(g(x)-f(x),0,1)")).toBeCloseTo(1 / 6, 9);
    expect(calc("diff(f(x)-g(x),2)")).toBeCloseTo(3);
    const { node } = expandFormula("f(g(x))", { f: "x^2", g: "x+2" });
    expect(compile(node)({ x: 1 })).toBe(9);
    expect(expression(sourceOf(node))({ x: 1 })).toBe(9);
  });
  it("shares the same function with values, derivatives and graph transfer", () => {
    const answer = calculus("x^2", u, defs, { g: "x", expr: "f(x)-g(x)" });
    expect(answer.value).toMatchObject({ ok: true, value: { value: expect.closeTo(-1 / 6, 9) } });
    expect(answer.at).toEqual({ ok: true, value: -0.25 });
    expect(answer.diff).toMatchObject({ ok: true, value: expect.closeTo(0, 6) });
    expect(expression(answer.source)({ x: 3 })).toBe(6);
    expect(answer.math).toContain("\\int_");
    const tail = calculus("exp(-x)", u, defs, { expr: "integral 0 to infinite" });
    expect(tail.value).toMatchObject({ ok: true, value: { value: expect.closeTo(1, 9) } });
    expect(tail.to).toBe(Infinity);
    expect(Number.isFinite(tail.r)).toBe(true);
  });
  it("guards recursion, unknown functions, empty bounds and invalid domains", () => {
    expect(() => calc("f(x)=g(x);g(x)=f(x);int(g(x),0,1)")).toThrow();
    expect(() => calc("int(k(x),0,1)")).toThrow();
    expect(() => calc("int(1/x,-1,1)")).toThrow();
    expect(() => calc("int(sqrt(x),-1,4)")).toThrow();
    expect(() => calc("int(x,0,)")).toThrow();
    expect(() => calc("integral 0 to infinite 1/(1+x) dx")).toThrow();
    expect(() => calc("integral 0 to infinite sin(x) dx")).toThrow();
    expect(() => calc("integral 0 to infinite cos(x) dx")).toThrow();
    expect(() => calc("int(x,Infinity,Infinity)")).toThrow();
    expect(() => calc("f(x)=x+x+x+x;int(f(f(f(f(f(x))))),0,1)")).toThrow();
  });
});

describe("engineering calculator", () => {
  it.each<[string, number]>([
    ["integral 0 to infinite exp(-x) dx", 1],
    ["integral 0 to infinity sin(x)/x dx", Math.PI / 2],
    ["integral 0 to infinite sinc(x) dx", Math.PI / 2],
    ["integral 0 to ∞ 1/(1+x^2) dx", Math.PI / 2],
    ["int(0,inf,exp(-x))", 1],
    ["∫_0^∞ e^(-x) dx", 1],
    ["\\int_{0}^{\\infty} e^{-x}\\,dx", 1],
    ["integral -infinity to infinity exp(-x^2) dx", Math.sqrt(Math.PI)],
    ["int(x^2*exp(-x),0,inf)", 2],
    ["int(exp(-x)*cos(2x),0,+∞)", 0.2],
    ["int(1/sqrt(x),0,4)", 4],
    ["integrate sqrt(1-x^2) from -1 to 1", Math.PI / 2],
    ["int(log(x,2),1,2)", 2 - 1 / Math.LN2],
    ["integral 0 to pi/2 sin(x) dx", 1],
    ["2*int(exp(-x^2),0,inf) / sqrt(pi)", 1],
    ["diff(x^4,2,3)", 48],
    ["diff(tanh(x),0)", 1],
    ["limit(sin(x)/x,0)", 1],
    ["limit(abs(x)/x,0,left)", -1],
    ["limit(abs(x)/x,0,right)", 1],
    ["lim(1/x,infinity)", 0],
    ["sum(k^2,k,1,100)", 338350],
    ["sum(1/n^2,n,1,inf)", Math.PI ** 2 / 6],
    ["prod(1+1/k,k,1,9)", 10],
    ["int2(x+y,0,1,0,x)", 0.5],
    ["doubleint(x*y,0,1,0,1)", 0.25],
    ["erf(1)+erfc(1)", 1],
    ["beta(0.5,0.5)", Math.PI],
    ["gamma(0.5)", Math.sqrt(Math.PI)],
    ["gamma(-0.5)", -2 * Math.sqrt(Math.PI)],
    ["lgamma(5)", Math.log(24)],
    ["log1p(1e-14)/1e-14", 1],
    ["expm1(1e-14)/1e-14", 1],
  ])("%s", (raw, expected) => expect(calc(raw)).toBeCloseTo(expected, 8));
  it("uses the current answer, angle setting and the selected function for shorthand", () => {
    expect(calculate("int(ans*x,0,1)", false, false, { re: 8, im: 0 }).re).toBeCloseTo(4);
    expect(calculate("int(sin(x),0,90)", true).re).toBeCloseTo(180 / Math.PI);
    expect(calculate("integral 0 to infinite", false, false, undefined, { f: "exp(-x)" }).re).toBeCloseTo(
      1,
      9,
    );
    expect(integralInput("integral 0 to infinite")?.integrand).toBe("f(x)");
  });
  it.each([
    "lim(abs(x)/x,0)",
    "limit(1/x,0)",
    "sum(1/k,k,1,inf)",
    "sum((-1)^n,n,0,inf)",
    "diff(abs(x),0)",
    "prod(x,1,inf)",
    "int2(x,1,2,0)",
    "gamma(0)",
    "beta(-1,2)",
    "diff(x^2,2,5000)",
  ])("rejects undefined or out-of-budget results for %s", (raw) => expect(() => calc(raw)).toThrow());
});
