import { tx } from "../labels";
import {
  type Pt,
  type Fx,
  type Extent,
  sample,
  lin,
  integer,
} from "../math/numeric";
import { expression, parse, type Scope } from "../math/expressions";
import { bound, evalOn, integrationHints, nearEndpoint, sinePeriod } from "../math/functionInput";
import { quadrature } from "../math/quadrature";
import { attempt } from "../math/numeric";

export function graphArea(raw:string, lower:string, upper:string, vars:Scope, deg:boolean, visible:Extent) {
  const node=parse(raw,["x",...Object.keys(vars)]);
  const f=evalOn(node,vars,deg);
  const from=bound(lower,vars,deg),to=bound(upper,vars,deg);
  const features:number[]=[];
  const hints=integrationHints(node,vars,from,to,features);
  const integral=quadrature(f,from,to,1e-8,{hints,period:sinePeriod(node,vars,deg),maxCalls:30000,near:nearEndpoint(node,vars,deg)});
  const l=Math.min(from,to),r=Math.max(from,to);
  const area=attempt(()=>quadrature(x=>Math.abs(f(x)),l,r,1e-7,{hints,maxCalls:30000,near:nearEndpoint(node,vars,deg,true)}));
  const first=Math.max(visible[0],l),last=Math.min(visible[1],r);
  return {integral,area,highlight:first<last ? curve(f,[first,last],501,features):[]};
}
// Never join across poles. Steep continuous segments pass the midpoint checks.
export function curve(f: Fx, [a, b]: Extent, n = 961, features: readonly number[] = []) {
  integer(n, 4, 8192);
  const data: Pt[] = [];
  let last: Pt | undefined;
  const samples = sample(f, a, b, n);
  if (features.length) {
    const seen = new Set(samples.map(p => p[0]));
    for (const x of features) {
      if (x > a && x < b && !seen.has(x)) {
        samples.push([x, f(x)]);
        seen.add(x);
      }
    }
    samples.sort((u, v) => u[0] - v[0]);
  }
  for (const p of samples) {
    if (last && Number.isFinite(last[1] + p[1])) {
      const [l, u] = last,
        [r, v] = p,
        m = f((l + r) / 2);
      if (
        !Number.isFinite(m) ||
        Math.abs(m - (u + v) / 2) >
          Math.abs(v - u) * 0.56 + 1e-8 * (Math.abs(u) + Math.abs(v) + 1)
      ) {
        const q = f((3 * l + r) / 4),
          s = f((l + 3 * r) / 4);
        if (
          !Number.isFinite(q + s + m) ||
          Math.max(
            Math.abs(q - u),
            Math.abs(s - v),
            Math.abs(s - q),
            Math.abs(m - u),
            Math.abs(m - v),
          ) >
            Math.abs(u - v) * 0.995 + 1e-9 * (Math.abs(u) + Math.abs(v) + 1)
        )
          data.push([NaN, NaN]);
      }
    }
    data.push(p);
    last = p;
  }
  return data;
}
export function parametric(
  a: string,
  b: string,
  r: Extent,
  n: number,
  polar = false,
) {
  const x = expression(a, ["t"]),
    y = polar ? null : expression(b, ["t"]);
  return lin(...r, integer(n, 8, 8192)).map((t) => {
    const u = x({ t });
    return {
      t,
      x: polar ? u * Math.cos(t) : u,
      y: polar ? u * Math.sin(t) : y!({ t }),
    };
  });
}
export function surface(raw: string, xr: Extent, yr: Extent, n: number) {
  integer(n, 3, 301);
  const f = expression(raw, ["x", "y"]),
    xs = lin(...xr, n),
    ys = lin(...yr, n);
  const values = ys.map((y) => xs.map((x) => f({ x, y })));
  const finite = values.flat().filter(Number.isFinite);
  if (!finite.length) throw Error(tx("이 구간에서 정의된 점을 찾지 못했습니다."));
  const lo = Math.min(...finite),
    hi = Math.max(...finite);
  return { xs, ys, values, lo, hi, count: finite.length };
}
// Marching squares. Evaluate ambiguous cells at the centre. Reject cuts
// through poles by testing convergence before accepting a zero.
export function contour(
  raw: string,
  xr: Extent,
  yr: Extent,
  n = 121,
  level = 0,
) {
  const f = expression(raw, ["x", "y"]),
    { xs, ys, values } = surface(raw, xr, yr, n);
  const data: Pt[] = [],
    segments: number[][] = [];
  function cut(p: Pt, q: Pt, a: number, b: number): Pt | null {
    if (a >= 0 === b >= 0) return null;
    if (a === 0) return p;
    if (b === 0) return q;
    let l = 0,
      r = 1,
      u = a,
      v = b;
    for (let i = 0; i < 12; i++) {
      const t = i % 2 === 0 ? l - (u * (r - l)) / (v - u) : (l + r) / 2;
      const x = p[0] + t * (q[0] - p[0]),
        y = p[1] + t * (q[1] - p[1]),
        z = f({ x, y }) - level;
      if (!Number.isFinite(z)) return null;
      if (
        Math.abs(z) < 1e-6 * Math.max(Math.abs(a), Math.abs(b)) ||
        Math.abs(z) < 1e-14 * Math.abs(level)
      )
        return [x, y];
      if (z >= 0 === u >= 0) {
        l = t;
        u = z;
      } else {
        r = t;
        v = z;
      }
    }
    return null;
  }
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = values[j][i] - level,
        b = values[j][i + 1] - level,
        c = values[j + 1][i + 1] - level,
        d = values[j + 1][i] - level;
      if (
        !Number.isFinite(a + b + c + d) ||
        Math.min(a, b, c, d) >= 0 ||
        Math.max(a, b, c, d) < 0
      )
        continue;
      const p: Pt = [xs[i], ys[j]],
        q: Pt = [xs[i + 1], ys[j]],
        r: Pt = [xs[i + 1], ys[j + 1]],
        s: Pt = [xs[i], ys[j + 1]];
      const cuts = [
        cut(p, q, a, b),
        cut(q, r, b, c),
        cut(r, s, c, d),
        cut(s, p, d, a),
      ].filter((v): v is Pt => v !== null);
      function line(e: Pt, h: Pt) {
        if (e[0] === h[0] && e[1] === h[1]) return;
        data.push(e, h, [NaN, NaN]);
        segments.push([...e, ...h]);
      }
      if (cuts.length === 2) line(cuts[0], cuts[1]);
      if (cuts.length === 4) {
        if (
          f({ x: (p[0] + r[0]) / 2, y: (p[1] + r[1]) / 2 }) >= level ===
          a >= 0
        )
          cuts.unshift(cuts.pop()!);
        line(cuts[0], cuts[1]);
        line(cuts[2], cuts[3]);
      }
      if (segments.length > 18000)
        throw Error(tx("등고선이 너무 촘촘합니다. 범위를 좁히세요."));
    }
  if (!data.length)
    throw Error(
      tx("이 영역에서 등고선을 찾지 못했습니다. 구간과 등위값을 확인하세요."),
    );
  return { data, segments };
}
