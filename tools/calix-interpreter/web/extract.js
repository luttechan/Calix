import { trn } from "./language-ui.js";
import { $, button, define, el, fieldset, glyph, input, label, reason, row, select } from "./ui.js";
import { canvasBytes, raster, saveNew, stem, textData } from "./files.js";
import { parsePages } from "./ranges.js";
import { pageText } from "./passage.js";
const clamp = (x) => Math.max(0, Math.min(x, 1));

function cropper(canvas, box, readout) {
  const layer = el("div", "crop-selection");
  let start = [0, 0],
    end = [1, 1],
    handle;
  const limits = () => [
    Math.min(start[0], end[0]),
    Math.min(start[1], end[1]),
    Math.max(start[0], end[0]),
    Math.max(start[1], end[1]),
  ];
  const pos = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [
      clamp((e.clientX - rect.left) / rect.width),
      clamp((e.clientY - rect.top) / rect.height),
    ];
  };
  function bounds() {
    const [x, y, u, v] = limits();
    const w = canvas.width,
      h = canvas.height;
    return [
      Math.floor(w * x),
      Math.floor(h * y),
      Math.ceil(u * w) - Math.floor(w * x),
      Math.ceil(v * h) - Math.floor(h * y),
    ];
  }
  function draw() {
    const [x, y, r, b] = limits();
    Object.assign(layer.style, {
      left: x * 100 + "%",
      top: y * 100 + "%",
      width: (r - x) * 100 + "%",
      height: (b - y) * 100 + "%",
    });
    const [, , w, h] = bounds();
    readout.textContent = w + " × " + h + " px";
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    handle = e.pointerId;
    start = end = pos(e);
    draw();
  };
  canvas.onpointermove = (e) => {
    if (handle === e.pointerId) {
      end = pos(e);
      draw();
    }
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    if (e.pointerId === handle) {
      handle = null;
      end = pos(e);
      draw();
    }
  };
  box.replaceChildren(canvas, layer);
  draw();
  return async () => {
    const [x, y, w, h] = bounds();
    if (w < 2 || h < 2) throw Error(trn("드래그해 영역을 지정하세요."));
    const copy = el("canvas");
    copy.width = w;
    copy.height = h;
    copy.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, w, h);
    return canvasBytes(copy);
  };
}

export async function exportText(ctx, s) {
  if (!s) return;
  try {
    const name = await saveNew(trn("{0}-발췌.txt", stem(ctx.info.name)), textData(s.text));
    if (name) ctx.hint(trn("{0} 저장 완료", name));
  } catch (e) {
    ctx.hint(reason(e, trn("텍스트를 저장하지 못했습니다.")));
  }
}
export async function extraction(ctx) {
  if ($("extract-modal")) return;
  const { view, info } = ctx;
  const page = view.current,
    onlyText = !!view.flow;
  const base = stem(info.name);
  const box = define(el("dialog"), "extract-modal");
  const options = [["text", trn("본문 텍스트  TXT")]];
  if (!onlyText) options.push(["original", trn("원본 이미지 추출")], ["area", trn("영역 캡처  PNG")]);
  const mode = define(select(options), "extract-mode");
  const range = define(input("1, 3-5", String(page)), "extract-range");
  const pages = label(onlyText ? trn("장 범위") : trn("쪽 범위"), range);
  const message = el("p", "notice"),
    crop = el("div", "crop-box");
  const dimensions = el("span", "notice"),
    help = el("p", "notice");
  const body = fieldset(),
    closer = glyph("x", trn("닫기"), () => box.close());
  const header = row(el("h2", "", trn("내보내기")), closer);
  const run = define(button(trn("저장"), write, "primary", "folder"), "extract-write");
  const cancel = button(trn("취소"), () => (task ? task.abort() : box.close()), "quiet");
  const choice = el("div", "fields");
  body.append(
    header,
    label(trn("내보낼 내용"), mode),
    pages,
    help,
    choice,
    crop,
    dimensions,
    message,
    row(cancel, run),
  );
  box.append(body);
  document.body.append(box);
  let task = null,
    readCrop;
  function lock(value) {
    closer.disabled = run.disabled = mode.disabled = range.disabled = choice.inert = value;
    cancel.textContent = value ? trn("중단") : trn("취소");
    if (!value) task = null;
  }
  async function show() {
    const name = mode.value;
    readCrop = null;
    crop.replaceChildren();
    choice.replaceChildren();
    dimensions.textContent = message.textContent = "";
    pages.hidden = name === "area";
    crop.hidden = name !== "area";
    if (name === "text") {
      help.textContent = trn("문자 인식 결과와 교정문 포함");
      return;
    }
    if (name === "original") {
      help.textContent = trn("PDF 원본 이미지 추출 (여러 장은 ZIP으로 저장)");
      const list = button(
        trn("이미지 목록 확인"),
        async () => {
          try {
            const entries = await resources();
            const checks = entries.map((asset) => {
              const c = input("", "", "checkbox");
              c.checked = true;
              c.asset = asset;
              const tag = el("label", "check");
              tag.append(c, asset.label + "   " + asset.image.type);
              return tag;
            });
            const grid = el("div", "asset-select");
            const all = button(
              trn("전체 해제"),
              () => {
                const on = all.textContent === trn("전체 선택");
                for (const elem of grid.querySelectorAll("input")) elem.checked = on;
                all.textContent = on ? trn("전체 해제") : trn("전체 선택");
              },
              "quiet",
            );
            grid.append(...checks);
            choice.replaceChildren(row(el("strong", "", trn("{0}개", entries.length)), all), grid);
            message.textContent = "";
          } catch (e) {
            message.textContent = task?.signal.aborted ? trn("작업 중단") : reason(e);
          } finally {
            lock(false);
          }
        },
        "quiet",
      );
      choice.append(list);
      return;
    }
    help.textContent = trn("{0}드래그로 영역 지정 (기본값은 쪽 전체)", page);
    task = new AbortController();
    lock(true);
    try {
      const { canvas } = await raster(view.pdf, page, view.turn, 2.6, 12000000, task.signal);
      readCrop = cropper(canvas, crop, dimensions);
    } catch (e) {
      message.textContent = reason(e, trn("화면을 준비하지 못했습니다."));
    } finally {
      lock(false);
      if (!readCrop) run.disabled = true;
    }
  }
  async function resources() {
    task ||= new AbortController();
    lock(true);
    const { originalImages } = await import("./composition.js");
    const indices = parsePages(range.value, view.length);
    const source = { pdf: view.pdf };
    const list = [];
    for (const n of indices) {
      task.signal.throwIfAborted();
      message.textContent = trn("{0}쪽 이미지 확인 중", n);
      const imgs = await originalImages({ source, n });
      for (const [index, image] of imgs.entries()) {
        list.push({
          name: "p" + String(n).padStart(4, "0") + "-" + (index + 1) + "." + image.ext,
          label: trn("{0}쪽 {1}번   {2} × {3}", n, index + 1, image.width, image.height),
          image,
        });
        if (list.length > 1000) throw Error(trn("이미지 1,000개 초과. 범위를 나누세요."));
      }
    }
    if (!list.length)
      throw Error(trn("추출할 이미지가 없습니다. 도표나 벡터 그림은 영역 캡처로 저장하세요."));
    return list;
  }
  async function write() {
    if (task) return;
    task = new AbortController();
    lock(true);
    try {
      let suffix, data;
      if (mode.value === "text") {
        const pieces = [],
          indices = parsePages(range.value, view.length);
        let len = 0;
        for (const n of indices) {
          task.signal.throwIfAborted();
          message.textContent = n + " / " + view.length;
          const value = await pageText(view, n);
          len += value.length;
          if (len > 25000000) throw Error(trn("텍스트가 깁니다. 범위를 나누세요."));
          if (value) pieces.push(value);
        }
        if (!pieces.length) throw Error(trn("본문이 없습니다. 스캔 자료는 문자 인식 후 저장하세요."));
        data = textData(pieces.join("\n\n"));
        suffix = trn("본문.txt");
      } else if (mode.value === "area") {
        data = await readCrop();
        suffix = trn("p{0}-캡처.png", page);
      } else {
        const entries = choice.querySelector(".asset-select")
          ? [...choice.querySelectorAll("input:checked")].map((i) => i.asset)
          : await resources();
        if (!entries.length) throw Error(trn("이미지를 선택하세요."));
        const files = {};
        let total = 0;
        for (const [i, asset] of entries.entries()) {
          message.textContent = trn("이미지 추출 중  {0} / {1}", i + 1, entries.length);
          task.signal.throwIfAborted();
          const bytes = await asset.image.data();
          total += bytes.length;
          if (total > 220 * 1024 * 1024) throw Error(trn("이미지가 많습니다. 범위를 나누세요."));
          files[asset.name] = bytes;
        }
        if (entries.length === 1) {
          suffix = entries[0].name;
          data = files[suffix];
        } else {
          suffix = trn("이미지.zip");
          data = (await import("./fflate.js")).zipSync(files, { level: 0 });
        }
      }
      task.signal.throwIfAborted();
      const name = await saveNew(base + "-" + suffix, data, task.signal);
      if (name) {
        ctx.hint(trn("{0} 저장 완료", name));
        box.close();
      } else message.textContent = trn("저장 취소");
    } catch (e) {
      message.textContent = task?.signal.aborted
        ? trn("작업 중단")
        : reason(e, trn("내용을 저장하지 못했습니다."));
    } finally {
      lock(false);
    }
  }
  mode.onchange = show;
  range.oninput = () => {
    if (mode.value === "original" && choice.querySelector(".asset-select")) void show();
  };
  box.oncancel = (e) => {
    if (task) {
      task.abort();
      e.preventDefault();
    }
  };
  box.onclose = () => box.remove();
  box.showModal();
  await show();
}
