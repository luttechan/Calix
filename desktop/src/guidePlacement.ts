export type Rect = { left: number; top: number; width: number; height: number };
export const inset = 12;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// Position relative to the visible part of a control. A long tab strip, for
// example, may be partially obscured by a horizontal scroll container.
export function clipRect(rect: Rect, clip: Rect, x = true, y = true): Rect | null {
  const left = x ? Math.max(rect.left, clip.left) : rect.left;
  const top = y ? Math.max(rect.top, clip.top) : rect.top;
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  const width = (x ? Math.min(right, clip.left + clip.width) : right) - left;
  const height = (y ? Math.min(bottom, clip.top + clip.height) : bottom) - top;
  return width >= 2 && height >= 2 ? {left, top, width, height} : null;
}

export function placeGuide(anchor: Rect, card: Pick<Rect,"width"|"height">, view: Pick<Rect,"width"|"height">, above = false, railRight = 0) {
  const gap = 32;
  const reserve = gap + inset;
  const cx = anchor.left + anchor.width / 2;
  const cy = anchor.top + anchor.height / 2;
  const bottom = anchor.top + anchor.height;
  const right = anchor.left + anchor.width;
  // Keep the menu reachable when the anchor is near the edge of the workspace.
  const minLeft = railRight <= anchor.left && railRight + card.width + 2 * inset <= view.width
    ? railRight + inset : inset;
  const room = {
    below: view.height - bottom - reserve - card.height,
    above: anchor.top - reserve - card.height,
    right: view.width - right - reserve - card.width,
    left: anchor.left - gap - minLeft - card.width,
  };
  // Prefer a vertical pointer for toolbar buttons and a side pointer for tall lists.
  const order = above ? ["above", "right", "left", "below"] as const : anchor.height > 96
    ? ["right", "left", "below", "above"] as const
    : ["below", "above", "right", "left"] as const;
  const side = order.find(k => room[k] >= 0)
    ?? order.reduce((a, b) => room[a] >= room[b] ? a : b);
  const left = clamp(side === "right" ? right + gap : side === "left" ? anchor.left - card.width - gap : cx - card.width / 2,
    minLeft, view.width - card.width - inset);
  const top = clamp(side === "below" ? bottom + gap : side === "above" ? anchor.top - card.height - gap : cy - card.height / 2,
    inset, view.height - card.height - inset);
  return {
    side, left, top,
    arrow: side === "below" || side === "above" ? clamp(cx - left, 12, card.width - 12) : clamp(cy - top, 12, card.height - 12),
  };
}
