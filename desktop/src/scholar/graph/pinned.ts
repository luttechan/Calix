import { pointAnalysis, type AnalysisCurve } from "./analysis";
import { exactMeetings, resolveParameters, ZERO, type PairPoint } from "./exactMeetings";
import { type Node } from "../math/expressions";
import { attempt, type Extent } from "../math/numeric";
import { variation } from "./polynomialStudy";
import type { Feature } from "./geometry";
import { verticalValue, horizontalValue, type PathPart, type PlotRow } from "./relation";

const X: Node = { op: "name", key: "x" };
function substitute(tree: Node, key: string, value: Node): Node {
  if (tree.op === "call") return { ...tree, args: tree.args.map((t) => substitute(t, key, value)) };
  return tree.op === "name" && tree.key === key ? value : tree;
}
function explicit(path: PathPart, degrees: boolean): AnalysisCurve {
  if (!(path?.kind === "y" || path?.kind === "x") || !path.formula || path.strict) throw Error();
  const raw = resolveParameters(path.formula(), {}, degrees);
  const node = path.kind === "x" ? substitute(raw, "y", X) : raw;
  const evalAt = path.kind === "x" ? horizontalValue : verticalValue;
  return { i: 0, raw: "", node, resolved: node, f: (n) => evalAt(path, n) };
}
const fits = (a: number, b: number) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));

// Keep the board's numerical hit test and the symbolic result independent.
// A nearby algebraic point is shown only if both plotted paths accept it.
export function pinnedFeature(mark: Feature, active: string, rows: Map<string, PlotRow>, degrees: boolean) {
  const result = attempt(() => {
    const path = rows.get(active)!.paths[0];
    const f = explicit(path, degrees);
    const reverse = path.kind === "x";
    const [x, y] = reverse ? [mark.p[1], mark.p[0]] : mark.p;
    const span = Math.max(1, Math.abs(x)) * 1e-6;
    const range: Extent = [x - span, x + span];
    let points: PairPoint[] = [];
    if (mark.kind === "교점") {
      const target = rows.get(mark.otherId!)!.paths[0];
      const g = explicit(target, degrees);
      if (path.kind === target.kind) {
        points =
          exactMeetings(f.node, g.node, range, degrees)?.points.filter((p) =>
            fits(g.f(p.x.value), p.y.value),
          ) ?? [];
      } else {
        // x=g(y), y=f(x). Preserve the original restrictions on both graphs.
        const nested = resolveParameters(substitute(g.node, "x", f.node), {}, degrees);
        points =
          exactMeetings(nested, X, range, degrees)
            ?.points.map((p) => pointAnalysis(f, p.x.text, p.x.value, degrees).point)
            .filter((p) => fits(g.f(p.y.value), p.x.value)) ?? [];
      }
    } else if (mark.kind === "극대" || mark.kind === "극소") {
      points =
        variation(f, range, [String(range[0]), String(range[1])])
          ?.points.filter((s) => s.turn === (mark.kind === "극대" ? "max" : "min"))
          .map((s) => s.point) ?? [];
    } else if (mark.kind === (reverse ? "y절편" : "x절편")) {
      points = exactMeetings(f.node, ZERO, range, degrees)?.points ?? [];
    } else points = [pointAnalysis(f, "0", 0, degrees).point];
    const matches = points.filter(
      (p) =>
        p.x.exact && p.y.exact && fits(x, p.x.value) && fits(y, p.y.value) && fits(f.f(p.x.value), p.y.value),
    );
    if (matches.length !== 1) return;
    const p = matches[0];
    return reverse ? { x: p.y, y: p.x } : p;
  });
  return result.ok ? result.value : undefined;
}
