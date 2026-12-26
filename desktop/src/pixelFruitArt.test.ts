import { describe, expect, it } from "vitest";
import { tiles } from "./pixelFruitTiles";
import { fruitGrip, fruitFace, paintPixelFruit } from "./pixelFruitArt";

type Args = Parameters<typeof paintPixelFruit> extends [unknown, ...infer T] ? T : never;
function drawing(...args: Args) {
  const surface = Array.from({ length: 40 * 32 }, () => "");
  const ctx = {
    fillStyle: "",
    clearRect() { surface.fill(""); },
    fillRect(x: number, y: number, w: number, h: number) {
      if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || x + w > 40 || y + h > 32 ||
          w < 0 || h < 0 || !/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(this.fillStyle))
        throw Error(JSON.stringify([args, x, y, w, h, this.fillStyle]));
      for (let dy = y; dy < y + h; dy++) {
        const start = dy * 40 + x;
        surface.fill(this.fillStyle, start, start + w);
      }
    },
  };
  paintPixelFruit(ctx as unknown as CanvasRenderingContext2D, ...args);
  return surface.join(",");
}

describe("orchard sprite atlas", () => {
  it("keeps each stage and the grape distinct in every view", () => {
    expect(tiles).toHaveLength(31);
    const views: Set<string>[] = [];
    tiles.forEach((_, i) => {
      const tier = i === 30 ? 0 : i;
      const grape = i === 30;
      const [cx, cy, gap] = fruitFace(tier, grape);
      expect(cx - gap).toBeGreaterThan(0);
      expect(cx + gap).toBeLessThan(40);
      expect(cy + 7).toBeLessThan(32);
      for (const side of [-1, 1] as const) {
        const grip = fruitGrip(tier, grape, side);
        expect((grip.x - cx) * side).toBeGreaterThan(0);
        expect(grip.color).toMatch(/^#[0-9a-f]{6}$/i);
      }
      const poses = [
        drawing(tier, grape, false), drawing(tier, grape, true),
        drawing(tier, grape, false, 0), drawing(tier, grape, false, 1),
        drawing(tier, grape, false, 0, false, false, true),
        drawing(tier, grape, true, 1, false, false, true),
        drawing(tier, grape, false, undefined, false, true),
        drawing(tier, grape, false, undefined, false, false, false, true, undefined, true),
        ...[-6,6].map(p=>drawing(tier, grape, false, undefined, false, false, false, false, undefined, false, p)),
      ];
      expect(new Set(poses).size).toBe(poses.length);
      poses.forEach((bitmap, j) => (views[j] ??= new Set()).add(bitmap));
    });
    expect(views.map(view => view.size)).toEqual(views.map(() => tiles.length));
  });
  it("uses the base sprite for invalid tiers", () => {
    const tomato = drawing(0, false, false);
    for (const n of [31, -1, Infinity, NaN]) expect(drawing(n, false, false)).toBe(tomato);
  });
});
