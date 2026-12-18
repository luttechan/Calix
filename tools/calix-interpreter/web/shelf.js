// WebView2 gives Interpreter its own profile. Keys are SHA-256 content IDs.
// Only layout and character offsets go into the profile, never PDF text, passwords or paths.
const LIMIT = 2000;
export class Shelf {
  constructor(info, pageCount, warn) {
    this.key = info.id;
    this.pages = pageCount;
    this.warn = warn;
    this.marks = [];
  }
  fallback() {
    if (!this.temporary) this.warn("이 창에서만 읽기 기록을 보관합니다.");
    this.temporary = true;
  }
  async load() {
    try {
      this.db = await new Promise((ok, bad) => {
        const request = indexedDB.open("calix-interpreter", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("papers");
        request.onblocked = () => bad(Error("blocked"));
        request.onerror = () => bad(request.error);
        request.onsuccess = () => ok(request.result);
      });
      this.db.onversionchange = () => {
        this.db.close();
        this.fallback();
      };
      const data = await this.update();
      this.marks = this.clean(data.marks);
      const entry = data.position;
      if (
        entry &&
        this.validPage(entry.page) &&
        Number.isFinite(entry.offset) &&
        entry.offset >= 0 &&
        entry.offset <= 1 &&
        entry.zoom >= 0.1 &&
        entry.zoom <= 6 &&
        Number.isFinite(entry.zoom) &&
        ["width", "page", "custom"].includes(entry.fit) &&
        [0, 90, 180, 270].includes(entry.turn) &&
        ["", "pages", "marks", "outline"].includes(entry.tab)
      )
        return entry;
    } catch {
      this.fallback();
    }
    return null;
  }
  validPage(page) {
    return Number.isInteger(page) && page >= 1 && page <= this.pages;
  }
  clean(list) {
    return (Array.isArray(list) ? list : [])
      .filter(
        (m) =>
          m &&
          this.validPage(m.page) &&
          Number.isInteger(m.from) &&
          Number.isInteger(m.to) &&
          ((m.from === -1 && m.to === 0) ||
            (m.from >= 0 && m.to > m.from && m.to - m.from <= 16384 && m.to < 10000000)),
      )
      .slice(0, LIMIT)
      .map(({ page, from, to }) => ({ page, from, to }));
  }
  update(change) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction("papers", change ? "readwrite" : "readonly");
      const store = tx.objectStore("papers");
      const get = store.get(this.key);
      let data;
      get.onsuccess = () => {
        data = get.result ?? {};
        if (change) {
          data = change(data);
          if (data) store.put(data, this.key);
          else store.delete(this.key);
        }
      };
      tx.oncomplete = () => resolve(data);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }
  async save(position) {
    if (this.temporary || this.erased) return;
    try {
      await this.update((d) => ({ position, marks: this.clean(d.marks) }));
    } catch {
      this.fallback();
    }
  }
  async edit(mark, add) {
    this.erased = false;
    if (!this.clean([mark]).length) throw Error("표시할 문장을 짧게 선택하세요.");
    const change = (d) => {
      const marks = this.clean(d.marks).filter(
        (m) => !(m.page === mark.page && m.from === mark.from && m.to === mark.to),
      );
      if (add && marks.length < LIMIT) marks.push(mark);
      return { position: d.position, marks: marks.sort((a, b) => a.page - b.page || a.from - b.from) };
    };
    let result;
    if (!this.temporary) {
      try {
        result = await this.update(change);
      } catch {
        this.fallback();
      }
    }
    this.marks = (result || change({ marks: this.marks })).marks;
    if (add && !this.has(mark)) throw Error("문서마다 최대 2,000개까지 표시할 수 있습니다.");
  }
  has(mark) {
    return this.marks.some((m) => m.page === mark.page && m.from === mark.from && m.to === mark.to);
  }
  async erase() {
    if (this.db) await this.update(() => null);
    this.erased = true;
    this.marks = [];
  }
}
