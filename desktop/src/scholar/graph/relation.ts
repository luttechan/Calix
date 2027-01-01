import { tx } from "../labels";
import { mathInput } from "../math/localNumber";
import { parse, realOp, tex, type Node, constants } from "../math/expressions";
import { fmt, slope, type Pt, type Fx } from "../math/numeric";
import { scalar } from "../math/input";
import { scaleOf, type Scale, type Row } from "./sheetData";

type Formula = (x: number, y: number, t: number) => number;
type Test = (x: number, y: number, t: number) => boolean;
type Unit = { formula?:(x?:Node,budget?:{left:number})=>Node; calc: Formula; latex: string; axes: Set<string>; cost: number };
export type PathPart = {
  kind: "y" | "x" | "implicit" | "polar" | "param" | "points";
  at: Formula; // y(x), x(y), signed boundary, radius(t) or x(t)
  formula?: () => Node;
  second?: Formula;
  allow?: Test;
  lo?: number;
  hi?: number;
  strict?: boolean;
  fill?: -1 | 1;
  dots?: Pt[];
  indices?: number[];
  movable?: [string, string];
  cost: number;
};
export type Knob = { name: string; value: number; scale: Scale | null; warning?: string };
export type PlotRow = {
  row: Row;
  paths: PathPart[];
  preview?: string;
  error?: string;
  missing?: string[];
  value?: string;
  knob?: Knob;
  badCells?: string[];
  fit?: Fit;
};
export type Fit = { m: number; b: number; r2: number | null };
type Decl = {
  row: Row;
  arg?: string;
  raw: string;
  key: string;
  data?: Unit;
  resolving?: boolean;
};
const finite = (n: number) => {
  if (!Number.isFinite(n)) throw Error(tx("정의되지 않는 값"));
  return n;
};
const single = /^[a-z]\d{0,3}$/;
const axes = new Set(["x", "y", "t"]);
const literal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/;
export const coord = (p: Pt) => "(" + fmt(p[0], 9) + ", " + fmt(p[1], 9) + ")";
const symbol = (k: string) => k.replace(/(\d+)/, "_{$1}");
const textOf = (e: unknown) => (e instanceof Error ? e.message : tx("식을 확인하세요."));
const subscript = "₀₁₂₃₄₅₆₇₈₉";
function basic(s: string) {
  return mathInput(s)
    .trim()
    .toLowerCase()
    .replace(/−|–/g, "-")
    .replace(/[′’]/g, "'")
    .replace(/≤|⩽/g, "<=")
    .replace(/≥|⩾/g, ">=")
    .replace(/[₀-₉]/g, (d) => String(subscript.indexOf(d)))
    .replace(/([a-z])_(?=\d)/g, "$1")
    .replace(/π/g, " pi ")
    .replace(/(?:theta|θ)/g, "t")
    .replace(/×|·|⋅/g, "*")
    .replaceAll("÷", "/")
    .replace(/([a-z])'\s*\(/g, "deriv$1(")
    .replace(/\\(?:left|right)/g, "")
    .replace(/\\(sin|cos|tan|log|ln|pi|sqrt)/g, " $1")
    .replace(/\\(?:cdot|times)/g, "*")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))")
    .replace(/sqrt\{([^{}]+)\}/g, "sqrt($1)")
    .replace(/\^\{([^{}]+)\}/g, "^($1)")
    .replace(/(sin|cos|tan)(?:²|\^2)\s*\(([^()]+)\)/g, "($1($2))^2")
    .replace(/\|([^|]+)\|/g, " abs($1)")
    .replace(/\s+/g, " ")
    .trim();
}
const builtin = new Set(
  "asin acos atan sin cos tan asinh acosh atanh sinh cosh tanh ln log log10 log2 sqrt cbrt abs exp ceil floor round trunc sign rad deg sinc sec csc cot fact arg re im conj atan2 hypot min max pow root ncr npr mod polar".split(
    " ",
  ),
);
function normalize(s: string, decls: Map<string, Decl>) {
  return s
    .replace(/[a-z]+[0-9]*/g, (v, i) => {
      if (
        builtin.has(v) ||
        decls.has(v) ||
        Object.hasOwn(constants, v) ||
        /^deriv[a-z]$/.test(v) ||
        v.length === 1 ||
        single.test(v) ||
        (/^e\d+$/.test(v) && i && /[0-9.]/.test(s[i - 1]))
      )
        return v;
      const tail = v.match(/^(.+?)(sin|cos|tan|sqrt|ln|abs|log|pi)$/);
      if (tail) return tail[1].split("").join(" ") + " " + tail[2];
      const head = v.match(/^(sin|cos|tan|sqrt|ln|abs)([xt])$/);
      if (head) return head[1] + "(" + head[2] + ")";
      if (v.length > 4 && !v.includes("pi")) return v;
      return v.replace(/pi|[a-z]\d*/g, (k) => " " + k + " ").trim();
    })
    .replace(
      /(?<![a-z])(sin|cos|tan|sqrt|ln|abs|log)\s+((?:\d+(?:\.\d*)?\s*)?[xt](?:\s*\^\s*\d+)?)\b/g,
      "$1($2)",
    );
}
function outside(s: string, pattern: RegExp) {
  const out: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") depth--;
    if (depth < 0) throw Error(tx("여는 괄호 누락"));
    if (!depth && pattern.test(c)) {
      out.push(s.slice(start, i).trim());
      if ((c === "<" || c === ">") && s[i + 1] === "=") {
        out.push(c + "=");
        i++;
      } else out.push(c);
      start = i + 1;
    }
  }
  if (depth) throw Error(tx("닫는 괄호 누락"));
  out.push(s.slice(start).trim());
  return out;
}
function list(s: string, separator: RegExp) {
  return outside(s, separator).filter((_, i) => i % 2 === 0);
}
function splitRestrictions(raw: string) {
  const limits: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "{") {
      if (depth++ === 0) start = i;
    } else if (raw[i] === "}") {
      if (--depth < 0) throw Error(tx("여는 중괄호 누락"));
      if (depth === 0 && start > 0 && !raw.slice(start, i).includes(":")) {
        limits.push(raw.slice(start + 1, i));
        raw = raw.slice(0, start) + raw.slice(i + 1);
        i = start - 1;
      }
    }
  }
  if (depth) throw Error(tx("닫는 중괄호 누락"));
  if (limits.length > 12) throw Error(tx("범위 조건이 너무 많습니다."));
  return { body: raw.trim(), limits };
}
function comparison(k: string, a: number, b: number) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return k === "<"
    ? a < b
    : k === "<="
      ? a <= b
      : k === ">"
        ? a > b
        : k === ">="
          ? a >= b
          : a === b;
}
function operator(k: string) {
  return k === "<=" ? "\\le " : k === ">=" ? "\\ge " : k;
}
const ident = (n: string) => single.test(n) && !axes.has(n) && !Object.hasOwn(constants, n);
const join = (units: Unit[]) => new Set(units.flatMap((u) => [...u.axes]));
const weight = (units: Unit[]) => units.reduce((n, u) => n + u.cost, 0);
export function lineFit(data: Pt[]): Fit {
  if (data.length < 2) throw Error(tx("회귀에 필요한 관측값은 2쌍 이상입니다."));
  let a = 0,
    b = 0,
    xx = 0,
    xy = 0,
    yy = 0,
    i = 0;
  for (const [x, y] of data) {
    const dx = x - a,
      dy = y - b;
    a += dx / ++i;
    b += dy / i;
    xx += dx * (x - a);
    xy += dx * (y - b);
    yy += dy * (y - b);
  }
  if (xx <= 0) throw Error(tx("서로 다른 x값이 필요합니다."));
  const m = finite(xy / xx);
  return {
    m,
    b: finite(b - a * m),
    r2: yy > 0 ? Math.max(0, Math.min(1, (xy / xx) * (xy / yy))) : null,
  };
}
function slider(input: Row, key: string, value: number): Knob {
  try {
    const scale = scaleOf(input.slider);
    return {
      name: key,
      value,
      scale,
      warning: value < scale.min || value > scale.max ? tx("슬라이더 범위 밖") : undefined,
    };
  } catch (e) {
    return { name: key, value, scale: null, warning: textOf(e) };
  }
}
const asConst = (n: number): Unit => ({
  calc: () => n,
  cost: 1,
  axes: new Set(),
  latex: String(n),
});
const only = (u: Unit, a: string) => [...u.axes].every((v) => v === a);
function evaluate(u: Unit, x = 0, y = 0, t = 0) {
  return finite(u.calc(x, y, t));
}
function constant(u: Unit) {
  if (u.axes.size) throw Error(tx("상수식이 필요합니다."));
  return evaluate(u);
}
function regression(s: string) {
  return s.replace(/\s/g, "").match(/^y(\d{1,3})~([a-z])\*?x\1\+([a-z])$/);
}
export function relations(items: Row[], degrees = false): PlotRow[] {
  const decls = new Map<string, Decl>();
  const fits = new Map<string, Fit>();
  const bad = new Map<string, string>();
  const columns = new Map<number, { points: Pt[]; index: number[]; bad: string[] }>();
  const texts = items.map((row) => basic(row.text));
  const variables = Array.from("abcdefghijklmnopqrstuvwxyz");
  let missing = new Set<string>();
  const reserve = (decl: Decl) => {
    const old = decls.get(decl.key);
    if (old) {
      bad.set(old.row.id, tx("{0} 중복 정의", decl.key));
      bad.set(decl.row.id, tx("{0} 중복 정의", decl.key));
      return;
    }
    decls.set(decl.key, decl);
  };
  for (const [i, row] of items.entries()) {
    if (row.kind !== "expression") continue;
    const m = texts[i].match(/^([a-z]\d{0,3})(?:\s*\(\s*([a-z])\s*\))?\s*=\s*(.*)$/);
    if (m && ident(m[1]) && !(m[1] === "r" && !m[2] && /(^|[^a-z])t(?![a-z])/.test(m[3]))) {
      if (!m[2] && m[3].startsWith("(") && m[3].endsWith(")")) {
        try {
          if (list(m[3].slice(1, -1), /,/).length === 2) continue;
        } catch {
          /* expression in progress */
        }
      }
      reserve({ row, key: m[1], arg: m[2], raw: m[3] });
    }
  }
  for (const name of decls.keys()) if (!variables.includes(name)) variables.push(name);
  const fn = [...decls.values()].filter((d) => d.arg).flatMap((d) => [d.key, "deriv" + d.key]);
  function resolve(d: Decl): Unit {
    if (bad.has(d.row.id)) throw Error(bad.get(d.row.id));
    if (d.data) return d.data;
    if (d.resolving) throw Error(tx("순환 참조: {0}", d.key));
    d.resolving = true;
    try {
      const node = restricted(d.raw, d.arg);
      if (!d.arg) return (d.data = { ...asConst(constant(node)), latex: node.latex, formula: node.formula });
      if (!only(node, "x")) throw Error(tx("함수의 매개변수를 확인하세요."));
      return (d.data = node);
    } finally {
      d.resolving = false;
    }
  }
  function math(raw: string, arg?: string): Unit {
    if (!raw.trim()) throw Error(tx("식 미완성"));
    const normalized = normalize(raw, decls);
    const tree = parse(normalized, variables, fn);
    let cost = 0;
    const deps = new Set<string>();
    const compile = (n: Node): Formula => {
      cost++;
      if (n.op === "value") return () => n.x;
      const k = n.key;
      if (n.op === "name") {
        if (k === arg || (!arg && k === "x")) {
          deps.add("x");
          return (x) => x;
        }
        if (k === "y") {
          deps.add("y");
          return (_, y) => y;
        }
        if (k === "t") {
          deps.add("t");
          return (_x, _y, t) => t;
        }
        if (Object.hasOwn(constants, k)) return () => constants[k];
        const d = decls.get(k);
        if (!d) {
          missing.add(k);
          return () => NaN;
        }
        if (d.arg) throw Error(tx("{0}의 인수 누락", k));
        const v = constant(resolve(d));
        return () => v;
      }
      const [a, b] = n.args.map(compile);
      const derivative = k.startsWith("deriv");
      const custom = decls.get(derivative ? k.slice(5) : k);
      if (custom?.arg) {
        const u = resolve(custom);
        cost += u.cost * (derivative ? 5 : 1);
        const f: Fx = (x) => u.calc(x, 0, 0);
        if (derivative)
          return (x, y, t) => {
            try {
              return slope(f, a(x, y, t));
            } catch {
              return NaN;
            }
          };
        return (x, y, t) => {
          const v = a(x, y, t);
          return Number.isFinite(v) ? f(v) : NaN;
        };
      }
      return (x, y, t) => {
        const left = a(x, y, t),
          right = b?.(x, y, t);
        return Number.isFinite(left) && (!b || Number.isFinite(right))
          ? realOp(k, left, right, degrees)
          : NaN;
      };
    };
    const calc = compile(tree);
    // Only expand a pinned graph point. Rendering and panning keep the compiled evaluator.
    function formula(x:Node = {op:"name",key:"x"},budget={left:840}):Node {
      function walk(n: Node):Node {
        if (--budget.left<0)throw Error();
        if(n.op==="value")return n;
        if(n.op==="name") {
          if (n.key===(arg??"x"))return x;
          if(Object.hasOwn(constants,n.key) || axes.has(n.key))return n;
          const inner=decls.get(n.key)?.data?.formula;
          if(!inner)throw Error();
          return inner(x,budget);
        }
        const children=n.args.map(walk);
        const fn=decls.get(n.key);
        if (fn?.arg) {
          if(!fn.data?.formula)throw Error();
          return fn.data.formula(children[0],budget);
        }
        if(n.key.startsWith("deriv"))throw Error();
        return {...n,args:children};
      }
      return walk(tree);
    }
    if (missing.size) throw Error(tx("미정 계수"));
    if (cost > 840) throw Error(tx("수식의 계산 범위를 줄이세요."));
    return {
      calc,
      formula,
      cost,
      axes: deps,
      latex: tex(tree)
        .replace(/\\operatorname\{deriv([a-z])\}/g, "$1'")
        .replace(/\\operatorname\{([a-z])\}/g, "$1"),
    };
  }
  function test(raw: string, arg?: string) {
    const parts = outside(raw, /[=<>]/);
    if (parts.length < 3) throw Error(tx("범위에 비교식이 필요합니다."));
    const u = parts.filter((_, i) => !(i % 2)).map((s) => math(s, arg));
    const ops = parts.filter((_, i) => i % 2 === 1);
    const yes: Test = (x, y, t) => {
      let before = u[0].calc(x, y, t);
      for (let i = 0; i < ops.length; i++) {
        const after = u[i + 1].calc(x, y, t);
        if (!comparison(ops[i], before, after)) return false;
        before = after;
      }
      return true;
    };
    return { yes, ops, u, latex: u.map((a, i) => a.latex + operator(ops[i] || "")).join("") };
  }
  function restricted(raw: string, arg?: string): Unit {
    const { body, limits } = splitRestrictions(raw);
    const tests = limits.flatMap((v) => list(v, /,/).map((k) => test(k, arg)));
    let u: Unit;
    if (body.startsWith("{") && body.endsWith("}")) {
      const cases = list(body.slice(1, -1), /,/).map((v) => {
        const [cond, _, result] = outside(v, /:/);
        return result == null
          ? { value: math(cond, arg), cond: null }
          : { value: math(result, arg), cond: test(cond, arg) };
      });
      if (!cases.length || cases.slice(0, -1).some((c) => !c.cond))
        throw Error(tx("구간 조건을 확인하세요."));
      const nodes = cases.flatMap((c) => [c.value, ...(c.cond?.u || [])]);
      u = {
        axes: join(nodes),
        cost: weight(nodes),
        calc: (x, y, t) => {
          for (const c of cases)
            if (!c.cond || c.cond.yes(x, y, t)) return c.value.calc(x, y, t);
          return NaN;
        },
        latex:
          "\\left\\{" +
          cases
            .map((c) => (c.cond?.latex ? c.cond.latex + ":" : "") + c.value.latex)
            .join(",\\;") +
          "\\right\\}",
      };
    } else u = math(body, arg);
    if (!tests.length) return u;
    const all = [u, ...tests.flatMap((a) => a.u)];
    return {
      axes: join(all),
      cost: weight(all),
      calc: (x, y, t) => (tests.every((k) => k.yes(x, y, t)) ? u.calc(x, y, t) : NaN),
      latex: u.latex + tests.map((q) => "\\;\\{" + q.latex + "\\}").join(""),
    };
  }

  // A cell can call a named function, but never another table. Bad entries
  // do not invalidate other rows or alter their row indices.
  for (const row of items) {
    if (row.kind !== "table") continue;
    const points: Pt[] = [],
      index: number[] = [],
      invalid: string[] = [];
    if (columns.has(row.index)) {
      bad.set(row.id, tx("중복된 표 번호"));
      continue;
    }
    row.points.forEach(([x, y], i) => {
      if (!x.trim() || !y.trim()) return;
      missing = new Set();
      const read = (s: string, key: string) => {
        try {
          return literal.test(s) ? finite(+s) : constant(restricted(basic(s)));
        } catch {
          invalid.push(key);
          return NaN;
        }
      };
      const a = read(x, i + "x"),
        b = read(y, i + "y");
      if (Number.isFinite(a + b)) {
        points.push([a, b]);
        index.push(i);
      }
    });
    columns.set(row.index, { points, index, bad: invalid });
  }
  items.forEach((row, i) => {
    if (row.kind !== "expression") return;
    const m = regression(texts[i]);
    if (!m) return;
    try {
      const table = columns.get(+m[1]);
      if (!table) throw Error(tx("표 x_{0}, y_{1} 없음", m[1], m[1]));
      if (!ident(m[2]) || !ident(m[3]) || m[2] === m[3])
        throw Error(tx("회귀계수 이름이 올바르지 않습니다."));
      const fit = lineFit(table.points);
      if (decls.has(m[2]) || decls.has(m[3])) throw Error(tx("이미 정의한 회귀계수입니다."));
      reserve({ row, key: m[2], raw: "", data: asConst(fit.m) });
      reserve({ row, key: m[3], raw: "", data: asConst(fit.b) });
      fits.set(row.id, fit);
    } catch (e) {
      bad.set(row.id, textOf(e));
    }
  });
  function from(row: Row, raw: string): PlotRow {
    const paths: PathPart[] = [];
    const result: PlotRow = { row, paths };
    if (bad.has(row.id)) throw Error(bad.get(row.id));
    if (row.kind === "table") {
      const table = columns.get(row.index)!;
      result.badCells = table.bad;
      paths.push({
        kind: "points",
        dots: table.points,
        indices: table.index,
        at: () => NaN,
        cost: 1,
      });
      return result;
    }
    if (row.kind === "note" || !raw) return result;
    const fit = fits.get(row.id);
    if (fit) {
      const m = regression(raw)!;
      result.fit = fit;
      result.value =
        m[2] +
        " = " +
        fmt(fit.m) +
        "   " +
        m[3] +
        " = " +
        fmt(fit.b) +
        (fit.r2 === null ? "" : "   R² = " + fmt(fit.r2));
      result.preview = "y_{" + m[1] + "}\\sim " + m[2] + "x_{" + m[1] + "}+" + m[3];
      paths.push({ kind: "y", at: (x) => fit.m * x + fit.b, cost: 2 });
      return result;
    }
    const decl = [...decls.values()].find((d) => d.row.id === row.id);
    if (decl) {
      const u = resolve(decl);
      if (!decl.arg) {
        const n = constant(u);
        result.preview = symbol(decl.key) + "=" + u.latex;
        if (literal.test(decl.raw)) result.knob = slider(row, decl.key, n);
        else result.value = fmt(n, 12);
      } else {
        result.preview = symbol(decl.key) + "(" + decl.arg + ")=" + u.latex;
        paths.push({ kind: "y", at: u.calc, formula:u.formula, cost: u.cost });
      }
      return result;
    }
    const { body, limits } = splitRestrictions(raw);
    const tests = limits.flatMap((v) => list(v, /,/).map((r) => test(r)));
    const restrict = tests.map((q) => "\\;\\{" + q.latex + "\\}").join("");
    const allow: Test | undefined = tests.length
      ? (x, y, t) => tests.every((k) => k.yes(x, y, t))
      : undefined;
    const extraCost = weight(tests.flatMap((t) => t.u));
    const tRange = (): [number, number] => {
      let lo = 0,
        hi = degrees ? 360 : 2 * Math.PI;
      for (const { ops, u } of tests) {
        const i = u.findIndex((v) => v.latex === "t");
        if (i > 0 && !u[i - 1].axes.size) {
          if (ops[i - 1][0] === "<") lo = constant(u[i - 1]);
          else hi = constant(u[i - 1]);
        }
        if (i >= 0 && i + 1 < u.length && !u[i + 1].axes.size) {
          if (ops[i][0] === "<") hi = constant(u[i + 1]);
          else lo = constant(u[i + 1]);
        }
      }
      if (row.start.trim()) lo = scalar(row.start, tx("t 시작"));
      if (row.end.trim()) hi = scalar(row.end, tx("t 끝"));
      if (!(lo < hi)) throw Error(tx("시작값 < 끝값"));
      return [lo, hi];
    };
    function yEquals(u: Unit) {
      paths.push({ kind: "y", at: u.calc, formula:u.formula, allow, cost: u.cost + extraCost });
    }
    if (body.startsWith("r") && /^r\s*=/.test(body)) {
      const u = restricted(body.slice(body.indexOf("=") + 1));
      if (!only(u, "t")) throw Error(tx("극각은 θ 또는 t"));
      const [lo, hi] = tRange();
      const deg = degrees ? Math.PI / 180 : 1;
      paths.push({
        kind: "polar",
        at: (_, y, t) => u.calc(0, y, t) * Math.cos(t * deg),
        second: (_, y, t) => u.calc(0, y, t) * Math.sin(t * deg),
        lo,
        hi,
        allow,
        cost: extraCost + 2 * u.cost,
      });
      result.preview = "r=" + u.latex.replace(/\bt\b/g, "\\theta ") + restrict;
      return result;
    }
    const namedPoint = body.match(/^([a-z])\s*=\s*(\(.*\))$/);
    const pair = namedPoint?.[2] ?? body;
    if (pair.startsWith("(") && pair.endsWith(")") && outside(pair, /[=<>]/).length === 1) {
      // A normal parenthesized sum isn't a point.
      const inside = pair.slice(1, -1);
      let parts: string[] = [];
      try {
        parts = list(inside, /,/);
      } catch {
        /* handles (x+1)(x-1) below */
      }
      if (parts.length === 2) {
        const [a, b] = parts.map((s) => restricted(s));
        if (!only(a, "t") || !only(b, "t")) throw Error(tx("매개변수는 t"));
        const cost = a.cost + b.cost + extraCost;
        if (a.axes.has("t") || b.axes.has("t")) {
          const [lo, hi] = tRange();
          paths.push({ kind: "param", at: a.calc, second: b.calc, lo, hi, allow, cost });
        } else {
          const p: Pt = [constant(a), constant(b)];
          const writable = (k: string) =>
            literal.test(k) ? "#" : literal.test(decls.get(k)?.raw || "") ? k : "";
          paths.push({
            kind: "points",
            at: () => NaN,
            dots: !allow || allow(...p, 0) ? [p] : [],
            movable: [writable(parts[0]), writable(parts[1])],
            cost,
          });
        }
        result.preview =
          (namedPoint ? namedPoint[1].toUpperCase() + "=" : "") +
          "(" +
          a.latex +
          ", " +
          b.latex +
          ")" +
          restrict;
        return result;
      }
    }
    const parts = outside(body, /[=<>]/);
    if (parts.length === 1) {
      const u = restricted(body);
      result.preview = u.latex + restrict;
      if (!u.axes.size && !limits.length) {
        result.value = fmt(constant(u), 12);
        return result;
      }
      if (!only(u, "x")) throw Error(tx("등호 또는 부등호가 필요합니다."));
      yEquals(u);
      return result;
    }
    const cond = testRelation(parts);
    result.preview = cond.latex + restrict;
    function testRelation(parts: string[]) {
      const units = parts.filter((_, i) => !(i % 2)).map((s) => restricted(s));
      if (units.some((x) => x.axes.has("t")))
        throw Error(tx("매개변수 t는 (x(t), y(t))에 사용합니다."));
      if (parts.length > 9 || (parts.length > 3 && parts.includes("=")))
        throw Error(tx("비교식을 나누어 입력하세요."));
      return {
        units,
        latex: units.map((v, i) => v.latex + operator(parts[2 * i + 1] || "")).join(""),
      };
    }
    if (parts.length === 3) {
      const [left, op, right] = parts,
        [a, b] = cond.units;
      const flip = right === "x" || right === "y",
        axis = flip ? right : left;
      const u = flip ? a : b;
      const compound = op !== "=" && tests.some((t) => t.u.some((z) => z.axes.has(axis)));
      if (!compound && ((axis === "y" && only(u, "x")) || (axis === "x" && only(u, "y")))) {
        const fill = op === "=" ? undefined : op.startsWith(">") !== flip ? 1 : -1;
        paths.push({
          kind: axis,
          at: u.calc, formula:u.formula,
          allow,
          strict: op.length === 1 && op !== "=",
          fill,
          cost: u.cost + extraCost,
        });
        return result;
      }
    }
    const total = weight(cond.units) + extraCost;
    if (total > 800) throw Error(tx("음함수의 식이 너무 복잡합니다."));
    const equals = parts[1] === "=";
    const residual: Formula = (x, y, t) => {
      let previous = cond.units[0].calc(x, y, t),
        value = Infinity;
      for (let i = 1; i < cond.units.length; i++) {
        const next = cond.units[i].calc(x, y, t);
        const key = parts[i * 2 - 1];
        const r = key[0] === "<" ? next - previous : previous - next;
        value = Math.min(r, value);
        previous = next;
      }
      return value;
    };
    paths.push({
      kind: "implicit",
      at: residual,
      allow,
      strict: parts.some((x) => x === "<" || x === ">"),
      fill: equals ? undefined : 1,
      cost: total,
    });
    return result;
  }
  return items.map((row, i) => {
    missing = new Set();
    try {
      return from(row, texts[i]);
    } catch (e) {
      return { row, paths: [], error: textOf(e), missing: [...missing].filter(ident) };
    }
  });
}
export function verticalValue(path: PathPart, x: number) {
  const y = path.at(x, 0, 0);
  return !path.allow || path.allow(x, y, 0) ? y : NaN;
}
export function horizontalValue(path: PathPart, y: number) {
  const x = path.at(0, y, 0);
  return !path.allow || path.allow(x, y, 0) ? x : NaN;
}
