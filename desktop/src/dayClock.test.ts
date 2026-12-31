import { expect, it, vi } from "vitest";

const observer = vi.hoisted(() => vi.fn());
vi.mock("react", () => ({ useSyncExternalStore: observer }));
vi.mock("./menuReads", () => ({ invalidateMenuReads: vi.fn() }));
vi.mock("./dates", () => ({
  dateKey: (date = new Date()) => new Date(date.getTime() + 32400000).toISOString().slice(0,10),
}));

it("changes the day once, invalidates yesterday's data before painting, and stops on unmount", async () => {
  vi.useFakeTimers();
  const windowEvents = new EventTarget();
  vi.stubGlobal("window", Object.assign(windowEvents, {setTimeout, clearTimeout}));
  vi.stubGlobal("document", new EventTarget());
  try {
    vi.setSystemTime(new Date("2026-12-31T23:59:59.800+09:00"));
    const { useKoreanDay } = await import("./dayClock");
    const { invalidateMenuReads } = await import("./menuReads");
    useKoreanDay();
    const [listen, read] = observer.mock.calls[0];
    const onChange = vi.fn(() => { expect(invalidateMenuReads).toHaveBeenCalled(); });
    const remove = listen(onChange);
    const removeOther = listen(() => {});
    expect(read()).toBe("2026-12-31");
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(250);
    expect(read()).toBe("2027-01-01");
    windowEvents.dispatchEvent(new Event("focus"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    vi.setSystemTime(new Date("2027-01-04T07:00:00+09:00"));
    windowEvents.dispatchEvent(new Event("focus"));
    expect(read()).toBe("2027-01-04");
    expect(onChange).toHaveBeenCalledTimes(2);
    remove();
    removeOther();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
