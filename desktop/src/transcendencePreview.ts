import world21 from "./assets/transcendence/field-21-lumen-prima.webp";
import world22 from "./assets/transcendence/field-22-astrolabium.webp";
import world23 from "./assets/transcendence/field-23-stellar-tree.webp";
import world24 from "./assets/transcendence/field-24-oceanus.webp";
import world25 from "./assets/transcendence/field-25-elysium.webp";
import world26 from "./assets/transcendence/field-26-chronos.webp";
import world27 from "./assets/transcendence/field-27-monad.webp";
import world28 from "./assets/transcendence/field-28-apeiron.webp";
import world29 from "./assets/transcendence/field-29-absolutum.webp";
import world30 from "./assets/transcendence/field-30-calix-omnium.webp";
import { paintPixelFruit } from "./pixelFruitArt";

type Atlas = Readonly<{ src: string; columns: number; rows: number; inset?: number }>;
export type AtlasCell = Atlas & { cell: number };

const stages = [
  { level: 21, name: "루멘 프리마", originalName: "Lumen Prima", world: { src: world21, columns: 1, rows: 1 }, cell: 0 },
  { level: 22, name: "아스트롤라비움", originalName: "Astrolabium", world: { src: world22, columns: 1, rows: 1 }, cell: 0 },
  { level: 23, name: "성해수", originalName: "星海樹", world: { src: world23, columns: 1, rows: 1 }, cell: 0 },
  { level: 24, name: "오케아노스", originalName: "Oceanus", world: { src: world24, columns: 1, rows: 1 }, cell: 0 },
  { level: 25, name: "엘리시움", originalName: "Elysium", world: { src: world25, columns: 1, rows: 1 }, cell: 0 },
  { level: 26, name: "크로노스", originalName: "Chronos", world: { src: world26, columns: 1, rows: 1 }, cell: 0 },
  { level: 27, name: "모나드", originalName: "Monad", world: { src: world27, columns: 1, rows: 1 }, cell: 0 },
  { level: 28, name: "아페이론", originalName: "Apeiron", world: { src: world28, columns: 1, rows: 1 }, cell: 0 },
  { level: 29, name: "압솔루툼", originalName: "Absolutum", world: { src: world29, columns: 1, rows: 1 }, cell: 0 },
  { level: 30, name: "Calix Omnium", originalName: "Calix Omnium", world: { src: world30, columns: 1, rows: 1 }, cell: 0 },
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
