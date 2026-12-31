import { expect, it, vi } from "vitest";
import { watchOrchardReport } from "./orchardReport";

it("waits for one fresh orchard report after a burst and ignores replies after closing", async () => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("window", Object.assign(new EventTarget(), {setTimeout, clearTimeout}));
  vi.stubGlobal("document", doc);
  try {
    const show = vi.fn(), fail = vi.fn();
    const replies: Array<(value:number) => void> = [];
    const get = vi.fn(() => new Promise<number>(r => replies.push(r)));
    const stop = watchOrchardReport(30000, get, show, fail);
    for (let i = 0; i < 5; i++) window.dispatchEvent(new Event("calix:focus-rewards-changed"));
    expect(get).toHaveBeenCalledTimes(1);
    replies[0](1);
    await Promise.resolve();
    expect(get).toHaveBeenCalledTimes(2);
    expect(show).not.toHaveBeenCalled();
    replies[1](2);
    await Promise.resolve();
    expect(show).toHaveBeenCalledWith(2);
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(120000);
    expect(get).toHaveBeenCalledTimes(2);
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(get).toHaveBeenCalledTimes(3);
    stop();
    replies[2](3);
    await Promise.resolve();
    vi.advanceTimersByTime(60000);
    expect(show).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
