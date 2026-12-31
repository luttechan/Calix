import { trn } from "./language-ui.js";
import { $, button, copyText, define, el, fieldset, label, reason, row, select } from "./ui.js";
import { parsePages } from "./ranges.js";
import { raster } from "./files.js";
const lang = [
  ["kor", trn("한국어")],
  ["eng", trn("영어")],
  ["jpn", trn("일본어")],
  ["jpn_vert", trn("일본어 세로쓰기")],
  ["kor+eng", trn("한국어 + 영어")],
  ["jpn+eng", trn("일본어 + 영어")],
];
const path = (name) => new URL("./ocr/" + name, import.meta.url).href;
const font = "calix-ocr";
export function withOCR(content, record) {
  if (!record?.lines?.length) return content;
  const items = record.lines.filter(
    (line) =>
      line.str?.trim() && line.transform?.length === 6 && line.transform.every(Number.isFinite),
  );
  return {
    ...content,
    items: [...content.items, ...items],
    styles: {
      ...content.styles,
      [font]: { fontFamily: "sans-serif", ascent: 0.84, descent: -0.16, vertical: false },
    },
  };
}

function hideExisting(opts, content) {
  const { canvas, viewport: vp } = opts,
    ctx = canvas.getContext("2d");
  ctx.save();
  ctx.setTransform(...opts.transform);
  ctx.fillStyle = "white";
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const [a, b, c, d, x, y] = item.transform;
    const [ox, oy] = vp.convertToViewportPoint(x, y);
    const [tx, ty] = vp.convertToViewportPoint(x + a, y + b);
    const angle = Math.atan2(ty - oy, tx - ox);
    const vertical = content.styles[item.fontName]?.vertical;
    const w = (vertical ? item.height : item.width) * vp.scale * vp.userUnit;
    const h = Math.hypot(c, d) * vp.scale * vp.userUnit;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle + (vertical ? Math.PI / 2 : 0));
    ctx.fillRect(-3, -h * 1.14 - 2, w + 6, h * 1.56 + 4);
    ctx.restore();
  }
  ctx.restore();
}

function lineAt(str, { x0, y0, x1, y1 }, opts, vertical) {
  const { canvas, viewport } = opts;
  const pt = (x, y) =>
    viewport.convertToPdfPoint(
      (x * viewport.width) / canvas.width,
      (y * viewport.height) / canvas.height,
    );
  const [a, b] = vertical
    ? [pt(x0 + (x1 - x0) * 0.16, y0), pt(x0 + (x1 - x0) * 0.16, y1)]
    : [pt(x0, y1 - (y1 - y0) * 0.16), pt(x1, y1 - (y1 - y0) * 0.16)];
  const w = Math.max(0.05, Math.hypot(b[0] - a[0], b[1] - a[1]));
  const h = Math.max(
    0.05,
    (vertical
      ? ((x1 - x0) * viewport.width) / canvas.width
      : ((y1 - y0) * viewport.height) / canvas.height) /
      (viewport.scale * viewport.userUnit),
  );
  const c = ((b[0] - a[0]) / w) * h,
    s = ((b[1] - a[1]) / w) * h;
  return {
    str,
    dir: "ltr",
    fontName: font,
    transform: [c, s, -s, c, ...a],
    width: w,
    height: h,
    hasEOL: true,
  };
}
function linesOf(data, opts, vert) {
  const lines = [];
  for (const block of data.blocks || [])
    for (const para of block.paragraphs || [])
      for (const l of para.lines || []) {
        const s = l.text.trim();
        if (s) lines.push(lineAt(s, l.bbox, opts, vert));
      }
  return lines;
}
function pack(lines, language) {
  return { lines, language, editedAt: Date.now() };
}
function replaceLines(record, text) {
  const list = text.split(/\r?\n/);
  const rows = record.lines;
  return {
    ...record,
    editedAt: Date.now(),
    lines: rows.map((m, i) => ({
      ...m,
      str: (i === rows.length - 1 ? list.slice(i).join(" ") : list[i] || "").trim(),
    })),
  };
}
export function setupOCR(ctx) {
  const { view, desk, dialog, hint, translation } = ctx;
  let stop,
    worker,
    busy = false,
    editing = 0;
  function build(root) {
    const form = fieldset();
    const langPick = define(select(lang), "ocr-language");
    const pages = define(el("input"), "ocr-pages");
    pages.placeholder = trn("현재 쪽 또는 1, 3-5");
    const state = define(el("p", "notice"), "ocr-state");
    const source = el("p", "notice");
    const bar = el("progress", "ocr-bar");
    bar.max = 1;
    bar.value = 0;
    bar.hidden = true;
    const start = define(button(trn("문자 인식"), run, "primary", "scan"), "ocr-run");
    const cancel = define(
      button(trn("중단"), () => {
        stop?.abort();
        void worker?.terminate();
      }),
      "ocr-cancel",
    );
    cancel.hidden = true;
    const selectPage = define(select([]), "ocr-completed");
    const edit = define(el("textarea"), "ocr-edit");
    edit.spellcheck = false;
    edit.rows = 9;
    edit.maxLength = 50000;
    const record = el("div", "fields");
    record.hidden = true;
    const save = define(
      button(trn("교정 저장"), () => apply(true), "primary"),
      "ocr-save",
    );
    const copy = button(trn("복사"), () => copyText(edit.value, hint), "quiet", "copy");
    const send = button(
      trn("번역"),
      async () => {
        if (!edit.value.trim()) return;
        await apply(false);
        const text = edit.value.trim();
        const base = await (await view.pdf.getPage(editing)).getTextContent();
        const from = base.items.reduce((acc, m) => acc + (m.str?.length || 0), 0);
        translation.open({
          text,
          spans: [{ page: editing, from, to: from + text.replace(/\n/g, "").length, text }],
        });
      },
      "quiet",
      "translate",
    );
    record.append(label(trn("인식한 쪽"), selectPage), edit, row(copy, send, save));
    const current = button(
      trn("현재 쪽"),
      () => {
        pages.value = String(view.current);
        if (view.shelf.ocr[view.current - 1]) show(view.current);
      },
      "quiet",
    );
    form.append(
      label(trn("인식 언어"), langPick),
      source,
      row(pages, current),
      row(start, cancel),
      bar,
      state,
      record,
    );
    root.append(form);
    const check = async () => {
      const selected = langPick.value;
      const supported = await Promise.all(
        selected.split("+").map(async (key) => {
          try {
            // Local files only. Never fall back to a remote language CDN.
            const response = await fetch(path(key + ".traineddata.gz"));
            if (!response.ok) return false;
            const a = new Uint8Array(await response.arrayBuffer());
            return a.length > 30000 && a[0] === 31 && a[1] === 139;
          } catch {
            return false;
          }
        }),
      );
      if (selected !== langPick.value) return;
      source.textContent = supported.every(Boolean)
        ? trn("언어 데이터 설치됨  /  이 PC에서 인식")
        : trn("언어 데이터 누락  /  Interpreter 다시 설치");
      start.disabled = busy || !supported.every(Boolean);
    };
    langPick.onchange = check;
    check();
    function refreshList() {
      selectPage.replaceChildren();
      for (const key of Object.keys(view.shelf.ocr).sort((a, b) => a - b)) {
        selectPage.add(new Option(trn("{0}쪽", Number(key) + 1), String(Number(key) + 1)));
      }
      record.hidden = !selectPage.options.length;
    }
    function show(n) {
      editing = n;
      selectPage.value = String(n);
      edit.value = view.shelf.ocr[n - 1].lines.map((l) => l.str).join("\n");
    }
    let changed = false;
    edit.oninput = () => {
      changed = true;
    };
    selectPage.onchange = async () => {
      const n = Number(selectPage.value);
      if (changed) await apply(false);
      show(n);
      view.go(n);
    };
    function redraw(n) {
      const tile = view.tiles.get(n);
      if (tile) {
        view.reflow(view.anchor());
      }
      if (view.panel === "search") ctx.finder.queue(true);
      ctx.changed();
    }
    async function apply(alert) {
      if (!editing || !changed) return;
      const updated = replaceLines(view.shelf.ocr[editing - 1], edit.value);
      const saved = await view.shelf.saveOCR(editing, updated);
      changed = false;
      redraw(editing);
      if (alert && saved) hint(trn("교정문 저장 완료"));
    }
    async function run() {
      if (busy) return;
      let selected;
      try {
        selected = parsePages(pages.value, view.length);
      } catch (e) {
        state.textContent = reason(e);
        return;
      }
      if (changed) await apply(false);
      if (
        selected.some((n) => view.shelf.ocr[n - 1]) &&
        !(await dialog(
          trn("다시 인식할까요?"),
          trn("선택한 쪽의 기존 인식 결과와 교정 내용을 새 결과로 대체합니다."),
          trn("다시 인식"),
        ))
      )
        return;
      busy = true;
      stop = new AbortController();
      const token = stop.signal;
      const cancelled = new Promise((_, reject) =>
        token.addEventListener("abort", () => reject(new DOMException("", "AbortError")), {
          once: true,
        }),
      );
      langPick.disabled = pages.disabled = start.disabled = true;
      cancel.hidden = false;
      bar.hidden = false;
      bar.value = 0;
      let done = 0,
        skipped = 0;
      const language = langPick.value;
      try {
        state.textContent = trn("인식기 준비 중");
        const { default: T } = await import("./tesseract.js");
        token.throwIfAborted();
        const init = T.createWorker(language, 1, {
          workerPath: path("worker.min.js"),
          workerBlobURL: false,
          corePath: path("tesseract-core-lstm.wasm.js"),
          langPath: path("").replace(/\/$/, ""),
          gzip: true,
          cacheMethod: "none",
          logger: (m) => {
            if (token.aborted || !busy) return;
            if (m.status === "recognizing text")
              bar.value = (done + skipped + m.progress) / selected.length;
          },
          errorHandler: () => {},
        }).then((w) => {
          if (token.aborted) void w.terminate();
          return w;
        });
        worker = await Promise.race([init, cancelled]);
        await Promise.race([
          worker.setParameters({
            tessedit_pageseg_mode: language === "jpn_vert" ? "5" : "3",
            preserve_interword_spaces: "1",
          }),
          cancelled,
        ]);
        for (const n of selected) {
          token.throwIfAborted();
          state.textContent =
            trn("{0}쪽 인식 중  /  {1}쪽 중 {2}쪽 완료", n, selected.length, done + skipped);
          const opts = await raster(view.pdf, n, 0, 2.8, 10000000, token);
          try {
            const original = await opts.page.getTextContent();
            hideExisting(opts, original);
            const result = await Promise.race([
              worker.recognize(opts.canvas, {}, { text: true, blocks: true }),
              cancelled,
            ]);
            token.throwIfAborted();
            const lines = linesOf(result.data, opts, language === "jpn_vert");
            if (!lines.length) {
              skipped++;
              continue;
            }
            await view.shelf.saveOCR(n, pack(lines, language));
            done++;
            redraw(n);
            refreshList();
            show(n);
            bar.value = (done + skipped) / selected.length;
          } finally {
            opts.canvas.width = opts.canvas.height = 0;
          }
        }
        state.textContent =
          trn("{0}쪽 인식 완료", done) + (skipped ? "  " + trn("/  추가 본문이 없는 쪽 {0}개", skipped) : "");
        bar.value = 1;
      } catch (e) {
        state.textContent = token.aborted
          ? trn("중단  /  완료한 {0}쪽은 유지됩니다.", done)
          : reason(e, trn("문자를 인식할 수 없습니다. 언어 설정과 자료를 확인하세요."));
      } finally {
        try {
          await worker?.terminate();
        } catch {}
        busy = false;
        worker = null;
        stop = null;
        cancel.hidden = true;
        langPick.disabled = pages.disabled = start.disabled = false;
      }
    }
    ctx.flushOCR = () => apply(false);
    ctx.closeOCR = () => {
      stop?.abort();
      void worker?.terminate();
    };
    return () => {
      if (busy) return;
      pages.value = String(view.current);
      refreshList();
      if (selectPage.options.length && !changed)
        show(view.shelf.ocr[view.current - 1] ? view.current : Number(selectPage.value));
    };
  }
  desk.add("ocr", "OCR", "scan", build);
}
