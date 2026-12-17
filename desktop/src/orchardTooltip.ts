import { useEffect, useRef, type HTMLAttributes } from "react";

export function tooltipVerticalBounds(anchor: HTMLElement) {
  let top = 0;
  let bottom = window.innerHeight;
  for (let parent = anchor.parentElement; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY !== "visible") {
      const bounds = parent.getBoundingClientRect();
      top = Math.max(top, bounds.top);
      bottom = Math.min(bottom, bounds.bottom);
    }
    if (parent.matches(":modal, :popover-open")) break;
  }
  return { top, bottom };
}

// The fruit, animated cards and dialogs each create stacking contexts. Use the
// browser's top layer and anchor the popup to its (possibly scrolling) row.
export function useOrchardTooltip(side: "above" | "below", enabled = true) {
  const tooltip = useRef<HTMLDivElement>(null);
  const tracking = useRef<AbortController>(null);
  const close = () => {
    tracking.current?.abort();
    tracking.current = null;
    if (tooltip.current?.matches(":popover-open")) tooltip.current.hidePopover();
  };
  useEffect(() => {
    if (!enabled) close();
    return () => tracking.current?.abort();
  }, [enabled]);

  const show = (row: HTMLElement) => {
    const tip = tooltip.current;
    if (!tip || tracking.current) return;
    tracking.current = new AbortController();
    const { signal } = tracking.current;
    const place = () => {
      const { left, right, top, bottom } = row.getBoundingClientRect();
      const visible = tooltipVerticalBounds(row);
      if (!row.isConnected || bottom <= visible.top || top >= visible.bottom) {
        close();
        return;
      }
      if (!tip.matches(":popover-open")) tip.showPopover();
      const { width, height } = tip.getBoundingClientRect();
      const gap = 8;
      const x = Math.max(gap, Math.min((left + right - width) / 2, window.innerWidth - width - gap));
      const below = window.innerHeight - bottom;
      const above = side === "above"
        ? top >= height + 2 * gap || top > below
        : below < height + 2 * gap && top > below;
      const y = above ? top - height - gap : bottom + gap;
      tip.dataset.side = above ? "above" : "below";
      tip.style.left = x + "px";
      tip.style.top = Math.max(gap, Math.min(y, window.innerHeight - height - gap)) + "px";
      tip.style.setProperty("--tip-center", Math.max(12, Math.min((left + right) / 2 - x, width - 12)) + "px");
    };
    // Focus can scroll the row into view after the focus event.
    requestAnimationFrame(() => {
      if (signal.aborted || !tip.isConnected) return;
      place();
      if (signal.aborted) return;
      window.addEventListener("scroll", place, { capture: true, passive: true, signal });
      window.addEventListener("resize", place, { signal });
      window.addEventListener("keydown", event => {
        if (event.key === "Escape" && tip.matches(":popover-open")) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }, { capture: true, signal });
      const observer = new ResizeObserver(place);
      observer.observe(tip);
      observer.observe(row);
      signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    });
  };
  const trigger: HTMLAttributes<HTMLElement> = enabled ? {
    onPointerEnter: event => show(event.currentTarget),
    onPointerLeave: event => { if (!event.currentTarget.matches(":focus-visible, :has(:focus-visible)")) close(); },
    onFocus: event => show(event.currentTarget),
    onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); },
  } : {};
  return { tooltip, trigger, close };
}
