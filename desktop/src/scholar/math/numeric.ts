import { tx } from "../labels";
import { mathInput } from "./localNumber";
export type Fx = (x: number) => number;
export type Pt = [number, number];
export type Extent = [number, number];
export function finite(
  x: number,
  message = tx("정의되지 않은 값입니다. 입력값과 범위를 확인하세요."),
) {
  if (!Number.isFinite(x)) throw Error(message);
  return x;
}
export function number(
  raw: string | number,
  label = tx("입력값"),
  lo = -Infinity,
  hi = Infinity,
) {
  const s = (typeof raw === "number" ? String(raw) : mathInput(raw).trim()).replaceAll("−", "-");
  if (
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(s) ||
    !Number.isFinite(Number(s))
  )
    throw Error(tx("{0}을 숫자로 입력하세요.", label));
  const x = Number(s);
  if (x < lo || x > hi)
    throw Error(
      tx("{0} 범위 {1} ~ {2}", label, Number.isFinite(lo) ? lo : "−∞", Number.isFinite(hi) ? hi : "∞"),
    );
  return x;
}
export function pos(x: number, label = tx("입력값")) {
  if (!Number.isFinite(x) || x <= 0)
    throw Error(tx("{0}은 0보다 커야 합니다.", label));
  return x;
}
export function integer(x: number, lo: number, hi: number) {
  if (!Number.isInteger(x) || x < lo || x > hi)
    throw Error(tx("{0} ~ {1} 사이의 정수를 입력하세요.", lo, hi));
  return x;
}
function position(a: number, b: number, i: number, n: number) {
  if (i === n - 1) return b;
  const t = i / (n - 1);
  return Number.isFinite(b - a) ? a + (b - a) * t : a * (1 - t) + b * t;
}
export function sample(f: Fx, a: number, b: number, n = 401): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const x = position(a, b, i, n);
    return [x, f(x)];
  });
}
export function addAll(xs: number[]) {
  let total = 0,
    c = 0;
  for (const x of xs) {
    const t = total + x;
    c += Math.abs(total) >= Math.abs(x) ? (total - t) + x : (x - t) + total;
    total = t;
  }
  return total + c;
}
export function lin(a: number, b: number, n = 401) {
  return Array.from({ length: n }, (_, i) => position(a, b, i, n));
}
export function logSpan(lo: number, hi: number, n = 401) {
  if (lo <= 0 || hi <= lo)
    throw Error(tx("로그 축은 양수 구간을 오름차순으로 지정하세요."));
  return lin(Math.log10(lo), Math.log10(hi), n).map((x) => 10 ** x);
}
export function attempt<T>(
  run: () => T,
): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: run() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
export function slope(f: Fx, x: number) {
  const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(x)),
    y = finite(f(x));
  const a = f(x - h),
    b = f(x + h),
    c = f(x - h / 2),
    d = f(x + h / 2);
  const v = finite(((4 * (d - c)) / h - (b - a) / (2 * h)) / 3);
  // At a vertical tangent, left and right agree but both slopes keep growing.
  const change = Math.abs(d - c);
  if(change > 0.55*Math.abs(b-a) + 32*Number.EPSILON*Math.abs(y)) {
    const finer = Math.abs(f(x+h/8)-f(x-h/8));
    const finest = Math.abs(f(x+h/32)-f(x-h/32));
    if(finer>change*0.3 && finest>finer*0.3)
      throw Error(tx("유한한 기울기를 구할 수 없습니다."));
  }
  // A symmetric step can cancel in the second difference. The gap must shrink too.
  if (Math.abs(d - c) > 0.9 * Math.abs(b - a) + 16 * Number.EPSILON * Math.abs(y) &&
      Math.abs(f(x+h/8) - f(x-h/8)) > 0.9 * Math.abs(d - c))
    throw Error(tx("좌우 기울기가 다릅니다."));
  if (
    Math.abs(c + d - 2 * y) >
    Math.abs(a + b - 2 * y) * 0.43 +
      1e-8 * h +
      Number.EPSILON * Math.abs(y) * 16
  )
    throw Error(tx("좌우 기울기가 다릅니다."));
  return v;
}
// Composite adaptive Simpson with a relative budget and a hard subdivision limit.
// Start on multiple independent panels to reduce aliasing on periodic signals.
export function integrate(f: Fx, a: number, b: number, tol = 1e-8) {
  let calls = 0;
  if (!Number.isFinite(a + b) || !(tol > 0))
    throw Error(tx("적분 범위를 확인하세요."));
  if (a === b) return { value: 0, error: 0, calls: 0 };
  const get = (x: number) => {
    if (++calls > 60000) throw Error(tx("수렴하지 않습니다. 구간을 나누세요."));
    return finite(f(x), tx("적분 구간에 정의되지 않은 점이 있습니다."));
  };
  const simp = (h: number, u: number, m: number, v: number) =>
    (h / 6) * (u + 4 * m + v);
  let error = 0;
  function step(
    l: number,
    r: number,
    u: number,
    m: number,
    v: number,
    area: number,
    budget: number,
    depth: number,
  ): number {
    const mid = (l + r) / 2,
      p = get((l + mid) / 2),
      q = get((mid + r) / 2);
    const left = simp(mid - l, u, p, m),
      right = simp(r - mid, m, q, v),
      change = (left + right - area) / 15;
    if (Math.abs(change) <= budget) {
      error += Math.abs(change);
      return left + right + change;
    }
    if (depth <= 0)
      throw Error(tx("적분이 수렴하지 않습니다. 특이점이나 구간을 확인하세요."));
    return (
      step(l, mid, u, p, m, left, budget / 2, depth - 1) +
      step(mid, r, m, q, v, right, budget / 2, depth - 1)
    );
  }
  function panels(n: number) {
    let l = a,
      u = get(a);
    const parts = [];
    for (let i = 1; i <= n; i++) {
      const r = i === n ? b : a + ((b - a) * i) / n,
        v = get(r),
        m = get((l + r) / 2),
        area = simp(r - l, u, m, v);
      parts.push(step(l, r, u, m, v, area, tol * (1 / n + Math.abs(area)), 22));
      u = v;
      l = r;
    }
    return finite(addAll(parts));
  }
  const check = panels(13);
  error = 0;
  const value = panels(17);
  if (Math.abs(check - value) > 10 * (error + tol * (1 + Math.abs(value))))
    throw Error(tx("구간 분할에 따라 적분값이 달라집니다. 범위를 줄이세요."));
  return { value, error: Math.max(error, Math.abs(check - value)), calls };
}
export function bisect(f: Fx, a: number, b: number, tol = 1e-11) {
  let u = finite(f(a)),
    v = finite(f(b));
  if (u === 0) return a;
  if (v === 0) return b;
  if (Math.sign(u) === Math.sign(v))
    throw Error(tx("양 끝에서 함수의 부호가 달라야 합니다."));
  let best = Math.abs(u) < Math.abs(v) ? a : b,
    res = Math.min(Math.abs(u), Math.abs(v));
  const initial = res;
  const initialFar=Math.max(Math.abs(u),Math.abs(v));
  for (let i = 0; i < 90; i++) {
    const m = a + (b - a) / 2,
      y = finite(f(m));
    if (Math.abs(y) < res) {
      best = m;
      res = Math.abs(y);
    }
    if (y === 0) return m;
    if (
      m === a ||
      m === b ||
      (Math.abs(b - a) <= tol * (1 + Math.abs(m)) && res < 1e-10)
    )
      break;
    if (Math.sign(y) === Math.sign(u)) {
      a = m;
      u = y;
    } else {
      b = m;
      v = y;
    }
  }
  // A zero can already be the best representable sample (sin(30°) - 1/2).
  // Still require the residual on the other side of the bracket to contract.
  const far = Math.max(Math.abs(u),Math.abs(v));
  const nearEnd = res <= initialFar * 1e-10 && far < initialFar * 1e-4;
  if (res > Math.max(1e-10, 1e-6 * initial) || (res >= initial && !nearEnd))
    throw Error(tx("부호 변화가 불연속점일 수 있습니다."));
  return best;
}
function minimize(f: Fx, l: number, r: number) {
  for (let i = 0; i < 60; i++) {
    const a = l + (r - l) / 3,
      b = r - (r - l) / 3;
    if (Math.abs(f(a)) < Math.abs(f(b))) r = b;
    else l = a;
  }
  return (l + r) / 2;
}
export function roots(f: Fx, a: number, b: number, n = 1001) {
  if (!(a < b)) throw Error(tx("시작값보다 끝값이 커야 합니다."));
  const pts = sample(f, a, b, n),
    out: number[] = [];
  const add = (x: number) => {
    if (
      Number.isFinite(x) &&
      (!out.length || Math.abs(out[out.length - 1] - x) > (b - a) * 1e-7)
    )
      out.push(x);
  };
  let entire = true;
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    if (y !== 0) entire = false;
    if (!Number.isFinite(y)) continue;
    if (y === 0) {
      if (pts[i - 1]?.[1] !== 0 && pts[i + 1]?.[1] !== 0) add(x);
      if (out.length >= 128) break;
      continue;
    }
    if (!i) continue;
    const [l, z] = pts[i - 1];
    if (!Number.isFinite(z) || !z) continue;
    if (Math.sign(z) !== Math.sign(y)) {
      try {
        add(bisect(f, l, x));
      } catch {
        /* gaps are not zeros */
      }
    } else if (
      i < n - 1 &&
      Math.abs(y) < Math.abs(z) &&
      Math.abs(y) <= Math.abs(pts[i + 1][1]) &&
      Math.sign(pts[i + 1][1]) === Math.sign(y)
    ) {
      const best = minimize(f, l, pts[i + 1][0]),
        res = Math.abs(f(best));
      if (res < 1e-9 * Math.min(Math.abs(z), Math.abs(pts[i + 1][1])))
        add(best);
    }
    if (out.length >= 128) break;
  }
  if (entire)
    throw Error(tx("모든 표본에서 값이 0입니다. 고립된 근을 구할 수 없습니다."));
  return out;
}
export type VectorField = (t: number, v: number[]) => number[];
export function rk4(
  f: VectorField,
  t0: number,
  u: number[],
  t1: number,
  steps = 500,
) {
  integer(steps, 1, 50000);
  const h = (t1 - t0) / steps;
  if(!Number.isFinite(h) || !h || t0+h/2===t0 || t1-h/2===t1 ||
      u.some(x=>!Number.isFinite(x))) throw Error(tx("시간 범위와 초깃값을 확인하세요."));
  const at = (w: number[], k: number[], factor: number) =>
    w.map((x, i) => x + h * k[i] * factor);
  const data = [{ t: t0, v: u.slice() }];
  let y = u.slice();
  for (let i = 0; i < steps; i++) {
    const t = t0 + h * i;
    const a = f(t, y),
      b = f(t + h / 2, at(y, a, 0.5)),
      c = f(t + h / 2, at(y, b, 0.5)),
      d = f(t + h, at(y, c, 1));
    y = y.map((v, j) =>
      finite(
        v + (h * (a[j] + 2 * b[j] + 2 * c[j] + d[j])) / 6,
        tx("수치 해가 발산합니다. 간격이나 초기값을 바꾸세요."),
      ),
    );
    if (y.some((v) => Math.abs(v) > 1e100))
      throw Error(tx("해가 발산합니다. 시간 간격을 줄이세요."));
    data.push({ t: i === steps - 1 ? t1 : t0 + (i + 1) * h, v: y });
  }
  return data;
}
export function fmt(value: number, n = 7) {
  if (!Number.isFinite(value))
    return value === Infinity ? "∞" : value === -Infinity ? "−∞" : "—";
  if (value === 0) return "0";
  if (Math.abs(value) >= 1e8 || Math.abs(value) < 1e-5)
    return value
      .toExponential(n - 1)
      .replace(/\.?0+e/, "e")
      .replace("e+", "e");
  return Number(value.toPrecision(n)).toString();
}
export function engineering(x: number, digits = 10) {
  if (!Number.isFinite(x) || x === 0) return fmt(x);
  let p = 3 * Math.floor(Math.log10(Math.abs(x)) / 3);
  if (p < -321) return fmt(x, digits);
  let m = Number((x / 10 ** p).toPrecision(digits));
  if (Math.abs(m) >= 1000) {
    m /= 1000;
    p += 3;
  }
  return String(m) + (p ? "e" + p : "");
}
export const clamp = (x: number, a: number, b: number) =>
  Math.min(b, Math.max(x, a));
export function quartile(sorted: number[], p: number) {
  const idx = (sorted.length - 1) * p,
    k = Math.floor(idx);
  return sorted[k] + (idx - k) * ((sorted[k + 1] ?? sorted[k]) - sorted[k]);
}
export function mean(xs: number[]) {
  return addAll(xs) / xs.length;
}
export function sd(xs: number[]) {
  const m = mean(xs);
  return Math.sqrt(addAll(xs.map((x) => (x - m) ** 2)) / (xs.length - 1));
}
