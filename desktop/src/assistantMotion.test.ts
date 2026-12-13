import { expect, test } from "vitest";
import { cheekFrame, choreography, idleSequence, RETURN_STEP, spriteCell } from "./assistantMotion";

test.each(["clone", "gana"])("%s reaches every illustrated cel once all gestures have played", name => {
  const clone = name === "clone";
  const { loop, delays } = idleSequence(clone);
  expect(loop.length).toBe(delays.length);
  expect(delays.every(ms => ms > 0)).toBe(true);
  const sheets = [new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>()];
  function see(index: number, cheek?: number) {
    const { sheet, cell, flip } = spriteCell(index, cheek, true);
    expect(flip).toBe(false);
    sheets[sheet].add(cell);
  }
  loop.forEach(index => see(index));
  for (const action of ["walk", "greet", "water", "pet", "cheek", "feed", "gift"] as const) {
    const variants = action === "feed" ? 4 : action === "gift" ? 3 : 1;
    for (let variant = 0; variant < variants; variant++) {
      const { beats, keyCell } = choreography({ action, variant }, clone);
      expect(beats.some(beat => beat.cell === keyCell)).toBe(true);
      expect(beats.every(beat => beat.ms > 0)).toBe(true);
      beats.forEach(beat => see(beat.cell));
    }
  }
  for (const side of [-1, 1] as const) {
    for (const pixels of [2, 6, 10]) see(0, cheekFrame({ side, phase: "grab", pixels }));
    for (const deep of [true, false]) see(0, cheekFrame({ side, phase: "press", deep }));
    see(0, cheekFrame({ side, phase: "upset", pixels: 0 }));
  }
  sheets.forEach((cells, i) => {
    const expected = Array.from({ length: i === 0 ? 20 : 16 }, (_, n) => n);
    expect([...cells].sort((a, b) => a - b)).toEqual(expected);
  });
});

test("each snack reaches the fruit on its own handoff cel at 900 ms", () => {
  for (const clone of [true, false]) {
    for (let variant = 0; variant < 4; variant++) {
      const { beats, keyCell } = choreography({ action: "feed", variant }, clone);
      const i = beats.findIndex(beat => beat.cell === keyCell);
      expect(keyCell).toBe(35 + 4 * variant);
      expect(beats[i].approach).toBe(1);
      expect(beats.slice(0, i).reduce((sum, beat) => sum + beat.ms, 0)).toBe(900);
      expect(beats.slice(i + 1).map(beat => beat.cell)).toEqual([60, 61, 62, 63]);
    }
  }
});

test("the return walk uses the fifth row, or a mirrored step on older packs", () => {
  for (let i = 0; i < 4; i++) {
    expect(spriteCell(RETURN_STEP + i, undefined, true)).toEqual({ sheet: 0, cell: 16 + i, flip: false });
    expect(spriteCell(RETURN_STEP + i, undefined, false)).toEqual({ sheet: 0, cell: 4 + i, flip: true });
  }
});

test("the cheek pressed by the player matches the side of each drawing", () => {
  expect(cheekFrame({ phase: "grab", side: -1, pixels: 10 })).toBe(6);
  expect(cheekFrame({ phase: "grab", side: 1, pixels: 10 })).toBe(2);
  expect(cheekFrame({ phase: "press", side: -1, deep: true })).toBe(9);
  expect(cheekFrame({ phase: "press", side: 1, deep: true })).toBe(11);
});
