import type { DateEra } from "./dateEra";
import { useEffect, useRef } from "react";
import { listenForLight } from "./glassScenes";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  glassDefaults,
  parseGlass,
  previewGlass,
  syncGlass,
  useGlassSettings,
  type GlassSettings,
} from "./glassTheme";
import { performanceMode, type PerformanceMode } from "./performanceMode";
import type { Language } from "./i18n";
import type { ThemeId } from "./types";

type Appearance = Pick<
  GlassSettings,
  "look" | "palette" | "blur" | "brightness" | "shade" | "opacity"
> & {
  art: Exclude<GlassSettings["art"], "photo">;
  reduced: boolean;
  conserve: boolean;
};

// Only committed display tokens leave the main WebView. Do not send the
// wallpaper, a path, account data, or a preview through native IPC.
export function windowAppearance(
  s: GlassSettings,
  mode: PerformanceMode,
  reduced: boolean,
): Appearance | null {
  if (!s.enabled) return null;
  return {
    look: s.look,
    palette: s.palette,
    art: s.art === "photo" ? "silk" : s.art,
    blur: s.blur,
    brightness: s.brightness,
    shade: s.shade,
    opacity: s.opacity,
    reduced: reduced || mode === "low",
    conserve: mode !== "standard",
  };
}

export function useWindowAppearance(mode: PerformanceMode, reduced?: boolean, language?: Language, dateEra: DateEra = "gregorian") {
  const settings = useGlassSettings();
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!isTauri() || reduced === undefined) return;
    const value = windowAppearance(settings, mode, reduced);
    const key = JSON.stringify([value, language, dateEra]);
    if (last.current === key) return;
    last.current = key;
    void invoke("set_window_theme", { value, language: language ?? "ko", dateEra }).catch(() => {
      if (last.current === key) last.current = undefined;
    });
  }, [settings, mode, reduced, language, dateEra]);
}

let legacy = { theme: "aurora" as ThemeId, glass: true };
let style: Appearance | null = null;
let reducedByUser = false;
export function windowBase(theme: string, glass: boolean, reduced = reducedByUser) {
  legacy = { theme: theme as ThemeId, glass };
  reducedByUser = reduced;
  syncGlass(legacy, style?.conserve ? "balanced" : performanceMode(), false);
  document.documentElement.toggleAttribute(
    "data-reduce-motion",
    reduced || !!style?.reduced || performanceMode() === "low",
  );
}

// Called once by each accessory window entry point (not by the hosted
// campus page). A newer event wins over a slow initial read.
export function followWindowAppearance() {
  reducedByUser = document.documentElement.hasAttribute("data-reduce-motion");
  let stop: (() => void) | undefined;
  function apply(value: Appearance | null) {
    style = value;
    previewGlass(
      value ? parseGlass(JSON.stringify({ ...value, enabled: true })) : glassDefaults,
    );
    windowBase(legacy.theme, legacy.glass);
    if (value && !value.reduced) stop ??= listenForLight(true);
    else { stop?.(); stop = undefined; }
  }
  if (!isTauri()) return;
  let received = false;
  void listen<Appearance | null>("calix:window-theme", (event) => {
    received = true;
    apply(event.payload);
  })
    .then(async () => {
      const initial = await invoke<Appearance | null>("window_theme");
      if (!received) apply(initial);
    })
    .catch(() => {
      /* Older hosts use the local theme. */
    });
}
