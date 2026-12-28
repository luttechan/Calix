import { expect, it } from "vitest";
import { actorFrame, ACTOR_WIDTH, ACTOR_HEIGHT, sheets, SOLE, STANDING } from "./celBounds";

it.each(["clone", "lisette", "gana"] as const)("%s keeps all 72 cels and props inside the canvas", role => {
  const poses = new Set([18, 43, 47, 69, 70]);
  let seen = 0;
  for (const [s, [w, h, cells]] of sheets[role].entries()) {
    for (const [c, box] of cells.entries()) {
      const i = 8 * s + c;
      const frame = actorFrame(role, s, c);
      const [x, y, width, height] = frame.source;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(w);
      expect(y + height).toBeLessThanOrEqual(h);
      expect(frame.left).toBeGreaterThanOrEqual(0);
      expect(frame.top).toBeGreaterThanOrEqual(0);
      expect(frame.left + frame.width).toBeLessThanOrEqual(ACTOR_WIDTH);
      expect(frame.top + frame.height).toBeLessThanOrEqual(ACTOR_HEIGHT);
      expect(frame.width / frame.height).toBeCloseTo(width / height, 9);
      expect(frame.top + (box[5] + 1) * frame.scale).toBeCloseTo(SOLE - (i === 70 ? 10 : 0), 8);
      if (!poses.has(i)) expect(frame.top + 3 * frame.scale).toBeCloseTo(SOLE - STANDING, 8);
      if (i < 4 || (i >= 8 && i < 64)) {
        expect(frame.left + box[4] * frame.scale).toBeCloseTo(ACTOR_WIDTH / 2, 8);
      }
      seen++;
    }
  }
  expect(seen).toBe(72);
});
