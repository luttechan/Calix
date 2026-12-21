import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { performanceMode } from "./performanceMode";
import { Ink, colors } from "./RoomInk";
import { decor, riser } from "./RoomFixtures";
import { ceiling, lowerRoom } from "./RoomShell";
import { Vista, panes, opening, sunshine } from "./RoomWindows";
import { sheetsFor, sprite, useSheets } from "./RoomSheets";
import { roomGeometry, type Palette, type Plan } from "./roomBlueprint";
import { material } from "./RoomMaterials";
import "./room-structure.css";

interface RoomProps {
  plan: Plan;
  paper?: string;
  wallpaper?: string;
  surface?: string;
  view: ReactNode;
  place?: string;
}

function paint(pen: Ink, p: Plan, layer: "front" | "back", paper = false, surface = false) {
  const g = roomGeometry(p);
  if (layer === "back") {
    lowerRoom(pen, p, g, paper, surface);
    if (p.platform) riser(pen, p.platform, g.left, g.floor, g.span, p.reverse);
    if (p.window) sunshine(pen, g);
  } else {
    if (p.window) opening(pen, p, g);
    if (p.ceiling) ceiling(pen, p.ceiling);
    decor(pen, p, g);
  }
}

export function RoomConstruction({ plan, wallpaper, paper, surface, view, place }: RoomProps) {
  const g = roomGeometry(plan);
  const front = useRef<HTMLCanvasElement>(null),
    back = useRef<HTMLCanvasElement>(null);
  const ready = useSheets(sheetsFor(plan));
  const custom = !!paper || !!(wallpaper && wallpaper !== "original");
  // Updates to the clock and to the actors do not repaint static scenery.
  const fingerprint = JSON.stringify(plan);
  useLayoutEffect(() => {
    if (!ready) return;
    const p: Plan = JSON.parse(fingerprint);
    const ground = back.current,
      trim = front.current;
    if (!ground || !trim) return;
    // Render the source prints at display resolution. A fixed tiny buffer loses
    // the drapery, grain and highlights on large windows and HiDPI displays.
    const render = (force = false) => {
      const pixels = ground.clientWidth * Math.max(1, window.devicePixelRatio);
      const mode = performanceMode();
      const limit = mode === "low" ? 720 : mode === "balanced" ? 1080 : 1440;
      const width = Math.min(limit, Math.max(320, Math.ceil(pixels / 8) * 8));
      if (!force && ground.width === width) return;
      for (const canvas of [ground, trim]) {
        if (canvas.width !== width) {
          canvas.width = width;
          canvas.height = (width * 3) / 4;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) paint(new Ink(ctx, p.palette), p, canvas === ground ? "back" : "front", custom, !!surface);
      }
    };
    render(true);
    const resize = () => render();
    const observer = new ResizeObserver(resize);
    observer.observe(ground);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [fingerprint, ready, custom, surface]);
  return (
    <div
      className="rb-shell"
      data-ready={ready}
      aria-hidden="true"
      style={{ ...colors(plan.palette), "--rb-horizon": g.floor / 3 + "%" } as CSSProperties}
    >
      {custom &&
        (paper ? (
          <div className="home-wallpaper custom-paper" data-piece={paper} style={material(paper)} />
        ) : (
          <div className="home-wallpaper" />
        ))}
      {surface && (
        <div className="rb-tiles">
          <div data-piece={surface} style={material(surface)} />
        </div>
      )}
      <canvas ref={back} className="rb-layer" />
      {plan.window && <Vista plan={plan} view={view} place={place} g={g} />}
      <canvas ref={front} className="rb-layer" />
      <div className="rb-grain" />
    </div>
  );
}

function sketch(pen: Ink, id: string) {
  const part = sprite(id);
  if (part) {
    const [, , w, h] = part.rect;
    if (id.startsWith("ceiling-") || id.startsWith("panel-")) {
      // Large enough to see individual ornaments in the parts drawer.
      const wide = 183,
        high = (wide * h) / w;
      pen.stamp(id, (100 - wide) / 2, (75 - high) / 2, wide, high);
      return;
    }
    const ratio = Math.min(95 / w, 67 / h);
    const wide = w * ratio,
      high = h * ratio;
    pen.stamp(id, (100 - wide) / 2, (75 - high) / 2, wide, high);
  }
}
export const ComponentArt = memo(function ComponentArt({
  id,
  tone,
  kit,
}: {
  id: string;
  tone?: Palette;
  kit?: Plan;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const part = sprite(id);
  const house = id.startsWith("plan-");
  const sample =
    kit ??
    (house ? { plan: id, window: "window-arch", panel: "panel-bead", column: "column-oak" } : undefined);
  const ready = useSheets(part ? [part.url] : sheetsFor(sample));
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !ready) return;
    const pen = new Ink(ctx, tone, house ? 400 : 100);
    if (house) {
      const room = kit ?? { plan: id, window: "window-arch", panel: "panel-bead", column: "column-oak" };
      paint(pen, room, "back");
      const g = roomGeometry(room);
      if (room.window) {
        pen.fill(panes(room.window, g), "#8dd8e1");
        if (room.window !== "window-dormer") pen.oval(g.x + 13, g.cy - 10, 8, 8, "#ffebca");
      }
      paint(pen, room, "front");
    } else sketch(pen, id);
  }, [house, id, kit, tone, ready]);
  return (
    <span className="rb-motif" style={colors(tone)} aria-hidden="true">
      <canvas ref={ref} data-house={house} width={house ? 232 : 176} height={house ? 174 : 132} />
    </span>
  );
});

// The table follows the room stain. A separate moveable prop sits on its
// top edge, so it still moves with every existing desk-slot item.
export const CottageSprite = memo(function CottageSprite({ id, flat }: { id: string; flat?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const part = sprite(id);
  const ready = useSheets(part ? [part.url] : []);
  const desk = id.startsWith("desk-");
  const w = desk ? 58 : flat ? 104 : 48,
    h = desk ? 25 : flat ? 43 : 48;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ready || !ctx) return;
    const shape = sprite(id);
    if (!shape) return;
    const pen = new Ink(ctx, undefined, w);
    if (desk || flat) pen.stamp(id, 0, 0, w, h);
    else {
      const [, , wide, high] = shape.rect;
      const r = Math.min((w - 3) / wide, (h - 3) / high);
      const a = Math.round(wide * r),
        b = Math.round(high * r);
      pen.stamp(id, (w - a) / 2, h - b - 1, a, b);
    }
  }, [ready, id, w, h, desk, flat]);
  return (
    <canvas
      ref={ref}
      className={desk ? "rb-desk-art" : "home-item-sprite rb-furniture"}
      aria-hidden="true"
      width={w * 3}
      height={h * 3}
    />
  );
});
