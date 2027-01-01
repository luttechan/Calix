import { tx } from "../labels";
import {
  type Pt,
  number,
  integer,
  finite,
  rk4,
  lin,
  attempt,
  slope,
  addAll,
} from "../math/numeric";
import {
  fn1,
  derive,
  parse,
  compile,
  expression,
  tex,
} from "../math/expressions";
import { scalar } from "../math/input";
import { quadrature } from "../math/quadrature";
import { additional, isNamed } from "../math/named";
import { argumentsOf, bound, displayRange, evalOn, expandFormula, integralInput, integrationHints, nearEndpoint, sinePeriod, sourceOf } from "../math/functionInput";
import { integralMath } from "../math/scientific";
import { rk45, type Tolerance } from "./adaptive";

export function calculus(
  raw: string,
  settings: { l: string; r: string; x: string; tol: string },
  { a, b }: { a: string; b: string },
  options: { g?:string; expr?:string; points?:string; functions?: Record<string,string> } = {},
) {
  const x = settings.x.trim() ? scalar(settings.x, "x₀") : NaN,
    tol = scalar(settings.tol, tx("허용 오차"), 1e-12, 0.01);
  const expr = options.expr ?? "f(x)";
  const direct = integralInput(raw, "");
  const input = direct ?? integralInput(expr) ?? {
    integrand:expr,lower:settings.l,upper:settings.r,variable:"x"
  };
  const defs = { f:direct?undefined:raw, g:options.g, ...additional(options.functions) };
  const {node,formula,used,references} = expandFormula(input.integrand,defs,["a","b"],input.variable);
  const parameter = (key: string, value: string) => {
    if (references.has(key)) return scalar(value, key);
    const result = attempt(() => scalar(value, key));
    return result.ok ? result.value : NaN;
  };
  const vars = { a: parameter("a", a), b: parameter("b", b) };
  const f=evalOn(node,vars);
  const from=bound(input.lower,vars), to=bound(input.upper,vars);
  const features:number[]=[];
  const hints=integrationHints(node,vars,from,to,features);
  const [l,r]=displayRange(from,to,features);
  const points = options.points?.trim() ? argumentsOf(options.points).map(p=>bound(p,vars)) : [];
  const math=integralMath(input,formula,["a","b"]);
  const at = attempt(() => finite(f(finite(x))));
  const value = attempt(() => quadrature(f,from,to,tol,{points,hints,period:sinePeriod(node,vars),near:nearEndpoint(node,vars)}));
  // The two top-level terms must use the same variable, even when their definitions are composed.
  const positive=formula.op==="call"&&formula.key==="abs";
  const gap=positive?formula.args[0]:formula;
  let area:number | undefined;
  if (value.ok && gap.op==="call" && gap.key==="-" &&
    gap.args.every(arg=>arg.op==="call" && isNamed(arg.key) &&
      arg.args[0].op==="name" && arg.args[0].key===input.variable) &&
    gap.args[0].op==="call" && gap.args[1].op==="call" && gap.args[0].key!==gap.args[1].key) {
    if(positive) area=Math.abs(value.value.value);
    else {
      const size=attempt(()=>quadrature(t=>Math.abs(f(t)),Math.min(from,to),Math.max(from,to),
        tol,{points,hints,near:nearEndpoint(node,vars,false,true),maxCalls:45000}));
      if(size.ok) area=size.value.value;
    }
  }
  const diff = attempt(() => slope(f, finite(x)));
  const analytic = attempt(() => {
    const d = derive(node),
      expr = compile(d);
    const f = (x: number) => expr({ x, ...vars });
    const symbolic = attempt(() => finite(f(finite(x))));
    const dd = attempt(() => derive(d));
    return { d: tex(d), dd: dd.ok ? tex(dd.value) : null, f, symbolic };
  });
  return { x, l, r, from, to, node, f, at, value, diff, analytic, math,
    used, defs, vars, input, features, area, source:sourceOf(node) };
}
export function solveSystem(
  sources: string[],
  initial: number[],
  lo: number,
  hi: number,
  steps: number,
  params: Record<string, number> = {},
  tol?: Tolerance,
) {
  integer(steps, 2, 10000);
  const names = ["x", "y", "z", "w"];
  if (
    !(hi > lo) ||
    sources.length < 1 ||
    sources.length > 4 ||
    sources.length !== initial.length
  )
    throw Error(tx("미분식과 초기값 수를 확인하세요."));
  const args: Record<string, number> = { ...params, t: 0 };
  const fs = sources.map((s) =>
    expression(s, [
      "t",
      ...names.slice(0, sources.length),
      ...Object.keys(params),
    ]),
  );
  const f = (t: number, v: number[]) => {
    args.t = t;
    v.forEach((x, i) => (args[names[i]] = x));
    return fs.map((g) => g(args));
  };
  if (tol)
    return { ...rk45(f, initial, lo, hi, steps, tol), adaptive: true as const };
  const coarse = rk4(f, lo, initial, hi, steps),
    fine = rk4(f, lo, initial, hi, 2 * steps);
  const points = coarse.map(({ v }, i) => ({
    t: fine[2 * i].t,
    v: fine[2 * i].v,
    error: Math.max(...v.map((x, k) => Math.abs(x - fine[2 * i].v[k]) / 15)),
  }));
  const end = points.at(-1)!,
    maxError = Math.max(...points.map((p) => p.error));
  return { points, end, maxError, adaptive: false as const };
}
export function fourier(
  raw: string,
  a: number,
  b: number,
  n: number,
  h: number,
) {
  integer(n, 32, 8192);
  integer(h, 1, Math.min(150, Math.floor(n / 2) - 1));
  if (!(b > a)) throw Error(tx("주기 범위를 확인하세요."));
  const f = fn1(raw),
    xs = lin(a, b, n + 1).slice(0, n),
    ys = xs.map((x) => finite(f(x), tx("표본에 정의되지 않은 점이 있습니다.")));
  const coeffs = Array.from({ length: h + 1 }, (_, k) => {
    const A = finite(
      (addAll(ys.map((y, i) => y * Math.cos((2 * Math.PI * k * i) / n))) * 2) /
        n,
    );
    const B =
      k === 0
        ? 0
        : finite(
            (addAll(ys.map((y, i) => y * Math.sin((2 * Math.PI * k * i) / n))) *
              2) /
              n,
          );
    return { k, A, B, amplitude: k ? Math.hypot(A, B) : Math.abs(A / 2) };
  });
  const omega = (2 * Math.PI) / (b - a);
  const fit = (x: number) => {
    let z = coeffs[0].A / 2;
    for (let k = 1; k < coeffs.length; k++)
      z +=
        coeffs[k].A * Math.cos(omega * k * (x - a)) +
        coeffs[k].B * Math.sin(omega * k * (x - a));
    return z;
  };
  const error = Math.sqrt(addAll(ys.map((v, i) => (v - fit(xs[i])) ** 2)) / n);
  return { coeffs, fit, error: finite(error), f, omega };
}
export function taylor(raw: string, x0: number, degree: number, at: number) {
  integer(degree, 1, 10);
  const base = parse(raw),
    f = fn1(raw);
  const coefficients: number[] = [];
  let d = base,
    den = 1;
  for (let k = 0; k <= degree; k++) {
    if (k) {
      d = derive(d);
      den *= k;
    }
    coefficients.push(
      finite(
        compile(d)({ x: x0 }) / den,
        tx("중심점에서 도함수가 정의되지 않습니다."),
      ),
    );
  }
  const fit = (x: number) =>
    coefficients.reduceRight((a, c) => a * (x - x0) + c, 0);
  return { f, fit, val: finite(f(at)), approx: finite(fit(at)), coefficients };
}
function vectorGradient(f: (x: number, y: number) => number, p: Pt): Pt {
  return [slope((x) => f(x, p[1]), p[0]), slope((y) => f(p[0], y), p[1])];
}
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + k * b[0], a[1] + k * b[1]];
const product = (H: Pt[], p: Pt): Pt => [dot(H[0], p), dot(H[1], p)];
export function minimize(raw: string, start: Pt, limit = 200, tol = 1e-7) {
  const func = expression(raw, ["x", "y"]),
    f = (x: number, y: number) => func({ x, y });
  let p = start,
    g = vectorGradient(f, p),
    z = finite(f(...p)),
    inv: Pt[] = [
      [1, 0],
      [0, 1],
    ];
  integer(limit, 1, 500);
  number(tol, tx("수렴 문턱"), 1e-11, 0.01);
  const norm = (v: Pt) => Math.hypot(...v);
  const path = [{ p, z, gradient: norm(g), step: 0 }];
  let reason = tx("반복 한도");
  for (let k = 0; k < limit; k++) {
    if (norm(g) <= tol) {
      reason = tx("기울기 수렴");
      break;
    }
    const q = product(inv, g);
    const direction: Pt = dot(q, g) <= 0 ? [-g[0], -g[1]] : [-q[0], -q[1]];
    let trial = 1;
    let next: Pt = p,
      fv = Infinity;
    for (let j = 0; j < 48; j++) {
      next = add(p, direction, trial);
      fv = f(...next);
      if (Number.isFinite(fv) && fv <= z + 1e-4 * trial * dot(g, direction))
        break;
      trial *= 0.5;
      if (j === 47) fv = Infinity;
    }
    if (!Number.isFinite(fv)) {
      reason = tx("하강 방향 탐색 중단");
      break;
    }
    const gn = vectorGradient(f, next),
      s = add(next, p, -1),
      y = add(gn, g, -1),
      sy = dot(s, y);
    if (sy > 1e-12 * norm(s) * norm(y)) {
      const v = product(inv, y),
        term = (sy + dot(v, y)) / (sy * sy);
      inv = inv.map(
        (row, i) =>
          row.map(
            (h, j) => h + term * s[i] * s[j] - (v[i] * s[j] + s[i] * v[j]) / sy,
          ) as Pt,
      );
    } else
      inv = [
        [1, 0],
        [0, 1],
      ];
    p = next;
    z = fv;
    g = gn;
    path.push({ p, z, gradient: norm(g), step: trial });
    if (norm(s) < 1e-14 * (1 + norm(p))) {
      reason = tx("이동량 한계");
      break;
    }
  }
  if (norm(g) <= tol) reason = tx("기울기 수렴");
  const hessian = attempt(() => {
    const [x, y] = p,
      h = 1e-4 * (1 + Math.abs(x)),
      j = 1e-4 * (1 + Math.abs(y));
    const xx = finite((f(x + h, y) + f(x - h, y) - 2 * z) / (h * h)),
      yy = finite((f(x, y + j) + f(x, y - j) - 2 * z) / (j * j));
    const xy = finite(
      (f(x + h, y + j) - f(x + h, y - j) - f(x - h, y + j) + f(x - h, y - j)) /
        (4 * h * j),
    );
    const d = Math.hypot(xx - yy, 2 * xy);
    return { xx, xy, yy, lo: (xx + yy - d) / 2, hi: (xx + yy + d) / 2 };
  });
  return { z, p, g, path, hessian, reason };
}
