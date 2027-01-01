import { parse, tex, type Node } from "./expressions";
import { coefficients, minus, one, plus, ratio, times, zero, type Poly, type Q } from "./primitive";
import { fmt } from "./numeric";

// A RealForm remembers both the math on screen and a valid Scholar input.
// A rounded decimal never serves as proof that a number is rational.
export type RealForm = { value: number; text: string; math: string; exact: boolean };
export function decimal(value: number): RealForm {
  const digits = fmt(value, 11);
  const [mantissa, power] = digits.split("e");
  return {
    value,
    text: String(value),
    math: power ? mantissa + "\\times 10^{" + power + "}" : mantissa,
    exact: false,
  };
}
export function formula(text: string, value: number): RealForm {
  return { text, value, math: tex(parse(text, [])), exact: true };
}
export function quotient(a: Q, [n, d]: Q) {
  return times(a, ratio(d, n));
}
export const qValue = ([n, d]: Q) => Number(n) / Number(d);
export type Surd = { base: Q; factor: Q; radical: bigint };
export const rational = (base: Q): Surd => ({ base, factor: zero, radical: 0n });
export function surd(base: Q, factor: Q, radical: bigint): Surd {
  if (!factor[0] || !radical) return rational(base);
  if (radical === 1n) return rational(plus(base, factor));
  return { base, factor, radical };
}
export const scale = (a: Surd, n: Q) => surd(times(a.base, n), times(a.factor, n), a.radical);
function common(a: Surd, b: Surd) {
  if (a.radical && b.radical && a.radical !== b.radical) throw Error();
  return a.radical || b.radical;
}
export function add(a: Surd, b: Surd) {
  return surd(plus(a.base, b.base), plus(a.factor, b.factor), common(a, b));
}
export function multiply(a: Surd, b: Surd) {
  const r = common(a, b);
  return surd(
    plus(times(a.base, b.base), times(ratio(r), times(a.factor, b.factor))),
    plus(times(a.base, b.factor), times(a.factor, b.base)),
    r,
  );
}
export function signOf(a: Surd) {
  const [n] = a.base,
    [k] = a.factor;
  if (!k) return n < 0n ? -1 : n > 0n ? 1 : 0;
  if (!n || n > 0n === k > 0n) return k < 0n ? -1 : 1;
  const norm = plus(times(a.base, a.base), minus(times(ratio(a.radical), times(a.factor, a.factor))));
  return norm[0] === 0n ? 0 : n > 0n === norm[0] > 0n ? 1 : -1;
}
export function divide(a: Surd, b: Surd) {
  const { base, factor, radical } = b;
  const norm = plus(times(base, base), minus(times(ratio(radical), times(factor, factor))));
  return multiply(a, surd(quotient(base, norm), quotient(minus(factor), norm), radical));
}
export function evaluateSurd(p: Poly, x: Surd) {
  return p.reduceRight<Surd>((s, c) => add(multiply(s, x), rational(c)), rational(zero));
}
export function asReal(v: Surd): RealForm {
  const [a, b] = v.base,
    [c, d] = v.factor;
  let m = b,
    n = d;
  while (n) [m, n] = [n, m % n];
  const divisor = (b * d) / m,
    top = a * (d / m),
    rad = c * (b / m);
  const factor = rad < 0n ? -rad : rad;
  const numerator =
    (top || !rad ? String(top) : "") +
    (rad
      ? (rad < 0n ? "-" : top ? "+" : "") + (factor === 1n ? "" : factor + "*") + "sqrt(" + v.radical + ")"
      : "");
  const text = divisor === 1n ? numerator : (top && rad ? "(" + numerator + ")" : numerator) + "/" + divisor;
  const value = qValue(v.base) + qValue(v.factor) * Math.sqrt(Number(v.radical));
  if (
    !Number.isFinite(value) ||
    [top, rad, divisor, v.radical].some(
      (k) => k > BigInt(Number.MAX_SAFE_INTEGER) || k < -BigInt(Number.MAX_SAFE_INTEGER),
    )
  )
    throw Error();
  const absRad = rad < 0n ? -rad : rad;
  const magnitude = top < 0n ? -top : top;
  const minusOutside = (top < 0n && !rad) || (!top && rad < 0n);
  const mathTop =
    (top || !rad ? String(minusOutside ? magnitude : top) : "") +
    (rad
      ? (rad < 0n && !minusOutside ? "-" : top ? "+" : "") +
        (absRad === 1n ? "" : absRad) +
        "\\sqrt{" +
        v.radical +
        "}"
      : "");
  const math =
    (minusOutside ? "-" : "") + (divisor === 1n ? mathTop : "\\frac{" + mathTop + "}{" + divisor + "}");
  return { value, text, math, exact: true };
}
export function fraction(q: Q) {
  return asReal(rational(q));
}
export function piMultiple([n, d]: Q) {
  if (!n) return fraction(zero);
  const prefix = (n < 0n ? "-" : "") + (n === 1n || n === -1n ? "" : String(n < 0n ? -n : n) + "*");
  const text = prefix + "pi" + (d === 1n ? "" : "/" + d);
  const m = (n === 1n || n === -1n ? "" : String(n < 0n ? -n : n)) + "\\pi";
  return {
    value: Math.PI * qValue([n, d]),
    text,
    math: (n < 0n ? "-" : "") + (d === 1n ? m : "\\frac{" + m + "}{" + d + "}"),
    exact: true,
  };
}
export function squareRoot([n, d]: Q): Surd {
  if (n < 0n) throw Error();
  if (!n) return rational(zero);
  if (n * d > 1_000_000_000n) {
    const whole = n * d;
    let r = 1n << BigInt(Math.ceil(whole.toString(2).length / 2));
    while (r * r > whole) r = (r + whole / r) / 2n;
    if (r * r !== whole) throw Error();
    return rational(ratio(r, d));
  }
  let left = Number(n * d),
    factor = 1;
  for (let i = 2; i * i <= left; i++)
    while (left % (i * i) === 0) {
      left /= i * i;
      factor *= i;
    }
  return surd(zero, ratio(BigInt(factor), d), BigInt(left));
}
export function polynomialRoots(p: Poly) {
  if (p.length === 1) return { roots: [] as Surd[], all: !p[0][0] };
  if (p.length === 2) return { roots: [rational(quotient(minus(p[0]), p[1]))], all: false };
  if (p.length !== 3) throw Error();
  const [c, b, a] = p;
  const discriminant = plus(times(b, b), times(ratio(-4n), times(a, c)));
  const center = rational(quotient(minus(b), times(ratio(2n), a)));
  const spread =
    discriminant[0] > 0n ? scale(squareRoot(discriminant), quotient(one, times(ratio(2n), a))) : null;
  const roots = spread
    ? [add(center, spread), add(center, scale(spread, minus(one)))]
    : discriminant[0] === 0n
      ? [center]
      : [];
  return { roots, all: false, discriminant };
}
type Affine = { constant: Q; slope: Q; pi: Q };
const literal = (constant: Q): Affine => ({ constant, slope: zero, pi: zero });
const scaled = (term: Affine, k: Q): Affine => ({
  constant: times(term.constant, k),
  slope: times(term.slope, k),
  pi: times(term.pi, k),
});
const plain = (term: Affine) => !term.slope[0] && !term.pi[0];

// Distinguish a rational shift in degrees from a multiple of π in radians.
export function affine(tree: Node): Affine {
  if (tree.op === "name") {
    if (tree.key === "x") return { ...literal(zero), slope: one };
    if (tree.key === "pi" || tree.key === "tau")
      return { ...literal(zero), pi: tree.key === "pi" ? one : ratio(2n) };
  }
  if (tree.op === "call" && ["neg", "+", "-", "*", "/"].includes(tree.key)) {
    const u = affine(tree.args[0]);
    if (tree.key === "neg") return scaled(u, minus(one));
    const v = affine(tree.args[1]);
    if (tree.key === "+" || tree.key === "-") {
      const b = tree.key === "+" ? v : scaled(v, minus(one));
      return { constant: plus(u.constant, b.constant), slope: plus(u.slope, b.slope), pi: plus(u.pi, b.pi) };
    }
    if (plain(v)) return scaled(u, tree.key === "*" ? v.constant : quotient(one, v.constant));
    if (tree.key === "*" && plain(u)) return scaled(v, u.constant);
    throw Error();
  }
  const poly = coefficients(tree);
  if (poly.length > 2) throw Error();
  return { constant: poly[0], slope: poly[1] ?? zero, pi: zero };
}
export function angleParts(tree: Node, deg: boolean) {
  const { constant, slope, pi } = affine(tree);
  if (deg ? pi[0] : constant[0]) throw Error();
  const offset = deg ? quotient(constant, ratio(180n)) : pi;
  return { slope, offset };
}
const half = ratio(1n, 2n);
export const standardSine: [Q, Surd][] = [
  [zero, rational(zero)],
  [ratio(1n, 6n), rational(half)],
  [ratio(1n, 4n), surd(zero, half, 2n)],
  [ratio(1n, 3n), surd(zero, half, 3n)],
  [half, rational(one)],
];
export const standardTangent: [Q, Surd][] = [
  [zero, rational(zero)],
  [ratio(1n, 6n), surd(zero, ratio(1n, 3n), 3n)],
  [ratio(1n, 4n), rational(one)],
  [ratio(1n, 3n), surd(zero, one, 3n)],
];
export function sineOf([num, d]: Q, tangent = false) {
  let r = ((num % (2n * d)) + 2n * d) % (2n * d);
  let sign = one;
  if (r > d) {
    r -= d;
    if (!tangent) sign = minus(one);
  }
  if (2n * r > d) {
    r = d - r;
    if (tangent) sign = minus(one);
  }
  const item = (tangent ? standardTangent : standardSine).find(([[t, v]]) => t * d === v * r);
  if (!item) throw Error();
  return scale(item[1], sign);
}
export function exactScalar(tree: Node, deg = false): Surd {
  if (tree.op === "call") {
    const [a, b] = tree.args;
    if (["sin", "cos", "tan", "sec", "csc", "cot"].includes(tree.key)) {
      const { offset, slope } = angleParts(a, deg);
      if (slope[0]) throw Error();
      if (tree.key === "sin") return sineOf(offset);
      if (tree.key === "cos") return sineOf(plus(half, offset));
      if (tree.key === "tan") return sineOf(offset, true);
      if (tree.key === "cot") return sineOf(plus(half, minus(offset)), true);
      return divide(rational(one), sineOf(tree.key === "sec" ? plus(half, offset) : offset));
    }
    if (tree.key === "sqrt") {
      const child = exactScalar(a, deg);
      if (child.radical) throw Error();
      return squareRoot(child.base);
    }
    if (tree.key === "neg") return scale(exactScalar(a, deg), minus(one));
    if (tree.key === "abs") {
      const u = exactScalar(a, deg);
      return signOf(u) < 0 ? scale(u, minus(one)) : u;
    }
    if (tree.key === "exp" && signOf(exactScalar(a, deg)) === 0) return rational(one);
    if (tree.key === "ln" && asReal(exactScalar(a, deg)).text === "1") return rational(zero);
    if (["+", "-", "*", "/", "^", "pow"].includes(tree.key)) {
      const u = exactScalar(a, deg),
        v = exactScalar(b, deg);
      if (tree.key === "+") return add(u, v);
      if (tree.key === "-") return add(u, scale(v, minus(one)));
      if (tree.key === "*") return multiply(u, v);
      if (tree.key === "/") return divide(u, v);
      const [n, d] = v.base;
      if (v.radical || d !== 1n || n > 32n || n < -32n) throw Error();
      let out = rational(one);
      for (let i = 0; i < Math.abs(Number(n)); i++) out = multiply(out, u);
      return n < 0n ? divide(rational(one), out) : out;
    }
  }
  const p = coefficients(tree);
  if (p.length !== 1) throw Error();
  return rational(p[0]);
}
