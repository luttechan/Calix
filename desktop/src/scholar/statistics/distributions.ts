import { tx } from "../labels";
// Positive arguments only. Log-space normalisation and lower/upper tails
// evaluated separately avoid subtractive cancellation near a small p-value.
import { clamp, finite, integer, pos } from "../math/numeric";
const c = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028,
  771.3234287776531, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7,
];
export function logGamma(x: number): number {
  pos(x);
  if (x < 0.5) return logGamma(x + 1) - Math.log(x);
  const z = x - 1,
    t = z + 7.5;
  let sum = c[0];
  for (let i = 1; i < c.length; i++) sum += c[i] / (z + i);
  return (
    0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum)
  );
}
const nonzero = (x: number) => (Math.abs(x) < 1e-290 ? 1e-290 : x);
function betaFraction(a: number, b: number, x: number) {
  let C = 1,
    D = 1 / nonzero(1 - ((a + b) * x) / (a + 1)),
    F = D;
  for (let m = 1; m <= 2000; m++) {
    const t = a + 2 * m,
      u = (m * (b - m) * x) / ((t - 1) * t),
      v = (-(a + m) * (a + b + m) * x) / (t * (t + 1));
    D = 1 / nonzero(1 + u * D);
    C = nonzero(1 + u / C);
    F *= C * D;
    D = 1 / nonzero(1 + v * D);
    C = nonzero(1 + v / C);
    const delta = D * C;
    F *= delta;
    if (Math.abs(delta - 1) < 4e-15) return F;
  }
  throw Error(tx("불완전 베타 함수가 수렴하지 않습니다."));
}
export function incBeta(x: number, a: number, b: number) {
  pos(a);
  pos(b);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const top = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log1p(-x),
  );
  const r =
    x < (a + 1) / (a + b + 2)
      ? (top * betaFraction(a, b, x)) / a
      : 1 - (top * betaFraction(b, a, 1 - x)) / b;
  return clamp(finite(r), 0, 1);
}
export function tTwo(t: number, df: number) {
  pos(df);
  if (t === 0) return 1;
  const q = t * t;
  return q < df * 0.25
    ? 1 - incBeta(q / (df + q), 0.5, df / 2)
    : incBeta(df / (df + q), df / 2, 0.5);
}
export function tCritical(df: number, level = 0.95) {
  if (!(level > 0 && level < 1))
    throw Error(tx("신뢰수준은 0과 1 사이여야 합니다."));
  let lo = 0,
    hi = 2;
  while (tTwo(hi, df) > 1 - level) {
    if (hi > Math.sqrt(Number.MAX_VALUE)/2) throw Error(tx("숫자 범위를 넘었습니다."));
    hi *= 2;
  }
  for (let i = 0; i < 68; i++) {
    const mid = (lo + hi) / 2;
    if (tTwo(mid, df) > 1 - level) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export function fUpper(f: number, d1: number, d2: number) {
  if (f < 0) throw Error(tx("F 통계량을 계산하지 못했습니다."));
  return incBeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);
}
export function gammaUpper(a: number, x: number) {
  pos(a);
  if (x === 0) return 1;
  if (x === Infinity) return 0;
  if (!Number.isFinite(x) || x < 0)
    throw Error(tx("감마 함수의 인수가 올바르지 않습니다."));
  const p = Math.exp(a * Math.log(x) - x - logGamma(a));
  if (x < a + 1) {
    let v = 1 / a,
      s = v;
    for (let i = 1; i <= 3000; i++) {
      v *= x / (a + i);
      s += v;
      if (Math.abs(v) < 2e-15 * Math.abs(s)) return clamp(1 - p * s, 0, 1);
    }
  } else {
    let b = x + 1 - a,
      C = 1e290,
      D = 1 / nonzero(b),
      v = D;
    for (let i = 1; i <= 3000; i++) {
      const f = i * (a - i);
      b += 2;
      D = 1 / nonzero(f * D + b);
      C = nonzero(b + f / C);
      const diff = D * C;
      v *= diff;
      if (Math.abs(diff - 1) < 3e-15) return clamp(p * v, 0, 1);
    }
  }
  throw Error(tx("불완전 감마 함수가 수렴하지 않습니다."));
}
const logChoose = (n: number, k: number) =>
  logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
export function fisher(a: number, b: number, c: number, d: number) {
  for (const n of [a, b, c, d]) integer(n, 0, 1e7);
  const n = a + b + c + d,
    r = a + b,
    k = a + c;
  const L = Math.max(0, r + k - n),
    H = Math.min(r, k);
  if (H - L > 200000) throw Error(tx("정확 검정 표본 수가 너무 많습니다."));
  const base = logChoose(n, r);
  const observed = logChoose(k, a) + logChoose(n - k, r - a) - base;
  let logP = logChoose(k, L) + logChoose(n - k, r - L) - base,
    p = 0;
  for (let i = L; i <= H; i++) {
    if (logP <= observed + 1e-8) p += Math.exp(logP);
    if (i < H)
      logP += Math.log(((k - i) * (r - i)) / ((i + 1) * (n - k - r + i + 1)));
  }
  return clamp(p, 0, 1);
}
export function holm(ps: number[]) {
  const list = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const out = ps.slice();
  let top = 0;
  for (let j = 0; j < list.length; j++) {
    top = Math.max(top, Math.min(1, (list.length - j) * list[j].p));
    out[list[j].i] = top;
  }
  return out;
}
export function prng(seed: number) {
  let x = integer(seed, 0, 4294967295) >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
