import { useSyncExternalStore } from "react";
import { applyThemePalette } from "./themePalette";
import type { Preferences } from "./types";
import type { PerformanceMode } from "./performanceMode";

// This opt-in belongs to this WebView, not to a synced Calix account. In
// particular a wallpaper must never join a cloud snapshot or an export.
export const glassKey = "calix-aurora-glass-v1";
export const glassLooks = [
  { id: "dusk", label: "노을빛", light: false, palette: "peach", art: "silk" },
  { id: "dawn", label: "아침 안개", light: true, palette: "rose", art: "mist" },
  { id: "air", label: "하늘빛", light: true, palette: "blue", art: "tide" },
  { id: "polar", label: "극광", light: false, palette: "mint", art: "tide" },
  { id: "wine", label: "버건디", light: false, palette: "rose", art: "mist" },
] as const;
export const glassScenes = [
  ["hill", "노을 들판"],
  ["reef", "산호 정원"],
  ["lake", "별빛 호수"],
  ["pond", "비단잉어 연못"],
  ["village", "설원 마을"],
  ["orchard", "별빛 과수원"],
] as const;
export type GlassScene = (typeof glassScenes)[number][0];
export const glassArts = [
  ["silk", "비단결"],
  ["mist", "안개"],
  ["tide", "물결"],
  ["orbit", "은하"],
  ["plain", "단색"],
] as const;
export const glassColors = [
  // id, name, dark text accent, light text accent, secondary light
  ["peach", "살구빛", "#ffdaae", "#964113", "#ffa3b2"],
  ["rose", "장밋빛", "#ffbbd4", "#a12356", "#ffb498"],
  ["iris", "라일락", "#d4c2ff", "#6041a4", "#f1a9df"],
  ["blue", "블루", "#b0daff", "#1a56a0", "#99c4ff"],
  ["mint", "청록", "#95f3db", "#07695d", "#83c5ff"],
  ["lime", "연두", "#dff899", "#446408", "#91e7b0"],
  ["apricot", "금빛", "#ffe39e", "#835309", "#ffbd6e"],
  ["lake", "호수", "#a4ebff", "#0a5b79", "#75d7dd"],
  ["lilac", "자수정", "#ebb5ff", "#732e8e", "#b49aff"],
  ["cherry", "체리", "#ffb9b9", "#9e323c", "#ff8a96"],
  ["tea", "소나무", "#bde8ab", "#315f42", "#70bb8d"],
  ["silver", "은빛", "#ecebfa", "#474657", "#acbde9"],
] as const;
export const glassRanges = [
  ["blur", "흐림", 0, 32, "px"],
  ["brightness", "밝기", 65, 135, "%"],
  ["shade", "배경 농도", 0, 85, "%"],
  ["opacity", "유리 농도", 0, 100, "%"],
] as const;
export type GlassLook = (typeof glassLooks)[number];
export type GlassSettings = {
  enabled: boolean;
  scene: GlassScene;
  still: boolean;
  water: number;
  look: GlassLook["id"];
  palette: (typeof glassColors)[number][0];
  art: (typeof glassArts)[number][0] | "photo";
  photo?: string;
  blur: number;
  brightness: number;
  shade: number;
  opacity: number;
};
export const glassDefaults: GlassSettings = {
  enabled: typeof document !== "undefined" && document.documentElement?.hasAttribute?.("data-aurora-preview") === true,
  look: "dusk",
  palette: "peach",
  art: "silk",
  blur: 10,
  brightness: 100,
  shade: 12,
  opacity: 38,
  scene: "hill",
  still: false,
  water: 8,
};

export function parseGlass(raw: string | null): GlassSettings {
  const base = { ...glassDefaults };
  if (!raw || raw.length > 680_000) return base;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object" || Array.isArray(p)) return base;
    const look = glassLooks.find((x) => x.id === p.look) ?? glassLooks[0];
    base.enabled = p.enabled === true;
    base.look = look.id;
    base.scene = glassScenes.find(([id]) => p.scene === id)?.[0] ?? base.scene;
    base.still = p.still === true;
    if (Number.isInteger(p.water) && p.water >= 1 && p.water <= 99) base.water = p.water;
    base.palette = glassColors.find(([id]) => p.palette === id)?.[0] ?? look.palette;
    // Only accept JPEGs produced by our decoder. Never interpolate a file
    // name, arbitrary URL, SVG or a CSS expression from storage.
    if (
      typeof p.photo === "string" &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(p.photo)
    )
      base.photo = p.photo;
    base.art =
      p.art === "photo" && base.photo
        ? "photo"
        : (glassArts.find(([id]) => p.art === id)?.[0] ?? look.art);
    for (const [key, , min, max] of glassRanges) {
      if (Number.isFinite(p[key])) base[key] = Math.max(min, Math.min(max, Math.round(p[key])));
    }
  } catch {
    /* Corrupt local preferences should not prevent opening Calix. */
  }
  return base;
}

function readGlass() {
  try {
    return parseGlass(localStorage.getItem(glassKey));
  } catch {
    return { ...glassDefaults };
  }
}
let lastPhoto: string | undefined;
let saved = readGlass();
let draft: GlassSettings | undefined;
type Legacy = Pick<Preferences, "theme" | "glass" | "theme_palette">;
let original: Legacy = { theme: "aurora", glass: true };
let budget: PerformanceMode = "standard";
let unlocked = false;
const listeners = new Set<() => void>();
const read = () => saved;
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useGlassSettings() {
  return useSyncExternalStore(subscribe, read, read);
}
function render() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const p = draft ?? saved;
  const d = root.dataset;
  if (!p.enabled) {
    delete d.glassLook;
    delete d.glassArt;
    delete d.glassLight;
    delete d.glassScene;
    delete d.glassStill;
    lastPhoto = undefined;
    for (const key of ["blur", "light", "shade", "alpha", "accent", "second", "photo"])
      root.style.removeProperty("--lens-" + key);
    d.theme = original.theme;
    d.glass = String(original.glass && budget === "standard");
    applyThemePalette(root, original.theme_palette);
    return;
  }

  // Let all the existing theme-sensitive controls, editors and canvases
  // keep their own dark / light variants. Do not change their stored theme.
  const look = glassLooks.find((x) => x.id === p.look)!;
  const accent = glassColors.find((x) => x[0] === p.palette)!;
  if (!d.glassLook) applyThemePalette(root, {});
  d.theme = look.light ? "aurora-dawn" : "dark";
  d.glass = String(budget === "standard");
  d.glassLook = look.id;
  d.glassLight = String(look.light);
  d.glassScene = p.scene;
  if (p.still) d.glassStill = "";
  else delete d.glassStill;
  const photo = unlocked && p.art === "photo" && p.photo;
  d.glassArt = photo ? "photo" : p.art === "photo" ? look.art : p.art;
  if (photo && photo !== lastPhoto)
    root.style.setProperty("--lens-photo", 'url("' + photo + '")');
  else if (!photo) root.style.removeProperty("--lens-photo");
  lastPhoto = photo || undefined;
  root.style.setProperty("--lens-blur", p.blur + "px");
  root.style.setProperty("--lens-light", p.brightness + "%");
  root.style.setProperty("--lens-shade", p.shade + "%");
  root.style.setProperty("--lens-alpha", (p.opacity * 0.57 + 30).toFixed(1) + "%");
  root.style.setProperty("--lens-accent", accent[look.light ? 3 : 2]);
  root.style.setProperty("--lens-second", accent[4]);
}
export function syncGlass(prefs: Legacy, mode: PerformanceMode, showPhoto: boolean) {
  original = { theme: prefs.theme, glass: prefs.glass, theme_palette: prefs.theme_palette };
  budget = mode;
  unlocked = showPhoto;
  render();
}
export function previewGlass(value?: GlassSettings) {
  draft = value;
  render();
}
export function saveGlass(value: GlassSettings) {
  const raw = JSON.stringify(value);
  let ok = true;
  try {
    localStorage.setItem(glassKey, raw);
  } catch {
    ok = false;
  }
  // Even if storage is unavailable the switch must always get the user
  // back to the original display in the current session.
  saved = parseGlass(raw);
  draft = undefined;
  render();
  for (const notify of listeners) notify();
  return ok;
}
