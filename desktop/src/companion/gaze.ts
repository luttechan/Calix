import type { Actor } from "./celBounds";
import type { PerformanceMode } from "../performanceMode";

export type Gaze = { eyesX: number; eyesY: number; headX: number; headY: number };
type Point = { x: number; y: number };
type Area = { left: number; top: number; width: number; height: number };
const centre = { x: 0, y: 0 };

const tempo = {
  gana:    { eyeY: 160, eyes: 51, head: 146, delay: 52 },
  clone:   { eyeY: 158, eyes: 40, head: 115, delay: 44 },
  lisette: { eyeY: 173, eyes: 34, head: 98,  delay: 36 },
};

// All measurements use client coordinates. DPI, full screen and RTL never flip the gaze.
export function aim(actor: Actor, rect: Area, pointer: Point): Point {
  if (!(rect.width > 0 && rect.height > 0)) return centre;
  const dx = pointer.x - (rect.left + rect.width / 2);
  const dy = pointer.y - (rect.top + rect.height * tempo[actor].eyeY / 384);
  const soften = (distance: number, extent: number) => {
    const magnitude = Math.max(0, Math.abs(distance) - Math.max(2, extent * .028));
    return Math.sign(distance) * magnitude / Math.hypot(magnitude, Math.max(36, extent * .52));
  };
  const x = soften(dx, rect.width), y = soften(dy, rect.height * .65);
  const norm = Math.max(1, Math.hypot(x, y) / 1.18);
  return { x: x / norm, y: y / norm };
}

export function newGaze(): Gaze {
  return { eyesX: 0, eyesY: 0, headX: 0, headY: 0 };
}

// A short saccade precedes a smaller, slower nod. Integrate by elapsed time so a
// 30 Hz display and a high refresh rate display settle at the same angle.
export function advance(g: Gaze, actor: Actor, goal: Point, ms: number, headMs: number) {
  const { eyes, head } = tempo[actor];
  const approach = (at: number, to: number, dt: number, time: number) => {
    const distance = (at - to) * Math.exp(-dt / time);
    return Math.abs(distance) < .004 ? to : to + distance;
  };
  g.eyesX = approach(g.eyesX, goal.x, ms, eyes);
  g.eyesY = approach(g.eyesY, goal.y, ms, eyes);
  g.headX = approach(g.headX, goal.x, headMs, head);
  g.headY = approach(g.headY, goal.y, headMs, head);
  return g.eyesX !== goal.x || g.eyesY !== goal.y || g.headX !== goal.x || g.headY !== goal.y;
}

export function followPointer(
  canvas: HTMLCanvasElement, actor: Actor, mode: PerformanceMode,
  paint: (gaze?: Gaze) => void,
) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const disabled = () => motion.matches || document.documentElement.hasAttribute("data-reduce-motion");
  const bounds = new AbortController();
  const events = { passive: true, capture: true, signal: bounds.signal };
  const free = () => !document.hidden && visible && enabled && !disabled();
  let visible = true, enabled = false;
  let pointer: Point | undefined;
  let rect: DOMRect | undefined;
  let target = centre, gaze = newGaze();
  let dirty = false, frame = 0, last = 0, headStart = 0;
  let tracking = false;
  const interval = mode === "low" ? 32 : mode === "balanced" ? 22 : 15;
  const current = () => tracking ? gaze : undefined;
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = last = headStart = 0;
    pointer = rect = undefined;
    dirty = false;
    target = centre;
    if (tracking) {
      gaze = newGaze();
      tracking = false;
      if (enabled) paint();
    }
  };
  const schedule = () => {
    if (frame || !free()) return;
    if (!last) last = performance.now() - interval;
    frame = requestAnimationFrame(tick);
  };
  function tick(now: number) {
    frame = 0;
    if (!free()) { cancel(); return; }
    if (now - last < interval - .75) { schedule(); return; }
    const prev = last;
    last = now;
    if (dirty) {
      dirty = false;
      rect ??= canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) { cancel(); return; }
      const next = pointer ? aim(actor, rect, pointer) : centre;
      if (!tracking && (next.x || next.y)) headStart = now + tempo[actor].delay;
      target = next;
    }
    const nextFrame = advance(gaze, actor, target, Math.min(72, now - prev),
      Math.max(0, Math.min(72, now - Math.max(prev, headStart))));
    const changed = tracking || nextFrame;
    tracking = !!(nextFrame || target.x || target.y);
    if (changed) paint(current());
    if (nextFrame) schedule();
    else last = 0;
  }
  const leave = () => {
    if (!pointer && !tracking) return;
    pointer = undefined;
    dirty = true;
    headStart = 0;
    schedule();
  };
  const move = (event: PointerEvent) => {
    if (!visible || document.hidden || event.pointerType === "touch" || !event.isPrimary) return;
    if (event.buttons || disabled() || event.clientX < 0 || event.clientX >= innerWidth ||
        event.clientY < 0 || event.clientY >= innerHeight) { leave(); return; }
    if (event.target instanceof Element && event.target.closest("dialog[open]") &&
        !canvas.closest("dialog[open]")) { leave(); return; }
    if (pointer?.x === event.clientX && pointer.y === event.clientY && !dirty) return;
    pointer = { x: event.clientX, y: event.clientY };
    dirty = true;
    schedule();
  };
  const invalidate = () => {
    rect = undefined;
    if (pointer) { dirty = true; schedule(); }
  };
  const visibility = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) invalidate();
    else cancel();
  });
  visibility.observe(canvas);
  const size = new ResizeObserver(invalidate);
  size.observe(canvas);
  const preference = new MutationObserver(cancel);
  preference.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
  motion.addEventListener("change", cancel, events);
  window.addEventListener("pointermove", move, events);
  window.addEventListener("pointerup", move, events);
  window.addEventListener("pointerout", e => { if (!e.relatedTarget) leave(); }, events);
  window.addEventListener("pointercancel", leave, events);
  window.addEventListener("blur", leave, { signal: bounds.signal });
  window.addEventListener("resize", invalidate, events);
  window.addEventListener("scroll", invalidate, events);
  document.addEventListener("visibilitychange", cancel, events);
  return {
    current,
    enable(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      if (value) invalidate();
      else {
        // Let a gift or cheek reaction finish. Only the latest in-window
        // position is needed to resume, even if the pointer stays still.
        const resume = pointer;
        cancel();
        pointer = resume;
      }
    },
    dispose() {
      enabled = false;
      bounds.abort();
      visibility.disconnect();
      size.disconnect();
      preference.disconnect();
      cancel();
    },
  };
}
