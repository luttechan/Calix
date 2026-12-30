import { describe, expect, it } from "vitest";
import { advance, aim, newGaze } from "./gaze";

const rect = { left: 400, top: 220, width: 152, height: 192 };

describe.each(["clone", "gana", "lisette"] as const)("%s cursor response", actor => {
  it("centres between the eyes and respects the face position on resize", () => {
    const face = { x: 476, y: 220 + ({ clone: 158, gana: 160, lisette: 173 }[actor] / 2) };
    const target = aim(actor, rect, face);
    expect(Math.hypot(target.x, target.y)).toBe(0);
    const first = aim(actor, rect, { x: 545, y: 335 });
    const second = aim(actor, { left: 800, top: 440, width: 304, height: 384 }, { x: 1090, y: 670 });
    expect(first.x).toBeCloseTo(second.x, 5);
    expect(first.y).toBeCloseTo(second.y, 5);
    expect(aim(actor, { ...rect, width: 0 }, face)).toEqual({ x: 0, y: 0 });
  });

  it("limits opposite and diagonal looks without flipping the artwork", () => {
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const target = aim(actor, rect, { x: x * 25000, y: y * 25000 });
      expect(Math.sign(target.x)).toBe(x);
      expect(Math.sign(target.y)).toBe(y);
      expect(Math.hypot(target.x, target.y)).toBeLessThanOrEqual(1.181);
    }
  });

  it("moves eyes before the head and stops painting at rest", () => {
    const gaze = newGaze();
    const goal = { x: -.9, y: .53 };
    expect(advance(gaze, actor, goal, 16, 0)).toBe(true);
    expect(gaze.headX).toBe(0);
    expect(gaze.eyesX).toBeLessThan(0);
    advance(gaze, actor, goal, 16, 16);
    expect(gaze.headY).toBeLessThan(gaze.eyesY);
    for (let i = 0; i < 80; i++) advance(gaze, actor, goal, 16, 16);
    expect(advance(gaze, actor, goal, 16, 16)).toBe(false);
    expect(gaze).toEqual({ eyesX: goal.x, eyesY: goal.y, headX: goal.x, headY: goal.y });
    const rest = { x: 0, y: 0 };
    for (let i = 0; i < 80; i++) advance(gaze, actor, rest, 16, 16);
    expect(gaze).toEqual(newGaze());
  });

  it("settles at the same speed on different refresh rates", () => {
    function step(period: number) {
      const gaze = newGaze();
      for (let elapsed = 0; elapsed < 160; elapsed += period)
        advance(gaze, actor, { x: 1, y: -.9 }, period, period);
      return gaze;
    }
    const fast = step(8), low = step(32);
    for (const key of ["eyesX", "eyesY", "headX", "headY"] as const)
      expect(fast[key]).toBeCloseTo(low[key], 6);
  });
});
