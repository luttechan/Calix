import type { Page } from "../memoryStories";
import type { Spot } from "./dialogueAudio";
import type { Resident } from "./policy";

// The actual shutter and its existing music-box tail belong to the photo
// interaction, never to the line immediately before or after it.
type Cuts = Partial<Record<number, Spot>>;
const shared = {
  stamp: { 0: "envelope", 1: ["photo", .75] },
  negative: { 0: "tuck", 1: ["stream", .59], 2: "photo" },
  frame: { 1: ["cameraFocus", .72], 3: "pen" },
} as const;

const scenes: Record<Resident, Record<Page, Cuts>> = {
  clone: {
    ...shared,
    cup: { 0: "cup" },
    umbrella: { 0: ["breeze", .73], 1: ["sleeve", .62] },
  },
  gana: {
    ...shared,
    cup: { 0: "tuck", 1: ["cup", .76, .88], 2: ["tuck", .72, 1.05] },
    umbrella: { 0: ["distance", .55], 1: ["linen", .8] },
  },
  lisette: {
    ...shared,
    cup: { 1: "cup", 2: ["leaf", .76] },
    umbrella: { 0: ["dash", .73], 1: ["tug", .63] },
  },
};
export const memoryCue = (cast: Resident, page: Page, index: number) => scenes[cast][page][index];
