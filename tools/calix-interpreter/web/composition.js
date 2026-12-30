import { trn } from "./language-ui.js";
import { bounds, cropBounds } from "./page-ink.js";
// Local PDF recipes. Read from immutable sources, build a new PDF and validate
// its bytes with a second parser before offering the native save dialog.
import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFHexString,
  PDFRawStream,
  PDFArray,
  PDFNumber,
  BlendMode,
  decodePDFRawStream,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  setLineWidth,
  setLineCap,
  setLineJoin,
  setStrokingRgbColor,
  moveTo,
  lineTo,
  stroke,
  rgb,
} from "./pdf-lib.js";
import { canvasBytes, checkPDF, raster } from "./files.js";
import { paintMarks } from "./geometry.js";
import { pageView } from "./pdf-source.js";
import { zipSync } from "./fflate.js";
const key = PDFName.of;
const factor = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const cleanNumber = (value) => Number(value.toFixed(3)).toString();
const safeError =
  trn("암호화된 문서이거나 원본 구조를 읽지 못했습니다. 이미지 PDF로 저장할 수 있습니다.");
export const marksFor = (item) =>
  (item.source.shelf?.marks || []).filter((m) => m.page === item.n && m.from >= 0);

async function parsed(source) {
  if (source.parsed) return source.parsed;
  if (!source.bytes) source.bytes = await source.pdf.getData();
  try {
    source.parsed = await PDFDocument.load(source.bytes, {
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
    if (source.parsed.isEncrypted) throw Error();
    return source.parsed;
  } catch {
    throw Error(safeError);
  }
}

// Do not transfer launch actions, scripts, form submissions or document-level
// handlers into an exported study copy. Keep ordinary URI and same-file links.
function stripActions(pdf) {
  const visit = (dict, seen) => {
    if (!dict || seen.has(dict)) return;
    seen.add(dict);
    if (dict instanceof PDFRawStream) return visit(dict.dict, seen);
    if (dict instanceof PDFArray) {
      for (const obj of dict.asArray()) visit(obj, seen);
      return;
    }
    if (!(dict instanceof PDFDict)) return;
    for (const field of ["AA", "OpenAction", "JS", "JavaScript", "RichMediaContent", "XFA"])
      dict.delete(key(field));
    const action = dict.lookup(key("A"));
    if (action instanceof PDFDict) {
      const kind = action.get(key("S"))?.toString();
      if (!["/URI", "/GoTo"].includes(kind)) dict.delete(key("A"));
      if (kind === "/URI") {
        const uri = action.get(key("URI"))?.decodeText?.() || "";
        if (!/^https?:\/\//i.test(uri)) dict.delete(key("A"));
      }
      action.delete(key("Next"));
    }
    for (const [, field] of dict.entries()) visit(field, seen);
  };
  const seen = new Set();
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) visit(obj, seen);
}
function baseline([x, y, r, t], angle) {
  return [
    [x, y, r, y],
    [r, y, r, t],
    [x, t, r, t],
    [x, y, x, t],
  ][(angle || 0) / 90];
}
function useAnnotation(pdf, page, m) {
  if (!m.rects?.length) return;
  const ctx = pdf.context;
  const left = Math.min(...m.rects.map((r) => r[0])),
    bottom = Math.min(...m.rects.map((r) => r[1]));
  const right = Math.max(...m.rects.map((r) => r[2])),
    top = Math.max(...m.rects.map((r) => r[3]));
  const quad = m.rects.flatMap(([x, y, r, t]) => [x, t, r, t, x, y, r, y]);
  const color = factor(m.color);
  const under = m.kind === "underline";
  const alpha = under ? 1 : 0.46;
  // Explicit normal appearance for viewers that cannot synthesize highlights.
  const instructions = [
    "q /GS gs",
    color.map(cleanNumber).join(" ") + (under ? " RG 1.2 w" : " rg"),
  ];
  for (const rect of m.rects) {
    const [x, y, r, t] = rect;
    if (under) {
      const [a, b, c, d] = baseline(rect, m.angle);
      instructions.push(
        [a - left, b - bottom, "m", c - left, d - bottom, "l S"]
          .map((v) => (typeof v === "number" ? cleanNumber(v) : v))
          .join(" "),
      );
    } else
      instructions.push([x - left, y - bottom, r - x, t - y].map(cleanNumber).join(" ") + " re f");
  }
  instructions.push("Q");
  const appearance = ctx.flateStream(instructions.join("\n"), {
    Type: "XObject",
    Subtype: "Form",
    FormType: 1,
    BBox: [-1, -1, right - left + 1, top - bottom + 1],
    Resources: { ExtGState: { GS: { Type: "ExtGState", ca: alpha, CA: alpha, BM: "Multiply" } } },
  });
  const annot = ctx.obj({
    Type: "Annot",
    Subtype: under ? "Underline" : "Highlight",
    Rect: [left - 1, bottom - 1, right + 1, top + 1],
    QuadPoints: quad,
    C: color,
    CA: alpha,
    T: PDFHexString.fromText("Calix"),
    Contents: PDFHexString.fromText(m.note || ""),
    NM: PDFHexString.fromText("Calix-" + m.id),
    F: 4,
    AP: { N: ctx.register(appearance) },
  });
  page.node.addAnnot(ctx.register(annot));
}
function bake(page, m) {
  const color = rgb(...factor(m.color));
  for (const rect of m.rects || []) {
    const [x, y, r, t] = rect;
    if (m.kind === "underline") {
      const [a, b, c, d] = baseline(rect, m.angle);
      page.drawLine({ start: { x: a, y: b }, end: { x: c, y: d }, thickness: 1.15, color });
    } else {
      page.drawRectangle({
        x,
        y,
        width: r - x,
        height: t - y,
        color,
        opacity: 0.46,
        blendMode: BlendMode.Multiply,
        borderWidth: 0,
      });
    }
  }
}

async function addFixedNotes(doc, p, marks) {
  const notes = marks.filter((m) => m.note);
  if (!notes.length) return;
  const box = p.getCropBox(),
    angle = ((p.getRotation().angle % 360) + 360) % 360;
  const width = angle % 180 ? box.height : box.width;
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  const ctx = canvas.getContext("2d");
  const font = "25px Calix, sans-serif";
  ctx.font = font;
  const lines = [];
  for (const [i, m] of notes.entries()) {
    const label = i + 1 + ".  " + (m.text || "").replace(/\s+/g, " ").slice(0, 44) + "   /   ";
    for (const para of (label + m.note).split(/\r?\n/)) {
      let line = "";
      for (const glyph of para) {
        if (ctx.measureText(line + glyph).width > 1300) {
          lines.push(line);
          line = "";
        }
        line += glyph;
      }
      lines.push(line);
      if (lines.length > 170)
        throw Error(trn("해당 쪽의 메모가 너무 깁니다. 편집 가능한 주석을 선택하세요."));
    }
  }
  canvas.height = lines.length * 37 + 55;
  ctx.fillStyle = "#f3f5fb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#213053";
  ctx.font = font;
  lines.forEach((s, i) => ctx.fillText(s, 48, 46 + i * 37));
  const image = await doc.embedPng(await canvasBytes(canvas));
  const amount = (width * canvas.height) / canvas.width;
  const { x, y, width: w, height: h } = box;
  const [l, b, r, t, dx, dy] = [
    [x, y - amount, x + w, y + h, x, y - amount],
    [x, y, x + w + amount, y + h, x + w + amount, y],
    [x, y, x + w, y + h + amount, x + w, y + h + amount],
    [x - amount, y, x + w, y + h, x - amount, y + h],
  ][angle / 90];
  const media = p.getMediaBox();
  const left = Math.min(l, media.x),
    bottom = Math.min(b, media.y);
  p.setMediaBox(
    left,
    bottom,
    Math.max(media.x + media.width, r) - left,
    Math.max(media.y + media.height, t) - bottom,
  );
  p.setCropBox(l, b, r - l, t - b);
  p.drawImage(image, { x: dx, y: dy, width, height: amount, rotate: degrees(angle) });
  canvas.width = canvas.height = 0;
}

// The screen's origin is top-left. Work in the rotation at which the mark
// was drawn. Image-only exports already include the final rotation.
// Only load the font shaper when a copy actually contains new text. Font
// objects are document-specific, even when splitting one recipe into files.
let fontBytes;
async function labelFont(doc, items, signal) {
  if (!items.some((item) => item.ink?.some((m) => m.kind === "text"))) return null;
  await import("./fontkit.js");
  if (!fontBytes) {
    const response = await fetch(new URL("./CalixSans-Medium.ttf", import.meta.url), { signal });
    if (!response.ok) throw Error(trn("문구에 사용할 글꼴을 열 수 없습니다."));
    fontBytes = new Uint8Array(await response.arrayBuffer());
  }
  signal?.throwIfAborted();
  doc.registerFontkit(globalThis.fontkit);
  const font = await doc.embedFont(fontBytes, {
    subset: true,
    features: { liga: false, clig: false },
  });
  return { font, chars: new Set(font.getCharacterSet()) };
}
async function drawEdits(doc, page, item, signal, labels) {
  const { x, y, width: w, height: h } = page.getCropBox();
  for (const mark of item.ink || []) {
    signal?.throwIfAborted();
    if (mark.kind === "crop") continue;
    const angle = (page.getRotation().angle - item.angle + mark.angle + 720) % 360;
    const transform = [
      [1, 0, 0, 1, x, y],
      [0, 1, -1, 0, x + w, y],
      [-1, 0, 0, -1, x + w, y + h],
      [0, -1, 1, 0, x, y + h],
    ][angle / 90];
    const [W, H] = angle % 180 ? [h, w] : [w, h];
    const unit = Math.min(w, h) / 595;
    const [x1, y1, x2, y2] = bounds(mark);
    const [left, bottom, width, height] = [x1 * W, (1 - y2) * H, (x2 - x1) * W, (y2 - y1) * H];
    const color = factor(mark.color);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...transform));
    if (mark.kind === "text") {
      const value = mark.text.normalize("NFC");
      const requested = mark.correction ? Math.min(mark.size * unit, height / 1.25) : mark.size * unit;
      if (mark.correction)
        page.drawRectangle({x:left, y:bottom, width, height, color:rgb(1,1,1),borderWidth:0});
      if (Array.from(value).every((c) => labels.chars.has(c.codePointAt(0)))) {
        const font = labels.font;
        const size = Math.min(requested, width / font.widthOfTextAtSize(value, 1));
        const baseline =
          font.heightAtSize(size, { descender: false }) - font.heightAtSize(size) / 2;
        page.drawText(value, {
          x: left,
          y: bottom + height / 2 - baseline,
          size,
          font,
          color: rgb(...color),
        });
      } else {
        // Keep system fallback glyphs such as emoji visible without rasterizing
        // the rest of the page.
        const canvas = document.createElement("canvas");
        const scale = Math.min(6 / unit, 7600 / width, 1000 / height);
        canvas.width = Math.max(1, Math.ceil(width * scale));
        canvas.height = Math.max(1, Math.ceil(height * scale));
        const ctx = canvas.getContext("2d");
        ctx.font = "500 " + requested * scale + "px Calix, 'Malgun Gothic', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillStyle = mark.color;
        ctx.fillText(mark.text, 0, canvas.height / 2, canvas.width);
        const img = await doc.embedPng(await canvasBytes(canvas));
        canvas.width = canvas.height = 0;
        page.drawImage(img, { x: left, y: bottom, width, height });
      }
    } else if (mark.kind === "pen") {
      page.pushOperators(
        setLineCap(1),
        setLineJoin(1),
        setStrokingRgbColor(...color),
        setLineWidth(mark.size * unit),
      );
      for (const [index, [a, b]] of mark.points.entries())
        page.pushOperators((index ? lineTo : moveTo)(a * W, (1 - b) * H));
      if (mark.points.length === 1) page.pushOperators(lineTo(left + 0.01, bottom));
      page.pushOperators(stroke());
    } else {
      page.drawRectangle({
        x: left,
        y: bottom,
        width,
        height,
        ...(mark.kind === "highlight"
          ? { color: rgb(...color), opacity: 0.32, borderWidth: 0 }
          : { borderColor: rgb(...color), borderWidth: mark.size * unit }),
      });
    }
    page.pushOperators(popGraphicsState());
  }
  const crop = item.ink.find((m) => m.kind === "crop");
  if (crop) {
    const [l, t, r, b] = cropBounds(crop, item.angle - page.getRotation().angle);
    page.setCropBox(x + l * w, y + (1 - b) * h, (r - l) * w, (b - t) * h);
  }
}

async function buildPDF(items, options, signal, report) {
  if (!items.length) throw Error(trn("저장할 쪽을 선택하세요."));
  const result = await PDFDocument.create();
  result.setProducer("Calix Interpreter");
  result.setCreator("Calix Interpreter");
  const labels = await labelFont(result, items, signal);
  const copied = new Map();
  if (!options.compress) {
    for (const src of new Set(items.map((item) => item.source))) {
      signal?.throwIfAborted();
      const list = items.filter((v) => v.source === src);
      const original = await parsed(src);
      // Isolate mutable page dictionaries for duplicates. pdf-lib shares
      // references within a copyPages call, including annotation arrays.
      const batches = [],
        seen = new Map();
      for (const item of list) {
        const at = seen.get(item.n) || 0;
        (batches[at] ??= []).push(item);
        seen.set(item.n, at + 1);
      }
      for (const batch of batches) {
        signal?.throwIfAborted();
        const pages = await result.copyPages(
          original,
          batch.map((v) => v.n - 1),
        );
        batch.forEach((item, i) => copied.set(item, pages[i]));
      }
    }
  }
  for (const [idx, item] of items.entries()) {
    signal?.throwIfAborted();
    const { n, source, angle } = item;
    report(trn("사본 만드는 중  {0} / {1}", idx + 1, items.length));
    const notes = options.marks === "none" ? [] : marksFor(item);
    if (notes.some((m) => !m.rects?.length))
      throw Error(trn("이전 버전의 주석이 있습니다. 해당 쪽을 열어 위치를 확인한 뒤 다시 시도하세요."));
    let p;
    if (options.compress) {
      const opts = await raster(
        source.pdf,
        n,
        angle,
        options.quality < 60 ? 1.25 : options.quality < 85 ? 1.7 : 2.3,
        4400000,
        signal,
      );
      const full = pageView(opts.page, 1, angle);
      if (notes.length) paintMarks(opts, notes);
      const image = await result.embedJpg(
        await canvasBytes(opts.canvas, "image/jpeg", options.quality / 100),
      );
      p = result.addPage([full.width, full.height]);
      p.drawImage(image, { x: 0, y: 0, width: full.width, height: full.height });
      opts.canvas.width = opts.canvas.height = 0;
      if (!source.view?.tiles.has(n)) opts.page.cleanup();
    } else {
      p = result.addPage(copied.get(item));
      p.setRotation(degrees((p.getRotation().angle + angle + 360) % 360));
      for (const note of notes)
        options.marks === "edit" ? useAnnotation(result, p, note) : bake(p, note);
    }
    if (item.ink?.length) await drawEdits(result, p, item, signal, labels);
    if (options.compress || options.marks === "flat") await addFixedNotes(result, p, notes);
    if (idx % 6 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  stripActions(result);
  const bytes = await result.save({
    addDefaultPage: false,
    objectsPerTick: 40,
    updateFieldAppearances: false,
  });
  await checkPDF(bytes, items.length, signal, (n) =>
    report(trn("읽기 확인  {0} / {1}", n, items.length)),
  );
  return bytes;
}

export async function compose(items, options, signal, report) {
  if (options.split) {
    const files = {};
    for (const [idx, item] of items.entries()) {
      const file = String(idx + 1).padStart(4, "0") + "-p" + item.n + ".pdf";
      files[file] = await buildPDF([item], options, signal, (msg) =>
        report(idx + 1 + "/" + items.length + "  " + msg),
      );
    }
    return zipSync(files, { level: 0 });
  }
  return buildPDF(items, options, signal, report);
}

function decodeRGB(stream) {
  const raw = stream.dict;
  const width = raw.lookup(key("Width"), PDFNumber).asNumber(),
    height = raw.lookup(key("Height"), PDFNumber).asNumber();
  const space = raw.lookup(key("ColorSpace"))?.toString();
  const channels = { "/DeviceGray": 1, "/DeviceRGB": 3 }[space];
  if (
    !channels ||
    width * height > 20000000 ||
    width < 1 ||
    height < 1 ||
    raw.has(key("Decode")) ||
    raw.has(key("SMask")) ||
    raw.lookup(key("BitsPerComponent"))?.asNumber() !== 8
  )
    return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d"),
    pixels = ctx.createImageData(width, height);
  const size = width * height * channels;
  const bytes = decodePDFRawStream(stream).getBytes(size + 1);
  if (bytes.length !== size) return;
  for (let p = 0; p < width * height; p++) {
    pixels.data[4 * p] = bytes[p * channels];
    pixels.data[4 * p + 1] = bytes[p * channels + channels - 1 - (channels === 3 ? 1 : 0)];
    pixels.data[4 * p + 2] = bytes[p * channels + channels - 1];
    pixels.data[4 * p + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
export async function originalImages(item) {
  const doc = await parsed(item.source);
  const seen = new Set(),
    assets = [];
  const visit = (resources, depth) => {
    if (depth > 14 || !resources) return;
    const objects = resources.lookup(key("XObject"));
    if (!(objects instanceof PDFDict)) return;
    for (const [, ref] of objects.entries()) {
      const obj = doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream) || seen.has(obj)) continue;
      seen.add(obj);
      const subtype = obj.dict.get(key("Subtype"))?.toString();
      if (subtype === "/Form") {
        visit(obj.dict.lookup(key("Resources")), depth + 1);
        continue;
      }
      if (subtype !== "/Image") continue;
      const filter = obj.dict.get(key("Filter"))?.toString() || "";
      const width = obj.dict.lookup(key("Width"))?.asNumber(),
        height = obj.dict.lookup(key("Height"))?.asNumber();
      if (filter === "/DCTDecode" || filter === "/JPXDecode") {
        const ext = filter === "/DCTDecode" ? "jpg" : "jp2";
        assets.push({
          ext,
          width,
          height,
          type: trn("원본 {0}", ext.toUpperCase()),
          data: async () => obj.getContents().slice(),
        });
      } else {
        assets.push({
          ext: "png",
          width,
          height,
          type: trn("원본 화소 PNG"),
          data: async () => {
            try {
              const c = decodeRGB(obj);
              if (c) {
                const bytes = await canvasBytes(c);
                c.width = c.height = 0;
                return bytes;
              }
            } catch {}
            throw Error(trn("원본 추출을 지원하지 않는 색상 형식입니다. 영역 캡처를 이용하세요."));
          },
        });
      }
    }
  };
  visit(doc.getPage(item.n - 1).node.Resources(), 0);
  return assets;
}
