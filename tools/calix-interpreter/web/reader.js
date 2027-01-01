import { trn, setUpLabels, pageDigits } from "./language-ui.js";
import { icon, icons } from "./icons.js";
import { connectAppearance, minimizeReader, readerLight } from "./appearance.js";
import { Shelf, prepareStorage } from "./shelf.js";
import { View, selection } from "./view.js";
import { cite } from "./passage.js";
import { Flow } from "./flow.js";
import { openBook } from "./book-source.js";
import { Finder, outline } from "./finder.js";
import { openPDF, closePDF } from "./pdf-source.js";
import { Desk, reason } from "./ui.js";
import { Translation } from "./translation.js";
import { annotations } from "./annotations.js";
import { printDialog } from "./printing.js";
import { analysis } from "./analysis.js";
import { sessions } from "./sessions.js";
import { studyBook, restoreQuote } from "./book.js";
import { extraction, exportText } from "./extract.js";
import { enablePageTools } from "./studio.js";
import { setupOCR } from "./ocr.js";
import { recent } from "./recent.js";
import { readingLink } from "./progress.js";

setUpLabels();
const {
  core: { invoke },
  event: { listen },
  window: { getCurrentWindow },
} = window.__TAURI__;
const win = getCurrentWindow();
const $ = (id) => document.getElementById(id);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const on = (id, fn) => $(id).addEventListener("click", fn);
const active = (id, value) => {
  $(id).classList.toggle("active", value);
  $(id).setAttribute("aria-pressed", Boolean(value));
};
const phase = (p) => (document.body.dataset.phase = p);
let view,
  info,
  finder,
  loading = false,
  printing = false,
  closing = false,
  lastPanel = "pages";
let saveTimer,
  toastTimer,
  outlining = false,
  popup,
  selectTimer,
  selectionFrame = 0;
function hint(text, wait = 2750) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), wait);
}
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  icon($("theme"), dark ? "sun" : "moon");
  $("theme").title = dark ? trn("밝은 화면") : trn("어두운 화면");
  $("theme").setAttribute("aria-label", $("theme").title);
}
function sizeIcon() {
  win.isMaximized().then((full) => {
    icon($("max"), full ? "restore" : "max");
    $("max").dataset.light = full ? "restore" : "zoom";
    $("max").title = full ? trn("이전 크기로") : trn("최대화");
    $("max").setAttribute("aria-label", $("max").title);
  });
}
async function fullscreen() {
  const full = !(await win.isFullscreen());
  await win.setFullscreen(full);
  icon($("full"), full ? "collapse" : "expand");
  $("full").title = full ? trn("전체 화면 종료  F11") : trn("전체 화면  F11");
}
async function save() {
  clearTimeout(saveTimer);
  const documentView = view;
  if (documentView?.layout.length) {
    const pos = documentView.state();
    if (await documentView.shelf.save(pos) && documentView === view)
      await ctx?.progress?.save(pos);
  }
}
let ctx, noteTools, translatePanel;
let motion = 0;
async function quit() {
  if (closing || $("dialog").open) return;
  if (writerOpen) {
    if (!writerOpen.confirmExit || !(await writerOpen.confirmExit())) return;
  }
  closing = true;
  let exit = false;
  try {
    if (view) {
      if (ctx?.confirmPageExit && !(await ctx.confirmPageExit())) return;
      await ctx?.flushOCR?.();
      await save();
      if (view.shelf.failed || view.shelf.dirty) {
        if (
          !(await dialog(
            trn("저장하지 못한 변경 사항"),
            trn("지금 닫으면 저장하지 못한 주석과 읽기 위치가 사라집니다."),
            trn("저장하지 않고 닫기"),
        true,
        { destructive: true },
          ))
        )
          return;
      }
      if (ctx.beforeClose && !(await ctx.beforeClose())) return;
    }
    exit = true;
    finder?.reset();
    clearTimeout(finder?.timer);
    ctx?.progress?.dispose();
    ctx?.closeAnalysis?.();
    ctx?.closeOCR?.();
    noteTools?.dispose();
    translatePanel?.cancel();
    ctx?.dispose?.();
    view?.dispose();
    view?.shelf.close();
    if (view?.pdf) await Promise.race([closePDF(view.pdf), new Promise((r) => setTimeout(r, 800))]);
    await win.destroy();
  } catch {
    if (exit)
      await win.destroy().catch(() => {
        closing = false;
        hint(trn("창을 닫지 못했습니다."));
      });
    else hint(trn("저장 상태를 확인한 뒤 다시 닫으세요."));
  } finally {
    if (!exit) closing = false;
  }
}
function dialog(title, body, ok = trn("확인"), cancel = true, { destructive = false } = {}) {
  const el = $("dialog");
  if (el.open) return Promise.resolve(false);
  el.querySelector("h2").textContent = title;
  $("dialog-body").replaceChildren(body);
  el.toggleAttribute("data-destructive", destructive);
  if (typeof body === "string" || destructive) el.setAttribute("aria-describedby", "dialog-body");
  else el.removeAttribute("aria-describedby");
  $("cancel").hidden = !cancel;
  $("accept").textContent = ok;
  el.returnValue = "cancel";
  el.showModal();
  const input = el.querySelector("input:not([type=checkbox]):not([hidden])");
  if (destructive && cancel) $("cancel").focus();
  else if (input) {
    input.focus();
    if (input.type !== "number") input.select();
  }
  return new Promise((resolve) =>
    el.addEventListener(
      "close",
      () => {
        const result = el.returnValue === "ok";
        $("dialog-body").replaceChildren();
        resolve(result);
      },
      { once: true },
    ),
  );
}
async function askPassword(retry) {
  const div = document.createElement("div"),
    input = document.createElement("input");
  input.type = "password";
  input.autocomplete = "off";
  input.required = true;
  input.setAttribute("aria-label", trn("문서 비밀번호"));
  input.placeholder = trn("문서 비밀번호");
  if (retry) div.append(trn("비밀번호가 일치하지 않습니다."));
  div.append(input);
  const ok = await dialog(trn("잠긴 PDF"), div, trn("열기"));
  const value = ok ? input.value : null;
  input.value = "";
  return value;
}
function status() {
  if (!view) return;
  const shelf = view.shelf;
  const scan = view.tiles.get(view.current)?.node.dataset.text === "no";
  $("scan-ocr").hidden = !scan || !shelf.initialized;
  $("retry").hidden = !shelf.failed;
  const text = shelf.failed
    ? trn("저장 실패. 변경 내용 임시 보관 중")
    : !shelf.initialized
      ? trn("문서 확인 중")
      : scan
        ? trn("선택할 본문이 없습니다. 먼저 문자를 인식하세요.")
        : "";
  if ($("status").textContent !== text) $("status").textContent = text;
  $("status").classList.toggle("warning", !!shelf.failed);
}
window.addEventListener("reader-save", status);
on("retry", async () => {
  if (view && (await view.shelf.retry())) {
    changedMarks();
    hint(trn("저장했습니다."));
  }
  status();
});

let writerOpen;
async function writeDocument(empty = false) {
  if (loading || closing || writerOpen || document.querySelector("dialog[open]")) return;
  hidePopup();
  const state = {};
  writerOpen = state;
  try {
    const { openWriter } = await import("./writer.js");
    await openWriter(empty ? null : ctx, state);
  } catch (error) {
    hint(reason(error, trn("본문 편집기를 열 수 없습니다.")));
  } finally {
    if (writerOpen === state) writerOpen = null;
  }
}
async function open(command, args = {}, expected = "") {
  if (writerOpen) return;
  if (loading || closing || $("dialog").open) return;
  loading = true;
  let claimed = false,
    pdf;
  try {
    if (!view) {
      $("last-error").textContent = "";
      if (command === "open_pending") phase("loading");
    }
    const doc = await invoke(command, args);
    if (!doc) return;
    claimed = true;
    $("loading-name").textContent = doc.name;
    phase("loading");
    const identity = doc.id ? null : invoke("identify_document").catch(() => null);
    const flowing = /\.(?:docx|epub|txt|md|markdown)$/i.test(doc.name);
    pdf = flowing ? await openBook(doc) : await openPDF(doc, askPassword, hint);
    if (!pdf) {
      await identity;
      return;
    }
    info = doc;
    const shelf = new Shelf(doc, pdf.numPages, hint);
    const initial = { page: 1, offset: 0, zoom: 1, fit: "width", turn: 0, tab: "pages" };
    const ownPosition = (pos) => {
      if (doc.page) {
        pos.page = Math.min(doc.page, pdf.numPages);
        pos.offset = 0;
      }
      return pos;
    };
    const pos = ownPosition(identity ? initial : (await shelf.load()) || initial);
    if (!identity) shelf.initialized = true;
    document.body.toggleAttribute("data-flow", flowing);
    $("pages-edit").hidden = flowing;
    $("writer").title = (flowing ? trn("본문 편집") : trn("현재 쪽 본문으로 문서 작성")) + "   Ctrl E";
    if (flowing) {
      $("page").ariaLabel = trn("장 이동");
      $("page").title = trn("장 이동   Ctrl G");
      $("previous").title = trn("이전 장");
      $("next").title = trn("다음 장");
      $("extract").textContent = trn("본문 내보내기");
      const contents = document.querySelector('[data-tab="pages"]');
      contents.title = trn("장 목록");
      contents.lastChild.textContent = trn("장 목록");
      if (pos.tab === "outline") pos.tab = "pages";
    }
    view = new (flowing ? Flow : View)(pdf, shelf, pos, update, hint);
    finder = new Finder(view);
    ctx = {
      view,
      finder,
      info,
      hint,
      dialog,
      changed: changedMarks,
      panel,
      desk: new Desk(compactDesk),
      selection,
      save,
    };
    noteTools = annotations(ctx);
    translatePanel = new Translation(ctx, ctx.desk);
    ctx.translation = translatePanel;
    if (!flowing) {
      setupOCR(ctx);
      enablePageTools(ctx);
    }
    studyBook(ctx);
    analysis(ctx);
    sessions(ctx);
    $("filename").textContent = doc.name;
    $("filename").title = doc.name;
    $("count").textContent = pdf.numPages.toLocaleString();
    $("stats").textContent =
      doc.length >= 1000000
        ? (doc.length / 1000000).toFixed(2) + " MB"
        : Math.ceil(doc.length / 1000) + " KB";
    phase("read");
    const before = motion;
    panel(window.innerWidth >= 800 ? pos.tab : "");
    await view.init(pos);
    $("scroll").focus({ preventScroll: true });
    await win.setTitle(doc.name + "   —   Calix Interpreter");
    readerLight(document.querySelector(".tools"), "document");
    if (identity) {
      doc.id = await identity;
      if (!doc.id) throw Error(trn("문서 확인 실패. 파일을 다시 여세요."));
      const restored = await shelf.load();
      if (closing) return;
      if (restored && motion === before) {
        ownPosition(restored);
        Object.assign(view, { zoom: restored.zoom, fit: restored.fit, turn: restored.turn });
        view.target = restored;
        panel(window.innerWidth >= 800 ? restored.tab : "");
        view.reflow(restored);
      }
      shelf.initialized = true;
      if (Object.keys(shelf.ocr).length) view.reflow(view.anchor());
      changedMarks();
    }
    ctx.progress = readingLink(ctx);
    await ctx.progress?.begin(motion === before);
    await restoreQuote(ctx);
    if (expected && expected !== doc.id)
      hint(trn("내용이 다른 문서입니다. 기존 주석은 원본 문서에만 표시됩니다."), 5500);
    void invoke("remember_document").catch(() => hint(trn("최근 문서 목록 저장 실패")));
    status();
    claimed = false;
  } catch (e) {
    if (command === "open_recent" && !claimed) return true;
    const text = reason(e, trn("문서를 열 수 없습니다. 파일과 읽기 권한을 확인하세요."));
    if (view && !claimed) hint(text);
    else {
      view?.dispose();
      await closePDF(pdf);
      view = null;
      $("filename").textContent = "";
      $("last-error").textContent = text;
    }
  } finally {
    if (claimed) await invoke("forget_handle").catch(() => {});
    if (!view) phase("home");
    $("loading-name").textContent = trn("문서를 여는 중");
    loading = false;
  }
}
function schedule() {
  clearTimeout(saveTimer);
  if (!closing) saveTimer = setTimeout(save, 430);
}
function update() {
  if (!view) return;
  const v = view;
  schedule();
  status();
  // Keep saving the scroll offset. Toolbar labels depend only on these
  // values, so scrolling within one paragraph need not rewrite them.
  const paragraph = v.flow ? v.last?.anchor?.paragraph : undefined;
  const zoom = Math.round(v.magnification() * 100);
  const state = [v.current, paragraph, v.back.length > 0, v.forward.length > 0,
    zoom, v.fit, v.shelf.marks];
  if (v.toolbar && state.every((field, i) => field === v.toolbar[i])) return;
  v.toolbar = state;
  if (document.activeElement !== $("page")) $("page").value = v.current;
  $("position").textContent = v.flow
    ? v.label(v.current, v.chapter().items[paragraph]?.from)
    : v.current.toLocaleString() + " / " + v.length.toLocaleString();
  $("back").disabled = v.back.length === 0;
  document.querySelector('[data-target="back"]').disabled = !v.back.length;
  $("forward").disabled = !v.forward.length;
  $("previous").disabled = v.current === 1;
  $("next").disabled = v.current === v.length;
  $("scale").textContent = zoom + "%";
  active("width", v.fit === "width");
  active("fit", v.fit === "page");
  active("star", v.shelf.has({ page: v.current, from: -1, to: 0 }));
  $("line").firstElementChild.style.width = (v.current / v.length) * 100 + "%";
}
function compactDesk() {
  if (innerWidth <= 960 && view?.panel) panel("");
}
function panel(key) {
  if (!view) return;
  if (key && innerWidth <= 960 && ctx?.desk.current) ctx.desk.close();
  const v = view;
  if (v.flow && key === "outline") key = "pages";
  if (key) lastPanel = key;
  if (key !== "search" && v.panel === "search") {
    finder.dismiss();
  }
  const changed = v.panel !== key;
  v.panel = key;
  document.querySelector("aside").hidden = !key;
  if (changed && key) readerLight(document.querySelector("aside"), key);
  $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== key));
  $$("[data-tab]").forEach((tab) => tab.setAttribute("aria-selected", tab.dataset.tab === key));
  active("panel-toggle", Boolean(key));
  active("find", key === "search");
  if (key === "outline" && !outlining) {
    outlining = true;
    void outline(v);
  }
  if (key === "marks") showMarks();
  if (key === "pages") {
    v.renderThumbs();
    v.centerThumb();
  }
  if (key === "search") {
    $("query").focus();
    $("query").select();
    if ($("query").value && !finder.hits.length && !finder.running) finder.queue(true, true);
  } else $("scroll").focus({ preventScroll: true });
  schedule();
}
function changedMarks() {
  ctx?.refreshMarks?.();
  update();
  view.repaint();
  if (view.panel === "marks") showMarks();
}
function showMarks() {
  noteTools?.list();
}
async function star() {
  const m = { page: view.current, from: -1, to: 0 },
    add = !view.shelf.has(m);
  try {
    if (!add) {
      await noteTools.erase([m]);
      return;
    }
    if (view.flow) m.anchor = view.anchor().anchor;
    await view.shelf.edit(m, add);
    changedMarks();
    hint(trn(add ? "{0}에 책갈피 추가" : "{0} 책갈피 해제", cite(view, m.page)));
  } catch (e) {
    hint(reason(e));
  }
}
function highlight() {
  return noteTools.mark("highlight", selection());
}
async function copy(source = false) {
  const s = selection();
  if (!s) return;
  const first = s.spans[0].page,
    last = s.spans.at(-1).page;
  const ending = view.flow
    ? cite(view, first, s.spans[0].from)
    : first === last
      ? "p. " + first
      : "pp. " + first + "–" + last;
  const value = s.text + (source ? "\n\n" + info.name + ", " + ending : "");
  try {
    await navigator.clipboard.writeText(value);
    hint(source ? trn("원문과 출처 복사 완료") : trn("복사 완료"));
  } catch {
    hint(trn("복사를 허용한 뒤 다시 시도하세요."));
  }
}
function selected() {
  if (!view) return;
  const s = selection(),
    tools = $("copy-tools");
  $("pen").disabled = !s;
  tools.hidden = !s || !!document.querySelector("dialog[open]");
  if (tools.hidden) return;
  translatePanel.onSelect(s);
  ctx.choosePassage?.(s);
  const r = s.rect;
  if (r.bottom < 90 || r.top > innerHeight - 30) {
    tools.hidden = true;
    return;
  }
  const h = tools.offsetHeight,
    w = tools.offsetWidth;
  let x = (r.left + r.right - w) / 2,
    y = r.top - h - 9;
  if (y < 48) {
    y = r.bottom + 9;
    if (y + h > innerHeight - 25) {
      // A full-height selection has no free vertical space. Dock in chrome.
      y = Math.max(0, $("scroll").getBoundingClientRect().top - h - 2);
      x = (innerWidth - w) / 2;
    }
  }
  tools.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + "px";
  tools.style.top = y + "px";
}
function hidePopup() {
  if (!popup) return;
  popup.node.hidden = true;
  popup.trigger.setAttribute("aria-expanded", false);
  popup = null;
}
function menu(id, trigger) {
  const node = $(id),
    button = $(trigger),
    close = popup?.node === node;
  hidePopup();
  if (close) return;
  node.hidden = false;
  const r = button.getBoundingClientRect();
  node.style.left =
    Math.max(8, Math.min(innerWidth - node.offsetWidth - 10, document.documentElement.dir === "rtl" ? r.left : r.right - node.offsetWidth)) + "px";
  node.style.top = r.bottom + 6 + "px";
  button.setAttribute("aria-expanded", true);
  popup = { node, trigger: button };
}
async function print() {
  if (printing || !view || view.flow) return;
  printing = true;
  try {
    await printDialog(ctx);
  } finally {
    printing = false;
  }
}
// Only sample lines live in this dialog. It must never reference an open
// document, its annotations, the clipboard or the saved reading position.
function highlightPractice() {
  const demo = document.createElement("details");
  demo.className = "reader-practice";
  function make(tag, text, parent = demo) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  make("summary", trn("형광펜 따라 해보기"));
  const instruction = make("p", trn("강조할 예문을 고르세요."));
  instruction.setAttribute("role", "status");
  const lines = make("div", "");
  const palette = make("div", "");
  palette.setAttribute("aria-label", trn("형광펜 색"));
  palette.setAttribute("role", "group");
  palette.hidden = true;
  const note = make("p", "");
  note.hidden = true;
  let active;
  function button(text, row, click) {
    const item = make("button", text, row);
    item.type = "button";
    item.onclick = click;
    return item;
  }
  for (const text of ["The sky is clear.", "The rain has stopped."]) {
    const line = button(text, lines, () => {
      if (active) {
        active.setAttribute("aria-pressed", "false");
        active.removeAttribute("data-tint");
      }
      active = line;
      line.setAttribute("aria-pressed", "true");
      instruction.textContent = trn("형광펜 색을 고르세요.");
      palette.hidden = false;
      note.hidden = true;
      reset.hidden = false;
      palette.firstElementChild.focus({preventScroll:true});
      demo.scrollIntoView({block:"nearest"});
    });
    line.lang = "en";
    line.setAttribute("aria-pressed", "false");
  }
  for (const [name, tint] of [[trn("노란색"), "sun"], [trn("초록색"), "leaf"], [trn("분홍색"), "rose"]]) {
    const color = button(name, palette, () => {
      if (!active) return;
      active.dataset.tint = tint;
      instruction.textContent = trn("주석 목록에 추가했습니다.");
      note.textContent = trn("주석  1쪽　{0}", active.textContent);
      note.hidden = false;
      palette.hidden = true;
      reset.focus({preventScroll:true});
      demo.scrollIntoView({block:"nearest"});
    });
    color.dataset.tint = tint;
  }
  const reset = button(trn("다시 연습하기"), demo, () => {
    active?.setAttribute("aria-pressed", "false");
    active?.removeAttribute("data-tint");
    active = undefined;
    note.hidden = palette.hidden = reset.hidden = true;
    instruction.textContent = trn("강조할 예문을 고르세요.");
    lines.firstElementChild.focus({preventScroll:true});
    demo.scrollIntoView({block:"nearest"});
  });
  reset.hidden = true;
  return demo;
}
function shortcuts() {
  const list = document.createElement("div");
  list.append(highlightPractice());
  for (const [title, key] of [
    [trn("열기"), "Ctrl O"],
    [trn("새 문서"), "Ctrl N"],
    [trn("본문 편집"), "Ctrl E"],
    [trn("본문 검색"), "Ctrl F"],
    [trn("다음 / 이전 검색 결과"), "F3 / Shift F3"],
    [view?.flow ? trn("장 이동") : trn("쪽 이동"), "Ctrl G"],
    [trn("이전 / 다음 위치"), "Alt ← / Alt →"],
    [trn("폭 / 한 쪽에 맞춤"), "Ctrl 0 / Ctrl 9"],
    [trn("확대 / 축소"), "Ctrl + / Ctrl −"],
    [trn("회전"), "Ctrl R"],
    [trn("책갈피"), "Ctrl D"],
    [trn("형광펜"), "Ctrl H"],
    [trn("출처와 함께 복사"), "Ctrl Shift C"],
    [trn("사이드바"), "F4"],
    [trn("전체 화면"), "F11"],
    [trn("번역"), "Ctrl Shift T"],
    [trn("삭제 취소"), "Ctrl Z"],
    [trn("인쇄"), "Ctrl P"],
  ]) {
    if (view?.flow && ["Ctrl R", "Ctrl 0 / Ctrl 9", "Ctrl P"].includes(key)) continue;
    const row = document.createElement("div"),
      keycap = document.createElement("kbd");
    row.className = "keyrow";
    keycap.textContent = key;
    row.append(title, keycap);
    list.append(row);
  }
  dialog(trn("단축키"), list, trn("닫기"), false);
}
async function licenses() {
  const pre = document.createElement("pre");
  const names = [
    "Calix-source.txt",
    "Calix-AGPL-3.0-only.txt",
    "Calix-earlier-MIT.txt",
    "Calix-components.txt",
    "PDFJS-LICENSE.txt",
    "THIRD-PARTY.txt",
    "writer-LICENSE.txt",
    "pdf-lib-LICENSE.txt",
    "fflate-LICENSE.txt",
    "ocr/core-LICENSE.txt",
    "ocr/tesseract-LICENSE.txt",
    "ocr/runtime-LICENSE.txt",
    "ocr/worker-LICENSE.txt",
    "Pretendard-OFL.txt",
    "cmaps/LICENSE",
    "standard_fonts/LICENSE_FOXIT",
    "standard_fonts/LICENSE_LIBERATION",
    "iccs/LICENSE",
    "wasm/LICENSE_JBIG2",
    "wasm/LICENSE_OPENJPEG",
    "wasm/LICENSE_QCMS",
    "wasm/LICENSE_PDFJS_JBIG2",
    "wasm/LICENSE_PDFJS_OPENJPEG",
    "wasm/LICENSE_PDFJS_QCMS",
  ];
  const content = await Promise.all(
    names.map(async (k) => {
      try {
        const r = await fetch("./" + k);
        return r.ok ? k + "\n\n" + (await r.text()) : "";
      } catch {
        return "";
      }
    }),
  );
  pre.textContent = "Mozilla PDF.js 6.5.438\nPretendard\n\n" + content.filter(Boolean).join("\n\n");
  dialog(trn("오픈소스 라이선스"), pre, trn("닫기"), false);
}
function goInput() {
  const n = Number(pageDigits($("page").value));
  if (Number.isInteger(n) && n >= 1 && n <= view.length) view.go(n);
  else hint(trn("이동 범위는 {0}~{1}입니다.", cite(view, 1), cite(view, view.length)));
  $("scroll").focus();
  $("page").value = view.current;
}
async function erase() {
  const body = document.createElement("div");
  const warning = document.createElement("strong");
  warning.className = "erase-warning";
  warning.textContent = trn("되돌릴 수 없습니다.");
  body.append(trn("이 PC에서 이 문서의 책갈피, 형광펜, 밑줄, 메모와 읽기 위치를 삭제합니다. 원본, 단어장, 문자 인식 결과는 보존합니다."), warning);
  if (
    !(await dialog(
      trn("읽기 기록 삭제"),
      body,
      trn("삭제"),
      true,
      { destructive: true },
    ))
  )
    return;
  try {
    await view.shelf.erase();
    await ctx.progress?.forget();
    noteTools.forget();
    changedMarks();
    hint(trn("읽기 기록 삭제 완료"));
  } catch {
    hint(trn("기록 삭제 실패"));
  }
}
function stepHit(step) {
  if (view.panel !== "search") {
    panel("search");
    return;
  }
  if (finder.hits.length) finder.step(step);
  else if (!finder.running) finder.queue(true);
}
function keys(e) {
  if (e.isComposing || document.querySelector("dialog[open]")) return;
  if (!$("busy").hidden) {
    if (e.key === "Escape") $("abort-job").click();
    return;
  }
  if (
    e.target.matches?.(
      "textarea,select,input[type=password],.desk-page input,[contenteditable=true]",
    ) &&
    e.key !== "Escape"
  )
    return;
  motion++;
  if (e.altKey) {
    if (view && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      view.history(e.key === "ArrowLeft" ? -1 : 1);
    }
    return;
  }
  const input = e.target instanceof HTMLInputElement,
    ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (input && (key === "home" || key === "end" || (key === "escape" && e.target === $("page")))) return;
  let act;
  if (key === "e" && ctrl && e.shiftKey && view && !view.flow) act = () => $("pages-edit").click();
  else if (key === "n" && ctrl) act = () => writeDocument(true);
  else if (key === "e" && ctrl && view) act = () => writeDocument();
  else if (key === "o" && ctrl) act = () => open("pick_pdf");
  else if (key === "f1" && !ctrl && !e.shiftKey && !e.repeat) act = shortcuts;
  else if (key === "escape")
    act = async () => {
      if (popup) return hidePopup();
      if (view?.panel === "search") {
        panel("");
        return;
      }
      if (selection()) window.getSelection().removeAllRanges();
      else if (ctx?.desk.current) ctx.desk.close();
      else if (await win.isFullscreen()) fullscreen();
      else if (view) $("scroll").focus();
    };
  else if (view && !loading) {
    if (ctrl)
      act = {
        f: () => panel("search"),
        g: () => {
          $("page").focus();
          $("page").select();
        },
        p: print,
        d: star,
        h: highlight,
        z: !input ? () => noteTools.undo() : null,
        t: e.shiftKey ? () => translatePanel.open(selection()) : null,
        r: () => view.rotate(),
        0: () => view.scaleTo("width"),
        9: () => view.scaleTo("page"),
        "+": () => view.step(1.15),
        "=": () => view.step(1.15),
        "-": () => view.step(1 / 1.15),
        c: e.shiftKey && !input ? () => copy(true) : null,
        home: () => view.go(1),
        end: () => view.go(view.length),
      }[key];
    else if (key === "f3") act = () => stepHit(e.shiftKey ? -1 : 1);
    else if (key === "f4") act = () => panel(view.panel ? "" : lastPanel);
    else if (key === "f11") act = fullscreen;
    else if (!input && !popup)
      act = {
        arrowleft: () => { if (view.current > 1) view.go(view.current - 1); },
        arrowright: () => { if (view.current < view.length) view.go(view.current + 1); },
        home: () => view.go(1),
        end: () => view.go(view.length),
        pageup: () => view.scroll.scrollBy(0, -0.91 * view.h),
        pagedown: () => view.scroll.scrollBy(0, 0.91 * view.h),
      }[key];
  }
  if (typeof act === "function") {
    e.preventDefault();
    act();
  }
}
function bindTitlebar() {
  // Prefer Windows' move loop (snap, restore, mixed-DPI monitors). Some
  // WebView2 hosts retain mouse capture and never enter that loop.
  const bar = $("titlebar");
  let grab;
  function release() {
    grab = null;
  }
  bar.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("button, a, input, select, textarea, [role=button]")) return;
    e.preventDefault();
    release();
    if (e.detail === 2) {
      void win.toggleMaximize().catch(() => {});
      return;
    }
    const state = { x: e.screenX, y: e.screenY, ratio: window.devicePixelRatio, moving: false, down: performance.now() };
    grab = state;
    state.origin = Promise.all([win.outerPosition(), win.isMaximized(), win.isFullscreen()])
      .then(([position, maximized, fullscreen]) => maximized || fullscreen ? null : position)
      .catch(() => null);
    void win.startDragging().catch(() => {});
  });
  window.addEventListener("mousemove", async (e) => {
    if (!(e.buttons & 1)) return release();
    const state = grab;
    if (!state || state.moving) return;
    const dx = e.screenX - state.x;
    const dy = e.screenY - state.y;
    if (!state.fallback && Math.abs(dx) + Math.abs(dy) < 4) return;
    state.moving = true;
    try {
      const from = await state.origin;
      if (!from || grab !== state) return;
      // A captured pointer keeps delivering movement to the page even if
      // Windows took over. Never compete with a moving native window.
      const position = await win.outerPosition();
      if (grab !== state) return;
      if (!state.fallback && (from.x !== position.x || from.y !== position.y)) return release();
      if (!state.fallback && performance.now() - state.down < 50) return;
      state.fallback = true;
      position.x = from.x + Math.round(dx * state.ratio);
      position.y = from.y + Math.round(dy * state.ratio);
      await win.setPosition(position);
    } catch {
      if (grab === state) release();
    } finally {
      state.moving = false;
    }
  });
  window.addEventListener("mouseup", release);
  window.addEventListener("blur", release);
  window.addEventListener("pointercancel", release);
}

function bind() {
  bindTitlebar();
  icons();
  on("theme", connectAppearance(invoke, theme));
  on("min", () => minimizeReader(() => win.minimize()));
  on("max", () => win.toggleMaximize());
  on("close", quit);
  on("new-draft", () => writeDocument(true));
  on("writer", () => writeDocument());
  sizeIcon();
  win.onCloseRequested((event) => {
    event.preventDefault();
    void quit();
  });
  on("cancel", () => $("dialog").close("cancel"));
  on("dismiss", () => $("dialog").close("cancel"));
  $$("[data-open]").forEach((el) => (el.onclick = () => open("pick_pdf")));
  $$("[data-tab]").forEach((el) => (el.onclick = () => panel(el.dataset.tab)));
  on("panel-toggle", () => panel(view.panel ? "" : lastPanel));
  on("find", () => panel("search"));
  on("back", () => view.history(-1));
  on("forward", () => view.history(1));
  on("previous", () => view.go(view.current - 1));
  on("next", () => view.go(view.current + 1));
  $("page").onfocus = () => $("page").select();
  $("page").onblur = () => {
    if (view) $("page").value = view.current;
  };
  $("page").onkeydown = (e) => {
    if (e.key === "Enter") goInput();
    if (e.key === "Escape") {
      $("page").value = view.current;
      $("scroll").focus();
    }
  };
  on("less", () => view.step(1 / 1.15));
  on("more", () => view.step(1.15));
  on("width", () => view.scaleTo("width"));
  on("fit", () => view.scaleTo("page"));
  on("rotate", () => view.rotate());
  on("star", star);
  on("full", fullscreen);
  on("print", print);
  on("ocr", () => ctx.desk.show("ocr"));
  on("scan-ocr", () => ctx.desk.show("ocr"));
  on("pen", highlight);
  on("underline", () => noteTools.mark("underline", selection()));
  on("note", () => noteTools.mark("note", selection()));
  on("translate", () => translatePanel.open(selection()));
  on("study-toggle", () =>
    translatePanel.active ? ctx.desk.close() : translatePanel.open(selection()),
  );
  for (const name of ["pointerdown", "wheel"])
    document.addEventListener(
      name,
      () => {
        motion++;
      },
      { passive: true },
    );
  on("keys", shortcuts);
  on("reset", erase);
  on("licenses", licenses);
  on("scale", () => menu("zoom-menu", "scale"));
  on("extras", () => menu("commands", "extras"));
  for (const n of [25, 50, 75, 100, 125, 150, 200, 300, 400]) {
    const b = document.createElement("button");
    b.textContent = n + "%";
    if (n < 60 || n > 300) b.dataset.pdf = "";
    b.onclick = () => {
      view.scaleTo("custom", n / 100);
      hidePopup();
    };
    $("zoom-menu").append(b);
  }
  $$("[data-target]").forEach((el) => (el.onclick = () => $(el.dataset.target).click()));
  $("commands").onclick = hidePopup;
  document.addEventListener("pointerdown", (e) => {
    if (popup && !popup.node.contains(e.target) && !popup.trigger.contains(e.target)) hidePopup();
  });
  on("before", () => stepHit(-1));
  on("after", () => stepHit(1));
  on("clear", () => {
    $("query").value = "";
    finder.queue();
    $("query").focus();
  });
  $("query").oncompositionstart = () => {
    if (!finder) return;
    finder.reset();
    finder.message();
  };
  $("query").oncompositionend = () => {
    if (view?.panel === "search") finder.queue();
  };
  $("query").oninput = (e) => {
    if (!e.isComposing && view?.panel === "search") finder.queue();
  };
  $("query").onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      stepHit(e.shiftKey ? -1 : 1);
    }
  };
  $("results").onscroll = () => finder?.rows();
  on("save-text", () => exportText(ctx, selection()));
  on("extract", () => extraction(ctx));
  on("copy", () => copy());
  on("cite", () => copy(true));
  on("highlight", highlight);
  for (const el of [$("copy-tools"), $("pen")]) el.onpointerdown = (e) => e.preventDefault();
  document.addEventListener("selectionchange", () => {
    clearTimeout(selectTimer);
    selectTimer = setTimeout(selected, 80);
  });
  $("scroll").addEventListener(
    "scroll",
    () => {
      if (!$("copy-tools").hidden && !selectionFrame) {
        selectionFrame = requestAnimationFrame(() => {
          selectionFrame = 0;
          if (!$("copy-tools").hidden) selected();
        });
      }
    },
    { passive: true },
  );
  $("scroll").addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        view.step(e.deltaY < 0 ? 1.09 : 1 / 1.09);
      }
    },
    { passive: false },
  );
  window.addEventListener("keydown", keys, true);
  window.addEventListener("resize", () => {
    if (ctx?.desk.current) compactDesk();
    sizeIcon();
    hidePopup();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void save();
  });
  document.addEventListener("contextmenu", (e) => {
    if (!e.target.matches("textarea,input,[contenteditable=true]")) {
      e.preventDefault();
      selected();
    }
  });
}
async function start() {
  try {
    if (await prepareStorage()) return;
  } catch {
    if (globalThis.__TAURI_INTERNALS__ && await invoke("reader_migration_failed").catch(() => false)) return;
    hint(trn("기존 학습 기록을 확인하지 못했습니다. 문서를 열 때 다시 시도합니다."));
  }
  // Scale the initial window to the usable desktop on smaller laptop displays.
  if (
    window.__TAURI__.dpi &&
    screen.availWidth &&
    screen.availHeight &&
    (innerWidth > screen.availWidth - 18 || innerHeight > screen.availHeight - 18)
  ) {
    try {
      const w = Math.max(560, Math.min(innerWidth, screen.availWidth - 18));
      const h = Math.max(355, Math.min(innerHeight, screen.availHeight - 18));
      await win.setSize(new window.__TAURI__.dpi.LogicalSize(w, h));
      await win.center();
    } catch {
      /* Window management is separate from opening the PDF. */
    }
  }
  bind();
  await listen("reader-drop", () => open("open_pending"));
  await listen("reader-drag", (e) => ($("drag").hidden = !e.payload));
  await open("open_pending");
  if (!view) await recent(open, dialog, hint);
}
start().catch((e) => {
  console.error("Reader initialization failed");
  phase("home");
  $("last-error").textContent = trn("열람기를 시작하지 못했습니다.");
});
