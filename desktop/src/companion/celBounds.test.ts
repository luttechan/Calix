import { expect, it } from "vitest";
import { actorFrame, nativeCel, ACTOR_WIDTH, ACTOR_HEIGHT, readRegistration, SOLE, STANDING } from "./celBounds";

import bounds from "../assets/orchard-companion-poses.json";
const sheets = readRegistration(bounds);

it.each(["clone", "lisette", "gana"] as const)("%s keeps all 80 cels and props inside the canvas", role => {
  const poses = new Set([18, 69, 70]);
  let seen = 0;
  for (const [s, [w, h, cells]] of sheets[role].entries()) {
    for (const [c, box] of cells.entries()) {
      const i = 16 * s + c;
      const frame = actorFrame(sheets, role, s, c);
      const [x, y, width, height] = frame.source;
      const surface = nativeCel(frame);
      expect([surface.left, surface.top, surface.width, surface.height].every(Number.isInteger)).toBe(true);
      expect(surface.left).toBeGreaterThanOrEqual(0);
      expect(surface.top).toBeGreaterThanOrEqual(0);
      expect(surface.left + width).toBeLessThanOrEqual(surface.width);
      expect(surface.top + height).toBeLessThanOrEqual(surface.height);
      expect(frame.width * surface.pixel).toBeCloseTo(width, 8);
      expect(frame.height * surface.pixel).toBeCloseTo(height, 8);
      expect(Math.abs(surface.dx)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(surface.dy)).toBeLessThanOrEqual(0.5);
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
  expect(seen).toBe(80);
});

it("rejects a different or truncated installation before cropping a neighbouring sprite", () => {
  expect(() => readRegistration({})).toThrow();
  const short = structuredClone(bounds);
  (short.gana[1][2] as number[][]).pop();
  expect(() => readRegistration(short)).toThrow();
  const drift = structuredClone(bounds);
  (drift.clone[0][2] as number[][])[1][4] = 1_000;
  expect(() => readRegistration(drift)).toThrow();
});
