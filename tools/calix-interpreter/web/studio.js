import {
  $,
  button,
  check,
  define,
  el,
  fieldset,
  glyph,
  input,
  label,
  row,
  reason,
  select,
} from "./ui.js";
import { extraPDF, localOptions, raster, saveNew, size, stem } from "./files.js";
import { compactPages, parsePages } from "./ranges.js";
import { getDocument } from "./pdf-source.js";

function sourcePages(source, pages) {
  return (pages || Array.from({ length: source.pdf.numPages }, (_, i) => i + 1)).map((n) => ({
    source,
    n,
    angle: 0,
  }));
}
const turn = (n) => ((n % 360) + 360) % 360;
export function moveBlock(items, set, step) {
  const order = items.slice();
  const forward = step > 0;
  for (
    let i = forward ? order.length - 2 : 1;
    forward ? i >= 0 : i < order.length;
    i += forward ? -1 : 1
  ) {
    const j = i + step;
    if (set.has(order[i]) && !set.has(order[j])) [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
function rotateAll(items, selection) {
  return items.map((item) =>
    selection.has(item) ? { ...item, angle: turn(item.angle + 90) } : item,
  );
}
function shotLabel(item) {
  return item.source.letter + "  " + item.n + "쪽" + (item.angle ? "  ↻ " + item.angle + "°" : "");
}
export async function studio(ctx, preselected = []) {
  if (document.querySelector("#studio")) return;
  if (!ctx.view.shelf.initialized) {
    ctx.hint("문서 확인 중");
    return;
  }
  const { view, info } = ctx;
  const sheet = define(el("dialog"), "studio");
  const pane = el("div", "studio-wrapper"),
    header = el("div", "studio-head");
  const cover = el("div", "studio-cover"),
    grid = define(el("div", "preview-grid"), "preview-grid");
  const side = fieldset();
  side.classList.add("studio-side");
  const remove = glyph("x", "편집 닫기", () => sheet.close());
  const file = el("span", "", info.name);
  file.title = info.name;
  header.append(el("h2", "", "문서 도구"), file, remove);
  const middle = el("div", "studio-middle");
  const source = {
    pdf: view.pdf,
    shelf: view.shelf,
    view,
    name: info.name,
    letter: "A",
    length: info.length,
  };
  let sources = [source],
    items = sourcePages(source),
    selected = new Set(),
    previous;
  let task = null,
    preview = null,
    revision = 0,
    live = true,
    anchor = -1,
    dragging;
  const status = define(el("span", "notice"), "recipe-status");
  status.role = "status";
  const summary = define(el("strong"), "recipe-count");
  const bar = el("div", "arrange");
  const btn = (id, name, fn, icon) => define(button(name, fn, "quiet", icon), id);
  const left = btn(
    "earlier",
    "앞으로",
    () => commit(moveBlock(items, selected, -1), selected),
    "left",
  );
  const right = btn(
    "later",
    "뒤로",
    () => commit(moveBlock(items, selected, 1), selected),
    "right",
  );
  const rotate = btn(
    "turn-pages",
    "회전",
    () => {
      const next = rotateAll(items, selected);
      commit(next, new Set(next.filter((_, i) => selected.has(items[i]))));
    },
    "rotate",
  );
  const del = btn(
    "remove-pages",
    "삭제",
    () => commit(items.filter((it) => !selected.has(it))),
    "trash",
  );
  const undo = glyph("useturn", "편집 취소", () => {
    if (previous) {
      const last = previous;
      previous = null;
      items = last.items;
      selected = last.selected;
      redraw();
    }
  });
  const none = btn("unselect", "해제", () => {
    selected.clear();
    update();
  });
  const all = btn("select-all", "전체 선택", () => {
    selected = new Set(items);
    update();
  });
  bar.append(all, none, el("span", "divider"), left, right, rotate, del, undo);
  const sourcesPane = el("div", "source-list");
  const add = btn(
    "add-pdf",
    "PDF 추가",
    async () => {
      if (task) return;
      let doc;
      try {
        add.disabled = true;
        make.disabled = save.disabled = true;
        doc = await extraPDF(512 * 1024 * 1024 - sources.reduce((a, s) => a + s.length, 0));
        if (!doc) return;
        if (!live || task) {
          await doc.loading.destroy();
          return;
        }
        if (items.length + doc.pdf.numPages > 20000) {
          await doc.loading.destroy();
          throw Error("문서당 최대 20,000쪽입니다.");
        }
        doc.letter = String.fromCharCode(65 + sources.length);
        sources.push(doc);
        commit([...items, ...sourcePages(doc)]);
      } catch (e) {
        status.textContent = reason(e);
      } finally {
        add.disabled = sources.length >= 20;
        if (!task) {
          make.disabled = !output().length;
          save.disabled = false;
        }
      }
    },
    "add",
  );
  const mode = define(
    select([
      ["all", "현재 순서대로 저장"],
      ["selected", "선택한 쪽 추출"],
      ["split", "한 쪽씩 분할 (ZIP)"],
    ]),
    "recipe-mode",
  );
  const marks = define(
    select([
      ["edit", "편집 가능한 주석"],
      ["flat", "페이지에 고정"],
      ["none", "포함하지 않음"],
    ]),
    "recipe-marks",
  );
  const compression = check("이미지 PDF로 압축");
  const compress = define(compression.firstChild, "shrink");
  const quality = define(input("", "74", "range"), "pdf-quality");
  quality.min = 35;
  quality.max = 95;
  quality.step = 5;
  quality.value = 75;
  const qualityBox = el("div", "fields");
  const qualityValue = el("strong", "", "75%");
  qualityBox.append(
    row("화질", qualityValue),
    quality,
    el("p", "notice", "쪽을 이미지로 변환합니다. 본문 검색, 링크와 주석 편집 기능이 사라집니다."),
  );
  qualityBox.hidden = true;
  const order = define(el("div", "output-order"), "output-order");
  const affected = el(
    "p",
    "notice",
    "사본은 서명 효력을 유지하지 않습니다. 양식, 목차, 링크와 기존 주석이 달라질 수 있습니다.",
  );
  const preflight = el("div", "preflight");
  const make = define(button("결과 미리보기", prepare, "primary", "file"), "preview-result");
  const save = define(button("새 파일로 저장", write, "primary", "folder"), "save-copy");
  const abort = button("중단", () => task?.abort(), "quiet");
  abort.hidden = true;
  const action = el("div", "studio-foot");
  const viewBefore = el("div", "before-after");
  viewBefore.hidden = true;
  const images = el("div", "before-after-pages");
  const statusSize = el("strong", "");
  viewBefore.append(statusSize, images);
  const selectWithin = define(input("1, 3-5"), "choose-range");
  const jump = btn("select-listed", "범위 선택", () => {
    try {
      const rows = parsePages(selectWithin.value, items.length);
      selected = new Set(rows.map((n) => items[n - 1]));
      update();
      grid.children[rows[0] - 1]?.scrollIntoView({ block: "nearest" });
    } catch (e) {
      status.textContent = reason(e);
    }
  });
  const heading = row(el("strong", "", "파일 순서와 포함 범위"), add);
  const warn = el("p", "notice", "범위를 적용하면 해당 파일의 편집이 초기화됩니다.");
  preflight.append(summary, order);
  side.append(
    heading,
    sourcesPane,
    warn,
    label("저장 방식", mode),
    label("Calix 주석", marks),
    compression,
    qualityBox,
    affected,
    preflight,
  );
  cover.append(bar, grid, viewBefore);
  middle.append(cover, side);
  action.append(row(selectWithin, jump), status, abort, make, save);
  pane.append(header, middle, action);
  sheet.append(pane);
  document.body.append(sheet);
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) {
          queued.delete(target);
          target.loader?.abort();
          target.loader = null;
          target.querySelector("canvas")?.remove();
          continue;
        }
        void paint(target);
      }
    },
    { root: grid, rootMargin: "160px" },
  );
  let renders = 0;
  const queued = new Set();
  async function paint(target) {
    if (!live || !target.isConnected || target.loader || target.querySelector("canvas")) return;
    if (renders >= 4) {
      queued.add(target);
      return;
    }
    renders++;
    const previewTask = (target.loader = new AbortController());
    const { source: src, n, angle } = target.item;
    try {
      const { canvas, page } = await raster(src.pdf, n, angle, 0.6, 68000, previewTask.signal);
      if (target.isConnected && target.loader === previewTask) target.firstChild.append(canvas);
      if (!src.view?.tiles.has(n)) page.cleanup();
    } catch {
      if (!previewTask.signal.aborted) target.firstChild.textContent = "미리보기 오류";
    } finally {
      renders--;
      if (queued.size) {
        const next = queued.values().next().value;
        queued.delete(next);
        void paint(next);
      }
    }
  }
  function clear() {
    observer.disconnect();
    queued.clear();
    for (const node of grid.children) node.loader?.abort();
  }
  function updateSources() {
    sourcesPane.replaceChildren();
    const active = [...new Set(items.map((it) => it.source))];
    for (const s of [...active, ...sources.filter((s) => !active.includes(s))]) {
      const title = el("b", "", s.letter + "   " + s.name);
      title.title = s.name;
      const range = input(
        "1-" + s.pdf.numPages,
        compactPages(items.filter((it) => it.source === s).map((it) => it.n)),
      );
      range.setAttribute("aria-label", s.letter + " 포함 범위");
      const apply = glyph("check", "선택 범위 적용", () => {
        try {
          const selectedPages = parsePages(range.value, s.pdf.numPages);
          const next = items.filter((it) => it.source !== s);
          const where = items.findIndex((it) => it.source === s);
          next.splice(where === -1 ? next.length : where, 0, ...sourcePages(s, selectedPages));
          commit(next);
        } catch (e) {
          status.textContent = reason(e);
        }
      });
      range.onkeydown = (e) => {
        if (e.key === "Enter") apply.click();
      };
      const ix = active.indexOf(s);
      const move = (dir) => {
        const sorted = active.slice();
        sorted.splice(ix, 1);
        sorted.splice(ix + dir, 0, s);
        commit(sorted.flatMap((d) => items.filter((it) => it.source === d)));
      };
      const up = glyph("up", "파일 앞으로", () => move(-1)),
        down = glyph("down", "파일 뒤로", () => move(1));
      up.disabled = ix < 1;
      down.disabled = ix < 0 || ix >= active.length - 1;
      const discard = glyph("trash", "파일 제외", () =>
        commit(items.filter((i) => i.source !== s)),
      );
      discard.disabled = active.length <= 1 || ix < 0;
      const sourceBox = el("section", "source-range");
      sourceBox.append(row(title, up, down, discard), row(range, apply));
      sourcesPane.append(sourceBox);
    }
  }
  function commit(next, selection = new Set()) {
    if (!next.length) {
      status.textContent = "모든 쪽을 삭제할 수는 없습니다.";
      return;
    }
    previous = { items, selected };
    items = next;
    selected = selection;
    anchor = -1;
    redraw();
  }
  function output() {
    return mode.value === "selected" || (mode.value === "split" && selected.size)
      ? items.filter((it) => selected.has(it))
      : items;
  }
  function update() {
    revision++;
    preview = null;
    showEditor();
    viewBefore.hidden = save.hidden = true;
    grid.hidden = make.hidden = false;
    for (const node of grid.children) {
      const active = selected.has(node.item);
      if (node.getAttribute("aria-pressed") !== String(active))
        node.setAttribute("aria-pressed", active);
    }
    const pages = output();
    const count = selected.size;
    status.textContent = count ? count + "쪽 선택" : "";
    summary.textContent = "출력  " + pages.length.toLocaleString() + "쪽";
    const labels = pages.map(shotLabel);
    order.textContent = labels.join("   →   ");
    make.disabled = !pages.length;
    none.disabled = left.disabled = right.disabled = rotate.disabled = !count;
    del.disabled = !count || count === items.length;
    all.disabled = count === items.length;
    undo.disabled = !previous;
  }
  function redraw() {
    clear();
    grid.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const [idx, item] of items.entries()) {
      const pic = el("div", "page-sample");
      const node = button(
        "",
        (event) => {
          if (event.shiftKey && anchor >= 0) {
            const a = Math.min(anchor, idx),
              b = Math.max(anchor, idx);
            for (const it of items.slice(a, b + 1)) selected.add(it);
          } else {
            if (selected.has(item)) selected.delete(item);
            else selected.add(item);
            anchor = idx;
          }
          update();
        },
        "page-tile",
      );
      node.item = item;
      node.dataset.order = idx + 1;
      node.draggable = true;
      node.title = idx + 1 + "번째   " + shotLabel(item);
      node.ondragstart = (ev) => {
        dragging = item;
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", String(idx));
      };
      node.ondragover = (ev) => {
        if (dragging) ev.preventDefault();
      };
      node.ondrop = (ev) => {
        ev.preventDefault();
        if (!dragging || dragging === item) return;
        const next = items.filter((i) => i !== dragging);
        next.splice(idx, 0, dragging);
        commit(next, new Set([dragging]));
        dragging = null;
      };
      node.ondragend = () => {
        dragging = null;
      };
      node.append(pic, el("span", "", shotLabel(item)));
      frag.append(node);
      observer.observe(node);
    }
    grid.append(frag);
    updateSources();
    update();
  }
  function working(enabled) {
    side.inert = bar.inert = grid.inert = action.firstChild.inert = enabled;
    save.disabled = make.disabled = remove.disabled = enabled;
    abort.hidden = !enabled;
    if (!enabled) task = null;
  }
  function showEditor() {
    grid.hidden = false;
    viewBefore.hidden = true;
    make.hidden = false;
    make.firstElementChild.hidden = false;
    make.lastChild.textContent = "결과 미리보기";
    make.onclick = prepare;
    save.hidden = true;
  }
  function returnToGrid() {
    if (task) return;
    showEditor();
    update();
  }
  async function prepare() {
    if (task) return;
    const list = output();
    const options = {
      compress: compress.checked,
      marks: marks.value,
      quality: Number(quality.value),
      split: mode.value === "split",
    };
    if (!list.length) return;
    const start = revision;
    task = new AbortController();
    working(true);
    try {
      const { compose } = await import("./composition.js");
      const bytes = await compose(list, options, task.signal, (msg) => {
        status.textContent = msg;
      });
      task.signal.throwIfAborted();
      if (!live || start !== revision) return;
      const total = [...new Set(list.map((i) => i.source))].reduce((n, s) => n + s.length, 0);
      statusSize.textContent = "원본 " + size(total) + "   →   사본 " + size(bytes.byteLength);
      const ext = options.split ? "zip" : "pdf";
      let outputBytes = bytes;
      if (options.split) {
        const { unzipSync } = await import("./fflate.js");
        outputBytes = Object.values(
          unzipSync(bytes, { filter: (item) => item.name.startsWith("0001-") }),
        )[0];
      }
      const opening = getDocument({ data: outputBytes.slice(), ...localOptions() });
      let pdf;
      try {
        pdf = await opening.promise;
        const original = list[0];
        const before = await raster(
          original.source.pdf,
          original.n,
          original.angle,
          2,
          1600000,
          task.signal,
        );
        const after = await raster(pdf, 1, 0, 2, 1600000, task.signal);
        images.replaceChildren();
        for (const [title, src] of [
          ["원본", before],
          ["사본", after],
        ]) {
          const container = el("section");
          container.append(el("b", "", title + "   " + shotLabel(original)), src.canvas);
          src.canvas.title = "원래 해상도로 확대";
          src.canvas.onclick = () => container.classList.toggle("full-detail");
          images.append(container);
        }
      } finally {
        await opening.destroy();
      }
      preview = { bytes, name: stem(info.name) + "-편집본." + ext };
      grid.hidden = true;
      viewBefore.hidden = false;
      save.hidden = false;
      status.textContent = list.length + "쪽 읽기 확인 완료";
      make.onclick = returnToGrid;
      make.firstElementChild.hidden = true;
      make.lastChild.textContent = "편집으로";
    } catch (e) {
      status.textContent = task.signal.aborted
        ? "작업 중단"
        : reason(e, "문서 구성에 실패했습니다. 선택 범위를 확인하세요.");
    } finally {
      working(false);
    }
  }
  async function write() {
    if (task || !preview) return;
    task = new AbortController();
    working(true);
    try {
      const saved = await saveNew(preview.name, preview.bytes, task.signal);
      status.textContent = saved ? saved + "   저장 및 파일 대조 완료" : "저장 취소";
    } catch (e) {
      status.textContent = reason(e, "저장하지 못했습니다. 다른 위치를 선택하세요.");
    } finally {
      working(false);
    }
  }
  mode.onchange = marks.onchange = () => {
    showEditor();
    update();
  };
  compress.onchange = () => {
    qualityBox.hidden = !compress.checked;
    marks.options[0].disabled = compress.checked;
    if (compress.checked && marks.value === "edit") marks.value = "flat";
    showEditor();
    update();
  };
  quality.oninput = () => {
    qualityValue.textContent = quality.value + "%";
    showEditor();
    update();
  };
  sheet.oncancel = (e) => {
    if (task) {
      e.preventDefault();
      task.abort();
    }
  };
  sheet.onclose = () => {
    live = false;
    clear();
    sheet.remove();
    for (const s of sources) s.loading?.destroy().catch(() => {});
    preview = null;
  };
  if (preselected.length) {
    selected = new Set(items.filter((i) => preselected.includes(i.n)));
    mode.value = "selected";
  }
  sheet.showModal();
  redraw();
  grid.children[(preselected[0] || view.current) - 1]?.scrollIntoView({ block: "nearest" });
}

export function enablePageTools(ctx) {
  const bar = el("div", "page-tools");
  const picks = new Set();
  const start = define(
    button("문서 도구", () => studio(ctx, [...picks]), "", "edit"),
    "open-studio",
  );
  const reset = glyph("x", "선택 해제", () => {
    picks.clear();
    refresh();
  });
  function refresh() {
    for (const tile of $("thumbs").querySelectorAll(".thumb")) {
      const n = Number(tile.dataset.thumb);
      tile.classList.toggle("picked", picks.has(n));
      tile.title = "Ctrl 클릭으로 여러 쪽 선택";
    }
    reset.hidden = !picks.size;
    start.lastChild.textContent = picks.size ? "선택한 " + picks.size + "쪽 편집" : "문서 도구";
  }
  bar.append(start, reset);
  $("thumbs").before(bar);
  $("thumbs").addEventListener(
    "click",
    (ev) => {
      const tile = ev.target.closest(".thumb");
      if (!tile || !(ev.ctrlKey || ev.metaKey || ev.shiftKey)) return;
      ev.preventDefault();
      ev.stopPropagation();
      const n = Number(tile.dataset.thumb);
      if (ev.shiftKey) {
        const first = [...picks].at(-1) || ctx.view.current;
        for (let i = Math.min(first, n); i <= Math.max(first, n); i++) picks.add(i);
      } else if (picks.has(n)) picks.delete(n);
      else picks.add(n);
      refresh();
    },
    true,
  );
  const observer = new MutationObserver(refresh);
  observer.observe($("thumbs"), { childList: true, subtree: true });
  refresh();
  $("studio-open").onclick = () => studio(ctx, [...picks]);
}
