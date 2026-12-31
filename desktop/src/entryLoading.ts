/** Commit loading feedback before opening a cached page or handing off to a tool. */
export function entryPaint(): Promise<void> {
  if (document.hidden || !window.requestAnimationFrame) return Promise.resolve();
  return new Promise((resolve) => {
    let frame = 0;
    const finish = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(limit);
      resolve();
    };
    // WebView2 may suspend animation callbacks when the window is minimised.
    const limit = window.setTimeout(finish, 100);
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(finish);
    });
  });
}

/** The indicator can finish after navigation. Never stall loading or delay clicks. */
export function markNavigation(pane: HTMLElement | null, request: number) {
  if (!pane) return () => {};
  const token = String(request);
  const started = performance.now();
  pane.dataset.navigating = token;
  return () => {
    const clear = () => {
      if (pane.dataset.navigating === token) delete pane.dataset.navigating;
    };
    const left = 220 - (performance.now() - started);
    if (left > 0) window.setTimeout(clear, left);
    else clear();
  };
}
