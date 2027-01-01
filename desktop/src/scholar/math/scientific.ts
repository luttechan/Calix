import { additional, isNamed } from "./named";
import { tx } from "../labels";
import { compile, derive, parse, tex, type Node, type Scope } from "./expressions";
import {
  argumentsOf,
  badCommand,
  bound,
  boundTeX,
  evalOn,
  expandFormula,
  integralInput,
  sinePeriod,
  integrationHints,
  nearEndpoint,
  type Definitions,
  type IntegralInput,
} from "./functionInput";
import { mathInput } from "./localNumber";
import { finite, integer, slope } from "./numeric";
import { quadrature } from "./quadrature";
import { polynomialIntegral, type Primitive } from "./primitive";

export type ScientificContext = Definitions & {
  a?: string;
  b?: string;
  expr?: string;
};
export type ScientificResult = {
  value: number;
  tex: string;
  error?: number;
  calls?: number;
  integral?: IntegralInput;
  primitive?: Primitive;
  definitions?: Definitions;
};

export { isScientific } from "./notebook";

export function boundMath(raw: string, names: string[] = []) {
  return boundTeX(raw) ?? tex(parse(raw, names));
}

export function integralMath(input: IntegralInput, formula: Node, names: string[] = []) {
  const expr = tex(formula);
  const body =
    formula.op === "call" && ["+", "-"].includes(formula.key) ? "\\left(" + expr + "\\right)" : expr;
  return (
    "\\int_{" +
    boundMath(input.lower, names) +
    "}^{" +
    boundMath(input.upper, names) +
    "}" +
    body +
    "\\,\\mathrm{d}" +
    input.variable
  );
}

export function evaluateIntegral(
  input: IntegralInput,
  defs: Definitions,
  scope: Scope,
  deg: boolean,
  tol: number,
  points: number[] = [],
) {
  const names = Object.keys(scope);
  const { node, formula } = expandFormula(input.integrand, defs, names, input.variable);
  const from = bound(input.lower, scope, deg),
    to = bound(input.upper, scope, deg);
  const fn = evalOn(node, scope, deg);
  const result = quadrature(fn, from, to, tol, {
    points,
    hints: integrationHints(node, scope, from, to),
    period: sinePeriod(node, scope, deg),
    near: nearEndpoint(node, scope, deg),
  });
  return {
    ...result,
    tex: integralMath(input, formula, names),
    integral: input,
    definitions: defs,
    primitive: polynomialIntegral(node, input, result),
  };
}

function derivative(tree: Node, vars: Scope, x: number, order: number, deg: boolean) {
  const f = evalOn(tree, vars, deg);
  finite(f(x));
  if (deg) {
    if (order !== 1) throw Error(tx("미적분에서는 라디안을 사용합니다."));
    return slope(f, x);
  }
  let d = tree;
  for (let i = 0; i < order; i++) {
    let next: Node;
    try {
      next = derive(d);
    } catch (e) {
      if (i + 1 === order) return slope(evalOn(d, vars), x);
      throw e;
    }
    finite(evalOn(next, vars)(x));
    d = next;
  }
  return finite(evalOn(d, vars)(x));
}

// Test the two sides separately, never by averaging the samples across a jump.
export function limitOf(f: (x: number) => number, at: number, side = "both") {
  if (!["left", "right", "both", "-", "+"].includes(side)) badCommand();
  const sample = (direction: number, scale: number) => {
    const infinite = !Number.isFinite(at);
    let h = scale * (infinite ? 0.5 : Math.max(1, Math.abs(at)) * 0.125);
    let prev = NaN,
      priorEstimate = NaN,
      stable = 0,
      magnitude = 0;
    for (let k = 0; k < 46; k++, h /= 2) {
      const x = infinite ? Math.sign(at) / h : at + direction * h;
      if (x === at) break;
      const v = f(x);
      if (!Number.isFinite(v)) {
        stable = 0;
        prev = NaN;
        continue;
      }
      const estimate = 2 * v - prev;
      magnitude = Math.max(magnitude, Math.abs(v));
      const unit = Math.max(Math.min(1, magnitude), Math.abs(estimate));
      if (
        Number.isFinite(estimate) &&
        Math.abs(estimate - priorEstimate) <= 1e-9 * unit &&
        Math.abs(v - prev) <= 3e-5 * unit
      ) {
        if (++stable >= 4 && k >= 9) return { estimate, unit };
      } else stable = 0;
      priorEstimate = estimate;
      prev = v;
    }
    throw Error(tx("유한한 극한값을 확인할 수 없습니다."));
  };
  const one = (direction: number) => {
    // A dyadic sequence alone can alias every zero of sin(pi/x).
    const a = sample(direction, 1),
      b = sample(direction, Math.SQRT2);
    if (Math.abs(a.estimate - b.estimate) > 1e-8 * Math.max(a.unit, b.unit))
      throw Error(tx("유한한 극한값을 확인할 수 없습니다."));
    return { estimate: a.estimate / 2 + b.estimate / 2, unit: Math.max(a.unit, b.unit) };
  };
  if (!Number.isFinite(at) || side === "right" || side === "+") return one(1).estimate;
  const l = one(-1);
  if (side === "left" || side === "-") return l.estimate;
  const r = one(1);
  if (Math.abs(l.estimate - r.estimate) > 1e-8 * Math.max(l.unit, r.unit))
    throw Error(tx("좌극한과 우극한이 다릅니다."));
  return l.estimate / 2 + r.estimate / 2;
}

function series(f: (x: number) => number, start: number, end: number, product: boolean) {
  integer(start, -10000000, 10000000);
  if (end !== Infinity) integer(end, start, start + 99999);
  if (product && end === Infinity) badCommand();
  let total = product ? 1 : 0,
    correction = 0;
  // Romberg extrapolation of successive doubled partial sums. Check the
  // unextrapolated increments too so divergent or periodic tails are rejected.
  let prev: number[] = [],
    previousStep = Infinity,
    previousAbs = Infinity,
    stable = 0,
    block = 0;
  let next = 32,
    alternating = true,
    lastTerm = 0,
    magnitude = 0;
  for (let n = start; n <= end && n < start + 100000; n++) {
    const term = finite(f(n));
    if (product) {
      total = finite(total * term);
      continue;
    }
    if (end === Infinity && alternating) {
      if (n > start && (Math.sign(term) === Math.sign(lastTerm) || Math.abs(term) >= Math.abs(lastTerm)))
        alternating = false;
      lastTerm = term;
    }
    const adj = term - correction,
      sum = total + adj;
    correction = sum - total - adj;
    total = finite(sum);
    block += Math.abs(term);
    if (end !== Infinity || n - start + 1 !== next) continue;
    const row = [total];
    for (let j = 0; j < Math.min(5, prev.length); j++)
      row.push(row[j] + (row[j] - prev[j]) / (2 ** (j + 1) - 1));
    const step = Math.abs(total - prev[0]);
    const estimate = row[row.length - 1];
    magnitude = Math.max(magnitude, block);
    const threshold = 1e-10 * Math.max(Math.min(1, magnitude), Math.abs(estimate));
    if (
      prev.length >= 5 &&
      Math.abs(estimate - prev[prev.length - 1]) <= threshold &&
      (step < previousStep * 0.95 || step <= threshold) &&
      (block < previousAbs * 0.98 ||
        block === 0 ||
        (alternating && Math.abs(lastTerm) * 1.7 < Math.abs(f(n - next / 2))))
    ) {
      if (++stable >= 3) return finite(estimate);
    } else stable = 0;
    previousStep = step;
    previousAbs = block;
    block = 0;
    prev = row;
    next *= 2;
  }
  if (end === Infinity) throw Error(tx("급수의 수렴을 확인할 수 없습니다."));
  return total;
}

function doubleIntegral(args: string[], defs: Definitions, vars: Scope, deg: boolean): ScientificResult {
  if (args.length !== 5) badCommand();
  const [raw, x0, x1, y0, y1] = args,
    names = Object.keys(vars);
  const l = finite(bound(x0, vars, deg)),
    r = finite(bound(x1, vars, deg));
  const inner = [...names, "x"];
  const lower = parse(y0, inner),
    upper = parse(y1, inner);
  const lo = evalOn(lower, vars, deg),
    hi = evalOn(upper, vars, deg);
  const { node, formula } = expandFormula(raw, defs, [...names, "y"]);
  const f = compile(node, deg),
    scope = { ...vars, x: 0, y: 0 };
  let calls = 0,
    uncertainty = 0;
  const outer = quadrature(
    (x) => {
      scope.x = x;
      const low = finite(lo(x)),
        high = finite(hi(x));
      const inner = quadrature(
        (y) => {
          if (++calls > 450000) throw Error(tx("수렴하지 않습니다. 구간을 나누세요."));
          scope.y = y;
          return f(scope);
        },
        low,
        high,
        1e-9,
      );
      uncertainty = Math.max(uncertainty, inner.error);
      return inner.value;
    },
    l,
    r,
    1e-8,
    { maxCalls: 4000 },
  );
  return {
    value: outer.value,
    calls,
    error: outer.error + Math.abs(r - l) * uncertainty,
    tex:
      "\\int_{" +
      boundMath(x0, names) +
      "}^{" +
      boundMath(x1, names) +
      "}\\int_{" +
      tex(lower) +
      "}^{" +
      tex(upper) +
      "}\\left(" +
      tex(formula) +
      "\\right)\\,\\mathrm{d}y\\,\\mathrm{d}x",
  };
}

const operator =
  /\b(int2|doubleint|diff|derivative|limit|lim|sum|prod|product|integral|integrate|int)\s*\(/i;

export function scientific(
  raw: string,
  deg = false,
  ans = 0,
  context: ScientificContext = {},
): ScientificResult {
  if (raw.length > 1600) badCommand();
  const defs: Definitions = { f: context.f, g: context.g, ...additional(context) };
  const fields = mathInput(raw)
    .replaceAll("∑", "sum")
    .replaceAll("∏", "prod")
    .trim()
    .split(/[;\n]+/);
  const body = fields.pop()!.trim();
  if (!body) badCommand();
  for (const field of fields) {
    const matched = /^\s*([a-z]\d*)\s*\(\s*x\s*\)\s*=\s*(.+)$/i.exec(field);
    if (!matched || !isNamed(matched[1].toLowerCase())) badCommand();
    defs[matched[1].toLowerCase()] = matched[2].trim();
  }
  const vars: Scope = { ans };
  for (const key of ["a", "b"] as const) {
    const raw = context[key];
    if (raw === undefined) continue;
    try {
      vars[key] = finite(bound(raw));
    } catch {
      vars[key] = NaN;
    }
  }
  const names = Object.keys(vars);
  const get = (s: string) => bound(s, vars, deg);
  function single(text: string): ScientificResult {
    const input = integralInput(text, context.expr || "f(x)");
    if (input) return evaluateIntegral(input, defs, vars, deg, 1e-10);
    const match = operator.exec(text);
    if (!match || match.index || !text.endsWith(")")) badCommand();
    const op = match[1].toLowerCase(),
      args = argumentsOf(text.slice(match[0].length, -1));
    if (op === "int2" || op === "doubleint") return doubleIntegral(args, defs, vars, deg);
    if (["sum", "prod", "product"].includes(op)) {
      const index = args.length === 4 ? args[1].toLowerCase() : "x";
      if ((args.length !== 3 && args.length !== 4) || !/^[kxinjmt]$/.test(index)) badCommand();
      const [from, to] = args.slice(-2),
        product = op !== "sum";
      const { node, formula } = expandFormula(args[0], defs, names, index);
      return {
        value: series(evalOn(node, vars, deg), get(from), get(to), product),
        tex:
          (product ? "\\prod" : "\\sum") +
          "_{" +
          index +
          "=" +
          boundMath(from, names) +
          "}^{" +
          boundMath(to, names) +
          "}" +
          tex(formula),
      };
    }
    if (args.length < 2 || args.length > 3) badCommand();
    const { node, formula } = expandFormula(args[0], defs, names);
    const x = get(args[1]),
      point = boundMath(args[1], names);
    if (op === "limit" || op === "lim") {
      const side = args[2]?.toLowerCase() || "both";
      const sign = side === "both" ? "" : side === "left" || side === "-" ? "^{-}" : "^{+}";
      return {
        value: limitOf(evalOn(node, vars, deg), x, side),
        tex: "\\lim_{x\\to " + point + sign + "} " + tex(formula),
      };
    }
    const n = args[2] ? integer(get(args[2]), 1, 8) : 1;
    const exponent = n === 1 ? "" : "^{" + n + "}";
    return {
      value: derivative(node, vars, finite(x), n, deg),
      tex:
        "\\left.\\frac{\\mathrm{d}" +
        exponent +
        "}{\\mathrm{d}x" +
        exponent +
        "}\\left(" +
        tex(formula) +
        "\\right)\\right|_{x=" +
        point +
        "}",
    };
  }
  let source = body;
  // Parenthesised special operators can participate in ordinary arithmetic.
  // Results become bounded scalar symbols, never executable strings.
  const labels: string[] = [];
  for (let n = 0; n <= 12; n++) {
    const matched = operator.exec(source);
    if (!matched) {
      if (!n && integralInput(source, context.expr || "f(x)")) return single(source);
      break;
    }
    if (n === 12) badCommand();
    let end = matched.index + matched[0].length,
      depth = 1;
    while (end < source.length && depth) {
      if (source[end] === "(") depth++;
      else if (source[end] === ")") depth--;
      end++;
    }
    if (depth) badCommand();
    if (n === 0 && matched.index === 0 && end === source.length) return single(source);
    if (matched.index === 0 && /\sfrom\s/i.test(source.slice(end))) return single(source);
    const inner = single(source.slice(matched.index, end));
    const name = "subtotal" + n;
    if (new RegExp("\\b" + name + "\\b", "i").test(body)) badCommand();
    vars[name] = inner.value;
    labels.push(inner.tex);
    source = source.slice(0, matched.index) + " " + name + " " + source.slice(end);
  }
  const { node, formula, references } = expandFormula(source, defs, Object.keys(vars));
  if (references.has("x")) badCommand();
  const value = finite(compile(node, deg)(vars));
  return {
    value,
    tex: tex(formula).replace(/subtotal_\{(\d+)\}/g, (_, n) => "\\left(" + labels[+n] + "\\right)"),
  };
}
