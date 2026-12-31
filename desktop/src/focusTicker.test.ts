import { expect, it, vi } from "vitest";
import { createFocusTicker } from "./focusTicker";
import type { FocusState } from "./focusState";

const session: FocusState = {
  running:true, mode:"pomodoro", phase:"focus", round:0,
  elapsed:1, duration:3, work:25, short:5, long:15, finished:false,
};

it("uses one second boundary for the main clock and all other consumers", () => {
  vi.useFakeTimers({toFake:["setTimeout","clearTimeout","performance"]});
  try {
    const clock = createFocusTicker(), a = vi.fn(), b = vi.fn();
    const offA = clock.subscribe(a);
    clock.synchronize(session, performance.now());
    vi.advanceTimersByTime(460);
    const offB = clock.subscribe(b);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(540);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);
    offA();
    vi.advanceTimersByTime(1000);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    clock.synchronize({...session, running:false, napping:true, nap_elapsed_ms:790}, performance.now());
    vi.advanceTimersByTime(209);
    expect(b).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1);
    expect(b).toHaveBeenCalledTimes(4);
    clock.synchronize({...session, running:false}, performance.now());
    expect(vi.getTimerCount()).toBe(0);
    clock.synchronize({...session, mode:"free"}, performance.now());
    vi.advanceTimersByTime(5000);
    expect(vi.getTimerCount()).toBe(1);
    offB();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
