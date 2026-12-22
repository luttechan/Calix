import { isTauri, invoke } from "@tauri-apps/api/core";
import { motionReduced } from "./motion";
let finishing = false;

function waitForLogo(overlay: HTMLElement) {
  const animations = overlay.querySelector(".startup-logo")?.getAnimations({ subtree: true }) ?? [];
  if (animations.length === 0) return Promise.resolve();

  return new Promise<void>(resolve => {
    const timeout = window.setTimeout(resolve, 750);
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      window.clearTimeout(timeout);
      resolve();
    });
  });
}

export async function finishStartup() {
  if (finishing) return;
  finishing = true;
  const overlay = document.getElementById("calix-startup");
  if (overlay && !motionReduced()) {
    await waitForLogo(overlay);
  }
  overlay?.classList.add("departing");
  document.getElementById("root")?.removeAttribute("inert");
  document.dispatchEvent(new Event("calix:startup-interactive"));
  if (isTauri()) void invoke("app_ready").catch(() => {});
  if (overlay && !motionReduced()) await new Promise(resolve => window.setTimeout(resolve, 350));
  overlay?.remove();
  document.dispatchEvent(new Event("calix:startup-ready"));
}
