// Journal and badges share a reward signal. Only the visible tab needs
// to read reports. A reward during a read supersedes it with a single retry.
export function watchOrchardReport<T>(
  every: number,
  read: () => Promise<T>,
  update: (result: T) => void,
  fail: () => void,
) {
  let closed = false, pending = false, reading = false;
  let timer: number | undefined;
  async function refresh() {
    window.clearTimeout(timer);
    if (closed || document.hidden) return;
    if (reading) {
      pending = true;
      return;
    }
    reading = true;
    try {
      const value = await read();
      if (!closed && !pending && !document.hidden) update(value);
    } catch {
      if (!closed && !pending && !document.hidden) fail();
    } finally {
      reading = false;
      if (!closed && !document.hidden) {
        if (pending) {
          pending = false;
          void refresh();
        } else timer = window.setTimeout(refresh, every);
      } else pending = false;
    }
  }
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("calix:focus-rewards-changed", refresh);
  void refresh();
  return () => {
    closed = true;
    window.clearTimeout(timer);
    window.removeEventListener("calix:focus-rewards-changed", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
