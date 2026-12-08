import cloneAtlas from "./assets/orchard-clone-motion.png";
import cloneCare from "./assets/orchard-clone-care.png";
import cloneCheeks from "./assets/orchard-clone-cheeks.png";
import motionPack from "./assets/orchard-pack-motion.bin?url";
import carePack from "./assets/orchard-pack-care.bin?url";
import cheeksPack from "./assets/orchard-pack-cheeks.bin?url";
import idlePack from "./assets/orchard-pack-idle.bin?url";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { rpc } from "./bridge";
import { t } from "./i18n";

export type AssistantSkin = {
  name: string;
  style: "twintails" | "longhair";
  hair: string;
  shade: string;
  highlight: string;
  eyes: string;
  jacket: string;
  accent: string;
  atlasBytes?: number;
  arrivalBytes?: number;
};
export const cloneAssistant: AssistantSkin = {
  name: "클로네", style: "twintails", hair: "#f49bc3", shade: "#b65c91", highlight: "#ffd0e0",
  eyes: "#7b67db", jacket: "#372b49", accent: "#eb81ae",
};

export type CareAction = "water" | "feed" | "pet" | "cheek";
export type CareReaction = { action: CareAction; revision: number };
const poseCells = {
  idle: 0, wink: 1, step: 2, can: 3, pour: 4, basket: 5, offer: 6, pat: 7, pull: 8, cheer: 9,
} as const;
type Pose = "idle" | "wink" | "step" | "can" | "pour" | "basket" | "offer" | "pat" | "pull" | "cheer";
function paint(ctx: CanvasRenderingContext2D, skin: AssistantSkin, pose: Pose) {
  ctx.clearRect(0, 0, 43, 43);
  const outline = "#302339", skinColor = "#ffe2d5", collar = "#fff2ed";
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const rows = (y: number, spans: readonly (readonly [number, number])[], fill: string) =>
    spans.forEach(([left, right], offset) => box(left, y + offset, right - left + 1, 1, fill));
  const step = pose === "step";
  const reach = ["pour", "offer", "pat", "pull"].includes(pose);
  const twintails = skin.style === "twintails";
  const smile = pose === "cheer" || pose === "pat" || pose === "offer";
  const wink = pose === "wink";
  ctx.save();
  ctx.translate(reach ? 2 : step ? 1 : 0, pose === "cheer" ? -1 : 0);

  box(8, 40, 21, 2, "#172838");
  const side = twintails
    ? [[3,7],[2,8],[2,8],[1,8],[1,7],[1,7],[0,7],[0,6],[1,6],[2,5]]
    : [[6,10],[5,11],[5,11],[4,11],[4,11],[4,10],[3,11],[3,10],[2,10],[2,9],[2,9],[3,8],[4,8]];
  const sides: readonly (readonly [number, number])[] = side.map(([l,r]) => [l + 3,r + 3]);
  const mirrored = sides.map(([l,r]) => [38-r,38-l] as const);
  rows(twintails ? 12 : 17, sides, skin.shade);
  rows(twintails ? 12 : 17, mirrored, skin.shade);
  rows(twintails ? 11 : 16, sides.slice(0,-2), skin.hair);
  rows(twintails ? 11 : 16, mirrored.slice(0,-2), skin.hair);
  rows(twintails ? 12 : 19, [[8,9],[7,8],[7,8],[6,7],[6,7]], skin.highlight);
  rows(twintails ? 12 : 19, [[29,30],[30,31],[30,31],[31,32],[31,32]], skin.highlight);

  rows(28, [[15,23],[13,25],[12,26],[12,26],[11,27],[11,27],[10,28],[11,27]], outline);
  rows(29, [[16,22],[14,24],[13,25],[13,25],[12,26],[12,26]], skin.jacket);
  box(15, 35, 3, step ? 3 : 4, skin.shade);
  box(22, 35, 3, step ? 5 : 4, skin.shade);
  box(step ? 12 : 13, step ? 37 : 39, 6, 2, outline);
  box(step ? 23 : 22, 39, 6, 2, outline);
  box(12, 34, 15, 1, skin.accent);
  box(16, 28, 7, 3, collar);
  if (twintails) {
    box(15, 30, 4, 2, outline);
    box(21, 30, 4, 2, outline);
    box(19, 30, 2, 2, skin.accent);
    box(24, 34, 2, 3, collar);
    box(23, 36, 4, 2, collar);
    box(24, 35, 1, 1, skin.accent);
  } else {
    box(19, 30, 2, 4, skin.accent);
    box(18, 30, 4, 1, skin.accent);
    box(15, 32, 2, 1, skin.shade);
    box(23, 33, 2, 1, skin.shade);
  }

  rows(3, [
    [16,22],[13,25],[11,27],[10,28],[9,29],[8,30],[8,30],[7,31],[7,31],[7,31],[7,31],[8,31],
    [8,31],[8,31],[8,30],[8,30],[9,29],[9,29],[10,28],[10,28],[11,27],[13,25],[15,23],
  ], outline);
  rows(4, [
    [16,22],[13,25],[11,27],[10,28],[9,29],[9,29],[8,30],[8,30],[8,30],[8,30],[9,30],[9,30],
    [9,30],[10,29],[10,29],[11,28],[11,28],[12,27],[13,26],[15,24],[17,22],
  ], skin.hair);
  rows(7, [[14,23],[12,25],[11,26],[13,23],[16,21]], skin.highlight);
  rows(14, [
    [14,23],[13,25],[12,26],[11,27],[11,27],[11,27],[11,27],[12,27],[12,26],[13,25],[14,24],[16,22],[17,21],
  ], skinColor);
  rows(13, [[12,16],[11,15],[10,14],[10,13],[10,12]], skin.hair);
  rows(11, [[17,23],[17,24],[17,25],[18,25],[18,24],[19,23],[20,23],[21,23]], skin.hair);
  rows(12, [[26,28],[26,29],[26,29],[27,29],[27,28]], skin.hair);
  box(12, 22, 3, 1, "#efacaf");
  box(24, 22, 3, 1, "#efacaf");
  box(14, 18, 4, 1, outline);
  box(22, 18, 4, 1, outline);
  if (wink) {
    box(14, 20, 4, 1, outline);
  } else {
    box(14, 19, 3, 3, skin.eyes);
    box(14, 19, 1, 1, collar);
  }
  box(23, 19, 3, 3, skin.eyes);
  box(23, 19, 1, 1, collar);
  box(18, 23, 3, smile ? 2 : 1, smile ? "#ad507b" : outline);
  if (smile) box(19, 24, 1, 1, "#eea1b2");
  if (twintails) {
    rows(8, [[6,9],[4,10],[4,11],[5,10],[6,10],[5,8],[5,7]], outline);
    rows(8, [[28,31],[28,33],[27,34],[28,33],[28,32],[30,33],[31,33]], outline);
    box(5, 10, 4, 1, skin.accent);
    box(30, 10, 4, 1, skin.accent);
    box(25, 11, 3, 2, outline);
    box(25, 9, 1, 2, outline);
    box(27, 9, 1, 2, outline);
    box(26, 12, 1, 1, collar);
  } else {
    rows(8, [[12,15],[12,19],[14,22],[17,24]], skin.highlight);
  }

  const armY = pose === "pat" ? 21 : pose === "pull" ? 24 : 29;
  box(11, 29, 3, 5, skin.jacket);
  box(11, 33, 2, 2, skinColor);
  if (reach) {
    box(26, armY, 7, 3, skin.jacket);
    box(32, armY, 3, 2, collar);
    box(34, armY, 3, 2, skinColor);
  } else {
    box(26, 29, 3, 5, skin.jacket);
    box(27, 33, 2, 2, skinColor);
  }
  if (pose === "can" || pose === "pour") {
    const y = pose === "pour" ? 24 : 29;
    box(29, y, 7, 5, "#5bacc0");
    box(30, y, 6, 1, "#a9dfda");
    box(33, y - 2, 4, 1, "#89cdcd");
    box(36, y + 1, 4, 2, "#78c5d4");
    box(39, y, 2, 2, "#a9dfda");
    if (pose === "pour") {
      box(38, y + 4, 1, 2, "#a5ebe6");
      box(40, y + 6, 1, 2, "#a5ebe6");
      box(38, y + 9, 1, 2, "#75c3d4");
    }
  }
  if (pose === "basket" || pose === "offer") {
    const x = pose === "offer" ? 32 : 28;
    box(x, 30, 8, 4, "#b67f60");
    box(x + 1, 29, 7, 2, "#e6b17b");
    box(x + 2, 27, 4, 3, "#e56982");
    box(x + 3, 26, 2, 1, "#82bc76");
  }
  if (pose === "pat") {
    box(35, 17, 2, 1, "#f3a3bc");
    box(38, 15, 2, 2, "#f3a3bc");
  }
  if (pose === "pull") {
    box(37, 24, 1, 2, "#ffd78e");
    box(39, 23, 2, 1, "#ffd78e");
  }
  if (pose === "cheer") {
    box(33, 10, 1, 5, "#ffdb9e");
    box(31, 12, 5, 1, "#ffdb9e");
  }
  ctx.restore();
}

// Game coordinates stay constant while the canvas draws at illustration resolution.
const SPRITE_WIDTH = 76;
const SPRITE_HEIGHT = 96;
const ART_SCALE = 4;
const FOOT_MARGIN = 3;
const CHEEK_COLUMNS = 4;
const CHEEK_ROWS = 3;
const PRESS_HOLD_MS = 180;

type SpriteFrame = {
  sourceX: number; sourceY: number; sourceWidth: number; sourceHeight: number;
  x: number; y: number; width: number; height: number;
};
const framesByAtlas = new WeakMap<HTMLImageElement, Map<number, SpriteFrame>>();

function spriteFrame(image: HTMLImageElement, cell: number, legacy = false) {
  let frames = framesByAtlas.get(image);
  if (!frames) {
    frames = new Map();
    framesByAtlas.set(image, frames);
  }
  const saved = frames.get(cell);
  if (saved) return saved;

  const column = cell % 5;
  const sourceX = Math.floor(column * image.width / 5);
  const sourceWidth = Math.floor((column + 1) * image.width / 5) - sourceX;
  const sourceHeight = image.height / (legacy ? 2 : 4);
  const sourceY = Math.floor(cell / 5) * sourceHeight;
  if (!legacy && sourceWidth === SPRITE_WIDTH * ART_SCALE && sourceHeight === SPRITE_HEIGHT * ART_SCALE) {
    // The illustrated sheets already share the cheek cels' canvas and shoe baseline.
    // Fitting this canvas again would scale only the idle and care poses.
    const frame = { sourceX, sourceY, sourceWidth, sourceHeight, x: 0, y: 0, width: SPRITE_WIDTH, height: SPRITE_HEIGHT };
    frames.set(cell, frame);
    return frame;
  }

  const scale = Math.min((SPRITE_WIDTH - 2 * FOOT_MARGIN) / sourceWidth, (SPRITE_HEIGHT - 2 * FOOT_MARGIN) / sourceHeight);
  const width = Math.floor(sourceWidth * scale);
  const height = Math.floor(sourceHeight * scale);
  const frame = {
    sourceX, sourceY, sourceWidth, sourceHeight, width, height,
    x: Math.floor((SPRITE_WIDTH - width) / 2),
    y: SPRITE_HEIGHT - FOOT_MARGIN - height,
  };
  if (!legacy) anchorFeet(image, frame);
  frames.set(cell, frame);
  return frame;
}

function anchorFeet(image: HTMLImageElement, frame: SpriteFrame) {
  // Measure a small alpha silhouette once; the visible canvas draws the original RGB and alpha directly.
  const sample = document.createElement("canvas");
  sample.width = SPRITE_WIDTH;
  sample.height = SPRITE_HEIGHT;
  const ctx = sample.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(image, frame.sourceX, frame.sourceY, frame.sourceWidth, frame.sourceHeight,
    frame.x, frame.y, frame.width, frame.height);
  const { data } = ctx.getImageData(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  const opaque = (x: number, y: number) => x >= 0 && x < SPRITE_WIDTH && y >= 0 && y < SPRITE_HEIGHT &&
    data[(y * SPRITE_WIDTH + x) * 4 + 3] >= 176;
  let bottom = -1, left = SPRITE_WIDTH, right = 0;
  let heel = SPRITE_WIDTH, toe = 0;
  for (let y = SPRITE_HEIGHT - 1; y >= 0; y--) {
    for (let x = 0; x < SPRITE_WIDTH; x++) {
      if (!opaque(x, y)) continue;
      const neighbors = Number(opaque(x - 1, y)) + Number(opaque(x + 1, y)) +
        Number(opaque(x, y - 1)) + Number(opaque(x, y + 1));
      if (neighbors < 2) continue;
      if (bottom < 0) bottom = y;
      left = Math.min(left, x);
      right = Math.max(right, x);
      if (bottom - y < 5) {
        heel = Math.min(heel, x);
        toe = Math.max(toe, x);
      }
    }
  }
  if (bottom < 0) return;
  frame.x += Math.max(-left, Math.min(SPRITE_WIDTH - 1 - right, Math.round((SPRITE_WIDTH - 1 - heel - toe) / 2)));
  frame.y += SPRITE_HEIGHT - FOOT_MARGIN - 1 - bottom;
}

export type AssistantFrames = { images: HTMLImageElement[]; legacy: boolean; cheeks?: HTMLImageElement; idle?: HTMLImageElement };

export async function assistantArtwork(size: number, asset: "orchard" | "arrival", active: () => boolean) {
  const bytes = new Uint8Array(size);
  const partSize = 256 * 1024;
  for (let offset = 0; offset < size && active(); offset += partSize) {
    const part = await rpc<string | null>("focus.assistant.art", { offset, asset });
    if (!part || !active()) return;
    const decoded = atob(part);
    if (decoded.length !== Math.min(partSize, size - offset)) return;
    for (let i = 0; i < decoded.length; i++) bytes[offset + i] = decoded.charCodeAt(i);
  }
  if (active()) return new Blob([bytes], { type: "image/png" });
}

export async function unlockAssistantAsset(artwork: Blob, path: string) {
  return decryptAssistantAsset(await assistantAssetKey(artwork), path);
}

async function assistantAssetKey(artwork: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await artwork.arrayBuffer());
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["decrypt"]);
}

async function decryptAssistantAsset(key: CryptoKey, path: string) {
  const response = await fetch(path, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error("Assistant asset unavailable");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const image = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return new Blob([image], { type: "image/png" });
}

async function decode(source: string | Blob) {
  const image = new Image();
  image.src = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    await image.decode();
    return image;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(image.src);
  }
}

let defaults: Promise<AssistantFrames> | undefined;
let cloneFrames: AssistantFrames | undefined;

export function peekCloneFrames() { return cloneFrames; }

export function preloadClone() {
  return defaults ??= Promise.all([
    Promise.all([decode(cloneAtlas), decode(cloneCare)]),
    decode(cloneCheeks).catch(() => undefined),
  ]).then(([images, cheeks]) => {
    spriteFrame(images[0], 0);
    cloneFrames = { images, legacy: false, cheeks };
    return cloneFrames;
  }).catch(error => {
    defaults = undefined;
    throw error;
  });
}

export async function preloadPack(original: Blob): Promise<AssistantFrames> {
  const key = assistantAssetKey(original);
  const load = async (path: string) => decode(await decryptAssistantAsset(await key, path));
  const cheeks = load(cheeksPack).catch(() => undefined);
  const idleArt = load(idlePack).catch(() => undefined);
  try {
    const images = await Promise.all([motionPack, carePack].map(load));
    spriteFrame(images[0], 0);
    return { images, legacy: false, cheeks: await cheeks, idle: await idleArt };
  } catch {
    const image = await decode(original);
    spriteFrame(image, 0, true);
    return { images: [image], legacy: true, cheeks: await cheeks };
  }
}

// Sheet A: blink, watering, food, gestures. Sheet B: breathing, pats, pinch, celebration.
const actions: Record<CareAction, number[]> = {
  water: [5,6,7,8,8,8,7,6,9,9],
  feed: [10,11,12,12,13,13,14,14],
  pet: [25,26,27,28,29,29,28,27,26,25],
  cheek: [30,31,32,33,34,34,31,30],
};
const cloneActions: Record<CareAction, number[]> = {
  water: [5,5,6,7,8,8,8,9,9],
  feed: [10,10,11,12,13,13,13,14,14],
  pet: [20,25,26,27,28,29,29,28,26,20],
  cheek: [30,31,32,33,34,34,34],
};
const idle = [0,20,21,22,23,24,23,22,21,20,0,1,2,3,4];
const idleMs = [570,240,230,240,240,550,240,230,230,220,380,55,92,65,300];
const cloneIdle = [0,1,2,3];
const cloneIdleMs = [4200,55,85,55];
// Hold Gana's resting drawing between blinks instead of cycling through full-body poses.
const privateIdle = [0,48,49,50,49,48];
const privateIdleMs = [4600,50,45,80,42,45];
const legacyPose: Pose[] = ["idle","idle","idle","idle","idle","can","can","pour","pour","can",
  "basket","basket","offer","offer","cheer","pat","pat","pull","pull","cheer"];

type CheekSide = -1 | 1;
type CheekPose = { side: CheekSide; pixels: number; phase: "grab" | "recoil" | "upset" }
  | { side: CheekSide; deep: boolean; phase: "press" };
type CheekGrip = {
  id: number;
  side: CheekSide;
  startX: number;
  startY: number;
  scale: number;
  pixels: number;
  mode: "pending" | "press" | "drag";
};

const cheekSides = [-1, 1] as const;
const cloneFace = { left: 36, right: 53, y: 52 };
const ganaFace = { left: 28, right: 46, y: 49 };
const legacyFace = { left: 30, right: 49, y: 45 };

function reducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.hasAttribute("data-reduce-motion");
}

function cheekFrame(pose: CheekPose | undefined): number | undefined {
  if (!pose) return;
  if (pose.phase === "press") return (pose.side === -1 ? 8 : 10) + Number(pose.deep);
  const rowStart = pose.side === -1 ? CHEEK_COLUMNS : 0;
  if (pose.phase === "upset") return rowStart + 3;
  if (pose.phase === "recoil") return rowStart;
  if (pose.pixels >= 10) return rowStart + 2;
  if (pose.pixels >= 6) return rowStart + 1;
  if (pose.pixels >= 2) return rowStart;
}

export function OrchardAssistant({ skin, artwork, reaction }: {
  skin: AssistantSkin;
  artwork?: AssistantFrames;
  reaction?: CareReaction;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(0);
  const [cheekPose, setCheekPose] = useState<CheekPose>();
  const cheekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const playedReaction = useRef<CareReaction | undefined>(undefined);
  const grip = useRef<CheekGrip | undefined>(undefined);
  const clone = skin === cloneAssistant;
  const face = clone ? cloneFace : artwork?.legacy ? legacyFace : ganaFace;
  const playingCheek = Boolean(cheekPose);
  const visibleIndex = playingCheek ? 0 : index;
  const cheekCel = cheekFrame(cheekPose);

  useEffect(() => () => clearTimeout(cheekTimer.current), []);
  useEffect(() => {
    if (playingCheek) return;
    const loop = artwork?.idle ? privateIdle : clone ? cloneIdle : idle;
    const delays = artwork?.idle ? privateIdleMs : clone ? cloneIdleMs : idleMs;
    let timer: ReturnType<typeof setTimeout>;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function reset() {
      clearTimeout(timer);
      setIndex(0);
      if (!document.hidden && !media.matches && !document.documentElement.hasAttribute("data-reduce-motion")) {
        timer = setTimeout(()=>play(1),delays[0]);
      }
    }
    function play(i: number, sequence?: number[]) {
      if (sequence && i >= sequence.length) return reset();
      setIndex((sequence ?? loop)[i]);
      timer = setTimeout(()=>play(sequence ? i+1 : (i+1)%loop.length, sequence),sequence ? 82 : delays[i]);
    }
    const newReaction = reaction && reaction !== playedReaction.current;
    playedReaction.current = reaction;
    if (newReaction && !reducedMotion()) {
      play(0,(clone ? cloneActions : actions)[reaction.action]);
    } else reset();
    const observer = new MutationObserver(reset);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-reduce-motion"]});
    media.addEventListener("change",reset);
    document.addEventListener("visibilitychange",reset);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      media.removeEventListener("change",reset);
      document.removeEventListener("visibilitychange",reset);
    };
  }, [reaction, playingCheek, artwork?.idle, clone]);
  const pose = visibleIndex >= 40 ? "idle" : legacyPose[visibleIndex] ?? (visibleIndex < 25 ? "idle" : visibleIndex < 30 ? "pat" : visibleIndex < 35 ? "pull" : "cheer");

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ART_SCALE, 0, 0, ART_SCALE, 0, 0);
    ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.imageSmoothingQuality = "high";
    if (artwork?.cheeks && cheekCel !== undefined) {
      const sheet = artwork.cheeks;
      const width = sheet.naturalWidth / CHEEK_COLUMNS;
      const height = sheet.naturalHeight / CHEEK_ROWS;
      const x = (cheekCel % CHEEK_COLUMNS) * width;
      const y = Math.floor(cheekCel / CHEEK_COLUMNS) * height;
      // The original two-row atlas rests slightly higher than the newer sheets.
      const baselineOffset = artwork.legacy ? -5 : 0;
      ctx.drawImage(sheet, x, y, width, height, 0, baselineOffset, SPRITE_WIDTH, SPRITE_HEIGHT);
    } else if (artwork?.idle && (visibleIndex === 0 || visibleIndex >= 40)) {
      const image = artwork.idle;
      const cell = visibleIndex === 0 ? 0 : visibleIndex - 40;
      const width = image.naturalWidth / 4;
      const height = image.naturalHeight / 3;
      ctx.drawImage(image, (cell % 4) * width, Math.floor(cell / 4) * height, width, height,
        0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    } else if (artwork) {
      const image = artwork.images[artwork.legacy ? 0 : Math.floor(visibleIndex / 20)];
      const cell = artwork.legacy ? poseCells[pose] : visibleIndex % 20;
      const frame = spriteFrame(image, cell, artwork.legacy);
      ctx.drawImage(image, frame.sourceX, frame.sourceY, frame.sourceWidth, frame.sourceHeight,
        frame.x, frame.y, frame.width, frame.height);
    } else if (!skin.atlasBytes) {
      ctx.save();
      ctx.translate(3, 16);
      ctx.scale(1.61, 1.8);
      paint(ctx, skin, pose);
      ctx.restore();
    }
  }, [visibleIndex, artwork, pose, skin, cheekCel, clone]);

  function reactToPull(side: CheekSide) {
    function showExpression() {
      setCheekPose({ side, pixels: 0, phase: "upset" });
      cheekTimer.current = setTimeout(() => setCheekPose(undefined), 1150);
    }
    if (reducedMotion()) {
      showExpression();
    } else {
      setCheekPose({ side, pixels: 3, phase: "recoil" });
      cheekTimer.current = setTimeout(showExpression, 85);
    }
  }

  function playPress(side: CheekSide, held?: CheekGrip) {
    clearTimeout(cheekTimer.current);
    const show = (deep: boolean) => setCheekPose({ side, deep, phase: "press" });
    const soft = reducedMotion();
    if (!held) {
      show(soft);
      if (soft) {
        cheekTimer.current = setTimeout(() => setCheekPose(undefined), 330);
      } else {
        cheekTimer.current = setTimeout(() => {
          show(true);
          cheekTimer.current = setTimeout(() => setCheekPose(undefined), 200);
        }, 100);
      }
      return;
    }
    const activeGrip = held;
    function pulse(deep: boolean) {
      if (grip.current !== activeGrip || activeGrip.mode !== "press") return;
      show(deep);
      if (!soft) cheekTimer.current = setTimeout(() => pulse(!deep), deep ? 275 : 155);
    }
    pulse(true);
  }

  function beginCheek(event: PointerEvent<HTMLButtonElement>, side: CheekSide) {
    if (event.button !== 0 || grip.current) return;
    const width = canvas.current?.getBoundingClientRect().width;
    if (!width) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    clearTimeout(cheekTimer.current);
    const held: CheekGrip = {
      id: event.pointerId, side, startX: event.clientX, startY: event.clientY,
      scale: SPRITE_WIDTH / width, pixels: 0, mode: "pending",
    };
    grip.current = held;
    setCheekPose({ side, pixels: 0, phase: "grab" });
    cheekTimer.current = setTimeout(() => {
      if (grip.current !== held) return;
      held.mode = "press";
      playPress(side, held);
    }, PRESS_HOLD_MS);
  }

  function moveCheek(event: PointerEvent<HTMLButtonElement>) {
    const held = grip.current;
    if (held?.id !== event.pointerId) return;
    const dx = (event.clientX - held.startX) * held.scale;
    const dy = (event.clientY - held.startY) * held.scale;
    const pixels = Math.max(0, Math.min(13, Math.round(dx * held.side)));
    if (held.mode !== "drag") {
      if (pixels < 2 && Math.hypot(dx, dy) < 5) return;
      clearTimeout(cheekTimer.current);
      held.mode = "drag";
    } else if (held.pixels === pixels) return;
    held.pixels = pixels;
    setCheekPose({ side: held.side, pixels, phase: "grab" });
  }

  function endCheek(event: PointerEvent<HTMLButtonElement>, canceled = false) {
    const held = grip.current;
    if (held?.id !== event.pointerId) return;
    grip.current = undefined;
    clearTimeout(cheekTimer.current);
    if (canceled || (held.mode === "drag" && held.pixels < 3)) {
      setCheekPose(undefined);
    } else if (held.mode === "drag") {
      reactToPull(held.side);
    } else if (held.mode === "press") {
      setCheekPose({ side: held.side, deep: false, phase: "press" });
      cheekTimer.current = setTimeout(() => setCheekPose(undefined), 110);
    } else {
      playPress(held.side);
    }
  }

  return <div className="focus-orchard-assistant" data-pose={pose} data-frame={visibleIndex}
    data-blink={!artwork?.legacy && visibleIndex > 0 && visibleIndex < 4 ? visibleIndex : undefined}
    data-atlas={artwork ? "ready" : undefined} data-clone={clone || undefined} data-cheek-state={cheekPose?.phase}>
    <div className="focus-assistant-sprite">
      <canvas ref={canvas} width={SPRITE_WIDTH * ART_SCALE} height={SPRITE_HEIGHT * ART_SCALE} role="img" aria-label={skin.name} />
      {artwork?.cheeks && cheekSides.map(side => {
        const label = t(side < 0 ? "{0} 왼쪽 볼 누르기 또는 당기기" : "{0} 오른쪽 볼 누르기 또는 당기기", [skin.name]);
        return <button key={side} type="button" className="focus-assistant-cheek" data-side={side}
          aria-label={label} aria-keyshortcuts="Space Enter"
          style={{ left: (side < 0 ? face.left : face.right) / SPRITE_WIDTH * 100 + "%", top: face.y / SPRITE_HEIGHT * 100 + "%" }}
          onPointerDown={event => beginCheek(event, side)} onPointerMove={moveCheek}
          onPointerUp={event => endCheek(event)} onPointerCancel={event => endCheek(event, true)}
          onLostPointerCapture={event => endCheek(event, true)}
          onKeyDown={event => {
            if (event.key !== " ") return;
            event.preventDefault();
            if (!event.repeat && !grip.current) playPress(side);
          }}
          onClick={event => {
            if (event.detail !== 0 || grip.current) return;
            clearTimeout(cheekTimer.current);
            if (reducedMotion()) {
              reactToPull(side);
            } else {
              setCheekPose({ side, pixels: 9, phase: "grab" });
              cheekTimer.current = setTimeout(() => reactToPull(side), 190);
            }
          }} />;
      })}
    </div>
    <span>{skin.name}</span>
  </div>;
}
