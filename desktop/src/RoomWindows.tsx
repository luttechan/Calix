import type { CSSProperties, ReactNode } from "react";
import { sprite } from "./RoomSheets";
import type { Ink, Shape } from "./RoomInk";
import type { Geometry, Plan } from "./roomBlueprint";

function arc(x: number, y: number, rx: number, ry: number, from: number, to: number): Shape {
  const count = Math.ceil(Math.abs(to - from) / 12);
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / count) * Math.PI) / 180;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)] as const;
  });
}

// Trace the *middle* of the rim. This keeps both the transparent outside of
// the sprite and the transparent panes usable over any location or wallpaper.
const glass: Record<string, Shape> = {
  arch: [[10, 88], ...arc(50, 42, 40, 34, 180, 360), [90, 88]],
  french: [
    [8, 13],
    [92, 13],
    [92, 88],
    [8, 88],
  ],
  moon: arc(50, 47, 46, 43.5, 0, 360),
  dormer: [
    [20, 88],
    [20, 39],
    [80, 39],
    [80, 88],
  ],
  fan: [...arc(50, 81, 42, 66, 180, 360)],
  porthole: arc(50, 44, 40, 38, 0, 360),
  clover: [
    ...arc(25, 49, 20, 20, 90, 282),
    ...arc(50, 29, 20, 21, 175, 366),
    ...arc(75, 49, 20, 20, 258, 450),
    ...arc(50, 69, 20, 18, -2, 182),
  ],
  lancet: [
    [15, 87],
    [15, 45],
    [21, 33],
    [35, 25],
    [50, 31],
    [65, 25],
    [79, 33],
    [85, 45],
    [85, 87],
  ],
  shoji: [
    [8, 15],
    [92, 15],
    [92, 87],
    [8, 87],
  ],
  rose: arc(50, 47, 45, 42, 0, 360),
  triptych: [
    [8, 87],
    [8, 41],
    ...arc(18, 40, 11, 15, 180, 348),
    ...arc(50, 33, 20, 21, 191, 348),
    ...arc(82, 40, 11, 15, 191, 360),
    [92, 87],
  ],
  panorama: [
    [6, 86],
    [6, 21],
    [26, 15],
    [74, 15],
    [94, 21],
    [94, 86],
    [76, 88],
    [24, 88],
  ],
};
export function panes(id: string | undefined, g: Geometry): Shape {
  return (glass[id?.slice(7) ?? ""] ?? glass.arch).map(
    ([x, y]) => [g.x + (g.windowWidth * (x - 50)) / 100, g.cy + (g.windowHeight * (y - 50)) / 100] as const,
  );
}
export function Vista({
  plan: p,
  g,
  view,
  place,
}: {
  plan: Plan;
  g: Geometry;
  view: ReactNode;
  place?: string;
}) {
  const hole = glass[p.window?.slice(7) ?? ""] ?? glass.arch;
  const { x, cy, windowWidth: w, windowHeight: h } = g;
  const style: CSSProperties = {
    left: (x - w / 2) / 4 + "%",
    top: (cy - h / 2) / 3 + "%",
    width: w / 4 + "%",
    height: h / 3 + "%",
    clipPath: "polygon(" + hole.map(([u, v]) => u + "% " + v + "%").join(",") + ")",
  };
  return (
    <div className="rb-outdoor" data-place={place} style={style}>
      <div style={{ width: ((Math.max(w, (h * 16) / 9) + 1) * 100) / w + "%" }}>{view}</div>
    </div>
  );
}

export function opening(pen: Ink, p: Plan, g: Geometry) {
  const { x, cy, windowWidth: w, windowHeight: h } = g;
  if (!p.window) return;
  const left = x - w / 2,
    top = cy - h / 2;
  pen.stamp(p.window, left, top, w, h);
  const curtain = curtainBox(p, g);
  if (p.curtain && curtain) pen.stamp(p.curtain, curtain.left, curtain.top, curtain.width, curtain.height);
}

export function curtainBox(p: Plan, g: Geometry) {
  if (!p.window || !p.curtain) return;
  const { x, cy, windowWidth: w, windowHeight: h } = g;
  const top = cy - h / 2;
  const rect = sprite(p.curtain)?.rect;
  if (!rect) return;
  const style = p.curtain.slice(8);
  const short = ["bamboo", "lace", "scallop", "patch", "stars", "cords"].includes(style);
  const aspect = rect[3] / rect[2];
  // Allow a long curtain to extend below the sill and sit higher on wide
  // fanlights. Never scale a bow or a tassel to the glass aspect ratio.
  const clearance = 2 * Math.min(x - g.left - 4, g.right - x - 4);
  const span = Math.min(clearance, Math.max(w + (style === "split" ? 26 : 18), short ? 0 : h / aspect));
  const head = p.ceiling ? 21 : 12;
  const end = g.floor - (p.platform ? 22 : 8);
  const wide = Math.min(span, (end - head) / aspect);
  const high = wide * aspect;
  const y = Math.max(head, Math.min(top - 7 - Math.max(0, high - h - 9) * 0.55, end - high));
  return { left: x - wide / 2, top: y, width: wide, height: high, short };
}

export function sunshine(pen: Ink, g: Geometry) {
  const { x, cy, windowHeight: h, windowWidth: w, floor } = g;
  const reach = Math.min(83, w * 0.6);
  pen.halo(x, cy, reach + 69, h * 0.68 + 56, "#fff0b2");
  pen.halo(x - 29, floor + 38, reach + 55, 36, "#ffdc88");
  const bottom = cy + h * 0.35;
  pen.fill(
    [
      [x - w * 0.33, bottom],
      [x + w * 0.33, bottom],
      [x + reach - 17, floor + 54],
      [x - reach - 56, floor + 54],
    ],
    "#fff3c11c",
  );
  for (let i = -1; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const a = x - 25 + i * reach * 0.54 - j * 10;
      const l = reach * 0.48,
        y = floor + 21 + j * 14;
      pen.fill(
        [
          [a, y],
          [a + l, y],
          [a + l - 8, y + 12],
          [a - 9, y + 12],
        ],
        "#fff3b746",
      );
    }
  for (const [u, v] of [
    [-0.73, 0.33],
    [-0.6, 0.47],
    [0.68, -0.18],
    [0.8, -0.4],
    [-0.65, -0.22],
    [0.06, 0.78],
  ]) {
    pen.star(x + u * w, cy + v * h, 1.8, "#fff8cccd");
  }
}
