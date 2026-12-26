import worlds21to24 from "./assets/transcendence/worlds-21-24.png";
import worlds25to28 from "./assets/transcendence/worlds-25-28.png";
import absolutumWorld from "./assets/transcendence/world-29-absolutum.png";
import calixOmniumWorld from "./assets/transcendence/world-30-calix-omnium.png";
import { paintPixelFruit } from "./pixelFruitArt";

type Atlas = Readonly<{ src: string; columns: number; rows: number; inset?: number }>;
export type AtlasCell = Atlas & { cell: number };

const earlyWorlds: Atlas = { src: worlds21to24, columns: 2, rows: 2, inset: 2 };
const middleWorlds: Atlas = { src: worlds25to28, columns: 2, rows: 2, inset: 2 };
const absolutum: Atlas = { src: absolutumWorld, columns: 1, rows: 1 };
const calixOmnium: Atlas = { src: calixOmniumWorld, columns: 1, rows: 1 };

const stages = [
  { level: 21, name: "루멘 프리마", originalName: "Lumen Prima", world: earlyWorlds, cell: 0 },
  { level: 22, name: "아스트롤라비움", originalName: "Astrolabium", world: earlyWorlds, cell: 1 },
  { level: 23, name: "성해수", originalName: "星海樹", world: earlyWorlds, cell: 2 },
  { level: 24, name: "오케아노스", originalName: "Oceanus", world: earlyWorlds, cell: 3 },
  { level: 25, name: "엘리시움", originalName: "Elysium", world: middleWorlds, cell: 0 },
  { level: 26, name: "크로노스", originalName: "Chronos", world: middleWorlds, cell: 1 },
  { level: 27, name: "모나드", originalName: "Monad", world: middleWorlds, cell: 2 },
  { level: 28, name: "아페이론", originalName: "Apeiron", world: middleWorlds, cell: 3 },
  { level: 29, name: "압솔루툼", originalName: "Absolutum", world: absolutum, cell: 0 },
  { level: 30, name: "Calix Omnium", originalName: "Calix Omnium", world: calixOmnium, cell: 0 },
] as const;

export const transcendenceStages = stages.map(({ world, cell, ...stage }) => ({
  ...stage,
  background: { ...world, cell },
}));

export function atlasStyle({ src, columns, rows, cell }: AtlasCell) {
  return {
    backgroundImage: `url("${src}")`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${columns > 1 ? (cell % columns) * 100 / (columns - 1) : 0}% ${rows > 1 ? Math.floor(cell / columns) * 100 / (rows - 1) : 0}%`,
  };
}

export function paintStudyPet(ctx: CanvasRenderingContext2D, tier: number, grape: boolean, frame: 0 | 1, sleeping: boolean, fire = false) {
  paintPixelFruit(ctx, tier, grape, fire, frame, false, false, sleeping);
}
