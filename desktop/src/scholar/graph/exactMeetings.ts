import { parse, type Node } from "../math/expressions";
import { coefficients, minus, one, plus, ratio, times, zero, type Q, type Poly } from "../math/primitive";
import { polynomialExpression } from "../math/closed";
export { polynomialExpression } from "../math/closed";
import {
  asReal,
  evaluateSurd,
  fraction,
  piMultiple,
  divide,
  signOf,
  polynomialRoots,
  quotient,
  qValue,
  angleParts,
  standardSine,
  standardTangent,
  sineOf,
  scale,
  type RealForm,
  type Surd,
} from "../math/realForm";
import type { Extent } from "../math/numeric";
import { factorRoots } from "../math/factors";

export type Equation = { text: string; math: string };
export type PairPoint = { x: RealForm; y: RealForm };
export type Solution = {
  steps: Equation[];
  points: PairPoint[];
  all?: boolean;
  approximate?: boolean;
  overflow?: boolean;
  overlap?: boolean;
};
export const maxPoints = 128;
const X: Node = { op: "name", key: "x" };
const ONE: Node = { op: "value", x: 1 };
const TWO: Node = { op: "value", x: 2 };
export const ZERO: Node = { op: "value", x: 0 };
export const op = (key: string, ...args: Node[]): Node => ({ op: "call", key, args });
const reject = (): never => {
  throw Error();
};

export function resolveParameters(tree: Node, raw: Record<string, string>, degrees = false): Node {
  const parsed = new Map<string, Node>();
  let remaining = 1200;
  function insert(n: Node): Node {
    if (--remaining < 0) return reject();
    if (n.op === "call") {
      const args = n.args.map(insert);
      if (n.key === "*") {
        if (args[0].op === "value" && args[0].x === 1 && !args[0].literal) return args[1];
        if (args[1].op === "value" && args[1].x === 1 && !args[1].literal) return args[0];
      }
      return { ...n, args };
    }
    if (n.op === "name" && Object.hasOwn(raw, n.key)) {
      if (degrees && /(?:sin|cos|tan|cot|sec|csc|polar|arg)/i.test(raw[n.key])) return reject();
      if (!parsed.has(n.key)) parsed.set(n.key, parse(raw[n.key], []));
      remaining -= raw[n.key].length;
      if (remaining < 0) return reject();
      return parsed.get(n.key)!;
    }
    return n;
  }
  return insert(tree);
}

export function within(x: number, [lo, hi]: Extent) {
  return lo <= x && x <= hi;
}
function reducedEquation(p: Poly, variable = "x"): Equation {
  const out = polynomialExpression(p, variable);
  return { text: out.text + " = 0", math: out.math + "=0" };
}
export function polynomialSteps(p: Poly, variable = "x") {
  const result = factorRoots(p);
  const steps = [reducedEquation(p, variable)];
  if (result.factors) {
    const list = result.factors.map((factor) => polynomialExpression(factor, variable));
    steps.push({
      text: list.map((t) => "(" + t.text + ")").join("*") + " = 0",
      math: list.map((t) => "\\left(" + t.math + "\\right)").join("") + "=0",
    });
  }
  if (result.squared) {
    const symbol = variable === "u" ? "v" : "u";
    steps.push({ text: symbol + " = " + variable + "^2", math: symbol + "=" + variable + "^2" });
    steps.push(reducedEquation(result.squared, symbol));
  }
  if (result.discriminant) {
    const D = fraction(result.discriminant);
    steps.push({ math: "\\Delta=b^2-4ac=" + D.math, text: "D = b^2 - 4ac = " + D.text });
    const denom = fraction(times(ratio(2n), p[2])),
      minusB = fraction(minus(p[1]));
    if (D.value < 0) steps.push({ text: "D < 0", math: "\\Delta<0" });
    else
      steps.push({
        text:
          variable +
          " = (" +
          minusB.text +
          (D.value ? " +/- sqrt(" + D.text + ")" : "") +
          ") / (" +
          denom.text +
          ")",
        math:
          variable +
          "=\\frac{" +
          minusB.math +
          (D.value ? "\\pm\\sqrt{" + D.math + "}" : "") +
          "}{" +
          denom.math +
          "}",
      });
  }
  return { ...result, steps };
}
function solvePolynomial(left: Node, right: Node, bounds: Extent): Solution {
  const lhs = coefficients(left);
  const gap = coefficients(op("-", left, right));
  const { roots, steps, all } = polynomialSteps(gap);
  const points = roots
    .map((v) => ({ x: asReal(v), y: asReal(evaluateSurd(lhs, v)) }))
    .filter(({ x }) => within(x.value, bounds))
    .sort((u, v) => u.x.value - v.x.value);
  return { steps, points, all };
}
function rationalMeeting(left: Node, right: Node, bounds: Extent): Solution {
  function fractionOf(n: Node): [Node, Node] {
    return n.op === "call" && n.key === "/" ? [n.args[0], n.args[1]] : [n, ONE];
  }
  const [a, b] = fractionOf(left),
    [c, d] = fractionOf(right);
  if (b === ONE && d === ONE) return reject();
  const aPoly = coefficients(a),
    bPoly = coefficients(b),
    dPoly = coefficients(d);
  const gap = coefficients(op("-", op("*", a, d), op("*", c, b)));
  const { roots, steps, all } = polynomialSteps(gap);
  if (all) return reject(); // A common zero of the denominators can leave a hole.
  const points: PairPoint[] = [];
  for (const denominator of [bPoly, dPoly]) {
    if (denominator.length === 1) {
      if (!denominator[0][0]) return reject();
      continue;
    }
    const s = reducedEquation(denominator);
    steps.unshift({ math: s.math.replace("=0", "\\ne 0"), text: s.text.replace("= 0", "!= 0") });
  }
  for (const root of roots) {
    const x = asReal(root);
    if (!within(x.value, bounds)) continue;
    const u = evaluateSurd(bPoly, root),
      v = evaluateSurd(dPoly, root);
    if (!signOf(u) || !signOf(v)) continue;
    points.push({ x, y: asReal(divide(evaluateSurd(aPoly, root), u)) });
  }
  return { steps, points: points.sort((a, b) => a.x.value - b.x.value) };
}

function radicalMeeting(left: Node, right: Node, bounds: Extent): Solution {
  const special = (n: Node) => n.op === "call" && ["abs", "sqrt"].includes(n.key);
  const [expression, other] = special(left) ? [left, right] : [right, left];
  if (expression.op !== "call" || !special(expression)) return reject();
  const p = coefficients(other);
  const inner = expression.key === "sqrt" ? expression.args[0] : op("^", expression.args[0], TWO);
  const { roots, steps, all } = polynomialSteps(coefficients(op("-", inner, op("^", other, TWO))));
  if (all) return reject(); // abs(x)=x has a whole interval of solutions.
  const condition = reducedEquation(p);
  steps.unshift({
    math: condition.math.replace("=0", "\\ge 0"),
    text: condition.text.replace("= 0", ">= 0"),
  });
  const points = roots.flatMap((v) => {
    const x = asReal(v),
      y = evaluateSurd(p, v);
    return within(x.value, bounds) && signOf(y) >= 0 ? [{ x, y: asReal(y) }] : [];
  });
  return { steps, points: points.sort((a, b) => a.x.value - b.x.value) };
}
function simpleZeroes(left: Node, right: Node, bounds: Extent): Solution {
  const other = coefficients(right);
  if (other.length !== 1 || other[0][0]) return reject();
  function factors(tree: Node): Poly[] {
    if (tree.op === "call") {
      if (tree.key === "*") return tree.args.flatMap(factors);
      if (
        tree.key === "^" &&
        tree.args[1].op === "value" &&
        Number.isSafeInteger(tree.args[1].x) &&
        tree.args[1].x > 0
      )
        return factors(tree.args[0]);
      if (tree.key === "abs" || tree.key === "sqrt") {
        const p = coefficients(tree.args[0]);
        if (p.length === 1 && !p[0][0]) return reject();
        return [p];
      }
    }
    return [coefficients(tree)];
  }
  // Avoid splitting products with undefined factors such as sqrt(x) (x+1).
  if (left.op !== "call" || !["abs", "sqrt", "^", "*"].includes(left.key)) return reject();
  if (left.key === "*" || left.key === "^") coefficients(left);
  const list = factors(left);
  const out: PairPoint[] = [];
  for (const p of list) {
    const { roots, all } = polynomialRoots(p);
    if (all) return { all: true, steps: [], points: [] };
    for (const v of roots) {
      const x = asReal(v);
      if (within(x.value, bounds) && !out.some((pt) => pt.x.text === x.text))
        out.push({ x, y: fraction(zero) });
    }
  }
  return { steps: list.map((p) => reducedEquation(p)), points: out.sort((a, b) => a.x.value - b.x.value) };
}

type Axis = { base: "sin" | "cos" | "tan"; k: Q; phase: Q; deg: boolean };
function harmonic(a: Node, b: Node, deg: boolean): Axis {
  const terms: Axis[] = [];
  function visit(t: Node) {
    if (t.op !== "call") return;
    if (t.key === "sin" || t.key === "cos" || t.key === "tan") {
      const { slope, offset } = angleParts(t.args[0], deg);
      if (!slope[0]) return reject();
      const reverse = slope[0] < 0n;
      terms.push({
        base: t.key,
        k: reverse ? minus(slope) : slope,
        phase: reverse ? minus(offset) : offset,
        deg,
      });
    } else t.args.forEach(visit);
  }
  visit(a);
  visit(b);
  if (!terms.length) return reject();
  return terms.sort((a, b) => qValue(a.k) - qValue(b.k))[0];
}
function transform(t: Node, axis: Axis, seen: { double: boolean }): Node {
  if (t.op === "name" && t.key === "x") return reject();
  if (t.op !== "call") return t;
  if (t.key === "sin" || t.key === "cos" || t.key === "tan") {
    const { slope, offset } = angleParts(t.args[0], axis.deg);
    const [m, d] = quotient(slope, axis.k);
    if (d !== 1n || plus(offset, minus(times(axis.phase, ratio(m))))[0]) return reject();
    if ((m === 1n || m === -1n) && t.key === axis.base) return m === 1n || t.key === "cos" ? X : op("neg", X);
    if ((m === 2n || m === -2n) && t.key === "cos" && axis.base !== "tan") {
      seen.double = true;
      const twice = op("*", TWO, op("^", X, TWO));
      return axis.base === "sin" ? op("-", ONE, twice) : op("-", twice, ONE);
    }
    return reject();
  }
  return { ...t, args: t.args.map((n) => transform(n, axis, seen)) };
}
const half = ratio(1n, 2n);
function knownAngle(u: Surd, kind: Axis["base"]) {
  const list = kind === "tan" ? standardTangent : standardSine;
  const sign = asReal(u).value < 0 ? minus(one) : one;
  const absolute = asReal(scale(u, sign)).text;
  const entry = list.find(([, v]) => asReal(v).text === absolute);
  if (!entry) return;
  const angle = times(entry[0], sign);
  return kind === "cos" ? plus(half, minus(angle)) : angle;
}
const turns = (n: Q, deg: boolean) => (deg ? fraction(times(ratio(180n), n)) : piMultiple(n));
type Branch = { base: RealForm; period: RealForm; at: (n: number) => RealForm };
const integerQ = (n: number) => ratio(BigInt(n));
function branch(base: Q, period: Q, degrees: boolean): Branch {
  return {
    base: turns(base, degrees),
    period: turns(period, degrees),
    at: (n) => turns(plus(base, times(integerQ(n), period)), degrees),
  };
}
function solutionBranches(u: Surd, axis: Axis, deg: boolean): Branch[] {
  const { base: kind, k } = axis;
  const unit = asReal(u);
  if (kind !== "tan" && Math.abs(unit.value) > 1) return [];
  const period = quotient(kind === "tan" ? one : ratio(2n), k);
  const known = knownAngle(u, kind);
  const steps =
    kind === "tan" ||
    (known &&
      ((known[0] === 0n && kind === "cos") ||
        (kind === "cos" && known[0] === known[1]) ||
        (kind === "sin" && 2n * (known[0] < 0n ? -known[0] : known[0]) === known[1])))
      ? 1
      : 2;
  const out: Branch[] = [];
  for (let i = 0; i < steps; i++) {
    const offset = quotient(plus(i && kind === "sin" ? one : zero, minus(axis.phase)), k);
    const coefficient = quotient(i ? minus(one) : one, k);
    if (known) {
      out.push(branch(plus(offset, times(coefficient, known)), period, deg));
      continue;
    }
    const angle =
      (kind === "sin" ? Math.asin : kind === "cos" ? Math.acos : Math.atan)(unit.value) *
      (deg ? 180 / Math.PI : 1);
    const factor = fraction(coefficient);
    const sign = coefficient[0] < 0n ? "-" : "+";
    const magnitude = factor.text.replace(/^-/, "");
    const inverse = "a" + kind + "(" + unit.text + ")";
    const at = (n: number): RealForm => {
      const phase = turns(plus(offset, times(integerQ(n), period)), deg);
      const prefix = phase.value ? phase.text + sign : sign === "-" ? "-" : "";
      const text = prefix + (magnitude === "1" ? "" : magnitude + "*") + inverse;
      const latex =
        (phase.value ? phase.math + sign : sign === "-" ? "-" : "") +
        (magnitude === "1" ? "" : factor.math.replace(/^-/, "") + "\\,") +
        "\\arc" +
        kind +
        "\\!\\left(" +
        unit.math +
        "\\right)";
      return { value: phase.value + angle * factor.value, text, math: latex, exact: true };
    };
    out.push({ base: at(0), period: turns(period, deg), at });
  }
  return out;
}
function enumerate(
  branches: { series: Branch; y: (x: RealForm) => RealForm }[],
  bounds: Extent,
  steps: Equation[],
): Solution {
  const all: PairPoint[] = [];
  for (const { series, y } of branches) {
    const { base, period, at } = series;
    const lo = Math.floor((bounds[0] - base.value) / period.value) - 1;
    const hi = Math.ceil((bounds[1] - base.value) / period.value) + 1;
    if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || !(period.value > 0)) return reject();
    steps.push({
      text: "x = " + (base.value ? base.text + " + " : "") + period.text + "*n, n in Z",
      math:
        "x=" +
        (base.value ? base.math + "+" : "") +
        (period.value === 1 ? "" : period.math + "\\,") +
        "n,\\quad n\\in\\mathbb Z",
    });
    for (let n = lo; n <= Math.min(hi, lo + maxPoints + 4); n++) {
      const x = at(n);
      if (!within(x.value, bounds)) continue;
      all.push({ x, y: y(x) });
    }
  }
  const seen = new Set<string>();
  const distinct = all
    .sort((a, b) => a.x.value - b.x.value)
    .filter((p) => {
      if (seen.has(p.x.text)) return false;
      seen.add(p.x.text);
      return true;
    });
  return { steps, points: distinct.slice(0, maxPoints), overflow: distinct.length > maxPoints };
}
function solveTrig(left: Node, right: Node, bounds: Extent, deg: boolean): Solution {
  const axis = harmonic(left, right, deg);
  const seen = { double: false };
  const l = transform(left, axis, seen),
    r = transform(right, axis, seen);
  const lhs = coefficients(l);
  const p = coefficients(op("-", l, r));
  const result = polynomialSteps(p, "u");
  if (result.all && axis.base === "tan") return reject();
  const k = fraction(axis.k),
    phase = turns(axis.phase, deg);
  const suffix = (v: string) => (!axis.phase[0] ? "" : (axis.phase[0] < 0n ? "" : "+") + v);
  const steps = [
    {
      text: "u = " + axis.base + "(" + (k.value === 1 ? "" : k.text + "*") + "x" + suffix(phase.text) + ")",
      math:
        "u=\\" +
        axis.base +
        "\\left(" +
        (k.value === 1 ? "" : k.math + "\\,") +
        "x" +
        suffix(phase.math) +
        "\\right)",
    },
  ];
  if (axis.base !== "tan") {
    steps.push({ text: "-1 <= u <= 1", math: "-1\\le u\\le 1" });
    if (seen.double) {
      const rule = axis.base === "sin" ? "1-2u^2" : "2u^2-1";
      const frequency = fraction(times(ratio(2n), axis.k));
      const shift = turns(times(ratio(2n), axis.phase), deg);
      const theta = (frequency.value === 1 ? "" : frequency.text + "*") + "x" + suffix(shift.text);
      const thetaMath = (frequency.value === 1 ? "" : frequency.math + "\\,") + "x" + suffix(shift.math);
      steps.push({
        text: "cos(" + theta + ") = " + rule,
        math: "\\cos\\left(" + thetaMath + "\\right)=" + rule,
      });
    }
  }
  steps.push(...result.steps);
  const branches = result.roots.flatMap((u) => {
    const y = asReal(evaluateSurd(lhs, u));
    const series = solutionBranches(u, axis, deg);
    const v = asReal(u);
    if (series.length) steps.push({ text: "u = " + v.text, math: "u=" + v.math });
    else steps.push({ text: v.text + " not in [-1, 1]", math: v.math + "\\notin [-1,1]" });
    return series.map((item) => ({ series: item, y: () => y }));
  });
  return { ...enumerate(branches, bounds, steps), all: result.all };
}
// Use sin(A)=sin(B) when sin and cos have different frequencies or phases.
function mixedTrig(left: Node, right: Node, bounds: Extent, deg: boolean): Solution {
  const term = (node: Node) => {
    if (node.op !== "call" || !["sin", "cos"].includes(node.key)) return reject();
    const { slope, offset } = angleParts(node.args[0], deg);
    return node.key === "cos"
      ? { slope: minus(slope), offset: plus(half, minus(offset)) }
      : { slope, offset };
  };
  const a = term(left),
    b = term(right);
  const families = [
    { k: plus(a.slope, minus(b.slope)), c: plus(b.offset, minus(a.offset)) },
    { k: plus(a.slope, b.slope), c: plus(one, minus(plus(a.offset, b.offset))) },
  ];
  if (families.some(({ k, c }) => !k[0] && !(c[0] % (2n * c[1]))))
    return { all: true, points: [], steps: [] };
  const branches = families
    .filter(({ k }) => !!k[0])
    .map(({ k, c }) => {
      const x0 = quotient(c, k),
        p = quotient(ratio(2n), k[0] < 0n ? minus(k) : k);
      const series = branch(x0, p, deg);
      function y(x: RealForm): RealForm {
        const n = Math.round((x.value - series.base.value) / series.period.value);
        const phase = plus(a.offset, times(a.slope, plus(x0, times(integerQ(n), p))));
        try {
          return asReal(sineOf(phase));
        } catch {
          const angle = turns(phase, deg);
          return {
            value: Math.sin(Math.PI * qValue(phase)),
            text: "sin(" + angle.text + ")",
            math: "\\sin\\left(" + angle.math + "\\right)",
            exact: true,
          };
        }
      }
      return { series, y };
    });
  return enumerate(branches, bounds, []);
}

export function exactMeetings(
  left: Node,
  right: Node,
  bounds: Extent,
  degrees: boolean,
): Solution | undefined {
  for (const solve of [
    solvePolynomial,
    simpleZeroes,
    rationalMeeting,
    radicalMeeting,
    solveTrig,
    mixedTrig,
  ]) {
    try {
      const answer = solve(left, right, bounds, degrees);
      if (answer.points.some(({ x, y }) => ![x.value, y.value].every(Number.isFinite))) return;
      return answer;
    } catch {
      // An unsupported identity is handled by the next method or numerical analysis.
    }
  }
}
