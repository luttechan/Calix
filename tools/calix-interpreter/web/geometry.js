// Convert selection fragments once, before the side panel changes layout.
// The viewport carries the crop box, user unit and original page rotation.
export function capture(range, node) {
  const vp = node.pageView;
  if (!vp) return [];
  const frame = node.getBoundingClientRect();
  const rows = [];
  const vertical = vp.rotation % 180 !== 0;
  for (const r of range.getClientRects()) {
    if (r.width < 0.4 || r.height < 0.4) continue;
    const bounds = [
      Math.max(0, r.left - frame.left),
      Math.max(0, r.top - frame.top),
      Math.min(frame.width, r.right - frame.left),
      Math.min(frame.height, r.bottom - frame.top),
    ];
    if (bounds[2] <= bounds[0] || bounds[3] <= bounds[1]) continue;
    const last = rows.at(-1);
    const cross = vertical ? 0 : 1,
      along = 1 - cross;
    if (
      last &&
      Math.abs(last[cross] - bounds[cross]) < 1.6 &&
      Math.abs(last[cross + 2] - bounds[cross + 2]) < 1.6 &&
      Math.max(last[along], bounds[along]) <= Math.min(last[along + 2], bounds[along + 2]) + 2
    ) {
      last[along] = Math.min(last[along], bounds[along]);
      last[along + 2] = Math.max(last[along + 2], bounds[along + 2]);
    } else rows.push(bounds);
  }
  return rows.map(([x, y, r, b]) => {
    const [a, c] = vp.convertToPdfPoint(x, y),
      [d, e] = vp.convertToPdfPoint(r, b);
    return [Math.min(a, d), Math.min(c, e), Math.max(a, d), Math.max(c, e)].map(
      (v) => Math.round(v * 1000) / 1000,
    );
  });
}
export function viewportRect(vp, [x, y, u, v]) {
  return [...vp.convertToViewportPoint(x, y), ...vp.convertToViewportPoint(u, v)];
}
export function screenRects(m, vp) {
  return m.rects.map((rect) => {
    const [x, y, u, v] = viewportRect(vp, rect);
    return {
      x: Math.min(x, u),
      y: Math.min(y, v),
      width: Math.abs(x - u),
      height: Math.abs(y - v),
      turn: (vp.rotation - (m.angle || 0) + 360) % 360,
    };
  });
}
export const edge = (turn) => ["borderBottom", "borderLeft", "borderTop", "borderRight"][turn / 90];

export function paintMarks(opts, marks) {
  const ctx = opts.canvas.getContext("2d");
  ctx.save();
  ctx.setTransform(...opts.transform);
  ctx.globalCompositeOperation = "multiply";
  for (const m of marks) {
    if (!m.rects?.length) continue;
    ctx.fillStyle = ctx.strokeStyle = m.color;
    for (const r of screenRects(m, opts.viewport)) {
      const { x, y, width: w, height: h, turn } = r;
      if (m.kind === "underline") {
        ctx.globalAlpha = 1;
        ctx.lineWidth = Math.max(1.3, opts.viewport.scale * 1.2);
        ctx.beginPath();
        const [a, b, c, d] = [
          [x, y + h, x + w, y + h],
          [x, y, x, y + h],
          [x, y, x + w, y],
          [x + w, y, x + w, y + h],
        ][turn / 90];
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        ctx.stroke();
      } else {
        ctx.globalAlpha = 0.52;
        ctx.fillRect(x, y, w, h);
      }
    }
  }
  ctx.restore();
}
