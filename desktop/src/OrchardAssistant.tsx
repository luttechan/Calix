import { ACTOR_HEIGHT as SPRITE_HEIGHT, ACTOR_WIDTH as SPRITE_WIDTH, actorFrame, readRegistration, type Actor as Role } from "./companion/celBounds";
import { followPointer, newGaze, type Gaze } from "./companion/gaze";
import { paintGaze } from "./companion/gazeArt";
import layoutUrl from "./assets/orchard-companion-poses.json?url&no-inline";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { rpc } from "./bridge";
import { decodeSheetImage, sheetWidth, sheetHeight, type SheetImage } from "./artworkBudget";
import { onPerformanceChange, performanceMode, usePerformanceMode } from "./performanceMode";
import { t } from "./i18n";
import {
  RETURN_STEP, cheekFrame, choreography, idleSequence, quietPose, spriteCell,
  type Beat, type CareReaction, type CheekPose, type CheekSide,
} from "./assistantMotion";

export type { CareAction, CareReaction } from "./assistantMotion";

export type AssistantSkin = {
  name: string;
  style: "twintails" | "longhair" | "sidepony";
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
const assets = import.meta.glob<string>("./assets/orchard-companion-*-pose*.png", { eager: true, query: "?url", import: "default" });
type Tables = ReturnType<typeof readRegistration>;
const registration = new WeakMap<SheetImage, Tables>();

async function loadTables() {
  const response = await fetch(layoutUrl, { cache: "no-store" });
  if (!response.ok) throw new Error("Missing Companion frame layout");
  return readRegistration(await response.json());
}

function buildCast(role: Role) {
  const cache = new Map<number, SheetImage>();
  const pending = new Map<number, Promise<SheetImage>>();
  const limit = { standard: 6, balanced: 5, low: 4 }[performanceMode()];
  let tables: Promise<Tables> | undefined;
  function request(index: number) {
    const ready = cache.get(index);
    if (ready) {
      cache.delete(index);
      cache.set(index,ready);
      return Promise.resolve(ready);
    }
    const wait = pending.get(index);
    if (wait) return wait;
    const src = assets[`./assets/orchard-companion-${role}-pose${index}.png`];
    if (!src) return Promise.reject(new Error("Missing assistant sheet"));
    tables ??= loadTables().catch(error => { tables = undefined; throw error; });
    const current = Promise.all([tables, decodeSheetImage(async () => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    })]).then(([layout, {image}]) => {
      const [w, h] = layout[role][index];
      if (Math.abs(sheetWidth(image) * h - sheetHeight(image) * w) > Math.max(w, h)) {
        throw new Error("Companion sprite size mismatch");
      }
      registration.set(image, layout);
      cache.set(index,image);
      for (const key of cache.keys()) {
        if (cache.size <= limit) break;
        if (key !== 0 && key !== 3 && key !== 5) cache.delete(key);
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

type DisplayCel = { role: Role; image: SheetImage; sheet: number; cell: number };

export function CastPrint({role}: {role:Role}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    let mounted = true;
    const ctx = canvas.current?.getContext("2d");
    ctx?.setTransform(3, 0, 0, 3, 0, 0);
    if (ctx) ctx.imageSmoothingQuality = "high";
    ctx?.clearRect(0,0,SPRITE_WIDTH,SPRITE_HEIGHT);
    void preloadCast(role).then(cast=>{
      const image=cast.cache.get(0);
      if(mounted && ctx && image) drawCel(ctx,{role,image,sheet:0,cell:0});
    }).catch(()=>{}); // A missing optional cast does not hide the saved room.
    return ()=>{mounted=false;releaseCast()};
  },[role]);
  return <canvas width={SPRITE_WIDTH * 3} height={SPRITE_HEIGHT * 3} ref={canvas}
    style={{width:"100%",height:"auto",display:"block",imageRendering:"auto"}} aria-hidden/>;
}

const neutral = newGaze();

function drawCel(ctx: CanvasRenderingContext2D, {role, image, sheet, cell}: DisplayCel, gaze?: Gaze) {
  const tables = registration.get(image);
  if (!tables) return;
  const frame = actorFrame(tables, role, sheet, cell);
  const rx = sheetWidth(image) / frame.sheetWidth, ry = sheetHeight(image) / frame.sheetHeight;
  ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  const blit = (cel: typeof frame) => {
    const [x, y, w, h] = cel.source;
    ctx.drawImage(image, x*rx, y*ry, w*rx, h*ry, cel.left, cel.top, cel.width, cel.height);
  };
  if (gaze && sheet === 0 && cell < 4) {
    paintGaze(ctx, role, cell, gaze,
      () => blit(cell === 0 ? frame : actorFrame(tables, role, 0, 0)), () => blit(frame));
  } else blit(frame);
}

type DisplayBeat = Beat & { image?: SheetImage };
const still: DisplayBeat = { cell: 0, ms: 0 };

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
const cloneFace = [[29, 42], [47, 42]] as const;
const ganaFace = [[29, 43], [47, 43]] as const;

function reducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.hasAttribute("data-reduce-motion");
}

export function OrchardAssistant({ skin, artwork, reaction, onContact, onPlayback }: {
  skin: AssistantSkin;
  artwork?: AssistantFrames;
  reaction?: CareReaction;
  onContact?: (reaction: CareReaction) => void;
  onPlayback?: (playing: boolean) => void;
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
  const [beat, setBeat] = useState<DisplayBeat>(still);
  const lastDrawn = useRef<DisplayCel | undefined>(undefined);
  const [cheekPose, setCheekPose] = useState<CheekPose>();
  const cheekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const playedReaction = useRef<CareReaction | undefined>(undefined);
  const grip = useRef<CheekGrip | undefined>(undefined);
  const clone = skin === cloneAssistant;
  const lisette=skin.style==="sidepony";
  const face = lisette?[[29,45],[47,45]] as const:clone ? cloneFace : ganaFace;
  const playingCheek = Boolean(cheekPose);
  const visibleIndex = playingCheek ? 0 : beat.cell;
  const returnStep = visibleIndex >= RETURN_STEP && visibleIndex < RETURN_STEP + 4;
  const illustratedArt = !!artwork;
  const celIndex = returnStep ? visibleIndex - RETURN_STEP + 4 : visibleIndex;
  const cheekCel = cheekFrame(cheekPose);
  const look = useRef<ReturnType<typeof followPointer> | undefined>(undefined);
  const canLook = !playingCheek && !beat.image && visibleIndex < 4;
  useLayoutEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!artwork || !el || !ctx || el.closest(".route-cast")) return;
    const controller = followPointer(el, artwork.role, mode, gaze => {
      const cel = lastDrawn.current;
      if (cel?.role === artwork.role && cel.sheet === 0 && cel.cell < 4 && !grip.current) {
        drawCel(ctx, cel, gaze ?? neutral);
      }
    });
    look.current = controller;
    return () => {
      controller.dispose();
      look.current = undefined;
    };
  }, [artwork, mode]);
  useLayoutEffect(() => look.current?.enable(canLook), [artwork, canLook, mode]);

  // A lost pointer (window switch or OS gesture) must not leave a held
  // expression looping in the background or prevent the next press.
  useEffect(() => {
    function cancelGrip() {
      if (!grip.current) return;
      grip.current = undefined;
      clearTimeout(cheekTimer.current);
      setCheekPose(undefined);
    }
    window.addEventListener("blur", cancelGrip);
    document.addEventListener("visibilitychange", cancelGrip);
    return () => {
      clearTimeout(cheekTimer.current);
      window.removeEventListener("blur", cancelGrip);
      document.removeEventListener("visibilitychange", cancelGrip);
    };
  }, []);
  useEffect(() => {
    if (playingCheek) return;
    const { loop, delays } = idleSequence(clone||lisette);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let alive = true, cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const fresh = reaction && reaction !== playedReaction.current && !document.hidden;
    const scene = fresh ? choreography(reaction, clone, lisette) : undefined;
    let track = reaction?.action === "walk" || reaction?.action === "greet";
    function stopTrack() {
      if (track) onPlayback?.(false);
      track = false;
    }
    function reset() {
      cancelled = true;
      playedReaction.current = reaction;
      clearTimeout(timer);
      stopTrack();
      setBeat(still);
      if (!document.hidden && !reducedMotion()) timer = setTimeout(() => rest(1), delays[0]);
    }
    function rest(i: number) {
      setBeat({ cell: loop[i], ms: delays[i] });
      timer = setTimeout(() => rest((i + 1) % loop.length), delays[i]);
    }
    let contact = reaction && (reaction.action === "feed" || reaction.action === "water" || reaction.action === "pet")
      ? reaction : undefined;
    function play(beats: DisplayBeat[], i = 0) {
      if (!alive || cancelled || document.hidden) return;
      if (i === beats.length) return reset();
      if (!i) {
        playedReaction.current = reaction;
        if (track) onPlayback?.(true);
      }
      setBeat(beats[i]);
      if (contact && beats[i].cell === scene?.keyCell) {
        onContact?.(contact);
        contact = undefined;
      }
      timer = setTimeout(() => play(beats, i + 1), beats[i].ms);
    }
    if (scene && reaction) {
      const beats = reducedMotion() ? [quietPose(reaction.action, scene.keyCell)] : scene.beats;
      if (!artwork) play(beats);
      else {
        // Hold each decoded sheet until the last step finishes. Cheek preloads
        // and other gestures can otherwise evict a frame from the low-memory cache.
        const pages = Array.from(new Set(beats.map(b => spriteCell(b.cell).sheet)));
        void Promise.all(pages.map(artwork.request)).then(images => {
          const loaded = new Map(pages.map((page, i) => [page, images[i]]));
          play(beats.map(b => ({ ...b, image: loaded.get(spriteCell(b.cell).sheet) })));
        }).catch(() => {
          if (alive && !cancelled) reset();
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
      stopTrack();
      observer.disconnect();
      media.removeEventListener("change",reset);
      document.removeEventListener("visibilitychange",reset);
    };
  }, [reaction, playingCheek, artwork, clone, lisette, onContact, onPlayback]);
  const pose: Pose = celIndex >= 64 ? "cheer" : celIndex < 4 ? "idle" : celIndex < 8 ? "step" :
    celIndex < 12 ? "cheer" : celIndex < 16 ? "pour" : celIndex < 20 ? "pat" :
    celIndex < 32 ? "cheer" : celIndex < 48 ? "offer" : "pull";

  useEffect(() => {
    if (!artwork) return;
    const handle = setTimeout(() => {
      const warm = performanceMode() === "standard" ? [3, 5, 4] : [3, 5];
      void Promise.allSettled(warm.map(artwork.request));
    }, 140);
    return () => clearTimeout(handle);
  }, [artwork]);

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(artWidth / SPRITE_WIDTH, 0, 0, artHeight / SPRITE_HEIGHT, 0, 0);
    ctx.imageSmoothingQuality = "high";
    if (artwork) {
      const {sheet,cell} = spriteCell(visibleIndex, cheekCel, artwork.role);
      const image = (!playingCheek && beat.image) || artwork.cache.get(sheet);
      const show = (image: SheetImage) => {
        lastDrawn.current = { role: artwork.role, image, sheet, cell };
        drawCel(ctx, lastDrawn.current, canLook && look.current ? look.current.current() ?? neutral : undefined);
      };
      if (image) show(image);
      else {
        // A delayed cheek sheet must not flash idle in the middle of a pull.
        // Repaint the last valid frame even if a resize cleared the buffer.
        const last = lastDrawn.current;
        const idle = artwork.cache.get(0);
        if (last && last.role === artwork.role) drawCel(ctx, last);
        else if (idle) drawCel(ctx, { role: artwork.role, image: idle, sheet: 0, cell: 0 });
        let active = true;
        void artwork.request(sheet).then(next => { if (active) show(next); }).catch(() => {});
        return () => { active=false; };
      }
    } else {
      lastDrawn.current = undefined;
      ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
      ctx.save();
      ctx.translate(3, 16);
      ctx.scale(1.61, 1.8);
      paint(ctx, skin, pose);
      ctx.restore();
    }
  }, [visibleIndex, artwork, pose, skin, cheekCel, artWidth, artHeight, playingCheek, beat.image, canLook]);

  function reactToPull(side: CheekSide) {
    const finish = () => setCheekPose(undefined);
    const pose = (phase: "recoil" | "upset" | "recover" | "rest") =>
      setCheekPose({ side, pixels: 0, phase });
    if (reducedMotion()) {
      pose("upset");
      cheekTimer.current = setTimeout(finish, 1150);
      return;
    }
    // Lisette laughs it off, Cloné takes a beat, Gana wipes her tears.
    const delays = lisette ? [100, 425, 240, 410] : clone ? [125, 585, 325, 365] : [145, 810, 510, 515];
    const steps = ["recoil", "upset", "recover", "rest"] as const;
    function next(i: number) {
      if (i === steps.length) return finish();
      pose(steps[i]);
      cheekTimer.current = setTimeout(() => next(i + 1), delays[i]);
    }
    next(0);
  }

  function finishPress(side: CheekSide) {
    if (reducedMotion()) return setCheekPose(undefined);
    setCheekPose({ side, pixels: 0, phase: "tapEnd" });
    cheekTimer.current = setTimeout(() => setCheekPose(undefined), lisette ? 240 : clone ? 280 : 360);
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
          cheekTimer.current = setTimeout(() => finishPress(side), 200);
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

  function interruptForCheek() {
    // Even if the walk is still decoding, a new gesture supersedes it.
    // Releasing the cheek must not replay the prior track or its contact.
    playedReaction.current = reaction;
    setBeat(still);
    clearTimeout(cheekTimer.current);
  }

  function beginCheek(event: PointerEvent<HTMLButtonElement>, side: CheekSide) {
    if (event.button !== 0 || grip.current) return;
    const width = canvas.current?.getBoundingClientRect().width;
    if (!width) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    interruptForCheek();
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
      finishPress(held.side);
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
        style={{ aspectRatio: SPRITE_WIDTH + " / " + SPRITE_HEIGHT, imageRendering: artwork ? "auto" : undefined }} role="img" aria-label={name} />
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
            if (!event.repeat && !grip.current) {
              interruptForCheek();
              playPress(side);
            }
          }}
          onClick={event => {
            if (event.detail !== 0 || grip.current) return;
            interruptForCheek();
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
