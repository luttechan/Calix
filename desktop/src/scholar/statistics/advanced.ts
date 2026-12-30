import { tx } from "../labels";
import { Matrix } from "ml-matrix";
import { finiteMatrix, factor } from "../math/algebra";
import { addAll, mean, finite } from "../math/numeric";
import { standardize } from "./regression";
import { gammaUpper, logGamma } from "./distributions";

export function normalCritical(level: number) {
  if (!(level > 0 && level < 1)) throw Error(tx("신뢰수준을 확인하세요."));
  let a = 0,
    b = 14;
  for (let i = 0; i < 64; i++) {
    const m = (a + b) * 0.5;
    if (gammaUpper(0.5, m * m * 0.5) < 1 - level) b = m;
    else a = m;
  }
  return (a + b) / 2;
}
const dot = (a: number[], b: number[]) => {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += a[i] * b[i];
  return t;
};
export function preparePredictors(x: number[][], y: number[]) {
  const n = x.length,
    k = x[0]?.length,
    p = k + 1;
  if (
    n < 3 ||
    y.length !== n ||
    n <= p ||
    n > 30000 ||
    k > 18 ||
    n * p * p > 3_200_000
  )
    throw Error(
      tx("관측 수가 모수 수보다 많아야 합니다. 최대 3만 행, 설명변수 18개이며 큰 표에서는 열 수를 줄이세요."),
    );
  if (
    !y.every((v) => Number.isFinite(v) && Math.abs(v) < 1e65) ||
    y.every((v) => v === y[0])
  )
    throw Error(tx("반응변수의 범위와 분산을 확인하세요."));
  if (!k) return { n, p, z: x.map(() => [1]), R: Matrix.eye(1), logScale: 0 };
  const { center, units, data } = standardize(x);
  const R = Matrix.eye(p);
  for (let j = 0; j < k; j++) {
    R.set(0, j + 1, -center[j] / units[j]);
    R.set(j + 1, j + 1, 1 / units[j]);
  }
  return {
    n,
    p,
    R,
    logScale: units.reduce((v, x) => v + Math.log(x), 0),
    z: data.map((r) => [1, ...r]),
  };
}

export function parameters(
  coef: number[],
  variance: Matrix,
  R: Matrix,
  level: number,
) {
  const b = finiteMatrix(R.mmul(Matrix.columnVector(coef))).to1DArray();
  const V = finiteMatrix(R.mmul(variance).mmul(R.transpose()));
  const q = normalCritical(level);
  return b.map((value, j) => {
    const se = finite(Math.sqrt(V.get(j, j))),
      z = finite(value / se);
    return {
      value,
      se,
      z,
      prob: gammaUpper(0.5, (z * z) / 2),
      low: value - q * se,
      high: value + q * se,
    };
  });
}
const invlogit = (s: number) =>
  s >= 0 ? 1 / (1 + Math.exp(-s)) : Math.exp(s) / (1 + Math.exp(s));
const softplus = (s: number) =>
  Math.max(0, s) + Math.log1p(Math.exp(-Math.abs(s)));
const unstable =
  "설명변수가 선형종속이거나 모형이 불안정합니다. 기준 범주와 중복 열을 확인하세요.";
const separation =
  "완전 분리 또는 준분리 가능성이 있습니다. 사건과 설명변수의 분포를 확인하세요.";
export type Family = "binomial" | "poisson";
export function glm(
  x: number[][],
  y: number[],
  family: Family,
  exposure?: number[],
  level = 0.95,
) {
  const logit = family === "binomial";
  if (logit && exposure) throw Error(tx("노출량은 포아송 회귀에만 사용합니다."));
  if (
    logit
      ? y.some((v) => v !== 0 && v !== 1)
      : y.some((v) => !Number.isInteger(v) || v < 0 || v > 1e9)
  )
    throw Error(
      logit
        ? tx("이항 반응은 0 또는 1로 지정하세요.")
        : tx("반응변수는 10억 이하의 음이 아닌 정수여야 합니다."),
    );
  const { n, p, z, R } = preparePredictors(x, y);
  if (
    exposure &&
    (exposure.length !== n ||
      !exposure.every((v) => v > 0 && v <= 1e60 && v >= 1e-60))
  )
    throw Error(tx("관측 시간이나 총 토큰 수는 양수여야 합니다."));
  const off = exposure ? exposure.map((v) => Math.log(v)) : Array(n).fill(0);
  const base = logit
    ? Math.log(mean(y) / (1 - mean(y)))
    : Math.log(addAll(y) / (exposure ? addAll(exposure) : n));
  const lconst = logit ? 0 : addAll(y.map((v) => logGamma(v + 1)));
  const likelihood = (b: number[]) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const t = dot(z[i], b) + off[i];
      v += logit ? -softplus(y[i] ? -t : t) : y[i] * t - Math.exp(t);
    }
    return v - lconst;
  };
  const work = (b: number[]) => {
    const score = Array<number>(p).fill(0);
    const eta = z.map((row, i) => dot(row, b) + off[i]);
    const mu = eta.map((t) => (logit ? invlogit(t) : Math.exp(t)));
    const weights = mu.map((m, i) => (logit ? m * invlogit(-eta[i]) : m));
    const A = Matrix.zeros(p, p);
    for (let i = 0; i < n; i++) {
      const r = z[i],
        w = weights[i],
        e = y[i] - mu[i];
      for (let j = 0; j < p; j++) {
        score[j] += e * r[j];
        const a = w * r[j];
        for (let k = 0; k <= j; k++) A.set(j, k, A.get(j, k) + a * r[k]);
      }
    }
    for (let j = 0; j < p; j++)
      for (let k = 0; k < j; k++) A.set(k, j, A.get(j, k));
    const m = factor(A, 1e-13);
    if (m.rank < p || m.condition > 1e12)
      throw Error(
        logit && Math.max(...b.map(Math.abs)) > 12 ? tx(separation) : tx(unstable),
      );
    const delta = m.solve(Matrix.columnVector(score)).to1DArray();
    return { mu, eta, weights, delta, slope: dot(score, delta), factor: m };
  };
  let b = [base, ...Array(p - 1).fill(0)],
    ll = likelihood(b);
  const nullLL = ll;
  let iter = 0;
  for (; iter < 80; iter++) {
    const { delta, slope } = work(b);
    if (
      Math.max(...delta.map(Math.abs)) <
      1e-9 * (1 + Math.max(...b.map(Math.abs)))
    )
      break;
    let a = 1,
      accepted = false;
    for (let i = 0; i < 40; i++) {
      const next = b.map((v, j) => v + a * delta[j]);
      const L = likelihood(next);
      if (
        Number.isFinite(L) &&
        L >= ll + 1e-4 * a * slope - 1e-12 * (1 + Math.abs(ll))
      ) {
        b = next;
        ll = L;
        accepted = true;
        break;
      }
      a *= 0.5;
    }
    if (!accepted)
      throw Error(
        tx("우도 최댓값을 찾지 못했습니다. 입력값과 노출량을 확인하세요."),
      );
  }
  if (iter >= 80)
    throw Error(
      logit
        ? tx(separation)
        : tx("추정이 수렴하지 않았습니다. 범주별 관측 건수와 0의 분포를 확인하세요."),
    );
  const { mu, weights, factor: f, eta } = work(b);
  if (logit && eta.every((t, i) => (y[i] ? t > 0 : t < 0)))
    throw Error(tx(separation));
  const coef = parameters(b, f.solve(Matrix.eye(p)), R, level);
  const pearson = y.map((v, i) =>
    weights[i] > 0 ? (v - mu[i]) / Math.sqrt(weights[i]) : 0,
  );
  const dispersion = addAll(pearson.map((v) => v * v)) / (n - p);
  const deviance = logit
    ? -2 * ll
    : 2 *
      addAll(
        y.map((v, i) =>
          v === 0 ? mu[i] : v * (Math.log(v) - eta[i]) - v + mu[i],
        ),
      );
  const lr = Math.max(0, 2 * (ll - nullLL));
  return {
    family,
    coef,
    mu,
    pearson,
    n,
    iter,
    df: n - p,
    dispersion,
    deviance: Math.max(0, deviance),
    ll,
    nullLL,
    aic: 2 * p - 2 * ll,
    bic: p * Math.log(n) - 2 * ll,
    lr,
    p: p > 1 ? gammaUpper((p - 1) / 2, lr / 2) : null,
  };
}

// Linear mixed model, one random intercept. Profile the variance ratio
// lambda = Var(intercept)/Var(error). In each block the mean component
// has inverse weight 1/(1+n_g lambda); deviations have unit weight.
// Sufficient statistics avoid forming an n x n covariance matrix.
export function randomIntercept(
  x: number[][],
  y: number[],
  labels: string[],
  reml = true,
  level = 0.95,
) {
  const { n, p, z, R, logScale } = preparePredictors(x, y);
  if (n !== labels.length || labels.some((s) => !s.trim()))
    throw Error(tx("각 관측에 개체 식별자가 필요합니다."));
  const ids = new Map<string, number[]>();
  labels.forEach((g, i) => {
    if (!ids.has(g)) ids.set(g, []);
    ids.get(g)!.push(i);
  });
  if (ids.size < 2 || ids.size === n || n - p < 2)
    throw Error(tx("서로 다른 개체 2개 이상과 반복 관측이 필요합니다."));
  if (ids.size * p * p > 360000)
    throw Error(tx("개체 수 초과. 설명변수 수를 줄이세요."));
  const center = mean(y),
    outcome = y.map((v) => v - center);
  const width = p + 1,
    base = Matrix.zeros(width, width);
  const groups = Array.from(ids.entries(), ([name, ix]) => {
    const N = ix.length;
    const means = Array.from({ length: width }, (_, j) =>
      mean(ix.map((i) => (j === p ? outcome[i] : z[i][j]))),
    );
    for (const i of ix) {
      const v = [...z[i], outcome[i]].map((u, j) => u - means[j]);
      for (let j = 1; j < width; j++)
        for (let k = 1; k <= j; k++)
          base.set(j, k, base.get(j, k) + v[j] * v[k]);
    }
    return { name, ix, N, means };
  });
  const total = addAll(outcome.map((u) => u * u));
  if (!(total > 0)) throw Error(tx("반응변수의 척도를 조정하세요."));
  const df = reml ? n - p : n;
  function fit(u: number) {
    const lambda = Math.expm1(u),
      S = base.clone();
    let ld = 0;
    for (const { N, means } of groups) {
      const weight = N / (1 + lambda * N);
      ld += Math.log1p(lambda * N);
      for (let j = 0; j < width; j++)
        for (let k = 0; k <= j; k++)
          S.set(j, k, S.get(j, k) + weight * means[j] * means[k]);
    }
    for (let j = 1; j < width; j++)
      for (let k = 0; k < j; k++) S.set(k, j, S.get(j, k));
    const cross = S.subMatrix(0, p - 1, 0, p - 1),
      res = S.getRow(p).slice(0, p);
    const f = factor(cross, 1e-14);
    if (f.rank !== p || f.condition > 1e13) return null;
    const b = f.solve(Matrix.columnVector(res)).to1DArray();
    const sse = S.get(p, p) - dot(b, res);
    if (!(sse > 1e-14 * total)) return null;
    const sigma2 = sse / df;
    const correction = reml
      ? addAll(f.s.map((v) => Math.log(v))) + 2 * logScale
      : 0;
    const ll =
      -0.5 * (df * (1 + Math.log(2 * Math.PI * sigma2)) + ld + correction);
    return { ll, lambda, sigma2, f, b, u };
  }
  const nullFit = fit(0);
  if (!nullFit)
    throw Error(tx("잔차분산이 0에 가깝거나 설명변수가 선형종속입니다."));
  let best = nullFit;
  // Coarse sweep followed by golden-section refinement. Keep the boundary
  // solution when the random intercept adds no identifiable variance.
  const test = (u: number) => {
    const v = fit(u);
    if (v && v.ll > best.ll) best = v;
    return v?.ll ?? -Infinity;
  };
  const cap = 20,
    step = 0.4;
  for (let i = 1; i <= cap / step; i++) test(i * step);
  let lo = Math.max(0, best.u - step),
    hi = Math.min(cap, best.u + step);
  const phi = (Math.sqrt(5) - 1) / 2;
  let l = hi - phi * (hi - lo),
    r = lo + phi * (hi - lo),
    vl = test(l),
    vr = test(r);
  for (let i = 0; i < 58; i++) {
    if (vl > vr) {
      hi = r;
      r = l;
      vr = vl;
      l = hi - phi * (hi - lo);
      vl = test(l);
    } else {
      lo = l;
      l = r;
      vl = vr;
      r = lo + phi * (hi - lo);
      vr = test(r);
    }
  }
  if (best.u >= cap - 0.0001)
    throw Error(tx("잔차가 지나치게 작아 분산비를 추정할 수 없습니다."));
  if (best.ll - nullFit.ll < 1e-10) best = nullFit;
  const { b, f, ll, sigma2, lambda } = best;
  const fixed = z.map((row) => dot(row, b) + center),
    fitted = fixed.slice();
  const effects = groups.map(({ name, ix, N }) => {
    const v = (sigma2 * lambda) / (1 + N * lambda),
      value =
        (lambda / (1 + N * lambda)) * addAll(ix.map((i) => y[i] - fixed[i]));
    for (const i of ix) fitted[i] += value;
    return { name, n: N, value, conditionalSD: Math.sqrt(v) };
  });
  b[0] += center;
  const cov = f.solve(Matrix.eye(p)).mul(sigma2);
  const coef = parameters(b, cov, R, level);
  return {
    reml,
    coef,
    n,
    ll,
    baseLL: nullFit.ll,
    fitted,
    fixed,
    resid: y.map((v, i) => v - fitted[i]),
    effects,
    variance: sigma2 * lambda,
    sigma2,
    icc: lambda / (1 + lambda),
    aic: reml ? null : 2 * (p + 2) - 2 * ll,
  };
}
