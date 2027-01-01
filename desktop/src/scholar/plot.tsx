import { tx } from "./labels";
import {
  useState,
  useEffect,
  useRef,
  useId,
  useMemo,
  type PointerEvent,
} from "react";
import {
  FileChartLine,
  Plus,
  Minus,
  Maximize,
  ImageDown,
  Download,
} from "lucide-react";
import { Row, IconBtn } from "./kit";
import { type Pt, type Extent, clamp, fmt } from "./math/numeric";
import { saveVector, report, csv, type Cell } from "./io";

export const palette = [
  "#3367e0",
  "#dc593c",
  "#128b75",
  "#8a50ce",
  "#b17b0b",
  "#387eac",
  "#c44985",
];
export type Line = {
  name: string;
  data: Pt[];
  color?: string;
  errorY?: number[];
  dots?: boolean;
  points?: boolean;
  bars?: boolean;
  dash?: boolean;
  area?: number;
  fillRegion?: boolean;
  weight?: number;
  quiet?: boolean;
};
export interface Bounds {
  x: Extent;
  y: Extent;
}
export function extent(series: Line[], index: 0 | 1, margin = 0.05): Extent {
  let lo = Infinity,
    hi = -Infinity;
  for (const s of series) {
    for (const [j, p] of s.data.entries()) {
      const z = p[index],
        r = index ? Math.abs(s.errorY?.[j] ?? 0) : 0;
      if (Number.isFinite(z) && Number.isFinite(r)) {
        lo = Math.min(lo, z - r);
        hi = Math.max(hi, z + r);
      }
    }
    if (index && s.area !== undefined) {
      lo = Math.min(lo, s.area);
      hi = Math.max(hi, s.area);
    }
  }
  if (!Number.isFinite(lo + hi)) return [-1, 1];
  const d = hi === lo ? Math.max(Math.abs(lo) * 0.12, 1) : (hi - lo) * margin;
  return [lo - d, hi + d];
}
export function validExtent(r: Extent) {
  return (
    Number.isFinite(r[0] + r[1]) &&
    r[1] > r[0] &&
    r[1] - r[0] > Number.EPSILON * Math.max(Math.abs(r[0]), Math.abs(r[1])) * 8
  );
}
export function ticks(a: number, b: number, n: number) {
  const raw = (b - a) / Math.max(2, n),
    exp = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((v) => v * exp >= raw) ?? 10) * exp,
    start = Math.ceil(a / step);
  if (!Number.isFinite(step) || step <= 0) return [];
  const count = clamp(Math.floor(b / step) - start + 1, 0, 32);
  return Array.from({ length: count }, (_, i) =>
    Number(((start + i) * step).toPrecision(13)),
  );
}
export function moveBounds(box: Bounds, factor: number, pivot?: Pt) {
  const scale = (range: Extent, p: number): Extent => [
    p + (range[0] - p) * factor,
    p + (range[1] - p) * factor,
  ];
  return {
    x: scale(box.x, pivot?.[0] ?? (box.x[0] + box.x[1]) / 2),
    y: scale(box.y, pivot?.[1] ?? (box.y[0] + box.y[1]) / 2),
  };
}
type Props = {
  series: Line[];
  title?: string;
  labelX?: string;
  labelY?: string;
  x?: Extent;
  y?: Extent;
  h?: number;
  filename?: string;
  logX?: boolean;
  bounds?: Bounds;
  onBounds?: (b: Bounds | null) => void;
  onPick?: (p: Pt) => void;
  onMark?: (index: number) => void;
  equal?: boolean;
  marks?: { p: Pt; text: string; active?: boolean }[];
  noData?: boolean;
};
export function Plot({
  series,
  title = tx("그래프"),
  labelX = "x",
  labelY = "y",
  x,
  y,
  h = 340,
  filename = "plot",
  bounds,
  onBounds,
  onPick,
  onMark,
  marks = [],
  logX = false,
  equal = false,
  noData = false,
}: Props) {
  const id = "clip" + useId().replace(/[^A-Za-z0-9]/g, ""),
    box = useRef<HTMLDivElement>(null),
    vector = useRef<SVGSVGElement>(null);
  const [w, width] = useState(720),
    [cursor, point] = useState<Pt | null>(null),
    [local, set] = useState<Bounds | null>(null);
  const drag = useRef<{ p: Pt; base: Bounds; id: number; d: number } | null>(
    null,
  );
  useEffect(() => {
    if (!box.current) return;
    const ob = new ResizeObserver((e) =>
      width(Math.max(270, Math.round(e[0].contentRect.width))),
    );
    ob.observe(box.current);
    return () => ob.disconnect();
  }, []);
  const b = bounds ||
    local || {
      x: x ?? extent(series, 0, 0.02),
      y: y ?? extent(series, 1, 0.09),
    };
  const [xl, xh] = validExtent(b.x) ? b.x : [-1, 1],
    [yl, yh] = validExtent(b.y) ? b.y : [-1, 1];
  const l = w < 440 ? 58 : 74,
    r = w - 22,
    t = 36,
    bot = h - 44,
    W = r - l,
    H = bot - t;
  const ratio = equal ? Math.max((xh - xl) / W, (yh - yl) / H) : 0;
  const x0 = equal ? (xl + xh - W * ratio) / 2 : xl,
    x1 = equal ? x0 + W * ratio : xh,
    y0 = equal ? (yl + yh - H * ratio) / 2 : yl,
    y1 = equal ? y0 + H * ratio : yh;
  const shown: Bounds = { x: [x0, x1], y: [y0, y1] };
  const px = (x: number) => l + ((x - x0) / (x1 - x0)) * W,
    py = (y: number) => bot - ((y - y0) / (y1 - y0)) * H;
  const un = (p: Pt): Pt => [
    x0 + ((p[0] - l) / W) * (x1 - x0),
    y0 + ((bot - p[1]) / H) * (y1 - y0),
  ];
  const localPoint = (e: { clientX: number; clientY: number }): Pt => {
    const matrix = vector.current!.getScreenCTM();
    if (matrix && matrix.a && matrix.d) {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      return [p.x, p.y];
    }
    const rect = vector.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const xt = ticks(x0, x1, Math.floor(W / 85)),
    yt = ticks(y0, y1, Math.floor(H / 55));
  function apply(v: Bounds | null) {
    if (v && (!validExtent(v.x) || !validExtent(v.y))) return;
    (onBounds ?? set)(v);
  }
  function zoom(n: number, p?: Pt) {
    apply(moveBounds(shown, n, p));
  }
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  wheel.current = (e) => {
    if (!e.deltaY || drag.current || (!e.ctrlKey && !vector.current?.matches(":focus"))) return;
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.22 : 1 / 1.22, un(localPoint(e)));
  };
  useEffect(() => {
    const el = vector.current;
    const f = (e: WheelEvent) => wheel.current(e);
    el?.addEventListener("wheel", f, { passive: false });
    return () => el?.removeEventListener("wheel", f);
  }, []);
  function pointerMove(e: PointerEvent<SVGSVGElement>) {
    const a = localPoint(e),
      d = drag.current;
    if (d) {
      if (e.pointerId !== d.id) return;
      const [dx, dy] = [
        ((d.p[0] - a[0]) * (d.base.x[1] - d.base.x[0])) / W,
        ((a[1] - d.p[1]) * (d.base.y[1] - d.base.y[0])) / H,
      ];
      d.d = Math.max(d.d, Math.hypot(a[0] - d.p[0], a[1] - d.p[1]));
      if (d.d > 3)
        apply({
          x: [d.base.x[0] + dx, d.base.x[1] + dx],
          y: [d.base.y[0] + dy, d.base.y[1] + dy],
        });
      return;
    }
    point(a[0] < l || a[0] > r || a[1] < t || a[1] > bot ? null : a);
  }
  function dropDrag(e: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }
  const curvePaths = useMemo(
    () =>
      series.map((s, i) => {
        const color = s.color || palette[i % palette.length];
        let path = "",
          whiskers = "",
          cloud = "",
          area = "",
          pen = false,
          end = 0;
        const base =
          s.area === undefined ? undefined : clamp(py(s.area), t, bot);
        const close = () => {
          if (pen && base !== undefined) area += "L" + end + "," + base + "Z";
          pen = false;
        };
        let pins: React.ReactNode[] = [];
        for (let j = 0; j < s.data.length; j++) {
          const [a, b] = s.data[j];
          if (!Number.isFinite(a) || !Number.isFinite(b)) {
            close();
            continue;
          }
          const sx = Math.round(clamp(px(a), -10 * w, 10 * w) * 100) / 100,
            sy = Math.round(clamp(py(b), -10 * h, 10 * h) * 100) / 100;
          const loc = sx + "," + sy;
          if (!s.dots && !s.bars) {
            path += (pen ? "L" : "M") + loc;
            if (base !== undefined)
              area += (pen ? "" : "M" + sx + "," + base) + "L" + loc;
          }
          pen = true;
          end = sx;
          if (
            s.errorY &&
            Number.isFinite(s.errorY[j]) &&
            sx >= l - 4 &&
            sx <= r + 4
          ) {
            const q = (z: number) =>
              Math.round(clamp(py(z), -10 * h, 10 * h) * 100) / 100;
            const ya = q(b + s.errorY[j]),
              yb = q(b - s.errorY[j]);
            whiskers +=
              "M" +
              (sx - 3) +
              "," +
              ya +
              "h6M" +
              sx +
              "," +
              ya +
              "V" +
              yb +
              "M" +
              (sx - 3) +
              "," +
              yb +
              "h6";
          }
          if ((s.dots || s.points || s.bars) && sx >= l - 3 && sx <= r + 3) {
            if (s.data.length > 2500 && !s.bars) {
              if (sy >= t - 5 && sy <= bot + 5) cloud += "M" + loc + "h0.01";
              continue;
            }
            pins.push(
              s.bars ? (
                <line
                  key={j}
                  x1={sx}
                  x2={sx}
                  y1={base ?? py(0)}
                  y2={sy}
                  stroke={color}
                  strokeWidth={Math.min(
                    22,
                    Math.max(1, (W / s.data.length) * 0.72),
                  )}
                />
              ) : (
                <circle
                  key={j}
                  cx={sx}
                  cy={sy}
                  r={s.weight ?? 3.6}
                  fill={color}
                  opacity=".84"
                  stroke="white"
                  strokeWidth=".65"
                />
              ),
            );
          }
        }
        close();
        return (
          <g key={i}>
            {area && <path d={area} fill={color} fillOpacity=".13" />}
            {path && (
              <path
                d={path}
                fill={s.fillRegion ? color : "none"}
                fillRule="evenodd"
                fillOpacity={s.fillRegion ? 0.18 : undefined}
                stroke={s.fillRegion ? "none" : color}
                strokeWidth={s.weight ?? 2.5}
                strokeDasharray={s.dash ? "6 5" : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {whiskers && (
              <path
                d={whiskers}
                stroke={color}
                fill="none"
                strokeWidth={1.25}
                opacity={0.8}
              />
            )}
            {cloud && (
              <path
                d={cloud}
                stroke={color}
                strokeWidth={(s.weight ?? 3) * 2}
                strokeLinecap="round"
                opacity={0.78}
                fill="none"
              />
            )}
            {pins}
          </g>
        );
      }),
    [series, w, h, x0, x1, y0, y1],
  );
  const label = (n: number) => fmt(logX ? 10 ** n : n, 5);
  const cp = cursor ? un(cursor) : null;
  const nearest = useMemo(() => {
    if (!cursor) return [];
    return series.flatMap((s, i) => {
      if (s.quiet) return [];
      let ds = Infinity,
        best: Pt | undefined;
      for (const p of s.data) {
        const d =
          Math.abs(px(p[0]) - cursor[0]) +
          (s.dots ? 0.06 : 0.0001) * Math.abs(py(p[1]) - cursor[1]);
        if (d < ds) {
          best = p;
          ds = d;
        }
      }
      return best && ds < 20 ? [{ ...s, i, x: best[0], y: best[1] }] : [];
    });
  }, [series, cursor, x0, x1, y0, y1]);
  const save = async (format: "svg" | "png" = "png") => {
    if (!vector.current) return;
    const node = vector.current.cloneNode(true) as SVGSVGElement;
    node.querySelector("[data-cursor]")?.remove();
    node
      .querySelectorAll("text")
      .forEach((el) => el.setAttribute("fill", "#30415c"));
    const root = node.querySelector("g")!;
    const add = (
      txt: string,
      x: number,
      y: number,
      fill: string,
      size = 12,
    ) => {
      const tx = document.createElementNS("http://www.w3.org/2000/svg", "text");
      tx.textContent = txt;
      tx.setAttribute("x", String(x));
      tx.setAttribute("y", String(y));
      tx.setAttribute("fill", fill);
      tx.setAttribute("font-size", String(size));
      root.appendChild(tx);
      return tx;
    };
    const split = (txt: string, size: number) => {
      const lines: string[] = [];
      let line = "",
        len = 0;
      for (const c of txt) {
        const width =
          c.codePointAt(0)! > 255
            ? size * 1.08
            : size * (/[MW@]/.test(c) ? 1 : 0.68);
        if (len + width > w - 66) {
          lines.push(line);
          line = "";
          len = 0;
        }
        len += width;
        line += c;
      }
      lines.push(line);
      return lines;
    };
    const titles = split(title, 16),
      top = titles.length * 22 + 12;
    titles.forEach((s, i) =>
      add(s, 18, -top + 24 + i * 22, "#172b43", 16).setAttribute(
        "font-weight",
        "700",
      ),
    );
    let y = h + 17;
    for (const s of series) {
      if (s.quiet) continue;
      const color = s.color || palette[series.indexOf(s) % palette.length];
      const symbol = s.dots ? "●" : s.dash ? "┄" : "━";
      add(symbol, 17, y, color, 15);
      for (const line of split(s.name, 13)) {
        add(line, 42, y, "#30415c", 13);
        y += 18;
      }
      y += 3;
    }
    node.setAttribute("viewBox", "0 " + -top + " " + w + " " + (y + top));
    await saveVector(node, filename, format);
  };
  const exportData = () => {
    const rows: Cell[][] = [["series", labelX, labelY]];
    for (const s of series)
      for (const [x, y] of s.data)
        if (Number.isFinite(x) && Number.isFinite(y))
          rows.push([s.name, logX ? 10 ** x : x, y]);
    void csv(filename, rows);
  };
  return (
    <div className="plot">
      <div className="plot-head">
        <h3>{title}</h3>
        <Row>
          <IconBtn label={tx("확대")} onClick={() => zoom(0.7)}>
            <Plus />
          </IconBtn>
          <IconBtn label={tx("축소")} onClick={() => zoom(1 / 0.7)}>
            <Minus />
          </IconBtn>
          <IconBtn label={tx("범위 복원")} onClick={() => apply(null)}>
            <Maximize />
          </IconBtn>
          {!noData && (
            <IconBtn label={tx("그래프 데이터 CSV")} onClick={exportData}>
              <Download />
            </IconBtn>
          )}
          <IconBtn label={tx("그래프 PNG")} onClick={() => save().catch(report)}>
            <ImageDown />
          </IconBtn>
          <IconBtn label={tx("그래프 SVG")} onClick={() => save("svg").catch(report)}>
            <FileChartLine />
          </IconBtn>
        </Row>
      </div>
      <div className="chart" ref={box}>
        <svg
          ref={vector}
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          height={h}
          role="img"
          aria-label={title + " " + series.map((s) => s.name).join(", ")}
          tabIndex={0}
          aria-keyshortcuts="ArrowUp ArrowRight ArrowDown ArrowLeft Home + -"
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
            const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
            const dy = e.key === "ArrowDown" ? -1 : e.key === "ArrowUp" ? 1 : 0;
            if (e.key === "+" || e.key === "=") zoom(0.8);
            else if (e.key === "-") zoom(1.25);
            else if (e.key === "Home") apply(null);
            else if (dx || dy) {
              const scale = e.shiftKey ? 0.5 : 0.1;
              const sx = dx * (x1 - x0) * scale;
              const sy = dy * (y1 - y0) * scale;
              apply({ x: [x0 + sx, x1 + sx], y: [y0 + sy, y1 + sy] });
            } else return;
            point(null);
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || drag.current || !e.isPrimary) return;
            e.preventDefault();
            e.currentTarget.focus({ preventScroll: true });
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              p: localPoint(e),
              base: shown,
              id: e.pointerId,
              d: 0,
            };
            point(null);
          }}
          onDoubleClick={() => apply(null)}
          onPointerMove={pointerMove}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            drag.current = null;
            if (d.d <= 3 && onPick) {
              const pos = un(d.p);
              if (pos[0] >= x0 && pos[0] <= x1 && pos[1] >= y0 && pos[1] <= y1)
                onPick(pos);
            }
          }}
          onPointerLeave={() => point(null)}
          onLostPointerCapture={dropDrag}
          onPointerCancel={dropDrag}
        >
          <defs>
            <clipPath id={id}>
              <rect x={l} y={t} width={W} height={H} />
            </clipPath>
          </defs>
          <g
            fill="#6d7c94"
            fontFamily="Segoe UI,Malgun Gothic,sans-serif"
            fontSize="12"
          >
            <text x={l} y={21} fontWeight="600">
              {labelY}
            </text>
            <text x={r} y={h - 6} textAnchor="end" fontWeight="600">
              {labelX}
            </text>
            {xt.map((v) => (
              <g key={v}>
                <line
                  x1={px(v)}
                  x2={px(v)}
                  y1={t}
                  y2={bot}
                  stroke={v || logX ? "#91a1ba" : "#71829e"}
                  strokeOpacity={v || logX ? 0.22 : 0.72}
                />
                <text
                  x={px(v)}
                  y={bot + 19}
                  textAnchor={px(v) > r - 16 ? "end" : "middle"}
                >
                  {label(v)}
                </text>
              </g>
            ))}
            {yt.map((v) => (
              <g key={v}>
                <line
                  y1={py(v)}
                  y2={py(v)}
                  x1={l}
                  x2={r}
                  stroke={v ? "#91a1ba" : "#71829e"}
                  strokeOpacity={v ? 0.22 : 0.72}
                />
                <text x={l - 9} y={py(v) + 4} textAnchor="end">
                  {fmt(v, 5)}
                </text>
              </g>
            ))}
            <rect
              x={l}
              y={t}
              width={W}
              height={H}
              fill="none"
              stroke="#91a1ba"
              strokeOpacity=".3"
            />
            <g clipPath={`url(#${id})`}>
              {curvePaths}
              {marks.map((m, i) => (
                <g key={i} style={onMark?{cursor:"pointer"}:undefined}
                  onPointerDown={onMark?e=>e.stopPropagation():undefined}
                  onClick={onMark?e=>{e.stopPropagation();onMark(i);}:undefined}>
                  <circle
                    cx={px(m.p[0])}
                    cy={py(m.p[1])}
                    r={m.active ? 7 : 5}
                    stroke="#fff"
                    strokeWidth="2"
                    fill={m.active ? "#e36537" : "#343979"}
                  />
                  <text x={px(m.p[0]) + 8} y={py(m.p[1]) - 9}>
                    {m.text}
                  </text>
                </g>
              ))}
            </g>
            {cursor && (
              <path
                data-cursor=""
                stroke="#71829e"
                fill="none"
                strokeDasharray="3 4"
                d={`M${cursor[0]},${t}V${bot}M${l},${cursor[1]}H${r}`}
              />
            )}
          </g>
        </svg>
        {cursor && cp && (
          <div
            className="trace mono"
            style={{
              left: cursor[0] > w * 0.55 ? l + 6 : undefined,
              right: cursor[0] <= w * 0.55 ? 20 : undefined,
              top: 8,
            }}
          >
            <div>
              {label(cp[0])} , {fmt(cp[1], 5)}
            </div>
            {nearest.slice(0, 6).map((s) => (
              <div key={s.i}>
                <i
                  style={{
                    background: s.color || palette[s.i % palette.length],
                  }}
                />
                {s.name.slice(0, 21)} {fmt(s.y)}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="legend" data-record="legend">
        {series.map((s, i) =>
          s.quiet ? null : (
            <span key={i}>
              <i
                style={{ background: s.color || palette[i % palette.length] }}
              />
              {s.name}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
