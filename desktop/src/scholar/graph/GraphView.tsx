import { tx, primeWorker } from "../labels";
import { pinnedFeature } from "./pinned";
import { coordinate } from "./analysis";
import { Copy, TeX } from "../kit";
import { copy } from "../io";
import { X } from "lucide-react";
import {
  useState,
  useRef,
  useMemo,
  useEffect,
  useLayoutEffect,
  memo,
  type RefObject,
  type PointerEvent as RPointer,
  type KeyboardEvent as RKey,
} from "react";
import {
  Minus,
  Plus,
  House,
  Settings2,
  Maximize2,
  Minimize2,
  PanelLeft,
  LocateFixed,
} from "lucide-react";
import { ticks } from "../plot";
import { fmt, type Pt } from "../math/numeric";
import {
  clamp,
  projection,
  nearest,
  sane,
  type Frame,
  type Feature,
  type Request,
  type View,
} from "./geometry";
import { coord, horizontalValue, verticalValue, type PlotRow } from "./relation";
import {
  fitAxes,
  homeBounds,
  zoomAt,
  slide,
  themes,
  type Sheet,
  type WindowBox,
  type GraphPrefs,
} from "./sheetData";

type Trace = { mark?: Feature; id: string; p: Pt; label?: string };
type Grip = { id: string; index: number };
type Actions = {
  paper: RefObject<SVGSVGElement | null>;
  sheet: Sheet;
  active: string;
  rows: PlotRow[];
  dark: boolean;
  low: boolean;
  pick: (id: string) => void;
  setBox: (box: WindowBox, equal?: boolean) => void;
  move: (id: string, index: number, pt: Pt) => void;
  togglePrefs: () => void;
  prefsOpen: boolean;
  zen: boolean;
  expand: () => void;
  folded: boolean;
  fold: () => void;
  onSize: (view: View) => void;
  busy: RefObject<boolean>;
};
export function ink(c: number, dark: boolean) {
  return themes[c]?.[dark ? 1 : 0] ?? themes[0][0];
}
const center = ({ left, right, top, bottom }: WindowBox): Pt => [
  (left + right) / 2,
  (top + bottom) / 2,
];

function usePlot(request: Request | undefined, flag: RefObject<boolean>) {
  const [paint, show] = useState<{ frame: Frame; source: Request }>();
  const [failure, warn] = useState("");
  const send = useRef<((q: Request) => void) | null>(null);
  useLayoutEffect(() => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./sheet.worker.ts", import.meta.url), { type: "module" });
      primeWorker(worker);
    } catch {
      warn(tx("그래프 계산을 시작하지 못했습니다."));
      return;
    }
    let running: Request | undefined,
      queued: Request | undefined,
      current = true;
    function post(req: Request) {
      flag.current = true;
      if (running) {
        queued = req;
        return;
      }
      running = req;
      worker.postMessage(req);
    }
    send.current = post;
    worker.onmessage = ({ data }) => {
      if (!current || !running) return;
      const source = running;
      running = undefined;
      if (data.frame) {
        show({ frame: data.frame, source });
        warn("");
      } else if (!queued) warn(data.error || tx("그래프 계산 오류"));
      if (queued) {
        const next = queued;
        queued = undefined;
        post(next);
      } else flag.current = false;
    };
    worker.onerror = () => {
      if (!current) return;
      running = undefined;
      const next = queued;
      queued = undefined;
      if (next) post(next);
      else {
        warn(tx("그래프 계산 오류"));
        flag.current = false;
      }
    };
    return () => {
      current = false;
      worker.terminate();
      send.current = null;
      flag.current = false;
    };
  }, [flag]);
  useLayoutEffect(() => {
    if (request) send.current?.(request);
  }, [request]);
  return { frame: paint?.frame, failure, ready: !!request && !failure && paint?.source === request };
}
function tickList(a: number, b: number, n: number) {
  const list = ticks(a, b, n);
  const step = list.length >= 2 ? list[1] - list[0] : (b - a) / n;
  const start = Math.ceil((a * 5) / step);
  const sub = Array.from(
    { length: Math.min(220, Math.max(0, 1 + Math.floor((b * 5) / step) - start)) },
    (_, i) => i + start,
  )
    .filter((v) => v % 5 !== 0)
    .map((k) => (k * step) / 5);
  return { list, sub, step };
}
const Grid = memo(function Grid({ v, p, dark }: { v: View; p: GraphPrefs; dark: boolean }) {
  const { w, h, box } = v,
    { left, right, top, bottom } = box;
  const { dx, dy, screen } = projection(v);
  const x = tickList(left, right, Math.max(3, w / 68));
  const y = tickList(
    bottom,
    top,
    p.equal ? (top - bottom) / x.step + 0.04 : Math.max(3, h / 57),
  );
  const [X, Y] = screen([0, 0]);
  const stroke = dark ? "#bdcee0" : "#395472",
    axis = dark ? "#c9d5ea" : "#374966";
  const horizontal = (n: number) => "M0 " + (top - n) / dy + "H" + w;
  const vertical = (n: number) => "M" + (n - left) / dx + " 0V" + h;
  const square = p.grid === "square",
    polar = p.grid === "polar";
  const label = (n: number) => fmt(n, 8).replace("-", "−");
  const far = Math.hypot(
    Math.max(Math.abs(left), Math.abs(right)),
    Math.max(Math.abs(top), Math.abs(bottom)),
  );
  const near = Math.hypot(clamp(0, left, right), clamp(0, bottom, top));
  const radii = polar
    ? Array.from(
        { length: Math.min(60, Math.ceil((far - near) / x.step) + 1) },
        (_, i) => x.step * (Math.floor(near / x.step) + i + 1),
      )
    : [];
  return (
    <g pointerEvents="none" fontFamily="Arial" fontSize="12">
      <rect width={w} height={h} fill={dark ? "#121c2a" : "#fff"} />
      {square && p.minor && (
        <path
          d={x.sub.map(vertical).join("") + y.sub.map(horizontal).join("")}
          stroke={stroke}
          strokeOpacity={dark ? 0.08 : 0.077}
          strokeWidth=".8"
        />
      )}
      {square && (
        <path
          d={x.list.map(vertical).join("") + y.list.map(horizontal).join("")}
          stroke={stroke}
          strokeOpacity={dark ? 0.21 : 0.23}
          strokeWidth="1"
        />
      )}
      {polar && Math.abs(X) + Math.abs(Y) < 1e6 && (
        <g fill="none" stroke={stroke} strokeOpacity=".25">
          {radii.map((r, i) => (
            <path
              key={i}
              d={
                "M" +
                (X - r / dx) +
                " " +
                Y +
                "a" +
                r / dx +
                " " +
                r / dy +
                " 0 1 0 " +
                (r / dx) * 2 +
                " 0a" +
                r / dx +
                " " +
                r / dy +
                " 0 1 0 " +
                (-r / dx) * 2 +
                " 0"
              }
            />
          ))}
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i * Math.PI) / 12;
            return (
              <line
                key={i}
                x1={X}
                y1={Y}
                x2={X + (far * Math.cos(a)) / dx}
                y2={Y + (far * Math.sin(a)) / dy}
              />
            );
          })}
        </g>
      )}
      {p.xAxis && Y >= 0 && Y <= h && (
        <line stroke={axis} strokeWidth={1.4} x1={0} x2={w} y1={Y} y2={Y} />
      )}
      {p.yAxis && X >= 0 && X <= w && (
        <line stroke={axis} strokeWidth={1.4} y1={0} y2={h} x1={X} x2={X} />
      )}
      {p.numbers && (
        <g fill={axis}>
          {p.xAxis &&
            x.list.map((n, i) => {
              const x0 = (n - left) / dx;
              if (x0 < 7 || x0 > w - 10) return null;
              return (
                <text
                  key={i}
                  x={n ? x0 : x0 - 9}
                  y={clamp(Y + 17, 15, h - 7)}
                  textAnchor="middle"
                >
                  {label(n)}
                </text>
              );
            })}
          {p.yAxis &&
            y.list.map((n, i) => {
              const y0 = (top - n) / dy;
              if ((!n && p.xAxis) || y0 < 12 || y0 > h - 12) return null;
              return (
                <text
                  key={i}
                  x={X < 45 ? Math.max(7, X + 8) : Math.min(X - 8, w - 7)}
                  y={y0 + 4}
                  textAnchor={X < 45 ? "start" : "end"}
                >
                  {label(n)}
                </text>
              );
            })}
        </g>
      )}
      {p.xAxis && p.xlabel && (
        <text
          fill={axis}
          x={w - 11}
          y={clamp(Y - 10, 16, h - 16)}
          textAnchor="end"
          fontSize={14}
        >
          {p.xlabel}
        </text>
      )}
      {p.yAxis && p.ylabel && (
        <text fill={axis} x={clamp(X + 11, 8, w - 75)} y={19} fontSize={14}>
          {p.ylabel}
        </text>
      )}
    </g>
  );
});
const dash = (style: string) =>
  style === "dash" ? "9 7" : style === "dot" ? "1 6" : undefined;
const lineColor = (dark: boolean) => (dark ? "#e4eafa" : "#395071");
function Scenery({
  frame,
  v,
  dark,
  active,
  rows,
}: {
  frame: Frame;
  v: View;
  dark: boolean;
  active: string;
  rows: ReadonlyMap<string, PlotRow>;
}) {
  const { screen } = projection(v);
  const source = projection(frame.view);
  const [x, y] = screen([frame.view.box.left, frame.view.box.top]);
  const [right, bottom] = screen([frame.view.box.right, frame.view.box.bottom]);
  const scaleX = (right - x) / frame.view.w,
    scaleY = (bottom - y) / frame.view.h;
  const liveRows = frame.curves.flatMap((curve) => {
    const r = rows.get(curve.id);
    if (!r?.row.visible || r.error || !r.paths.length) return [];
    return [{ g: curve, row: r.row, q: r.paths[0], color: ink(r.row.color, dark) }];
  });
  return (
    <g
      transform={
        Math.max(Math.abs(x), Math.abs(y), Math.abs(scaleX - 1), Math.abs(scaleY - 1)) > 0.001
          ? "translate(" + x + " " + y + ") scale(" + scaleX + " " + scaleY + ")"
          : undefined
      }
    >
      {liveRows.map(
        ({ g, row, color }) =>
          g.area && <path key={row.id} fill={color} fillOpacity={row.alpha} d={g.area} />,
      )}
      {liveRows.map(({ g, row, q, color }) => {
        const on = g.id === active,
          thick = row.weight + (on ? 0.55 : 0);
        const label =
          g.dots[0] ??
          g.hit.find(
            (pt) =>
              sane(pt) &&
              pt[0] > v.w * 0.56 &&
              pt[0] < v.w - 65 &&
              pt[1] >= 25 &&
              pt[1] < v.h - 22,
          );
        return (
          <g key={row.id} data-line={g.id}>
            {g.line && (!g.dots.length || row.link) && (
              <path
                stroke={color}
                d={g.line}
                strokeWidth={thick}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={dash(q.strict && row.dash === "solid" ? "dash" : row.dash)}
                fill="none"
              />
            )}
            {row.label && label && (
              <text
                pointerEvents="none"
                fill={color}
                x={label[0] + 11}
                y={label[1] - 12}
                fontSize="14"
                fontFamily="Arial"
              >
                {row.label}
              </text>
            )}
          </g>
        );
      })}
      {frame.active === active &&
        liveRows.some((x) => x.row.id === active) &&
        frame.marks.map((k, i) => {
          const [cx, cy] = source.screen(k.p);
          return (
            <circle
              key={i}
              data-feature={k.kind}
              cx={cx}
              cy={cy}
              r={4.1}
              fill={dark ? "#1e2b40" : "#fff"}
              stroke={lineColor(dark)}
              strokeWidth="1.6"
              style={{ cursor: "pointer" }}
            />
          );
        })}
      {/* Draw handle hits above coincident tangencies and grid features. */}
      {liveRows.map(({ g, row, q, color }) => {
        const on = g.id === active,
          thick = row.weight + (on ? 0.55 : 0);
        const movable = q.movable?.some(Boolean) || row.kind === "table";
        return g.dots.map(([cx, cy], i) =>
          cx < -35 || cy < -35 || cx > v.w + 35 || cy > v.h + 35 ? null : (
            <g
              key={g.id + ":" + i}
              data-dot={g.indices[i]}
              data-target={g.id}
              style={{ cursor: movable ? "grab" : "crosshair" }}
            >
              {movable && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={8 + thick}
                  fill={color}
                  fillOpacity={on ? 0.19 : 0.13}
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={2.4 + thick}
                fill={color}
                stroke={dark ? "#121c2a" : "white"}
                strokeWidth="1.3"
              />
            </g>
          ),
        );
      })}
    </g>
  );
}
const Plots = memo(Scenery);

const distance = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const midpoint = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
type Gesture = {
  anchor: Pt;
  view: View;
  origin: Pt;
  grip?: Grip;
  trace?: Trace;
  span?: number;
  moved: boolean;
};
function nice(value: number, unit: number, alt: boolean) {
  if (alt) return +value.toPrecision(9);
  const step = 10 ** Math.floor(Math.log10(unit * 12));
  const near = Math.round(value / step) * step;
  return Math.abs(value - near) < unit * 3
    ? +near.toPrecision(10)
    : +((Math.round((value / step) * 10) * step) / 10).toPrecision(10);
}
function local(svg: SVGSVGElement, x: number, y: number): Pt {
  const rect = svg.getBoundingClientRect();
  const box = svg.viewBox.baseVal;
  return [
    ((x - rect.left) * box.width) / (rect.width || 1),
    ((y - rect.top) * box.height) / (rect.height || 1),
  ];
}

export function GraphView({
  paper,
  sheet,
  active,
  rows,
  dark,
  low,
  pick,
  setBox,
  move,
  togglePrefs,
  prefsOpen,
  zen,
  expand,
  folded,
  fold,
  onSize,
  busy,
}: Actions) {
  const { prefs: p, items } = sheet;
  const container = useRef<HTMLDivElement>(null);
  const rowMap = useMemo(() => new Map(rows.map(r => [r.row.id, r])), [rows]);
  const [size, resize] = useState({ w: 640, h: 480, measured: false });
  useLayoutEffect(() => {
    const el = container.current!;
    // The first observation gives the actual plotting area. Don't sample
    // a throwaway 640x480 graph or force layout during a menu transition.
    const obs = new ResizeObserver(([entry]) => {
      const w = Math.max(32, Math.round(entry.contentRect.width));
      const h = Math.max(32, Math.round(entry.contentRect.height));
      resize(prev => prev.measured && prev.w === w && prev.h === h ? prev : { w, h, measured: true });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const view = useMemo(
    () => ({ ...size, box: p.equal ? fitAxes(p.bounds, size.w, size.h) : p.bounds }),
    [size, p.bounds, p.equal],
  );
  useLayoutEffect(() => { if (size.measured) onSize(view); }, [onSize, view, size.measured]);
  const req = useMemo(
    () => ({ items, view, active, degrees: p.degrees, low, poi: p.showPOI }),
    [items, view, active, p.degrees, low, p.showPOI],
  );
  const { frame, failure, ready } = usePlot(size.measured ? req : undefined, busy);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<Gesture | null>(null);
  const [grabbing, grab] = useState(false);
  const [pinned, pin] = useState<Trace>();
  const [tip, trace] = useState<Trace>();
  const { w, h, box } = view;
  const { world, screen, dx, dy } = projection(view);
  useEffect(() => {
    pin(undefined);
    trace(undefined);
  }, [rows]);
  useEffect(() => {
    pin((prev) => (prev?.id === active ? prev : undefined));
  }, [active]);
  const wheel = useRef<(e: WheelEvent) => void>(undefined);
  wheel.current = (e) => {
    if (!e.deltaY) return;
    const where = world(local(paper.current!, e.clientX, e.clientY));
    const factor = Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.042 : 0.00155), -0.9, 0.9));
    const axis = e.shiftKey ? "x" : e.altKey ? "y" : "xy";
    setBox(zoomAt(box, where, factor, axis), axis === "xy" ? undefined : false);
    trace(undefined);
  };
  useEffect(() => {
    const svg = paper.current!;
    const handle = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      wheel.current?.(e);
    };
    svg.addEventListener("wheel", handle, { passive: false });
    return () => svg.removeEventListener("wheel", handle);
  }, [paper]);
  function near(point: Pt, only?: string): Trace | undefined {
    if (!frame) return;
    const current = projection(frame.view);
    if (!only && frame.active === active && p.showPOI) {
      let match: Feature | undefined,
        best = 10;
      for (const mark of frame.marks) {
        const gap = distance(screen(mark.p), point);
        if (gap < best) {
          best = gap;
          match = mark;
        }
      }
      if (match) return { id: active, mark: match, p: match.p, label: tx(match.kind) };
    }
    const from = current.screen(world(point));
    let max = only ? Infinity : 12,
      chosen: Trace | undefined;
    for (const g of frame.curves) {
      if (only && only !== g.id) continue;
      const r = rowMap.get(g.id);
      if (!r || !r.row.visible || r.error) continue;
      const q = r.paths[0];
      if (!q) continue;
      function hit(value: Pt, label?: string) {
        if (!sane(value)) return;
        const gap = distance(screen(value), point);
        if (gap < max) {
          chosen = { id: g.id, p: value, label };
          max = gap;
        }
      }
      for (const dot of g.dots) hit(current.world(dot), r.row.label || undefined);
      if (q.kind === "points" && !r.row.link) continue;
      const approx = nearest(g, from, max * Math.max(dx / current.dx, dy / current.dy) * 1.3);
      if (!approx) continue;
      const [x, y] = current.world(approx);
      if (q.kind === "y") hit([x, verticalValue(q, x)]);
      else if (q.kind === "x") hit([horizontalValue(q, y), y]);
      else hit([x, y]);
    }
    return chosen;
  }
  function begin(e: RPointer<SVGSVGElement>) {
    if (e.button !== 0 || pointers.current.size >= 2) return;
    const svg = e.currentTarget;
    svg.focus({ preventScroll: true });
    const point = local(svg, e.clientX, e.clientY);
    const target = (e.target as Element).closest<SVGGElement>("[data-dot]");
    let grip: Grip | undefined;
    if (target) {
      const id = target.dataset.target!;
      const r = rowMap.get(id);
      if (r && (r.paths[0]?.movable?.some(Boolean) || r.row.kind === "table"))
        grip = { id, index: Number(target.dataset.dot) };
    }
    svg.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, point);
    grab(true);
    trace(undefined);
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const origin = midpoint(a, b);
      gesture.current = {
        anchor: world(origin),
        origin,
        view,
        moved: true,
        span: Math.max(8, distance(a, b)),
      };
      return;
    }
    const t = near(point);
    if (grip || t) pick(grip?.id ?? t!.id);
    gesture.current = {
      anchor: world(point),
      origin: point,
      view,
      grip,
      trace: t,
      moved: false,
    };
    if (!grip) trace(t);
  }
  function drag(e: RPointer<SVGSVGElement>) {
    const at = local(e.currentTarget, e.clientX, e.clientY);
    const g = gesture.current;
    if (!pointers.current.has(e.pointerId) || !g) {
      if (!g && e.pointerType !== "touch") trace(near(at));
      return;
    }
    pointers.current.set(e.pointerId, at);
    if (!g.moved && distance(at, g.origin) < 3) return;
    g.moved = true;
    if (g.grip) {
      const [x, y] = world(at);
      move(g.grip.id, g.grip.index, [nice(x, dx, e.altKey), nice(y, dy, e.altKey)]);
      return;
    }
    if (g.trace && !g.span) {
      const value = near(at, g.trace.id);
      trace(value);
      pin(value);
      return;
    }
    let b = g.view.box,
      pos = at;
    if (g.span) {
      const [a, z] = Array.from(pointers.current.values());
      if (!a || !z) return;
      pos = midpoint(a, z);
      b = zoomAt(b, g.anchor, g.span / Math.max(8, distance(a, z)));
    }
    const [x, y] = projection({ ...g.view, box: b }).world(pos);
    setBox(slide(b, g.anchor[0] - x, g.anchor[1] - y));
  }
  function end(e: RPointer<SVGSVGElement>) {
    const g = gesture.current;
    if (!pointers.current.delete(e.pointerId)) return;
    if (g && !g.moved && e.type === "pointerup") {
      pin((prev) =>
        g.trace &&
        prev &&
        prev.id === g.trace.id &&
        distance(screen(prev.p), screen(g.trace.p)) < 5
          ? undefined
          : g.trace,
      );
    }
    gesture.current = null;
    if (!pointers.current.size) grab(false);
    else {
      const pos = Array.from(pointers.current.values())[0];
      gesture.current = { anchor: world(pos), origin: pos, view, moved: true };
    }
    trace(undefined);
  }
  const home = () => {
    setBox(homeBounds, true);
    trace(undefined);
    pin(undefined);
  };
  const zoom = (n: number) => setBox(zoomAt(box, center(box), n));
  function key(e: RKey<SVGSVGElement>) {
    const k = e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "+" || k === "=") zoom(0.72);
    else if (k === "-") zoom(1 / 0.72);
    else if (k === "Home" || k === "0") home();
    else if (k === "Escape" && pinned) pin(undefined);
    else if (k === "[" || k === "]") {
      const marks = ready && frame?.active === active && p.showPOI ? frame.marks : [];
      if (!marks.length) return;
      const i = marks.findIndex((m) => pinned && distance(m.p, pinned.p) < 1e-9);
      const step = k === "]" ? 1 : -1;
      const m = marks[(i < 0 ? (step > 0 ? 0 : marks.length - 1) : (i + marks.length + step) % marks.length)];
      trace(undefined);
      pin({ id: active, mark: m, p: m.p, label: tx(m.kind) });
    } else if (k.startsWith("Arrow")) {
      const sx = dx * (e.shiftKey ? 140 : 44),
        sy = dy * (e.shiftKey ? 140 : 44);
      setBox(
        slide(
          box,
          k === "ArrowLeft" ? -sx : k === "ArrowRight" ? sx : 0,
          k === "ArrowUp" ? sy : k === "ArrowDown" ? -sy : 0,
        ),
      );
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  const selected = gesture.current?.grip;
  const live = selected && rowMap.get(selected.id);
  const coordNow =
    live?.paths[0]?.dots?.[
      live.row.kind === "table" ? (live.paths[0]?.indices?.indexOf(selected!.index) ?? -1) : 0
    ];
  const t =
    grabbing && live && coordNow
      ? { id: live.row.id, p: coordNow, label: live.row.label }
      : tip || pinned;
  const [probeX, probeY] = t ? screen(t.p) : [-10, -10];
  const c = ink((t && rowMap.get(t.id)?.row.color) || 0, dark);
  const pinResult=useMemo(()=>{
    if(!pinned?.mark||!p.showPOI||pinned.id!==active)return;
    const point=pinnedFeature(pinned.mark,pinned.id,rowMap,p.degrees);
    const exact=point && coordinate(point);
    return {
      value:point?"("+point.x.text+", "+point.y.text+")":coord(pinned.p),
      math:exact?.math??"P\\approx "+coord(pinned.p),
    };
  },[pinned,rowMap,p.degrees,p.showPOI,active]);
  const btn = (label: string, icon: React.ReactNode, action: () => void, yes?: boolean) => (
    <button type="button" aria-label={label} title={label} data-graph-settings={action === togglePrefs ? "" : undefined} onClick={action} aria-expanded={action === togglePrefs ? yes : undefined} aria-pressed={action === togglePrefs ? undefined : yes}>
      {icon}
    </button>
  );
  return (
    <div ref={container} className="gd-plot">
      <svg
        ref={paper}
        className="gd-plane"
        aria-busy={!ready && !failure}
        data-plot-ready={ready ? "yes" : failure ? "error" : "pending"}
        width={w}
        height={h}
        viewBox={"0 0 " + w + " " + h}
        tabIndex={0}
        role="application"
        aria-label={tx("좌표평면")}
        aria-keyshortcuts="+ - Home ArrowLeft ArrowRight ArrowUp ArrowDown [ ]"
        style={{ cursor: grabbing ? "grabbing" : tip ? "crosshair" : "grab" }}
        onPointerDown={begin}
        onPointerMove={drag}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onPointerLeave={() => {
          if (!gesture.current) trace(undefined);
        }}
        onDoubleClick={(e) =>
          setBox(
            zoomAt(
              box,
              world(local(e.currentTarget, e.clientX, e.clientY)),
              e.shiftKey ? 2 : 0.5,
            ),
          )
        }
        onKeyDown={key}
      >
        <Grid v={view} dark={dark} p={p} />
        {frame && <Plots frame={frame} v={view} dark={dark} active={active} rows={rowMap} />}
      </svg>
      {t && probeX >= 0 && probeX <= w && probeY >= 0 && probeY <= h && (
        <>
          <i className="gd-probe" style={{ left: probeX, top: probeY, background: c }} />
          <output
            className="gd-coord"
            style={{
              left: clamp(probeX, Math.min(116, w / 2), w - Math.min(116, w / 2)),
              top: probeY > 65 ? probeY - 17 : probeY + 17,
              transform: probeY > 65 ? "translate(-50%, -100%)" : "translateX(-50%)",
            }}
          >
            {t.label && <strong>{t.label}</strong>}
            {coord(t.p)}
          </output>
        </>
      )}
      {pinResult && pinned && !grabbing && (
        <div className="gd-pinned" aria-live="polite">
          <strong>{pinned.label}</strong>
          <div className="gd-pin-math" tabIndex={0} dir="ltr"><TeX math={pinResult.math} inline/></div>
          <Copy label={tx("좌표 복사")} value={pinResult.value}/>
          <button type="button" aria-label={tx("LaTeX 복사")} title={tx("LaTeX 복사")}
            onClick={()=>void copy(pinResult.math)}>TeX</button>
          <button type="button" aria-label={tx("닫기")} onClick={()=>{
            pin(undefined);trace(undefined);paper.current?.focus({preventScroll:true});
          }}><X/></button>
        </div>
      )}
      <div className="gd-float gd-collapse">
        {btn(folded ? tx("수식 목록 열기") : tx("수식 목록 접기"), <PanelLeft />, fold, !folded)}
      </div>
      <div className="gd-float gd-zoom">
        {btn(tx("그래프 설정"), <Settings2 />, togglePrefs, prefsOpen)}
        {btn(tx("확대"), <Plus />, () => zoom(0.72))}
        {btn(tx("축소"), <Minus />, () => zoom(1 / 0.72))}
        {btn(tx("기본 범위"), <House />, home)}
        {btn(tx("원점을 가운데로"), <LocateFixed />, () => {
          const [x, y] = center(box);
          setBox(slide(box, -x, -y));
        })}
        {btn(
          zen ? tx("전체 화면 종료") : tx("그래프 전체 화면"),
          zen ? <Minimize2 /> : <Maximize2 />,
          expand,
          zen,
        )}
      </div>
      {failure && (
        <div className="gd-failed" role="alert">
          {failure}
        </div>
      )}
    </div>
  );
}
