import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { entryPaint, markNavigation } from "./entryLoading";

describe("loading before an Aurora menu or app opens", () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let next: number;
  function paint() {
    const current = [...callbacks.values()];
    callbacks.clear();
    for (const callback of current) callback(performance.now());
  }

  beforeEach(() => {
    next = 0;
    vi.useFakeTimers();
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("window", {
      requestAnimationFrame: (fn: FrameRequestCallback) => {
        callbacks.set(++next, fn);
        return next;
      },
      cancelAnimationFrame: (key: number) => callbacks.delete(key),
      setTimeout,
      clearTimeout,
    });
  });

  afterEach(() => {
    callbacks.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("allows a paint even when the requested module was cached", async () => {
    const open = vi.fn();
    const ready = entryPaint().then(open);
    await Promise.resolve();
    expect(open).not.toHaveBeenCalled();
    paint();
    await Promise.resolve();
    expect(open).not.toHaveBeenCalled();
    paint();
    await ready;
    expect(open).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not block a visible window that becomes minimised", async () => {
    const open = vi.fn();
    const ready = entryPaint().then(open);
    paint();
    await vi.advanceTimersByTimeAsync(101);
    await ready;
    expect(callbacks.size).toBe(0);
    paint();
    expect(open).toHaveBeenCalledOnce();
  });

  it("does not depend on an animation callback while hidden", async () => {
    vi.stubGlobal("document", { hidden: true });
    await entryPaint();
    expect(callbacks.size).toBe(0);
  });

  it("keeps a fast navigation visible without clearing a subsequent visit", () => {
    const pane = { dataset: {} } as HTMLElement;
    const first = markNavigation(pane, 1);
    first();
    expect(pane.dataset.navigating).toBe("1");
    vi.advanceTimersByTime(80);
    const second = markNavigation(pane, 2);
    second();
    vi.advanceTimersByTime(150);
    expect(pane.dataset.navigating).toBe("2");
    vi.advanceTimersByTime(100);
    expect(pane.dataset.navigating).toBeUndefined();
  });

  it("releases slow navigation immediately, regardless of the previous request", () => {
    const pane = { dataset: {} } as HTMLElement;
    const first = markNavigation(pane, 1);
    const second = markNavigation(pane, 2);
    vi.advanceTimersByTime(400);
    first();
    expect(pane.dataset.navigating).toBe("2");
    second();
    expect(pane.dataset.navigating).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
