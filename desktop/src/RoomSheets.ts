import { useLayoutEffect, useState } from "react";
import { onPerformanceChange, performanceMode } from "./performanceMode";
import { decodeSheetImage } from "./artworkBudget";
import type { Plan } from "./roomBlueprint";
import workshop from "./assets/orchard-home-items-architecture.png";
import joinery from "./joinery.json";

// A single lossless, tightly packed print holds the whole construction set.
// The sheets used for low-memory mode are never enlarged from 1/2 resolution.
type Box = readonly [number, number, number, number];
const parts = new Map<string, { url: string; rect: Box }>();
for (const [id, [x, y, width, height]] of Object.entries(joinery)) {
  parts.set(id, { url: workshop, rect: [x, y, width, height] });
}
export const deskSheet = workshop;

type Sheet = Awaited<ReturnType<typeof decodeSheetImage>>;
const pictures = new Map<string, Sheet>();
const pending = new Map<string, Promise<void>>();
const visible = new Map<string, number>();

function trimSheets() {
  const mode = performanceMode();
  const retain = mode === "standard" ? Infinity : mode === "balanced" ? 2 : 0;
  const idle = [...pictures.keys()].filter(url => !visible.has(url));
  for (const url of idle.slice(0, Math.max(0, idle.length - retain))) {
    const entry = pictures.get(url);
    if (entry && "close" in entry.image) entry.image.close();
    pictures.delete(url);
  }
}
onPerformanceChange(() => {
  // The quality preset changes in Settings, with no room mounted. Do not
  // reuse smaller sheets when returning to the original resolution.
  for (const [url, { image }] of pictures) {
    if (!visible.has(url)) {
      if ("close" in image) image.close();
      pictures.delete(url);
    }
  }
});

function decodeSheet(url: string) {
  if (pictures.has(url)) return Promise.resolve();
  const mode = performanceMode();
  const key = mode + ":" + url;
  const request = pending.get(key);
  if (request) return request;
  const ready = decodeSheetImage(async () => {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  }).then(sheet => {
    if (mode !== performanceMode()) {
      if ("close" in sheet.image) sheet.image.close();
      return;
    }
    pictures.set(url, sheet);
    trimSheets();
  }).finally(() => { pending.delete(key); });
  pending.set(key, ready);
  return ready;
}

export function sprite(id: string) {
  const part = parts.get(id);
  if (!part) return undefined;
  const sheet = pictures.get(part.url);
  const [x, y, w, h] = part.rect;
  const sample: Box = sheet ? [x * sheet.scaleX, y * sheet.scaleY, w * sheet.scaleX, h * sheet.scaleY] : part.rect;
  return { ...part, sample, image: sheet?.image };
}
export function sheetsFor(plan?: Plan | null) {
  if (!plan) return [];
  return [workshop];
}
export function preloadRoom() {
  if (performanceMode() === "standard") void decodeSheet(workshop).catch(() => undefined);
}

// Deduplicate simultaneous loads from the room and the inventory. Ignore
// late completions for a room which has already been replaced or closed.
export function useSheets(urls: string[]) {
  const key = urls.join("\n");
  const [settled, setSettled] = useState<string>();
  const available = urls.every(url => pictures.has(url));
  useLayoutEffect(() => {
    if (!key) { setSettled(undefined); return; }
    const sources = key.split("\n");
    for (const url of sources) visible.set(url, (visible.get(url) ?? 0) + 1);
    let active = true;
    if (sources.every(url => pictures.has(url))) {
      if (!available) setSettled(key);
    } else {
      setSettled(undefined);
      void Promise.allSettled(sources.map(decodeSheet)).then(() => {
        if (active) setSettled(key);
      });
    }
    return () => {
      active = false;
      for (const url of sources) {
        const count = visible.get(url) ?? 0;
        if (count > 1) visible.set(url, count - 1);
        else visible.delete(url);
      }
      // A sheet may move from the editor to the scene within the same commit.
      queueMicrotask(trimSheets);
    };
  }, [key]);
  return available || key === settled;
}
