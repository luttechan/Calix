import { calculate } from "../calculator/compute";
import { calculus } from "../mathematics/methods";
import { parse, tex } from "./expressions";
import { curve } from "../graph/curves";
import { attempt, lin, type Extent } from "./numeric";
import { evalOn, expandFormula, sourceOf } from "./functionInput";
import { polynomialIntegral } from "./primitive";

export type Request =
  | { kind: "scientific"; args: Parameters<typeof calculate> }
  | { kind: "sheet"; args: Parameters<typeof calculus> };

export function evaluateSheet(...args: Parameters<typeof calculus>) {
  const r = calculus(...args);
  const range: Extent = [r.l, r.r];
  const data = curve(r.f, range, 961, r.features);
  const analytic = r.analytic.ok ? r.analytic.value : null;
  const derivative = analytic ? curve(analytic.f, range, 961, r.features) : [];
  const table = lin(...range, 501).map((x) => [x, r.f(x), analytic?.f(x)]);
  const parts =
    r.used.size > 1
      ? [...r.used].sort().map((k) => {
          const tree = expandFormula(k + "(x)", r.defs, ["a", "b"]).node;
          const source = sourceOf(tree);
          return { name: k + "(x)", source, canGraph: attempt(() => parse(source, ["x","a","b"])).ok,
            data: curve(evalOn(tree, r.vars), range, 961, r.features) };
        })
      : [];
  const xs = data.map((p) => p[1]).filter(Number.isFinite);
  const y: Extent = [Math.min(0, ...xs), Math.max(0, ...xs)];
  const padding = (y[1] - y[0]) * 0.1 || 1;
  // Only plain data crosses the worker boundary. No closures or DOM objects.
  return {
    range,
    input: r.input,
    y: [y[0] - padding, y[1] + padding],
    hasCurve: xs.length > 0,
    data,
    derivative,
    parts,
    table,
    x: r.x,
    at: r.at,
    value: r.value,
    area: r.area,
    diff: r.diff,
    math: r.math,
    formula: tex(r.node),
    primitive: polynomialIntegral(r.node, r.input, r.value.ok ? r.value.value : undefined),
    validA: Number.isFinite(r.vars.a),
    validB: Number.isFinite(r.vars.b),
    from: r.from,
    to: r.to,
    source: r.source,
    canGraph: attempt(() => parse(r.source, ["x", "a", "b"])).ok,
    symbolic: analytic?.symbolic,
    first: analytic?.d,
    second: analytic?.dd,
    derivativeError: r.analytic.ok ? "" : r.analytic.error,
  };
}

export type SheetValue = ReturnType<typeof evaluateSheet>;
export type CalculatorValue = ReturnType<typeof calculate>;
export type Job<T extends Request> = T["kind"] extends "sheet" ? SheetValue : CalculatorValue;
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };
export function run(request: Request) {
  return attempt(() =>
    request.kind === "sheet" ? evaluateSheet(...request.args) : calculate(...request.args),
  );
}
