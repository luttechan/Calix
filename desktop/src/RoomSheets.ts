import { useLayoutEffect, useState } from "react";
import { onPerformanceChange, performanceMode } from "./performanceMode";
import { decodeSheetImage } from "./artworkBudget";
import { buildingParts, type Plan } from "./roomBlueprint";
import furnishings from "./assets/orchard-build-furnishings.png";
import niches from "./assets/orchard-build-niches.png";
import windows from "./assets/orchard-build-windows.png";
import curtains from "./assets/orchard-build-curtains.png";
import screens from "./assets/orchard-build-screens.png";
import lights from "./assets/orchard-build-lights.png";
import eaves from "./assets/orchard-build-eaves.png";
import panelSheet from "./assets/orchard-build-panels.png";
import platformSheet from "./assets/orchard-build-platforms.png";
import posts from "./assets/orchard-build-posts.png";

// The sheets have transparent padding of different widths. Read the actual
// sprite bounds, not a uniform grid that cuts off the tips of the decorations.
type Box = readonly [number, number, number, number];
const parts = new Map<string, { url: string; rect: Box }>();
function atlas(ids: readonly string[], url: string, bounds: Box[]) {
  ids.forEach((id, index) => parts.set(id, { url, rect: bounds[index] }));
}
atlas(buildingParts.bay, niches, [
  [24, 26, 190, 553],
  [235, 25, 182, 554],
  [433, 24, 188, 555],
  [637, 24, 197, 555],
  [846, 26, 181, 553],
  [1050, 26, 182, 551],
  [18, 646, 194, 570],
  [225, 654, 193, 562],
  [424, 654, 194, 562],
  [635, 661, 180, 555],
  [835, 645, 191, 572],
  [1043, 652, 190, 565],
]);
atlas(buildingParts.window, windows, [
  [39, 21, 291, 328],
  [404, 24, 279, 327],
  [757, 37, 293, 312],
  [1100, 20, 333, 329],
  [14, 437, 339, 209],
  [394, 390, 295, 317],
  [749, 388, 303, 319],
  [1136, 372, 259, 338],
  [22, 753, 321, 299],
  [397, 744, 292, 311],
  [735, 750, 325, 297],
  [1092, 748, 346, 307],
]);
atlas(buildingParts.curtain, curtains, [
  [14, 28, 342, 320],
  [379, 51, 326, 278],
  [739, 51, 328, 183],
  [1100, 43, 331, 279],
  [12, 415, 339, 158],
  [370, 392, 346, 310],
  [733, 397, 343, 294],
  [1096, 416, 345, 115],
  [15, 761, 334, 253],
  [369, 755, 341, 310],
  [735, 760, 334, 120],
  [1096, 760, 340, 155],
]);
atlas(buildingParts.screen, screens, [
  [37, 34, 310, 301],
  [384, 33, 318, 305],
  [748, 48, 315, 287],
  [1099, 93, 332, 237],
  [28, 428, 318, 227],
  [381, 385, 328, 280],
  [744, 389, 323, 273],
  [1099, 431, 333, 228],
  [18, 711, 325, 337],
  [384, 768, 317, 282],
  [740, 785, 330, 243],
  [1141, 709, 261, 339],
]);
atlas(buildingParts.lamp, lights, [
  [48, 24, 291, 302],
  [444, 23, 198, 316],
  [791, 22, 225, 332],
  [1167, 23, 219, 317],
  [56, 389, 267, 283],
  [413, 382, 261, 317],
  [765, 388, 277, 313],
  [1151, 389, 223, 296],
  [65, 744, 237, 332],
  [372, 747, 331, 296],
  [773, 733, 256, 340],
  [1109, 752, 305, 255],
]);
atlas(buildingParts.column, posts, [
  [21, 59, 130, 746],
  [178, 59, 126, 746],
  [326, 59, 105, 746],
  [450, 58, 142, 747],
  [607, 59, 124, 746],
  [755, 59, 119, 746],
  [894, 59, 130, 746],
  [1039, 58, 129, 747],
  [1192, 59, 119, 746],
  [1336, 59, 133, 746],
  [1483, 59, 131, 746],
  [1620, 58, 136, 747],
]);

atlas(buildingParts.ceiling, eaves, [
  [21, 65, 724, 97],
  [792, 65, 725, 91],
  [21, 229, 725, 114],
  [792, 231, 726, 94],
  [21, 395, 725, 109],
  [792, 394, 726, 110],
  [21, 549, 725, 109],
  [792, 549, 725, 122],
  [20, 709, 726, 105],
  [792, 709, 725, 113],
  [21, 866, 724, 118],
  [792, 866, 725, 141],
]);

atlas(buildingParts.panel, panelSheet, [
  [33, 71, 712, 122],
  [791, 71, 712, 122],
  [33, 232, 712, 121],
  [791, 232, 712, 121],
  [33, 392, 712, 125],
  [791, 392, 712, 125],
  [33, 555, 712, 118],
  [791, 555, 712, 118],
  [33, 711, 712, 120],
  [791, 711, 713, 120],
  [33, 871, 712, 116],
  [791, 871, 712, 116],
]);
atlas(buildingParts.platform, platformSheet, [
  [28, 63, 706, 112],
  [791, 39, 721, 129],
  [21, 241, 721, 103],
  [784, 205, 731, 143],
  [37, 408, 691, 111],
  [784, 384, 727, 129],
  [19, 544, 717, 141],
  [793, 578, 714, 105],
  [23, 737, 714, 106],
  [791, 741, 719, 93],
  [25, 902, 719, 101],
  [799, 880, 700, 125],
]);

const smallItems = ["ribbon-lamp", "cocoa-stove", "postcard", "peach-rug", "seedling", "paper-clock"];
const desks = ["rose", "walnut", "eucalyptus", "marine", "honey", "lilac"].map((tone) => "desk-" + tone);
atlas([...desks, ...smallItems], furnishings, [
  [27, 47, 439, 189],
  [504, 47, 442, 190],
  [982, 47, 439, 189],
  [22, 293, 447, 191],
  [504, 293, 443, 192],
  [981, 292, 443, 193],
  [134, 499, 223, 279],
  [599, 483, 249, 293],
  [1027, 525, 332, 232],
  [40, 822, 422, 219],
  [635, 812, 175, 236],
  [1078, 780, 233, 283],
]);
export const cottageSprite = (id: string) => smallItems.includes(id);
export const deskSheet = furnishings;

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
  const ids = [
    plan.window,
    plan.curtain,
    plan.left,
    plan.right,
    plan.screen,
    plan.lamp,
    plan.column,
    plan.ceiling,
    plan.panel,
    plan.platform,
  ];
  // The upper storage over narrow fitted bays reuses the carved library trim.
  if (plan.left || plan.right || plan.plan === "plan-loft") ids.push("panel-books");
  return [...new Set(ids.flatMap((id) => (id && parts.has(id) ? [parts.get(id)!.url] : [])))];
}
export function preloadRoom() {
  if (performanceMode() !== "standard") return;
  void Promise.allSettled(
    [niches, windows, curtains, screens, lights, posts, eaves, furnishings, panelSheet, platformSheet].map(
      decodeSheet,
    ),
  );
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
