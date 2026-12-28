import { isTauri, invoke } from "@tauri-apps/api/core";
import { motionReduced } from "./motion";
let finishing = false;

// Keep update checks, browser recovery and secondary prompts off the
// first frame. A lock or an account change can withdraw pending work.
export function afterStartup(run: () => void) {
  if (!document.querySelector("#calix-startup,.aurora-exit")) {
    run();
    return () => {};
  }
  document.addEventListener("calix:startup-settled", run, { once: true });
  return () => document.removeEventListener("calix:startup-settled", run);
}

function settled() {
  document.dispatchEvent(new Event("calix:startup-settled"));
}

let intro: Promise<boolean> | undefined;

// Capture the existing CSS animation while only the splash is in the DOM.
// Inspecting animations after React mounts can force a full workspace layout.
export function primeIntro() {
  const overlay = document.getElementById("calix-startup");
  if (overlay && !motionReduced() && !document.hidden)
    intro = waitForLogo(overlay, document.documentElement.hasAttribute("data-calix-boot"));
}

function waitForLogo(overlay: HTMLElement, prism: boolean) {
  // Startup and the wordmark run concurrently. Never wait for the network,
  // a sound, or the indeterminate loading line. A key or click skips the intro.
  const brand = overlay.querySelector(prism ? ".aurora-pair" : ".startup-logo");
  const animations = brand?.getAnimations({ subtree: true })
    .filter(animation => animation.playState === "running" ||
      (animation.playState==="paused" && document.documentElement.hasAttribute("data-cue-pending"))) ?? [];
  if (!animations.length) return Promise.resolve(true);
  return new Promise<boolean>(resolve => {
    const ac = new AbortController();
    const end = (land: boolean) => {
      if (ac.signal.aborted) return;
      ac.abort();
      window.clearTimeout(timeout);
      resolve(land);
    };
    const timeout = window.setTimeout(() => end(false), prism ? 1490 : 750);
    void Promise.allSettled(animations.map(anim => anim.finished)).then(() => end(true));
    if (prism) {
      const opts = {signal: ac.signal, capture: true};
      document.addEventListener("visibilitychange", () => end(false), opts);
      overlay.addEventListener("click", () => end(false), opts);
      window.addEventListener("keydown", event => {
        if (["Escape","Enter"," "].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          end(false);
        }
      }, opts);
    }
  });
}

// The same mark lands on the real destination. No copy of the home page,
// account text, passcode or other sensitive content is animated.
function deliverMark(overlay: HTMLElement) {
  const mark = overlay.querySelector<HTMLElement>(".aurora-signet");
  if (!mark) return false;
  const layer = document.createElement("div");
  layer.className = "aurora-exit";
  layer.setAttribute("aria-hidden", "true");
  const fade = document.createElement("div");
  fade.className = "aurora-veil";
  layer.append(fade, mark);
  document.body.append(layer);
  overlay.remove();
  let done = false;
  let receiving: Element | undefined;
  const timer = window.setTimeout(clear, 820);
  function clear() {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener("resize", clear);
    window.removeEventListener("pagehide", clear);
    document.removeEventListener("visibilitychange", clear);
    receiving?.removeAttribute("data-receive-signet");
    layer.remove();
    settled();
  }
  window.addEventListener("resize", clear, { once: true });
  window.addEventListener("pagehide", clear, { once: true });
  document.addEventListener("visibilitychange", clear, { once: true });
  // Allow the on-boarding dialog to enter the top layer before measuring.
  queueMicrotask(() => {
    if (done || motionReduced() || document.hidden) { clear(); return; }
    try {
      const modal = Array.from(document.querySelectorAll("dialog[open]")).at(-1);
      const target = modal ? modal.querySelector(".setup-brand img, .welcome-emblem img, .legacy-brand img") :
        document.querySelector(".gate-top img, .app-shell .sidebar .brand img");
      const rect = target?.getBoundingClientRect();
      if (modal && target && typeof layer.showPopover === "function") {
        layer.popover = "manual";
        layer.showPopover();
      }
      const launch = mark.querySelector(".aurora-tile")?.getBoundingClientRect();
      const flow = !!rect && rect.width > 8 && rect.height > 8 && !!launch && launch.width > 0 &&
        rect.left >= 0 && rect.top >= 0 && rect.bottom <= innerHeight;
      const duration = flow ? 550 : 230;
      fade.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: flow ? 402 : duration, easing: "cubic-bezier(.42,0,.34,1)", fill: "forwards",
      });
      const word = mark.querySelector<HTMLElement>(".aurora-word");
      if (!flow || !rect || !launch || !word) {
        mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: "forwards" }).onfinish = clear;
        return;
      }
      // Reveal the stationary logo only when the moving tile lands. Do not
      // clone or dim the surrounding profile, or disturb keyboard focus.
      receiving = target?.closest(".gate-top, .setup-brand, .brand") ?? target ?? undefined;
      receiving?.setAttribute("data-receive-signet", "");
      const x = rect.x + rect.width / 2 - launch.left - launch.width / 2;
      const y = rect.y + rect.height / 2 - launch.top - launch.height / 2;
      const scale = rect.width / launch.width;
      const bend = Math.min(40, Math.abs(x) * .15);
      const keys = Array.from({length: 33}, (_, i) => {
        const t = i / 32;
        const u = 1 - (1 - t) ** 3 * (1 + 3 * t);
        const k = 1 - Math.pow(1 - t, 3.2);
        const size = 1 + (scale - 1) * k;
        const yy = y * u - bend * Math.sin(u * Math.PI);
        return { offset: t, transform: "translate3d(" + x*u + "px," + yy + "px,0) scale(" + size + ")" };
      });
      mark.animate(keys, {duration,fill:"both"}).onfinish=clear;
      word.animate([{opacity:1}, {opacity:.95,offset:.21}, {opacity:0, offset:.68}, {opacity:0}],
        {duration,fill:"both"});
    } catch { clear(); }
  });
  return true;
}

export async function finishStartup() {
  if (finishing) return;
  finishing = true;
  const overlay = document.getElementById("calix-startup");
  const prism = document.documentElement.hasAttribute("data-calix-boot");
  const moving = !motionReduced() && !document.hidden;
  const land = overlay && moving && await (intro ?? waitForLogo(overlay, prism));
  intro = undefined;
  document.getElementById("root")?.removeAttribute("inert");
  const landing = overlay && prism && land && !document.hidden && !motionReduced() && deliverMark(overlay);
  overlay?.classList.add("departing");
  document.dispatchEvent(new Event("calix:startup-interactive"));
  if (isTauri()) void invoke("app_ready").catch(() => {});
  if (overlay && !prism && moving) await new Promise(resolve => window.setTimeout(resolve, 350));
  overlay?.remove();
  document.documentElement.removeAttribute("data-calix-boot");
  document.dispatchEvent(new Event("calix:startup-ready"));
  if (!landing) settled();
}
