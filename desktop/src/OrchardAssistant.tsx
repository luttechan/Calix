import cloneAtlas from "./assets/orchard-clone-motion.png";
import cloneCare from "./assets/orchard-clone-care.png";
import motionPack from "./assets/orchard-pack-motion.bin?url";
import carePack from "./assets/orchard-pack-care.bin?url";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { rpc } from "./bridge";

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

const SPRITE_WIDTH = 57;
const SPRITE_HEIGHT = 72;
// Both characters use the same orchard shadows, with room for pink hair and red accents.
const orchardColors = [
  [25, 31, 47], [36, 39, 56], [49, 48, 67], [62, 55, 74], [76, 64, 83],
  [93, 74, 94], [115, 89, 108], [140, 107, 121], [169, 133, 143], [200, 164, 166],
  [218, 181, 179], [234, 199, 192], [246, 217, 207], [255, 234, 220], [255, 245, 232],
  [94, 52, 80], [124, 62, 95], [152, 75, 111], [174, 94, 126], [202, 117, 145],
  [222, 139, 162], [239, 165, 182], [250, 191, 199], [252, 212, 213],
  [107, 49, 65], [143, 57, 74], [178, 67, 88], [202, 84, 103], [223, 110, 122],
  [243, 139, 147], [245, 164, 164], [250, 187, 179],
  [74, 64, 108], [94, 82, 141], [120, 103, 171], [151, 129, 197], [180, 164, 218],
  [78, 102, 130], [104, 137, 157], [134, 169, 175], [171, 199, 196],
  [83, 112, 94], [111, 143, 112], [150, 166, 126],
  [170, 114, 80], [206, 149, 97], [232, 181, 119], [244, 209, 150],
] as const;

function orchardColor(red: number, green: number, blue: number) {
  let result: (typeof orchardColors)[number] = orchardColors[0];
  let nearest = Infinity;
  for (const color of orchardColors) {
    const distance = 0.29 * (red - color[0]) ** 2
      + 0.5 * (green - color[1]) ** 2 + 0.21 * (blue - color[2]) ** 2;
    if (distance < nearest) {
      result = color;
      nearest = distance;
    }
  }
  return result;
}

const framesByAtlas = new WeakMap<HTMLImageElement, Map<number, ImageData>>();

function removeDetachedPixels(pixels: Uint8ClampedArray) {
  const visited = new Uint8Array(SPRITE_WIDTH * SPRITE_HEIGHT);
  let largest: number[] = [];
  for (let start = 0; start < visited.length; start++) {
    if (visited[start] || !pixels[start * 4 + 3]) continue;
    const region = [start];
    visited[start] = 1;
    for (let cursor = 0; cursor < region.length; cursor++) {
      const index = region[cursor];
      const x = index % SPRITE_WIDTH;
      const y = Math.floor(index / SPRITE_WIDTH);
      for (let dy = -1; dy <= 1; dy++) {
        if (y + dy < 0 || y + dy >= SPRITE_HEIGHT) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || x + dx >= SPRITE_WIDTH) continue;
          const next = index + dy * SPRITE_WIDTH + dx;
          if (visited[next] || !pixels[next * 4 + 3]) continue;
          visited[next] = 1;
          region.push(next);
        }
      }
    }
    if (region.length > largest.length) largest = region;
  }
  const silhouette = new Uint8Array(visited.length);
  for (const index of largest) silhouette[index] = 1;
  for (let i = 0; i < silhouette.length; i++) {
    if (!silhouette[i]) pixels[i * 4 + 3] = 0;
  }
}

function spriteFrame(image: HTMLImageElement, cell: number, legacy = false) {
  let frames = framesByAtlas.get(image);
  if (!frames) {
    frames = new Map();
    framesByAtlas.set(image, frames);
  }
  const saved = frames.get(cell);
  if (saved) return saved;

  const raster = document.createElement("canvas");
  raster.width = SPRITE_WIDTH;
  raster.height = SPRITE_HEIGHT;
  const ctx = raster.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  const column = cell % 5;
  const left = Math.floor(column * image.width / 5);
  const right = Math.floor((column + 1) * image.width / 5);
  const rowHeight = image.height / (legacy ? 2 : 4);
  const row = Math.floor(cell / 5);
  ctx.imageSmoothingQuality = "high";

  const margin = 2;
  const cellWidth = right - left;
  const scale = Math.min((SPRITE_WIDTH - 2 * margin) / cellWidth, (SPRITE_HEIGHT - 2 * margin) / rowHeight);
  const width = Math.floor(cellWidth * scale);
  const height = Math.floor(rowHeight * scale);
  ctx.drawImage(image, left, row * rowHeight, cellWidth, rowHeight,
    Math.floor((SPRITE_WIDTH - width) / 2), SPRITE_HEIGHT - margin - height, width, height);

  const frame = ctx.getImageData(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  const pixels = frame.data;
  const original = new Uint8ClampedArray(pixels);
  const rowStride = SPRITE_WIDTH * 4;
  const opaque = new Uint8Array(SPRITE_WIDTH * SPRITE_HEIGHT);
  for (let i = 0; i < opaque.length; i++) opaque[i] = pixels[i * 4 + 3] >= 176 ? 1 : 0;

  // Ink the silhouette on the same lattice as the fruit and drop stray matte pixels.
  for (let y = 0; y < SPRITE_HEIGHT; y++) {
    for (let x = 0; x < SPRITE_WIDTH; x++) {
      const index = y * SPRITE_WIDTH + x;
      const offset = index * 4;
      const neighbors = (x > 0 ? opaque[index - 1] : 0)
        + (x + 1 < SPRITE_WIDTH ? opaque[index + 1] : 0)
        + (y > 0 ? opaque[index - SPRITE_WIDTH] : 0)
        + (y + 1 < SPRITE_HEIGHT ? opaque[index + SPRITE_WIDTH] : 0);
      pixels[offset + 3] = opaque[index] && neighbors >= 2 ? 255 : 0;
      if (!pixels[offset + 3]) continue;
      // Keep enough contrast around the reference character's eyes and expression.
      const face = y >= 17 && y <= 39 && x >= 16 && x <= 47;
      const value = (channel: number) => {
        const color = offset + channel;
        const center = original[color];
        if (neighbors !== 4) return center;
        const adjacent = (original[color - 4] + original[color + 4] + original[color - rowStride] + original[color + rowStride]) / 4;
        return Math.min(255, Math.max(0, center + (center - adjacent) * (face ? 0.66 : 0.36)));
      };
      const [red, green, blue] = orchardColor(value(0), value(1), value(2));
      pixels[offset] = red;
      pixels[offset + 1] = green;
      pixels[offset + 2] = blue;
    }
  }
  removeDetachedPixels(pixels);
  if (!legacy) {
    // Anchor each separately drawn cel at the soles, keeping hair and props in bounds.
    let bottom = -1, leftEdge = SPRITE_WIDTH, rightEdge = 0;
    let heel = SPRITE_WIDTH, toe = 0;
    for (let y = SPRITE_HEIGHT - 1; y >= 0; y--) {
      for (let x = 0; x < SPRITE_WIDTH; x++) {
        if (!pixels[y * rowStride + x * 4 + 3]) continue;
        if (bottom < 0) bottom = y;
        leftEdge = Math.min(leftEdge, x);
        rightEdge = Math.max(rightEdge, x);
        if (bottom - y < 4) {
          heel = Math.min(heel, x);
          toe = Math.max(toe, x);
        }
      }
    }
    if (bottom >= 0) {
      const dx = Math.max(-leftEdge, Math.min(SPRITE_WIDTH - 1 - rightEdge,
        Math.round((SPRITE_WIDTH - 1 - heel - toe) / 2)));
      const dy = SPRITE_HEIGHT - margin - 1 - bottom;
      const source = pixels.slice();
      pixels.fill(0);
      for (let y = 0; y <= bottom; y++) {
        pixels.set(source.subarray(y * rowStride + leftEdge * 4, y * rowStride + (rightEdge + 1) * 4),
          (y + dy) * rowStride + (leftEdge + dx) * 4);
      }
    }
  }
  frames.set(cell, frame);
  return frame;
}


export type AssistantFrames = { images: HTMLImageElement[]; legacy: boolean };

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
  const hash = await crypto.subtle.digest("SHA-256", await artwork.arrayBuffer());
  const key = await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["decrypt"]);
  const response = await fetch(path);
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
export function preloadClone() {
  return defaults ??= Promise.all([decode(cloneAtlas), decode(cloneCare)]).then(images => {
    spriteFrame(images[0], 0);
    return { images, legacy: false };
  });
}

export async function preloadPack(original: Blob): Promise<AssistantFrames> {
  try {
    const images = await Promise.all([motionPack, carePack].map(async path => decode(await unlockAssistantAsset(original, path))));
    spriteFrame(images[0], 0);
    return { images, legacy: false };
  } catch {
    return { images: [await decode(original)], legacy: true };
  }
}

// Sheet A: blink, watering, food, gestures. Sheet B: breathing, pats, pinch, celebration.
const actions: Record<CareAction, number[]> = {
  water: [5,6,7,8,8,8,7,6,9,35,36,37,38,39],
  feed: [10,11,12,12,13,13,14,35,36,37,38,39],
  pet: [25,26,15,27,28,29,16,28,27,28,29,28,27,26,25],
  cheek: [30,17,31,32,33,18,34,35,36,19,37,38,39],
};
const idle = [0,20,21,22,23,24,23,22,21,20,0,1,2,3,4];
const idleMs = [570,240,230,240,240,550,240,230,230,220,380,55,92,65,300];
const legacyPose: Pose[] = ["idle","idle","idle","idle","idle","can","can","pour","pour","can",
  "basket","basket","offer","offer","cheer","pat","pat","pull","pull","cheer"];

export function OrchardAssistant({ skin, artwork, reaction }: {
  skin: AssistantSkin;
  artwork?: AssistantFrames;
  reaction?: CareReaction;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [index,setIndex] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function reset() {
      clearTimeout(timer);
      setIndex(0);
      if (!document.hidden && !media.matches && !document.documentElement.hasAttribute("data-reduce-motion")) {
        timer = setTimeout(()=>play(1),idleMs[0]);
      }
    }
    function play(i: number, sequence?: number[]) {
      if (sequence && i >= sequence.length) return reset();
      setIndex((sequence ?? idle)[i]);
      timer = setTimeout(()=>play(sequence ? i+1 : (i+1)%idle.length, sequence),sequence ? 82 : idleMs[i]);
    }
    if (reaction && !media.matches && !document.documentElement.hasAttribute("data-reduce-motion")) {
      play(0,actions[reaction.action]);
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
  },[reaction]);
  const pose = legacyPose[index] ?? (index < 25 ? "idle" : index < 30 ? "pat" : index < 35 ? "pull" : "cheer");
  useLayoutEffect(()=>{
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0,0,SPRITE_WIDTH,SPRITE_HEIGHT);
    if (!artwork) {
      if (!skin.atlasBytes && skin !== cloneAssistant) {
        ctx.save(); ctx.translate(2,12); ctx.scale(1.21,1.35); paint(ctx,skin,pose); ctx.restore();
      }
      return;
    }
    const frame = artwork.legacy ? spriteFrame(artwork.images[0],poseCells[pose],true)
      : spriteFrame(artwork.images[Math.floor(index/20)],index%20);
    if (frame) ctx.putImageData(frame,0,0);
  },[index,artwork,pose,skin]);
  return <div className="focus-orchard-assistant" data-pose={pose} data-frame={index}
    data-blink={!artwork?.legacy && index>0 && index<4 ? index : undefined}
    data-atlas={artwork ? "ready" : undefined}>
    <canvas ref={canvas} width={SPRITE_WIDTH} height={SPRITE_HEIGHT} role="img" aria-label={skin.name} />
    <span>{skin.name}</span>
  </div>;
}
