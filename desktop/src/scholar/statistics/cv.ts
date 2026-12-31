import { tx } from "../labels";
import { finite, integer, addAll, mean } from "../math/numeric";
import { prng } from "./distributions";
import { glm, randomIntercept } from "./advanced";
import { crossedIntercept } from "./crossed";
import { ols } from "./regression";

export type Model = "ols" | "mixed" | "binomial" | "poisson";
export type CVJob = {
  model: Model;
  x: number[][];
  y: number[];
  exposure?: number[];
  groups?: string[];
  groups2?: string[];
  folds: number;
  seed: number;
  reml?: boolean;
};
export function foldIndex(
  y: number[],
  k: number,
  seed: number,
  groups?: string[],
  stratify = false,
) {
  integer(k, 2, Math.min(10, y.length));
  const rng = prng(seed),
    shuffle = <T>(a: T[]) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
  const ix = Array.from({ length: y.length }, (_, i) => i),
    fold = y.map(() => -1);
  if (groups) {
    if (groups.length !== y.length || groups.some((t) => !t.trim()))
      throw Error(tx("분할 기준 열에 비어 있는 값이 있습니다."));
    const map = new Map<string, number[]>();
    for (const i of ix) {
      const list = map.get(groups[i]);
      if (list) list.push(i);
      else map.set(groups[i], [i]);
    }
    if (map.size < k) throw Error(tx("개체 수보다 많은 폴드로 나눌 수 없습니다."));
    const sizes = Array(k).fill(0) as number[];
    const sets = shuffle(Array.from(map.values())).sort(
      (a, b) => b.length - a.length,
    );
    for (const list of sets) {
      const j = sizes.indexOf(Math.min(...sizes));
      for (const i of list) fold[i] = j;
      sizes[j] += list.length;
    }
  } else {
    const items = shuffle(ix);
    if (stratify) items.sort((a, b) => y[a] - y[b]);
    items.forEach((i, j) => (fold[i] = j % k));
  }
  return fold;
}
export function auc(truth: number[], score: number[]) {
  if (
    score.length !== truth.length ||
    score.some((v) => !Number.isFinite(v)) ||
    truth.some((y) => y !== 1 && y !== 0)
  )
    throw Error(
      tx("AUC 계산에는 이진 반응과 짝을 이룬 유한한 예측값이 필요합니다."),
    );
  const order = score
    .map((s, i) => ({ s, y: truth[i] }))
    .sort((a, b) => a.s - b.s);
  let n1 = 0,
    sum = 0;
  for (let i = 0; i < order.length;) {
    let j = i,
      yes = 0;
    while (j < order.length && order[j].s === order[i].s) {
      yes += order[j].y;
      j++;
    }
    sum += (yes * (i + j + 1)) / 2;
    n1 += yes;
    i = j;
  }
  const n0 = order.length - n1;
  return n1 * n0 > 0 ? (sum - (n1 * (n1 + 1)) / 2) / (n0 * n1) : null;
}
const logistic = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
const softplus = (x: number) =>
  Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
const poissonLoss = (y: number, mu: number) =>
  2 * Math.max(0, mu - y + (y ? y * (Math.log(y) - Math.log(mu)) : 0));

export function validateModel(q: CVJob, step?: (i: number) => void) {
  const { x, y, model, folds, seed, groups, exposure } = q;
  const n = y.length,
    p = x[0]?.length + 1,
    bin = model === "binomial",
    poisson = model === "poisson";
  if (n < 4 || x.length !== n || n > 30000 || n * p * p * folds > 11000000)
    throw Error(
      tx("교차검증 자료의 행 수, 설명변수 수 또는 분할 수를 조정하세요."),
    );
  if (model === "mixed" && !groups)
    throw Error(tx("혼합효과 모형은 개체별로 나누세요."));
  if (
    y.some(
      (v) =>
        !Number.isFinite(v) ||
        (bin && v !== 1 && v !== 0) ||
        (poisson && (v < 0 || !Number.isInteger(v))),
    )
  )
    throw Error(tx("반응변수를 확인하세요."));
  if (
    exposure &&
    (exposure.length !== n ||
      exposure.some((v) => v <= 0 || !Number.isFinite(v)))
  )
    throw Error(tx("노출량을 확인하세요."));
  if (
    q.groups2 &&
    (model !== "mixed" ||
      q.groups2.length !== n ||
      q.groups2.some((s) => !s.trim()))
  )
    throw Error(tx("검증용 두 번째 식별자를 확인하세요."));
  const f = foldIndex(y, folds, seed, groups, bin);
  const prediction = Array(n).fill(0) as number[],
    base = [...prediction],
    loss = [...prediction],
    baseline = [...prediction];
  const parts: {
    fold: number;
    training: number;
    held: number;
    loss: number;
    baseline: number;
  }[] = [];
  for (let fold = 0; fold < folds; fold++) {
    try {
      const train: number[] = [],
        test: number[] = [];
      f.forEach((v, i) => (v === fold ? test : train).push(i));
      const select = <T>(a: T[]) => train.map((i) => a[i]);
      const xx = select(x),
        yy = select(y);
      if (!test.length || !xx.length) throw Error(tx("분할 수를 확인하세요."));
      const sampleMean = mean(yy);
      const beta =
        model === "ols"
          ? ols(xx, yy).coefficients.map((c) => c.estimate)
          : model === "mixed"
            ? (q.groups2
                ? crossedIntercept(
                    xx,
                    yy,
                    select(groups!),
                    select(q.groups2),
                    q.reml ?? true,
                  )
                : randomIntercept(xx, yy, select(groups!), q.reml ?? true)
              ).coef.map((c) => c.value)
            : glm(xx, yy, model, exposure && select(exposure)).coef.map(
                (c) => c.value,
              );
      const rate = exposure
        ? addAll(yy) / addAll(select(exposure))
        : sampleMean;
      for (const i of test) {
        const raw = finite(
          beta[0] + addAll(x[i].map((v, j) => v * beta[j + 1])),
        );
        const offset = exposure ? exposure[i] : 1;
        prediction[i] = finite(
          bin
            ? logistic(raw)
            : poisson
              ? Math.exp(raw + Math.log(offset))
              : raw,
        );
        base[i] = finite(rate * offset);
        if (poisson && (prediction[i] === 0 || base[i] === 0))
          throw Error(tx("0으로 수렴한 예측값을 확인하세요."));
        loss[i] = finite(
          bin
            ? softplus(y[i] ? -raw : raw)
            : poisson
              ? poissonLoss(y[i], prediction[i])
              : (y[i] - prediction[i]) ** 2,
        );
        baseline[i] = finite(
          bin
            ? -(y[i] ? Math.log(sampleMean) : Math.log1p(-sampleMean))
            : poisson
              ? poissonLoss(y[i], base[i])
              : (y[i] - base[i]) ** 2,
        );
      }
      parts.push({
        fold: fold + 1,
        training: train.length,
        held: test.length,
        loss: mean(test.map((i) => loss[i])),
        baseline: mean(test.map((i) => baseline[i])),
      });
      step?.(fold + 1);
    } catch (e) {
      throw Error(
        tx("{0}번 폴드의 학습 표본을 확인하세요. {1}", fold + 1, (e as Error).message),
      );
    }
  }
  const average = mean(loss),
    ref = mean(baseline),
    mse = mean(prediction.map((v, i) => (v - y[i]) ** 2));
  return {
    parts,
    prediction,
    base,
    f: f.map((i) => i + 1),
    loss,
    baseline,
    score: average,
    reference: ref,
    skill: ref > 0 ? 1 - average / ref : null,
    rmse: Math.sqrt(mse),
    mae: mean(y.map((t, i) => Math.abs(t - prediction[i]))),
    auc: bin ? auc(y, prediction) : null,
    brier: bin ? mse : null,
  };
}
