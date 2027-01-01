import { parse, tex } from "../math/expressions";
import { closedForm, substituted } from "../math/closed";
import { derivativeOf, factorRoots } from "../math/factors";
import { at, coefficients, type Poly } from "../math/primitive";
import {
  add,
  asReal,
  decimal,
  evaluateSurd,
  exactScalar,
  multiply,
  signOf,
  type RealForm,
  type Surd,
} from "../math/realForm";
import { attempt, type Extent } from "../math/numeric";
import type { AnalysisCurve } from "./analysis";
import {
  op,
  polynomialExpression,
  within,
  ZERO,
  type PairPoint,
  type Equation,
  type Solution,
} from "./exactMeetings";

type Boundary = { value: number; math: string; text: string };
type Span = { left: Boundary; right: Boundary; includeLeft: boolean; includeRight: boolean; sign: number };

function endpoint(raw: string, value: number): Boundary {
  return { value, text: raw, math: tex(parse(raw, [])) };
}
function spans(p: Poly, roots: RealForm[], bounds: Extent, raw: [string, string]): Span[] {
  const [l, r] = bounds;
  const nodes = [
    endpoint(raw[0], l),
    ...roots.filter((v) => v.value > l && v.value < r),
    endpoint(raw[1], r),
  ];
  if (nodes.length > 11) throw Error();
  return nodes.slice(1).map((right, i) => {
    const left = nodes[i];
    const mid = left.value + (right.value - left.value) / 2;
    if (!(left.value < mid && mid < right.value)) throw Error();
    const v = at(p, exactScalar(parse(String(mid), [])).base)[0];
    if (!v) throw Error();
    return {
      left,
      right,
      includeLeft: i === 0 && roots[0]?.value !== l,
      includeRight: i === nodes.length - 2 && roots.at(-1)?.value !== r,
      sign: v > 0n ? 1 : -1,
    };
  });
}
function interval(items: Span[], sign: number, expr: Equation): Equation | undefined {
  const chosen = items.filter((v) => v.sign === sign);
  if (!chosen.length) return;
  const operator = sign > 0 ? ">" : "<";
  return {
    text:
      expr.text +
      operator +
      "0: " +
      chosen
        .map(
          (s) =>
            s.left.text +
            (s.includeLeft ? " <= " : " < ") +
            "x" +
            (s.includeRight ? " <= " : " < ") +
            s.right.text,
        )
        .join(" or "),
    math:
      expr.math +
      operator +
      "0\\;\\iff\\;" +
      chosen
        .map(
          (s) =>
            s.left.math +
            (s.includeLeft ? "\\le " : "<") +
            "x" +
            (s.includeRight ? "\\le " : "<") +
            s.right.math,
        )
        .join("\\;\\lor\\;"),
  };
}
function multiplicity(p: Poly, x: Surd) {
  let v = p;
  for (let i = 0; i < p.length; i++) {
    if (signOf(evaluateSurd(v, x))) return i;
    v = derivativeOf(v);
  }
  throw Error();
}
const name = (i: number): Equation => ({ text: "f" + (i + 1) + "(x)", math: "f_{" + (i + 1) + "}(x)" });

export function signStudy(
  current: AnalysisCurve,
  other: AnalysisCurve | undefined,
  result: Solution,
  bounds: Extent,
  domain: [string, string],
) {
  if (
    !current.resolved ||
    (other && !other.resolved) ||
    result.approximate ||
    result.overflow ||
    result.all ||
    result.overlap
  )
    return;
  const c = current.resolved;
  const analysis = attempt(() => {
    const p = coefficients(op("-", c, other?.resolved ?? ZERO));
    const range = spans(
      p,
      result.points.map((v) => v.x),
      bounds,
      domain,
    );
    const f = name(current.i),
      g = other ? name(other.i) : null;
    const comparison = g ? { text: f.text + " - " + g.text, math: f.math + "-" + g.math } : f;
    const coords = result.points.map((pt) => exactScalar(parse(pt.x.text, [])));
    const orders = coords.map((v) => multiplicity(p, v));
    if (orders.some((v) => v === 0)) throw Error();
    const pair =
      coords.length === 2
        ? attempt(() => ({
            sum: asReal(add(coords[0], coords[1])),
            product: asReal(multiply(coords[0], coords[1])),
          }))
        : undefined;
    return {
      orders,
      positive: interval(range, 1, comparison),
      negative: interval(range, -1, comparison),
      pair: pair?.ok ? pair.value : undefined,
    };
  });
  return analysis.ok ? analysis.value : undefined;
}

type SpecialPoint = { point: PairPoint; turn: "max" | "min" | "flat" | "edge" };
export function variation(cur: AnalysisCurve, bounds: Extent, domain: [string, string]) {
  const tree = cur.resolved;
  if (!tree) return;
  const out = attempt(() => {
    const p = coefficients(tree);
    if (p.length < 2) return;
    const d = derivativeOf(p);
    const roots = factorRoots(d)
      .roots.map(asReal)
      .filter((v) => within(v.value, bounds))
      .sort((a, b) => a.value - b.value);
    const ranges = spans(d, roots, bounds, domain);
    const label = { text: "f" + (cur.i + 1) + "'(x)", math: "f_{" + (cur.i + 1) + "}'(x)" };
    const points: SpecialPoint[] = roots
      .filter((v) => bounds[0] < v.value && v.value < bounds[1])
      .map((x, i) => {
        const y = asReal(evaluateSurd(p, exactScalar(parse(x.text, []))));
        return {
          point: { x, y },
          turn: ranges[i].sign === ranges[i + 1].sign ? "flat" : ranges[i].sign > 0 ? "max" : "min",
        };
      });
    const edge = (i: 0 | 1): SpecialPoint => {
      const value = bounds[i],
        y = cur.f(value);
      if (!Number.isFinite(y)) throw Error();
      const exact = attempt(() => {
        const n = parse(domain[i], []);
        return { x: closedForm(n), y: closedForm(substituted(tree, n)) };
      });
      return {
        turn: "edge",
        point: exact.ok ? exact.value : { x: { ...endpoint(domain[i], value), exact: true }, y: decimal(y) },
      };
    };
    const sorted = [edge(0), ...points, edge(1)].sort((a, b) => a.point.y.value - b.point.y.value);
    const minima = sorted.filter((v) => v.point.y.value === sorted[0].point.y.value);
    const maxima = sorted.filter((v) => v.point.y.value === sorted.at(-1)!.point.y.value);
    const axis = p.length === 3 ? asReal(factorRoots(d).roots[0]) : undefined;
    return {
      points,
      minima,
      maxima,
      axis,
      derivative: polynomialExpression(d),
      increasing: interval(ranges, 1, label),
      decreasing: interval(ranges, -1, label),
    };
  });
  return out.ok ? out.value : undefined;
}
