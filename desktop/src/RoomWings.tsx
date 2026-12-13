import type { Ink } from "./RoomInk";
import { sprite } from "./RoomSheets";
import type { Geometry, Plan } from "./roomBlueprint";

function fitted(pen: Ink, id: string, x: number, width: number, floor: number, head: number) {
  const part = sprite(id);
  if (!part) return;
  const [, , w, h] = part.rect;
  const height = Math.min(floor - head + 4, (width * h) / w);
  const wide = (height * w) / h;
  const left = x + (width - wide) / 2;
  const y = floor + 2 - height;
  const { ink, shade, glint } = pen.c;
  pen.oval(x + width / 2, floor + 3, wide * 0.54, 4, ink + "a6");
  pen.box(left + 3, y + 11, wide - 2, height - 7, ink + "74");
  // Deep bays have a built-in transom. It fills the unused wall above a
  // narrow cabinet without ever stretching the original furniture.
  if (y > head + 31) {
    const top = head + 3,
      base = y - 2;
    const count = Math.max(1, Math.round((base - top) / 23));
    const high = (base - top) / count;
    pen.clip(x, top, width, base - top, () => {
      for (let i = 0; i < count; i++) {
        const span = high * 6;
        const offset = i % 2 === 0 ? (x < 180 ? 0 : span - width) : (span - width) / 2;
        pen.stamp(
          i % 2 === 1 ? "panel-drawer" : "panel-books",
          x - offset,
          top + i * high,
          span,
          high + 0.5,
        );
      }
      pen.box(x, top, width, base - top, ink + "32");
      pen.box(x, top, 1.3, base - top, ink);
      pen.box(x + width - 1.3, top, 1.3, base - top, ink);
    });
  }
  if (width > wide + 7) {
    for (const a of [x + 1, left + wide + 2]) {
      const t = Math.max(1, left - x - 3);
      pen.box(a, head, t, floor - head, shade);
      for (let i = 2; i < t; i += 6) pen.box(a + i, head, 1, floor - head, glint + "54");
    }
  }
  pen.stamp(id, left, y, wide, height);
}
export function wings(pen: Ink, p: Plan, g: Geometry) {
  const { floor, left, right, top } = g;
  const { ink, edge, shade, oak, glint } = pen.c;
  const gap = p.column ? 9 : 4;
  for (const [id, x, w] of [
    [p.left, 0, left],
    [p.right, right, 400 - right],
  ] as const) {
    const start = x === 0 ? x : x + gap,
      wide = w - gap;
    pen.box(x, 0, w, floor, shade);
    pen.box(start, 0, wide, floor, oak);
    for (let i = 2; i < wide - 3; i += 10) {
      pen.box(start + i, 0, 1, floor, shade);
      pen.box(start + i + 1, 0, 1, floor, glint + "4d");
      for (let j = 5; j < floor; j += 37) pen.box(start + i + 3, j + (i % 8), 1, 11, edge + "88");
    }
    pen.box(start, 0, wide, floor, ink + "55");
    pen.timber(x, floor - 10, w, 11);
    if (id) fitted(pen, id, start + 1, wide - 2, floor, Math.max(13, top));
    else {
      const n = Math.max(1, Math.floor(wide / 19));
      for (let i = 0; i < n; i++) {
        const l = start + 4 + (i * (wide - 6)) / n,
          r = (wide - 6) / n - 3;
        pen.box(l, top + 12, r, floor - top - 37, shade);
        pen.box(l + 2, top + 14, r - 4, floor - top - 42, oak);
        pen.box(l + 3, top + 15, 1, floor - top - 44, edge);
      }
    }
  }
  for (const x of [left, right]) {
    pen.oval(x, floor + 4, 15, 3, ink + "80");
    if (!p.column) {
      pen.box(x - 3, 0, 7, floor + 3, ink);
      pen.box(x - 2, 0, 4, floor, shade);
      pen.box(x - 2, 0, 1, floor, edge);
    } else {
      const part = sprite(p.column);
      if (!part) continue;
      // A narrow column can meet the casing without covering the next shelf.
      const height = floor + 7;
      const width = Math.min((height * part.rect[2]) / part.rect[3], 26);
      pen.box(x - width * 0.34, 0, width * 0.82, height - 1, ink + "55");
      pen.stamp(p.column, x - width / 2, 0, width, height);
    }
  }
}

export function flower(pen: Ink, x: number, y: number, pink: boolean) {
  const c = pink ? "#ef8196" : "#ffc766";
  for (let k = 0; k < 5; k++) {
    const a = (k * 2 * Math.PI) / 5,
      u = x + 2.5 * Math.sin(a),
      v = y - 2.5 * Math.cos(a);
    pen.oval(u, v, 2, 2.2, "#8a4645");
    pen.oval(u, v - 0.35, 1.6, 1.75, c);
    pen.dot(u - 0.4, v - 1, "#fff1df85");
  }
  pen.oval(x, y, 1.5, 1.5, "#ffcd61");
  pen.dot(x, y, "#fffdb1");
}
export function leaves(pen: Ink, x: number, y: number) {
  const { ctx, scale } = pen;
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(x * scale, y * scale);
    ctx.scale(dir * scale, scale);
    const blade = new Path2D();
    blade.moveTo(0.2, 0.1);
    blade.bezierCurveTo(1.5, -7, 3.2, -7.6, 8.8, -8.3);
    blade.bezierCurveTo(8, -3, 6.3, 0.4, 0.2, 0.1);
    const tone = ctx.createLinearGradient(0.5, -1, 7, -9);
    tone.addColorStop(0, "#364c30");
    tone.addColorStop(0.62, dir === 1 ? "#81a44c" : "#668a46");
    tone.addColorStop(1, "#d1da7b");
    ctx.fillStyle = tone;
    ctx.fill(blade);
    ctx.strokeStyle = "#35452d";
    ctx.lineWidth = 0.6;
    ctx.stroke(blade);
    ctx.strokeStyle = "#f4ed9099";
    ctx.beginPath();
    ctx.moveTo(1, -1);
    ctx.quadraticCurveTo(5, -4, 6, -6);
    ctx.stroke();
    ctx.restore();
  }
}

export function panels(pen: Ink, id: string, x: number, y: number, w: number) {
  const outline = sprite(id);
  if (!outline?.image) {
    pen.timber(x, y - 9, w, 10);
    return;
  }
  // Fit between the uprights. The columns cover the join at each end.
  const h = Math.max(36, Math.min(47, (w * outline.rect[3]) / outline.rect[2]));
  pen.box(x, y - h - 1, w, h, pen.c.ink + "4a");
  pen.stamp(id, x, y + 1 - h, w, h);
}
