export type CareAction = "water" | "feed" | "pet" | "cheek" | "walk" | "greet" | "gift";
export type CareReaction = { action: CareAction; variant?: number; revision: number };

export type CheekSide = -1 | 1;
export type CheekPose = { side: CheekSide; pixels: number; phase: "grab" | "recoil" | "upset" | "recover" | "rest" | "tapEnd" }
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
    // Set the reaching hand down and face forward before turning home.
    { cell: 0, ms: 105, approach: 1 },
    ...stride.map((step, i) => ({ cell: RETURN_STEP + i, ms: 80, approach: 1 - step })),
  ];
}

export function choreography({ action, variant = 0 }: Omit<CareReaction, "revision">, clone: boolean, lisette=false): { beats: Beat[]; keyCell: number } {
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
      const favorite = gift === (lisette ? 2 : clone ? 0 : 1);
      const beats = gesture(first, 225, 320, favorite ? 540 : 370, 440);
      if (favorite) beats.push(...gesture(64, 95, 95, 220, 170));
      return { beats, keyCell: first + 2 };
    }
    case "cheek": return { beats: gesture(48, 190, 245, 435, 345), keyCell: 50 };
    case "greet": return { beats: gesture(8, 120, 205, 355, 220), keyCell: 10 };
    case "walk": {
      const steps = (first: number) => Array.from({ length: 9 }, (_, i) => ({ cell: first + i % 4, ms: 120 }));
      // Finish each leg on a planted stride. Turn at rest, while the track is stationary.
      return { beats: [...steps(4), { cell: 0, ms: 240 }, ...steps(RETURN_STEP)], keyCell: 4 };
    }
  }
}

export function quietPose(action: CareAction, keyCell: number): Beat {
  // A suspended running stride is especially conspicuous with motion disabled.
  return { cell: action === "walk" ? 19 : keyCell, ms: 650 };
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
  if (pose.phase === "upset") return rowStart + 3;
  if (pose.phase === "recoil") return 16 + rowStart;
  if (pose.phase === "recover") return 17 + rowStart;
  if (pose.phase === "rest") return 18 + rowStart;
  if (pose.phase === "tapEnd") return 19 + rowStart;
  if (pose.pixels >= 10) return rowStart + 2;
  if (pose.pixels >= 6) return rowStart + 1;
  if (pose.pixels >= 2) return rowStart;
}

// Sheets 4 and 5 are half height. Keep the return walk and cheek releases separate.
export function spriteCell(index: number, cheek?: number, actor?: "gana" | "clone" | "lisette") {
  // The artist drew each side separately. Order the taps by the player's
  // side of the screen without flipping the costume or the eye highlights.
  if (actor === "gana" && cheek !== undefined) {
    if (cheek >= 8 && cheek <= 11) cheek = [10, 19, 8, 9][cheek - 8];
    else if (cheek === 19) cheek = 11;
  } else if (actor === "clone" && (cheek === 19 || cheek === 23)) {
    cheek = cheek === 19 ? 23 : 19;
  }
  if (cheek !== undefined && cheek >= 16) return { sheet: 5, cell: cheek - 16 };
  const source = cheek !== undefined ? 48 + cheek
    : index >= RETURN_STEP ? 64 + index - RETURN_STEP
    : index >= 48 ? 60 + index - 48 : index;
  return { sheet: Math.floor(source / 16), cell: source % 16 };
}
