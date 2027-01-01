import { trn } from "./language-ui.js";
import {
  atBoundary,
  bindPageMoves,
  editHistory,
  replaced,
  swapPair,
  toPosition,
  withSourceRange,
} from "./page-order.js";
import { askDiscard, editPage } from "./page-editor.js";
import { cropPreview, drawMarks } from "./page-ink.js";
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
  return trn("{0}  {1}쪽{2}", item.source.letter, item.n, item.angle ? "  ↻ " + item.angle + "°" : "");
}
export async function studio(ctx, preselected = []) {
  if (document.querySelector("#studio")) return;
  if (!ctx.view.shelf.initialized) {
    ctx.hint(trn("문서 확인 중"));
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
  const remove = glyph("x", trn("편집 닫기"), closeStudio);
  const file = el("span", "", info.name);
  file.title = info.name;
  sheet.ariaLabel = trn("페이지 편집");
  header.append(el("h2", "", trn("페이지 편집")), file, remove);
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
    selected = new Set();
  const history = editHistory();
  let savedItems = items;
  // Sources only append. Keep undone imports alive for Redo until the next edit.
  let loaded = sources;
  let pendingPage;
  ctx.confirmPageExit = async () => {
    if (task || importing || $("discard-edits")?.open) return false;
    if (savedItems === items && !pendingPage?.()) return true;
    return askDiscard(trn("저장하지 않은 편집을 버리고 창을 닫을까요?"));
  };
  function closeStudio() {
    if (task || importing) return;
    if (preview && savedItems !== items) {
      returnToGrid();
      return;
    }
    if (savedItems === items) sheet.close();
    else askDiscard(trn("저장하지 않은 편집을 취소할까요?"), () => sheet.close());
  }
  let task = null,
    preview = null,
    revision = 0,
    live = true,
    anchor = -1;
  const status = define(el("span", "notice"), "recipe-status");
  status.role = "status";
  const summary = define(el("strong"), "recipe-count");
  const bar = el("div", "arrange");
  const btn = (id, name, fn, icon) => define(button(name, fn, "quiet", icon), id);
  const left = btn(
    "earlier",
    trn("앞으로"),
    () => commit(moveBlock(items, selected, -1), selected),
    "left",
  );
  const right = btn(
    "later",
    trn("뒤로"),
    () => commit(moveBlock(items, selected, 1), selected),
    "right",
  );
  const rotate = btn(
    "turn-pages",
    trn("회전"),
    () => {
      const next = rotateAll(items, selected);
      commit(next, new Set(next.filter((_, i) => selected.has(items[i]))));
    },
    "rotate",
  );
  const del = btn(
    "remove-pages",
    trn("삭제"),
    () => commit(items.filter((it) => !selected.has(it))),
    "trash",
  );
  function restore(forward) {
    const prior = history.travel(forward, items, selected, sources);
    if (!prior) return;
    items = prior.items;
    selected = prior.selected;
    sources = prior.sources;
    anchor = -1;
    redraw();
  }
  const undo = define(
    glyph("useturn", trn("실행 취소  Ctrl Z"), () => restore(false)),
    "undo-pages",
  );
  const redo = define(
    glyph("useturn", trn("다시 실행  Ctrl Shift Z"), () => restore(true)),
    "redo-pages",
  );
  const exchange = btn(
    "swap-pages",
    trn("위치 교환"),
    () => commit(swapPair(items, selected), selected),
    "swap",
  );
  exchange.title = trn("선택한 두 쪽의 위치 교환");
  const duplicate = btn(
    "copy-pages",
    trn("복제"),
    () => {
      const block = items.filter((it) => selected.has(it)).map((it) => ({ ...it }));
      const last = items.findLastIndex((it) => selected.has(it));
      commit([...items.slice(0, last + 1), ...block, ...items.slice(last + 1)], new Set(block));
    },
    "copy",
  );
  const modify = btn(
    "modify-page",
    trn("페이지 수정"),
    () => {
      const original = [...selected][0];
      if (original) openPage(original);
    },
    "pencil",
  );
  function openPage(original) {
    const index = items.indexOf(original);
    if (index < 0 || task) return;
    pendingPage = editPage(original, index + 1, (ink) => {
      const updated = { ...original, ink };
      const next = items.slice();
      next[index] = updated;
      const picked = new Set(selected);
      picked.delete(original);
      picked.add(updated);
      commit(next, picked);
    });
  }
  const location = define(input(trn("쪽"), "", "number"), "page-location");
  location.min = 1;
  location.step = 1;
  location.ariaLabel = trn("이동할 첫 쪽");
  location.setAttribute("aria-describedby", status.id);
  const jumpTo = btn("move-to", trn("이동"), () => {
    if (!location.validity.valid) {
      updatePosition();
      location.focus();
      return;
    }
    try {
      const next = toPosition(items, selected, location.valueAsNumber);
      commit(next, selected);
      const at = location.valueAsNumber - 1;
      grid.children[at]?.scrollIntoView({ block: "nearest" });
    } catch (e) {
      status.textContent = reason(e);
    }
  });
  function updatePosition() {
    const invalid = !location.disabled && !location.validity.valid;
    jumpTo.disabled = location.disabled || (!location.value && !invalid);
    if (invalid) {
      location.setAttribute("aria-invalid", "true");
      status.textContent = trn("1~{0} 사이의 쪽수를 입력하세요.", location.max);
    } else if (location.hasAttribute("aria-invalid")) {
      location.removeAttribute("aria-invalid");
      status.textContent = selected.size ? trn("{0}쪽 선택", selected.size) : "";
    }
  }
  location.oninput = updatePosition;
  location.onkeydown = (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    if (!e.repeat) jumpTo.click();
  };
  const none = btn("unselect", trn("해제"), () => {
    anchor = -1;
    selected.clear();
    update();
  });
  const all = btn("select-all", trn("전체 선택"), () => {
    selected = new Set(items);
    update();
  });
  const detail = el("div", "arrange arrange-detail");
  bar.append(all, none, el("span", "divider"), left, right, exchange, location, jumpTo, undo, redo);
  const guide = el("div", "arrange-guide");
  const dragHint = el("span", "", trn("끌어서 순서 변경, 두 번 클릭해 수정"));
  const shortcuts = [
    ["Alt + ← →", trn("이동"), left, right],
    ["F2", trn("페이지 수정"), modify],
    ["Shift + Click", trn("범위 선택"), none],
    ["Ctrl + D", trn("복제"), duplicate],
    ["Delete", trn("삭제"), del],
  ].map(([key, label, button, alternative]) => {
    const pair = el("span");
    const kbd = el("kbd", "", key);
    kbd.dir = "ltr";
    pair.append(kbd, label);
    return { pair, button, alternative };
  });
  guide.append(dragHint, ...shortcuts.map(({ pair }) => pair));
  const controls = el("div", "page-controls");
  controls.append(bar, detail, guide);
  const sourcesPane = el("div", "source-list");
  function pickReplacements(doc, amount) {
    return new Promise((resolve) => {
      const box = define(el("dialog"), "replacement-dialog");
      box.ariaLabel = trn("페이지 교체");
      const pages = input("1, 3-5", doc.pdf.numPages === 1 ? "1" : "");
      pages.ariaLabel = trn("가져올 쪽");
      const body = el("div", "replace-content");
      const message = el("p", "notice");
      const confirm = button(trn("교체"), () => box.close("replace"), "primary");
      let incoming = [];
      pages.oninput = () => {
        try {
          incoming = pages.value.trim() ? parsePages(pages.value, doc.pdf.numPages) : [];
          confirm.disabled = !incoming.length;
          message.textContent =
            incoming.length === amount
              ? trn("선택한 위치에 순서대로 교체")
              : incoming.length
                ? trn("선택한 {0}쪽 삭제 후 첫 위치에 {1}쪽 삽입", amount, incoming.length)
                : trn("교체할 원본 {0}쪽", amount);
        } catch (e) {
          confirm.disabled = true;
          message.textContent = reason(e);
        }
      };
      pages.onkeydown = (e) => {
        if (e.key === "Enter") confirm.click();
      };
      pages.oninput();
      body.append(
        el("h2", "", trn("페이지 교체")),
        el("strong", "", trn("{0}  ({1}쪽)", doc.name, doc.pdf.numPages)),
        label(trn("가져올 쪽"), pages),
        message,
        row(
          button(trn("취소"), () => box.close()),
          confirm,
        ),
      );
      box.append(body);
      box.onclose = () => {
        box.remove();
        resolve(box.returnValue === "replace" ? incoming : null);
      };
      document.body.append(box);
      box.showModal();
      pages.focus();
    });
  }
  let importing = false;
  async function importPDF(swap) {
    if (task || importing || sources.length >= 20 || (swap && !selected.size)) return;
    let doc;
    try {
      importing = true;
      side.inert = controls.inert = grid.inert = action.inert = true;
      doc = await extraPDF(512 * 1024 * 1024 - sources.reduce((a, s) => a + s.length, 0));
      if (!doc || !live) return;
      const pages = swap ? await pickReplacements(doc, selected.size) : undefined;
      if (!live || pages === null) return;
      const added = sourcePages(doc, pages);
      const next = swap ? replaced(items, selected, added) : [...items, ...added];
      if (next.length > 20000) throw Error(trn("문서당 최대 20,000쪽입니다."));
      doc.letter = String.fromCharCode(65 + sources.length);
      commit(next, swap ? new Set(added) : new Set(), doc);
      if (swap) mode.value = "all";
      update();
    } catch (e) {
      status.textContent = reason(e);
    } finally {
      importing = false;
      side.inert = controls.inert = grid.inert = action.inert = false;
      if (doc && !sources.includes(doc)) await doc.loading.destroy().catch(() => {});
    }
  }
  const add = btn("add-pdf", trn("PDF 추가"), () => importPDF(false), "add");
  const substitute = btn("replace-pages", trn("쪽 교체"), () => importPDF(true), "file");
  substitute.title = trn("선택한 쪽을 다른 PDF의 페이지로 교체");
  const addBlank = btn(
    "blank-page",
    trn("빈 쪽 추가"),
    async () => {
      if (importing || task || items.length >= 20000) return;
      const at = items.findLastIndex((it) => selected.has(it));
      const position = at < 0 ? items.length : at + 1;
      const sample = items[position - 1];
      let loading;
      try {
        importing = true;
        remove.disabled = true;
        side.inert = grid.inert = controls.inert = action.inert = true;
        const page = await sample.source.pdf.getPage(sample.n);
        const { width, height } = page.getViewport({
          scale: 1,
          rotation: turn(page.rotate + sample.angle),
        });
        const blankSize = [width, height].map((n) => Math.min(14400, Math.max(1, n)));
        const key = blankSize.join("x");
        let src = sources.find((s) => s.blank === key);
        if (!src) {
          if (sources.length >= 20) throw Error(trn("원본 파일과 빈 쪽 규격은 합계 20개까지 지원합니다."));
          const { PDFDocument } = await import("./pdf-lib.js");
          const empty = await PDFDocument.create();
          empty.addPage(blankSize);
          const bytes = await empty.save();
          loading = getDocument({ data: bytes.slice(), ...localOptions() });
          const pdf = await loading.promise;
          src = {
            name: trn("빈 쪽"),
            pdf,
            bytes,
            loading,
            length: bytes.length,
            blank: key,
            letter: String.fromCharCode(65 + sources.length),
          };
          loading = null;
        }
        const blank = { source: src, n: 1, angle: 0 };
        commit(
          [...items.slice(0, position), blank, ...items.slice(position)],
          new Set([blank]),
          sources.includes(src) ? undefined : src,
        );
      } catch (e) {
        status.textContent = reason(e, trn("빈 쪽을 추가하지 못했습니다."));
      } finally {
        importing = remove.disabled = false;
        side.inert = grid.inert = controls.inert = action.inert = false;
        await loading?.destroy().catch(() => {});
      }
    },
    "add",
  );
  addBlank.title = trn("마지막 선택 다음에 같은 크기의 빈 쪽 추가");
  detail.append(modify, rotate, duplicate, addBlank, substitute, del);
  left.title = trn("한 칸 앞으로  Alt ←");
  right.title = trn("한 칸 뒤로  Alt →");
  rotate.title = trn("시계 방향으로 90도 회전");
  duplicate.title = trn("선택한 쪽 복제  Ctrl D");
  del.title = trn("선택한 쪽 삭제  Delete");
  const mode = define(
    select([
      ["all", trn("현재 순서대로 저장")],
      ["selected", trn("선택한 쪽 추출")],
      ["split", trn("한 쪽씩 분할 (ZIP)")],
    ]),
    "recipe-mode",
  );
  const marks = define(
    select([
      ["edit", trn("편집 가능한 주석")],
      ["flat", trn("페이지에 고정")],
      ["none", trn("포함하지 않음")],
    ]),
    "recipe-marks",
  );
  const compression = check(trn("이미지 PDF로 압축"));
  const compress = define(compression.firstChild, "shrink");
  const quality = define(input("", "74", "range"), "pdf-quality");
  quality.min = 35;
  quality.max = 95;
  quality.step = 5;
  quality.value = 75;
  const qualityBox = el("div", "fields");
  const qualityValue = el("strong", "", "75%");
  qualityBox.append(
    row(trn("화질"), qualityValue),
    quality,
    el("p", "notice", trn("쪽을 이미지로 변환합니다. 본문 검색, 링크와 주석 편집 기능이 사라집니다.")),
  );
  qualityBox.hidden = true;
  const order = define(el("div", "output-order"), "output-order");
  const affected = el(
    "p",
    "notice",
    trn("사본은 서명 효력을 유지하지 않습니다. 양식, 목차, 링크와 기존 주석이 달라질 수 있습니다."),
  );
  const preflight = el("div", "preflight");
  const make = define(button(trn("결과 미리보기"), prepare, "primary", "file"), "preview-result");
  const save = define(button(trn("새 파일로 저장"), write, "primary", "folder"), "save-copy");
  const abort = button(trn("중단"), () => task?.abort(), "quiet");
  abort.hidden = true;
  const action = el("div", "studio-foot");
  const viewBefore = el("div", "before-after");
  viewBefore.hidden = true;
  const images = el("div", "before-after-pages");
  const statusSize = el("strong", "");
  const prevOutput = define(
    glyph("left", trn("이전 결과"), () => browse(preview.index - 1)),
    "compare-prev",
  );
  const nextOutput = define(
    glyph("right", trn("다음 결과"), () => browse(preview.index + 1)),
    "compare-next",
  );
  const comparePage = define(input(trn("쪽"), "1", "number"), "compare-page");
  comparePage.ariaLabel = trn("저장할 쪽 미리보기");
  comparePage.min = 1;
  comparePage.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void browse(comparePage.valueAsNumber - 1);
    }
  };
  const totalPages = el("span");
  const compareHead = el("div", "compare-head");
  compareHead.append(statusSize, prevOutput, comparePage, totalPages, nextOutput);
  viewBefore.append(compareHead, images);
  const selectWithin = define(input("1, 3-5"), "choose-range");
  const jump = btn("select-listed", trn("범위 선택"), () => {
    try {
      const rows = parsePages(selectWithin.value, items.length);
      anchor = -1;
      selected = new Set(rows.map((n) => items[n - 1]));
      update();
      grid.children[rows[0] - 1]?.scrollIntoView({ block: "nearest" });
    } catch (e) {
      status.textContent = reason(e);
    }
  });
  const heading = row(el("strong", "", trn("파일 순서와 포함 범위")), add);
  const warn = el("p", "notice", trn("예시  1, 3-5, 2"));
  preflight.append(summary, order);
  side.append(
    heading,
    sourcesPane,
    warn,
    label(trn("저장 방식"), mode),
    label(trn("Calix 주석"), marks),
    compression,
    qualityBox,
    affected,
    preflight,
  );
  cover.append(controls, grid, viewBefore);
  const pageIndex = el("div", "page-index");
  pageIndex.hidden = true;
  pageIndex.ariaLabel = trn("출력 순서");
  middle.append(cover, side, pageIndex);
  action.append(row(selectWithin, jump), status, abort, make, save);
  pane.append(header, middle, action);
  sheet.append(pane);
  document.body.append(sheet);
  const cancelMove = bindPageMoves(
    grid,
    (it) => (selected.has(it) ? selected.size : 1),
    (it, boundary) => {
      if (task || importing) return;
      const group = selected.has(it) ? selected : new Set([it]);
      commit(atBoundary(items, group, boundary), group);
    },
  );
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
      if (target.isConnected && target.loader === previewTask) {
        if (target.item.ink?.length) drawMarks(canvas, target.item.ink, angle);
        target.firstChild.replaceChildren(cropPreview(canvas, target.item.ink, angle));
      }
      if (!src.view?.tiles.has(n)) page.cleanup();
    } catch {
      if (!previewTask.signal.aborted) target.firstChild.textContent = trn("미리보기 오류");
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
      range.setAttribute("aria-label", trn("{0} 포함 범위", s.letter));
      const apply = glyph("check", trn("선택 범위 적용"), () => {
        try {
          const selectedPages = parsePages(range.value, s.pdf.numPages, true);
          commit(withSourceRange(items, s, selectedPages));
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
      const up = glyph("up", trn("파일 앞으로"), () => move(-1)),
        down = glyph("down", trn("파일 뒤로"), () => move(1));
      up.disabled = ix < 1;
      down.disabled = ix < 0 || ix >= active.length - 1;
      const discard = glyph("trash", trn("파일 제외"), () =>
        commit(items.filter((i) => i.source !== s)),
      );
      discard.disabled = active.length <= 1 || ix < 0;
      const sourceBox = el("section", "source-range");
      sourceBox.append(row(title, up, down, discard), row(range, apply));
      sourcesPane.append(sourceBox);
    }
  }
  function commit(next, selection = new Set(), addedSource) {
    if (!next.length) {
      status.textContent = trn("모든 쪽을 삭제할 수는 없습니다.");
      return;
    }
    if (next.length > 20000) {
      status.textContent = trn("문서당 최대 20,000쪽입니다.");
      return;
    }
    if (next.length === items.length && next.every((it, i) => it === items[i])) return;
    history.record(items, selected, sources);
    for (const unused of loaded.slice(sources.length)) unused.loading?.destroy().catch(() => {});
    if (addedSource) sources = [...sources, addedSource];
    loaded = sources;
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
    releasePreview();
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
    status.textContent = count ? trn("{0}쪽 선택", count) : "";
    summary.textContent = trn("출력  {0}쪽", pages.length.toLocaleString());
    const labels = pages.map(shotLabel);
    order.textContent = labels.join("   →   ");
    make.disabled = !pages.length;
    none.disabled = duplicate.disabled = rotate.disabled = !count;
    left.disabled = !items.some((it, i) => i && selected.has(it) && !selected.has(items[i - 1]));
    right.disabled = !items.some(
      (it, i) => i + 1 < items.length && selected.has(it) && !selected.has(items[i + 1]),
    );
    exchange.disabled = count !== 2;
    modify.disabled = count !== 1;
    add.disabled = sources.length >= 20;
    addBlank.disabled = items.length >= 20000;
    substitute.disabled = !count || add.disabled;
    del.disabled = !count || count === items.length;
    all.disabled = count === items.length;
    location.disabled = !count || count === items.length;
    location.max = String(items.length - count + 1);
    updatePosition();
    undo.disabled = !history.canUndo;
    redo.disabled = !history.canRedo;
    dragHint.hidden = !!count;
    for (const { pair, button, alternative } of shortcuts) {
      pair.hidden = !count || (button.disabled && (!alternative || alternative.disabled));
    }
  }
  function redraw() {
    const active = document.activeElement?.closest(".page-tile");
    const oldIndex = active ? Number(active.dataset.order) - 1 : -1;
    const byItem = new Map([...grid.children].map((node) => [node.item, node]));
    const liveItems = new Set(items);
    for (const [item, node] of byItem)
      if (!liveItems.has(item)) {
        observer.unobserve(node);
        queued.delete(node);
        node.loader?.abort();
        node.remove();
      }
    for (const [idx, item] of items.entries()) {
      let node = byItem.get(item);
      if (!node) {
        node = button(
          "",
          (event) => {
            const i = Number(node.dataset.order) - 1;
            if (event.shiftKey && anchor >= 0) {
              for (const it of items.slice(Math.min(anchor, i), Math.max(anchor, i) + 1))
                selected.add(it);
            } else {
              if (selected.has(item)) selected.delete(item);
              else selected.add(item);
              anchor = i;
            }
            update();
          },
          "page-tile",
        );
        node.item = item;
        node.ondblclick = () => openPage(item);
        node.append(el("div", "page-sample"), el("span", "tile-info"), el("b", "page-number"));
        observer.observe(node);
      }
      const name = shotLabel(item) + (item.ink?.length ? "  " + trn("수정됨") : "");
      node.dataset.order = String(idx + 1);
      node.title = trn("{0}번째   {1}", idx + 1, name);
      node.ariaLabel = node.title;
      node.children[1].textContent =
        (item.source.blank ? trn("빈 쪽") : shotLabel(item)) + (item.ink?.length ? "  " + trn("수정") : "");
      node.lastChild.textContent = String(idx + 1);
      if (grid.children[idx] !== node) grid.insertBefore(node, grid.children[idx] || null);
    }
    updateSources();
    update();
    const first = items.findIndex((it) => selected.has(it));
    if (oldIndex >= 0) {
      const i = items.indexOf(active.item);
      const next = grid.children[i !== -1 ? i : Math.min(oldIndex, items.length - 1)];
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: "nearest" });
    } else if (first !== -1 && selected.size < items.length) {
      grid.children[first]?.scrollIntoView({ block: "nearest" });
    }
  }
  function working(enabled) {
    side.inert = enabled || !!preview;
    pageIndex.inert = enabled;
    controls.inert = grid.inert = compareHead.inert = action.firstChild.inert = enabled;
    save.disabled = make.disabled = remove.disabled = enabled;
    abort.hidden = !enabled;
    if (!enabled) task = null;
  }
  function releasePreview() {
    preview?.opening?.destroy().catch(() => {});
    preview = null;
    for (const c of images.querySelectorAll("canvas")) c.width = c.height = 0;
    images.replaceChildren();
  }
  function showEditor() {
    controls.hidden = side.hidden = false;
    pageIndex.hidden = true;
    pageIndex.replaceChildren();
    side.inert = false;
    grid.hidden = false;
    viewBefore.hidden = true;
    make.hidden = false;
    make.firstElementChild.hidden = false;
    make.lastChild.textContent = trn("결과 미리보기");
    make.onclick = prepare;
    save.hidden = true;
  }
  function returnToGrid() {
    if (task) return;
    const last = preview?.list[preview.index];
    update();
    if (last) grid.children[items.indexOf(last)]?.scrollIntoView({ block: "nearest" });
  }
  async function compare(data, index) {
    const original = data.list[index];
    let part;
    try {
      let opening = data.opening;
      if (data.split) {
        const { unzipSync } = await import("./fflate.js");
        const prefix = String(index + 1).padStart(4, "0") + "-";
        const file = Object.values(
          unzipSync(data.bytes, { filter: (it) => it.name.startsWith(prefix) }),
        )[0];
        opening = part = getDocument({ data: file, ...localOptions() });
      }
      const pdf = await opening.promise;
      const before = await raster(original.source.pdf, original.n, 0, 2, 1600000, task.signal);
      if (!original.source.view?.tiles.has(original.n)) before.page.cleanup();
      const after = await raster(pdf, data.split ? 1 : index + 1, 0, 2, 1600000, task.signal);
      after.page.cleanup();
      task.signal.throwIfAborted();
      if (!live) return;
      for (const c of images.querySelectorAll("canvas")) c.width = c.height = 0;
      images.replaceChildren();
      for (const [title, src] of [
        [trn("원본   {0}  {1}쪽", original.source.letter, original.n), before],
        [trn("사본   {0}쪽", index + 1), after],
      ]) {
        const container = el("section");
        container.append(el("b", "", title), src.canvas);
        src.canvas.title = trn("원래 해상도로 확대");
        src.canvas.onclick = () => container.classList.toggle("full-detail");
        images.append(container);
      }
      data.index = index;
      comparePage.value = String(index + 1);
      comparePage.max = String(data.list.length);
      totalPages.textContent = "/ " + data.list.length;
      nextOutput.disabled = index === data.list.length - 1;
      prevOutput.disabled = !index;
    } finally {
      if (part) await part.destroy();
    }
  }
  function showPageList(data) {
    // Bound the number of controls even for multi-thousand page documents.
    const block = Math.floor(data.index / 100) * 100;
    const title = el("strong", "", trn("저장 순서"));
    const count = el("span", "notice", trn("{0}쪽", data.list.length));
    const list = el("div", "page-index-list");
    for (const [offset, item] of data.list.slice(block, block + 100).entries()) {
      const i = offset + block;
      const line = button("", () => browse(i));
      line.setAttribute("aria-current", i === data.index ? "page" : "false");
      const name = item.source.blank ? trn("빈 쪽") : shotLabel(item);
      line.append(el("b", "", trn("{0}쪽", i + 1)), el("span", "", name));
      if (item.ink?.length) line.append(el("small", "", trn("수정")));
      list.append(line);
    }
    const scroll = pageIndex.querySelector(".page-index-list")?.scrollTop || 0;
    pageIndex.replaceChildren(row(title, count), list);
    list.scrollTop = scroll;
    list.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }
  async function browse(index) {
    if (!preview || task) return;
    if (!Number.isInteger(index) || index < 0 || index >= preview.list.length) {
      comparePage.value = String(preview.index + 1);
      status.textContent = trn("1~{0} 사이의 쪽수를 입력하세요.", preview.list.length);
      return;
    }
    task = new AbortController();
    working(true);
    try {
      await compare(preview, index);
      showPageList(preview);
      status.textContent = trn("{0}쪽 읽기 확인 완료", preview.list.length);
    } catch (e) {
      comparePage.value = String(preview.index + 1);
      status.textContent = task.signal.aborted
        ? trn("작업 중단")
        : reason(e, trn("미리보기를 불러오지 못했습니다."));
    } finally {
      working(false);
    }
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
      statusSize.textContent = trn("원본 {0}   →   사본 {1}", size(total), size(bytes.byteLength));
      const ext = options.split ? "zip" : "pdf";
      const data = { bytes, list, split: options.split, name: trn("{0}-편집본.{1}", stem(info.name), ext) };
      if (!data.split) data.opening = getDocument({ data: bytes.slice(), ...localOptions() });
      try {
        await compare(
          data,
          Math.max(
            0,
            list.findIndex((it) => it.ink?.length),
          ),
        );
      } catch (e) {
        await data.opening?.destroy().catch(() => {});
        throw e;
      }
      preview = data;
      controls.hidden = side.hidden = true;
      pageIndex.hidden = false;
      showPageList(data);
      grid.hidden = true;
      viewBefore.hidden = false;
      save.hidden = false;
      status.textContent = trn("{0}쪽 읽기 확인 완료", list.length);
      make.onclick = returnToGrid;
      make.firstElementChild.hidden = true;
      make.lastChild.textContent = trn("편집으로");
    } catch (e) {
      status.textContent = task.signal.aborted
        ? trn("작업 중단")
        : reason(e, trn("문서 구성에 실패했습니다. 선택 범위를 확인하세요."));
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
      if (saved && preview.list.length === items.length) savedItems = items;
      status.textContent = saved ? trn("{0}   저장 및 파일 대조 완료", saved) : trn("저장 취소");
    } catch (e) {
      status.textContent = reason(e, trn("저장하지 못했습니다. 다른 위치를 선택하세요."));
    } finally {
      working(false);
    }
  }
  let preferredMarks = marks.value;
  mode.onchange = update;
  marks.onchange = () => {
    preferredMarks = marks.value;
    update();
  };
  compress.onchange = () => {
    qualityBox.hidden = !compress.checked;
    marks.options[0].disabled = compress.checked;
    marks.value = compress.checked && preferredMarks === "edit" ? "flat" : preferredMarks;
    update();
  };
  quality.oninput = () => {
    qualityValue.textContent = quality.value + "%";
    showEditor();
    update();
  };
  sheet.onkeydown = (e) => {
    if (
      e.isComposing ||
      importing ||
      task ||
      e.target.closest("input,textarea,select,[contenteditable]")
    )
      return;
    if (e.key === "Escape" && cancelMove()) {
      e.preventDefault();
      return;
    }
    if (preview) {
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        (e.key === "ArrowLeft" ? prevOutput : nextOutput).click();
      }
      return;
    }
    const key = e.key.toLowerCase();
    const command =
      e.ctrlKey || e.metaKey
        ? { z: e.shiftKey ? redo : undo, y: redo, a: all, d: duplicate }[key]
        : e.altKey
          ? { arrowleft: left, arrowright: right }[key]
          : { delete: del, f2: modify }[key];
    if (command) {
      e.preventDefault();
      if (!e.repeat || command === left || command === right) command.click();
    }
  };
  sheet.oncancel = (e) => {
    if (importing) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (task) task.abort();
    else if (preview) returnToGrid();
    else closeStudio();
  };
  sheet.onclose = () => {
    delete ctx.confirmPageExit;
    live = false;
    cancelMove();
    clear();
    sheet.remove();
    for (const s of loaded) s.loading?.destroy().catch(() => {});
    releasePreview();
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
    button(trn("페이지 편집"), () => studio(ctx, [...picks]), "", "edit"),
    "open-studio",
  );
  const reset = glyph("x", trn("선택 해제"), () => {
    picks.clear();
    refresh();
  });
  function refresh() {
    for (const tile of $("thumbs").querySelectorAll(".thumb")) {
      const n = Number(tile.dataset.thumb);
      tile.classList.toggle("picked", picks.has(n));
      tile.title = trn("Ctrl 클릭으로 여러 쪽 선택");
    }
    reset.hidden = !picks.size;
    start.lastChild.textContent = picks.size ? trn("선택한 {0}쪽 편집", picks.size) : trn("페이지 편집");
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
  $("pages-edit").onclick = $("studio-open").onclick = () => studio(ctx, [...picks]);
}
