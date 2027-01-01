import { curve } from "./curves";
import { roots, slope, type Pt } from "../math/numeric";
import {
  horizontalValue,
  verticalValue,
  relations,
  type PlotRow,
  type PathPart,
} from "./relation";
import type { Row, WindowBox } from "./sheetData";

export type Size = { w: number; h: number };
export type View = Size & { box: WindowBox };
export type Feature = { p: Pt; otherId?:string; kind: "x절편" | "y절편" | "교점" | "극대" | "극소" };
export type Geometry = {
  id: string;
  line: string;
  area: string;
  hit: Pt[];
  dots: Pt[];
  indices: number[];
};
export type Frame = { view: View; curves: Geometry[]; marks: Feature[]; active: string };
export type Request = {
  view: View;
  items: Row[];
  active: string;
  degrees: boolean;
  low: boolean;
  poi: boolean;
};
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const sane = (p: Pt) => Number.isFinite(p[0]) && Number.isFinite(p[1]);
export function projection({ w, h, box }: View) {
  const dx = (box.right - box.left) / w,
    dy = (box.top - box.bottom) / h;
  const world = ([x, y]: Pt): Pt => [box.left + x * dx, box.top - y * dy];
  const screen = ([x, y]: Pt): Pt => [(x - box.left) / dx, (box.top - y) / dy];
  return { screen, world, dx, dy };
}
const nn = (n: number) => String(Math.round(clamp(n, -100000, 100000) * 100) / 100);
const xy = (p: Pt) => nn(p[0]) + " " + nn(p[1]);
const expr = (q: PathPart, x: number, y: number) =>
  q.allow && !q.allow(x, y, 0) ? NaN : q.at(x, y, 0);

// March the zero set in screen space. Refine sign-changing edges and drop
// undefined values, so a pole of 1/x cannot turn into a vertical contour.
function implicit(q: PathPart, view: View, step: number, g: Geometry) {
  const { world } = projection(view),
    { w, h } = view;
  const nx = Math.ceil(w / step),
    ny = Math.ceil(h / step),
    dx = w / nx,
    dy = h / ny;
  const sample = (p: Pt) => expr(q, ...world(p));
  const next = (j: number) =>
    Array.from({ length: nx + 1 }, (_, i) => sample([i * dx, j * dy]));
  function edge(a: Pt, b: Pt, u: number, v: number): Pt | undefined {
    if (u === 0) return a;
    if (v === 0) return b;
    let value = Infinity,
      pt: Pt = a;
    const cap = Math.max(Math.abs(u), Math.abs(v));
    for (let n = 0; n < 5; n++) {
      const t = Math.abs(u) / (Math.abs(u) + Math.abs(v));
      pt = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      value = sample(pt);
      if (!Number.isFinite(value)) return;
      if (Math.abs(value) < cap * 0.0001) return pt;
      if (value > 0 === u > 0) {
        a = pt;
        u = value;
      } else {
        b = pt;
        v = value;
      }
    }
    if (Math.abs(value) < cap * 0.2) return pt;
  }
  let last = next(0);
  function segment(a: Pt, b: Pt) {
    g.line += "M" + xy(a) + "L" + xy(b);
    g.hit.push(a, b, [NaN, NaN]);
  }
  const paint = (p: Pt[]) => {
    if (q.fill && p.length > 2) g.area += "M" + p.map(xy).join("L") + "Z";
  };
  for (let j = 0; j < ny; j++) {
    const row = next(j + 1);
    let open = -1;
    const flush = (i: number) => {
      if (open < 0) return;
      const y = j * dy;
      paint([
        [open * dx, y],
        [i * dx, y],
        [i * dx, y + dy],
        [open * dx, y + dy],
      ]);
      open = -1;
    };
    for (let i = 0; i < nx; i++) {
      const v = [last[i], last[i + 1], row[i + 1], row[i]];
      const x = i * dx,
        y = j * dy;
      const covered = v.every((z) => Number.isFinite(z) && z >= 0);
      if (covered) {
        if (q.fill && open === -1) open = i;
        continue;
      }
      flush(i);
      if (v.some((z) => !Number.isFinite(z)) || v.every((z) => z < 0)) continue;
      const p: Pt[] = [
        [x, y],
        [x + dx, y],
        [x + dx, y + dy],
        [x, y + dy],
      ];
      const cuts: Pt[] = [],
        poly: Pt[] = [];
      let failed = false;
      for (let k = 0; k < 4; k++) {
        const r = (k + 1) % 4;
        if (v[k] >= 0) poly.push(p[k]);
        if (v[k] >= 0 === v[r] >= 0) continue;
        const hit = edge(p[k], p[r], v[k], v[r]);
        if (!hit) {
          failed = true;
          break;
        }
        cuts.push(hit);
        poly.push(hit);
      }
      if (failed) continue;
      if (cuts.length === 2) segment(cuts[0], cuts[1]);
      if (cuts.length === 4) {
        const plus = sample([x + dx / 2, y + dy / 2]) >= 0;
        const off = plus === v[0] >= 0 ? 0 : 1;
        segment(cuts[off], cuts[1 + off]);
        segment(cuts[2 + off], cuts[(3 + off) % 4]);
        if (!plus) {
          for (let k = 0; k < 4; k++) if (v[k] >= 0) paint([p[k], cuts[k], cuts[(k + 3) % 4]]);
          continue;
        }
      }
      paint(poly);
    }
    flush(nx);
    last = row;
  }
}
function lineShape(q: PathPart, view: View, low: boolean, g: Geometry) {
  const { box, w, h } = view,
    { screen } = projection(view);
  const n = clamp(Math.round((q.kind === "x" ? h : w) * (low ? 0.8 : 1.6)), 220, 3200);
  if (q.kind === "points") {
    g.dots = (q.dots || []).map(screen);
    g.indices = q.indices ?? g.dots.map((_, i) => i);
    g.line = g.dots.length ? "M" + g.dots.map(xy).join("L") : "";
    return;
  }
  let path: Pt[];
  if (q.kind === "y") path = curve((x) => verticalValue(q, x), [box.left, box.right], n);
  else if (q.kind === "x")
    path = curve((y) => horizontalValue(q, y), [box.bottom, box.top], n).map(([y, x]) => [
      x,
      y,
    ]);
  else {
    const start = q.lo!,
      end = q.hi!;
    path = Array.from({ length: n }, (_, i) => {
      const t = start + ((end - start) * i) / (n - 1),
        x = q.at(0, 0, t),
        y = q.second!(0, 0, t);
      return q.allow && !q.allow(x, y, t) ? [NaN, NaN] : [x, y];
    });
  }
  let begin: Pt | undefined,
    previous: Pt | undefined,
    d = "";
  const finish = () => {
    if (!previous || !begin) return;
    g.line += d;
    if (q.fill) {
      const edge = q.kind === "y" ? (q.fill > 0 ? -1 : h + 1) : q.fill > 0 ? w + 1 : -1;
      const foot = (p: Pt): Pt => (q.kind === "y" ? [p[0], edge] : [edge, p[1]]);
      g.area += d + "L" + xy(foot(previous)) + "L" + xy(foot(begin)) + "Z";
    }
    g.hit.push([NaN, NaN]);
    previous = begin = undefined;
    d = "";
  };
  for (const p of path) {
    const s = screen(p);
    if (!sane(s)) {
      finish();
      continue;
    }
    if (
      previous &&
      (Math.abs(previous[0] - s[0]) > w * 2 || Math.abs(previous[1] - s[1]) > h * 2)
    ) {
      if (q.kind === "param" || q.kind === "polar") finish();
    }
    if (!begin) begin = s;
    d += (previous ? "L" : "M") + xy(s);
    g.hit.push(s);
    previous = s;
  }
  finish();
}

// Seed locally from the contour that was already drawn. Refine both residuals
// together in pixels, so zoom, units and coefficients do not set the tolerance.
function contourCrossings(
  view: View,
  a: PathPart,
  b: PathPart,
  segments: Pt[],
  emit: (p: Pt) => void,
) {
  const { world, dx, dy } = projection(view);
  const residual = (q: PathPart, p: Pt) => expr(q, ...world(p));
  const slopeAt = (q: PathPart, [x, y]: Pt): Pt => {
    const [u, v] = world([x, y]);
    // Keep the sample separation representable even after a long pan.
    const hx = Math.max(0.002, Math.abs(u / dx) * Number.EPSILON * 32);
    const hy = Math.max(0.002, Math.abs(v / dy) * Number.EPSILON * 32);
    return [
      (residual(q, [x + hx, y]) - residual(q, [x - hx, y])) / (2 * hx),
      (residual(q, [x, y + hy]) - residual(q, [x, y - hy])) / (2 * hy),
    ];
  };
  function refine(seed: Pt, radius: number) {
    let p = seed;
    for (let k = 0; k < 24; k++) {
      const ra = residual(a, p),
        rb = residual(b, p);
      if (!Number.isFinite(ra) || !Number.isFinite(rb)) return;
      const [ax, ay] = slopeAt(a, p),
        [bx, by] = slopeAt(b, p);
      const la = Math.hypot(ax, ay),
        lb = Math.hypot(bx, by);
      if (!la || !lb) return;
      const A = ax / la,
        B = ay / la,
        C = bx / lb,
        D = by / lb,
        det = A * D - B * C;
      // Identical or scaled copies have no isolated intersection.
      if (!Number.isFinite(det) || Math.abs(det) < 1e-8) return;
      const u = ra / la,
        v = rb / lb;
      const x = (D * u - B * v) / det,
        y = (A * v - C * u) / det;
      if (!Number.isFinite(x + y) || Math.hypot(x, y) > radius) return;
      if (Math.hypot(x, y) < 1e-5 && Math.max(Math.abs(u), Math.abs(v)) < 1e-7) {
        emit(world(p));
        return;
      }
      p = [p[0] - x, p[1] - y];
      if (Math.hypot(p[0] - seed[0], p[1] - seed[1]) > radius) return;
    }
  }
  let tries = 0;
  for (let i = 1; i < segments.length && tries < 220; i++) {
    const l = segments[i - 1],
      r = segments[i];
    if (!sane(l) || !sane(r)) continue;
    const f = residual(b, l),
      g = residual(b, r);
    if (!Number.isFinite(f) || !Number.isFinite(g) || f === g) continue;
    // Also try the neighboring segment when a tangent touches without a sign change.
    if (Math.sign(f) === Math.sign(g) && Math.min(Math.abs(f), Math.abs(g)) > Math.abs(f - g))
      continue;
    const t = clamp(f / (f - g), 0, 1);
    refine(
      [l[0] + (r[0] - l[0]) * t, l[1] + (r[1] - l[1]) * t],
      2 + Math.hypot(r[0] - l[0], r[1] - l[1]) * 2,
    );
    tries++;
  }
}

function interest(view: View, active: string, rows: PlotRow[], curves: Geometry[]) {
  const target = rows.find((l) => l.row.id === active && l.row.visible)?.paths[0];
  const marks: Feature[] = [];
  if (!target || target.kind === "points" || target.strict || target.cost > 300) return marks;
  const { dx, dy } = projection(view),
    { left, right, bottom, top } = view.box;
  const add = (point: Pt, kind: Feature["kind"], otherId?:string) => {
    if (!sane(point) || marks.length>=80 ||
        point[0]<left-dx*1e-7 || point[0]>right+dx*1e-7 ||
        point[1]<bottom-dy*1e-7 || point[1]>top+dy*1e-7) return;
    const x=clamp(point[0],left,right), y=clamp(point[1],bottom,top);
    const overlap = marks.find(({ p }) => Math.hypot((p[0] - x) / dx, (p[1] - y) / dy) < 5);
    if (overlap) {
      if (kind === "교점" || (overlap.kind !== "교점" && (kind === "극대" || kind === "극소"))) {
        overlap.kind = kind;
        overlap.p = [x,y];
        overlap.otherId = otherId;
      }
      return;
    }
    const p: Pt = [Math.abs(x) < dx * 1e-7 ? 0 : x, Math.abs(y) < dy * 1e-7 ? 0 : y];
    marks.push({ kind, p, ...(otherId?{otherId}:{}) });
  };
  function detect(
    f: (x: number) => number,
    a: number,
    b: number,
    found: (x: number) => void,
    n = 501,
  ) {
    try {
      for (const x of roots(f, a, b, n))
        if (Number.isFinite(x) && Math.abs(f(x)) < 1e-7 * Math.max(1, Math.abs(x))) found(x);
    } catch {
      /* a constant zero has no isolated intercept */
    }
  }
  function intersect(v: PathPart, b: PathPart, otherId:string) {
    if (b.kind === "points" || b.kind === "param" || b.kind === "polar" || b.strict) return;
    const residual = (x: number, y: number) =>
      b.kind === "implicit"
        ? expr(b, x, y)
        : b.kind === "y"
          ? y - verticalValue(b, x)
          : x - horizontalValue(b, y);
    if (v.kind === "y") {
      const f = (x: number) => verticalValue(v, x);
      detect(
        (x) => residual(x, f(x)),
        left,
        right,
        (x) => add([x, f(x)], "교점",otherId),
      );
    } else if (v.kind === "x") {
      const f = (y: number) => horizontalValue(v, y);
      detect(
        (y) => residual(f(y), y),
        bottom,
        top,
        (y) => add([f(y), y], "교점",otherId),
      );
    } else if (v.kind === "polar" || v.kind === "param") {
      const point = (t: number): Pt => [v.at(0, 0, t), v.second!(0, 0, t)];
      detect(
        (t) => residual(...point(t)),
        v.lo!,
        v.hi!,
        (t) => {
          const p = point(t);
          if (!v.allow || v.allow(...p, t)) add(p, "교점",otherId);
        },
      );
    }
  }
  if (target.kind === "implicit") {
    detect(
      (x) => expr(target, x, 0),
      left,
      right,
      (x) => add([x, 0], "x절편"),
    );
    detect(
      (y) => expr(target, 0, y),
      bottom,
      top,
      (y) => add([0, y], "y절편"),
    );
  } else if (target.kind === "param" || target.kind === "polar") {
    const point = (t: number): Pt => [target.at(0, 0, t), target.second!(0, 0, t)];
    for (const idx of [0, 1])
      detect(
        (t) => point(t)[idx],
        target.lo!,
        target.hi!,
        (t) => {
          const p = point(t);
          if (!target.allow || target.allow(...p, t)) add(p, idx === 0 ? "y절편" : "x절편");
        },
      );
  } else {
    const inverted = target.kind === "x";
    const f = (v: number) => (inverted ? horizontalValue(target, v) : verticalValue(target, v));
    const [a, b] = inverted ? [bottom, top] : [left, right];
    const p = (v: number): Pt => (inverted ? [f(v), v] : [v, f(v)]);
    add(p(0), inverted ? "x절편" : "y절편");
    detect(f, a, b, (v) => add(p(v), inverted ? "y절편" : "x절편"));
    const deriv = (v: number) => {
      try {
        return slope(f, v);
      } catch {
        return NaN;
      }
    };
    detect(
      deriv,
      a,
      b,
      (v) => {
        const d = (b - a) * 0.0001;
        const x = f(v),
          before = f(v - d),
          after = f(v + d);
        if (x > before && x > after) add(p(v), "극대");
        if (x < before && x < after) add(p(v), "극소");
      },
      361,
    );
  }
  for (const r of rows) {
    const q = r.paths[0];
    if (!r.row.visible || r.row.id === active || !q || q.cost > 300) continue;
    if (target.kind === "implicit" && q.kind === "implicit" && !q.strict) {
      const segments = curves.find((g) => g.id === active)?.hit;
      if (segments) contourCrossings(view, target, q, segments, (point) => add(point, "교점",r.row.id));
    } else if (target.kind === "implicit" || q.kind === "param" || q.kind === "polar")
      intersect(q, target, r.row.id);
    else intersect(target, q, r.row.id);
  }
  return marks;
}
export function geometry(req: Request): Frame {
  const { view, active, low } = req;
  const rows = relations(req.items, req.degrees);
  const curves: Geometry[] = [];
  const work = rows.reduce(
    (n, l) =>
      n +
      (l.row.visible && l.paths[0]?.kind === "implicit"
        ? Math.max(1, l.paths[0].cost / 16)
        : 0),
    0,
  );
  const step = clamp(
    Math.sqrt((view.w * view.h * work) / (low ? 14800 : 74000)),
    low ? 5 : 2,
    Math.max(12, Math.max(view.w, view.h) / 35),
  );
  for (const r of rows) {
    if (!r.row.visible || r.error) continue;
    for (const q of r.paths) {
      const g: Geometry = { id: r.row.id, line: "", area: "", hit: [], dots: [], indices: [] };
      if (q.kind === "implicit") implicit(q, view, step, g);
      else lineShape(q, view, low, g);
      curves.push(g);
    }
  }
  const marks = req.poi ? interest(view, active, rows, curves) : [];
  return { view, curves, active, marks };
}
export function nearest(g: Geometry, p: Pt, limit: number) {
  let best: Pt | undefined;
  let distance = limit;
  for (let i = 1; i < g.hit.length; i++) {
    const [x, y] = g.hit[i - 1],
      [x1, y1] = g.hit[i];
    if (!Number.isFinite(x + y + x1 + y1)) continue;
    const dx = x1 - x,
      dy = y1 - y;
    const s = clamp(((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const a = x + dx * s,
      b = y + dy * s,
      d = Math.hypot(a - p[0], b - p[1]);
    if (d < distance) {
      distance = d;
      best = [a, b];
    }
  }
  return best;
}
