import { afterEach, expect, it, vi } from "vitest";
import { decodeSheetImage, sheetWidth, sheetHeight } from "./artworkBudget";
import { setPerformanceMode } from "./performanceMode";
import { deferredPage } from "./deferredPage";

afterEach(() => {
  setPerformanceMode("standard");
  vi.unstubAllGlobals();
});
const full = { naturalWidth: 1216, naturalHeight: 1920 } as HTMLImageElement;
function installBitmap() {
  const resize = vi.fn(async (_source: HTMLImageElement, options: ImageBitmapOptions) =>
    ({ width: options.resizeWidth, height: options.resizeHeight } as ImageBitmap));
  vi.stubGlobal("createImageBitmap", resize);
  return resize;
}

it.each(["standard", "balanced", "low"] as const)("keeps the original actor sheet in %s", async mode => {
  const resize = installBitmap();
  setPerformanceMode(mode);
  const frame = await decodeSheetImage(async () => full, "original");
  expect(frame.image).toBe(full);
  expect([frame.scaleX, frame.scaleY]).toEqual([1, 1]);
  expect(resize).not.toHaveBeenCalled();
});

it.each([
  ["standard", 1216, 1920, 1],
  ["balanced", 912, 1440, 0.75],
  ["low", 608, 960, 0.5],
] as const)("uses the %s sheet size and matching sample coordinates", async (mode, w, h, ratio) => {
  const resize = installBitmap();
  setPerformanceMode(mode);
  const frame = await decodeSheetImage(async () => full);
  expect(sheetWidth(frame.image)).toBe(w);
  expect(sheetHeight(frame.image)).toBe(h);
  expect(frame.scaleX).toBe(ratio);
  expect(frame.scaleY).toBe(ratio);
  expect(resize).toHaveBeenCalledTimes(mode === "standard" ? 0 : 1);
});

it("keeps the original if bitmap resizing fails or the image is already small", async () => {
  setPerformanceMode("low");
  const resize = installBitmap().mockRejectedValueOnce(new Error("unsupported"));
  const tiny = { naturalWidth: 232, naturalHeight: 174 } as HTMLImageElement;
  for (const image of [full, tiny]) {
    expect(await decodeSheetImage(async () => image)).toEqual({ image, scaleX: 1, scaleY: 1 });
  }
  expect(resize).toHaveBeenCalledTimes(1);
});

it.each([["low", 1], ["balanced", 2]] as const)(
  "bounds concurrent %s decodes and releases the queue after an error", async (mode, limit) => {
    setPerformanceMode(mode);
    installBitmap();
    let live = 0, peak = 0;
    const tasks = Array.from({length: 5}, (_, index) => decodeSheetImage(async () => {
      peak = Math.max(peak, ++live);
      await Promise.resolve();
      live--;
      if (!index) throw new Error("bad image");
      return full;
    }));
    const results = await Promise.allSettled(tasks);
    expect(peak).toBe(limit);
    expect(results.map(job => job.status)).toEqual(["rejected", "fulfilled", "fulfilled", "fulfilled", "fulfilled"]);
  },
);

it("shares menu imports across hover and navigation, retries failed imports", async () => {
  const Page = () => null;
  const load = vi.fn(async () => Page).mockRejectedValueOnce(new Error("unavailable"));
  const Menu = deferredPage(load);
  const first = Menu.prepare();
  expect(Menu.prepare()).toBe(first);
  await expect(first).rejects.toThrow("unavailable");
  await expect(Menu.prepare()).resolves.toBe(Page);
  expect(Menu({}).type).toBe(Page);
  expect(load).toHaveBeenCalledTimes(2);
});
