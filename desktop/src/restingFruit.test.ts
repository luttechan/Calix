import { afterEach, expect, it, vi } from "vitest";
import { restingFruit } from "./restingFruit";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("moves only at the sprite frames and pauses on hide, reduced motion and unmount", () => {
  vi.useFakeTimers();
  let updateSettings!: () => void;
  let reduced = false;
  const media = Object.assign(new EventTarget(), { matches: false });
  const doc = Object.assign(new EventTarget(), {
    documentElement: { hasAttribute: () => reduced },
    hidden: false,
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("matchMedia", () => media);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("MutationObserver", class {
    constructor(update: () => void) { updateSettings = update; }
    observe() {}
    disconnect() {}
  });
  const el = { dataset: {} } as HTMLElement;
  const dispose = restingFruit(el);
  for (const [ms, value] of [[1403, undefined], [1, "2"], [756, "1"], [432, "0"], [2412, "2"]] as const) {
    vi.advanceTimersByTime(ms);
    expect(el.dataset.bob).toBe(value);
  }
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
  expect(el.dataset.bob).toBeUndefined();
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(1);
  reduced = true;
  updateSettings();
  expect(vi.getTimerCount()).toBe(0);
  reduced = false;
  updateSettings();
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  expect(vi.getTimerCount()).toBe(0);
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  expect(vi.getTimerCount()).toBe(1);
  dispose?.();
  doc.dispatchEvent(new Event("visibilitychange"));
  media.dispatchEvent(new Event("change"));
  expect(vi.getTimerCount()).toBe(0);
});
