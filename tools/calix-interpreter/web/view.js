import { trn } from "./language-ui.js";
import { TextLayer, pageView, canvasFor, dimensions } from "./pdf-source.js";
import { withOCR } from "./ocr.js";
import { capture, screenRects, edge, viewportRect } from "./geometry.js";
const $ = (id) => document.getElementById(id);
const element = (tag, cls) => {
  const el = document.createElement(tag);
  el.className = cls;
  return el;
};
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pt = 96 / 72,
  gap = 19;
const cssSize = (el, width, height) => {
  el.style.width = width + "px";
  el.style.height = height + "px";
};

// Each text layer is immutable after rendering. Keep UTF-16 offsets with
// that layer, so a dense result page needs just one walk through its runs.
const offsetCache = new WeakMap();
function offset(nodes, value) {
  let runs = offsetCache.get(nodes);
  if (!runs) {
    runs = [];
    let end = 0;
    for (const el of nodes) {
      const text = el.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE || !text.length) continue;
      end += text.length;
      runs.push({text, end});
    }
    offsetCache.set(nodes, runs);
  }
  let lo = 0, hi = runs.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (runs[mid].end < value) lo = mid + 1;
    else hi = mid;
  }
  if (lo === runs.length || value < 0) return;
  const {text, end} = runs[lo];
  return [text, text.length - (end - value), lo];
}
function dispose(tile) {
  tile.dead = true;
  tile.render?.cancel();
  tile.text?.cancel?.();
  if (tile.ready) tile.page?.cleanup();
  tile.node.remove();
  tile.node.querySelectorAll("canvas").forEach((c) => {
    c.width = c.height = 0;
  });
}
// WebView2 can use different fallback fonts for canvas metrics and DOM
// selection. Align the hit area to the width recorded in the PDF. Read all
// bounds before changing transforms so this takes a single layout per page.
function alignTextRuns(spans, content, viewport) {
  if (spans.length !== content.items.length || spans.length > 12000) return;
  const vertical = viewport.rotation % 180 !== 0;
  const scale = viewport.scale * viewport.userUnit;
  const fixes = [];
  for (let i = 0; i < spans.length; i++) {
    const run = content.items[i];
    if (
      !run.str ||
      run.str.length < 2 ||
      !run.str.trim() ||
      run.transform[1] !== 0 ||
      content.styles[run.fontName]?.vertical
    )
      continue;
    const span = spans[i];
    const box = span.getBoundingClientRect();
    const width = vertical ? box.height : box.width;
    const target = run.width * scale;
    if (width < 1 || Math.abs(target - width) < 0.5) continue;
    const ratio = target / width;
    const current = Number(span.style.getPropertyValue("--scale-x") || 1);
    if (ratio >= 0.5 && ratio <= 2 && current > 0) fixes.push([span, current * ratio]);
  }
  for (const [span, value] of fixes) span.style.setProperty("--scale-x", value);
}

function scrollToQuote(first, tile) {
  const clip = $("scroll");
  const turn = tile.viewport?.rotation ?? 0;
  // If a line no longer fits, keep its reading edge visible.
  first.scrollIntoView({
    block: first.offsetHeight <= clip.clientHeight ? "center" : turn === 270 ? "end" : "start",
    inline: first.offsetWidth <= clip.clientWidth ? "nearest" : turn === 180 ? "end" : "start",
  });
  if (!tile.flow) clip.scrollTop = Math.max(clip.scrollTop, tile.node.offsetTop - gap);
}

function paint(tile, data, kind, batch, reveal) {
  if (data.rects?.length && tile.viewport) {
    let first;
    for (const box of screenRects(data, tile.viewport)) {
      const mark = element("i", kind + " " + data.kind);
      mark.dataset.mark = data.id;
      mark.style.left = box.x + "px";
      mark.style.top = box.y + "px";
      cssSize(mark, box.width, box.height);
      mark.style.background = data.color + "88";
      if (data.kind === "underline") {
        mark.style.background = "none";
        mark.style[edge(box.turn)] =
          Math.max(1.6, tile.viewport.scale * 1.25) + "px solid " + data.color;
      }
      batch.nodes.append(mark);
      first ||= mark;
    }
    if (first && data.note) first.classList.add("with-note");
    if (first && reveal) batch.focus = first;
    return;
  }
  const a = offset(tile.text.textDivs, data.from),
    b = offset(tile.text.textDivs, data.to);
  if (!a || !b) return;
  const frame = (batch.frame ??= tile.node.getBoundingClientRect());
  let first;
  const segments = [];
  const range = new Range();
  if (tile.flow) {
    // Skip unrelated paragraphs and their block boxes.
    const runs = offsetCache.get(tile.text.textDivs);
    for (let i = a[2]; i <= b[2]; i++) {
      const {text} = runs[i];
      const start = i === a[2] ? a[1] : 0;
      const end = i === b[2] ? b[1] : text.length;
      if (start === end) continue;
      range.setStart(text, start);
      range.setEnd(text, end);
      segments.push(...range.getClientRects());
    }
  } else {
    range.setStart(a[0], a[1]);
    range.setEnd(b[0], b[1]);
    segments.push(...range.getClientRects());
  }
  for (const r of segments) {
    if (r.width < 0.2 || r.height < 0.2) continue;
    const el = element("i", kind + (data.kind ? " " + data.kind : ""));
    if (data.color) el.style.background = data.color + "88";
    if (data.kind === "underline") {
      el.style.background = "none";
      el.style.borderBottom = "2px solid " + data.color;
    }
    if (data.id) el.dataset.mark = data.id;
    el.style.left = r.left - frame.left + "px";
    el.style.top = r.top - frame.top + "px";
    cssSize(el, r.width, r.height);
    batch.nodes.append(el);
    first ||= el;
  }
  if (first && data.note) first.classList.add("with-note");
  if (first && reveal) batch.focus = first;
}

export class View {
  constructor(pdf, shelf, initial, change, warn) {
    this.pdf = pdf;
    this.shelf = shelf;
    this.change = change;
    this.warn = warn;
    this.length = pdf.numPages;
    this.tiles = new Map();
    this.dim = new Map();
    this.layout = [];
    this.scroll = $("scroll");
    this.strip = $("sheets");
    this.current = initial.page;
    this.zoom = initial.zoom;
    this.fit = initial.fit;
    this.turn = initial.turn;
    this.hits = new Map();
    this.back = [];
    this.forward = [];
    this.thumbnails = new Map();
    this.textCache = new Map();
    this.scroller = () => {
      if (this.target && this.directTop !== undefined &&
          Math.abs(this.scroll.scrollTop - this.directTop) > 0.75) this.target = null;
      this.refresh();
    };
    this.thumbing = () => this.renderThumbs();
    this.observer = new ResizeObserver(() => {
      if (
        this.scroll.clientWidth &&
        (this.w !== this.scroll.clientWidth || this.h !== this.scroll.clientHeight)
      )
        this.reflow(this.target || this.anchor(), true);
      this.renderThumbs();
    });
  }
  async init(start) {
    const page = await this.pdf.getPage(this.current);
    this.standard = dimensions(page);
    this.dim.set(this.current, this.standard);
    this.target = start;
    this.reflow(start);
    this.observer.observe(this.scroll);
    this.observer.observe($("thumbs"));
    this.scroll.addEventListener("scroll", this.scroller, { passive: true });
    $("thumbs").addEventListener("scroll", this.thumbing, { passive: true });
    this.centerThumb();
    this.measure();
  }
  async measure() {
    // The first page can appear immediately. Get actual sizes progressively, keeping
    // the same position if landscape pages above it change the document height.
    let dirty = false;
    for (let n = 1; n <= Math.min(this.length, 1000) && !this.disposed; n++) {
      if (!this.dim.has(n)) {
        try {
          const s = dimensions(await this.pdf.getPage(n));
          if (this.disposed) return;
          this.dim.set(n, s);
          dirty ||= s.width !== this.standard.width || s.height !== this.standard.height;
        } catch {
          /* Render reports unreadable pages if the user reaches them. */
        }
      }
      if (n % 32 === 0) {
        if (dirty) {
          this.reflow(this.target || this.anchor(), true);
          dirty = false;
        }
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
    }
    if (dirty) this.reflow(this.target || this.anchor(), true);
  }
  position(top) {
    let a = 1,
      b = this.length;
    while (a < b) {
      const mid = (a + b + 1) >> 1;
      if (this.layout[mid].top <= top) a = mid;
      else b = mid - 1;
    }
    return a;
  }
  anchor() {
    const box = this.layout[this.current];
    return {
      page: this.current,
      left:
        this.scroll.scrollWidth > this.scroll.clientWidth
          ? clamp(this.scroll.scrollLeft / (this.scroll.scrollWidth - this.scroll.clientWidth), 0, 1)
          : 0.5,
      offset: box ? clamp((this.scroll.scrollTop + gap - box.top) / box.h, 0, 1) : 0,
    };
  }
  state() {
    return {
      ...this.anchor(),
      fit: this.fit,
      zoom: this.zoom,
      turn: this.turn,
      tab: this.panel === "search" ? "pages" : this.panel || "",
    };
  }
  reflow(anchor, reuse = false) {
    if (this.disposed || !this.standard || !this.scroll.clientWidth) return;
    const w = (this.w = this.scroll.clientWidth),
      h = (this.h = this.scroll.clientHeight);
    const previous = this.layout;
    const sizes = (this.layout = [null]);
    let y = gap,
      width = w;
    const limit = Math.max(1000, 30000000 / this.length);
    const available = Math.max(100, w - (w < 600 ? 22 : 70));
    for (let n = 1; n <= this.length; n++) {
      const original = this.dim.get(n) || this.standard;
      const [pw, ph] =
        this.turn % 180 ? [original.height, original.width] : [original.width, original.height];
      const scale =
        this.fit === "page"
          ? Math.min(available / pw, (h - 2 * gap) / ph)
          : this.fit === "width"
            ? Math.min(available / pw, 2.55)
            : this.zoom * pt;
      const effective = clamp(scale, 0.0001, Math.min(limit / ph, 75000 / pw));
      const page = {
        top: y,
        w: Math.ceil(pw * effective),
        h: Math.ceil(ph * effective),
        scale: effective,
        original,
      };
      sizes.push(page);
      y += page.h + gap;
      width = Math.max(width, page.w + 22);
    }
    cssSize(this.strip, width, y);
    // Measuring other pages and resizing the sidebar can change placement
    // without changing a page's pixels. Keep its text selection and canvas.
    if (!reuse) this.clearPages();
    else for (const [n, tile] of this.tiles) {
      const old = previous[n], next = sizes[n];
      if (old.scale !== next.scale || old.original.width !== next.original.width ||
          old.original.height !== next.original.height || tile.failed) {
        dispose(tile);
        this.tiles.delete(n);
      } else if (old.top !== next.top) tile.node.style.top = next.top + "px";
    }
    this.go(anchor.page, anchor.offset, false);
    this.scroll.scrollLeft = Math.max(0, (width - w) * (anchor.left ?? 0.5));
  }
  clearPages() {
    this.tiles.forEach(dispose);
    this.tiles.clear();
  }
  go(page, offset = 0, record = true) {
    const n = clamp(Math.round(page) || 1, 1, this.length);
    if (record) this.target = null;
    if (record && n !== this.current && this.layout.length) {
      this.back.push(this.anchor());
      if (this.back.length > 100) this.back.shift();
      this.forward.length = 0;
    }
    this.current = n;
    const box = this.layout[this.current];
    if (!box) return;
    this.scroll.scrollTop = box.top - gap + box.h * clamp(offset || 0, 0, 1);
    this.directTop = this.scroll.scrollTop;
    this.paintVisible();
    this.centerThumb();
  }
  history(direction) {
    const from = direction === -1 ? this.back : this.forward;
    const to = direction === -1 ? this.forward : this.back;
    if (!from.length) return;
    to.push(this.anchor());
    const { page, offset, left } = from.pop();
    this.target = null;
    this.go(page, offset, false);
    if (Number.isFinite(left))
      this.scroll.scrollLeft = Math.max(0, this.scroll.scrollWidth - this.scroll.clientWidth) * left;
  }
  refresh() {
    if (this.raf || this.disposed) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (!this.disposed) this.paintVisible();
    });
  }
  paintVisible() {
    const { scrollTop: top, clientHeight: h } = this.scroll;
    // At small zoom several pages share the viewport. A link or typed page
    // number wins until the user scrolls vertically, even at the bottom edge.
    if (this.directTop !== undefined && Math.abs(top - this.directTop) > 0.75)
      this.directTop = undefined;
    const current =
      this.directTop !== undefined
        ? this.current
        : this.position(top + Math.min(h * 0.4, Math.max(24, h / 3)));
    const changed = current !== this.current;
    this.current = current;
    const a = Math.max(1, this.position(Math.max(0, top - h * 0.6)));
    const b = Math.min(this.length, this.position(top + h * 1.6));
    for (const [n, t] of this.tiles) {
      if (n < a || n > b) {
        dispose(t);
        this.tiles.delete(n);
      }
    }
    for (let n = a; n <= b; n++) if (!this.tiles.has(n)) this.tile(n);
    if (changed) this.centerThumb();
    this.renderThumbs();
    this.change();
  }
  async tile(n) {
    const box = this.layout[n],
      node = element("div", "sheet");
    node.dataset.page = n;
    node.style.top = box.top + "px";
    cssSize(node, box.w, box.h);
    node.setAttribute("aria-label", trn("{0}쪽", n));
    const tag = element("span", "tag");
    tag.textContent = n + " / " + this.length;
    node.append(tag);
    const next = Array.from(this.strip.children).find((el) => Number(el.dataset.page) > n);
    this.strip.insertBefore(node, next || null);
    const tile = { node, n };
    this.tiles.set(n, tile);
    try {
      const page = await this.pdf.getPage(n);
      if (tile.dead) return;
      const size = dimensions(page);
      if (!this.dim.has(n)) {
        this.dim.set(n, size);
        if (size.width !== this.standard.width || size.height !== this.standard.height) {
          this.reflow(this.target || this.anchor(), true);
          return;
        }
      }
      const viewport = pageView(page, box.scale, this.turn);
      tile.viewport = viewport;
      node.pageView = viewport;
      node.baseAngle = page.rotate || 0;
      tile.page = page;
      const opts = canvasFor(viewport, 8500000);
      tile.render = page.render(opts);
      await tile.render.promise;
      if (tile.dead) return;
      tile.render = null;
      node.replaceChildren(opts.canvas);
      if (!this.firstFrame && n === this.current) {
        this.firstFrame = true;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (!tile.dead) performance.mark("calix-first-page");
            else this.firstFrame = false;
          }),
        );
      }
      const text = element("div", "textLayer");
      text.style.setProperty("--total-scale-factor", viewport.scale * page.userUnit);
      text.style.setProperty("--scale-round-x", "1px");
      text.style.setProperty("--scale-round-y", "1px");
      tile.layer = element("div", "layer");
      node.append(text, tile.layer);
      void this.internalLinks(tile, page, viewport);
      const content = await this.content(n);
      if (tile.dead) return;
      tile.text = new TextLayer({ textContentSource: content, container: text, viewport });
      await tile.text.render();
      if (tile.dead) return;
      alignTextRuns(tile.text.textDivs, content, viewport);
      tile.ready = true;
      node.dataset.text = content.items.some((item) => item.str?.trim()) ? "yes" : "no";
      if (n === this.current) this.change();
      this.decorate(n);
      if (n === this.current) this.target = null;
    } catch (e) {
      if (tile.dead) return;
      tile.failed = true;
      if (n === this.current) this.target = null;
      if (!node.querySelector("canvas")) {
        node.classList.add("error");
        node.textContent = trn("{0}쪽을 표시하지 못했습니다.", n);
      } else this.warn(trn("해당 쪽의 텍스트를 읽지 못했습니다."));
      console.warn("page", n, e.name);
    }
  }
  async destination(dest) {
    try {
      const target = typeof dest === "string" ? await this.pdf.getDestination(dest) : dest;
      const index = Number.isInteger(target[0]) ? target[0] : await this.pdf.getPageIndex(target[0]);
      if (!Number.isInteger(index) || index < 0 || index >= this.length) throw Error();
      this.go(index + 1);
    } catch {
      this.warn(trn("해당 쪽을 찾지 못했습니다."));
    }
  }
  async internalLinks(tile, page, viewport) {
    // Follow explicit same-document destinations only. Do not run PDF actions,
    // launch other files, load remote links or interpolate PDF markup.
    try {
      const notes = await page.getAnnotations({ intent: "display" });
      if (tile.dead) return;
      for (const item of notes.slice(0, 500)) {
        if (
          item.subtype !== "Link" ||
          !item.dest ||
          item.url ||
          item.action ||
          !Array.isArray(item.rect)
        )
          continue;
        const [x, y, u, v] = viewportRect(viewport, item.rect);
        if (![x, y, u, v].every(Number.isFinite)) continue;
        const jump = element("button", "internal");
        jump.title = trn("문서 안에서 이동");
        jump.ariaLabel = jump.title;
        jump.style.left = Math.min(x, u) + "px";
        jump.style.top = Math.min(y, v) + "px";
        cssSize(jump, Math.abs(x - u), Math.abs(y - v));
        jump.onclick = () => this.destination(item.dest);
        tile.node.append(jump);
      }
    } catch {
      /* A missing link must not prevent reading the page. */
    }
  }
  async content(n) {
    if (!this.textCache.has(n)) {
      const pending = this.pdf.getPage(n).then((p) => p.getTextContent());
      this.textCache.set(n, pending);
      pending.catch(() => {
        if (this.textCache.get(n) === pending) this.textCache.delete(n);
      });
      if (this.textCache.size > 28) this.textCache.delete(this.textCache.keys().next().value);
    }
    const content = await this.textCache.get(n);
    return withOCR(content, this.shelf.ocr[n - 1]);
  }
  async raw(n) {
    return (await this.content(n)).items.map((i) => i.str || "").join("");
  }
  marksAt(n) {
    const marks = this.shelf.marks;
    if (this.indexedMarks !== marks) {
      const index = new Map();
      for (const mark of marks) {
        if (!index.has(mark.page)) index.set(mark.page, []);
        index.get(mark.page).push(mark);
      }
      this.indexedMarks = marks;
      this.pageMarks = index;
    }
    return this.pageMarks.get(n) || [];
  }
  decorate(n) {
    const tile = this.tiles.get(n);
    if (!tile?.ready) return;
    const batch = { nodes: document.createDocumentFragment() };
    const upgrades = [];
    for (const mark of this.marksAt(n)) {
      if (mark.from < 0) continue;
      if (!this.flow && this.shelf.initialized && !mark.rects?.length && !this.shelf.failed) {
        const spans = tile.text.textDivs,
          start = offset(spans, mark.from),
          end = offset(spans, mark.to);
        if (start && end) {
          const range = new Range();
          range.setStart(start[0], start[1]);
          range.setEnd(end[0], end[1]);
          const rects = capture(range, tile.node);
          if (
            rects.length &&
            (!mark.text || range.toString().replace(/\s/g, "") === mark.text.replace(/\s/g, ""))
          ) {
            upgrades.push({ mark: { ...mark, rects, angle: tile.node.baseAngle || 0 }, add: true });
          }
        }
      }
      // A committed save replaces the objects in shelf.marks. Rows in the
      // sidebar can outlive those objects, so compare their persisted IDs.
      paint(tile, mark, "saved", batch, !!mark.id && mark.id === this.reveal?.id);
    }
    if (upgrades.length) void this.shelf.editMany(upgrades).catch(() => {});
    for (const found of this.hits.get(n) || [])
      paint(tile, found, found === this.selectedHit ? "hit" : "match", batch, this.reveal === found);
    if (this.excerpt?.page === n) paint(tile, this.excerpt, "hit", batch, this.excerpt === this.reveal);
    tile.layer.replaceChildren(batch.nodes);
    if (batch.focus) scrollToQuote(batch.focus, tile);
    if (this.reveal?.page === n) {
      if (this.current === n && !this.flow) this.directTop = this.scroll.scrollTop;
      this.reveal = null;
    }
  }
  repaint() {
    this.tiles.forEach((_, n) => this.decorate(n));
    this.renderThumbs();
  }
  locate(result) {
    if (!result) return;
    clearTimeout(this.excerptTimer);
    this.excerpt = result.kind === "quote" ? result : null;
    if (this.excerpt)
      this.excerptTimer = setTimeout(() => {
        this.excerpt = null;
        if (!this.disposed) this.repaint();
      }, 4500);
    this.reveal = result.from >= 0 ? result : null;
    this.go(result.page);
    this.repaint();
  }
  scaleTo(mode, value) {
    this.fit = mode;
    if (value) this.zoom = clamp(value, 0.1, 6);
    this.reflow(this.anchor());
  }
  magnification() {
    return this.layout[this.current]?.scale / pt || 1;
  }
  step(amount) {
    this.scaleTo("custom", this.magnification() * amount);
  }
  rotate() {
    this.turn = (this.turn + 90) % 360;
    this.thumbnails.forEach(dispose);
    this.thumbnails.clear();
    this.reflow({ page: this.current, offset: 0 });
    this.centerThumb();
  }
  centerThumb() {
    if (this.panel !== "pages") return;
    const el = $("thumbs"),
      top = (this.current - 1) * 198;
    if (top < el.scrollTop || top + 198 > el.scrollTop + el.clientHeight)
      el.scrollTop = Math.max(0, top - Math.max(0, (el.clientHeight - 198) / 2));
  }
  renderThumbs() {
    const side = $("thumbs");
    if (this.panel !== "pages" || !side.clientHeight || this.disposed) return;
    let spacer = side.firstElementChild;
    if (!spacer) {
      spacer = element("div", "spacer");
      spacer.style.position = "relative";
      spacer.style.height = 198 * this.length + "px";
      side.append(spacer);
    }
    const first = Math.max(1, Math.floor(side.scrollTop / 198)),
      last = Math.min(this.length, Math.ceil((side.scrollTop + side.clientHeight) / 198) + 1);
    for (const [n, t] of this.thumbnails) {
      if (n < first || n > last) {
        dispose(t);
        this.thumbnails.delete(n);
      }
    }
    for (let n = first; n <= last; n++) {
      if (!this.thumbnails.has(n)) this.preview(spacer, n);
      const { node } = this.thumbnails.get(n);
      node.classList.toggle("current", n === this.current);
      node.classList.toggle(
        "has-mark",
        this.marksAt(n).some((m) => m.from === -1),
      );
      const current = n === this.current ? "page" : "false";
      if (node.getAttribute("aria-current") !== current) node.setAttribute("aria-current", current);
    }
  }
  async preview(container, n) {
    const node = element("button", "thumb");
    node.ariaLabel = trn("{0}쪽", n);
    node.style.cssText = "position:absolute;top:" + (n - 1) * 198 + "px;height:186px";
    node.dataset.thumb = n;
    node.onclick = () => {
      this.go(n);
      this.scroll.focus({ preventScroll: true });
    };
    const holder = element("div", "frame");
    const number = element("span", "number");
    number.textContent = n;
    node.append(holder, number);
    container.append(node);
    const tile = { node };
    this.thumbnails.set(n, tile);
    try {
      const page = await this.pdf.getPage(n);
      if (tile.dead) return;
      dimensions(page);
      const view = pageView(page, 1, this.turn);
      const viewport = pageView(page, Math.min(126 / view.width, 156 / view.height), this.turn);
      cssSize(holder, viewport.width, viewport.height);
      const opts = canvasFor(viewport, 140000, 2);
      tile.render = page.render(opts);
      await tile.render.promise;
      tile.render = null;
      if (!tile.dead) holder.append(opts.canvas);
    } catch {
      if (!tile.dead) holder.textContent = "—";
    }
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.excerptTimer);
    this.pageMarks?.clear();
    this.indexedMarks = null;
    this.observer.disconnect();
    this.scroll.removeEventListener("scroll", this.scroller);
    $("thumbs").removeEventListener("scroll", this.thumbing);
    this.clearPages();
    this.thumbnails.forEach(dispose);
    this.textCache.clear();
    cancelAnimationFrame(this.raf);
    this.thumbnails.clear();
    $("thumbs").replaceChildren();
  }
}

export function selection() {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const spans = [];
  for (const layer of document.querySelectorAll(".textLayer")) {
    if (!range.intersectsNode(layer)) continue;
    const row = {
      page: Number(layer.parentElement.dataset.page),
      from: 0,
      to: layer.textContent.length,
    };
    const head = document.createRange();
    head.selectNodeContents(layer);
    if (layer.contains(range.startContainer)) {
      head.setEnd(range.startContainer, range.startOffset);
      row.from = head.toString().length;
    }
    if (layer.contains(range.endContainer)) {
      head.setEnd(range.endContainer, range.endOffset);
      row.to = head.toString().length;
    }
    if (row.to > row.from) {
      row.text = layer.textContent.slice(row.from, row.to);
      row.angle = layer.parentElement.baseAngle || 0;
      const local = range.cloneRange();
      if (!layer.contains(range.startContainer)) local.setStart(layer, 0);
      if (!layer.contains(range.endContainer)) local.setEnd(layer, layer.childNodes.length);
      const copy = local.cloneContents();
      for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
      row.text = copy.textContent || row.text;
      if (layer.parentElement.locationAt) {
        row.anchor = layer.parentElement.locationAt(row.from);
        row.rects = [];
        row.text = [...layer.querySelectorAll("span")]
          .filter((t) => local.intersectsNode(t))
          .map((t) => {
            const r = local.cloneRange();
            if (!t.contains(r.startContainer)) r.setStart(t, 0);
            if (!t.contains(r.endContainer)) r.setEnd(t, t.childNodes.length);
            return r.toString();
          })
          .join("\n");
      } else row.rects = capture(local, layer.parentElement);
      spans.push(row);
    }
  }
  const text =
    spans.length === 1 &&
    document.querySelector(".textLayer")?.closest("#sheets") &&
    range.startContainer.parentElement?.closest(".textLayer") &&
    range.endContainer.parentElement?.closest(".textLayer")
      ? sel.toString().trim()
      : spans
          .map((s) => s.text)
          .join("\n")
          .trim();
  return spans.length && text ? { text, spans, rect: range.getBoundingClientRect() } : null;
}
