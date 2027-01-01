import { type Scope, type Node, parse, tex } from "../math/expressions";
import {
  bound,
  boundTeX,
  evalOn,
  integrationHints,
  nearEndpoint,
  sinePeriod,
  sourceOf,
} from "../math/functionInput";
import { attempt, type Extent, type Pt } from "../math/numeric";
import { polynomialIntegral } from "../math/primitive";
import { quadrature, type Quadrature } from "../math/quadrature";
import { decimal } from "../math/realForm";
import { op, type Equation } from "./exactMeetings";
import { intersections, type AnalysisCurve } from "./analysis";
import { curve } from "./curves";
import { polynomialArea, agreesWithIntegral } from "./polyArea";

function boundary(s: string, vars: Scope) {
  return boundTeX(s) ?? tex(parse(s, Object.keys(vars)));
}

export function integratePair(
  cur: AnalysisCurve,
  other: AnalysisCurve | undefined,
  lower: string,
  upper: string,
  vars: Scope,
  deg: boolean,
  visible: Extent,
) {
  const node = other ? op("-", cur.node, other.node) : cur.node;
  const proof = other
    ? cur.resolved && other.resolved && op("-", cur.resolved, other.resolved)
    : cur.resolved;
  const from = bound(lower, vars, deg),
    to = bound(upper, vars, deg);
  const l = Math.min(from, to),
    r = Math.max(from, to);
  const features: number[] = [];
  const hints = integrationHints(node, vars, from, to, features);
  const split = Number.isFinite(r - l) && l < r ? intersections(cur, other, [l, r], deg) : null;
  const cuts = split?.points.map((pt) => pt.x.value).filter((x) => x > l && x < r) ?? [];
  // Hints split at |f-g| corners, never introduce endpoints outside the interval.
  const f = evalOn(node, vars, deg);
  const opts = { hints: [...hints, ...cuts], maxCalls: 30000 };
  const integral = quadrature(f, from, to, 1e-8, {
    ...opts,
    period: sinePeriod(node, vars, deg),
    near: nearEndpoint(node, vars, deg),
  });
  const area = attempt(() =>
    quadrature((x) => Math.abs(f(x)), l, r, 1e-8, { ...opts, near: nearEndpoint(node, vars, deg, true) }),
  );
  const first = Math.max(visible[0], l),
    last = Math.min(visible[1], r);
  const polygon: Pt[] = [];
  const back: Pt[] = [];
  const flush = () => {
    if (!back.length) return;
    polygon.push(...back.reverse(), [NaN, NaN]);
    back.length = 0;
  };
  if (first < last) {
    for (const [x, y] of curve(f, [first, last], 501, [...features, ...cuts])) {
      const top = cur.f(x),
        bottom = other ? other.f(x) : 0;
      if (!Number.isFinite(top + bottom + y)) {
        flush();
        continue;
      }
      polygon.push([x, top]);
      back.push([x, bottom]);
    }
    flush();
  }
  const proofResult = attempt(() => (proof ? polynomialArea(proof, lower, upper, split) : undefined));
  const exactStudy = proofResult.ok ? proofResult.value : undefined;
  const worked =
    exactStudy &&
    agreesWithIntegral(exactStudy.signed, integral) &&
    area.ok &&
    agreesWithIntegral(exactStudy.size, area.value)
      ? exactStudy
      : undefined;
  function identity(geometry: boolean, result: Quadrature): Equation {
    const [a, b] = geometry && to < from ? [upper, lower] : [lower, upper];
    const item = geometry ? op("abs", proof ?? node) : (proof ?? node);
    const precise = agreesWithIntegral(geometry ? exactStudy?.size : exactStudy?.signed, result);
    const exact = precise
      ? { text: precise.text, tex: precise.math }
      : proof &&
        polynomialIntegral(
          geometry ? op("abs", proof) : proof,
          { integrand: "", lower: a, upper: b, variable: "x" },
          result,
        ).exact;
    const decimals = decimal(result.value);
    return {
      text:
        "int(" +
        sourceOf(item) +
        "," +
        a +
        "," +
        b +
        ")" +
        (exact ? " = " + exact.text : " ≈ " + decimals.text),
      math:
        "\\int_{" +
        boundary(a, vars) +
        "}^{" +
        boundary(b, vars) +
        "}" +
        (geometry || !other ? tex(item) : "\\left(" + tex(item) + "\\right)") +
        "\\,dx" +
        (exact ? "=" + exact.tex : "\\approx " + decimals.math),
    };
  }
  return {
    integral,
    area,
    polygon,
    worked,
    signed: identity(false, integral),
    size: area.ok ? identity(true, area.value) : undefined,
  };
}
