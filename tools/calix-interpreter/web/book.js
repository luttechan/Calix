import { trn } from "./language-ui.js";
import { database, transact } from "./shelf.js";
import {
  $,
  button,
  el,
  define,
  fieldset,
  glyph,
  input,
  invoke,
  label,
  reason,
  row,
  select,
} from "./ui.js";
import { sourceSpan, cite } from "./passage.js";
import { saveNew, stem, textData } from "./files.js";

const BOOK = "@lexicon";
async function record(key, change) {
  const db = await database();
  try {
    return await transact(db, key, change);
  } finally {
    db.close();
  }
}
const canonical = (word) => word.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const clean = (word) => word.trim().replace(/\s+/gu, " ");
const itemsOf = (v) => (Array.isArray(v?.entries) ? v.entries : []);
const same = (a, b) =>
  a.id === b.id &&
  a.pageIndex === b.pageIndex &&
  a.from === b.from &&
  a.to === b.to &&
  a.text === b.text;
const html = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\t/g, "&#9;")
    .replace(/\r\n?|\n/g, "<br>")
    .replace(/\0/g, "")
    .replace(/^#/, "&#35;");
function anchorOf(ex) {
  return { ...ex, page: ex.pageIndex + 1, color: "#fd9e30", kind: "quote" };
}
export function tsv(entries) {
  const lines = ["#separator:tab", "#html:true"];
  for (const entry of entries) {
    const examples = entry.examples.map(
      (e) => html(e.text) + "<br><small>" + html(e.name) + " — " + html(e.place) + "</small>",
    );
    lines.push(html(entry.word) + "\t" + [html(entry.meaning), ...examples].join("<br><br>"));
  }
  return lines.join("\n") + "\n";
}

export async function revealWord(ctx, ex) {
  if (!ex || !/^[a-f0-9]{64}$/i.test(ex.id)) return;
  if (ex.id === ctx.info.id) {
    if (innerWidth < 950) ctx.desk.close();
    ctx.view.locate(anchorOf(ex));
    return;
  }
  const key = "@word:" + ex.id;
  try {
    await record(key, () => ({ at: Date.now(), example: ex }));
    try {
      await invoke("open_recent", { id: ex.id });
    } catch {
      if (!(await ctx.dialog(trn("원본 찾기"), trn("{0} 파일의 위치를 지정하세요.", ex.name), trn("파일 선택")))) {
        await record(key, () => null);
        return;
      }
      await invoke("pick_pdf");
    }
  } catch {
    ctx.hint(trn("원문 위치를 열지 못했습니다."));
  }
}
export async function restoreQuote(ctx) {
  if (!ctx.info.id) return;
  let row;
  try {
    row = await record("@word:" + ctx.info.id);
    if (row?.at) await record("@word:" + ctx.info.id, (v) => (v.at === row.at ? null : v));
    if (
      row?.example?.id === ctx.info.id &&
      Date.now() - row.at < 90000 &&
      row.at <= Date.now() &&
      ctx.view.shelf.validPage(row.example.pageIndex + 1)
    ) {
      ctx.view.locate(anchorOf(row.example));
    }
  } catch {
    /* The active document remains usable with storage disabled. */
  }
}

export function studyBook(ctx) {
  const { view, desk, info, hint } = ctx;
  let refresh, filter;
  const add = async (s, meaning = "") => {
    if (!s?.spans?.length) {
      hint(trn("단어나 구절을 선택하세요."));
      return;
    }
    if (!view.shelf.initialized) {
      hint(trn("문서 확인 중"));
      return;
    }
    if ($("word-dialog")) return;
    const first = s.spans[0],
      last = s.spans.at(-1);
    const combined = s.spans.length > 1;
    const box = define(el("dialog"), "word-dialog"),
      form = el("form", "fields");
    const name = define(input(trn("단어 또는 표현"), clean(s.text).slice(0, 250)), "word-head");
    const gloss = define(el("textarea"), "word-meaning");
    const quote = define(el("textarea"), "word-example");
    const location =
      cite(view, first.page, first.from) + (combined ? " – " + cite(view, last.page) : "");
    const source = el("p", "notice", info.name + "   /   " + location);
    const message = el("p", "notice");
    const submit = define(button(trn("저장"), null, "primary", "book"), "word-save");
    submit.type = "submit";
    const cancel = button(trn("취소"), () => box.close(), "quiet");
    name.maxLength = 250;
    name.required = true;
    gloss.required = true;
    quote.required = true;
    gloss.maxLength = 5000;
    quote.maxLength = 8000;
    gloss.value = meaning.slice(0, 5000);
    quote.value = s.text.trim().slice(0, 8000);
    if (!combined) {
      try {
        const sentence = await sourceSpan(view, first);
        if (sentence.length <= 8000) quote.value = sentence;
      } catch {}
    }
    const raw = first.text;
    const example = {
      id: info.id,
      name: info.name,
      pageIndex: first.page - 1,
      place: location,
      from: first.from,
      to: first.to,
      rects: first.rects || [],
      angle: first.angle || 0,
      anchor: first.anchor,
      raw,
    };
    let entries = [],
      match,
      typed = false;
    function inspect() {
      const old = match;
      match = entries.find((it) => it.key === canonical(name.value));
      if (old !== match && !typed) gloss.value = match?.meaning || meaning.slice(0, 5000);
      submit.lastChild.textContent = match ? trn("예문 추가") : trn("저장");
      message.textContent = match ? trn("단어장에 있는 단어입니다. 기존 뜻과 예문은 유지됩니다.") : "";
      submit.disabled = !name.value.trim() || !gloss.value.trim() || !quote.value.trim();
    }
    name.oninput = quote.oninput = inspect;
    gloss.oninput = () => {
      typed = true;
      inspect();
    };
    form.append(
      el("h2", "", trn("단어장에 추가")),
      source,
      label(trn("단어 또는 표현"), name),
      label(trn("뜻"), gloss),
      label(trn("원문 예문"), quote),
      message,
      row(cancel, submit),
    );
    box.append(form);
    box.onclose = () => box.remove();
    document.body.append(box);
    form.onsubmit = (e) => e.preventDefault();
    box.showModal();
    inspect();
    try {
      entries = itemsOf(await record(BOOK));
      inspect();
    } catch {
      message.textContent = trn("단어장 조회 실패. 저장 시 다시 불러옵니다.");
    }
    if (!box.open) return;
    if (meaning || s.text.length > 70) {
      name.focus();
      name.select();
    } else gloss.focus();
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (submit.disabled) return;
      const word = clean(name.value),
        key = canonical(word),
        value = gloss.value.trim();
      const entry = { ...example, text: quote.value.trim() };
      submit.disabled = true;
      cancel.disabled = true;
      try {
        let duplicate = false,
          known = false;
        await record(BOOK, (book) => {
          const rows = itemsOf(book);
          const old = rows.find((it) => it.key === key);
          known = !!old;
          const examples = old?.examples?.slice() || [];
          duplicate = examples.some((e) => same(entry, e));
          if (!duplicate) examples.push(entry);
          const existing = old?.meaning || "";
          const combined = !existing
            ? value
            : existing === value || existing.split("\n").includes(value)
              ? existing
              : existing + "\n" + value;
          return {
            entries: [
              { key, word: old?.word || word, meaning: combined, examples, updatedAt: Date.now() },
              ...rows.filter((it) => it.key !== key),
            ],
          };
        });
        box.close();
        getSelection()?.removeAllRanges();
        hint(
          duplicate
            ? trn("이미 저장한 예문입니다.")
            : known
              ? trn("예문 추가 완료")
              : trn("단어장 저장 완료"),
        );
        if (desk.current === "book") await refresh?.();
      } catch {
        message.textContent = trn("저장하지 못했습니다. 내용을 확인하고 다시 시도하세요.");
        submit.disabled = cancel.disabled = false;
        submit.lastChild.textContent = trn("저장 재시도");
      }
    };
  };
  ctx.word = add;
  $("add-word").onclick = () => add(ctx.selection());
  $("book-open").onclick = () => desk.show("book");
  desk.add("book", trn("복습"), "book", (pane) => {
    const category = define(
      select([
        ["current", trn("이 문서의 단어")],
        ["marks", trn("형광펜과 메모")],
        ["all", trn("전체 단어장")],
      ]),
      "book-category",
    );
    filter = category;
    const search = define(input(trn("단어나 예문 찾기"), "", "search"), "book-query");
    const count = el("span", "notice");
    const save = define(button(trn("Anki 내보내기"), doExport, "quiet", "folder"), "anki-export");
    const head = el("div", "fields"),
      list = define(el("div", "review-list"), "review-list");
    const error = el("p", "notice");
    let rows = [],
      data = [],
      shown = 50,
      seq = 0;
    const more = button(
      trn("더 보기"),
      () => {
        shown += 50;
        paint();
      },
      "quiet",
    );
    head.append(category, search, row(count, save), error);
    pane.append(head, list, more);
    async function doExport() {
      if (!data.length) return;
      save.disabled = true;
      try {
        const name = await saveNew(
          trn("{0}-단어장.tsv", category.value === "all" ? "Calix" : stem(info.name)),
          textData(tsv(data)),
        );
        if (name) hint(trn("{0}개 단어를 저장했습니다.", data.length));
      } catch (e) {
        error.textContent = reason(e, trn("파일을 저장하지 못했습니다."));
      } finally {
        save.disabled = !data.length;
      }
    }
    async function remove(entry, example) {
      const word = entry.word;
      const all = !example || entry.examples.length === 1;
      if (
        !(await ctx.dialog(
          all ? trn("단어 삭제") : trn("예문 삭제"),
          all
            ? trn("‘{0}’의 뜻과 예문을 모두 지울까요?", word) + " " + trn("되돌릴 수 없습니다.")
            : trn("되돌릴 수 없습니다.") + " " + example.text,
          trn("삭제"),
        ))
      )
        return;
      try {
        await record(BOOK, (book) => {
          const entries = itemsOf(book),
            current = entries.find((it) => it.key === entry.key);
          if (current?.updatedAt !== entry.updatedAt)
            throw Error(trn("다른 창에서 변경한 내용이 있습니다. 다시 확인하세요."));
          if (!all) {
            current.examples = current.examples.filter((e) => !same(e, example));
            current.updatedAt = Date.now();
          }
          return { entries: all ? entries.filter((it) => it.key !== entry.key) : entries };
        });
        await refresh();
      } catch (e) {
        await refresh();
        error.textContent = reason(e, trn("삭제하지 못했습니다."));
      }
    }
    async function edit(entry) {
      const gloss = el("textarea");
      gloss.value = entry.meaning;
      gloss.maxLength = 5000;
      const body = fieldset();
      body.append(label(trn("뜻"), gloss));
      if (!(await ctx.dialog(entry.word, body, trn("수정"))) || !gloss.value.trim()) return;
      try {
        await record(BOOK, (book) => {
          const current = itemsOf(book).find((it) => it.key === entry.key);
          if (current?.updatedAt !== entry.updatedAt)
            throw Error(trn("다른 창에서 변경한 내용이 있습니다. 다시 확인하세요."));
          current.meaning = gloss.value.trim();
          current.updatedAt = Date.now();
          return book;
        });
        await refresh();
      } catch (e) {
        await refresh();
        error.textContent = reason(e, trn("수정하지 못했습니다."));
      }
    }
    function paint() {
      const mode = category.value,
        query = canonical(search.value);
      const match = (value) => !query || canonical(value).includes(query);
      const frag = document.createDocumentFragment();
      if (mode === "marks") {
        data = view.shelf.marks.filter(
          (m) => m.from >= 0 && match((m.text || "") + " " + (m.note || "")),
        );
        for (const mark of data.slice(0, shown)) {
          const card = el("article", "review-card");
          card.style.setProperty("--mark", mark.color);
          const button = sourceLink(cite(view, mark.page, mark.from), () => {
            if (innerWidth < 950) desk.close();
            view.locate(mark);
          });
          const excerpt = el("blockquote", "", mark.text || trn("저장한 구절"));
          card.append(button, excerpt);
          if (mark.note) card.append(el("p", "meaning", mark.note));
          frag.append(card);
        }
      } else {
        data = [];
        for (const entry of rows) {
          const examples = entry.examples.filter((e) => mode === "all" || e.id === info.id);
          if (
            !examples.length ||
            (!match(entry.word + " " + entry.meaning) &&
              !examples.some((e) => match(e.text + " " + e.name)))
          )
            continue;
          data.push({ ...entry, examples });
          if (data.length > shown) continue;
          const card = el("article", "review-card");
          const term = el("h3", "", entry.word);
          card.append(
            row(
              term,
              glyph("pencil", trn("뜻 수정"), () => edit(entry)),
              glyph("trash", trn("단어 삭제"), () => remove(entry)),
            ),
          );
          const fold = el("details", "answer");
          fold.open = true;
          fold.append(
            el("summary", "", trn("뜻과 예문 {0}개", examples.length)),
            el("p", "meaning", entry.meaning),
          );
          for (const example of examples) {
            const quote = el("blockquote", "", example.text);
            const source = sourceLink(example.name + "   /   " + example.place, () =>
              revealWord(ctx, example),
            );
            const line = row(source);
            if (entry.examples.length > 1)
              line.append(glyph("x", trn("이 예문만 삭제"), () => remove(entry, example)));
            fold.append(quote, line);
          }
          card.append(fold);
          frag.append(card);
        }
      }
      if (!data.length)
        frag.append(
          el(
            "p",
            "notice",
            query
              ? trn("일치하는 항목 없음")
              : mode === "marks"
                ? trn("표시한 문장 없음")
                : trn("단어장에 추가할 원문을 선택하세요."),
          ),
        );
      list.replaceChildren(frag);
      more.hidden = data.length <= shown;
      save.hidden = mode === "marks";
      save.disabled = !data.length;
      count.textContent = trn("{0}개", data.length.toLocaleString());
    }
    function sourceLink(title, action) {
      const link = button(title, action, "quote-source", "file");
      link.title = title;
      return link;
    }
    search.oninput = () => {
      shown = 50;
      paint();
    };
    category.onchange = () => {
      shown = 50;
      paint();
    };
    refresh = async () => {
      const ticket = ++seq;
      error.textContent = "";
      try {
        const source = await record(BOOK);
        if (ticket !== seq) return;
        rows = itemsOf(source);
        paint();
      } catch {
        error.textContent = trn("단어장 열기 실패. 다시 시도하세요.");
      }
    };
    return refresh;
  });
  ctx.refreshMarks = () => {
    if (desk.current === "book" && filter?.value === "marks") void refresh();
  };
}
