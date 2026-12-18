import { icon, icons } from "./icons.js";
import { Shelf } from "./shelf.js";
import { View, selection } from "./view.js";
import { Finder, outline } from "./finder.js";
import { openPDF, printPDF } from "./pdf-source.js";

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
  selectTimer;
function hint(text, wait = 2750) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), wait);
}
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  icon($("theme"), dark ? "sun" : "moon");
  $("theme").title = dark ? "밝은 화면" : "어두운 화면";
  $("theme").setAttribute("aria-label", $("theme").title);
  try {
    localStorage.setItem("appearance", dark ? "dark" : "light");
  } catch {}
}
function sizeIcon() {
  win.isMaximized().then((full) => {
    icon($("max"), full ? "restore" : "max");
    $("max").title = full ? "이전 크기로" : "최대화";
    $("max").setAttribute("aria-label", $("max").title);
  });
}
async function fullscreen() {
  const full = !(await win.isFullscreen());
  await win.setFullscreen(full);
  icon($("full"), full ? "collapse" : "expand");
  $("full").title = full ? "전체 화면 종료  F11" : "전체 화면  F11";
}
async function save() {
  clearTimeout(saveTimer);
  if (view?.layout.length) await view.shelf.save(view.state());
}
async function quit() {
  if (closing) return;
  closing = true;
  try {
    await Promise.race([save(), new Promise((r) => setTimeout(r, 700))]);
  } finally {
    await win.destroy().catch(() => {
      closing = false;
      hint("창을 닫지 못했습니다.");
    });
  }
}
function dialog(title, body, ok = "확인", cancel = true) {
  const el = $("dialog");
  if (el.open) return Promise.resolve(false);
  el.querySelector("h2").textContent = title;
  $("dialog-body").replaceChildren(body);
  $("cancel").hidden = !cancel;
  $("accept").textContent = ok;
  el.returnValue = "cancel";
  el.showModal();
  const input = el.querySelector("input");
  if (input) {
    input.focus();
    input.select();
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
  input.setAttribute("aria-label", "문서 비밀번호");
  div.append(
    retry ? "비밀번호가 일치하지 않습니다. 다시 입력하세요." : "문서 비밀번호를 입력하세요.",
    input,
  );
  const ok = await dialog("잠긴 PDF", div, "열기");
  const value = ok ? input.value : null;
  input.value = "";
  return value;
}
async function open(command) {
  if (loading || closing || $("dialog").open) return;
  loading = true;
  let claimed = false;
  try {
    if (!view) {
      $("last-error").textContent = "";
      if (command === "open_pending") phase("loading");
    }
    const doc = await invoke(command);
    if (!doc) return;
    claimed = true;
    $("loading-name").textContent = doc.name;
    phase("loading");
    const pdf = await openPDF(doc, askPassword, hint);
    if (!pdf) return;
    info = doc;
    const shelf = new Shelf(doc, pdf.numPages, hint);
    const pos = (await shelf.load()) || {
      page: 1,
      offset: 0,
      zoom: 1,
      fit: "width",
      turn: 0,
      tab: "pages",
    };
    if (doc.page) {
      pos.page = Math.min(doc.page, pdf.numPages);
      pos.offset = 0;
    }
    view = new View(pdf, shelf, pos, update, hint);
    finder = new Finder(view);
    $("filename").textContent = doc.name;
    $("filename").title = doc.name;
    $("count").textContent = pdf.numPages.toLocaleString();
    $("stats").textContent =
      doc.length >= 1000000
        ? (doc.length / 1000000).toFixed(2) + " MB"
        : Math.ceil(doc.length / 1000) + " KB";
    $("status").textContent = shelf.temporary ? "기록은 이 창에서만 유지됩니다." : "";
    phase("read");
    panel(window.innerWidth >= 800 ? pos.tab : "");
    await view.init(pos);
    $("scroll").focus({ preventScroll: true });
    await win.setTitle(doc.name + "   —   Calix Interpreter");
    claimed = false;
  } catch (e) {
    const error = typeof e === "string" ? e : e.message;
    const text = /[가-힣]/.test(error) ? error : "PDF를 열 수 없습니다. 파일과 읽기 권한을 확인하세요.";
    if (view && !claimed) hint(text);
    else {
      view?.dispose();
      await view?.pdf.destroy().catch(() => {});
      view = null;
      $("filename").textContent = "";
      $("last-error").textContent = text;
    }
  } finally {
    if (claimed) await invoke("forget_handle").catch(() => {});
    if (!view) phase("home");
    $("loading-name").textContent = "문서를 여는 중";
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
  if (document.activeElement !== $("page")) $("page").value = v.current;
  $("position").textContent = v.current.toLocaleString() + " / " + v.length.toLocaleString();
  $("back").disabled = v.back.length === 0;
  document.querySelector('[data-target="back"]').disabled = !v.back.length;
  $("forward").disabled = !v.forward.length;
  $("previous").disabled = v.current === 1;
  $("next").disabled = v.current === v.length;
  $("scale").textContent = Math.round(v.magnification() * 100) + "%";
  active("width", v.fit === "width");
  active("fit", v.fit === "page");
  active("star", v.shelf.has({ page: v.current, from: -1, to: 0 }));
  $("line").firstElementChild.style.width = (v.current / v.length) * 100 + "%";
  schedule();
}
function panel(key) {
  if (!view) return;
  const v = view;
  if (key) lastPanel = key;
  if (key !== "search" && v.panel === "search") {
    finder.generation++;
    clearTimeout(finder.timer);
    finder.reset();
  }
  v.panel = key;
  document.querySelector("aside").hidden = !key;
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
    if ($("query").value && !finder.hits.length) finder.queue(true);
  } else $("scroll").focus({ preventScroll: true });
  schedule();
}
function changedMarks() {
  update();
  view.repaint();
  if (view.panel === "marks") showMarks();
}
function showMarks() {
  const marks = view.shelf.marks,
    list = $("marks");
  snippets.disconnect();
  list.replaceChildren();
  $("mark-count").textContent = marks.length.toLocaleString();
  if (!marks.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "표시한 쪽이 없습니다.";
    list.append(p);
    return;
  }
  for (const m of marks) {
    const row = document.createElement("div");
    row.className = "entry";
    const link = document.createElement("button"),
      del = document.createElement("button");
    const glyph = document.createElement("span");
    const line = document.createElement("span");
    const label = m.page.toLocaleString() + "쪽";
    line.textContent = label;
    if (m.from >= 0) glyph.classList.add("mark");
    icon(glyph, m.from === -1 ? "bookmark" : "pen");
    link.append(glyph, line);
    link.onclick = () => view.locate(m);
    icon(del, "x");
    del.title = label + " 표시 삭제";
    del.ariaLabel = del.title;
    del.onclick = async () => {
      await view.shelf.edit(m, false);
      changedMarks();
    };
    row.append(link, del);
    list.append(row);
    if (m.from >= 0) {
      row.entry = m;
      snippets.observe(row);
    }
  }
}
const snippets = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    snippets.unobserve(target);
    const m = target.entry;
    view
      .raw(m.page)
      .then((text) => {
        const span = target.firstElementChild.lastElementChild;
        span.textContent = m.page + "쪽  " + text.slice(m.from, m.to);
        span.title = span.textContent;
      })
      .catch(() => {});
  }
});
async function star() {
  const m = { page: view.current, from: -1, to: 0 },
    add = !view.shelf.has(m);
  try {
    await view.shelf.edit(m, add);
    changedMarks();
    hint(m.page + "쪽 책갈피 " + (add ? "추가" : "해제"));
  } catch (e) {
    hint(e.message);
  }
}
async function highlight() {
  const item = selection();
  if (!item) {
    hint("표시할 문장을 먼저 선택하세요.");
    return;
  }
  if (
    item.spans.some((m) => m.to - m.from > 16384) ||
    item.spans.length + view.shelf.marks.length > 2000
  ) {
    hint("표시할 범위를 줄여 주세요.");
    return;
  }
  const add = !item.spans.every((m) => view.shelf.has(m));
  try {
    for (const m of item.spans) await view.shelf.edit(m, add);
    window.getSelection().removeAllRanges();
    changedMarks();
    hint(add ? "형광펜 표시" : "형광펜 해제");
  } catch (e) {
    hint(e.message);
  }
}
async function copy(source = false) {
  const s = selection();
  if (!s) return;
  const first = s.spans[0].page,
    last = s.spans.at(-1).page;
  const ending = first === last ? "p. " + first : "pp. " + first + "–" + last;
  const value = s.text + (source ? "\n\n" + info.name + ", " + ending : "");
  try {
    await navigator.clipboard.writeText(value);
    hint(source ? "출처와 함께 복사했습니다." : "복사했습니다.");
  } catch {
    hint("복사를 허용한 뒤 다시 시도하세요.");
  }
}
function selected() {
  if (!view) return;
  const s = selection(),
    tools = $("copy-tools");
  $("pen").disabled = !s;
  tools.hidden = !s || $("dialog").open;
  if (tools.hidden) return;
  const r = s.rect;
  if (r.bottom < 90 || r.top > innerHeight - 30) {
    tools.hidden = true;
    return;
  }
  tools.style.left =
    Math.max(
      8,
      Math.min(innerWidth - tools.offsetWidth - 8, (r.left + r.right - tools.offsetWidth) / 2),
    ) + "px";
  tools.style.top =
    (r.top > 150 ? r.top - tools.offsetHeight - 8 : Math.min(innerHeight - 80, r.bottom + 8)) + "px";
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
    Math.min(innerWidth - node.offsetWidth - 10, Math.max(8, r.right - node.offsetWidth)) + "px";
  node.style.top = r.bottom + 6 + "px";
  button.setAttribute("aria-expanded", true);
  popup = { node, trigger: button };
}
async function print() {
  if (printing || !view) return;
  printing = true;
  const section = document.createElement("div");
  const input = document.createElement("input");
  input.value = view.length > 100 ? String(view.current) : "1-" + view.length;
  input.required = true;
  input.setAttribute("aria-label", "인쇄 범위");
  section.append(
    "쪽 번호 또는 범위 입력 (예시 3-7)",
    input,
    "한 번에 100쪽까지 인쇄합니다. 형광펜 표시는 제외됩니다.",
  );
  try {
    if (!(await dialog("원문 인쇄", section, "인쇄"))) return;
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(input.value);
    const start = Number(m?.[1]),
      end = Number(m?.[2] || m?.[1]);
    if (!m || start < 1 || end > view.length || start > end || end - start >= 100) {
      hint("인쇄할 범위를 확인하세요.");
      return;
    }
    await printPDF(view.pdf, start, end, view.turn, (n, total) =>
      hint("인쇄 준비  " + n + " / " + total, 1800),
    );
  } catch {
    hint("인쇄할 문서를 준비하지 못했습니다.");
  } finally {
    printing = false;
  }
}
function shortcuts() {
  const list = document.createElement("div");
  for (const [title, key] of [
    ["열기", "Ctrl O"],
    ["본문 검색", "Ctrl F"],
    ["다음 / 이전 검색 결과", "F3 / Shift F3"],
    ["쪽 이동", "Ctrl G"],
    ["이전 / 다음 위치", "Alt ← / Alt →"],
    ["폭 / 한 쪽에 맞춤", "Ctrl 0 / Ctrl 9"],
    ["확대 / 축소", "Ctrl + / Ctrl −"],
    ["회전", "Ctrl R"],
    ["책갈피", "Ctrl D"],
    ["형광펜", "Ctrl H"],
    ["출처와 함께 복사", "Ctrl Shift C"],
    ["사이드바", "F4"],
    ["전체 화면", "F11"],
    ["원문 인쇄", "Ctrl P"],
  ]) {
    const row = document.createElement("div"),
      keycap = document.createElement("kbd");
    row.className = "keyrow";
    keycap.textContent = key;
    row.append(title, keycap);
    list.append(row);
  }
  dialog("단축키", list, "닫기", false);
}
async function licenses() {
  const pre = document.createElement("pre");
  const names = [
    "PDFJS-LICENSE.txt",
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
  dialog("오픈소스 라이선스", pre, "닫기", false);
}
function goInput() {
  const n = Number($("page").value);
  if (Number.isInteger(n) && n >= 1 && n <= view.length) view.go(n);
  else hint("1쪽부터 " + view.length.toLocaleString() + "쪽까지 이동할 수 있습니다.");
  $("scroll").focus();
  $("page").value = view.current;
}
async function erase() {
  if (
    !(await dialog(
      "읽기 기록 삭제",
      "이 PC에 저장한 이 문서의 책갈피, 형광펜과 읽던 위치를 지웁니다. 원본 PDF는 유지됩니다.",
      "삭제",
    ))
  )
    return;
  try {
    await view.shelf.erase();
    changedMarks();
    hint("읽기 기록을 지웠습니다.");
  } catch {
    hint("기록을 삭제하지 못했습니다.");
  }
}
function stepHit(step) {
  if (view.panel !== "search") {
    panel("search");
    return;
  }
  if (finder.hits.length) finder.step(step);
  else finder.queue(true);
}
function keys(e) {
  if (e.isComposing || $("dialog").open) return;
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
  let act;
  if (key === "o" && ctrl) act = () => open("pick_pdf");
  else if (key === "escape")
    act = async () => {
      if (popup) return hidePopup();
      if (selection()) window.getSelection().removeAllRanges();
      else if (await win.isFullscreen()) fullscreen();
      else if (view?.panel === "search") {
        panel("");
      } else if (view) $("scroll").focus();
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
    else if (key === "f1") act = shortcuts;
    else if (!input && !popup)
      act = {
        arrowleft: () => view.go(view.current - 1),
        arrowright: () => view.go(view.current + 1),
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
function bind() {
  icons();
  let isDark = false;
  try {
    isDark = localStorage.getItem("appearance") === "dark";
  } catch {}
  theme(isDark);
  on("theme", () => theme(!document.documentElement.classList.contains("dark")));
  on("min", () => win.minimize());
  on("max", () => win.toggleMaximize());
  on("close", quit);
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
  on("pen", highlight);
  on("keys", shortcuts);
  on("reset", erase);
  on("licenses", licenses);
  on("scale", () => menu("zoom-menu", "scale"));
  on("extras", () => menu("commands", "extras"));
  for (const n of [25, 50, 75, 100, 125, 150, 200, 300, 400]) {
    const b = document.createElement("button");
    b.textContent = n + "%";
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
  $("query").oninput = () => finder.queue();
  $("query").onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      stepHit(e.shiftKey ? -1 : 1);
    }
  };
  $("results").onscroll = () => finder?.rows();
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
      if (!$("copy-tools").hidden) selected();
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
    sizeIcon();
    hidePopup();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void save();
  });
  document.addEventListener("contextmenu", (e) => {
    if (!(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      selected();
    }
  });
}
async function start() {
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
}
start().catch((e) => {
  console.error(e);
  phase("home");
  $("last-error").textContent = "열람기를 시작하지 못했습니다.";
});
