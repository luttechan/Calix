import { sheets } from "./companion/celBounds";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { rpc } from "./bridge";
import { decodeSheetImage, sheetWidth, sheetHeight, type SheetImage } from "./artworkBudget";
import { onPerformanceChange, performanceMode, usePerformanceMode } from "./performanceMode";
import { t } from "./i18n";
import {
  RETURN_STEP, cheekFrame, choreography, idleSequence, spriteCell,
  type Beat, type CareReaction, type CheekPose, type CheekSide,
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

// The tracks share an idle sheet. Cheek reactions are warmed after first paint.
// Other art is decoded only for the active gesture, including the walk back.
const assets = import.meta.glob<string>("./assets/orchard-companion-*-cel*.png", { eager: true, query: "?url", import: "default" });
type Role = keyof typeof sheets;

function buildCast(role: Role) {
  const cache = new Map<number, SheetImage>();
  const pending = new Map<number, Promise<SheetImage>>();
  const limit = { standard: 9, balanced: 6, low: 5 }[performanceMode()];
  function request(index: number) {
    const ready = cache.get(index);
    if (ready) {
      cache.delete(index);
      cache.set(index,ready);
      return Promise.resolve(ready);
    }
    const wait = pending.get(index);
    if (wait) return wait;
    const src = assets[`./assets/orchard-companion-${role}-cel${index}.png`];
    if (!src) return Promise.reject(new Error("Missing assistant sheet"));
    const current = decodeSheetImage(async () => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    }).then(({image}) => {
      cache.set(index,image);
      for (const key of cache.keys()) {
        if (cache.size <= limit) break;
        if (key !== 0 && key !== 6 && key !== 7) cache.delete(key);
      }
      return image;
    }).finally(() => pending.delete(index));
    pending.set(index,current);
    return current;
  }
  return { role, request, cache };
}
export type AssistantFrames = ReturnType<typeof buildCast>;
let retained: AssistantFrames | undefined;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;
function forgetCast() {
  clearTimeout(releaseTimer);
  retained = undefined;
}
onPerformanceChange(forgetCast);

export function peekCast(role: Role) {
  return retained?.role === role && retained.cache.has(0) ? retained : undefined;
}

export async function preloadCast(role: Role) {
  clearTimeout(releaseTimer);
  const cast = retained?.role === role ? retained : retained = buildCast(role);
  await cast.request(0);
  return cast;
}

export function releaseCast() {
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(forgetCast, performanceMode() === "low" ? 4_000 : 30_000);
}

function drawCel(ctx: CanvasRenderingContext2D, role: Role, image: SheetImage, sheet: number, cell: number) {
  const [w,h,boxes] = sheets[role][sheet];
  const [x,y,width,height,footX,footY] = boxes[cell];
  const rx = sheetWidth(image) / w, ry = sheetHeight(image) / h;
  const group = cell < 4 ? boxes.slice(0,4) : boxes.slice(4);
  // Scale the four frames together so a bow doesn't enlarge the face.
  const uniform = Math.min(
    ...group.map(b => (SPRITE_HEIGHT - 2 * FOOT_MARGIN) / b[3]),
    ...group.map(b => (SPRITE_WIDTH - 1) / b[2]),
  );
  const left = Math.max(0, Math.min(SPRITE_WIDTH - width * uniform,SPRITE_WIDTH / 2 - footX * uniform));
  const lift = sheet === 8 && cell === 6 ? 10 : 0;
  const top = SPRITE_HEIGHT - FOOT_MARGIN - lift - footY * uniform;
  ctx.drawImage(image,x*rx,y*ry,width*rx,height*ry,left,top,width*uniform,height*uniform);
}

const still: Beat = { cell: 0, ms: 0 };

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
// Fixed in game coordinates so the press target stays under the cursor.
const cloneFace = [[29, 36], [47, 36]] as const;
const ganaFace = [[29, 37], [47, 37]] as const;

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
  const face = clone ? cloneFace : ganaFace;
  const playingCheek = Boolean(cheekPose);
  const visibleIndex = playingCheek ? 0 : beat.cell;
  const returnStep = visibleIndex >= RETURN_STEP && visibleIndex < RETURN_STEP + 4;
  const illustratedArt = !!artwork;
  const celIndex = returnStep ? visibleIndex - RETURN_STEP + 4 : visibleIndex;
  const cheekCel = cheekFrame(cheekPose);

  useEffect(() => () => clearTimeout(cheekTimer.current), []);
  useEffect(() => {
    // Keep a care action received during the first paint until its actual frame is available.
    if (playingCheek) return;
    const { loop, delays } = idleSequence(clone);
    let alive = true;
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
    const scene = fresh ? choreography(reaction, clone) : undefined;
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
    if (scene) {
      const beats = reducedMotion() ? [{ cell: scene.keyCell, ms: 650 }] : scene.beats;
      const pages = Array.from(new Set(beats.map(b => spriteCell(b.cell).sheet)));
      if (!artwork || pages.every(p => artwork.cache.has(p))) play(beats);
      else {
        setBeat(still);
        void Promise.allSettled(pages.map(artwork.request)).then(() => {
          if (alive && !document.hidden) play(beats);
        });
      }
    } else reset();
    const observer = new MutationObserver(reset);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-reduce-motion"]});
    media.addEventListener("change",reset);
    document.addEventListener("visibilitychange",reset);
    return () => {
      alive = false;
      clearTimeout(timer);
      observer.disconnect();
      media.removeEventListener("change",reset);
      document.removeEventListener("visibilitychange",reset);
    };
  }, [reaction, playingCheek, artwork, clone, onContact]);
  const pose: Pose = celIndex >= 64 ? "cheer" : celIndex < 4 ? "idle" : celIndex < 8 ? "step" :
    celIndex < 12 ? "cheer" : celIndex < 16 ? "pour" : celIndex < 20 ? "pat" :
    celIndex < 32 ? "cheer" : celIndex < 48 ? "offer" : "pull";

  useEffect(() => {
    if (!artwork) return;
    const handle = setTimeout(() => {
      void Promise.allSettled([artwork.request(6),artwork.request(7)]);
    }, 140);
    return () => clearTimeout(handle);
  }, [artwork]);

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(artWidth / SPRITE_WIDTH, 0, 0, artHeight / SPRITE_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.imageSmoothingQuality = "high";
    if (artwork) {
      const {sheet,cell} = spriteCell(visibleIndex,cheekCel);
      const image = artwork.cache.get(sheet);
      if (image) drawCel(ctx,artwork.role,image,sheet,cell);
      else {
        const idle = artwork.cache.get(0);
        if (idle) drawCel(ctx,artwork.role,idle,0,0);
        let active = true;
        void artwork.request(sheet).then(next => {
          if (!active) return;
          ctx.clearRect(0,0,SPRITE_WIDTH,SPRITE_HEIGHT);
          drawCel(ctx,artwork.role,next,sheet,cell);
        }).catch(()=>{});
        return () => { active=false; };
      }
    } else {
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
    data-blink={illustratedArt && blinking ? visibleIndex : undefined}
    data-atlas={artwork ? "ready" : undefined} data-clone={clone || undefined} data-cheek-state={cheekPose?.phase}>
    <div className="focus-assistant-sprite">
      <canvas ref={canvas} width={artWidth} height={artHeight}
        style={{ aspectRatio: SPRITE_WIDTH + " / " + SPRITE_HEIGHT }} role="img" aria-label={name} />
      {artwork && cheekSides.map((side, i) => {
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
