import { trn } from "./language-ui.js";
// Reuse the original "papers" store. The format upgrade is per record, never
// a destructive database migration. Keep the rest of a paper when editing.
const LIMIT = 2000;
export const PALETTE = ["#f9cc42", "#44c6a1", "#5daaff", "#ef80ab", "#af93f7"];
const KINDS = ["bookmark", "highlight", "underline", "note"];
const idFor = (m) => m.id || [m.page, m.from, m.to].join(":");
const bounded = (s, cap) => (typeof s === "string" ? s.slice(0, cap) : "");
const ordered = (a, b) => a.page - b.page || a.from - b.from;
function stored(m) {
  const { page, ...fields } = m;
  return { ...fields, pageIndex: page - 1 };
}


const runningNative = () => !!globalThis.__TAURI_INTERNALS__ && !!globalThis.__TAURI__?.core?.invoke;
const native = (command, args) => globalThis.__TAURI__.core.invoke(command, args);
const local = {native: true, close() {}};

async function updateRecord(key, change) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { record, version } = await native("reader_record", {key});
    if (!change) return record ?? {};
    const edit = change(record ?? {});
    if (await native("save_reader_record", {key, version, edit:edit ?? null})) return edit;
  }
  throw Error(trn("다른 창에서 수정한 기록을 확인하세요."));
}

function keepBoth(legacy, current, key) {
  if (key === "@lexicon") {
    const entries = new Map((current.entries || []).map((entry) => [entry.key, entry]));
    for (const item of legacy.entries || []) {
      const saved = entries.get(item.key);
      if (!saved) entries.set(item.key, item);
      else {
        const meanings = new Set([saved.meaning, item.meaning].join("\n").split("\n"));
        const examples = new Map([...saved.examples, ...item.examples].map((ex) =>
          [JSON.stringify([ex.id, ex.pageIndex, ex.from, ex.to, ex.text]), ex]));
        entries.set(item.key, {...saved, examples: [...examples.values()], meaning: [...meanings].join("\n")});
      }
    }
    return {entries:[...entries.values()]};
  }
  const result = {...legacy, ...current, ocr: {...legacy.ocr, ...current.ocr}};
  for (const field of ["marks", "sessions"]) {
    if (!legacy[field]) continue;
    const records = new Map();
    for (const row of [...legacy[field], ...(current[field] || [])]) {
      const name = row.id || [row.pageIndex ?? row.page - 1, row.from, row.to].join(":");
      if ((records.get(name)?.updatedAt || 0) <= (row.updatedAt || 0)) records.set(name, row);
    }
    if (records.size > (field === "marks" ? LIMIT : 1000)) throw Error(trn("학습 기록 한도 초과"));
    result[field] = [...records.values()];
  }
  return result;
}

async function importOldStore() {
  const db = await oldDatabase();
  try {
    const keys = await new Promise((ok, bad) => {
      const req = db.transaction("papers").objectStore("papers").getAllKeys();
      req.onsuccess = () => ok(req.result);
      req.onerror = () => bad(req.error);
    });
    for (const key of keys) {
      if (key !== "@lexicon" && !/^[0-9a-f]{64}$/.test(key)) continue;
      const row = await transact(db, key);
      await updateRecord(key, (current) => keepBoth(row, current, key));
    }
  } finally {
    db.close();
  }
}

let migration;
export function prepareStorage() {
  if (!runningNative()) return Promise.resolve(false);
  migration ??= (async () => {
    const {migrate, hidden} = await native("reader_study_status");
    if (migrate) await importOldStore();
    if (migrate || hidden) await native("reader_study_ready");
    return hidden;
  })().catch(err => { migration = undefined; throw err; });
  return migration;
}

export async function database() {
  if (!runningNative()) return oldDatabase();
  await prepareStorage();
  return local;
}

function oldDatabase() {
  return new Promise((ok, bad) => {
    const req = indexedDB.open("calix-interpreter", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("papers");
    req.onblocked = () => bad(Error("blocked"));
    req.onerror = () => bad(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      ok(db);
    };
  });
}

export function transact(db, key, change) {
  if (db === local) return updateRecord(key, change);
  return new Promise((resolve, reject) => {
    const tx = db.transaction("papers", change ? "readwrite" : "readonly");
    const store = tx.objectStore("papers");
    const get = store.get(key);
    let data, reason;
    get.onsuccess = () => {
      try {
        data = get.result ?? {};
        if (change) {
          data = change(data);
          if (data) store.put(data, key);
          else store.delete(key);
        }
      } catch (e) {
        reason = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(data);
    tx.onabort = () => reject(reason || tx.error);
  });
}

export class Shelf {
  constructor(info, pageCount, warn) {
    this.info = info;
    this.pages = pageCount;
    this.warn = warn;
    this.marks = [];
    this.ocr = {};
    this.edits = [];
    this.failed = false;
    this.loaded = false;
  }
  get key() {
    return this.info.id;
  }
  get dirty() {
    return this.edits.length > 0 || !!this.position || !!this.flushing;
  }
  signal() {
    window.dispatchEvent(new CustomEvent("reader-save", { detail: this }));
  }
  validPage(page) {
    return Number.isInteger(page) && page > 0 && page <= this.pages;
  }
  clean(list) {
    const result = [];
    for (const m of Array.isArray(list) ? list : []) {
      if (!m || (m.documentId && m.documentId !== this.key)) continue;
      const page = Number.isInteger(m.pageIndex) ? m.pageIndex + 1 : m.page;
      const { from, to } = m;
      if (
        !this.validPage(page) ||
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        !(
          (from === -1 && to === 0) ||
          (from >= 0 && to > from && to - from <= 16384 && to < 10000000)
        )
      )
        continue;
      const kind =
        from === -1
          ? "bookmark"
          : KINDS.includes(m.kind) && m.kind !== "bookmark"
            ? m.kind
            : "highlight";
      const rects = (Array.isArray(m.rects) ? m.rects : [])
        .filter(
          (r) =>
            Array.isArray(r) &&
            r.length === 4 &&
            r.every((v) => Number.isFinite(v) && Math.abs(v) < 1e8),
        )
        .slice(0, 2000);
      result.push({
        id: bounded(m.id, 90) || idFor({ page, from, to }),
        documentId: this.key,
        page,
        from,
        to,
        text: bounded(m.text, 18000),
        kind,
        rects,
        color: PALETTE.includes(m.color) ? m.color : PALETTE[0],
        note: bounded(m.note, 8000),
        updatedAt: Number.isSafeInteger(m.updatedAt) ? m.updatedAt : 0,
        angle: [0, 90, 180, 270].includes(m.angle) ? m.angle : 0,
        ...(m.anchor && typeof m.anchor === "object" ? { anchor: m.anchor } : {}),
      });
    }
    return result.sort(ordered);
  }
  async update(change) {
    this.db ||= await database();
    return transact(this.db, this.key, change);
  }
  async load() {
    if (!this.key) return null;
    try {
      const data = await this.update();
      this.marks = this.clean(data.marks);
      this.ocr = data.ocr || {};
      this.loaded = true;
      const p = data.position;
      if (
        p &&
        this.validPage(p.page) &&
        Number.isFinite(p.offset) &&
        p.offset >= 0 &&
        p.offset <= 1 &&
        p.zoom >= 0.1 &&
        p.zoom <= 6 &&
        Number.isFinite(p.zoom) &&
        ["width", "page", "custom"].includes(p.fit) &&
        [0, 90, 180, 270].includes(p.turn) &&
        ["", "pages", "marks", "outline"].includes(p.tab)
      )
        return p;
    } catch {
      this.failure();
    }
    return null;
  }
  failure() {
    this.db?.close();
    this.db = null;
    this.failed = true;
    this.signal();
  }
  apply(marks, edits) {
    const keyed = new Map(marks.map((m) => [idFor(m), m]));
    for (const { mark, add } of edits) {
      if (!mark) continue;
      if (add) keyed.set(idFor(mark), mark);
      else keyed.delete(idFor(mark));
    }
    return [...keyed.values()].sort(ordered);
  }
  async commit() {
    while (this.edits.length || this.position || !this.loaded) {
      const changes = this.edits.slice();
      const pos = this.position;
      const next = await this.update((d) => {
        const marks = this.apply(this.clean(d.marks), changes);
        const ocr = { ...d.ocr };
        for (const change of changes) {
          if (change.ocr) ocr[change.ocr.page - 1] = change.ocr.value;
        }
        return { ...d, version: 2, title:(this.info.name || "").split(/[\\/]/).pop(),
          position: pos || d.position, marks: marks.map(stored), ocr };
      });
      this.loaded = true;
      this.edits.splice(0, changes.length);
      if (pos === this.position) this.position = null;
      this.marks = this.apply(this.clean(next.marks), this.edits);
      this.ocr = { ...next.ocr };
      for (const change of this.edits) {
        if (change.ocr) this.ocr[change.ocr.page - 1] = change.ocr.value;
      }
    }
  }
  async flush() {
    if (!this.key || this.failed) return false;
    if (!this.flushing) {
      this.flushing = this.commit()
        .then(() => true)
        .catch(() => {
          this.failure();
          return false;
        })
        .finally(() => {
          this.flushing = null;
          this.signal();
        });
    }
    const ok = await this.flushing;
    return ok && this.dirty ? this.flush() : ok;
  }
  async retry() {
    this.failed = false;
    return this.flush();
  }
  async save(position) {
    if (this.erased || !this.key || !this.initialized) return true;
    this.position = position;
    return this.flush();
  }
  async editMany(entries) {
    if (!this.key || !this.initialized) throw Error(trn("문서 확인 후 표시 가능"));
    const changes = entries.map(({ mark, add }) => {
      const value = this.clean([{ ...mark, updatedAt: Date.now() }])[0];
      if (!value) throw Error(trn("표시할 문장을 짧게 선택하세요."));
      return { mark: value, add };
    });
    const marks = this.apply(this.marks, changes);
    if (marks.length > LIMIT && marks.length > this.marks.length)
      throw Error(trn("표시 한도는 문서당 2,000개입니다."));
    this.erased = false;
    this.edits.push(...changes);
    this.marks = marks;
    return this.flush();
  }
  async edit(mark, add) {
    return this.editMany([{ mark, add }]);
  }
  async saveOCR(page, value) {
    if (!this.validPage(page) || !this.initialized) throw Error(trn("쪽 번호를 확인하세요."));
    this.erased = false;
    this.ocr[page - 1] = value;
    this.edits.push({ ocr: { page, value } });
    return this.flush();
  }
  has(mark) {
    const id = idFor(mark);
    return this.marks.some((m) => idFor(m) === id);
  }
  async erase() {
    if (!this.key || this.failed || !(await this.flush())) throw Error("storage");
    await this.update((d) => ({ ...d, position: null, marks: [] }));
    this.erased = true;
    this.marks = [];
  }
  close() {
    this.db?.close();
  }
}
