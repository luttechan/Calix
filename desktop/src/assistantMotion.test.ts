import { expect, test } from "vitest";
import { cheekFrame, choreography, idleSequence, quietPose, RETURN_STEP, spriteCell } from "./assistantMotion";

test.each(["clone", "gana", "lisette"])("%s reaches every illustrated cel once all gestures have played", name => {
  const clone = name === "clone";
  const { loop, delays } = idleSequence(clone);
  expect(loop.length).toBe(delays.length);
  expect(delays.every(ms => ms > 0)).toBe(true);
  const sheets = Array.from({length:6},()=>new Set<number>());
  function see(index: number, cheek?: number) {
    const { sheet, cell } = spriteCell(index, cheek, name as "clone" | "gana" | "lisette");
    sheets[sheet].add(cell);
  }
  loop.forEach(index => see(index));
  for (const action of ["walk", "greet", "water", "pet", "cheek", "feed", "gift"] as const) {
    const variants = action === "feed" ? 4 : action === "gift" ? 3 : 1;
    for (let variant = 0; variant < variants; variant++) {
      const { beats, keyCell } = choreography({ action, variant }, clone, name === "lisette");
      expect(beats.some(beat => beat.cell === keyCell)).toBe(true);
      expect(beats.every(beat => beat.ms > 0)).toBe(true);
      beats.forEach(beat => see(beat.cell));
    }
  }
  for (const side of [-1, 1] as const) {
    for (const pixels of [2, 6, 10]) see(0, cheekFrame({ side, phase: "grab", pixels }));
    for (const deep of [true, false]) see(0, cheekFrame({ side, phase: "press", deep }));
    for (const phase of ["recoil", "upset", "recover", "rest", "tapEnd"] as const) {
      see(0, cheekFrame({ side, phase, pixels: 0 }));
    }
  }
  sheets.forEach((cells, sheet) => {
    const expected = Array.from({ length: sheet >= 4 ? 8 : 16 }, (_, n) => n);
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
      expect(beats[i + 1]).toMatchObject({ cell: 0, approach: 1 });
      expect(beats.slice(i + 2).map(beat => beat.cell)).toEqual([60, 61, 62, 63]);
    }
  }
});

test("the walk plants both feet when turning or reducing motion", () => {
  const { beats, keyCell } = choreography({ action: "walk" }, true);
  expect(beats.slice(8, 11).map(b => b.cell)).toEqual([4, 0, RETURN_STEP]);
  expect(beats.reduce((total, b) => total + b.ms, 0)).toBe(2400);
  expect(quietPose("walk", keyCell).cell).toBe(19);
  expect(quietPose("feed", 39).cell).toBe(39);
});

test("the return walk and happy hop use independent, hand-drawn cels", () => {
  for (let i = 0; i < 8; i++) {
    expect(spriteCell(RETURN_STEP + i)).toEqual({ sheet: 4, cell: i });
  }
});

test("the cheek pressed by the player matches the side of each drawing", () => {
  expect(cheekFrame({ phase: "grab", side: -1, pixels: 10 })).toBe(6);
  expect(cheekFrame({ phase: "grab", side: 1, pixels: 10 })).toBe(2);
  expect(cheekFrame({ phase: "press", side: -1, deep: true })).toBe(9);
  expect(cheekFrame({ phase: "press", side: 1, deep: true })).toBe(11);
});

test.each(["clone", "lisette", "gana"] as const)("%s never reuses a cheek drawing for another stage or side", actor => {
  const drawn = new Set<string>();
  for (let c = 0; c < 24; c++) {
    const { sheet, cell } = spriteCell(0, c, actor);
    expect(sheet === 3 || sheet === 5).toBe(true);
    drawn.add(`${sheet}/${cell}`);
  }
  expect(drawn.size).toBe(24);
});
