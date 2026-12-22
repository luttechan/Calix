import cloneAtlas from "./assets/orchard-clone-motion.png";
import cloneSnacks from "./assets/orchard-clone-snacks.png";
import cloneCare from "./assets/orchard-clone-care.png";
import cloneCheeks from "./assets/orchard-clone-cheeks.png";
import motionPack from "./assets/orchard-pack-motion.bin?url";
import carePack from "./assets/orchard-pack-care.bin?url";
import cheeksPack from "./assets/orchard-pack-cheeks.bin?url";
import snackPack from "./assets/orchard-pack-idle.bin?url";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { rpc } from "./bridge";
import { decodeSheetImage, sheetWidth, sheetHeight, type SheetImage } from "./artworkBudget";
import { onPerformanceChange, performanceMode, usePerformanceMode } from "./performanceMode";
import { t } from "./i18n";
import {
  RETURN_STEP, cheekFrame, choreography, idleSequence, spriteCell,
  type Beat, type CareAction, type CareReaction, type CheekPose, type CheekSide,
} from "./assistantMotion";

export type { CareAction, CareReaction } from "./assistantMotion";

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
const FOOT_MARGIN = 3;
const PRESS_HOLD_MS = 180;

type SpriteFrame = {
  sourceX: number; sourceY: number; sourceWidth: number; sourceHeight: number;
  x: number; y: number; width: number; height: number;
};
const framesByAtlas = new WeakMap<HTMLImageElement, Map<number, SpriteFrame>>();

function legacyFrame(image: HTMLImageElement, cell: number) {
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
  const sourceHeight = image.height / 2;
  const sourceY = Math.floor(cell / 5) * sourceHeight;
  const scale = Math.min((SPRITE_WIDTH - 2 * FOOT_MARGIN) / sourceWidth, (SPRITE_HEIGHT - 2 * FOOT_MARGIN) / sourceHeight);
  const width = Math.floor(sourceWidth * scale);
  const height = Math.floor(sourceHeight * scale);
  const frame = {
    sourceX, sourceY, sourceWidth, sourceHeight, width, height,
    x: Math.floor((SPRITE_WIDTH - width) / 2),
    y: SPRITE_HEIGHT - FOOT_MARGIN - height,
  };
  frames.set(cell, frame);
  return frame;
}

export type AssistantFrames =
  | { images: SheetImage[]; legacy: false; cheeks?: SheetImage; preview?: true }
  | { images: [HTMLImageElement]; legacy: true; cheeks?: never; preview?: never };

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
  const magic = new Uint8Array(image, 0, Math.min(12, image.byteLength));
  const webp = String.fromCharCode(...magic.slice(8)) === "WEBP";
  return new Blob([image], { type: webp ? "image/webp" : "image/png" });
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

async function decodeAtlas(source: string | Blob) {
  return (await decodeSheetImage(() => decode(source))).image;
}

type OnPreview = (frames: AssistantFrames) => void;

function showPreview(motion: Promise<SheetImage>, ready?: OnPreview) {
  if (!ready || performanceMode() === "standard") return;
  void motion.then(image => ready({ images: [image], legacy: false, preview: true })).catch(() => {});
}

let defaults: Promise<AssistantFrames> | undefined;
let firstSheet: Promise<SheetImage> | undefined;
let cloneFrames: AssistantFrames | undefined;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

function forgetClone() {
  clearTimeout(releaseTimer);
  cloneFrames = undefined;
  firstSheet = undefined;
  defaults = undefined;
}
onPerformanceChange(forgetClone);

export function peekCloneFrames() { return cloneFrames; }

export function releaseClone() {
  clearTimeout(releaseTimer);
  if (performanceMode() === "low") {
    // Keep quick switches between the orchard and the room warm.
    releaseTimer = setTimeout(forgetClone, 5_000);
  }
}

export function preloadClone(onPreview?: OnPreview) {
  clearTimeout(releaseTimer);
  if (defaults) {
    if (firstSheet) showPreview(firstSheet, onPreview);
    return defaults;
  }
  firstSheet = decodeAtlas(cloneAtlas);
  showPreview(firstSheet, onPreview);
  const request: Promise<AssistantFrames> = Promise.all([
    Promise.all([firstSheet, decodeAtlas(cloneCare), decodeAtlas(cloneSnacks)]),
    decodeAtlas(cloneCheeks).catch(() => undefined),
  ]).then(([images, cheeks]) => {
    const result: AssistantFrames = { images, legacy: false, cheeks };
    if (defaults === request) {
      firstSheet = undefined;
      cloneFrames = result;
    }
    return result;
  }).catch(error => {
    if (defaults === request) forgetClone();
    throw error;
  });
  defaults = request;
  return request;
}

export async function preloadPack(original: Blob, onPreview?: OnPreview): Promise<AssistantFrames> {
  const key = assistantAssetKey(original);
  const load = async (path: string) => decodeAtlas(await decryptAssistantAsset(await key, path));
  try {
    const files = [motionPack, carePack, cheeksPack, snackPack];
    // Validate the whole pack before showing its first frame. A legacy fallback must never mix revisions.
    const sheets = !onPreview || performanceMode() === "standard"
      ? files.map(load)
      : (await Promise.all(files.map(async path => decryptAssistantAsset(await key, path)))).map(decodeAtlas);
    showPreview(sheets[0], onPreview);
    const [motion, care, cheeks, snacks] = await Promise.all(sheets);
    return { images: [motion, care, snacks], legacy: false, cheeks };
  } catch {
    const image = await decode(original);
    legacyFrame(image, 0);
    return { images: [image], legacy: true };
  }
}

const legacyActions: Partial<Record<CareAction, number[]>> = {
  water: [5,6,7,8,8,8,7,6,9,9],
  feed: [10,11,12,12,13,13,14,14],
  pet: [25,26,27,28,29,29,28,27,26,25],
  cheek: [30,31,32,33,34,34,31,30],
};
const still: Beat = { cell: 0, ms: 0 };
const idle = [0,20,21,22,23,24,23,22,21,20,0,1,2,3,4];
const idleMs = [570,240,230,240,240,550,240,230,230,220,380,55,92,65,300];
const legacyPose: Pose[] = ["idle","idle","idle","idle","idle","can","can","pour","pour","can",
  "basket","basket","offer","offer","cheer","pat","pat","pull","pull","cheer"];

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
// Centers in sprite coordinates. Cloné's head is tilted toward her raised hand.
const cloneFace = [[34.5, 44], [49.5, 42]] as const;
const ganaFace = [[30, 46.5], [47, 46]] as const;
const legacyFace = [[30, 45], [49, 45]] as const;

function reducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.hasAttribute("data-reduce-motion");
}

export function OrchardAssistant({ skin, artwork, reaction, onContact }: {
  skin: AssistantSkin;
  artwork?: AssistantFrames;
  reaction?: CareReaction;
  onContact?: (reaction: CareReaction) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const name = t(skin.name);
  const mode = usePerformanceMode();
  const maxWidth = SPRITE_WIDTH * (mode === "low" ? 2 : mode === "balanced" ? 3 : 4);
  const [artWidth, setArtWidth] = useState(maxWidth);
  const artHeight = Math.round(artWidth * SPRITE_HEIGHT / SPRITE_WIDTH);
  // In a compact room the actor can be less than a third of a full cel.
  // Keep two samples per display pixel for crisp eyes and antialiased edges,
  // up to the full artwork resolution.
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el?.closest(".home-actor")) { setArtWidth(maxWidth); return; }
    const fit = () => {
      const width = Math.round(2 * el.clientWidth * (window.devicePixelRatio || 1));
      if (width > 0) setArtWidth(Math.min(maxWidth, width));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [maxWidth]);
  const [beat, setBeat] = useState<Beat>(still);
  const [cheekPose, setCheekPose] = useState<CheekPose>();
  const cheekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const playedReaction = useRef<CareReaction | undefined>(undefined);
  const grip = useRef<CheekGrip | undefined>(undefined);
  const clone = skin === cloneAssistant;
  const face = clone ? cloneFace : artwork?.legacy ? legacyFace : ganaFace;
  const playingCheek = Boolean(cheekPose);
  const visibleIndex = playingCheek ? 0 : beat.cell;
  const returnStep = visibleIndex >= RETURN_STEP;
  const illustratedArt = artwork && !artwork.legacy;
  const waitingForArt = Boolean(artwork?.preview);
  const celIndex = returnStep ? visibleIndex - RETURN_STEP + 4 : visibleIndex;
  const cheekCel = cheekFrame(cheekPose);

  useEffect(() => () => clearTimeout(cheekTimer.current), []);
  useEffect(() => {
    // Keep a care action received during the first paint until its actual frame is available.
    if (playingCheek || waitingForArt) return;
    const { loop, delays } = illustratedArt ? idleSequence(clone) : { loop: idle, delays: idleMs };
    let timer: ReturnType<typeof setTimeout>;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function reset() {
      clearTimeout(timer);
      setBeat(still);
      if (!document.hidden && !reducedMotion()) timer = setTimeout(() => rest(1), delays[0]);
    }
    function rest(i: number) {
      setBeat({ cell: loop[i], ms: delays[i] });
      timer = setTimeout(() => rest((i + 1) % loop.length), delays[i]);
    }
    const fresh = reaction && reaction !== playedReaction.current && !document.hidden;
    playedReaction.current = reaction;
    const scene = fresh && illustratedArt ? choreography(reaction, clone) : undefined;
    // Fire once on the drawn contact frame, even when a pat uses that frame twice.
    let contact = reaction && (reaction.action === "feed" || reaction.action === "water" || reaction.action === "pet")
      ? reaction : undefined;
    function play(beats: Beat[], i = 0) {
      if (i === beats.length) return reset();
      setBeat(beats[i]);
      if (contact && (!scene || beats[i].cell === scene.keyCell)) {
        onContact?.(contact);
        contact = undefined;
      }
      timer = setTimeout(() => play(beats, i + 1), beats[i].ms);
    }
    const beats = scene?.beats ?? (fresh && legacyActions[reaction.action]?.map(cell => ({ cell, ms: 82 })));
    if (beats && !reducedMotion()) play(beats);
    else if (scene) play([{ cell: scene.keyCell, ms: 650 }]);
    else reset();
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
  }, [reaction, playingCheek, waitingForArt, illustratedArt, clone, onContact]);
  const pose: Pose = illustratedArt ? (celIndex < 4 ? "idle" : celIndex < 8 ? "step" :
    celIndex < 12 ? "cheer" : celIndex < 16 ? "pour" : celIndex < 20 ? "pat" :
    celIndex < 32 ? "cheer" : celIndex < 48 ? "offer" : "pull") : visibleIndex >= 40 ? "idle" : legacyPose[visibleIndex] ?? (visibleIndex < 25 ? "idle" : visibleIndex < 30 ? "pat" : visibleIndex < 35 ? "pull" : "cheer");

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(artWidth / SPRITE_WIDTH, 0, 0, artHeight / SPRITE_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.imageSmoothingQuality = "high";
    if (artwork && !artwork.legacy) {
      const motion = artwork.images[0];
      const hasReturn = sheetHeight(motion) * SPRITE_WIDTH * 4 === 5 * sheetWidth(motion) * SPRITE_HEIGHT;
      const frame = spriteCell(visibleIndex, cheekCel, hasReturn);
      const sheet = frame.sheet === 3 ? artwork.cheeks : artwork.images[frame.sheet];
      const image = sheet ?? motion;
      const w = sheetWidth(image) / 4;
      const h = sheetHeight(image) / (image === motion && hasReturn ? 5 : 4);
      const cell = sheet ? frame.cell : 0;
      if (frame.flip) {
        ctx.translate(SPRITE_WIDTH, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(image, cell % 4 * w, Math.floor(cell / 4) * h, w, h, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    } else if (artwork) {
      const image = artwork.images[0];
      const frame = legacyFrame(image, poseCells[pose]);
      ctx.drawImage(image, frame.sourceX, frame.sourceY, frame.sourceWidth, frame.sourceHeight,
        frame.x, frame.y, frame.width, frame.height);
    } else if (!skin.atlasBytes) {
      ctx.save();
      ctx.translate(3, 16);
      ctx.scale(1.61, 1.8);
      paint(ctx, skin, pose);
      ctx.restore();
    }
  }, [visibleIndex, artwork, pose, skin, cheekCel, artWidth, artHeight]);

  function reactToPull(side: CheekSide) {
    function showExpression() {
      setCheekPose({ side, pixels: 0, phase: "upset" });
      if (reducedMotion()) {
        cheekTimer.current = setTimeout(() => setCheekPose(undefined), 1150);
      } else {
        cheekTimer.current = setTimeout(() => {
          setCheekPose({ side, pixels: 0, phase: "recover" });
          cheekTimer.current = setTimeout(() => setCheekPose(undefined), clone ? 360 : 700);
        }, 650);
      }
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

  const blinking = visibleIndex === 1 || visibleIndex === 2;
  return <div className="focus-orchard-assistant" data-pose={pose} data-frame={visibleIndex}
    style={!playingCheek && beat.approach ? { translate: `calc(var(--assistant-reach, 0px) * ${beat.approach}) 0` } : undefined}
    data-blink={!artwork?.legacy && blinking ? visibleIndex : undefined}
    data-atlas={artwork ? "ready" : undefined} data-clone={clone || undefined} data-cheek-state={cheekPose?.phase}>
    <div className="focus-assistant-sprite">
      <canvas ref={canvas} width={artWidth} height={artHeight}
        style={{ aspectRatio: SPRITE_WIDTH + " / " + SPRITE_HEIGHT }} role="img" aria-label={name} />
      {artwork?.cheeks && cheekSides.map((side, i) => {
        const [x, y] = face[i];
        const label = t(side < 0 ? "{0} 왼쪽 볼 누르기 또는 당기기" : "{0} 오른쪽 볼 누르기 또는 당기기", [name]);
        return <button key={side} type="button" className="focus-assistant-cheek" data-side={side}
          aria-label={label} aria-keyshortcuts="Space Enter"
          style={{ left: x / SPRITE_WIDTH * 100 + "%", top: y / SPRITE_HEIGHT * 100 + "%" }}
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
    <span>{name}</span>
  </div>;
}
