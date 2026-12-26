import type { CSSProperties } from "react";
import type { Palette } from "./roomBlueprint";
import { sprite } from "./RoomSheets";

const stains: Record<Palette, readonly string[]> = {
  rose: [
    "#3f2237",
    "#663042",
    "#a25459",
    "#da8177",
    "#ffd8ac",
    "#f7bfad",
    "#b54d6d",
    "#ffb3b0",
    "#ffdfab",
    "#c67b62",
  ],
  walnut: [
    "#351d28",
    "#53292c",
    "#854331",
    "#c67a44",
    "#ffd890",
    "#e8bd92",
    "#8d3342",
    "#f29776",
    "#ffdc8c",
    "#94503a",
  ],
  eucalyptus: [
    "#273640",
    "#374940",
    "#627657",
    "#a2ad75",
    "#f6db98",
    "#e2dcab",
    "#437e78",
    "#a7dcc3",
    "#ffdc88",
    "#b67d4d",
  ],
  marine: [
    "#1e213e",
    "#2c3759",
    "#495d7a",
    "#7994a5",
    "#ffe5b6",
    "#add2de",
    "#2f8398",
    "#92e4d6",
    "#ffd493",
    "#896660",
  ],
  honey: [
    "#482737",
    "#763829",
    "#ac5f2d",
    "#e89750",
    "#fff1bc",
    "#efc896",
    "#e9714b",
    "#ffbd80",
    "#ffe188",
    "#c78954",
  ],
  lilac: [
    "#2b2042",
    "#443163",
    "#71548d",
    "#a47eb5",
    "#ffdbc5",
    "#c2a2ca",
    "#8f65ae",
    "#efb4d0",
    "#ffdb99",
    "#886283",
  ],
};

const names = ["ink", "shade", "oak", "edge", "glint", "wall", "fabric", "silk", "gold", "plank"] as const;
export function colors(tone: Palette = "rose") {
  return Object.fromEntries(names.map((key, i) => ["--rb-" + key, stains[tone][i]])) as CSSProperties;
}
type Paint = Record<(typeof names)[number], string>;
type Point = readonly [number, number];
export type Shape = readonly Point[];

// Use the same 400-unit coordinate space for timber, artwork and the live
// opening. Align only adjoining rectangular edges to the display grid.
export class Ink {
  readonly c: Paint;
  readonly scale: number;
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    tone: Palette = "rose",
    width = 400,
  ) {
    this.c = Object.fromEntries(names.map((k, i) => [k, stains[tone][i]])) as Paint;
    this.scale = ctx.canvas.width / width;
    ctx.imageSmoothingEnabled = this.scale < 1;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  snap(x: number) {
    return Math.round(x * this.scale);
  }
  box(x: number, y: number, w: number, h: number, color: string) {
    if (w <= 0 || h <= 0) return;
    const a = this.snap(x),
      b = this.snap(y);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(a, b, Math.max(1, this.snap(x + w) - a), Math.max(1, this.snap(y + h) - b));
  }
  dot(x: number, y: number, color: string) {
    this.oval(x, y, 0.72, 0.72, color);
  }
  line(x: number, y: number, u: number, v: number, color: string, width = 0.82) {
    const { ctx, scale } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.72, width * scale);
    ctx.beginPath();
    ctx.moveTo(x * scale, y * scale);
    ctx.lineTo(u * scale, v * scale);
    ctx.stroke();
  }
  fill(points: Shape, color: string) {
    const { ctx, scale } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * scale, y * scale);
    ctx.closePath();
    ctx.fill();
  }
  oval(x: number, y: number, rx: number, ry: number, color: string) {
    const { ctx, scale } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x * scale, y * scale, rx * scale, ry * scale, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  wash(x: number, y: number, w: number, h: number, from: string, to: string, across = false) {
    const { ctx, scale } = this;
    const shade = ctx.createLinearGradient(
      x * scale,
      y * scale,
      (x + (across ? w : 0)) * scale,
      (y + (across ? 0 : h)) * scale,
    );
    shade.addColorStop(0, from);
    shade.addColorStop(1, to);
    ctx.fillStyle = shade;
    ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
  }
  halo(x: number, y: number, rx: number, ry: number, color: string) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(this.snap(x), this.snap(y));
    ctx.scale(this.snap(rx), this.snap(ry));
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, color + "90");
    light.addColorStop(0.46, color + "48");
    light.addColorStop(1, color + "00");
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  clip(x: number, y: number, w: number, h: number, body: () => void) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.snap(x), this.snap(y), this.snap(x + w) - this.snap(x), this.snap(y + h) - this.snap(y));
    ctx.clip();
    body();
    ctx.restore();
  }
  stamp(id: string, x: number, y: number, w: number, h: number) {
    const part = sprite(id);
    if (!part?.image) return;
    const a = this.snap(x),
      b = this.snap(y);
    this.ctx.drawImage(part.image, ...part.sample, a, b, this.snap(x + w) - a, this.snap(y + h) - b);
  }
  star(x: number, y: number, size: number, light = this.c.gold) {
    this.fill(
      [
        [x - size, y],
        [x - size * 0.28, y - size * 0.24],
        [x, y - size * 1.4],
        [x + size * 0.28, y - size * 0.24],
        [x + size, y],
        [x + size * 0.28, y + size * 0.24],
        [x, y + size * 1.4],
        [x - size * 0.28, y + size * 0.24],
      ],
      light,
    );
    this.dot(x, y, "#fffadfc4");
  }
  // A plank has a light-catching lip, darker underside and intermittent grain.
  timber(x: number, y: number, w: number, h: number) {
    const { ink, shade, oak, edge, glint } = this.c;
    this.box(x, y, w, h, ink);
    this.box(x + 1, y + 1, w - 2, h - 2, shade);
    this.box(x + 1, y + 1, w - 2, h - 4, oak);
    this.wash(x + 1, y + 1, w - 2, h - 2, edge + "99", shade + "5d");
    this.box(x + 2, y + 1, w - 4, 1.6, edge);
    if (h > 7) {
      for (let i = 5; i < w - 10; i += 25) {
        this.box(x + i, y + 1, Math.min(8, w - i - 1), 1, glint + "99");
        this.box(x + i - 2, y + h - 4, Math.min((i % 17) + 3, w - i), 1, shade + "ab");
      }
    }
  }
  woodBeam(x: number, y: number, a: number, b: number, h: number) {
    const { ink, shade, oak, edge, glint } = this.c;
    const band = (t: number, d: number, color: string) =>
      this.fill(
        [
          [x, y + t],
          [a, b + t],
          [a, b + t + d],
          [x, y + t + d],
        ],
        color,
      );
    band(0, h, ink);
    band(1.6, h - 3, shade);
    band(2, h - 6, oak);
    band(2, 1.5, edge);
    if (h > 10) band(h - 5, 1, glint + "6b");
    for (const n of [0.08, 0.23, 0.52, 0.81, 0.91]) {
      const u = x + (a - x) * n,
        v = y + (b - y) * n;
      this.line(u, v + 3, u + (a - x) * 0.05, v + 3 + (b - y) * 0.05, glint + "66");
      this.dot(u, v + h * 0.5, ink);
    }
  }
}
