import { derive, parse, tex, type Node } from "../math/expressions";
import { expandFormula, evalOn, sourceOf } from "../math/functionInput";
import { attempt, roots, slope, type Extent, type Fx, type Pt } from "../math/numeric";
import { coefficients, minus, one, zero } from "../math/primitive";
import { derivativeOf } from "../math/factors";
import {
  asReal,
  decimal,
  divide,
  evaluateSurd,
  exactScalar,
  fraction,
  rational,
  type RealForm,
} from "../math/realForm";
import { closedForm, substituted } from "../math/closed";
import {
  exactMeetings,
  maxPoints,
  polynomialExpression,
  resolveParameters,
  within,
  ZERO,
  type Equation,
  type PairPoint,
  type Solution,
} from "./exactMeetings";
import { tx } from "../labels";

export type GraphInput = { raw: string; show: boolean };
export type AnalysisCurve = { i: number; raw: string; node: Node; resolved?: Node; f: Fx };
const subs = "₀₁₂₃₄₅₆₇₈₉";
export function graphSource(raw: string, index: number) {
  return raw
    .replace(/[₀-₉]/g, (c) => String(subs.indexOf(c)))
    .replace(/(?<![a-z])f_(\d+)/gi, "f$1")
    .replace(/^\s*y\s*=\s*/i, "")
    .replace(new RegExp("^\\s*f" + (index + 1) + "\\s*\\(\\s*x\\s*\\)\\s*=\\s*", "i"), "");
}
export function prepareCurves(
  eq: GraphInput[],
  vars: Record<string, number>,
  inputs: Record<string, string>,
  degrees: boolean,
) {
  const defs = Object.fromEntries(eq.map(({ raw }, i) => ["f" + (i + 1), graphSource(raw, i)]));
  const issues = new Map<number, string>();
  const lines = eq.flatMap(({ show, raw }, i): AnalysisCurve[] => {
    if (!show || !raw.trim()) return [];
    const value = attempt(() => {
      const { node } = expandFormula("f" + (i + 1) + "(x)", defs, Object.keys(vars));
      const resolved = attempt(() => resolveParameters(node, inputs, degrees));
      return {
        i,
        raw,
        node,
        resolved: resolved.ok ? resolved.value : undefined,
        f: evalOn(node, vars, degrees),
      };
    });
    if (value.ok) return [value.value];
    issues.set(i, value.error);
    return [];
  });
  return { lines, issues };
}

export function removeAndRenumber(rows: GraphInput[], i: number) {
  let referenced = false;
  const after = rows
    .filter((_, n) => i !== n)
    .map(({ raw, show }) => ({
      raw: raw.replace(/(?<![a-z])f(_?\d+|[₀-₉]+)(?=\s*\()/gi, (s: string, n: string) => {
        const index = Number(n.replace("_", "").replace(/[₀-₉]/g, (c) => String(subs.indexOf(c)))) - 1;
        if (index === i) referenced = true;
        return index > i ? "f" + index : s;
      }),
      show,
    }));
  return referenced ? null : after;
}

export function equation(cur: AnalysisCurve, other?: AnalysisCurve): Equation {
  const a = cur.resolved ?? cur.node,
    b = other?.resolved ?? other?.node ?? ZERO;
  return { text: sourceOf(a) + " = " + sourceOf(b), math: tex(a) + "=" + tex(b) };
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
export function intersections(
  cur: AnalysisCurve,
  other: AnalysisCurve | undefined,
  bounds: Extent,
  deg: boolean,
): Solution {
  const left = cur.f,
    right = other?.f ?? (() => 0),
    diff = (x: number) => left(x) - right(x);
  if (cur.resolved && (!other || other.resolved)) {
    const symbolic = exactMeetings(cur.resolved, other?.resolved ?? ZERO, bounds, deg);
    if (
      symbolic &&
      symbolic.points.every(({ x, y }) => close(left(x.value), y.value) && close(right(x.value), y.value))
    )
      return symbolic;
  }
  const [lo, hi] = bounds,
    w = hi - lo;
  let overlap = false,
    previous = NaN;
  const sampled = (x: number) => {
    const v = diff(x);
    if (v === 0 && Math.abs(x - previous) > w / 4000 && diff(previous + (x - previous) / 2) === 0)
      overlap = true;
    previous = v === 0 ? x : NaN;
    return v;
  };
  const result = attempt(() => roots(sampled, lo, hi, 2001));
  if (!result.ok) return { steps: [], points: [], approximate: true, overlap: true };
  const candidates = result.value;
  // Exact zeros at trig boundaries are not necessarily representable doubles.
  // Only accept an endpoint close to zero at the scale of its own neighbourhood.
  for (const x of bounds) {
    const gap = Math.abs(diff(x));
    if (!Number.isFinite(gap) || gap === 0) continue;
    const near = Math.abs(diff(x + (x === lo ? 1 : -1) * w * 1e-6));
    if (Number.isFinite(near) && gap < near * 1e-8) candidates.push(x);
  }
  const points: PairPoint[] = [];
  for (let x of candidates.sort((a, b) => a - b)) {
    const refine = attempt(() => slope(diff, x));
    if (refine.ok && refine.value) {
      const x1 = x - diff(x) / refine.value;
      if (within(x1, bounds) && Math.abs(x1 - x) < w / 2000 && Math.abs(diff(x1)) < Math.abs(diff(x))) x = x1;
    }
    const a = left(x),
      b = right(x);
    if (!Number.isFinite(a) || !Number.isFinite(b) || !close(a, b)) continue;
    if (points.length && Math.abs(x - points[points.length - 1].x.value) < w * 1e-10) continue;
    const h = Math.max(5e-8 * w, Number.EPSILON * Math.abs(x) * 16);
    const local = Math.max(Math.abs(diff(x - h)), Math.abs(diff(x + h)));
    if (a !== b && Number.isFinite(local) && Math.abs(a - b) > 1e-4 * local) continue;
    points.push({ x: decimal(x), y: other ? decimal(a) : fraction(zero) });
  }
  return {
    steps: [],
    approximate: true,
    overlap,
    points: points.slice(0, maxPoints),
    overflow: points.length >= maxPoints,
  };
}

export function coordinate(point: PairPoint, label = "P", digitsOnly = false): Equation {
  const { x, y } = point;
  const exact = x.exact && y.exact && !digitsOnly;
  const mx = digitsOnly ? decimal(x.value) : x,
    my = digitsOnly ? decimal(y.value) : y;
  return {
    text: label.replace(/_\{(\d+)\}/g, "$1") + (exact ? " = " : " ≈ ") + "(" + mx.text + ", " + my.text + ")",
    math: label + (exact ? "=" : "\\approx") + "\\left(" + mx.math + ",\\;" + my.math + "\\right)",
  };
}

function validDerivative(tree: Node, deg: boolean): boolean {
  if (tree.op !== "call") return true;
  if (deg && /^(?:a?(?:sin|cos|tan|cot|sec|csc)|arg|polar)/.test(tree.key)) return false;
  return tree.args.every((n) => validDerivative(n, deg));
}

function numberForm(raw: string, value: number, deg: boolean) {
  const simple = attempt(() => closedForm(parse(raw, []), deg));
  return simple.ok && close(simple.value.value, value) ? simple.value : decimal(value);
}

export function lineEq(m: RealForm, b: RealForm): Equation {
  const exact = m.exact && b.exact;
  const sm = m.value === 1 ? "x" : m.value === -1 ? "-x" : m.value ? "(" + m.text + ")*x" : "";
  const mb =
    m.value === 1
      ? "x"
      : m.value === -1
        ? "-x"
        : m.value
          ? (/[+-]/.test(m.math.slice(1)) ? "\\left(" + m.math + "\\right)" : m.math) + "\\,x"
          : "";
  const tail = (s: string) => (!sm ? s : !b.value ? "" : s.startsWith("-") ? s : "+" + s);
  return {
    text: "y " + (exact ? "= " : "≈ ") + sm + tail(b.text),
    math: "y" + (exact ? "=" : "\\approx ") + mb + tail(b.math),
  };
}

export function lineAtPoint(p: PairPoint, m: RealForm, deg = false) {
  const { x, y } = p;
  const b = decimal(y.value - m.value * x.value);
  if (!Number.isFinite(b.value) || !Number.isFinite(m.value)) return { b, line: null };
  if (!m.exact || !y.exact || !x.exact) return { b, line: lineEq(m, b) };
  if (!m.value || !x.value) return { b: y, line: lineEq(m, y) };
  const intercept = attempt(() =>
    closedForm(parse("(" + y.text + ")-(" + m.text + ")*(" + x.text + ")", []), deg),
  );
  if (intercept.ok) return { b: intercept.value, line: lineEq(m, intercept.value) };
  // A multiple of π cannot always be combined with a square root.
  // Keep the exact point-slope form instead of rounding the intercept.
  const line = {
    text: "y = (" + m.text + ")*(x-(" + x.text + "))" + (y.value ? " + (" + y.text + ")" : ""),
    math:
      "y=\\left(" +
      m.math +
      "\\right)\\left(x-\\left(" +
      x.math +
      "\\right)\\right)" +
      (y.value ? "+\\left(" + y.math + "\\right)" : ""),
  };
  return { b, line };
}

function exactPoint(tree: Node, at: RealForm, deg: boolean, expected: number) {
  if (!at.exact) return;
  const item = attempt(() => closedForm(substituted(tree, parse(at.text, [])), deg));
  return item.ok && close(item.value.value, expected) ? item.value : undefined;
}

export function pointAnalysis(
  cur: AnalysisCurve,
  raw: string,
  x: number,
  deg: boolean,
  selected?: PairPoint,
) {
  const y = cur.f(x);
  if (!Number.isFinite(y)) throw Error(tx("이 점에서 함숫값이 정의되지 않습니다."));
  const numeric = attempt(() => slope(cur.f, x));
  const tree = cur.resolved ?? cur.node;
  const use =
    selected?.x.text === raw && close(selected.x.value, x) && close(selected.y.value, y)
      ? selected
      : undefined;
  const px = use?.x ?? numberForm(raw, x, deg);
  const py = use?.y ?? exactPoint(tree, px, deg, y) ?? decimal(y);
  const point = { x: px, y: py };
  const symbolic = attempt(() => {
    if (!validDerivative(tree, deg)) throw Error();
    const d = derive(tree);
    const polynomial = attempt(() => polynomialExpression(derivativeOf(coefficients(tree))));
    return { d, eq: polynomial.ok ? polynomial.value : { math: tex(d), text: sourceOf(d) } };
  });
  let m = numeric.ok ? decimal(numeric.value) : undefined;
  if (px.exact) {
    const polynomial = attempt(() =>
      asReal(evaluateSurd(derivativeOf(coefficients(tree)), exactScalar(parse(px.text, []), deg))),
    );
    if (polynomial.ok) m = polynomial.value;
    else if (numeric.ok && symbolic.ok) m = exactPoint(symbolic.value.d, px, deg, numeric.value) ?? m;
  }
  const tangent = m ? lineAtPoint(point, m, deg) : undefined;
  let normal: Equation | null = null;
  if (m?.value === 0 && m.exact && px.exact) normal = { text: "x = " + px.text, math: "x=" + px.math };
  else if (m?.value) {
    const slope = m;
    const reciprocal = attempt(() =>
      asReal(divide(rational(minus(one)), exactScalar(parse(slope.text, []), deg))),
    );
    const perpendicular = m.exact && reciprocal.ok ? reciprocal.value : decimal(-1 / m.value);
    normal = lineAtPoint(point, perpendicular, deg).line;
  }
  return {
    point,
    m,
    b: tangent?.b,
    tangent: tangent?.line ?? null,
    normal,
    derivative: symbolic.ok ? symbolic.value.eq : null,
    error: m ? "" : numeric.ok ? "" : numeric.error,
  };
}

export function segment(a: PairPoint, b: PairPoint) {
  const dx = b.x.value - a.x.value,
    dy = b.y.value - a.y.value;
  return {
    dx,
    dy,
    length: Math.hypot(dx, dy),
    slope: dy / dx,
    midpoint: [a.x.value + dx / 2, a.y.value + dy / 2] as Pt,
  };
}
