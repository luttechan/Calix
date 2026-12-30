import { trn } from "./language-ui.js";
// Each mark is in normalized display coordinates at creation time. A later
// page rotation turns the ink and the source together, even for /Rotate PDFs.
const turn = (a) => (a + 360) % 360;
export function inFrame([x, y], angle) {
  return [
    [x, y],
    [y, 1 - x],
    [1 - x, 1 - y],
    [1 - y, x],
  ][turn(angle) / 90];
}
export function bounds(m) {
  let x1 = 1,
    x2 = 0,
    y1 = 1,
    y2 = 0;
  for (const [x, y] of m.points) {
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
    y1 = Math.min(y1, y);
    y2 = Math.max(y2, y);
  }
  if (m.kind === "text") {
    x2 += m.width;
    y2 += m.height;
  }
  return [x1, y1, x2, y2];
}
export function translate(m, dx, dy) {
  const [x1, y1, x2, y2] = bounds(m);
  dx = Math.max(-x1, Math.min(1 - x2, dx));
  dy = Math.max(-y1, Math.min(1 - y2, dy));
  return { ...m, points: m.points.map(([x, y]) => [x + dx, y + dy]) };
}
function font(size) {
  return "500 " + size + "px Calix, 'Malgun Gothic', sans-serif";
}
export function fitTextMark(m, w, h) {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = font(100);
  const px = (m.size * Math.min(w, h)) / 595;
  const width = ((ctx.measureText(m.text).width / 100 + 0.12) * px) / w;
  const height = (px * 1.25) / h;
  if (width > 1 || height > 1) throw Error(trn("문구가 너무 깁니다. 글자 크기를 줄이세요."));
  return translate({ ...m, width, height }, 0, 0);
}
export function drawMarks(canvas, marks, angle, selected = -1) {
  const ctx = canvas.getContext("2d");
  const { width: W, height: H } = canvas;
  for (const [i, m] of marks.entries()) {
    if (m.kind === "crop") continue;
    ctx.save();
    const rotation = turn(angle - m.angle);
    if (rotation === 90) ctx.translate(W, 0);
    if (rotation === 180) ctx.translate(W, H);
    if (rotation === 270) ctx.translate(0, H);
    ctx.rotate((rotation * Math.PI) / 180);
    const [w, h] = rotation % 180 ? [H, W] : [W, H];
    const unit = Math.min(w, h) / 595;
    const [x1, y1, x2, y2] = bounds(m);
    ctx.fillStyle = ctx.strokeStyle = m.color;
    ctx.lineWidth = unit * m.size;
    ctx.lineJoin = ctx.lineCap = "round";
    if (m.kind === "text") {
      if (m.correction) {
        ctx.save();
        ctx.fillStyle = "#fff";
        ctx.fillRect(x1*w,y1*h,(x2-x1)*w,(y2-y1)*h);
        ctx.restore();
      }
      ctx.font = font(m.correction ? Math.min(m.size*unit,(y2-y1)*h/1.25) : m.size * unit);
      ctx.textBaseline = "middle";
      ctx.fillText(m.text, w * x1, (h * (y1 + y2)) / 2, (x2 - x1) * w);
    } else if (m.kind === "highlight") {
      ctx.globalAlpha = 0.32;
      ctx.fillRect(x1 * w, y1 * h, (x2 - x1) * w, (y2 - y1) * h);
    } else if (m.kind === "correct") {
      ctx.fillStyle = "#ffffffc9";
      ctx.fillRect(x1*w,y1*h,(x2-x1)*w,(y2-y1)*h);
      ctx.setLineDash([4*unit,2*unit]);
      ctx.strokeStyle = "#365fc1"; ctx.lineWidth=unit;
      ctx.strokeRect(x1*w,y1*h,(x2-x1)*w,(y2-y1)*h);
    } else if (m.kind === "box") {
      ctx.strokeRect(x1 * w, y1 * h, (x2 - x1) * w, (y2 - y1) * h);
    } else {
      ctx.beginPath();
      for (const [x, y] of m.points) ctx.lineTo(x * w, y * h);
      if (m.points.length === 1) ctx.lineTo(x1 * w + 0.01, y1 * h);
      ctx.stroke();
    }
    if (selected === i) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#2764f1";
      ctx.setLineDash([4 * unit, 2 * unit]);
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.strokeRect(
        x1 * w - 3 * unit,
        y1 * h - 3 * unit,
        (x2 - x1) * w + 6 * unit,
        (y2 - y1) * h + 6 * unit,
      );
    }
    ctx.restore();
  }
}

export function hitTest(marks, point, angle) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    const [x, y] = inFrame(point, angle - m.angle);
    const [x1, y1, x2, y2] = bounds(m);
    const tolerance = 0.007 + m.size / 1100;
    if (x < x1 - tolerance || x > x2 + tolerance || y < y1 - tolerance || y > y2 + tolerance)
      continue;
    if (m.kind === "box" || m.kind === "crop") {
      // A frame must not block selection of text inside it.
      if (
        Math.min(Math.abs(x - x1), Math.abs(x - x2), Math.abs(y - y1), Math.abs(y - y2)) <=
        tolerance
      )
        return i;
    } else if (m.kind === "pen") {
      let [u, v] = m.points[0];
      for (const [a, b] of m.points) {
        const dx = a - u,
          dy = b - v;
        const t = Math.max(
          0,
          Math.min(1, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1)),
        );
        if (Math.hypot(u + t * dx - x, v + t * dy - y) <= tolerance) return i;
        u = a;
        v = b;
      }
    } else return i;
  }
  return -1;
}

export function cropBounds(mark, angle) {
  const points = mark.points.map((p) => inFrame(p, mark.angle - angle));
  return bounds({ ...mark, points });
}

export function showCrop(canvas, marks, angle, active) {
  const mark = marks.find((m) => m.kind === "crop");
  if (!mark) return;
  const [x1, y1, x2, y2] = cropBounds(mark, angle);
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d");
  const x = x1 * w,
    y = y1 * h,
    dx = (x2 - x1) * w,
    dy = (y2 - y1) * h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(x, y, dx, dy);
  ctx.fillStyle = "#0e163590";
  ctx.fill("evenodd");
  ctx.strokeStyle = mark === active ? "#2960ff" : "#6398fc";
  ctx.setLineDash([w / 95, w / 175]);
  ctx.lineWidth = Math.max(2, w / 350);
  ctx.strokeRect(x, y, dx, dy);
  ctx.restore();
}

export function cropPreview(canvas, marks, angle) {
  const mark = marks?.find((m) => m.kind === "crop");
  if (!mark) return canvas;
  const [x1, y1, x2, y2] = cropBounds(mark, angle);
  const { width: w, height: h } = canvas;
  const cut = document.createElement("canvas");
  cut.width = Math.max(1, Math.round((x2 - x1) * w));
  cut.height = Math.max(1, Math.round((y2 - y1) * h));
  cut.getContext("2d").drawImage(canvas, -x1 * w, -y1 * h);
  canvas.width = canvas.height = 0;
  return cut;
}
