import { currentDateEra, displayYear, displayMonth } from "./dateEra";
import { weekOrders } from "./weekOrder";
import {
  formats,
  compactTime,
  studyBars,
  tickLabel,
  summaryStats,
  type StoryContent,
  type Theme,
} from "./storyModel";
import { heatMetrics, heatLevel, dateFrom } from "./plannerData";
import { locale, t } from "./i18n";
import { monthGrid } from "./dates";
import { paintPixelFruit } from "./pixelFruitArt";
import { backdrop, box, disk, path, type Pen } from "./storyArt";
import { drawCover } from "./studyPhotos";
const regular = '"Study Sans","Calix","Pretendard JP Variable","Segoe UI",sans-serif';
function lettering(
  c: Pen,
  txt: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  font = regular,
  maxWidth = 940,
  weight = 550,
  alignment: CanvasTextAlign = "center",
  space = 0,
) {
  c.save();
  c.fillStyle = fill;
  c.textAlign = alignment;
  c.textBaseline = "alphabetic";
  c.letterSpacing = space + "px";
  const style = weight + " ";
  c.font = style + size + "px " + font;
  let m = c.measureText(txt);
  if (m.width > maxWidth) {
    const adjusted = Math.max(8, Math.floor((size * maxWidth) / m.width));
    c.font = style + adjusted + "px " + font;
    m = c.measureText(txt);
  }
  const top = Number.isFinite(m.actualBoundingBoxAscent) ? m.actualBoundingBoxAscent : size * 0.7;
  const bottom = m.actualBoundingBoxDescent || 0;
  c.fillText(txt, x, y + (top - bottom) / 2, maxWidth);
  c.restore();
  return m.width;
}
function hairline(c: Pen, x: number, y: number, endX: number, ink: string, dashed = false) {
  c.save();
  if (dashed) c.setLineDash([5, 9]);
  path(c, "M" + x + " " + y + " H" + endX, undefined, ink, 2);
  c.restore();
}
function dateRange(start: string, end: string) {
  if (currentDateEra() !== "gregorian") {
    const first = displayYear(start);
    const last = displayYear(end);
    const text = first + " " + start.slice(5).replace("-", ".");
    return start === end ? text : text + "  —  " + (first === last ? "" : last + " ") + end.slice(5).replace("-", ".");
  }
  const fmt = (d: string) => d.replaceAll("-", ".");
  return start === end
    ? fmt(start)
    : fmt(start) + "  —  " + fmt(start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end);
}
function fruitSprite(tier: number, grape: boolean) {
  const source = document.createElement("canvas");
  source.width = 40;
  source.height = 32;
  const p = source.getContext("2d")!;
  paintPixelFruit(p, tier, grape, false, undefined, false, false, false, true);
  const data = p.getImageData(0, 0, 40, 32).data;
  let x = 40,
    y = 32,
    x2 = 0,
    y2 = 0;
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 40; i++) {
      if (data[(j * 40 + i) * 4 + 3] >= 36) {
        x = Math.min(x, i);
        x2 = Math.max(x2, i + 1);
        y = Math.min(y, j);
        y2 = Math.max(y2, j + 1);
      }
    }
  return { source, x, y, w: x2 - x, h: y2 - y };
}

function mascot(c: Pen, s: StoryContent, centerX: number, centerY: number, height: number) {
  if (s.card.kind !== "orchard") return;
  const { tier, grape } = s.card;
  const { source, x, y, w, h } = fruitSprite(tier, grape);
  if (w <= 0 || h <= 0) return;
  const pixel = Math.max(2, Math.floor(Math.min(height / h, 224 / w)));
  const bw = w * pixel,
    bh = h * pixel;
  const layer = document.createElement("canvas");
  layer.width = bw + 40;
  layer.height = bh + 40;
  const p = layer.getContext("2d")!;
  p.imageSmoothingEnabled = false;
  for (let i = 0; i < 28; i++) {
    const angle = (i * Math.PI) / 14;
    p.drawImage(
      source,
      x,
      y,
      w,
      h,
      20 + Math.round(7 * Math.cos(angle)),
      20 + Math.round(7 * Math.sin(angle)),
      bw,
      bh,
    );
  }
  p.globalCompositeOperation = "source-in";
  p.fillStyle = "#fffefa";
  p.fillRect(0, 0, layer.width, layer.height);
  p.globalCompositeOperation = "source-over";
  p.drawImage(source, x, y, w, h, 20, 20, bw, bh);
  c.save();
  c.shadowColor = "#45132327";
  c.shadowBlur = 15;
  c.shadowOffsetY = 9;
  c.drawImage(layer, Math.round(centerX - layer.width / 2), Math.round(centerY - layer.height / 2));
  c.restore();
}
let brand: HTMLImageElement | undefined;
export async function loadStoryFonts() {
  const logo = new Image();
  logo.src = "/assets/icons/calix.svg";
  await Promise.all([
    logo.decode(),
    document.fonts.load('italic 400 90px "Story Serif"', "Study log"),
    document.fonts.load('570 52px "Study Sans"', "학습시간 0123456789"),
  ]);
  brand = logo;
}
function signature(c: Pen, a: Theme, y: number) {
  const markSize = c.canvas.height === 1920 ? 68 : 59;
  const size = markSize * 0.82;
  c.save();
  c.font = "750 " + size + "px " + regular;
  c.letterSpacing = -size * 0.045 + "px";
  const x = 540 - (markSize + c.measureText("Calix").width + 11) / 2;
  c.restore();
  if (brand) c.drawImage(brand, x, y - markSize / 2, markSize, markSize);
  lettering(c, "Calix", x + markSize + 11, y, size, a.ink, regular, 243, 750, "left", -size * 0.045);
}
function profileHeading(c: Pen, s: StoryContent, y: number, topic: string, date: string) {
  const a = s.theme;
  const main = s.username.trim() || topic;
  const long = date.length > 19;
  const nameWidth = long ? 400 : 535;
  const gap = lettering(c, main, 77, y, 48, a.ink, regular, nameWidth, 735, "left", -1.2);
  const right = Math.min(long ? 514 : 438, 924 - gap - 25);
  lettering(c, date, 1002, y, 36, a.ink, regular, right, 520, "right", 0.15);
  hairline(c, 78, y + 49, 1002, a.ink + "4e");
}
function title(c: Pen, s: StoryContent, txt: string, y: number, size: number, width: number) {
  c.save();
  c.font = "italic 400 " + size + 'px "Story Serif",serif';
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.letterSpacing = "-1.5px";
  if (c.measureText(txt).width > width) {
    c.font = "italic 400 " + Math.floor((size * width) / c.measureText(txt).width) + 'px "Story Serif",serif';
  }
  const m = c.measureText(txt);
  c.fillStyle = s.theme.ink;
  c.fillText(txt, 77, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, width);
  c.restore();
}
function totalTime(
  c: Pen,
  s: StoryContent,
  total: number,
  x: number,
  baseline: number,
  size: number,
  maxWidth: number,
) {
  const a = s.theme;
  const hours = Math.floor(total / 3600),
    minutes = Math.floor(total / 60) % 60;
  const lang = locale().split("-")[0];
  const [hour, minute, second] =
    lang === "ko"
      ? ["시간", "분", "초"]
      : lang === "ja"
        ? ["時間", "分", "秒"]
        : lang === "ru" ? ["ч", "мин", "с"]
        : lang === "ar" ? ["س", "د", "ث"]
        : lang === "vi" ? ["giờ", "phút", "giây"]
        : lang === "de" ? ["Std.", "Min.", "Sek."]
        : lang === "en" ? ["h", "m", "s"]
        : ["h", "min", "s"];
  const parts =
    total < 60 && total > 0
      ? [[total, second] as const]
      : hours === 0
        ? [[minutes, minute] as const]
        : minutes === 0
          ? [[hours, hour] as const]
          : [[hours, hour] as const, [minutes, minute] as const];
  const measure = (n: string, isUnit = false) => {
    c.font = (isUnit ? "580 " + size * 0.398 : "650 " + size) + "px " + regular;
    c.letterSpacing = -(isUnit ? 0.014 : 0.055) * size + "px";
    return c.measureText(n).width;
  };
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = a.ink;
  const partSize = parts.map(([n, u]) => measure(String(n)) + measure(u, true) + size * 0.063);
  const length = partSize.reduce((sum, w) => sum + w, 0) + (parts.length - 1) * size * 0.16;
  const fit = Math.min(maxWidth / length, 1);
  c.translate(x, baseline);
  c.scale(fit, fit);
  let pos = 0;
  for (const [n, u] of parts) {
    const w = measure(String(n));
    c.fillText(String(n), pos, 0);
    pos += w + size * 0.063;
    const uw = measure(u, true);
    c.fillText(u, pos, -size * 0.045);
    pos += uw + size * 0.16;
  }
  c.restore();
}
function daysShort(d: string) {
  return new Intl.DateTimeFormat(locale(), {
    timeZone: "UTC",
    weekday: locale().startsWith("en") ? "short" : "narrow",
  }).format(dateFrom(d));
}
function chart(c: Pen, s: StoryContent, top: number, base: number) {
  const { bins, peak, step, ticks, stride } = studyBars(s.summary);
  const a = s.theme;
  const h = base - top;
  const n = bins.length;
  const labelSize = Math.min(32, n > 9 ? 29 : 32);
  const size = (n <= 9 ? 35 : 31) * (c.canvas.height === 1080 ? 0.86 : 1);
  const start = 163,
    end = 1004,
    gap = (end - start) / n;
  const w = Math.min(gap * (n > 12 ? 0.7 : 0.61), 92);
  const norm = (v: number) => (v * h) / (ticks * step);
  for (let k = 0; k <= ticks; k++) {
    const y = base - (h * k) / ticks;
    hairline(c, start, y, end, a.ink + (k === 0 ? "6f" : "2e"), k > 0);
    const label = tickLabel(step, k);
    lettering(c, label, start - 23, y, 29, a.dim, regular, 86, 500, "right");
  }
  const last = n - 1;
  const highlight = bins.findIndex((b) => b.seconds === peak);
  const sparse = n > 10;
  const interval = n > 20 ? Math.ceil((n - 1) / 5) : n > 10 ? Math.ceil((n - 1) / 6) : 1;
  for (const [i, bin] of bins.entries()) {
    const max = bin.seconds > 0 && (i === highlight || (!sparse && bin.seconds === peak));
    const x = start + gap * (i + 0.5),
      len = bin.seconds > 0 ? Math.max(4, norm(bin.seconds)) : 0;
    const y = base - len;
    if (len) {
      const g = c.createLinearGradient(0, y, 0, base);
      g.addColorStop(0, max ? a.pop : a.pop + "a0");
      g.addColorStop(1, max ? a.pop + "df" : a.pop + "54");
      const r = Math.min(len / 2, w * 0.36);
      c.beginPath();
      c.roundRect(x - w / 2, y, w, len, [r, r, 1, 1]);
      c.fillStyle = g;
      c.fill();
    } else disk(c, x, base - 3, Math.min(5, w * 0.35), a.dim + "8a");
    if (!sparse || max) {
      const value = compactTime(bin.seconds);
      const pos = Math.max(199, Math.min(948, x));
      lettering(
        c,
        value,
        sparse ? pos : x,
        y - 30,
        size,
        max ? a.pop : a.ink,
        regular,
        sparse ? 158 : gap * 0.92,
        max ? 760 : 560,
      );
    }
    if (i === last || i === 0 || (i % interval === 0 && last - i >= Math.max(1, interval * 0.65))) {
      const label =
        stride === 1 && n <= 7
          ? daysShort(bin.start)
          : stride > 365
            ? displayYear(bin.start, currentDateEra() !== "gregorian")
            : stride >= 21
              ? currentDateEra() === "gregorian" ? bin.start.slice(2, 7).replace("-", "/") : displayYear(bin.start, false) + "/" + bin.start.slice(5, 7)
              : bin.start.slice(5).replace("-", "/");
      lettering(
        c,
        label,
        x,
        base + 49,
        labelSize,
        max ? a.ink : a.dim,
        regular,
        Math.min(107, gap * interval * 0.94),
        max ? 730 : 500,
      );
    }
  }
}
function orchard(c: Pen, s: StoryContent, name: string) {
  if (s.card.kind !== "orchard") return;
  const a = s.theme,
    H = c.canvas.height;
  const tall = H === 1920,
    sq = H === 1080;
  const top = tall ? 283 : sq ? 78 : 110,
    bottom = tall ? H - 335 : sq ? H - 75 : H - 100;
  const h = bottom - top;
  const { total, length } = summaryStats(s.summary);
  const { stride } = studyBars(s.summary);
  const date = dateRange(s.summary.start, s.summary.end);
  const topic = t("집중 시간");
  profileHeading(c, s, top, topic, date);
  if (s.title) title(c, s, "Study log", top + h * 0.179, h * 0.126, 606);
  else if (s.username.trim()) {
    lettering(c, topic, 78, top + h * 0.159, 42, a.dim, regular, 540, 630, "left", -1);
  }
  const baseTime = s.title ? 0.401 : s.username.trim() ? 0.338 : 0.299;
  totalTime(c, s, total, 71, top + h * baseTime, h * 0.138, 645);
  const center = 875;
  const level = "Lv. " + (s.card.tier + 1) + "  " + name;
  const hyper = ["", "Hyper I", "Hyper II", "Hyper III"][s.card.hyper] || "";
  mascot(c, s, center, top + h * 0.19, tall ? 211 : sq ? 131 : 167);
  lettering(c, level, center, top + h * 0.316, tall ? 39 : 34, a.ink, regular, 262, 690, "center", -0.68);
  if (hyper)
    lettering(
      c,
      hyper,
      center,
      top + h * 0.316 + (tall ? 46 : 37),
      30,
      a.ink,
      regular,
      239,
      550,
      "center",
      -0.2,
    );
  if (stride > 1)
    lettering(c, t("{0}일씩 합산", [stride]), 78, top + h * 0.445, 30, a.dim, regular, 540, 540, "left");
  if (length > 1) chart(c, s, top + h * (stride > 1 ? 0.522 : s.title ? 0.508 : 0.475), top + h * 0.851);
  else singleDay(c, s, top + h * 0.46, top + h * 0.83);
  signature(c, a, bottom);
}
function singleDay(c: Pen, s: StoryContent, top: number, base: number) {
  const a = s.theme;
  const { total } = summaryStats(s.summary);
  const p = Math.min(1, total / 86400);
  const cy = (base + top) / 2;
  const w = 924,
    unit = w / 24;
  for (let i = 0; i < 24; i++) {
    const x = 78 + unit * i;
    const fill = Math.max(0, Math.min(1, p * 24 - i));
    box(c, x + 4, cy - 67, unit - 8, 134, 14, a.ink + "18");
    if (fill) box(c, x + 4, cy + 67 - 134 * fill, unit - 8, 134 * fill, 14, a.pop);
  }
  for (let i = 0; i <= 24; i += 4)
    lettering(c, i + "h", 78 + (w * i) / 24, cy + 118, 32, a.dim, regular, 77, 530);
}
function calendarColor(base: string, saturday: boolean) {
  // Match the brightness of the theme's original foreground on light/dark cards.
  const high = parseInt(base.slice(3,5), 16) > 145;
  return saturday ? (high ? "#90c6ff" : "#1752b3") : (high ? "#ff9faa" : "#b42342");
}
function monthCell(
  c: Pen,
  s: StoryContent,
  day: string,
  x: number,
  y: number,
  w: number,
  h: number,
  peak: number,
) {
  if (s.card.kind !== "calendar") return;
  const a = s.theme;
  const metric = s.card.metric;
  const val = s.summary.days[day] || 0;
  const level = heatLevel(val, metric);
  const src = s.covers?.[day];
  const radius = a.style === "cover" ? 3 : Math.min(16, h * 0.14);
  const future = day > s.card.today;
  const fill = a.ink + (future ? "05" : "0b");
  const dayNo = String(Number(day.slice(-2)));
  const numberHeight = Math.min(28, h * 0.29);
  const valueHeight = Math.min(32, h * 0.33);
  const pad = Math.min(11, h * 0.12);
  box(c, x, y, w, h, radius, level ? a.pop + ["", "12", "22", "34", "4c"][level] : fill);
  if (src) {
    c.save();
    c.clip();
    drawCover(c, src, x, y, w, h);
    const shade = c.createLinearGradient(0, y, 0, y + h);
    shade.addColorStop(0, "#0e0c1b9a");
    shade.addColorStop(0.39, "#13102f13");
    shade.addColorStop(1, "#120719ae");
    c.fillStyle = shade;
    c.fillRect(x, y, w, h);
    c.restore();
  }
  const tone = s.dateInk?.(day);
  const dateInk = src ? "#fff" : tone ? calendarColor(a.ink, tone === "saturday") : future ? a.dim + "88" : a.ink;
  const dx = x + 12;
  const ty = y + numberHeight * 0.5 + pad;
  lettering(c, dayNo, dx, ty, numberHeight, dateInk, regular, w * 0.56, 580, "left");
  if (val > 0) {
    const label = metric === "sessions" || metric === "pages" ? String(val) : compactTime(val);
    const line = h < 110 ? 0 : Math.min(7, h * 0.055);
    const baseline = y + h - pad - line;
    if (line) {
      box(c, dx, baseline, w - 24, line, line * 0.5, src ? "#ffffff52" : a.ink + "1a");
      box(c, dx, baseline, Math.max(3, ((w - 24) * val) / peak), line, line * 0.5, src ? "#ffffff" : a.pop);
    }
    if (src) {
      c.save();
      c.shadowBlur = 7;
      c.shadowColor = "#12122299";
    }
    lettering(
      c,
      label,
      dx,
      baseline - valueHeight * (line ? 0.78 : 0.55),
      valueHeight,
      dateInk,
      regular,
      w - 20,
      650,
      "left",
    );
    if (src) c.restore();
  }
}
function calendar(c: Pen, s: StoryContent) {
  if (s.card.kind !== "calendar") return;
  const { metric, month } = s.card;
  const a = s.theme,
    H = c.canvas.height;
  const tall = H === 1920,
    sq = H === 1080;
  const top = tall ? 273 : sq ? 67 : 87,
    bottom = tall ? H - 327 : sq ? H - 70 : H - 99;
  const h = bottom - top;
  const { total, peak } = summaryStats(s.summary);
  const subject = t(heatMetrics[metric].name);
  profileHeading(
    c,
    s,
    top,
    s.title && metric === "seconds" ? subject : t("스터디 캘린더"),
    currentDateEra() === "gregorian" ? month.replace("-", ".") : displayMonth(month),
  );
  const titleY = top + h * 0.142;
  if (s.title) {
    const monthName = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "long" }).format(
      dateFrom(month + "-01"),
    );
    title(c, s, monthName, titleY, h * 0.104, 446);
  } else lettering(c, subject, 77, titleY, 53, a.ink, regular, 460, 650, "left", -1.4);
  if (metric === "pages" || metric === "sessions") {
    const amt = metric === "sessions" ? t("{0}회", [total]) : t("{0}쪽", [total]);
    lettering(c, amt, 1002, titleY, Math.min(92, h * 0.089), a.ink, regular, 396, 635, "right", -1);
  } else totalTime(c, s, total, 590, titleY + h * 0.033, h * 0.089, 411);
  if (s.title && metric !== "seconds")
    lettering(c, subject, 1002, titleY + h * 0.07, 30, a.dim, regular, 401, 530, "right");
  const grid = monthGrid(month,s.origin);
  const order = weekOrders[s.origin ?? "monday"];
  const rows = grid[35].startsWith(month) ? 6 : 5;
  const daysTop = top + h * (s.title && metric !== "seconds" ? 0.26 : 0.245),
    start = daysTop + (sq ? 30 : tall ? 48 : 36);
  const gap = sq ? 7 : 9;
  const stepX = (924 + gap) / 7;
  const stepY = (bottom - (sq ? 75 : tall ? 98 : 85) - start) / rows;
  for (let i = 0; i < 7; i++) {
    lettering(
      c,
      daysShort(grid[i]),
      78 + (i + 0.5) * stepX - gap / 2,
      daysTop,
      sq ? 28 : 31,
      order[i] >= 5 ? calendarColor(a.ink,order[i] === 5) : a.dim,
      regular,
      114,
      580,
    );
  }
  grid.slice(0, rows * 7).forEach((day, i) => {
    if (day.startsWith(month + "-"))
      monthCell(
        c,
        s,
        day,
        78 + (i % 7) * stepX,
        start + Math.floor(i / 7) * stepY,
        stepX - gap,
        stepY - gap,
        peak,
      );
  });
  signature(c, a, bottom);
}

export function paintStory(canvas: HTMLCanvasElement, s: StoryContent, name = "") {
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw new Error(t("이미지를 만들지 못했습니다."));
  canvas.width = 1080;
  canvas.height = formats[s.format];
  c.lineCap = "round";
  c.lineJoin = "round";
  backdrop(c, s);
  if (s.card.kind === "orchard") orchard(c, s, name);
  else calendar(c, s);
}
