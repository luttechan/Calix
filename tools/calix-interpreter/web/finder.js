import { trn } from "./language-ui.js";
const $ = (id) => document.getElementById(id);
// Folding may expand a glyph (ﬁ), combine Hangul jamo or remove a line break.
// The PDF text layer and its range API still address the original UTF-16 units.
const skip = /[\s\u00ad\u200b\ufeff]/gu;
const fold = (s) => s.toLowerCase().replaceAll("ς", "σ");
const clean = (value) => fold(value.normalize("NFKC")).replace(skip, "");
const clusters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function indexText(raw) {
  const normalized = raw.normalize("NFKC");
  const folded = fold(normalized);
  const starts = [], ends = [];
  if (folded.length === raw.length && raw === normalized) {
    const text = folded.replace(skip, "");
    if (text.length === raw.length) return { text };
    for (let i = 0; i < raw.length; i++) {
      if (/[\s\u00ad\u200b\ufeff]/u.test(folded[i])) continue;
      starts.push(i);
      ends.push(i + 1);
    }
    return { text, starts, ends };
  }
  const parts = [];
  for (const { segment, index } of clusters.segment(raw)) {
    const text = clean(segment);
    parts.push(text);
    for (let j = 0; j < text.length; j++) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { text: parts.join(""), starts, ends };
}
const empty = (node, text) => {
  const p = document.createElement("p");
  p.textContent = text;
  p.className = "empty";
  node.replaceChildren(p);
};

function occurrences(items, key, page, max) {
  const raw = items.map((item) => item.str || "").join("");
  let cursor = 0;
  const breaks = new Set();
  for (const item of items) {
    cursor += (item.str || "").length;
    if (item.hasEOL) breaks.add(cursor);
  }
  function excerpt(start, end) {
    let i = Math.max(start, 0);
    let stop = Math.min(end, raw.length);
    if (i && /[\udc00-\udfff]/.test(raw[i])) i--;
    if (stop < raw.length && /[\udc00-\udfff]/.test(raw[stop])) stop++;
    if (!breaks.size) return raw.slice(i, stop).replace(/\s+/g, " ");
    let v = "";
    for (; i < stop; i++) v += (breaks.has(i) ? " " : "") + raw[i];
    return v.replace(/\s+/g, " ");
  }
  const { text: haystack, starts, ends } = indexText(raw);
  const hits = [];
  let start = -key.length;
  while (hits.length < max && (start = haystack.indexOf(key, start + key.length)) >= 0) {
    const from = starts ? starts[start] : start,
      to = ends ? ends[start + key.length - 1] : start + key.length;
    if (hits.at(-1)?.from === from && hits.at(-1)?.to === to) continue;
    const before = (from > 58 ? "…" : "") + excerpt(from - 58, from);
    const after = excerpt(to, to + 78) + (raw.length > to + 78 ? "…" : "");
    hits.push({ page, from, to, before, match: raw.slice(from, to), after });
  }
  return hits;
}

export class Finder {
  constructor(view) {
    this.view = view;
    this.hits = [];
    this.generation = 0;
    this.message();
  }
  queue(now = false, resume = false) {
    this.restoreList = resume && this.resume?.text === $("query").value;
    this.preferred = this.restoreList ? this.resume.index : 0;
    this.resume = null;
    this.reset();
    const key = clean($("query").value);
    if (!key) {
      this.message();
      return;
    }
    this.running = true;
    this.message();
    const generation = this.generation;
    this.timer = setTimeout(() => this.run(key, generation), now ? 0 : 205);
  }
  reset() {
    clearTimeout(this.timer);
    this.generation++;
    this.count = this.firstRow = this.nextRow = 0;
    this.index = -1;
    this.hits = [];
    this.running = false;
    this.capped = false;
    this.skipped = 0;
    const decorated = this.view.hits.size || this.view.selectedHit || this.view.reveal;
    this.view.hits.clear();
    this.view.selectedHit = this.view.reveal = null;
    if (decorated) this.view.repaint();
    $("results").replaceChildren();
    $("results").scrollTop = 0;
  }
  async run(key, generation) {
    const v = this.view,
      limit = 10000;
    for (let n = 1; n <= v.length; n++) {
      if (generation !== this.generation) return;
      let raw;
      try {
        raw = (await v.content(n)).items;
      } catch {
        if (generation !== this.generation) return;
        this.skipped++;
        raw = [];
      }
      if (generation !== this.generation) return;
      const hits = occurrences(raw, key, n, limit - this.hits.length);
      if (hits.length) {
        v.hits.set(n, hits);
        this.hits.push(...hits);
        if (this.index < 0 && this.hits.length > this.preferred) this.go(this.preferred, !this.restoreList);
        else v.decorate(n);
      }
      this.count = n;
      if (this.hits.length >= limit) {
        this.capped = true;
        break;
      }
      if (n % 12 === 0) {
        this.message();
        this.rows();
        await new Promise((done) => setTimeout(done, 1));
      }
    }
    if (generation !== this.generation) return;
    this.running = false;
    if (this.hits.length && this.index < 0) this.go(this.hits.length - 1, !this.restoreList);
    this.rows();
    this.message();
  }
  rows(force = 0) {
    const length = this.hits.length;
    if (!length) return;
    const list = $("results");
    const batch = 40, capacity = 3 * batch;
    let lo = this.firstRow, hi = this.nextRow;
    if (force) {
      // Jump directly when wrapping from the first hit to the last.
      const target = force - 1;
      if (lo <= target && target < hi) return;
      lo = Math.max(0, target - batch);
      hi = Math.min(length, target + batch + 1);
    } else if (lo && list.scrollTop < 160) {
      lo = Math.max(0, lo - batch);
      hi = Math.min(hi, lo + capacity);
    } else if (hi < length && list.scrollTop + list.clientHeight >= list.scrollHeight - 300) {
      hi = Math.min(length, hi + batch);
      lo = Math.max(lo, hi - capacity);
    } else return;
    const anchor = !force && list.children[Math.max(0, lo - this.firstRow)];
    const oldTop = anchor && anchor.getBoundingClientRect().top;
    const row = (index) => {
      const hit = this.hits[index];
      const button = document.createElement("button");
      const title = document.createElement("b");
      title.textContent = this.view.label?.(hit.page, hit.from) || trn("{0}쪽", hit.page);
      const span = document.createElement("span");
      const mark = document.createElement("mark");
      mark.textContent = hit.match;
      span.append(hit.before, mark, hit.after);
      button.append(title, span);
      button.onclick = () => this.go(index);
      if (index === this.index) {
        button.className = "active";
        button.setAttribute("aria-current", "true");
      }
      return button;
    };
    if (hi <= this.firstRow || lo >= this.nextRow) {
      list.replaceChildren();
      this.firstRow = this.nextRow = lo;
    }
    while (this.firstRow < lo) {
      list.firstElementChild.remove();
      this.firstRow++;
    }
    while (this.nextRow > hi) {
      list.lastElementChild.remove();
      this.nextRow--;
    }
    const before = document.createDocumentFragment();
    for (let i = lo; i < this.firstRow; ++i) before.append(row(i));
    list.prepend(before);
    this.firstRow = lo;
    const after = document.createDocumentFragment();
    while (this.nextRow < hi) after.append(row(this.nextRow++));
    list.append(after);
    if (anchor?.isConnected) list.scrollTop += anchor.getBoundingClientRect().top - oldTop;
  }
  dismiss() {
    this.resume = this.index >= 0 ? { text: $("query").value, index: this.index } : null;
    this.reset();
  }
  message() {
    const count = this.hits.length;
    const asked = clean($("query").value);
    $("clear").hidden = !asked;
    $("before").disabled = $("after").disabled = !count;
    $("matches").textContent = count
      ? trn("{0} / {1}{2}건{3}", this.index < 0 ? "…" : (this.index + 1).toLocaleString(), count.toLocaleString(), this.capped ? "+" : "", this.running ? " …" : "")
      : this.running
        ? trn("찾는 중…")
        : asked
          ? trn("검색 결과 없음")
          : "";
    if (count && this.skipped && !this.running)
      $("matches").textContent += " (" + trn(this.view.flow ? "{0}장 누락" : "{0}쪽 누락", this.skipped) + ")";
    $("progress").classList.toggle("done", !this.running);
    $("progress").firstElementChild.style.width = (100 * this.count) / this.view.length + "%";
    if (!count && !this.running) {
      empty(
        $("results"),
        asked
          ? this.skipped
            ? trn(this.view.flow ? "{0}개 장을 검색하지 못했습니다." : "{0}쪽을 검색하지 못했습니다.", this.skipped)
            : trn("일치하는 문구 없음")
          : trn("검색어를 입력하세요."),
      );
    }
  }
  go(index, navigate = true) {
    const count = this.hits.length;
    if (!count) return;
    const list = $("results");
    this.index = (index + count) % count;
    this.rows(this.index + 1);
    const previous = list.querySelector(".active");
    previous?.classList.remove("active");
    previous?.removeAttribute("aria-current");
    const row = list.children[this.index - this.firstRow];
    row.setAttribute("aria-current", "true");
    row.classList.add("active");
    row.scrollIntoView({ block: "nearest" });
    this.message();
    this.view.selectedHit = this.hits[this.index];
    // Reopen the results panel without pulling the reader away from a new page.
    if (navigate) this.view.locate(this.view.selectedHit);
    else this.view.decorate(this.view.selectedHit.page);
  }
  step(d) {
    this.go(this.index < 0 ? 0 : this.index + d);
  }
}

export async function outline(v) {
  const list = $("outline");
  list.replaceChildren();
  let roots;
  try {
    roots = await v.pdf.getOutline();
  } catch {
    roots = [];
  }
  if (v.disposed) return;
  if (!roots?.length) {
    empty(list, trn("이 문서에 목차가 없습니다."));
    return;
  }
  const stack = roots.map((item) => ({ item, depth: 0 })).reverse();
  while (stack.length && list.childElementCount < 5000) {
    const { item, depth } = stack.pop();
    const button = document.createElement("button");
    button.textContent = item.title || trn("제목 없음");
    button.style.paddingLeft = 10 + Math.min(6, depth) * 12 + "px";
    button.disabled = !item.dest;
    button.onclick = () => v.destination(item.dest);
    list.append(button);
    if (item.items)
      for (let i = item.items.length - 1; i >= 0; i--)
        stack.push({ item: item.items[i], depth: depth + 1 });
  }
}
