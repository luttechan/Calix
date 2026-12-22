import type { StoryContent, Theme } from "./storyModel";
import { drawCover } from "./studyPhotos";

export type Pen = CanvasRenderingContext2D;
type Paint = string | CanvasGradient | CanvasPattern;
export function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
export function path(c: Pen, d: string, fill?: Paint, line?: string, width = 3) {
  const p = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke(p);
  }
}
export function disk(c: Pen, x: number, y: number, r: number, fill: Paint, ratio = 1, rotation = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, r * ratio, rotation, 0, 2 * Math.PI);
  c.fill();
}
export function box(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: Paint,
  line?: string,
  width = 3,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.lineWidth = width;
    c.strokeStyle = line;
    c.stroke();
  }
}
export function at(c: Pen, x: number, y: number, size: number, angle: number, art: () => void) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  art();
  c.restore();
}
export function gradient(c: Pen, h: number, colors: string[], x = 0) {
  const g = c.createLinearGradient(0, 0, x, h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
export function shine(c: Pen, x: number, y: number, r: number, fill = "#fff", angle = 0) {
  at(c, x, y, r / 25, angle, () =>
    path(c, "M 0 -32 Q 4 -3 24 0 Q 4 4 0 31 Q -4 4 -24 0 Q -4 -3 0 -32", fill),
  );
}

let fibers: HTMLCanvasElement | undefined;
function grain(c: Pen, amount: number) {
  if (!fibers) {
    const rand = seeded(11996);
    fibers = document.createElement("canvas");
    fibers.width = 266;
    fibers.height = 266;
    const sub = fibers.getContext("2d")!;
    const pixels = sub.createImageData(266, 266);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = rand() > 0.5 ? 255 : 0;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
      pixels.data[i + 3] = Math.floor(rand() * 255);
    }
    sub.putImageData(pixels, 0, 0);
  }
  c.save();
  c.globalAlpha = amount;
  c.fillStyle = c.createPattern(fibers, "repeat")!;
  c.fillRect(0, 0, 1080, c.canvas.height);
  c.restore();
}
function bloom(
  c: Pen,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  opacity: number,
  angle = 0,
) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.24, color + "dc");
  g.addColorStop(0.65, color + "59");
  g.addColorStop(1, color + "00");
  c.globalAlpha = opacity;
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function ground(c: Pen, a: Theme, h: number) {
  c.fillStyle = a.paper;
  c.fillRect(0, 0, 1080, h);
  if (a.style === "aura") {
    bloom(c, 955, h * 0.23, 654, h * 0.38, a.sky, 0.88, -0.57);
    bloom(c, 642, h * 0.06, 612, h * 0.17, a.flare, 0.77, 0.37);
    bloom(c, -170, h * 0.72, 704, h * 0.32, a.sky, 0.55, 0.8);
    bloom(c, 670, h * 1.09, 1036, h * 0.27, a.flare, 0.9, -0.5);
  } else if (a.style === "air") {
    c.fillStyle = gradient(c, h, [a.sky, a.paper, a.paper, a.sky], 350);
    c.fillRect(0, 0, 1080, h);
    bloom(c, 1061, h * 0.34, 600, h * 0.5, a.flare, 0.64, -0.29);
    bloom(c, -130, h * 0.69, 606, h * 0.24, a.light, 0.44, 0.73);
  } else {
    c.fillStyle = gradient(c, h, [a.flare, a.paper, a.paper, a.sky], -480);
    c.fillRect(0, 0, 1080, h);
    bloom(c, 1014, h * 0.12, 784, h * 0.26, a.sky, 0.8, -0.45);
  }
}
// Reserve the name, graph, calendar grid and wordmark. Sizes are in export pixels.
function accents(h: number, count: number, rng: () => number) {
  const [top, bottom] = h === 1920 ? [225, 268] : h === 1350 ? [42, 45] : [22, 18];
  const points: { x: number; y: number }[] = [];
  for (let n = 0; n < 500 && points.length < count; n++) {
    const x = 12 + rng() * 1056;
    const y = 8 + rng() * (h - 16);
    const side = x < 40 || x > 1030;
    const footer = (x < 345 || x > 735) && y > h - bottom - 56;
    if (!side && !footer && y > top && y < h - bottom) continue;
    if (points.some((p) => Math.hypot(p.x - x, p.y - y) < 49)) continue;
    points.push({ x, y });
  }
  return points;
}

export function backdrop(c: Pen, s: StoryContent) {
  const h = c.canvas.height,
    a = s.theme;
  const rng = seeded(2027);
  ground(c, a, h);
  if (s.photo) {
    const extra = Math.ceil(s.blur * 2.5);
    const off = document.createElement("canvas");
    off.width = 1080 + 2 * extra;
    off.height = h + 2 * extra;
    const p = off.getContext("2d")!;
    drawCover(p, s.photo, 0, 0, off.width, off.height, s.x / 100, s.y / 100, s.zoom);
    c.save();
    c.filter =
      "blur(" +
      s.blur +
      "px) " +
      (s.effect === "mono" || a.id === "vinyl"
        ? "grayscale(1)"
        : s.effect === "glow"
          ? "brightness(1.1) saturate(.83)"
          : s.effect === "film"
            ? "sepia(.28) contrast(1.08)"
            : "");
    c.drawImage(off, -extra, -extra);
    c.restore();
    const base = a.paper;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, base + "33");
    g.addColorStop(0.32, base + "11");
    g.addColorStop(0.51, base + "99");
    g.addColorStop(0.62, base + "cb");
    g.addColorStop(1, base + "fa");
    c.fillStyle = g;
    c.fillRect(0, 0, 1080, h);
    bloom(c, 90, h * 0.24, 904, h * 0.34, base, 0.79);
    bloom(c, 890, h * 0.136, 396, h * 0.079, base, 0.72);
    bloom(c, 890, h * 0.357, 286, h * 0.102, base, 0.58);
    if (s.card.kind === "calendar") bloom(c, 644, h * 0.37, 789, h * 0.3, base, 0.48);
    c.save();
    c.globalAlpha = s.tint / 100;
    c.fillStyle = base;
    c.fillRect(0, 0, 1080, h);
    c.restore();
  } else if (s.effect === "mono") {
    c.save();
    c.filter = "grayscale(1)";
    c.drawImage(c.canvas, 0, 0);
    c.restore();
  }
  if (s.effect === "glow") {
    bloom(c, 516, h * 0.18, 600, h * 0.45, "#ffdbed", 0.27);
    bloom(c, 736, h * 0.88, 600, h * 0.25, "#ffe9c5", 0.23);
  } else if (s.effect === "film") {
    c.fillStyle = gradient(c, h, ["#fd70372f", "#ffda9808", "#3213222a"]);
    c.fillRect(0, 0, 1080, h);
  } else if (s.effect === "sparkle") {
    for (const [i, { x, y }] of accents(h, h === 1920 ? 34 : 19, rng).entries())
      shine(c, x, y, 3 + rng() * 10, i % 4 ? "#fffdf2" : "#ffe48c", rng() * 0.5 - 0.25);
  } else if (s.effect === "sakura") {
    for (const [i, { x, y }] of accents(h, h === 1920 ? 24 : 13, rng).entries()) {
      c.save();
      c.globalAlpha = 0.38 + rng() * 0.46;
      at(c, x, y, 0.24 + rng() * 0.42, rng() * 6, () =>
        path(c, "M0 25 Q-22 0 -7 -18 L0 -13 L5 -18 Q22 -10 0 25", i % 2 ? "#ffafcc" : "#fff0f5"),
      );
      c.restore();
    }
  }
  grain(c, s.effect === "film" ? 0.09 : s.photo ? 0.01 : a.id === "vinyl" ? 0.043 : 0.023);
}
