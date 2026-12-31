import { tx } from "../labels";
import { Matrix } from "ml-matrix";
import { addAll, mean, finite } from "../math/numeric";
import {
  parameters,
  preparePredictors,
  type randomIntercept,
} from "./advanced";

type BaseFit = ReturnType<typeof randomIntercept>;
export type MixedFit = BaseFit & {
  second?: Pick<BaseFit, "effects" | "variance" | "icc"> & { pairs: number };
};

function indices(values: string[], n: number) {
  if (values.length !== n || values.some((t) => !t.trim()))
    throw Error(tx("두 식별자에 값이 있는 행만 선택하세요."));
  const ids = new Map<string, number>();
  const counts: number[] = [];
  const codes = values.map((name) => {
    if (!ids.has(name)) {
      ids.set(name, ids.size);
      counts.push(0);
    }
    const g = ids.get(name)!;
    counts[g]++;
    return g;
  });
  if (counts.length < 2 || counts.length >= n)
    throw Error(
      tx("두 식별자 모두 서로 다른 값이 2개 이상이고 반복 관측이 있어야 합니다."),
    );
  return { names: [...ids.keys()], counts, codes, size: counts.length };
}
type Point = { u: number; v: number; value: number };
const bound = 20;
const clamp = (v: number) => Math.max(0, Math.min(bound, v));

// Profile both log variance ratios, including the exact zero-variance edges.
// Search the two one-dimensional submodels separately to avoid treating a
// projected simplex on a boundary as an interior solution.
function maximize(evaluate: (u: number, v: number) => number) {
  const f = (u: number, v: number): Point => {
    u = clamp(u);
    v = clamp(v);
    const value = evaluate(u, v);
    return { u, v, value: Number.isFinite(value) ? value : -Infinity };
  };
  const zero = f(0, 0);
  if (!Number.isFinite(zero.value))
    throw Error(tx("잔차가 0에 가깝거나 고정효과의 열이 선형종속입니다."));
  const grid = [0, 0.7, 2.1, 4, 6.5, 10, 14.5, bound];
  const coarse = grid.flatMap((u) => grid.map((v) => f(u, v)));
  const sort = (a: Point, b: Point) => b.value - a.value;
  function edge(axis: "u" | "v") {
    const line = coarse.filter((q) => (axis === "u" ? q.v === 0 : q.u === 0));
    let k = 0;
    for (let i = 1; i < line.length; i++)
      if (line[i].value > line[k].value) k = i;
    let best = line[k];
    const test = (t: number) => {
      const q = axis === "u" ? f(t, 0) : f(0, t);
      if (q.value > best.value) best = q;
      return q.value;
    };
    let a = grid[Math.max(k - 1, 0)],
      b = grid[Math.min(k + 1, grid.length - 1)];
    const phi = (Math.sqrt(5) - 1) * 0.5;
    let l = b - phi * (b - a),
      r = a + phi * (b - a),
      x = test(l),
      y = test(r);
    for (let j = 0; j < 43; j++) {
      if (x > y) {
        b = r;
        r = l;
        y = x;
        l = b - phi * (b - a);
        x = test(l);
      } else {
        a = l;
        l = r;
        x = y;
        r = a + phi * (b - a);
        y = test(r);
      }
    }
    return best;
  }
  const edges = [zero, edge("u"), edge("v")].sort(sort);
  const seed = coarse.sort(sort)[0];
  function simplex(origin: Point) {
    const b = (t: number) => t + (t >= bound - 1 ? -0.7 : 0.7);
    const set = [origin, f(b(origin.u), origin.v), f(origin.u, b(origin.v))];
    for (let i = 0; i < 180; i++) {
      set.sort(sort);
      const [a, b, c] = set;
      if (
        Math.max(
          Math.abs(a.u - b.u),
          Math.abs(a.v - b.v),
          Math.abs(a.u - c.u),
          Math.abs(a.v - c.v),
        ) < 2e-7
      )
        return a;
      const u = (a.u + b.u) / 2,
        v = (a.v + b.v) / 2;
      const reflect = (k: number) => f(u + k * (u - c.u), v + k * (v - c.v));
      const r = reflect(1);
      if (r.value > a.value) {
        const ext = reflect(2);
        set[2] = ext.value > r.value ? ext : r;
      } else if (r.value > b.value) set[2] = r;
      else {
        const t = r.value > c.value ? reflect(0.5) : reflect(-0.5);
        if (t.value > Math.max(c.value, r.value)) set[2] = t;
        else {
          set[1] = f((a.u + b.u) / 2, (a.v + b.v) / 2);
          set[2] = f((a.u + c.u) / 2, (a.v + c.v) / 2);
        }
      }
    }
    throw Error(
      tx("두 분산 성분이 분리되지 않습니다. 식별자 조합과 자료 분포를 확인하세요."),
    );
  }
  let best = simplex(seed);
  const edgeBest = edges[0];
  if (best.u === 0 || best.v === 0 || best.value < edgeBest.value + 1e-8) {
    const second = simplex(
      f(Math.max(edgeBest.u, 0.24), Math.max(edgeBest.v, 0.24)),
    );
    if (second.value > best.value) best = second;
  }
  if (best.value - edgeBest.value < 1e-8) best = edgeBest;
  if (best.value - zero.value < 1e-8) best = zero;
  if (best.u > bound - 1e-4 || best.v > bound - 1e-4)
    throw Error(
      tx("분산비의 안정적인 최댓값을 찾지 못했습니다. 모형과 잔차를 확인하세요."),
    );
  return { best, zero };
}

// Lower Cholesky factor of the augmented normal equations. The first q columns
// are penalized random effects, the next p the fixed effects, the last y.
function cholesky(L: Float64Array, width: number, n: number, q: number) {
  for (let i = 0; i < width; i++) {
    const row = i * width;
    for (let j = 0; j <= i; j++) {
      let v = L[row + j];
      for (let k = 0; k < j; k++) v -= L[row + k] * L[j * width + k];
      if (j === i) {
        if (!(v > (i < q ? 1e-10 : 1e-13 * n))) return false;
        L[row + i] = Math.sqrt(v);
      } else L[row + j] = v / L[j * width + j];
    }
  }
  return true;
}
function precisionInverse(
  L: Float64Array,
  width: number,
  start: number,
  size: number,
) {
  const inv = Matrix.zeros(size, size);
  for (let j = 0; j < size; j++)
    for (let i = j; i < size; i++) {
      let s = i === j ? 1 : 0;
      const row = (start + i) * width + start;
      for (let k = j; k < i; k++) s -= L[row + k] * inv.get(k, j);
      inv.set(i, j, s / L[row + i]);
    }
  return inv.transpose().mmul(inv);
}

/** y = Xb + A u + B v + e. Two independent crossed random intercepts.
 * Absorb the larger indicator block with a grouped Woodbury update. Factor
 * only the smaller block and fixed terms, never an n by n observation matrix.
 */
export function crossedIntercept(
  x: number[][],
  y: number[],
  first: string[],
  second: string[],
  reml = true,
  level = 0.95,
): MixedFit {
  const { n, p, z, R, logScale } = preparePredictors(x, y);
  const left = indices(first, n),
    right = indices(second, n);
  const swap = left.size < right.size;
  const [a, b] = swap ? [right, left] : [left, right];
  const q = b.size,
    t = q + p,
    w = t + 1,
    df = reml ? n - p : n;
  if (a.size > 5000 || q > 96 || n - p < 3)
    throw Error(
      tx("두 식별자의 수준 수는 작은 쪽 96개, 큰 쪽 5,000개까지입니다. 잔차 자유도는 3 이상이어야 합니다."),
    );
  const center = mean(y),
    scale = Math.sqrt(addAll(y.map((v) => (v - center) ** 2)) / n);
  if (!(scale > 0 && Number.isFinite(scale)))
    throw Error(tx("반응변수의 단위를 확인하세요."));
  const base = new Float64Array(w * w);
  const sums = Array.from({ length: a.size }, () => new Float64Array(w));
  for (let i = 0; i < n; i++) {
    const row = [...z[i], (y[i] - center) / scale],
      g = b.codes[i],
      v = sums[a.codes[i]];
    base[g * w + g]++;
    v[g]++;
    for (let j = 0; j <= p; j++) {
      const idx = q + j;
      v[idx] += row[j];
      base[idx * w + g] += row[j];
      for (let k = 0; k <= j; k++) base[idx * w + q + k] += row[j] * row[k];
    }
  }
  const nz = sums.map((v) =>
    Array.from({ length: w }, (_, i) => i).filter((j) => v[j] !== 0),
  );
  const pairs = nz.reduce((s, l) => s + l.filter((j) => j < q).length, 0);
  if (pairs <= a.size)
    throw Error(
      tx("두 식별자가 교차하지 않습니다. 같은 화자가 여러 문항에 답하고 같은 문항에 여러 화자가 답했는지 확인하세요."),
    );
  if (nz.reduce((s, l) => s + l.length ** 2, 0) > 2800000)
    throw Error(tx("두 식별자의 조합 수가 많습니다. 모형의 열 수를 줄이세요."));
  const L = new Float64Array(w * w);
  let lastU = -1,
    ldA = 0;
  const C = new Float64Array(w * w);
  const weights = new Float64Array(a.size);
  function profile(u: number, v: number) {
    const alpha = (Math.expm1(u) * a.size) / n;
    const beta = (Math.expm1(v) * q) / n,
      sb = Math.sqrt(beta);
    if (u !== lastU) {
      C.set(base);
      ldA = 0;
      lastU = u;
      for (let i = 0; i < a.size; i++) {
        const r = (weights[i] = alpha / (1 + alpha * a.counts[i]));
        if (!r) continue;
        ldA += Math.log1p(alpha * a.counts[i]);
        const s = sums[i],
          ix = nz[i];
        for (let j = 0; j < ix.length; j++) {
          const f = ix[j],
            val = s[f] * r,
            at = f * w;
          for (let k = 0; k <= j; k++) C[at + ix[k]] -= val * s[ix[k]];
        }
      }
    }
    L.set(C);
    for (let i = 0; i < w; i++) {
      const m = i < q ? beta : sb;
      for (let j = 0; j <= i && j < q; j++) L[i * w + j] *= m;
      if (i < q) L[i * w + i] += 1;
    }
    if (!cholesky(L, w, n, q)) return -Infinity;
    const sigma2 = (L[t * w + t] * scale) ** 2 / df;
    let ld = ldA + (reml ? 2 * logScale : 0);
    for (let j = 0; j < (reml ? t : q); j++) ld += 2 * Math.log(L[j * w + j]);
    return -0.5 * (df * (1 + Math.log(2 * Math.PI * sigma2)) + ld);
  }
  const { best, zero } = maximize(profile);
  const ll = finite(profile(best.u, best.v));
  const alpha = (Math.expm1(best.u) * a.size) / n,
    beta = (Math.expm1(best.v) * q) / n;
  const sigma2 = finite((L[t * w + t] * scale) ** 2 / df);
  const solution = Array(t).fill(0) as number[];
  for (let j = t - 1; j >= 0; j--) {
    let r = L[t * w + j] * scale;
    for (let k = j + 1; k < t; k++) r -= L[k * w + j] * solution[k];
    solution[j] = finite(r / L[j * w + j]);
  }
  const coefZ = solution.slice(q);
  const fixed = z.map((row) =>
    finite(center + addAll(row.map((v, j) => v * coefZ[j]))),
  );
  coefZ[0] += center;
  const coef = parameters(
    coefZ,
    precisionInverse(L, w, q, p).mul(sigma2),
    R,
    level,
  );
  const vB = precisionInverse(L, w, 0, q).mul(beta);
  const effectsB = b.names.map((name, j) => ({
    name,
    n: b.counts[j],
    value: finite(Math.sqrt(beta) * solution[j]),
    conditionalSD: finite(Math.sqrt(sigma2 * vB.get(j, j))),
  }));
  const residual = new Float64Array(a.size);
  for (let i = 0; i < n; i++)
    residual[a.codes[i]] += y[i] - fixed[i] - effectsB[b.codes[i]].value;
  const effectsA = a.names.map((name, i) => {
    const d = weights[i],
      sum = sums[i],
      keys = nz[i].filter((k) => k < q);
    let extra = 0;
    for (const j of keys)
      for (const k of keys) extra += sum[j] * sum[k] * vB.get(j, k);
    return {
      name,
      n: a.counts[i],
      value: finite(d * residual[i]),
      conditionalSD: finite(Math.sqrt(sigma2 * (d + d * d * extra))),
    };
  });
  const fitted = fixed.map((v, i) =>
    finite(v + effectsA[a.codes[i]].value + effectsB[b.codes[i]].value),
  );
  const total = 1 + alpha + beta;
  const [main, other] = swap ? [beta, alpha] : [alpha, beta];
  return {
    reml,
    coef,
    n,
    ll,
    baseLL: zero.value,
    fitted,
    fixed,
    resid: y.map((v, i) => v - fitted[i]),
    effects: swap ? effectsB : effectsA,
    variance: main * sigma2,
    sigma2,
    icc: main / total,
    second: {
      pairs,
      effects: swap ? effectsA : effectsB,
      variance: other * sigma2,
      icc: other / total,
    },
    aic: reml ? null : 2 * (p + 3) - 2 * ll,
  };
}
