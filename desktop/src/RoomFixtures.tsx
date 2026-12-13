import type { Ink } from "./RoomInk";
import { sprite } from "./RoomSheets";
import { roomGeometry, type BuildingSlot, type Geometry, type Plan } from "./roomBlueprint";
import { curtainBox } from "./RoomWindows";

function platformBox(id: string, x: number, y: number, w: number) {
  const frame = sprite(id);
  if (!frame) return;
  const [, , width, height] = frame.rect;
  const wide = Math.min(w - 8, 255);
  const high = (wide * height) / width;
  const base = y + Math.min(22, high * 0.52);
  const start = x + (w - wide) / 2;
  return { start, wide, base, high };
}
export function riser(pen: Ink, id: string, x: number, y: number, w: number, flip = false) {
  const b = platformBox(id, x, y, w);
  if (!b) return;
  const { start, wide, base, high } = b;
  const ctx = pen.ctx;
  ctx.save();
  if (flip) {
    ctx.translate(pen.snap(x * 2 + w), 0);
    ctx.scale(-1, 1);
  }
  pen.oval(x + w / 2, base - 1, wide * 0.51, 5, pen.c.ink + "52");
  pen.stamp(id, start, base - high, wide, high);
  ctx.restore();
}
function lampBox(p: Plan, g: Geometry) {
  const rect = p.lamp && sprite(p.lamp)?.rect;
  if (!rect) return;
  const { lampX: x, lampY: y } = g;
  const h = Math.min(48, y + 10),
    w = (h * rect[2]) / rect[3];
  const head = y - h * 0.7;
  const hook = p.lamp === "lamp-comet" ? x - w * 0.11 : x;
  return { x, y, h, w, head, hook };
}
function screenBox(p: Plan, g: Geometry) {
  const rect = p.screen && sprite(p.screen)?.rect;
  if (!rect) return;
  const w = p.screen === "screen-harp" ? 65 : 84;
  return { x: g.screenX, y: g.screenY, w, h: (w * rect[3]) / rect[2] };
}

export function decor(pen: Ink, p: Plan, g: Geometry) {
  const { ink, gold } = pen.c;
  const lamp = lampBox(p, g);
  if (lamp && p.lamp) {
    const { x, y, w, h, head, hook } = lamp;
    pen.box(hook - 1, 0, 2, head + 3, ink);
    for (let j = 4; j < head; j += 6) pen.dot(hook, j, gold);
    pen.box(hook - 5, 0, 10, 4, ink);
    pen.box(hook - 3, 2, 6, 1, gold);
    pen.halo(x, y, 46, 53, "#ffde83");
    pen.stamp(p.lamp, x - w / 2, head, w, h);
  }
  const screen = screenBox(p, g);
  if (screen && p.screen) {
    const { x, y, w, h } = screen;
    pen.oval(x, y + 1, w * 0.53, 5, ink + "90");
    pen.stamp(p.screen, x - w / 2, y - h, w, h);
  }
}

// Pick from the front of the scene towards the back, using the same bounds
// as the renderer. The opening within the drapes selects the window itself.
export function roomSlotAt(p: Plan, x: number, y: number): BuildingSlot {
  const g = roomGeometry(p);
  const screen = screenBox(p, g);
  if (screen && Math.abs(x - screen.x) <= screen.w / 2 && y >= screen.y - screen.h && y <= screen.y)
    return "screen";
  const lamp = lampBox(p, g);
  if (
    lamp &&
    ((Math.abs(x - lamp.x) <= lamp.w / 2 && y >= lamp.head && y <= lamp.head + lamp.h) ||
      (y < lamp.head && Math.abs(x - lamp.hook) <= 5))
  )
    return "lamp";
  if (y < 15) return "ceiling";
  const curtain = curtainBox(p, g);
  if (curtain) {
    const dx = Math.abs(x - g.x),
      dy = y - curtain.top;
    if (
      dx <= curtain.width * 0.5 &&
      dy >= 0 &&
      dy < curtain.height &&
      (curtain.short || dy < curtain.height * 0.27 || dx >= curtain.width * 0.28)
    )
      return "curtain";
  }
  if (p.window && Math.abs(x - g.x) <= g.windowWidth / 2 && Math.abs(y - g.cy) <= g.windowHeight / 2)
    return "window";
  const platform = p.platform && platformBox(p.platform, g.left, g.floor, g.span);
  if (
    platform &&
    x > platform.start &&
    x < platform.start + platform.wide &&
    y > platform.base - platform.high &&
    y < platform.base
  )
    return "platform";
  if (y < g.floor + 6) {
    if (Math.min(Math.abs(x - g.left), Math.abs(x - g.right)) < (p.column ? 11 : 5)) return "column";
    if (x < g.left) return "left";
    if (x > g.right) return "right";
    if (y > g.floor - (p.panel ? 42 : 11)) return "panel";
  }
  return "plan";
}
