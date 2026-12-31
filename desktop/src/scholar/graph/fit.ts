import { tx } from "../labels";
import { mathInput } from "../math/localNumber";
import { Matrix } from "ml-matrix";
import { readCSV } from "../io";
import {
  parse,
  compile,
  derive,
  tex,
  type Scope,
  type Node,
} from "../math/expressions";
import { scalar } from "../math/input";
import { addAll, mean, lin, number, finite, attempt } from "../math/numeric";
import { factor, finiteMatrix } from "../math/algebra";
import { tCritical, gammaUpper } from "../statistics/distributions";
import { normalCritical } from "../statistics/advanced";

export const letters = ["a", "b", "c", "d", "h", "k"];
export type FitData = { x: number; y: number; sigma: number };
export function observations(text: string) {
  const cells = readCSV(text, undefined, 5001);
  const w = cells[0].length;
  if (w < 2 || w > 3)
    throw Error(
      tx("x와 y를 두 열에 넣고, 측정 표준편차가 있으면 세 번째 열에 넣으세요."),
    );
  const header = cells[0].every((v) => !/^[-−+.\d]/.test(mathInput(v).trim()) && v.trim());
  const labels = header ? cells.shift()!.map((t) => t.trim()) : ["x", "y", "σ"];
  if (cells.length > 5000 || cells.length < 3)
    throw Error(tx("관측값을 3 ~ 5,000행 입력하세요."));
  const data = cells.map((t, i) => {
    const label = (tx("{0}행", i + (header ? 2 : 1)) + " ");
    const x = number(t[0], label + "x", -1e60, 1e60),
      y = number(t[1], label + "y", -1e60, 1e60),
      sigma = w === 3 ? number(t[2], label + "σ", 1e-55, 1e55) : 1;
    return { x, y, sigma };
  });
  if (new Set(data.map((v) => v.x)).size < 2)
    throw Error(tx("서로 다른 x값이 두 개 이상 필요합니다."));
  return { data, labels, weighted: w === 3 };
}
export function fitSpec(raw: string) {
  const tree = parse(raw, ["x", ...letters]),
    keys = new Set<string>();
  function see(n: Node) {
    if (n.op === "name") keys.add(n.key);
    if (n.op === "call") {
      if (
        [
          "ceil",
          "floor",
          "round",
          "trunc",
          "sign",
          "fact",
          "ncr",
          "npr",
          "mod",
        ].includes(n.key)
      )
        throw Error(tx("미분 가능한 모형을 입력하세요."));
      n.args.forEach(see);
    }
  }
  see(tree);
  const params = letters.filter((n) => keys.has(n));
  if (!params.length || !keys.has("x"))
    throw Error(
      tx("설명변수 x와 추정할 매개변수 a, b, c, d, h, k 중 하나 이상을 식에 넣으세요."),
    );
  return { tree, params, math: tex(tree) };
}
function objective(
  f: (s: Scope) => number,
  vars: string[],
  obs: FitData[],
  theta: number[],
) {
  const state: Scope = Object.fromEntries(vars.map((v, j) => [v, theta[j]]));
  const pred = obs.map((o) => {
    state.x = o.x;
    return f(state);
  });
  const r = pred.map((v, i) => (obs[i].y - v) / obs[i].sigma);
  return { state, pred, r, sse: addAll(r.map((v) => v * v)) };
}
function jacobian(tree: Node, params: string[], f: (s: Scope) => number) {
  const fs = params.map((p) => attempt(() => compile(derive(tree, p))));
  return (state: Scope, key: number) => {
    const v = state[params[key]],
      fn = fs[key];
    if (fn.ok) {
      const x = fn.value(state);
      if (Number.isFinite(x)) return x;
    }
    const h = 6.055454452393343e-6 * Math.max(Math.abs(v), 1e-4);
    const a = f({ ...state, [params[key]]: v + h }),
      b = f({ ...state, [params[key]]: v - h });
    return finite(
      (a - b) / (2 * h),
      tx("편미분을 계산할 수 없습니다. 초기값과 모형의 정의역을 확인하세요."),
    );
  };
}
export function curveFit(
  raw: string,
  settings: Record<string, string>,
  table: string,
  absolute = false,
  level = 0.95,
) {
  const { tree, params, math } = fitSpec(raw);
  const { data, labels, weighted } = observations(table),
    f = compile(tree),
    jac = jacobian(tree, params, f);
  const initial = params.map((k) =>
    scalar(settings[k], tx("{0} 초깃값", k), -1e50, 1e50),
  );
  const n = data.length,
    p = params.length,
    df = n - p;
  const absoluteSigma = absolute && weighted;
  if (df < 1) throw Error(tx("관측 수가 매개변수 수보다 많아야 합니다."));
  let b = initial,
    state = objective(f, params, data, b);
  if (!Number.isFinite(state.sse))
    throw Error(tx("초깃값으로 계산할 수 없습니다. 정의역과 척도를 확인하세요."));
  const differential = () => {
    const J = new Matrix(
      data.map((o) => {
        state.state.x = o.x;
        return params.map((_, j) => jac(state.state, j) / o.sigma);
      }),
    );
    const scales = params.map((_, j) =>
      Math.sqrt(addAll(J.getColumn(j).map((v) => v * v))),
    );
    if (scales.some((v) => !Number.isFinite(v) || v < 1e-90))
      throw Error(
        tx("민감도가 0인 매개변수가 있습니다. 초깃값이나 식을 바꾸세요."),
      );
    scales.forEach((v, j) => J.mulColumn(j, 1 / v));
    const model = factor(J, 1e-12);
    const z = model.U.transpose()
      .mmul(Matrix.columnVector(state.r))
      .to1DArray();
    return { model, z, scales };
  };
  const log = [{ i: 0, b, sse: state.sse, lambda: 0 }];
  let lambda = 1e-3,
    converged = false;
  for (let i = 1; i <= 150; i++) {
    const { model, z, scales } = differential();
    const ss = state.sse;
    const norm = Math.sqrt(ss);
    if (
      !norm ||
      Math.max(...z.map((v, j) => Math.abs(v * model.s[j]))) / norm < 2e-11
    ) {
      converged = true;
      break;
    }
    let accepted = false;
    for (let trial = 0; trial < 24; trial++) {
      const a = z.map((v, j) => (v * model.s[j]) / (model.s[j] ** 2 + lambda));
      const delta = model.V.mmul(Matrix.columnVector(a))
        .to1DArray()
        .map((v, j) => v / scales[j]);
      const rel = Math.max(
        ...b.map(
          (v, j) =>
            Math.abs(delta[j]) / (Math.abs(v) + Math.abs(initial[j]) + 1e-12),
        ),
      );
      const next = b.map((v, j) => v + delta[j]);
      const updated = objective(f, params, data, next);
      if (Number.isFinite(updated.sse) && updated.sse < ss) {
        b = next;
        state = updated;
        log.push({ i, b, sse: state.sse, lambda });
        accepted = true;
        lambda = Math.max(lambda * 0.22, 1e-14);
        if ((ss - state.sse <= 5e-14 * ss && rel < 1e-6) || rel < 1e-12)
          converged = true;
        break;
      }
      if (
        rel < 1e-10 &&
        Math.max(...z.map((v, j) => Math.abs(v * model.s[j]))) < 2e-7 * norm
      ) {
        accepted = converged = true;
        break;
      }
      lambda *= 6;
    }
    if (!accepted)
      throw Error(
        tx("잔차가 더 줄지 않습니다. 초깃값을 바꾸거나 모형이 자료와 맞는지 확인하세요."),
      );
    if (converged) break;
  }
  if (!converged)
    throw Error(tx("150회 안에 수렴하지 않았습니다. 초깃값이나 모형을 바꾸세요."));
  const { model, scales } = differential();
  if (model.rank < p || model.condition > 1e10)
    throw Error(
      tx("같은 효과를 내는 매개변수가 있습니다. 식을 단순화하거나 관측 범위를 넓히세요."),
    );
  const W = model.scaled.clone();
  scales.forEach((s, j) => W.mulRow(j, 1 / s));
  const V = finiteMatrix(
    W.mmul(W.transpose()).mul(absoluteSigma ? 1 : state.sse / df),
  );
  const critical = absoluteSigma ? normalCritical(level) : tCritical(df, level);
  const estimates = params.map((name, j) => {
    const value = b[j],
      se = Math.sqrt(V.get(j, j));
    return {
      name,
      value,
      se,
      low: value - critical * se,
      high: value + critical * se,
    };
  });
  const xs = data.map((o) => o.x),
    ys = data.map((o) => o.y),
    yb = mean(ys);
  const sst = addAll(ys.map((u) => (u - yb) ** 2)),
    ss = addAll(ys.map((t, i) => (t - state.pred[i]) ** 2));
  const curve = lin(Math.min(...xs), Math.max(...xs), 301).map((x) => {
    state.state.x = x;
    const y = f(state.state);
    if (!Number.isFinite(y))
      throw Error(tx("관측 범위 안에서 모형값이 정의되지 않습니다."));
    const j = params.map((_, i) => jac(state.state, i));
    let variance = 0;
    for (let a = 0; a < p; a++)
      for (let c = 0; c < p; c++) variance += j[a] * j[c] * V.get(a, c);
    const half = critical * Math.sqrt(Math.max(0, finite(variance)));
    return { x, y, low: y - half, high: y + half };
  });
  return {
    params,
    math,
    n,
    df,
    absoluteSigma,
    weighted,
    labels,
    log,
    estimates,
    condition: model.condition,
    cov: V.to2DArray(),
    sse: state.sse,
    rmse: Math.sqrt(ss / n),
    r2: sst > 0 ? 1 - ss / sst : null,
    goodness: absoluteSigma ? gammaUpper(df / 2, state.sse / 2) : null,
    curve,
    obs: data.map((o, i) => ({
      ...o,
      expected: state.pred[i],
      residual: o.y - state.pred[i],
      weighted: state.r[i],
    })),
  };
}
