import { focusSeconds, nextFocusTick, type FocusState } from "./focusState";

// The application, home card, study view and nap face share one live sample.
// The clock measures elapsed time, it never advances by counting callbacks.
export function createFocusTicker() {
  let current: FocusState | null = null;
  let origin = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let version = 0;
  const listeners = new Set<() => void>();
  function tick() {
    version++;
    schedule();
    for (const listener of listeners) listener();
  }
  function schedule() {
    clearTimeout(timer);
    if (!listeners.size || (!current?.running && !current?.napping)) return;
    const since = performance.now() - origin;
    if (!current.napping && current.mode !== "free" && focusSeconds(current, since) === 0) return;
    const wait = current.napping
      ? Math.ceil(1000 - ((current.nap_elapsed_ms ?? 0) + since) % 1000)
      : nextFocusTick(current, since);
    timer = setTimeout(tick, wait);
  }
  return {
    synchronize(sample: FocusState, anchor: number) {
      current = sample;
      origin = anchor;
      tick();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) schedule();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearTimeout(timer);
      };
    },
    snapshot: () => version,
  };
}
