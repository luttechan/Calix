import { trn } from "./language-ui.js";
import { pageView, canvasFor, dimensions } from "./pdf-source.js";
import { paintMarks } from "./geometry.js";
import { parsePages } from "./ranges.js";
import { $, el, fieldset, label, check, select, input, row, busy, reason } from "./ui.js";

async function printPages(view, pages, include, job) {
  const root = $("print-pages");
  const urls = [];
  function cleanup() {
    for (const url of urls) URL.revokeObjectURL(url);
    root.replaceChildren();
  }
  cleanup();
  try {
    for (const [idx, n] of pages.entries()) {
      job.signal.throwIfAborted();
      job.update(trn("인쇄 준비   {0} / {1}", idx + 1, pages.length));
      const page = await view.pdf.getPage(n);
      dimensions(page);
      const vp = pageView(page, 2, view.turn);
      const opts = canvasFor(vp, 3200000, 1);
      const task = page.render({ ...opts, intent: "print" });
      const stop = () => task.cancel();
      job.signal.addEventListener("abort", stop, { once: true });
      try {
        await task.promise;
      } finally {
        job.signal.removeEventListener("abort", stop);
      }
      const marks = include ? view.shelf.marks.filter((m) => m.page === n && m.from >= 0) : [];
      if (marks.length) paintMarks(opts, marks);
      // Keep compressed sheets outside the visible tile cache, one raster at a time.
      const blob = await new Promise((r) => opts.canvas.toBlob(r, "image/jpeg", 0.95));
      opts.canvas.width = opts.canvas.height = 0;
      if (!view.tiles.has(n)) page.cleanup?.();
      if (!blob) throw Error(trn("인쇄할 이미지를 만들 수 없습니다."));
      const box = el("div");
      box.dataset.printPage = n;
      const img = new Image();
      img.alt = trn("{0}쪽", n);
      img.src = URL.createObjectURL(blob);
      urls.push(img.src);
      box.append(img);
      const notes = marks.filter((m) => m.note);
      if (notes.length) {
        const list = el("ol", "print-notes");
        for (const m of notes) list.append(el("li", "", m.text.slice(0, 38) + "  —  " + m.note));
        box.append(list);
      }
      root.append(box);
      if (pages.length <= 12) await img.decode();
    }
    job.signal.throwIfAborted();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  } catch (e) {
    cleanup();
    if (!job.signal.aborted) throw e;
  }
}

export async function printDialog(ctx) {
  const { view, dialog, hint } = ctx;
  const section = fieldset();
  const mode = select(
    [
      ["all", trn("전체 ({0}쪽)", view.length)],
      ["current", trn("현재 쪽 ({0}쪽)", view.current)],
      ["range", trn("범위 지정")],
    ],
    view.length > 100 ? "current" : "all",
  );
  mode.id = "print-mode";
  const span = input(trn("예시  1, 4-7, 12"));
  span.id = "print-range";
  span.ariaLabel = trn("인쇄 범위");
  const withMarks = check(trn("Calix 주석 포함"));
  withMarks.firstChild.id = "print-marks";
  const summary = el("div", "notice");
  section.append(label(trn("인쇄할 쪽"), mode), span, withMarks, summary);
  let pages = [];
  function update() {
    span.hidden = mode.value !== "range";
    try {
      pages =
        mode.value === "all"
          ? Array.from({ length: view.length }, (_, i) => i + 1)
          : mode.value === "current"
            ? [view.current]
            : parsePages(span.value, view.length);
      summary.textContent = trn("{0}쪽 인쇄", pages.length.toLocaleString());
      $("accept").disabled = false;
    } catch (e) {
      pages = [];
      summary.textContent = reason(e);
      $("accept").disabled = true;
    }
  }
  mode.onchange = () => {
    update();
    if (!span.hidden) span.focus();
  };
  span.oninput = update;
  update();
  const ok = await dialog(trn("인쇄"), section, trn("인쇄"));
  $("accept").disabled = false;
  if (!ok || !pages.length) return;
  const job = busy(trn("인쇄 준비"));
  try {
    await printPages(view, pages, withMarks.firstChild.checked, job);
  } catch (e) {
    hint(reason(e, trn("인쇄할 문서를 준비하지 못했습니다.")));
  } finally {
    job.finish();
  }
}
