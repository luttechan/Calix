import characters from "./assets/transcendence/characters.png";
import worlds21to24 from "./assets/transcendence/worlds-21-24.png";
import worlds25to28 from "./assets/transcendence/worlds-25-28.png";
import absolutumWorld from "./assets/transcendence/world-29-absolutum.png";
import calixOmniumWorld from "./assets/transcendence/world-30-calix-omnium.png";
import { paintPixelFruit } from "./pixelFruitArt";

type Atlas = Readonly<{ src: string; columns: number; rows: number; inset?: number }>;
export type AtlasCell = Atlas & { cell: number };

const characterAtlas: Atlas = { src: characters, columns: 5, rows: 2 };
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

export const transcendenceStages = stages.map(({ world, cell, ...stage }, index) => ({
  ...stage,
  character: { ...characterAtlas, cell: index },
  background: { ...world, cell },
}));

export function atlasStyle({ src, columns, rows, cell }: AtlasCell) {
  return {
    backgroundImage: `url("${src}")`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${columns > 1 ? (cell % columns) * 100 / (columns - 1) : 0}% ${rows > 1 ? Math.floor(cell / columns) * 100 / (rows - 1) : 0}%`,
  };
}

export function illustratedPet(tier: number) {
  // Sea of Stars uses the original growth scene's pixel sprite in all views.
  return tier === 22 ? undefined : transcendenceStages[tier - 20];
}

const pendingFrames = new WeakMap<CanvasRenderingContext2D, object>();
let characterSheet: Promise<HTMLImageElement> | undefined;

export function paintStudyPet(ctx: CanvasRenderingContext2D, tier: number, grape: boolean, frame: 0 | 1, sleeping: boolean) {
  const token = {};
  pendingFrames.set(ctx, token);
  const stage = illustratedPet(tier);
  paintPixelFruit(ctx, tier === 22 ? tier : Math.min(tier, 19), grape, false, frame, false, false, sleeping);
  if (!stage) return;
  characterSheet ??= (() => {
    const image = new Image();
    image.src = characters;
    return image.decode().then(() => image).catch(error => {
      characterSheet = undefined;
      throw error;
    });
  })();
  void characterSheet.then(image => {
    if (pendingFrames.get(ctx) !== token) return;
    const { columns, rows, cell } = stage.character;
    const width = image.naturalWidth / columns;
    const height = image.naturalHeight / rows;
    ctx.clearRect(0, 0, 40, sleeping ? 23 : 22);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "destination-over";
    ctx.drawImage(image, (cell % columns) * width, Math.floor(cell / columns) * height, width, height,
      sleeping ? 8 : 7, frame, 26, sleeping ? 27 : 24);
    ctx.restore();
  }).catch(() => {});
}
