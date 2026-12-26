import { sprite } from "./RoomSheets";
import type { Ink } from "./RoomInk";
import { flower, leaves, panels, wings } from "./RoomWings";
import type { Geometry, Plan } from "./roomBlueprint";

function hardwood(pen: Ink, y: number) {
  const { plank, ink, edge, shade, glint } = pen.c;
  pen.box(0, y, 400, 300 - y, plank);
  for (let row = 0; y < 300; row++) {
    const h = 11 + row * 2;
    const w = 76 + row * 8;
    let i = 0;
    for (let x = -(row * 47 + 17) % w; x < 400; x += w) {
      const code = (row * 37 + i * 11) % 53;
      pen.box(x, y, w, h, [edge + "48", shade + "4d", ink + "18", glint + "28", shade + "20"][code % 5]);
      pen.wash(x, y, w, h, glint + "20", shade + "2d");
      pen.box(x, y, w, 0.7, ink + "a8");
      pen.box(x, y, 0.8, h, ink + "84");
      pen.box(x + 2, y + 1, w - 3, 1, glint + "65");
      pen.box(x + 1, y + h - 2, w - 2, 1, shade + "63");
      for (let j = 0; j < 5; j++) {
        const at = x + 5 + ((code * 11 + j * 13) % (w - 33)),
          depth = y + 3 + ((code + j * 7) % (h - 5));
        const length = 4 + ((j * 5 + code) % 22);
        const color = j % 2 === 1 ? glint + "52" : shade + "52";
        pen.fill(
          [
            [at, depth + 0.35],
            [at + length * 0.5, depth],
            [at + length, depth + 0.33],
            [at + length * 0.7, depth + 0.88],
            [at + length * 0.28, depth + 0.9],
          ],
          color,
        );
        if (j === 1 || j === 3) pen.line(at + 3, depth + 1, at + 7, depth + 1, glint + "42", 0.65);
      }
      pen.dot(x + 4, y + h - 4, ink + "ab");
      if (code % 3 === 1) {
        const knot = x + 15 + (code % 41);
        pen.oval(knot, y + h * 0.47, 5, 1.5, shade + "80");
        pen.line(knot - 2, y + h * 0.47, knot + 2, y + h * 0.47, ink + "ad");
        pen.box(knot - 4, y + h * 0.47 + 2, 8, 1, glint + "59");
      }
      i++;
    }
    y += h;
  }
}

function brocade(pen: Ink, g: Geometry) {
  const { wall, ink, glint, fabric } = pen.c;
  pen.box(0, 0, 400, g.floor, wall);
  for (let i = 0; i < 400; i += 16) {
    pen.box(i, 0, 7, g.floor, glint + "33");
    pen.box(i + 8, 0, 1, g.floor, fabric + "27");
    for (let j = 0; j < g.floor; j += 30) {
      const y = j + ((i / 16) % 2 ? 14 : 0);
      for (let petal = 0; petal < 5; petal++) {
        const a = (2 * Math.PI * petal) / 5;
        pen.oval(i + 3 + 1.9 * Math.sin(a), y + 2 - 1.9 * Math.cos(a), 1.32, 1.44, fabric + "3e");
      }
      pen.dot(i + 3, y + 2, glint);
      pen.dot(i + 3, y + 8, ink + "28");
      pen.star(i + 7, y + 13, 1.45, glint + "97");
    }
  }
}

export function lowerRoom(pen: Ink, p: Plan, g: Geometry, paper: boolean, surface: boolean) {
  const { floor, left, right, span } = g;
  const { ink } = pen.c;
  if (!paper) brocade(pen, g);
  if (!surface) hardwood(pen, floor);
  pen.wash(left, 0, span, 56, ink + "88", ink + "00");
  pen.wash(left, 0, 28, floor, ink + "58", ink + "00", true);
  pen.wash(right - 28, 0, 28, floor, ink + "00", ink + "58", true);
  pen.wash(0, floor - 46, 400, 46, ink + "00", ink + "3e");
  pen.wash(0, floor, 400, 24, ink + "98", ink + "00");
  pen.wash(0, 270, 400, 30, ink + "00", ink + "39");
  pen.fill(
    [
      [0, floor],
      [left + 9, floor],
      [left - 17, floor + 22],
      [0, floor + 26],
    ],
    ink + "40",
  );
  pen.fill(
    [
      [400, floor],
      [right - 11, floor],
      [right + 15, floor + 22],
      [400, floor + 26],
    ],
    ink + "40",
  );
  if (p.panel) panels(pen, p.panel, left, floor, span);
  else pen.timber(left, floor - 9, span, 10);
  wings(pen, p, g);
  houseForm(pen, p.plan, g);
  // One cutwork bracket on each side. A wide room adds space between
  // brackets rather than stretching either the carved leaf or the inlay.
  const topY = Math.min(24, Math.max(0, g.top - 5));
  pen.stamp(p.plan, g.left + 1, topY, 46, 49);
  pen.ctx.save();
  pen.ctx.translate(pen.snap(g.right - 1), 0);
  pen.ctx.scale(-1, 1);
  pen.stamp(p.plan, 0, topY, 46, 49);
  pen.ctx.restore();
}

function starDome(pen: Ink, g: Geometry, nights: boolean) {
  const {
    ctx,
    scale,
    c: { ink, edge, glint, gold, shade },
  } = pen;
  const { left, right, span, center } = g;
  const crown = nights ? 22 : 11,
    radius = span / 2,
    spring = crown + 55;
  const roof = (x: number) => spring - 55 * Math.sqrt(Math.max(0, 1 - ((x - center) / radius) ** 2));
  ctx.save();
  ctx.scale(scale, scale);
  // A single elliptical arch keeps the reflected edge continuous across the crown.
  const arch = new Path2D();
  arch.ellipse(center, spring, radius, 55, 0, Math.PI, 2 * Math.PI);
  const glass = new Path2D(arch);
  glass.lineTo(right, -1);
  glass.lineTo(left, -1);
  glass.closePath();
  const sky = ctx.createLinearGradient(0, 0, 0, spring);
  sky.addColorStop(0, nights ? "#211d46" : "#408096");
  sky.addColorStop(0.48, nights ? "#53437d" : "#81babb");
  sky.addColorStop(1, nights ? "#9870ac" : "#ffedbd");
  ctx.fillStyle = sky;
  ctx.fill(glass);
  ctx.save();
  ctx.clip(glass);
  ctx.strokeStyle = nights ? "#e7baf350" : "#f3fff890";
  ctx.lineWidth = 0.85;
  for (const delta of [8, 10]) {
    ctx.beginPath();
    ctx.ellipse(center, spring, radius - delta, 55 + delta, 0, Math.PI, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
  for (let i = 0; i < 38; i++) {
    const x = left + ((i * 67 + 11) % (span - 5));
    const y = 2 + ((i * 17) % Math.floor(roof(x) - 4));
    if (i % 6 === 0) pen.star(x, y, 2);
    else pen.dot(x, y, glint);
  }
  for (const n of [-0.93, -0.75, -0.43, 0.43, 0.75, 0.93]) {
    const x = center + n * radius,
      start = center + n * span * 0.17;
    pen.line(start, -5, x, roof(x), shade, 4.5);
    pen.line(start, -5, x, roof(x), edge, 2.1);
    pen.line(start, -5, x, roof(x), glint, 0.65);
  }
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  for (const [width, paint] of [
    [7, ink],
    [5, shade],
    [3.3, edge],
    [1.3, gold],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = paint;
    ctx.stroke(arch);
  }
  ctx.restore();
  if (nights) {
    pen.oval(center, 14, 11, 11, ink);
    pen.oval(center, 14, 9.7, 9.7, gold);
    pen.oval(center, 14, 8, 8, "#564079");
    pen.star(center, 14, 5, glint);
  }
}

function carvedCorner(pen: Ink, origin: number, side: number, top: number, ornate: boolean) {
  const {
    ctx,
    scale,
    c: { ink, shade, oak, edge, gold, glint, silk, fabric },
  } = pen;
  const X = (x: number) => origin + x * side;
  ctx.save();
  ctx.translate(origin * scale, top * scale);
  ctx.scale(side * scale, scale);
  ctx.lineJoin = "round";
  const curve = new Path2D();
  curve.moveTo(66, 3);
  curve.bezierCurveTo(33, 7, 14, 25, 10, 65);
  const shape = new Path2D(curve);
  shape.lineTo(5, 65);
  shape.lineTo(5, 1);
  shape.lineTo(66, 1);
  shape.closePath();
  const veneer = ctx.createLinearGradient(5, 0, 33, 38);
  veneer.addColorStop(0, shade);
  veneer.addColorStop(0.45, ornate ? fabric : oak);
  veneer.addColorStop(1, shade);
  ctx.fillStyle = veneer;
  ctx.fill(shape);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke(shape);
  const border = new Path2D();
  border.moveTo(8, 49);
  border.bezierCurveTo(12, 23, 23, 11, 46, 5);
  ctx.strokeStyle = ornate ? silk : edge;
  ctx.lineWidth = 1;
  ctx.stroke(border);
  for (const [width, color] of [
    [6, ink],
    [4.4, oak],
    [2.6, edge],
    [1, gold],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(curve);
  }
  ctx.restore();
  const u = X(15),
    v = top + 12;
  pen.oval(u, v, 6.5, 6.5, ink);
  pen.oval(u, v, 5.5, 5.5, gold);
  pen.oval(u, v, 4.6, 4.6, shade);
  if (ornate) flower(pen, u, v, true);
  else pen.star(u, v, 3, glint);
  for (const [x, y] of [
    [24, 7],
    [10, 21],
    [29, 6],
    [9, 26],
  ]) {
    pen.oval(X(x), top + y, 1.1, 1.1, gold);
  }
  pen.timber(X(side > 0 ? 4 : 16), top + 62, 12, 5);
}

function houseForm(pen: Ink, id: string, g: Geometry) {
  const { ink, shade, oak, edge, glint, gold } = pen.c;
  const { left, right, span, top, floor } = g;
  const dome = ["plan-rotunda", "plan-observatory", "plan-greenhouse"].includes(id);
  if (dome) starDome(pen, g, id === "plan-observatory");
  else {
    const glass = id === "plan-atrium" || id === "plan-conservatory";
    pen.box(left, 0, span, top, glass ? "#bde0ce" : shade);
    for (let i = 1; i < 15; i++) {
      const x = left + (span * i) / 15;
      pen.line((400 * i) / 15, 0, x, top - 1, glass ? "#80abab" : ink);
      pen.line((400 * i) / 15 + 1, 0, x + 1, top - 1, glass ? "#fffedb" : oak);
    }
    pen.timber(left - 3, top - 5, span + 6, 9);
  }
  for (const side of [1, -1]) {
    const origin = side === 1 ? left : right;
    const X = (u: number) => origin + side * u;
    if (id === "plan-gable" || id === "plan-chalet") {
      // Braces are inside the posts. Never cover the fitted cupboards.
      const chalet = id === "plan-chalet";
      const w = chalet ? 92 : 72,
        h = chalet ? 86 : 60;
      pen.fill(
        [
          [X(0), 0],
          [X(w), 0],
          [X(0), h],
        ],
        shade,
      );
      for (let i = 6; i < w; i += 8) pen.box(X(i), 0, 2, h * (1 - i / w), oak);
      pen.woodBeam(X(2), h - 6, X(w + 9), -7, 13);
      if (chalet) pen.woodBeam(X(3), -4, X(42), 32, 7);
      else pen.star(X(17), top + 8, 3, gold);
    }
    if (id === "plan-atrium" || id === "plan-conservatory") {
      pen.woodBeam(X(6), top + 21, X(40), top - 6, 11);
      pen.star(X(14), top + 7, 3);
    }
    if (id === "plan-tea" && side === 1) {
      pen.box(left + 7, 0, span - 14, top - 5, glint);
      for (let i = left + 7; i < right - 7; i += 12) pen.box(i, 0, 3, top - 4, shade);
      pen.box(left, top - 13, span, 3, oak);
      pen.timber(left, top - 5, span, 10);
    }
    if (id === "plan-bay" || id === "plan-greenhouse" || id === "plan-conservatory") {
      const pos = X(side === 1 ? 11 : 36);
      const high = floor - 47 - top;
      pen.box(pos, top + 3, 25, high, ink);
      pen.wash(pos + 3, top + 6, 19, high - 6, "#92c1d2", "#fff6ce");
      for (let j = top + 13; j < floor - 57; j += 22) {
        pen.line(pos + 5, j + 11, pos + 18, j - 2, "#edf5df");
        pen.box(pos + 1, j + 14, 22, 2, shade);
        if (id === "plan-greenhouse") leaves(pen, pos + 4, j + 14);
      }
      pen.box(pos + 12, top + 5, 2, high - 5, shade);
      pen.timber(pos - 2, floor - 47, 29, 7);
      leaves(pen, pos + 15, floor - 47);
      flower(pen, pos + 10, floor - 56, true);
    }
    if (id === "plan-gallery" || id === "plan-manor")
      carvedCorner(pen, origin, side, top, id === "plan-manor");
    if (id === "plan-rotunda") {
      const x = X(6);
      pen.line(x, 41, x, 66, shade, 1.3);
      pen.oval(x, 66, 3.5, 3.5, ink);
      pen.oval(x, 66, 2.7, 2.7, gold);
      pen.dot(x - 0.5, 65, glint);
      pen.star(x, 74, 3.6, gold);
    }
  }
  if (id === "plan-loft") {
    pen.box(0, 0, left + 47, 36, ink);
    pen.stamp("panel-books", left + 47 - 229, 0, 229, 36);
    pen.timber(0, 30, left + 50, 12);
    const at = left + 14;
    for (let y = 39; y < floor + 4; y += 13) pen.timber(at, y, 21, 5);
    for (const x of [at, at + 18]) {
      pen.box(x, 30, 6, floor - 24, ink);
      pen.box(x + 1, 31, 4, floor - 27, oak);
      pen.box(x + 1, 32, 1, floor - 30, edge);
    }
  }
  if (id === "plan-chalet" || id === "plan-gallery" || id === "plan-manor") {
    for (let y = top + 6; y < floor - 44; y += 19) {
      pen.box(left + 10, y, span - 20, 1, shade + "42");
      pen.box(left + 10, y + 1, span - 20, 1, glint + "48");
    }
  }
}

export function ceiling(pen: Ink, id: string) {
  const eave = sprite(id);
  if (!eave) return;
  const large = [
    "ceiling-branches",
    "ceiling-ribbons",
    "ceiling-stars",
    "ceiling-sails",
    "ceiling-ruffles",
  ].includes(id);
  const count = large ? 2 : 3;
  const width = 400 / count;
  const height = ((width + 2) * eave.rect[3]) / eave.rect[2];
  pen.timber(0, -3, 400, 9);
  for (let i = 0; i < count; i++) pen.stamp(id, i * width - 1, -2, width + 2, height);
}
