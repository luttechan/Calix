import { parse, type Node } from "./expressions";
import type { IntegralInput } from "./functionInput";

// A separate, bounded calculation for polynomial integrals. Never guess a
// fraction from the decimal output of the quadrature or from a fitted curve.
type Q = readonly [bigint, bigint];
type Poly = Q[];
const zero: Q = [0n, 1n],
  one: Q = [1n, 1n];
const unsupported = Symbol("not an exact polynomial");
const limit = 10n ** 72n;
const abs = (v: bigint) => (v < 0n ? -v : v);
function ratio(n: bigint, d = 1n): Q {
  if (!d) throw unsupported;
  if (!n) return zero;
  let a = abs(n),
    b = abs(d);
  while (b) [a, b] = [b, a % b];
  if (d < 0n) a = -a;
  n /= a;
  d /= a;
  if (abs(n) >= limit || d >= limit) throw unsupported;
  return [n, d];
}
const plus = ([a, b]: Q, [c, d]: Q) => ratio(a * d + b * c, b * d);
const times = ([a, b]: Q, [c, d]: Q) => ratio(a * c, b * d);
const minus = ([n, d]: Q): Q => [-n, d];
function literal(value: number, raw?: string): Q {
  if (!raw) {
    if (!Number.isSafeInteger(value)) throw unsupported;
    return ratio(BigInt(value));
  }
  if (raw.length > 48) throw unsupported;
  const [dec, exp] = raw.split("e");
  const [a, b = ""] = dec.split(".");
  const shift = Number(exp ?? 0) - b.length;
  if (Math.abs(shift) > 48) throw unsupported;
  const factor = 10n ** BigInt(Math.abs(shift)),
    digits = BigInt(a + b);
  return shift < 0 ? ratio(digits, factor) : ratio(digits * factor);
}
function trim(p: Poly) {
  while (p.length > 1 && p[p.length - 1][0] === 0n) p.pop();
  return p;
}
function coefficients(node: Node): Poly {
  let budget = 4096;
  function product(a: Poly, b: Poly): Poly {
    const length = a.length + b.length - 1;
    if (length > 33 || (budget -= a.length * b.length) < 0) throw unsupported;
    const out = Array<Q>(length).fill(zero);
    a.forEach((u, i) =>
      b.forEach((v, j) => {
        out[i + j] = plus(out[i + j], times(u, v));
      }),
    );
    return trim(out);
  }
  function expand(t: Node): Poly {
    if (t.op === "value") return [literal(t.x, t.literal)];
    if (t.op === "name" && t.key === "x") return [zero, one];
    if (t.op !== "call") throw unsupported;
    const a = expand(t.args[0]);
    if (t.key === "neg") return a.map(minus);
    if (t.key === "pct") return a.map((v) => times(v, [1n, 100n]));
    if (!t.args[1]) throw unsupported;
    const b = expand(t.args[1]);
    if (t.key === "+" || t.key === "-") {
      const out = a.slice();
      b.forEach((v, i) => (out[i] = plus(a[i] ?? zero, t.key === "+" ? v : minus(v))));
      return trim(out);
    }
    if (t.key === "*") return product(a, b);
    if (b.length !== 1) throw unsupported;
    const [n, d] = b[0];
    if (t.key === "/") return product(a, [ratio(d, n)]);
    if ((t.key === "^" || t.key === "pow") && n >= 0n && d === 1n && n <= 32n) {
      let out: Poly = [one];
      for (let i = 0; i < Number(n); i++) out = product(out, a);
      return out;
    }
    throw unsupported;
  }
  return expand(node);
}
function at(p: Poly, x: Q) {
  return p.reduceRight<Q>((acc, v) => plus(times(acc, x), v), zero);
}
function format(p: Poly, variable: string) {
  let out = "";
  for (let i = p.length - 1; i >= 0; i--) {
    const [n, d] = p[i];
    if (!n) continue;
    const coefficient = i && abs(n) === 1n ? "" : String(abs(n));
    const term = coefficient + (i ? variable : "") + (i > 1 ? "^{" + i + "}" : "");
    out += (n < 0n ? "-" : out ? "+" : "") + (d === 1n ? term : "\\frac{" + term + "}{" + d + "}");
  }
  if (out.length > 480) throw unsupported;
  return out || "0";
}
function endpoint(raw: string) {
  const p = coefficients(parse(raw, []));
  if (p.length !== 1) throw unsupported;
  return p[0];
}

// The absolute value of a quadratic is polynomial on an interval only if it
// does not change sign there. Inspect endpoints and its stationary point.
function singleSign(p: Poly, l: Q, r: Q) {
  if (p.length > 3) return false;
  const samples = [at(p, l), at(p, r)];
  if (p.length === 3) {
    const x = times(minus(p[1]), ratio(p[2][1], 2n * p[2][0]));
    if (plus(x, minus(l))[0] * plus(x, minus(r))[0] < 0n) samples.push(at(p, x));
  }
  return samples.every((v) => v[0] >= 0n) || samples.every((v) => v[0] <= 0n);
}

export { coefficients, ratio, plus, times, minus, zero, one, at, format as polynomialTeX };
export type { Poly, Q };

export type Primitive = { formula?: string; exact?: { tex: string; text: string } };
export function polynomialIntegral(
  node: Node,
  input: IntegralInput,
  result?: { value: number; error: number },
): Primitive {
  const output: Primitive = {};
  try {
    const absolute = node.op === "call" && node.key === "abs";
    const p = coefficients(absolute ? node.args[0] : node);
    const integral = [zero, ...p.map((c, i) => times(c, [1n, BigInt(i + 1)]))];
    if (!absolute) output.formula = format(integral, input.variable) + "+C";
    if (!result) return output;
    const l = endpoint(input.lower),
      r = endpoint(input.upper);
    let delta = plus(at(integral, r), minus(at(integral, l)));
    if (absolute) {
      if (!singleSign(p, l, r)) return output;
      delta = [(plus(r, minus(l))[0] < 0n ? -1n : 1n) * abs(delta[0]), delta[1]];
    }
    const [n, d] = delta;
    const value = Number(n) / Number(d);
    if (Math.abs(result.value - value) <= Math.max(2 * result.error, Math.abs(value) * 1e-12)) {
      output.exact = {
        tex: format([delta], input.variable),
        text: d === 1n ? String(n) : n + "/" + String(d),
      };
    }
  } catch {
    // Unsupported operations, large expressions and irrational endpoints
    // leave the independently computed numerical result intact.
  }
  return output;
}
