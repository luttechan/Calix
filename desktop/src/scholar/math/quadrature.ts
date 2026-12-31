import { tx } from "../labels";
import { addAll, type Fx } from "./numeric";

// Positive abscissae for the nested Gauss 7 / Kronrod 15 rules on [-1,1].
// Odd indices and the origin are shared. No sample is taken at an endpoint.
const nodes = [
  0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945, 0.5860872354676911,
  0.4058451513773972, 0.20778495500789847,
];
const wk = [
  0.022935322010529225, 0.06309209262997855, 0.10479001032225018, 0.14065325971552592, 0.1690047266392679,
  0.1903505780647854, 0.2044329400752989, 0.20948214108472782,
];
const wg = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];

type Panel = { l: number; r: number; value: number; error: number; scale: number };
export type QuadSettings = {
  points?: number[];
  hints?: number[];
  period?: number;
  maxCalls?: number;
  near?: (endpoint: number) => Fx | undefined;
};
export type Quadrature = {
  value: number;
  error: number;
  calls: number;
  panels: number;
  singular: boolean;
  infinite: boolean;
  cycles: number;
};

function convergence(): never {
  throw Error(tx("수렴을 확인할 수 없습니다. 특이점과 적분 구간을 확인하세요."));
}
function checked(x: number) {
  if (!Number.isFinite(x)) convergence();
  return x;
}

function panel(f: Fx, l: number, r: number): Panel {
  const half = (r - l) / 2,
    c = l + half;
  if (!(l < c && c < r)) convergence();
  const mid = checked(f(c));
  let hi = wk[7] * mid,
    lo = wg[3] * mid,
    mag = Math.abs(hi);
  const values: number[] = [];
  for (let i = 0; i < 7; i++) {
    const h = half * nodes[i];
    const left = checked(f(c - h)),
      right = checked(f(c + h));
    values.push(left, right);
    hi += wk[i] * (left + right);
    mag += wk[i] * (Math.abs(left) + Math.abs(right));
    if (i % 2) lo += wg[i >> 1] * (left + right);
  }
  // The absolute deviation makes a near-constant panel cheap without treating
  // an isolated jump or a large cancellation as a high-accuracy estimate.
  const mean = hi / 2;
  let variation = wk[7] * Math.abs(mid - mean);
  for (let i = 0; i < 7; i++) {
    variation += wk[i] * (Math.abs(values[2 * i] - mean) + Math.abs(values[2 * i + 1] - mean));
  }
  const diff = Math.abs(hi - lo);
  const scaled = variation ? variation * Math.min(1, ((200 * diff) / variation) ** 1.5) : 0;
  const error = Math.max(diff, scaled, mag * 40 * Number.EPSILON) * half;
  return { l, r, value: checked(hi * half), scale: checked(mag * half), error: checked(error) };
}

function adaptive(f: Fx, l: number, r: number, tol: number, seeds = 4) {
  if (!(r > l && Number.isFinite(r - l))) convergence();
  const queue: Panel[] = [];
  let total = 0,
    error = 0,
    scale = 0;
  function include(left: number, right: number) {
    const p = panel(f, left, right);
    queue.push(p);
    total += p.value;
    error += p.error;
    scale += p.scale;
  }
  let last = l;
  for (let i = 1; i <= seeds; i++) {
    const next = i === seeds ? r : l + (r - l) * (i / seeds);
    include(last, next);
    last = next;
  }
  // Refine the worst interval first. Do not accept the principal value of a
  // pole, or a sum whose requested precision is below the round-off floor.
  // For a small integrand, a fixed floor of 1 can mask a divergent tail.
  // Retain absolute tolerance for cancellation within an order-one integral.
  const tolerance = (v: number) => tol * Math.max(Math.min(1, scale), Math.abs(v));
  while (error > tolerance(total)) {
    if (queue.length >= 1536 || error <= 10 * Number.EPSILON * scale) convergence();
    let worst = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].error > queue[worst].error) worst = i;
    const old = queue[worst];
    queue[worst] = queue[queue.length - 1];
    queue.pop();
    total -= old.value;
    error -= old.error;
    scale -= old.scale;
    const m = old.l + (old.r - old.l) / 2;
    include(old.l, m);
    include(m, old.r);
  }
  const result = checked(addAll(queue.map((p) => p.value)));
  const estimated = checked(addAll(queue.map((p) => p.error)));
  if (estimated > 1.01 * tolerance(result)) convergence();
  return { value: result, error: estimated, panels: queue.length };
}

// When the kernel is a single sinusoid we can test half waves instead of
// undersampling a rapidly oscillating tail. Euler acceleration is used only
// after the alternating terms decrease and two overlap estimates agree.
function alternating(values: number[]) {
  const row = values.slice();
  let value = 0,
    weight = 0.5;
  for (let n = row.length; n; n--) {
    value += weight * row[0];
    for (let j = 0; j + 1 < n; j++) row[j] += row[j + 1];
    weight *= 0.5;
  }
  return value;
}

export function quadrature(
  f: Fx,
  from: number,
  to: number,
  tol = 1e-8,
  options: QuadSettings = {},
): Quadrature {
  const infinite = !Number.isFinite(from) || !Number.isFinite(to);
  if (
    Number.isNaN(from) ||
    Number.isNaN(to) ||
    !(tol >= 1e-13 && tol <= 0.1) ||
    (from === to && infinite)
  )
    throw Error(tx("적분 범위를 확인하세요."));
  if (from === to)
    return { value: 0, error: 0, calls: 0, panels: 0, singular: false, infinite: false, cycles: 0 };
  const sign = from < to ? 1 : -1;
  const lo = Math.min(from, to),
    hi = Math.max(from, to);
  const cuts = options.points || [];
  if (cuts.length > 32 || cuts.some((x) => !Number.isFinite(x) || !(x > lo && x < hi)))
    throw Error(tx("분할점은 적분 구간 안에 32개까지 지정할 수 있습니다."));
  const fixed = [...cuts, ...(lo < 0 && hi > 0 ? [0] : [])];
  for (const h of options.hints ?? []) {
    if (
      lo < h &&
      h < hi &&
      fixed.every((x) => Math.abs(x - h) > 8 * Number.EPSILON * Math.max(1, Math.abs(h)))
    )
      fixed.push(h);
  }
  const boundaries = [lo, ...new Set(fixed.sort((a, b) => a - b)), hi];
  let calls = 0,
    panels = 0,
    singular = false,
    cycles = 0;
  const cap = options.maxCalls ?? 100000;
  const read = (x: number, sample = f) => {
    if (++calls > cap || !Number.isFinite(x)) convergence();
    return sample(x);
  };
  const budget = tol / Math.max(2, 2 * (boundaries.length - 1));
  const values: number[] = [],
    errors: number[] = [];
  const record = (res: ReturnType<typeof adaptive>) => {
    values.push(res.value);
    errors.push(res.error);
    panels += res.panels;
  };
  function segment(l: number, r: number, limit: number) {
    const left = !Number.isFinite(read(l)),
      right = !Number.isFinite(read(r));
    if (!left && !right) return adaptive(read, l, r, limit);
    singular = true;
    // Split before changing variables so a finite opposite endpoint stays
    // well conditioned and no pole is cancelled against the other side.
    const half = (r - l) / 2;
    const side = (start: number, inward: number, open: boolean) => {
      if (!open)
        return adaptive(
          read,
          Math.min(start, start + inward),
          Math.max(start, start + inward),
          limit / 2,
          2,
        );
      const shifted = options.near?.(start);
      return adaptive(
        (t) => {
          const dx = inward * t * t;
          if (!dx || (!shifted && start + dx === start)) convergence();
          const y = shifted ? read(dx, shifted) : read(start + dx);
          return y * (2 * t * Math.abs(inward));
        },
        0,
        1,
        limit / 2,
        2,
      );
    };
    const a = side(l, half, left),
      b = side(r, -half, right);
    return { value: a.value + b.value, error: a.error + b.error, panels: a.panels + b.panels };
  }
  function waves(start: number, direction: number, step: number) {
    const terms: number[] = [];
    let err = 0;
    for (let k = 0; k < 88; k++) {
      const a = start + direction * k * step,
        b = start + direction * (k + 1) * step;
      const term = segment(Math.min(a, b), Math.max(a, b), Math.max(2e-14, budget / 48));
      panels += term.panels;
      cycles++;
      terms.push(term.value);
      err += term.error;
      if (k < 11 || k % 4 !== 3) continue;
      const scale = budget * Math.max(1, Math.abs(addAll(terms)));
      const recent = terms.slice(-4);
      if (
        recent.every((x) => Math.abs(x) < scale / 12) &&
        recent.some((x) => x === 0) &&
        terms.slice(-8).every((x) => Math.abs(x) < scale / 6)
      ) {
        values.push(addAll(terms));
        errors.push(err + Math.max(...recent.map(Math.abs)));
        return;
      }
      const rest = terms.slice(4);
      if (
        rest.some(
          (v, i) =>
            i &&
            (Math.sign(v) === Math.sign(rest[i - 1]) ||
              Math.abs(v) >= Math.abs(rest[i - 1]) * (1 - 1e-10)),
        )
      )
        continue;
      if (rest.length < 16) continue;
      const estimate = alternating(rest);
      const change = Math.max(
        Math.abs(estimate - alternating(rest.slice(0, -4))),
        Math.abs(estimate - (rest[0] + alternating(rest.slice(1)))),
      );
      if (change * 4 + err <= scale) {
        values.push(addAll(terms.slice(0, 4)) + estimate);
        errors.push(change * 4 + err);
        return;
      }
    }
    convergence();
  }
  function tail(start: number, direction: number) {
    const width = Math.max(1, Math.abs(start));
    const stop = start + direction * width;
    if (options.period && Number.isFinite(options.period) && options.period > 0) {
      waves(start, direction, options.period / 2);
      return;
    }
    record(segment(Math.min(start, stop), Math.max(start, stop), budget));
    // x = start +/- width/t covers the entire remaining half-line. t=0
    // is never sampled. Independent half-lines reject symmetric divergence.
    record(adaptive((t) => (read(start + direction * (width / t)) * width) / t / t, 0, 1, budget, 6));
  }
  for (let i = 1; i < boundaries.length; i++) {
    const a = boundaries[i - 1],
      b = boundaries[i];
    if (a === -Infinity) tail(b, -1);
    else if (b === Infinity) tail(a, 1);
    else record(segment(a, b, budget));
  }
  const value = checked(sign * addAll(values)),
    error = checked(addAll(errors));
  if (error > tol * Math.max(1, Math.abs(value))) convergence();
  return { value, error, calls, panels, singular, infinite, cycles };
}
