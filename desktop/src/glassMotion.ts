import { useLayoutEffect } from "react";
import { entrance, listenForLight } from "./glassScenes";
import { motionReduced } from "./motion";
import { useGlassSettings } from "./glassTheme";

const ease = "cubic-bezier(.2,.88,.25,1)";
const selected =
  ".selected,.active,[aria-pressed=true],[aria-selected=true],[aria-current=page]";

// Move light between segments, never the controls or their focus outlines.
// Keyboard activation fires the same click event. A cancelled/disabled click
// or a row wrap must not create a moving selection.
function choices() {
  let frame = 0;
  let animation: Animation | undefined;
  function move(event: MouseEvent) {
    if (!(event.target instanceof Element) || motionReduced()) return;
    const next = event.target.closest<HTMLElement>(
      ".segmented > button, .academic-toggle > button, .settings-categories > button, .hud-switch > button",
    );
    if (!next?.parentElement || next.matches(":disabled," + selected)) return;
    const old = next.parentElement.querySelector<HTMLElement>(":scope > :is(" + selected + ")");
    if (!old || old === next) return;
    const from = old.getBoundingClientRect();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!next.isConnected || !next.matches(selected) || motionReduced()) return;
      const to = next.getBoundingClientRect();
      if (!from.width || !to.width || Math.abs(to.y - from.y) > 3) return;
      const x = from.x - to.x + (from.width - to.width) / 2;
      animation?.cancel();
      animation = next.animate(
        [
          {
            transform: "translateX(" + x + "px) scaleX(" + from.width / to.width + ")",
            opacity: 0.68,
          },
          { transform: "none", opacity: 1 },
        ],
        { pseudoElement: "::before", duration: 345, easing: ease },
      );
    });
  }
  document.addEventListener("click", move, true);
  return () => {
    cancelAnimationFrame(frame);
    animation?.cancel();
    document.removeEventListener("click", move, true);
  };
}

export function useGlassMotion(page: string, ready: boolean, reduced: boolean) {
  const { enabled } = useGlassSettings();
  useLayoutEffect(() => {
    if (!enabled || !ready || reduced) return;
    const release = choices(), stop = listenForLight();
    return () => { release(); stop(); };
  }, [enabled, ready, reduced]);

  useLayoutEffect(() => {
    if (!enabled || !ready || reduced || motionReduced()) return;
    const pane = document.querySelector<HTMLElement>(".workspace > main");
    if (!pane) return;
    return entrance(pane, page);
  }, [enabled, ready, page, reduced]);
}
