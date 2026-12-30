import { trn } from "./language-ui.js";
import { View } from "./view.js";
import { $, button, el } from "./ui.js";

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const paragraph = (chapter, at) => {
  let lo = 0,
    hi = chapter.items.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (chapter.items[mid].from <= at) lo = mid;
    else hi = mid;
  }
  return lo;
};
function spot(span, k) {
  const node = span.firstChild;
  if (!node) return null;
  k = clamp(k || 0, 0, node.length - 1);
  const range = new Range();
  range.setStart(node, k);
  range.setEnd(node, k + 1);
  return range.getBoundingClientRect();
}
// Sync and annotations use chapter and character offsets. Only the local
// record contains the text. Rewrapping never creates new page numbers.
export class Flow extends View {
  constructor(book, ...args) {
    super(book, ...args);
    this.flow = true;
    this.fit = "custom";
    this.turn = 0;
    this.zoom = clamp(this.zoom, 0.6, 3);
  }
  chapter(n = this.current) {
    return this.pdf.chapters[n - 1];
  }
  async content(n) {
    return this.chapter(n);
  }
  label(n, from) {
    return trn("{0}장", n) + (from >= 0 ? " " + trn("{0}문단", paragraph(this.chapter(n), from) + 1) : "");
  }
  location(n, from) {
    const ch = this.chapter(n),
      p = paragraph(ch, from);
    return { chapter: n - 1, paragraph: p, character: from - ch.items[p].from };
  }
  async init(start) {
    this.layout = [{}];
    this.reflow(start);
    this.observer.observe(this.scroll);
    this.observer.observe($("thumbs"));
    this.scroll.addEventListener("scroll", this.scroller, { passive: true });
    this.centerThumb();
  }
  mount(n) {
    this.clearPages();
    $("sheets").replaceChildren();
    this.current = n;
    const ch = this.chapter(n);
    const node = el("article", "sheet flow-sheet");
    node.dataset.page = String(n);
    node.dataset.text = "yes";
    node.locationAt = (at) => this.location(n, at);
    const layer = el("div", "layer");
    const text = el("div", "textLayer");
    const textDivs = [];
    for (const [i, item] of ch.items.entries()) {
      const p = el(item.level ? "h" + item.level : "p");
      p.dataset.paragraph = String(i);
      if (item.block) p.dataset.block = item.block;
      const run = el("span", "", item.str);
      textDivs.push(run);
      p.append(run);
      text.append(p);
    }
    const head = el("div", "book-heading");
    head.append(
      el("strong", "", this.pdf.kind.toUpperCase()),
      el("span", "", n + " / " + this.length),
    );
    node.append(head, text, layer);
    if (n < this.length) {
      const nav = el("div", "book-next");
      nav.append(button(trn("다음 장"), () => this.go(n + 1), "quiet", "right"));
      node.append(nav);
    }
    this.strip.append(node);
    this.tiles.set(n, { node, layer, text: { textDivs, cancel() {} }, ready: true, flow: true });
    this.renderThumbs();
  }
  anchor() {
    const n = this.current;
    if (!this.tiles.has(n)) return { page: n, offset: 0 };
    if (
      (this.w !== this.scroll.clientWidth || this.h !== this.scroll.clientHeight) &&
      this.last?.page === n
    )
      return this.last;
    const spans = this.tiles.get(n).text.textDivs,
      ch = this.chapter(n);
    const offset =
      this.scroll.scrollTop / Math.max(1, this.scroll.scrollHeight - this.scroll.clientHeight);
    if (offset <= 0) return (this.last = { page: n, offset: 0, anchor: this.location(n, 0) });
    const edge = this.scroll.getBoundingClientRect().top + 1;
    let lo = 0,
      hi = spans.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (spans[mid].getBoundingClientRect().bottom < edge) lo = mid + 1;
      else hi = mid;
    }
    const para = lo;
    lo = 0;
    hi = ch.items[para].str.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (spot(spans[para], mid).bottom <= edge) lo = mid + 1;
      else hi = mid;
    }
    const at = spot(spans[para], lo);
    return (this.last = {
      page: n,
      offset: clamp(offset, 0, 1),
      anchor: { chapter: n - 1, paragraph: para, character: lo },
      inset: clamp((at.top - edge) / Math.max(at.height, 1), -2, 5),
    });
  }
  reflow(pos) {
    if (!this.layout.length || this.disposed) return;
    this.target = null;
    this.h = this.scroll.clientHeight;
    this.w = this.scroll.clientWidth;
    const n = clamp(pos?.page || this.current, 1, this.length);
    if (!this.tiles.has(n)) this.mount(n);
    this.fit = "custom";
    this.zoom = clamp(this.zoom, 0.6, 3);
    const tile = this.tiles.get(n);
    tile.node.style.fontSize = 18 * this.zoom + "px";
    const anchor = pos?.anchor;
    const span = anchor?.chapter === n - 1 ? tile.text.textDivs[anchor.paragraph] : null;
    if (
      span &&
      Number.isInteger(anchor.character) &&
      (pos.offset > 0 || anchor.character > 0 || anchor.paragraph > 0)
    ) {
      const p = spot(span, anchor.character);
      this.scroll.scrollTop +=
        p.top -
        this.scroll.getBoundingClientRect().top -
        1 -
        p.height * clamp(pos.inset || 0, -2, 5);
    } else
      this.scroll.scrollTop = (pos?.offset || 0) * Math.max(0, this.scroll.scrollHeight - this.h);
    this.layout[n] = { top: 0, h: tile.node.clientHeight, w: tile.node.clientWidth };
    this.decorate(n);
    this.last = this.anchor();
    this.centerThumb();
    this.change();
  }
  paintVisible() {
    if (!this.tiles.size) return;
    this.last = this.anchor();
    this.change();
  }
  go(page, offset = 0, record = true, anchor = null) {
    const n = clamp(Math.round(page) || 1, 1, this.length);
    if (record && this.layout.length) {
      this.back.push(this.anchor());
      if (this.back.length > 100) this.back.shift();
      this.forward.length = 0;
    }
    this.reflow({ page: n, offset, anchor });
  }
  locate(row) {
    if (row?.kind === "bookmark" && row.anchor) {
      this.go(row.page, 0, true, row.anchor);
      return;
    }
    super.locate(row);
  }
  history(direction) {
    const from = direction < 0 ? this.back : this.forward,
      to = direction < 0 ? this.forward : this.back;
    if (!from.length) return;
    to.push(this.anchor());
    this.reflow(from.pop());
  }
  magnification() {
    return this.zoom;
  }
  rotate() {}
  scaleTo(mode, value) {
    const anchor = this.anchor();
    this.zoom = mode === "custom" ? clamp(value, 0.6, 3) : 1;
    this.reflow(anchor);
  }
  step(mult) {
    this.scaleTo("custom", this.zoom * mult);
  }
  renderThumbs() {
    if (this.panel !== "pages") return;
    const pane = $("thumbs");
    if (!pane.childElementCount) {
      const list = document.createDocumentFragment();
      for (const [i, ch] of this.pdf.chapters.entries()) {
        const item = button(
          "",
          () => {
            this.go(i + 1);
            this.scroll.focus({ preventScroll: true });
          },
          "chapter-link",
        );
        item.title = ch.title;
        item.append(el("span", "", String(i + 1).padStart(2, "0")), el("b", "", ch.title));
        list.append(item);
      }
      pane.replaceChildren(list);
    }
    if (this.selectedChapter !== this.current) {
      pane.querySelector("[aria-current]")?.removeAttribute("aria-current");
      pane.children[this.current - 1]?.setAttribute("aria-current", "location");
      this.selectedChapter = this.current;
    }
  }
  centerThumb() {
    if (this.panel === "pages")
      $("thumbs").children[this.current - 1]?.scrollIntoView({ block: "nearest" });
  }
}
