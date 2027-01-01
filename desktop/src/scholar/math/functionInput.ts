import { tx } from "../labels";
import { parse, compile, type Node, type Scope } from "./expressions";
import { mathInput } from "./localNumber";
import { finite, type Extent } from "./numeric";

import { functionNames, isNamed, namedCall, callKeys, type Definitions } from "./named";
export type { Definitions } from "./named";
export type IntegralInput = { integrand: string; lower: string; upper: string; variable: string };
export { defaultF, defaultG, defaultBounds, defaultFormula } from "./notebook";

export function badCommand(): never {
  throw Error(tx("수식과 계산 범위를 확인하세요."));
}

function plain(text: string) {
  return mathInput(text)
    .trim()
    .replace(/[−–]/g, "-")
    .replace(/\\infty\b/gi, "∞")
    .replace(/\\pi\b/gi, "π")
    .replace(/\\(?:,|;|!|quad|left|right)/g, " ")
    .replace(/\\(sin|cos|tan|exp|ln|sqrt|log|abs)\b/g, "$1")
    .replace(/\\int\b|\\int(?=_)/gi, "∫")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")");
}

const inf = /^(?:∞|inf(?:inity|inite)?|무한대)$/i;
export function infinity(raw: string): number | undefined {
  let s = plain(raw).replace(/\s+/g, "");
  if (s.startsWith("(") && s.endsWith(")")) s = s.slice(1, -1);
  if (inf.test(s.replace(/^[+-]/, ""))) return s.startsWith("-") ? -Infinity : Infinity;
  return undefined;
}

export function bound(raw: string, scope: Scope = {}, deg = false) {
  const limit = infinity(raw);
  return limit ?? finite(compile(parse(plain(raw), Object.keys(scope)), deg)(scope));
}

// Only split outer commas. log(x, 2), nCr and nested function calls are atoms.
export function argumentsOf(text: string) {
  const args: string[] = [];
  let start = 0,
    depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")" && --depth < 0) badCommand();
    if (c === "," && !depth) {
      args.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth !== 0) badCommand();
  args.push(text.slice(start).trim());
  if (args.some((s) => !s)) badCommand();
  return args;
}

function operand(s: string) {
  const expr = s.trim();
  if (/^\|[^|]+\|$/.test(expr)) return "abs(" + expr.slice(1, -1) + ")";
  return expr;
}

export function integralInput(input: string, fallback = "f(x)"): IntegralInput | null {
  const s = plain(input);
  if (s.length > 1600) badCommand();
  const head = /^(?:integral|integrate|int|정적분|적분)(?=[\s(_\[]|$)|^∫/i.exec(s);
  if (!head) return null;
  const tail = s.slice(head[0].length).trim();
  function result(body: string, lower: string, upper: string, variable = "") {
    const dx = /(?:\s+|(?<=[)\dπ²³xtuvyz]))d\s*([xtuvyz])\s*$/i.exec(body);
    if (dx) {
      body = body.slice(0, dx.index).trim();
      if (variable && variable.toLowerCase() !== dx[1].toLowerCase()) badCommand();
      variable = dx[1];
    }
    if (variable && !/^[xtuvyz]$/i.test(variable)) badCommand();
    const integrand = operand(body.replace(/^of\s+/i, "")) || fallback.trim();
    if (!integrand || !lower || !upper) badCommand();
    return {
      integrand,
      lower: lower.trim(),
      upper: upper.trim(),
      variable: variable.toLowerCase() || "x",
    };
  }
  const trailing = /^(.+?)\s+from\s+(.+?)\s+to\s+(.+)$/is.exec(tail);
  if (trailing) return result(trailing[1], trailing[2], trailing[3]);
  if (tail.startsWith("(") && tail.endsWith(")")) {
    const args = argumentsOf(tail.slice(1, -1));
    if (args.length === 2) return result("", args[0], args[1]);
    if (args.length === 3) {
      if (
        !/[a-z]\b/i.test(args[0].replace(/\b(inf|infinity|infinite|pi|e)\b/gi, "")) &&
        (/\b[xtuvyz]\b/i.test(args[2]) || namedCall(args[2])) &&
        infinity(args[2]) === undefined
      )
        return result(args[2], args[0], args[1]);
      return result(args[0], args[1], args[2]);
    }
    if (args.length === 4) return result(args[0], args[2], args[3], args[1]);
    badCommand();
  }
  const bracket = /^\[([^\]]+)\]\s*(.*)$/s.exec(tail);
  if (bracket) {
    const bounds = argumentsOf(bracket[1]);
    if (bounds.length !== 2) badCommand();
    return result(bracket[2], bounds[0], bounds[1]);
  }
  const subscript =
    /^_\s*(\([^()]*\)|[^\s^]+)\s*\^\s*(\([^()]*\)|[+-]?(?:∞|inf(?:inity|inite)?|π|pi|[\d.]+))\s*(.*)$/is.exec(
      tail,
    );
  if (subscript) return result(subscript[3], subscript[1], subscript[2]);
  const range = /^(?:from\s+)?(.+?)(?:\s+to\s+|\s*\.\.\s*)(.+)$/is.exec(tail);
  if (range) {
    const [, lower, after] = range;
    let j = 0,
      depth = 0;
    for (; j < after.length; j++) {
      if (after[j] === "(") depth++;
      else if (after[j] === ")") depth--;
      if (depth < 0) badCommand();
      if (!depth && /\s/.test(after[j])) {
        const left = after.slice(0, j).trim(),
          right = after.slice(j).trim();
        if (!/[+\-*/^]$/.test(left) && !/^[*/^]/.test(right)) break;
      }
    }
    return result(after.slice(j), lower, after.slice(0, j));
  }
  badCommand();
}

export function evalOn(tree: Node, params: Scope = {}, degrees = false) {
  const fn = compile(tree, degrees);
  const context = { ...params, x: 0 };
  return (x: number) => {
    context.x = x;
    return fn(context);
  };
}

export function expandFormula(raw: string, defs: Definitions, vars: string[] = [], variable = "x") {
  const functions = functionNames(defs, [variable, ...vars]);
  const lookup = new Map<string, Node>();
  const used = new Set<string>();
  const references = new Set<string>();
  const formula = parse(operand(raw), [variable, ...vars], functions);
  function definition(key: string) {
    const cached = lookup.get(key);
    if (cached) return cached;
    const source = defs[key]
      ?.trim()
      .replace(new RegExp("^" + key + "\\s*\\(\\s*x\\s*\\)\\s*=\\s*", "i"), "");
    if (!source) throw Error(tx("{0}(x)를 먼저 입력하세요.", key));
    const tree = parse(operand(source), ["x", ...vars], functions);
    lookup.set(key, tree);
    return tree;
  }
  let budget = 512;
  function expand(n: Node, param: string, arg: Node, stack: string[], depth: number): Node {
    if (--budget < 0 || depth > 110) throw Error(tx("수식을 나누어 입력하세요."));
    if (n.op === "name") return n.key === param ? arg : n;
    if (n.op !== "call") return n;
    const parts = n.args.map((a) => expand(a, param, arg, stack, depth + 1));
    if (isNamed(n.key)) {
      if (stack.includes(n.key)) throw Error(tx("함수가 자기 자신을 참조합니다."));
      used.add(n.key);
      return expand(definition(n.key), "x", parts[0], [...stack, n.key], depth + 1);
    }
    return { ...n, args: parts };
  }
  const node = expand(formula, variable, { op: "name", key: "x" }, [], 0);
  // Substituted arguments may be shared nodes. Count their expanded size too,
  // before differentiation, TeX or a plot can turn a small input into a large tree.
  let entries = 0;
  function verify(t: Node, level: number) {
    if (++entries > 480 || level > 120) throw Error(tx("수식을 나누어 입력하세요."));
    if (t.op === "call") t.args.forEach((c) => verify(c, level + 1));
    else if (t.op === "name") references.add(t.key);
  }
  verify(node, 0);
  return { node, formula, used, references };
}

export function sourceOf(node: Node, variable = "x"): string {
  if (node.op === "name") return node.key === variable ? "x" : node.key;
  if (node.op === "value") return node.literal ?? (node.x < 0 ? "(" + node.x + ")" : String(node.x));
  const parts = node.args.map((child) => sourceOf(child, variable));
  if (node.key === "neg") return "(-" + parts[0] + ")";
  if (node.key === "pct") return "(" + parts[0] + ")%";
  if (["+", "-", "*", "/", "^"].includes(node.key)) return "(" + parts[0] + node.key + parts[1] + ")";
  return node.key + "(" + parts.join(",") + ")";
}

export function inX(input: IntegralInput) {
  if (input.variable === "x") return input.integrand;
  return sourceOf(
    parse(operand(input.integrand), [input.variable, "a", "b"], callKeys(input.integrand).filter(k => k !== input.variable)),
    input.variable,
  );
}

export function boundTeX(raw: string) {
  const limit = infinity(raw);
  if (limit !== undefined) return limit < 0 ? "-\\infty" : "\\infty";
  return null;
}

// The drawing window is independent of the numerical integration domain.
export function displayRange(a: number, b: number, features: number[] = []): Extent {
  const l = Math.min(a, b),
    r = Math.max(a, b);
  if (a === b && Number.isFinite(a)) {
    const delta = Math.max(1, Math.abs(a) * 0.1);
    return [a - delta, a + delta];
  }
  if (l === -Infinity && r === Infinity) return [Math.min(-6, ...features), Math.max(6, ...features)];
  if (l === -Infinity) return [Math.min(Math.min(0, r) - Math.max(8, Math.abs(r) * 0.1), ...features), r];
  if (r === Infinity) return [l, Math.max(Math.max(0, l) + Math.max(8, Math.abs(l) * 0.1), ...features)];
  return [l, r];
}

// Locate exponential concentration from the syntax tree. A set of Gauss
// nodes can miss a narrow peak entirely, even when both embedded rules agree.
type Quadratic = [number, number, number];
function polynomial(node: Node, scope: Scope): Quadratic | null {
  if (node.op === "name" && node.key === "x") return [0, 1, 0];
  if (node.op !== "call") return [compile(node)(scope), 0, 0];
  const a = polynomial(node.args[0], scope);
  if (!a) return null;
  if (node.key === "neg") return [-a[0], -a[1], -a[2]];
  if (!node.args[1]) return null;
  const b = polynomial(node.args[1], scope);
  if (!b) return null;
  switch (node.key) {
    case "+":
      return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    case "-":
      return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    case "*":
      if ((a[2] && (b[1] || b[2])) || (b[2] && a[1])) return null;
      return [a[0] * b[0], a[0] * b[1] + a[1] * b[0], a[0] * b[2] + a[1] * b[1] + a[2] * b[0]];
    case "/":
      if (b[1] || b[2] || !b[0]) return null;
      return [a[0] / b[0], a[1] / b[0], a[2] / b[0]];
    case "pow":
    case "^":
      if (b[1] || b[2] || b[0] !== 2 || a[2]) return null;
      return [a[0] ** 2, 2 * a[0] * a[1], a[1] ** 2];
    default:
      return null;
  }
}
// Near a nonzero endpoint, rounding a + dx to a can turn an integrable
// singularity into a division by zero. Keep dx separate only inside linear
// or quadratic factors that vanish at a. The expansion is exact, not a fit.
export function nearEndpoint(node: Node, scope: Scope, deg = false, absolute = false) {
  return (a: number) => {
    if (!a) return;
    const env: Scope = { ...scope, x: a };
    const delta: Node = { op: "name", key: "_dx" };
    const number = (x: number): Node => ({ op: "value", x });
    const op = (key: string, l: Node, r: Node): Node => ({ op: "call", key, args: [l, r] });
    let changed = false;
    function translate(t: Node): Node {
      if (t.op !== "call") return t;
      const p = polynomial(t, scope);
      if (
        p &&
        p.every(Number.isFinite) &&
        (p[1] || p[2]) &&
        compile(t, deg)(env) === 0 &&
        (p[2] * a + p[1]) * a + p[0] === 0
      ) {
        const slope = p[1] + 2 * p[2] * a;
        if (Number.isFinite(slope)) {
          changed = true;
          return op(
            "*",
            delta,
            p[2] ? op("+", number(slope), op("*", number(p[2]), delta)) : number(slope),
          );
        }
      }
      return { ...t, args: t.args.map(translate) };
    }
    const translated = translate(node);
    if (!changed) return;
    const f = compile(translated, deg);
    return (dx: number) => {
      env.x = a + dx;
      env._dx = dx;
      const y = f(env);
      return absolute ? Math.abs(y) : y;
    };
  };
}

export function integrationHints(
  node: Node,
  scope: Scope,
  from: number,
  to: number,
  features?: number[],
) {
  const l = Math.min(from, to),
    r = Math.max(from, to);
  const cuts = new Set<number>();
  function split(x: number) {
    if (!Number.isFinite(x) || x <= l || x >= r || cuts.size >= 48) return;
    const tolerance = Number.EPSILON * 8 * Math.max(1, Math.abs(x));
    if (x - l > tolerance && r - x > tolerance) cuts.add(x);
  }
  function visit(n: Node) {
    if (n.op !== "call") return;
    const exponent =
      n.key === "exp"
        ? n.args[0]
        : n.key === "^" && n.args[0].op === "name" && n.args[0].key === "e"
          ? n.args[1]
          : undefined;
    if (exponent) {
      const c = polynomial(exponent, scope);
      if (c && c[2] < 0) {
        const center = -c[1] / (2 * c[2]),
          width = 1 / Math.sqrt(-c[2]);
        if (r - l > 20 * width) {
          split(center - 9 * width);
          split(center);
          split(center + 9 * width);
          // Seed the plot as well as the quadrature. A uniform pixel grid
          // can otherwise show a zero curve for a narrow, nonzero Gaussian.
          if (features && features.length < 800 && center >= l && center <= r) {
            for (let i = -24; i <= 24; i++) {
              const t = center + (i * width) / 4;
              if (Number.isFinite(t) && t >= l && t <= r) features.push(t);
            }
          }
        }
      } else if (c && c[2] === 0 && c[1]) {
        const start = c[1] < 0 ? l : r;
        if ((r - l) * Math.abs(c[1]) > 80) split(start - 40 / c[1]);
      }
    }
    n.args.forEach(visit);
  }
  visit(node);
  return [...cuts];
}

// Use wave summation only for a recognised linear oscillation. Sampling a
// general expression at a few points cannot establish periodicity.
export function sinePeriod(node: Node, vars: Scope, degrees = false): number | undefined {
  if (node.op !== "call") return;
  if (node.key === "neg") return sinePeriod(node.args[0], vars, degrees);
  if (["+", "-", "*"].includes(node.key)) {
    for (const i of [0, 1]) {
      const side = node.args[i];
      if (side.op === "value" && (node.key === "*" || side.x === 0))
        return sinePeriod(node.args[1 - i], vars, degrees);
    }
  }
  const carrier = node.key === "/" ? node.args[0] : node;
  if (carrier.op !== "call" || !["sinc", "sin"].includes(carrier.key)) return;
  if (carrier.key === "sin" && node.key !== "/") return;
  const affine = (n: Node): [number, number] | null => {
    if (n.op === "name" && n.key === "x") return [1, 0];
    if (n.op !== "call") return [0, compile(n)(vars)];
    const a = affine(n.args[0]);
    if (!a) return null;
    if (n.key === "neg") return [-a[0], -a[1]];
    if (!n.args[1]) return null;
    const b = affine(n.args[1]);
    if (!b) return null;
    if (n.key === "+") return [a[0] + b[0], a[1] + b[1]];
    if (n.key === "-") return [a[0] - b[0], a[1] - b[1]];
    if (n.key === "*" && !(a[0] && b[0])) return [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
    if (n.key === "/" && !b[0] && b[1]) return [a[0] / b[1], a[1] / b[1]];
    return null;
  };
  const linear = affine(carrier.args[0]);
  if (!linear || !linear[0] || linear[1]) return;
  return (degrees ? 360 : 2 * Math.PI) / Math.abs(linear[0]);
}
