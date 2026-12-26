import { describe, expect, it } from "vitest";
import {
  adjusted,
  adjustment,
  buildingParts,
  kits,
  partName,
  roomGeometry,
  samePlan,
  setPart,
  type Dimension,
  type Plan,
} from "./roomBlueprint";

describe("room construction", () => {
  it("has 120 named parts with three complete starter layouts", () => {
    const ids = Object.values(buildingParts).flat();
    expect(new Set(ids).size).toBe(120);
    for (const id of ids) expect(partName(id)).not.toEqual(id);
    const initial = new Set<string>(Object.values(buildingParts).flatMap((values) => values.slice(0, 3)));
    for (const kit of kits)
      for (const id of Object.values(kit)) {
        if (typeof id === "string" && id.includes("-")) expect(initial.has(id)).toBe(true);
      }
  });
  it("limits openings to the usable wall at both extremes for all plans", () => {
    let checked = 0;
    for (const plan of buildingParts.plan)
      for (const window of buildingParts.window)
        for (const width of [-18, 18])
          for (const shift of [-16, 16])
            for (const depth of [-14, 14])
              for (const wx of [-100, 100])
                for (const wy of [-100, 100])
                  for (const zoom of [-25, 30])
                    for (const platform of [undefined, "platform-stair"]) {
                      const p = { plan, window, width, shift, depth, wx, wy, zoom, platform };
                      const g = roomGeometry(p);
                      if (
                        g.x - g.windowWidth / 2 < g.left + 15 ||
                        g.x + g.windowWidth / 2 > g.right - 15 ||
                        g.cy - g.windowHeight / 2 < g.top + 14 ||
                        g.cy + g.windowHeight / 2 > g.floor - (platform ? 33 : 22) ||
                        g.left < 32 ||
                        g.right > 368 ||
                        g.windowWidth < 44 ||
                        g.floor > 227
                      )
                        throw Error(JSON.stringify(p));
                      checked++;
                    }
    expect(checked).toBe(18432);
  });
  it("leaves room to move and resize every window in the shallowest rooms", () => {
    for (const plan of buildingParts.plan)
      for (const window of buildingParts.window) {
        const frame = {
          plan,
          window,
          depth: -14,
          width: -18,
          platform: "platform-stair",
          ceiling: "ceiling-reeds",
        };
        const [small, normal, large] = [-25, 0, 30].map((zoom) => roomGeometry({ ...frame, zoom }));
        expect(small.windowWidth).toBeLessThan(normal.windowWidth);
        expect(normal.windowWidth).toBeLessThan(large.windowWidth);
        expect(large.driftY).toBeGreaterThanOrEqual(4);
        expect(large.driftX).toBeGreaterThanOrEqual(4);
      }
  });
  it("clears the mirror setting for centered platforms without changing an independent frame", () => {
    const base = { ...kits[0], frame: "study", platform: "platform-pier", reverse: true };
    expect(setPart(base, "platform", "platform-reading").reverse).toBe(true);
    const swapped = setPart(base, "platform", "platform-stair");
    expect(swapped.reverse).toBeUndefined();
    expect(swapped.frame).toBe("study");
    expect(base.reverse).toBe(true);
  });
  it("keeps new screens to the side without moving a screen the player already placed", () => {
    const empty = setPart(kits[0], "screen");
    const initial = setPart(empty, "screen", "screen-folding");
    expect(roomGeometry(initial).screenX).toBeLessThan(120);
    expect(setPart(initial, "screen", "screen-slats").sx).toEqual(initial.sx);
    const centered = adjusted(initial, "sx", 0);
    expect(roomGeometry(setPart(centered, "screen", "screen-fish")).screenX).toBe(200);
    expect(setPart(centered, "screen")).toEqual(empty);
  });
  it("only changes the chosen pieces and clears dependent controls", () => {
    const room = { ...kits[0], wx: 33, wy: -36, zoom: 24 };
    const next = setPart(room, "window");
    expect(next.window).toBeUndefined();
    expect(next.curtain).toBeUndefined();
    expect(next.wx).toBeUndefined();
    expect(room.wx).toBe(33);
    expect(setPart(next, "curtain", "curtain-cafe")).toEqual({
      ...next,
      window: "window-arch",
      curtain: "curtain-cafe",
    });
    expect(samePlan(next, room)).toBe(false);
    expect(samePlan({ ...room }, room)).toBe(true);
    expect(samePlan(null, undefined)).toBe(true);
    expect(setPart(room, "plan")).toBe(room);
    for (const [key, limits] of Object.entries(adjustment)) {
      const update = (value: number): Plan => adjusted(room, key as Dimension, value);
      expect(update(-1000)[key as Dimension] ?? 0).toBe(limits[0]);
      expect(update(1000)[key as Dimension]).toBe(limits[1]);
    }
  });
});
