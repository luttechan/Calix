import { at, minus, one, plus, ratio, times, zero, type Poly, type Q } from "./primitive";
import { asReal, polynomialRoots, quotient, rational, scale, squareRoot, type Surd } from "./realForm";

export type RootList = {
  all: boolean;
  roots: Surd[];
  discriminant?: Q;
  factors?: Poly[];
  squared?: Poly;
};

function gcd(a: bigint, b: bigint) {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function divisors(a: bigint) {
  const n = a < 0n ? -a : a;
  if (!n || n > 1_000_000n) throw Error();
  const items: bigint[] = [];
  for (let i = 1n; i * i <= n; i++) {
    if (n % i === 0n) {
      items.push(i);
      if (i * i !== n) items.push(n / i);
    }
  }
  return items;
}
function rationalRoot(p: Poly, budget: { remaining: number }): Q {
  if (!p[0][0]) return zero;
  const common = p.reduce((a, [, b]) => (a * b) / gcd(a, b), 1n);
  const integers = p.map(([n, d]) => n * (common / d));
  const content = integers.reduce(gcd);
  const top = divisors(integers[0] / content);
  const bottom = divisors(integers[integers.length - 1] / content);
  for (const m of bottom)
    for (const n of top) {
      if ((budget.remaining -= 1) < 0) throw Error();
      if (gcd(m, n) !== 1n) continue;
      for (const sign of [1n, -1n]) {
        const r = ratio(sign * n, m);
        if (!at(p, r)[0]) return r;
      }
    }
  throw Error();
}
function synthetic(p: Poly, root: Q): Poly {
  const lower = p.slice(1);
  for (let i = lower.length - 2; i >= 0; i--) lower[i] = plus(lower[i], times(root, lower[i + 1]));
  return lower;
}

// Return a complete real solution set, or leave the entire problem to another
// solver. A partial factorization cannot certify that no other roots exist.
export function factorRoots(p: Poly): RootList {
  if (p.length <= 3) return polynomialRoots(p);
  if (p.length > 9) throw Error();
  const budget = { remaining: 512 };
  const factors: Poly[] = [];
  const values: Surd[] = [];
  let remaining = p;
  let squared: Poly | undefined;
  while (remaining.length > 3) {
    if (remaining.length === 5 && !remaining[1][0] && !remaining[3][0] && !factors.length) {
      const sub = [remaining[0], remaining[2], remaining[4]];
      const candidates = polynomialRoots(sub).roots;
      if (candidates.every((r) => !r.radical)) {
        for (const r of candidates) {
          if (r.base[0] < 0n) continue;
          const v = squareRoot(r.base);
          values.push(v, scale(v, minus(one)));
        }
        squared = sub;
        break;
      }
    }
    const r = rationalRoot(remaining, budget);
    values.push(rational(r));
    factors.push([minus(r), one]);
    remaining = synthetic(remaining, r);
  }
  if (!squared) {
    factors.push(remaining);
    values.push(...polynomialRoots(remaining).roots);
  }
  const roots = Array.from(new Map(values.map((v) => [asReal(v).text, v])).values());
  return { all: false, roots, factors: factors.length ? factors : undefined, squared };
}

export function derivativeOf(p: Poly): Poly {
  return p.length === 1 ? [zero] : p.slice(1).map((v, i) => times(v, ratio(BigInt(i + 1))));
}
export function integralOf(p: Poly): Poly {
  return [zero, ...p.map((v, i) => quotient(v, ratio(BigInt(i + 1))))];
}
