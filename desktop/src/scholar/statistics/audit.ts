import { tx } from "../labels";
import { sourceIntercept, type Design } from "./design";
import type { ols } from "./regression";
import type { glm } from "./advanced";
import type { MixedFit } from "./crossed";

export type SourceFit =
  | { type: "ols"; value: ReturnType<typeof ols>; hc3: boolean }
  | { type: "glm"; value: ReturnType<typeof glm> }
  | { type: "mixed"; value: MixedFit };

export function modelPacket(d: Design, result: SourceFit, level: number) {
  function ids(values: string[]) {
    const index = new Map<string, number>();
    return values.map((t) => {
      if (!index.has(t)) index.set(t, index.size + 1);
      return index.get(t)!;
    });
  }
  const subjects = ids(d.g),
    secondary = ids(d.g2);
  if (
    secondary.length > 0 !==
    Boolean(result.type === "mixed" && result.value.second)
  )
    throw Error(tx("교차 모형과 두 번째 식별자 구성이 맞지 않습니다."));
  // Reproducible data files retain the original intercept label across UI locales.
  const labels = [sourceIntercept, ...d.labels];
  const parameters =
    result.type === "ols"
      ? result.value.coefficients.map((c) => [c.estimate, c.se])
      : result.value.coef.map((c) => [c.value, c.se]);
  const model = result.type === "glm" ? result.value.family : result.type;
  const method =
    result.type === "ols"
      ? result.hc3
        ? "HC3"
        : "OLS"
      : result.type === "mixed"
        ? result.value.reml
          ? "REML"
          : "ML"
        : "MLE";
  if (
    d.rows.n !== d.y.length ||
    d.rows.n !== d.matrix.length ||
    parameters.length !== labels.length
  )
    throw Error(tx("설계행렬과 추정 결과의 크기가 일치하지 않습니다."));
  const meta = {
    family: model,
    method,
    confidence: level,
    intercept: true,
    response: d.response,
    terms: d.terms,
    labels,
  };
  const rows = {
    used: d.rows.ids,
    omitted: d.rows.excluded,
    X: d.matrix,
    y: d.y,
    exposure: d.exposure,
    group: subjects.length ? subjects : undefined,
    group2: secondary.length ? secondary : undefined,
  };
  const estimates = {
    beta: parameters.map((c) => c[0]),
    se: parameters.map((c) => c[1]),
    variance:
      result.type === "mixed"
        ? {
            between: result.value.variance,
            between2: result.value.second?.variance,
            residual: result.value.sigma2,
          }
        : undefined,
  };
  // Deliberately exclude unselected source columns, actual participant IDs,
  // project titles, source text, locations and free-form notes.
  return {
    schema: secondary.length
      ? "calix.scholar.regression/2"
      : "calix.scholar.regression/1",
    version: "1.0.0",
    meta,
    rows,
    estimates,
  };
}
