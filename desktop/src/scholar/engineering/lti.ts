import { tx } from "../labels";
import { Matrix } from "ml-matrix";
import {
  finite,
  integer,
  lin,
  logSpan,
  number,
  pos,
  bisect,
  addAll,
  type Pt,
} from "../math/numeric";
import { eigen, finiteMatrix } from "../math/algebra";

export type Transfer = { num: number[]; den: number[] };
export type TestPlan = {
  lo: number;
  hi: number;
  duration: number;
  points: number;
  gain: number;
  closed: boolean;
};
function trim(a: number[]) {
  const k = a.findIndex((v) => v !== 0);
  return k < 0 ? [0] : a.slice(k);
}
function transfer(
  a: number[],
  b: number[],
  gain: number,
  closed: boolean,
): Transfer {
  const n = trim(a),
    d = trim(b);
  if (!d[0] || d.length === 1 || n.length > d.length || d.length > 10)
    throw Error(tx("분모 차수는 1 ~ 9차이고 분자 차수 이상이어야 합니다."));
  if (!n[0]) throw Error(tx("분자의 모든 계수가 0입니다."));
  const u = new Array<number>(d.length - n.length)
    .fill(0)
    .concat(n.map((x) => finite(x * gain)));
  const v = d.map((x, i) => x + (closed ? u[i] : 0));
  if (Math.abs(v[0]) < Math.max(Math.abs(d[0]), Math.abs(u[0])) * 1e-14)
    throw Error(tx("직달항으로 인해 폐루프 분모의 최고차항이 소거됩니다."));
  const den = v.map((t) => finite(t / v[0])),
    num = u.map((t) => finite(t / v[0]));
  if ([...den, ...num].some((t) => Math.abs(t) > 1e28))
    throw Error(
      tx("계수 크기 차이가 너무 큽니다. 시간 단위 또는 차수를 조정하세요."),
    );
  return { num, den };
}
function polynomial(coef: number[], w: number) {
  let a = 0,
    b = 0;
  for (const c of coef) [a, b] = [c - w * b, w * a];
  return { a, b };
}
export function frequency({ num, den }: Transfer, w: number) {
  const n = polynomial(num, w),
    d = polynomial(den, w);
  const nor = Math.hypot(d.a, d.b),
    amp = Math.hypot(n.a, n.b) / nor;
  if(nor>0 && Number.isFinite(nor) && n.a===0 && n.b===0)
    return { w, re:0, im:0, db:-Infinity, angle:NaN };
  const re = (n.a / nor) * (d.a / nor) + (n.b / nor) * (d.b / nor),
    im = (n.b / nor) * (d.a / nor) - (n.a / nor) * (d.b / nor);
  const valid = Number.isFinite(re + im + amp) && amp > 0 && nor > 0;
  return {
    w,
    re: valid ? re : NaN,
    im: valid ? im : NaN,
    db: valid ? 20 * Math.log10(amp) : NaN,
    angle: valid ? (Math.atan2(im, re) * 180) / Math.PI : NaN,
  };
}
function response(f: Transfer, frequencies: number[]) {
  let last = NaN;
  return frequencies.map((w) => {
    const a = frequency(f, w);
    let phase = a.angle;
    if (Number.isFinite(last + phase))
      phase += 360 * Math.round((last - phase) / 360);
    last = phase;
    return { ...a, phase };
  });
}
function margins(f: Transfer, freqs: number[]) {
  const r = response(f, freqs);
  const gain: { w: number; db: number }[] = [],
    phase: { w: number; deg: number }[] = [];
  for (const kind of ["db", "im"] as const) {
    const measure = (w: number) => frequency(f, w)[kind];
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1],
        b = r[i],
        v = a[kind],
        u = b[kind];
      if (!Number.isFinite(v + u) || (v === 0 && u === 0) || v * u > 0)
        continue;
      let w: number;
      try {
        w = v === 0 ? a.w : u === 0 ? b.w : bisect(measure, a.w, b.w, 1e-13);
      } catch {
        continue;
      }
      const q = frequency(f, w);
      if (!Number.isFinite(q.angle)) continue;
      if (kind === "db" && Math.abs(q.db) < 1e-6 && phase.at(-1)?.w !== w) {
        const angle = q.angle > 0 ? q.angle - 180 : q.angle + 180;
        phase.push({ w, deg: angle });
      } else if (
        kind === "im" &&
        q.re < 0 &&
        Math.abs(q.im / q.re) < 1e-6 &&
        gain.at(-1)?.w !== w
      )
        gain.push({ w, db: -q.db });
    }
  }
  return { gain, phase };
}
function companion(coef: number[]) {
  const n = coef.length - 1;
  const m = Matrix.zeros(n, n);
  for (let i = 0; i < n - 1; i++) m.set(i, i + 1, 1);
  for (let j = 0; j < n; j++) m.set(n - 1, j, -coef[n - j] / coef[0]);
  return m;
}
export function poles(a: number[]) {
  const coef = trim(a);
  if (coef.length === 1) return [];
  const out = eigen(companion(coef).to2DArray()).values;
  return out.map(({ re, im, error }) => {
    const mag = Math.hypot(re, im);
    return { re, im, mag, damping: mag === 0 ? null : -re / mag, error };
  });
}

// Scaling and squaring after reducing the infinity norm below 1/4.
// The small dense augmented exponential propagates a zero-order held input.
export function transition(a: Matrix, h: number) {
  const n = a.rows;
  const norm =
    Math.max(
      ...Array.from({ length: n }, (_, i) => addAll(a.getRow(i).map(Math.abs))),
    ) * h;
  const k = Math.max(0, Math.ceil(Math.log2(4 * norm)));
  if (k > 48 || !Number.isFinite(norm))
    throw Error(
      tx("모형의 시간 척도 차이가 큽니다. 관측 시간을 줄이거나 계수를 정규화하세요."),
    );
  const scaled = a.clone().mul(h / 2 ** k);
  let sum = Matrix.eye(n),
    term = Matrix.eye(n);
  for (let i = 1; i <= 19; i++) {
    term = term.mmul(scaled).mul(1 / i);
    sum.add(term);
  }
  for (let i = 0; i < k; i++) sum = finiteMatrix(sum.mmul(sum));
  return sum;
}
export function stepResponse(f: Transfer, points: number, duration: number) {
  integer(points, 100, 10000);
  pos(duration);
  const { num, den } = transfer(f.num,f.den,1,false),
    n = den.length - 1,
    A = companion(den);
  const aug = Matrix.zeros(n + 1, n + 1).setSubMatrix(A, 0, 0);
  aug.set(n - 1, n, 1);
  const D = num[0],
    C = Array.from({ length: n }, (_, i) => num[n - i] - den[n - i] * D);
  const M = transition(aug, duration / points)
    .to2DArray()
    .slice(0, n);
  let x = C.map(() => 0);
  const path: Pt[] = [];
  for (let j = 0; j <= points; j++) {
    const y = finite(
      D + addAll(C.map((c, i) => c * x[i])),
      tx("계단 응답이 발산합니다. 관측 시간을 줄이세요."),
    );
    if (Math.abs(y) > 1e45)
      throw Error(tx("응답이 표시 범위를 벗어났습니다. 관측 시간을 줄이세요."));
    path.push([(duration * j) / points, y]);
    if (j < points)
      x = M.map((row) => addAll(x.map((v, i) => row[i] * v)) + row[n]);
  }
  return path;
}
export function control(a: number[], b: number[], plan: TestPlan) {
  const { lo, hi, duration, points, gain, closed } = plan;
  number(lo, tx("최소 각주파수"), 1e-12, 1e12);
  number(hi, tx("최대 각주파수"), 1e-12, 1e12);
  pos(gain, tx("비례 이득"));
  const f = transfer(a, b, gain, closed),
    o = transfer(a, b, gain, false);
  const p = poles(f.den),
    zeros = poles(f.num);
  const right = Math.max(...p.map((z) => z.re));
  const borderline = p.some((z) => Math.abs(z.re) < 1e-9 * Math.max(1, z.mag));
  const stable =
    right > 0 && !p.every((z) => z.re <= 1e-9 * Math.max(1, z.mag))
      ? "불안정"
      : borderline
        ? "허수축 근접"
        : "점근 안정";
  const freq = logSpan(lo, hi, 1281);
  const sweep = response(f, freq);
  const margin = margins(o, freq);
  const step = stepResponse(f, points, duration);
  const dc =
    stable === "점근 안정" && f.den.at(-1) !== 0
      ? finite(f.num.at(-1)! / f.den.at(-1)!)
      : null;
  let rise: number | null = null,
    overshoot: number | null = null,
    settling: number | null = null;
  if (dc !== null && dc !== 0) {
    const normalized = step.map((t) => t[1] / dc);
    function first(threshold: number) {
      const i = normalized.findIndex((v) => v >= threshold);
      if (!i) return 0;
      if (i < 0) return null;
      return (
        step[i - 1][0] +
        ((duration / points) * (threshold - normalized[i - 1])) /
          (normalized[i] - normalized[i - 1])
      );
    }
    const t1 = first(0.1),
      t2 = first(0.9);
    if (t1 !== null && t2 !== null) rise = Math.max(0, t2 - t1);
    overshoot = Math.max(0, (Math.max(...normalized) - 1) * 100);
    let last = normalized.length - 1;
    while (last >= 0 && Math.abs(normalized[last] - 1) <= 0.02) last--;
    if (last < normalized.length - 2) settling = step[last + 1][0];
  }
  return {
    f,
    p,
    zeros,
    stable,
    sweep,
    margin,
    step,
    dc,
    rise,
    overshoot,
    settling,
  };
}
export function locus(a: number[], b: number[], gain: number) {
  const gains = lin(0, Math.sqrt(pos(gain)), 180).map((x) => x * x);
  return gains.flatMap((K) =>
    poles(transfer(a, b, K, true).den).map((z) => ({ K, ...z })),
  );
}
