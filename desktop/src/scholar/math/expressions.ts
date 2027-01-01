import { isNamed } from "./named";
import { tx } from "../labels";
import { mathInput } from "./localNumber";
import { gammaUpper, logGamma } from "../statistics/distributions";
// Small expression language used by graphs and solvers. Parse only arithmetic,
// never JavaScript. A compiled curve reuses the same evaluator at every pixel.
export type Node =
  | { op: "value"; x: number; literal?: string }
  | { op: "name"; key: string }
  | { op: "call"; key: string; args: Node[] };
export type Scope = Record<string, number>;
export const constants: Scope = Object.freeze({
  pi: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
  g0: 9.80665,
  c0: 299792458,
  hp: 6.62607015e-34,
  kb: 1.380649e-23,
  na: 6.02214076e23,
  qe: 1.602176634e-19,
});
const unary = [
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "ln",
  "log",
  "log10",
  "log2",
  "sqrt",
  "cbrt",
  "abs",
  "exp",
  "expm1",
  "log1p",
  "gamma",
  "lgamma",
  "erf",
  "erfc",
  "ceil",
  "floor",
  "round",
  "trunc",
  "sign",
  "rad",
  "deg",
  "sinc",
  "sec",
  "csc",
  "cot",
  "fact",
  "arg",
  "re",
  "im",
  "conj",
];
const binary = [
  "beta",
  "atan2",
  "hypot",
  "min",
  "max",
  "log",
  "pow",
  "root",
  "ncr",
  "npr",
  "mod",
  "polar",
];
const isFunc = (s: string) => unary.includes(s) || binary.includes(s);
const err = (msg: string): never => {
  throw Error(msg);
};
const value = (x: number): Node => ({ op: "value", x });
const call = (key: string, ...args: Node[]): Node => ({
  op: "call",
  key,
  args,
});
const name = (key: string): Node => ({ op: "name", key });
export function parse(raw: string, variables: string[] = ["x"], functions: readonly string[] = []): Node {
  if (!raw.trim()) throw Error(tx("수식을 입력하세요."));
  if (raw.length > 600) throw Error(tx("수식은 600자 이내로 입력하세요."));
  const src = mathInput(raw)
    .toLowerCase()
    .replace(/[×·⋅]/g, "*")
    .replaceAll("÷", "/")
    .replace(/[−–]/g, "-")
    .replaceAll("π", " pi ")
    .replaceAll("τ", " tau ")
    .replaceAll("φ", " phi ")
    .replaceAll("θ", "t")
    .replaceAll("𝑥", "x")
    .replaceAll("²", "^2")
    .replaceAll("³", "^3")
    .replaceAll("√", "sqrt")
    .replaceAll("**", "^");
  const rx =
    /\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|log1p\b|[a-z]+[0-9]*|[()+\-*/^!,%]/gy;
  let at = 0;
  const toks: string[] = [];
  while (at < src.length) {
    rx.lastIndex = at;
    const token = rx.exec(src);
    if (!token) err(tx("지원하지 않는 기호입니다. {0}", src[at]));
    const word = token![0];
    if (word.trim()) {
      // Split adjacent variables before parsing powers and factorials: ax² is a(x²).
      if (word.length > 1 && /^[a-z]+$/.test(word) && !isFunc(word) &&
          !Object.hasOwn(constants, word) && !variables.includes(word) &&
          !functions.includes(word) && [...word].every(k => variables.includes(k))) toks.push(...word);
      else toks.push(word);
    }
    at = rx.lastIndex;
  }
  if (toks.length > 220) err(tx("수식을 나누어 입력하세요."));
  let i = 0;
  const next = () => toks[i] || "";
  const take = (s: string) => {
    if (next() !== s) return false;
    i++;
    return true;
  };
  const end = () => {
    if (!take(")")) err(tx("닫는 괄호가 필요합니다."));
  };
  function expr(min: number, depth = 0): Node {
    if (depth > 40) err(tx("괄호와 지수의 중첩이 너무 깊습니다."));
    let lhs: Node;
    const first = next();
    if (take("-")) lhs = call("neg", expr(29, depth + 1));
    else if (take("+")) lhs = expr(29, depth + 1);
    else if (take("(")) {
      lhs = expr(0, depth + 1);
      end();
    } else if (/^[\d.]/.test(first)) {
      i++;
      const x = Number(first);
      if (!Number.isFinite(x) || (x === 0 && /[1-9]/.test(first.split("e")[0]))) err(tx("숫자 범위를 넘었습니다."));
      lhs = /^\d+$/.test(first) && Number.isSafeInteger(x) ? value(x) : {op:"value", x, literal:first};
    } else if (/^[a-z]/.test(first)) {
      i++;
      if (isFunc(first) || (functions.includes(first) && next() === "(")) {
        if (!take("(")) err(tx("{0} 뒤에 괄호를 넣으세요.", first));
        const args = [expr(0, depth + 1)];
        if (take(",")) args.push(expr(0, depth + 1));
        end();
        if (!(args.length === 1 ? unary : binary).includes(first) && !(args.length === 1 && functions.includes(first)))
          err(tx("{0}의 인수 개수를 확인하세요.", first));
        lhs = call(first, ...args);
      } else if (Object.hasOwn(constants, first) || variables.includes(first))
        lhs = name(first);
      else return err(tx("알 수 없는 이름입니다. {0}", first));
    } else
      return err(tx("값이나 변수가 필요합니다.{0}", first ? "  " + first : ""));
    for (;;) {
      const t = next();
      if (t === "!" || t === "%") {
        i++;
        lhs = call(t === "!" ? "fact" : "pct", lhs);
        continue;
      }
      const implicit = /^[a-z(0-9.]/.test(t);
      if (implicit && /^[0-9.]/.test(t) && /^[0-9.]/.test(toks[i - 1] || ""))
        err(tx("연속된 숫자 사이에 연산자를 넣으세요."));
      const op = implicit ? "*" : t;
      const p =
        op === "+" || op === "-"
          ? 10
          : op === "*" || op === "/"
            ? 20
            : op === "^"
              ? 30
              : 0;
      if (p <= min) break;
      if (!implicit) i++;
      const rhs = expr(op === "^" ? p - 1 : p, depth + 1);
      lhs = call(op, lhs, rhs);
    }
    return lhs;
  }
  const tree = expr(0);
  if (i < toks.length) err(tx("예상하지 못한 기호입니다. {0}", next()));
  return tree;
}

function choose(n: number, k: number, divide: boolean) {
  if (
    !Number.isSafeInteger(n) ||
    !Number.isInteger(k) ||
    k < 0 ||
    k > n ||
    n < 0
  )
    return NaN;
  if (divide) k = Math.min(k, n - k);
  if (k > 1024) return Infinity;
  let r = 1;
  for (let i = 1; i <= k; i++) {
    const factor = n - i + 1;
    const product = r * factor;
    r = !divide ? product : Number.isFinite(product) ? product / i : r * (factor / i);
    if (!Number.isFinite(r)) break;
  }
  return r <= Number.MAX_SAFE_INTEGER ? Math.round(r) : r;
}
function trigPole(angle: number, degrees: boolean, cosine: boolean) {
  const halfTurn = degrees ? 180 : Math.PI;
  const rest = Math.abs(angle % halfTurn);
  return cosine ? rest === halfTurn / 2 : rest === 0;
}
export function realOp(k: string, a: number, b: number, deg = false): number {
  const r = deg ? Math.PI / 180 : 1;
  switch (k) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return a / b;
    case "^":
    case "pow":
      return a ** b;
    case "neg":
      return -a;
    case "pct":
      return a / 100;
    case "sin":
      return Math.sin(a * r);
    case "cos":
      return Math.cos(a * r);
    case "tan":
      return trigPole(a, deg, true) ? NaN : Math.tan(a * r);
    case "asin":
      return Math.asin(a) / r;
    case "acos":
      return Math.acos(a) / r;
    case "atan":
      return Math.atan(a) / r;
    case "atan2":
      return a===0 && b===0 ? NaN : Math.atan2(a, b) / r;
    case "deg":
      return (a * 180) / Math.PI;
    case "rad":
      return (a * Math.PI) / 180;
    case "log":
      return b === undefined
        ? Math.log10(a)
        : b <= 0 || b === 1
          ? NaN
          : Math.log(a) / Math.log(b);
    case "ln":
      return Math.log(a);
    case "log1p":
      return Math.log1p(a);
    case "expm1":
      return Math.expm1(a);
    case "gamma":
      if (a <= 0 && Number.isInteger(a)) return NaN;
      return a > 0 ? Math.exp(logGamma(a)) : Math.PI * Math.exp(-logGamma(1-a)) / Math.sin(Math.PI*a);
    case "lgamma":
      return a > 0 ? logGamma(a) : NaN;
    case "beta":
      return a > 0 && b > 0 ? Math.exp(logGamma(a) + logGamma(b) - logGamma(a+b)) : NaN;
    case "erf":
    case "erfc": {
      if (Math.abs(a) < 0.001) {
        const tiny = 2*a/Math.sqrt(Math.PI) * (1 - a*a/3 + a**4/10);
        return k === "erf" ? tiny : 1-tiny;
      }
      const tail = gammaUpper(0.5, a*a);
      return k === "erf" ? Math.sign(a)*(1-tail) : a < 0 ? 2-tail : tail;
    }
    case "csc":
      return trigPole(a, deg, false) ? NaN : 1 / Math.sin(a * r);
    case "sec":
      return trigPole(a, deg, true) ? NaN : 1 / Math.cos(a * r);
    case "cot":
      return trigPole(a, deg, false)
        ? NaN
        : Math.cos(a * r) / Math.sin(a * r);
    case "sinc":
      return a === 0 ? 1 : Math.sin(a * r) / (a * r);
    case "mod":
      return a % b;
    case "fact":
      return choose(a, a, false);
    case "npr":
      return choose(a, b, false);
    case "ncr":
      return choose(a, b, true);
    case "root":
      return b === 0
        ? NaN
        : a < 0 && Number.isInteger(b) && Math.abs(b % 2) === 1
          ? -Math.pow(-a, 1 / b)
          : Math.pow(a, 1 / b);
    case "hypot":
      return Math.hypot(a, b);
    case "min":
      return Math.min(a, b);
    case "max":
      return Math.max(a, b);
    case "conj":
    case "re":
      return a;
    case "im":
      return 0;
    case "arg":
      return a===0 ? NaN : Math.atan2(0, a) / r;
    default:
      if (
        [
          "sinh",
          "cosh",
          "tanh",
          "asinh",
          "acosh",
          "atanh",
          "log10",
          "log2",
          "abs",
          "exp",
          "sqrt",
          "cbrt",
          "ceil",
          "floor",
          "trunc",
          "sign",
          "round",
        ].includes(k)
      )
        return (Math[k as keyof Math] as (x: number) => number)(a);
      throw Error(tx("실수식에서 사용할 수 없는 함수입니다. {0}", k));
  }
}
// Divide by exp(u) ± v without materializing an overflowing exponential.
// Other nonfinite intermediate results, including poles, remain errors.
function exponentialDivisor(den:Node, deg:boolean) {
  if(den.op!=="call") return;
  const split=den.key==="+" || den.key==="-";
  const expIndex=split ? den.args.findIndex(t=>t.op==="call" && t.key==="exp") : 0;
  if(expIndex===-1) return;
  const term=split ? den.args[expIndex] : den;
  if(term.op!=="call" || term.key!=="exp") return;
  const exponent=compile(term.args[0],deg);
  const other=split ? compile(den.args[1-expIndex],deg) : ()=>0;
  const sign=expIndex===1 && den.key==="-" ? -1:1;
  const offset=expIndex===0 && den.key==="-" ? -1:1;
  return (num:number,s:Scope)=>{
    const u=exponent(s), v=offset*other(s);
    if(!Number.isFinite(u)||!Number.isFinite(v)||!Number.isFinite(num))return NaN;
    if (u>700) {
      const numerator = num===0 ? 0 : Math.sign(num)*Math.exp(Math.log(Math.abs(num))-u);
      return numerator/(sign+v*Math.exp(-u));
    }
    return num/(v===-sign?sign*Math.expm1(u):sign*Math.exp(u)+v);
  };
}
export function compile(tree: Node, deg = false): (s: Scope) => number {
  if (tree.op === "value") return () => tree.x;
  if (tree.op === "name")
    return (s) =>
      Object.hasOwn(constants, tree.key) ? constants[tree.key] : s[tree.key];
  const l = compile(tree.args[0], deg);
  if(tree.key==="/") {
    const divide=exponentialDivisor(tree.args[1],deg);
    if(divide) return s=>divide(l(s),s);
  }
  const r=tree.args[1] && compile(tree.args[1],deg);
  return (s) => {
    const a = l(s),
      b = r?.(s);
    return Number.isFinite(a) && (!r || Number.isFinite(b))
      ? realOp(tree.key, a, b, deg)
      : NaN;
  };
}
export function expression(raw: string, vars = ["x"], deg = false) {
  return compile(parse(raw, vars), deg);
}
export function fn1(raw: string, vars: Scope = {}, deg = false) {
  const f = expression(raw, ["x", ...Object.keys(vars)], deg);
  const args = { ...vars, x: 0 };
  return (x: number) => {
    args.x = x;
    return f(args);
  };
}
export function tex(tree: Node): string {
  function walk(n: Node, bp = 0): string {
    if (n.op === "value") {
      const [v, e] = String(n.x).split("e");
      return e ? v + "\\times 10^{" + e + "}" : v;
    }
    if (n.op === "name")
      return ["pi", "tau", "phi"].includes(n.key)
        ? "\\" + n.key + " "
        : n.key.replace(/(\d+)/g, "_{$1}");
    const k = n.key,
      [a, b] = n.args;
    const f = (s: string, p: number) =>
      p < bp ? "\\left(" + s + "\\right)" : s;
    if (k === "neg") return f("-" + walk(a, 28), 28);
    if (k === "+" || k === "-")
      return f(walk(a, 10) + k + walk(b, k === "-" ? 11 : 10), 10);
    if (k === "*")
      return f(
        walk(a, 20) + "\\," + (b.op === "value" ? "\\cdot " : "") + walk(b, 21),
        20,
      );
    if (k === "/") return "\\frac{" + walk(a) + "}{" + walk(b) + "}";
    if (k === "^" || k === "pow")
      return f("{" + walk(a, 31) + "}^{" + walk(b) + "}", 30);
    if (k === "sqrt" || k === "cbrt" || k === "root")
      return (
        "\\sqrt" +
        (k === "sqrt" ? "" : k === "root" ? "[" + walk(b) + "]" : "[3]") +
        "{" +
        walk(a) +
        "}"
      );
    if (k === "fact" || k === "pct")
      return walk(a, 40) + (k === "fact" ? "!" : "\\%");
    if (k === "abs") return "\\left|" + walk(a) + "\\right|";
    if (isNamed(k))
      return k.replace(/(\d+)$/, "_{$1}") + "\\left(" + walk(a) + "\\right)";
    return (
      "\\operatorname{" +
      k +
      "}\\left(" +
      n.args.map((z) => walk(z)).join(",") +
      "\\right)"
    );
  }
  return walk(tree);
}
export function derive(t: Node, v = "x"): Node {
  let budget = 300;
  const num = (x: Node, c: number) => x.op === "value" && x.x === c;
  function make(k: string, a: Node, b?: Node) {
    if (--budget < 0) throw Error(tx("기호 미분식이 너무 깁니다."));
    if (k === "neg" && num(a, 0)) return value(0);
    if (k === "*" && (num(a, 0) || (b && num(b, 0)))) return value(0);
    if (
      b &&
      (((k === "*" || k === "^" || k === "/") && num(b, 1)) ||
        ((k === "+" || k === "-") && num(b, 0)))
    )
      return a;
    if (b && ((k === "*" && num(a, 1)) || (k === "+" && num(a, 0)))) return b;
    if (k === "^" && b && num(b, 0)) return value(1);
    if (a.op === "value" && b?.op === "value") {
      const r = realOp(k, a.x, b.x);
      if (Number.isFinite(r)) return value(r);
    }
    return b ? call(k, a, b) : call(k, a);
  }
  const sub = (a: Node, b: Node) => make("-", a, b),
    mul = (a: Node, b: Node) => make("*", a, b),
    div = (a: Node, b: Node) => make("/", a, b),
    add = (a: Node, b: Node) => make("+", a, b),
    pow = (a: Node, b: Node) => make("^", a, b);
  function d(n: Node): Node {
    if (n.op !== "call") return value(+(n.op === "name" && n.key === v));
    const [a, b] = n.args,
      k = n.key,
      u = d(a),
      z = b ? d(b) : value(0);
    const one = value(1),
      two = value(2);
    switch (k) {
      case "+":
        return add(u, z);
      case "-":
        return sub(u, z);
      case "neg":
        return make("neg", u);
      case "*":
        return add(mul(u, b), mul(a, z));
      case "/":
        return div(sub(mul(u, b), mul(a, z)), pow(b, two));
      case "^":
      case "pow":
        return num(z, 0)
          ? mul(mul(b, pow(a, sub(b, one))), u)
          : mul(n, add(mul(z, make("ln", a)), mul(b, div(u, a))));
      case "ln":
        return div(u, a);
      case "log":
      case "log10":
      case "log2":
        if (b) {
          const base = make("ln", b);
          return div(sub(mul(div(u,a),base),mul(make("ln",a),div(z,b))),pow(base,two));
        }
        return div(u, mul(a, make("ln", value(k === "log2" ? 2 : 10))));
      case "log1p":
        return div(u, add(one,a));
      case "expm1":
        return mul(make("exp",a),u);
      case "erf":
      case "erfc":
        return mul(mul(div(value(k === "erf" ? 2 : -2),make("sqrt",name("pi"))),
          make("exp",make("neg",pow(a,two)))),u);
      case "exp":
        return mul(n, u);
      case "sqrt":
        return div(u, mul(two, n));
      case "cbrt":
        return div(u,mul(value(3),pow(n,two)));
      case "sec":
        return mul(mul(n,make("tan",a)),u);
      case "csc":
        return make("neg",mul(mul(n,make("cot",a)),u));
      case "cot":
        return make("neg",div(u,pow(make("sin",a),two)));
      case "tanh":
        return div(u,pow(make("cosh",a),two));
      case "asinh":
        return div(u,make("sqrt",add(pow(a,two),one)));
      case "acosh":
        return div(u,make("sqrt",sub(pow(a,two),one)));
      case "atanh":
        return div(u,sub(one,pow(a,two)));
      case "rad":
        return div(mul(u,name("pi")),value(180));
      case "deg":
        return div(mul(u,value(180)),name("pi"));
      case "sin":
        return mul(make("cos", a), u);
      case "cos":
        return mul(make("neg", make("sin", a)), u);
      case "tan":
        return div(u, pow(make("cos", a), two));
      case "asin":
      case "acos":
        return div(
          k === "acos" ? make("neg", u) : u,
          make("sqrt", sub(one, pow(a, two))),
        );
      case "atan":
        return div(u, add(one, pow(a, two)));
      case "abs":
        return div(mul(a, u), n);
      case "sinh":
        return mul(make("cosh", a), u);
      case "cosh":
        return mul(make("sinh", a), u);
      case "pct":
        return div(u, value(100));
      default:
        throw Error(tx("{0}의 기호 미분은 지원하지 않습니다.", k));
    }
  }
  return d(t);
}
