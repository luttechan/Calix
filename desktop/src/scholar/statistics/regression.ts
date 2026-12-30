import { tx } from "../labels";
import { Matrix } from "ml-matrix";
import { factor, finiteMatrix } from "../math/algebra";
import { addAll, mean, sd, finite, clamp } from "../math/numeric";
import { fUpper, tCritical, tTwo } from "./distributions";

// Solve on centred, scaled columns for stability. R transforms coefficients
// and their covariance back to the original units, including the intercept.
export function standardize(x: number[][], scale = true) {
  const n = x.length,
    k = x[0]?.length;
  if (!k || n < 2 || k > 30 || n > 30000 || n * k > 420000)
    throw Error(
      tx("설명변수는 1 ~ 30개, 자료는 2 ~ 30,000행과 42만 칸 이내로 선택하세요."),
    );
  if (
    x.some(
      (r) =>
        r.length !== k ||
        r.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e70),
    )
  )
    throw Error(tx("입력 행렬에 누락되거나 잘못된 값이 있습니다."));
  const cols = Array.from({ length: k }, (_, j) => x.map((r) => r[j]));
  const center = cols.map(mean);
  const sds = cols.map((v) => sd(v));
  const zero = sds.findIndex(
    (v, i) => !(v > 0) || cols[i].every((t) => t === cols[i][0]),
  );
  if (zero !== -1)
    throw Error(tx("{0}번째 변수의 분산이 0입니다. 상수열을 제외하세요.", zero + 1));
  const units = scale ? sds : sds.map(() => 1);
  return {
    n,
    k,
    center,
    units,
    data: x.map((r) => r.map((v, j) => (v - center[j]) / units[j])),
  };
}

export function ols(x: number[][], y: number[], hc3 = false, level = 0.95) {
  const { n, k, data, center, units } = standardize(x);
  const p = k + 1,
    df = n - p;
  if (df < 1 || y.length !== n || y.some((v) => !Number.isFinite(v)))
    throw Error(
      tx("반응변수를 포함한 완전한 행이 설명변수 수보다 2개 이상 많아야 합니다."),
    );
  const z = new Matrix(data.map((r) => [1, ...r]));
  const { rank, condition, solve, scaled, U } = factor(z);
  if (rank < p)
    throw Error(
      tx("설명변수들이 선형종속입니다. 중복 열이나 더미 변수의 기준 범주를 한 개 제외하세요."),
    );
  const ybar = mean(y),
    yc = y.map((v) => v - ybar);
  const sst = addAll(yc.map((v) => v * v));
  if (!(sst > 0) || y.every((v) => v === y[0]))
    throw Error(tx("반응변수의 분산이 0입니다."));
  const b = solve(Matrix.columnVector(yc));
  const fit = z.mmul(b).to1DArray(),
    fitted = fit.map((v) => v + ybar);
  const resid = yc.map((v, i) => v - fit[i]);
  const sse = addAll(resid.map((v) => v * v)),
    mse = sse / df;
  const saturated = sse <= sst * (Math.max(p, n) * Number.EPSILON) ** 2;
  const r2 = clamp(1 - sse / sst, 0, 1);
  const R = Matrix.eye(p);
  for (let j = 0; j < k; j++) {
    R.set(0, j + 1, -center[j] / units[j]);
    R.set(j + 1, j + 1, 1 / units[j]);
  }
  const coef = finiteMatrix(R.mmul(b)).to1DArray();
  coef[0] += ybar;
  const lev = Array.from({ length: n }, (_, i) =>
    clamp(addAll(U.getRow(i).map((v) => v * v)), 0, 1),
  );
  const bread = scaled.mmul(scaled.transpose());
  const vif = units.map((_, j) => bread.get(j + 1, j + 1) * (n - 1));
  if (hc3 && lev.some((h) => 1 - h < 1e-10))
    throw Error(tx("레버리지가 1인 행이 있어 HC3를 계산할 수 없습니다."));
  let variance: Matrix;
  if (hc3) {
    const hats = z.mmul(bread);
    for (let i = 0; i < n; i++) hats.mulRow(i, resid[i] / (1 - lev[i]));
    variance = hats.transpose().mmul(hats);
  } else variance = bread.clone().mul(mse);
  const cov = finiteMatrix(R.mmul(variance).mmul(R.transpose()));
  const critical = tCritical(df, level);
  const coefficients = coef.map((estimate, j) => {
    const s = Math.sqrt(Math.max(0, cov.get(j, j)));
    const usable = !saturated && s > 0;
    const t = usable ? estimate / s : null;
    return {
      estimate,
      se: usable ? s : null,
      t,
      p: t === null ? null : tTwo(t, df),
      low: usable ? estimate - critical * s : null,
      high: usable ? estimate + critical * s : null,
      vif: j ? vif[j - 1] : null,
    };
  });
  const obs = resid.map((e, i) => {
    const h = lev[i],
      std = saturated || 1 - h < 1e-10 ? null : e / Math.sqrt(mse * (1 - h));
    return {
      fitted: fitted[i],
      resid: e,
      leverage: h,
      std,
      cook: std === null ? null : (std ** 2 * h) / (p * (1 - h)),
    };
  });
  const F = saturated ? null : Math.max(0, (sst - sse) / k / mse);
  const ll = saturated
    ? null
    : (-n / 2) * (1 + Math.log((2 * Math.PI * sse) / n));
  return {
    n,
    k,
    p,
    df,
    condition,
    r2,
    adj: 1 - ((1 - r2) * (n - 1)) / df,
    sigma: Math.sqrt(mse),
    sse,
    sst,
    F,
    Fp: F === null ? null : fUpper(F, k, df),
    aic: ll === null ? null : -2 * ll + 2 * (p + 1),
    bic: ll === null ? null : -2 * ll + Math.log(n) * (p + 1),
    saturated,
    coef,
    coefficients,
    obs,
    cov: cov.to2DArray(),
  };
}

export function pca(x: number[][], scale = true) {
  const { n, k, center, units, data } = standardize(x, scale);
  if (k < 2 || n < 3)
    throw Error(tx("주성분 분석에는 변수 두 개와 관측값 세 개 이상이 필요합니다."));
  const a = new Matrix(data);
  const { s, V, rank } = factor(a);
  const m = Math.min(n - 1, k);
  const vectors = V.subMatrix(0, k - 1, 0, m - 1);
  // Remove the arbitrary sign ambiguity for reproducible exports.
  for (let j = 0; j < m; j++) {
    const vs = vectors.getColumn(j),
      anchor = vs.reduce((a, b) => (Math.abs(a) >= Math.abs(b) ? a : b));
    if (anchor < 0) vectors.mulColumn(j, -1);
  }
  const scores = a.mmul(vectors).to2DArray();
  const eig = s.slice(0, m).map((v) => (v * v) / (n - 1)),
    total = addAll(eig);
  const parts = eig.map((variance, j) => ({
    variance,
    ratio: finite(variance / total),
    cumulative: addAll(eig.slice(0, j + 1)) / total,
  }));
  const weights = vectors.to2DArray();
  const loadings = weights.map((r, j) => {
    const s = sd(data.map((row) => row[j]));
    return r.map((w, i) => (w * Math.sqrt(eig[i])) / s);
  });
  return {
    n,
    k,
    center,
    units,
    rank: Math.min(rank, m),
    scores,
    parts,
    weights,
    loadings,
  };
}
