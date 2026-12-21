import { afterEach, expect, it, vi } from "vitest";
import { applyPerformanceMode, onPerformanceChange, performanceMode, readPerformanceMode, setPerformanceMode } from "./performanceMode";
import { restoreMotionPreference, saveMotionPreference } from "./motion";

function fixture(values: Record<string, string> = {}) {
  const flags: Record<string, boolean> = {};
  const dataset: Record<string, string> = {};
  const storage = new Map(Object.entries(values));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    removeItem: (k: string) => storage.delete(k),
    setItem: (k: string, v: string) => storage.set(k, v),
  });
  vi.stubGlobal("document", { documentElement: {
    dataset, toggleAttribute: (k: string, v: boolean) => { flags[k] = v; },
  } });
  return { storage, flags, dataset };
}
afterEach(() => {
  setPerformanceMode("standard");
  vi.unstubAllGlobals();
});

it("keeps normal rendering by default and ignores invalid saved values", () => {
  const { dataset, storage } = fixture({ "calix-performance": "fastest" });
  expect(readPerformanceMode()).toBe("standard");
  expect(performanceMode()).toBe("standard");
  applyPerformanceMode();
  expect(dataset.performance).toBe("standard");
  const changed = vi.fn();
  const unsubscribe = onPerformanceChange(changed);
  expect(setPerformanceMode("balanced")).toBe(true);
  setPerformanceMode("balanced");
  expect(readPerformanceMode()).toBe("balanced");
  expect(changed).toHaveBeenCalledTimes(1);
  unsubscribe();
  setPerformanceMode("standard");
  expect(storage.has("calix-performance")).toBe(false);
  expect(changed).toHaveBeenCalledTimes(1);
});

it("does not overwrite the independent reduce-motion preference", () => {
  const { flags, storage, dataset } = fixture();
  setPerformanceMode("low");
  restoreMotionPreference();
  expect(dataset.performance).toBe("low");
  saveMotionPreference(false);
  expect(flags["data-reduce-motion"]).toBe(true);
  expect(storage.has("calix.reduce-motion")).toBe(false);
  setPerformanceMode("standard");
  restoreMotionPreference();
  expect(flags["data-reduce-motion"]).toBe(false);
  saveMotionPreference(true);
  setPerformanceMode("low");
  setPerformanceMode("standard");
  restoreMotionPreference();
  expect(flags["data-reduce-motion"]).toBe(true);
});

it("keeps a session-only setting if storage is blocked", () => {
  fixture();
  vi.stubGlobal("localStorage", undefined);
  expect(readPerformanceMode()).toBe("standard");
  expect(setPerformanceMode("low")).toBe(false);
  expect(performanceMode()).toBe("low");
});
