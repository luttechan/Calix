export type CareAction = "water" | "feed" | "pet" | "cheek" | "walk" | "greet" | "gift";
export type CareReaction = { action: CareAction; variant?: number; revision: number };

export type CheekSide = -1 | 1;
export type CheekPose = { side: CheekSide; pixels: number; phase: "grab" | "recoil" | "upset" | "recover" }
  | { side: CheekSide; deep: boolean; phase: "press" };

export const RETURN_STEP = 60;
const CHEEK_COLUMNS = 4;
// Four consecutive cels per gesture, including a separate row for the walk back.
export type Beat = { cell: number; ms: number; approach?: number };
function gesture(first: number, ...holds: number[]): Beat[] {
  return holds.map((ms, i) => ({ cell: first + i, ms }));
}

function besideFruit(beats: Beat[]) {
  // Advance on planted feet, leaving the enclosing grid and the fruit in place.
  const stride = [0.08, 0.34, 0.64, 0.9];
  return [
    ...stride.map((approach, i) => ({ cell: 4 + i, ms: 80, approach })),
    ...beats.map(beat => ({ ...beat, approach: 1 })),
    ...stride.map((step, i) => ({ cell: RETURN_STEP + i, ms: 80, approach: 1 - step })),
  ];
}

export function choreography({ action, variant = 0 }: Omit<CareReaction, "revision">, clone: boolean): { beats: Beat[]; keyCell: number } {
  switch (action) {
    case "water": return { beats: besideFruit(gesture(12, 155, 185, 335, 225)), keyCell: 14 };
    case "feed": {
      const food = variant >= 0 && variant < 4 && Number.isInteger(variant) ? variant : 0;
      const first = 32 + 4 * food;
      // Reveal, hesitation, lift and toss have different accents. Handoff starts at 900 ms.
      const holds = clone && [
        [225, 150, 205], [155, 255, 170], [145, 245, 190], [185, 170, 225],
      ][food];
      return { beats: besideFruit(gesture(first, ...(holds || [175, 210, 195]), 335)), keyCell: first + 3 };
    }
    case "pet": return {
      beats: besideFruit([16, 17, 18, 17, 18, 19].map((cell, i) => ({ cell, ms: [130, 120, 185, 110, 185, 160][i] }))),
      keyCell: 18,
    };
    case "gift": {
      const gift = variant >= 0 && variant < 3 && Number.isInteger(variant) ? variant : 0;
      const first = 20 + 4 * gift;
      const favorite = gift === (clone ? 0 : 1);
      return { beats: gesture(first, 225, 320, favorite ? 540 : 370, 440), keyCell: first + 2 };
    }
    case "cheek": return { beats: gesture(48, 190, 245, 435, 345), keyCell: 50 };
    case "greet": return { beats: gesture(8, 120, 205, 355, 220), keyCell: 10 };
    case "walk": return {
      beats: Array.from({ length: 20 }, (_, i) => ({ cell: (i < 10 ? 4 : RETURN_STEP) + (i % 10) % 4, ms: 120 })),
      keyCell: 4,
    };
  }
}

const blink = [0,1,2,1,0,1,2,1,0,3];
const blinkMs = [4410,55,90,55,3880,55,96,55,1120,480];
const playful = [0,1,2,1,0,3,0,1,2,1];
const playfulMs = [3500,55,85,55,2300,540,2140,60,82,55];

export function idleSequence(clone: boolean) {
  return clone ? { loop: playful, delays: playfulMs } : { loop: blink, delays: blinkMs };
}

export function cheekFrame(pose: CheekPose | undefined): number | undefined {
  if (!pose) return;
  if (pose.phase === "press") return (pose.side === -1 ? 8 : 10) + Number(pose.deep);
  const rowStart = pose.side === -1 ? CHEEK_COLUMNS : 0;
  if (pose.phase === "recover") return 15;
  if (pose.phase === "upset") return rowStart + 3;
  if (pose.phase === "recoil") return rowStart;
  if (pose.pixels >= 10) return rowStart + 2;
  if (pose.pixels >= 6) return rowStart + 1;
  if (pose.pixels >= 2) return rowStart;
}

// The return cycle occupies the fifth row of the motion sheet in new packs.
// Older four-row sheets use the original mirrored walk, never an empty crop.
export function spriteCell(index: number, cheek: number | undefined, hasReturn: boolean) {
  if (cheek !== undefined) return { sheet: 3, cell: cheek, flip: false };
  if (index >= RETURN_STEP) {
    return { sheet: 0, cell: (hasReturn ? 16 : 4) + index - RETURN_STEP, flip: !hasReturn };
  }
  if (index >= 48) return { sheet: 3, cell: 12 + index - 48, flip: false };
  return { sheet: Math.floor(index / 16), cell: index % 16, flip: false };
}
