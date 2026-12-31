// The texture and its registration travel together in the signed media pack.
// Use source pixels for cropping and a shared ground line in logical units.
type Bounds = readonly [x: number, y: number, width: number, height: number, pivotX: number, lastRow: number];
type Atlas = readonly [width: number, height: number, bounds: readonly Bounds[]];
export type Actor = "clone" | "lisette" | "gana";
type Tables = Record<Actor, Atlas[]>;
export const ACTOR_WIDTH = 76;
export const ACTOR_HEIGHT = 96;
export const SOLE = 93;
export const STANDING = 88;

// Only poses with bent knees change their height. Never fit the whole actor
// to the width of a held object, a ponytail or an outstretched arm.
const heights = { clone: [83, 85, 81], gana: [81, 85, 82], lisette: [78, 83, 82] };

export function actorFrame(tables: Tables, role: Actor, page: number, cell: number) {
  const [w, h, cells] = tables[role][page];
  const [x, y, width, height, pivotX, lastRow] = cells[cell];
  const index = 16 * page + cell;
  const poses = heights[role];
  const tall = index === 18 ? poses[0] : index === 69 ? poses[1] : index === 70 ? poses[2] : STANDING;
  const floor = lastRow + 1;
  const scale = tall / (floor - 3);
  return {
    source: [x, y, width, height] as const, sheetWidth: w, sheetHeight: h,
    left: ACTOR_WIDTH / 2 - pivotX * scale,
    top: SOLE - (index === 70 ? 10 : 0) - floor * scale,
    width: width * scale, height: height * scale, scale,
  };
}

// Keep the on-screen box and baseline fixed. Only the canvas backing store
// follows the source's pixel density, so the browser resamples exactly once.
export function nativeCel(frame: ReturnType<typeof actorFrame>) {
  const pixel = 1 / frame.scale;
  const left = Math.round(frame.left * pixel);
  const top = Math.round(frame.top * pixel);
  return {
    width: Math.round(ACTOR_WIDTH * pixel), height: Math.round(ACTOR_HEIGHT * pixel),
    left, top, pixel,
    dx: left - frame.left * pixel, dy: top - frame.top * pixel,
  };
}

export function readRegistration(value: unknown): Tables {
  const fail = () => { throw new Error("Invalid Companion frame layout"); };
  if (!value || typeof value !== "object") return fail();
  const tables = value as Tables;
  for (const role of ["clone", "gana", "lisette"] as const) {
    const entries = tables[role];
    if (!Array.isArray(entries) || entries.length !== 6) return fail();
    entries.forEach((page, s) => {
      if (!Array.isArray(page) || page.length !== 3) return fail();
      const [w, h, cells] = page;
      if (![w,h].every(v => Number.isInteger(v) && v > 0 && v <= 8192) ||
          !Array.isArray(cells) || cells.length !== (s >= 4 ? 8 : 16)) return fail();
      cells.forEach((box, c) => {
        if (!Array.isArray(box) || box.length !== 6 || !box.every(Number.isFinite)) return fail();
        const [x, y, width, height, pivotX, lastRow] = box;
        if (x < 0 || y < 0 || width < 1 || height < 1 || x + width > w || y + height > h ||
            pivotX < 0 || pivotX > width || lastRow < 4 || lastRow >= height) return fail();
        const f = actorFrame(tables, role, s, c);
        if (f.left < 0 || f.top < 0 || f.left + f.width > ACTOR_WIDTH || f.top + f.height > ACTOR_HEIGHT) return fail();
      });
    });
  }
  return tables;
}
