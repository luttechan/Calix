const $ = (id) => document.getElementById(id);
const clean = (value) => value.replace(/\s+/g, "").toLowerCase();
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
    let v = "";
    for (let i = Math.max(start, 0); i < Math.min(end, raw.length); i++)
      v += (breaks.has(i) ? " " : "") + raw[i];
    return v.replace(/\s+/g, " ");
  }
  const offsets = [],
    letters = [];
  for (let i = 0; i < raw.length; i++) {
    if (/\s/.test(raw[i])) continue;
    for (const c of raw[i].toLowerCase()) {
      letters.push(c);
      offsets.push(i);
    }
  }
  const haystack = letters.join("");
  const hits = [];
  let start = -key.length;
  while (hits.length < max && (start = haystack.indexOf(key, start + key.length)) >= 0) {
    const from = offsets[start],
      to = offsets[start + key.length - 1] + 1;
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
  queue(now = false) {
    clearTimeout(this.timer);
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
    this.generation++;
    this.count = this.nextRow = 0;
    this.index = -1;
    this.hits = [];
    this.running = false;
    this.capped = false;
    this.skipped = 0;
    this.view.hits.clear();
    this.view.selectedHit = this.view.reveal = null;
    this.view.repaint();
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
        if (generation === this.generation) this.skipped++;
        continue;
      }
      if (generation !== this.generation) return;
      const hits = occurrences(raw, key, n, limit - this.hits.length);
      if (hits.length) {
        v.hits.set(n, hits);
        this.hits.push(...hits);
        if (this.index < 0) this.go(0);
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
    this.rows();
    this.message();
  }
  rows(force = 0) {
    if (!this.hits.length) return;
    const list = $("results");
    const boundary = Math.min(
      this.hits.length,
      Math.max(
        40,
        force,
        list.scrollTop + list.clientHeight >= list.scrollHeight - 300
          ? this.nextRow + 40
          : this.nextRow,
      ),
    );
    const fragment = document.createDocumentFragment();
    while (this.nextRow < boundary) {
      const index = this.nextRow++,
        hit = this.hits[index];
      const button = document.createElement("button");
      const title = document.createElement("b");
      title.textContent = this.view.label?.(hit.page, hit.from) || hit.page + "쪽";
      const span = document.createElement("span");
      const mark = document.createElement("mark");
      mark.textContent = hit.match;
      span.append(hit.before, mark, hit.after);
      button.append(title, span);
      button.onclick = () => this.go(index);
      fragment.append(button);
    }
    list.append(fragment);
  }
  message() {
    const count = this.hits.length;
    const asked = clean($("query").value);
    $("clear").hidden = !asked;
    $("before").disabled = $("after").disabled = !count;
    $("matches").textContent = count
      ? (this.index + 1).toLocaleString() +
        " / " +
        count.toLocaleString() +
        (this.capped ? "+" : "") +
        "건" +
        (this.running ? " …" : "")
      : this.running
        ? "찾는 중…"
        : asked
          ? "검색 결과 없음"
          : "";
    $("progress").classList.toggle("done", !this.running);
    $("progress").firstElementChild.style.width = (100 * this.count) / this.view.length + "%";
    if (!count && !this.running) {
      empty(
        $("results"),
        asked
          ? this.skipped
            ? this.skipped + (this.view.flow ? "개 장" : "쪽") + "을 검색하지 못했습니다."
            : "일치하는 문구가 없습니다."
          : "검색어를 입력하세요.",
      );
    }
  }
  go(index) {
    const count = this.hits.length;
    if (!count) return;
    const list = $("results");
    this.index = (index + count) % count;
    this.rows(this.index + 1);
    list.querySelector(".active")?.classList.remove("active");
    const row = list.children[this.index];
    row.classList.add("active");
    row.scrollIntoView({ block: "nearest" });
    this.message();
    this.view.selectedHit = this.hits[this.index];
    this.view.locate(this.view.selectedHit);
  }
  step(d) {
    this.go(this.index + d);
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
  if (!roots?.length) {
    empty(list, "이 문서에는 목차가 없습니다.");
    return;
  }
  const stack = roots.map((item) => ({ item, depth: 0 })).reverse();
  while (stack.length && list.childElementCount < 5000) {
    const { item, depth } = stack.pop();
    const button = document.createElement("button");
    button.textContent = item.title || "제목 없음";
    button.style.paddingLeft = 10 + Math.min(6, depth) * 12 + "px";
    button.disabled = !item.dest;
    button.onclick = () => v.destination(item.dest);
    list.append(button);
    if (item.items)
      for (let i = item.items.length - 1; i >= 0; i--)
        stack.push({ item: item.items[i], depth: depth + 1 });
  }
}
