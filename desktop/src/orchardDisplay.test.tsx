import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { deskMotion } from "./deskMotion";
import { OrchardFoodArt, OrchardIcon, type OrchardGlyph } from "./OrchardIcon";
import { icons } from "./orchardKeys.json";

afterEach(() => vi.unstubAllGlobals());

it("keeps control icons in the app palette and food props in the scene", () => {
  for (const name of Object.keys(icons) as OrchardGlyph[]) {
    const markup = renderToStaticMarkup(<OrchardIcon name={name}/>);
    expect(markup).toContain("<svg");
    expect(markup).toContain('stroke="currentColor"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).not.toContain("background-image");
  }
  for (const name of ["berry", "apple", "chocolate", "carrot"] as const) {
    expect(renderToStaticMarkup(<OrchardFoodArt name={name}/>)).toContain("background-position");
  }
});

it.each([false, true])("holds the lounge still on entry and restore (compact %s)", slim => {
  vi.stubGlobal("document", { activeElement: null });
  vi.stubGlobal("getComputedStyle", () => ({ opacity: "1", visibility: "visible" }));
  const area = { top: 0, bottom: 820, left: 0, right: 1366, width: 1366, height: 820 } as DOMRect;
  const animate = vi.fn((_frames: Keyframe[]) => ({}));
  const el = {
    getBoundingClientRect: () => area, animate, contains: () => false,
    closest: (selector: string) => selector.includes(".co-lounge") ? el : null,
  };
  const pane = {
    dataset: {}, matches: () => false, querySelector: () => null,
    querySelectorAll: (selector: string) => selector.includes(".co-landing") ? [el] : [],
  } as unknown as HTMLElement;
  for (const key of ["home", "bond", "restore"]) {
    expect(deskMotion(pane, key, area, key === "restore", slim)).toHaveLength(1);
    const frames = animate.mock.lastCall![0];
    for (const frame of frames) expect(Object.keys(frame)).toEqual(["opacity"]);
  }
});
