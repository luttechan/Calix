import { afterEach, expect, it, vi } from "vitest";
import {
  glassDefaults,
  glassKey,
  glassLooks,
  parseGlass,
  previewGlass,
  saveGlass,
  syncGlass,
} from "./glassTheme";
import { windowAppearance } from "./glassWindows";
import { readDisplay } from "./cloudDisplay";

function setup() {
  const dataset: Record<string, string> = {};
  const local = new Map<string, string>();
  const style = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    setItem: (k: string, v: string) => local.set(k, v),
    getItem: (k: string) => local.get(k) ?? null,
  });
  vi.stubGlobal("document", {
    documentElement: {
      dataset,
      style: {
        setProperty: (key: string, v: string) => style.set(key, v),
        removeProperty: (key: string) => style.delete(key),
      },
    },
  });
  return { dataset, local, style };
}
afterEach(() => {
  vi.unstubAllGlobals();
  previewGlass();
  saveGlass(glassDefaults);
});

it("requires explicit opt-in and bounds every preference loaded from the WebView", () => {
  for (const row of [
    null,
    "",
    "{",
    "null",
    "true",
    '{"enabled":"yes"}',
    "[]",
    " ".repeat(681000),
  ])
    expect(parseGlass(row)).toEqual(glassDefaults);
  const invalid = parseGlass(
    JSON.stringify({
      enabled: true,
      look: "external",
      palette: "danger",
      blur: 300,
      opacity: -4,
      art: "photo",
      photo: 'url("file:///fake")',
      shade: "1",
      brightness: 0,
    }),
  );
  expect(invalid).toEqual({
    ...glassDefaults,
    enabled: true,
    blur: 32,
    opacity: 0,
    brightness: 65,
  });
});

it("previews every look without changing storage and restores custom tokens when disabled", () => {
  const { dataset, style, local } = setup();
  const legacy = {
    theme: "sky" as const,
    glass: false,
    theme_palette: { accent: "#345123", surface: "#f2e4fa" },
  };
  syncGlass(legacy, "standard", true);
  const before = new Map(style);
  for (const look of glassLooks) {
    previewGlass({ ...glassDefaults, ...look, look: look.id, enabled: true });
    expect(dataset.theme).toBe(look.light ? "aurora-dawn" : "dark");
    expect(dataset.glassLook).toBe(look.id);
    expect(style.has("--accent")).toBe(false);
  }
  expect(local.size).toBe(0);
  previewGlass();
  expect(style).toEqual(before);
  expect(dataset).toEqual({ theme: "sky", glass: "false" });
});

it("preserves the latest classic theme and budget even if they changed during a preview", () => {
  const { dataset, local, style } = setup();
  const saved = { ...glassDefaults, enabled: true };
  expect(saveGlass(saved)).toBe(true);
  previewGlass({ ...saved, look: "dawn" });
  syncGlass(
    { theme: "purple", glass: true, theme_palette: { accent: "#7c3cd4" } },
    "low",
    true,
  );
  expect(dataset.glass).toBe("false");
  expect(parseGlass(local.get(glassKey)!)).toEqual(saved);
  previewGlass();
  expect(dataset.glassLook).toBe("dusk");
  expect(saveGlass(glassDefaults)).toBe(true);
  expect(dataset).toEqual({ theme: "purple", glass: "false" });
  expect(style.get("--accent")).toBe("#7c3cd4");
  expect(Array.from(style.keys()).some((k) => k.startsWith("--lens-"))).toBe(false);
});

it("keeps a selected wallpaper off the lock screen, secondary windows and cloud", () => {
  const { dataset, style, local } = setup();
  const photo = "data:image/jpeg;base64,/9j/QUJD";
  const value = { ...glassDefaults, enabled: true, art: "photo" as const, photo };
  const prefs = { theme: "mint" as const, glass: true };
  syncGlass(prefs, "standard", true);
  saveGlass(value);
  expect(dataset.glassArt).toBe("photo");
  expect(style.get("--lens-photo")).toContain(photo);
  expect(parseGlass(local.get(glassKey)!)).toEqual(value);
  expect(readDisplay("audio")).toEqual({});
  syncGlass(prefs, "standard", false);
  expect(dataset.glassArt).toBe("silk");
  expect(style.has("--lens-photo")).toBe(false);
  const secondary = windowAppearance(value, "low", false);
  expect(secondary).toMatchObject({ conserve: true, reduced: true, art: "silk" });
  expect(JSON.stringify(secondary)).not.toContain("photo");
  expect(windowAppearance(glassDefaults, "standard", true)).toBeNull();
});

it("lets users leave the beta even with an unavailable WebView storage area", () => {
  const { dataset } = setup();
  syncGlass({ theme: "aurora", glass: true }, "standard", false);
  saveGlass({ ...glassDefaults, enabled: true });
  vi.stubGlobal("localStorage", undefined);
  expect(saveGlass(glassDefaults)).toBe(false);
  expect(dataset).toEqual({ theme: "aurora", glass: "true" });
});
