import { trn } from "./language-ui.js";
import { button, define, el, glyph, input, label, reason, select } from "./ui.js";
import { raster } from "./files.js";
import { editHistory } from "./page-order.js";
import {
  drawMarks,
  hitTest,
  inFrame,
  translate,
  fitTextMark,
  showCrop,
  bounds,
} from "./page-ink.js";

export function askDiscard(message, onDiscard) {
  if (document.querySelector("#discard-edits[open]")) return Promise.resolve(false);
  const dialog = define(el("dialog"), "discard-edits");
  dialog.ariaLabel = trn("편집 취소");
  const body = el("div", "replace-content");
  const stay = button(trn("계속 편집"), () => dialog.close());
  const leave = button(trn("버리기"), () => dialog.close("discard"), "primary");
  const actions = el("div", "row");
  actions.append(stay, leave);
  body.append(el("strong", "", message), actions);
  dialog.append(body);
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.onclose = () => {
      dialog.remove();
      const discard = dialog.returnValue === "discard";
      if (discard) onDiscard?.();
      resolve(discard);
    };
    dialog.showModal();
    stay.focus();
  });
}

export function editPage(item, ordinal, apply) {
  const dialog = define(el("dialog"), "page-editor");
  dialog.ariaLabel = trn("페이지 수정");
  const title = el("strong", "", trn("{0}쪽 수정", ordinal));
  const head = el("div", "edit-page-head");
  const tools = el("div", "edit-page-tools");
  const area = el("div", "edit-area");
  const paper = el("div", "edit-paper");
  const ink = define(el("canvas"), "edit-canvas");
  ink.tabIndex = 0;
  ink.ariaLabel = trn("편집 영역");
  const footer = el("div", "edit-page-foot");
  const status = define(el("span", "notice", trn("미리보기 준비 중")), "edit-status");
  status.role = "status";
  const controller = new AbortController();
  const history = editHistory();
  const text = define(input(trn("입력할 문구")), "ink-text");
  text.maxLength = 240;
  text.ariaLabel = trn("추가할 문구");
  const size = define(select([]), "ink-size");
  const color = define(input("", "#24345f", "color"), "ink-color");
  const textTools = el("div", "edit-properties");
  const zoom = define(
    select([
      ["fit", trn("한 쪽 맞춤")],
      ["width", trn("너비 맞춤")],
      ["150", "150%"],
      ["200", "200%"],
    ]),
    "edit-zoom",
  );
  zoom.ariaLabel = trn("수정 화면 배율");
  let draft = "", draftTool = "text";
  function hasChanges() {
    const mark = marks[active];
    return (
      marks !== initial ||
      !!gesture?.next ||
      !!draft.trim() ||
      (mark?.kind === "text" && text.value !== mark.text)
    );
  }
  function cancelEdit() {
    if (hasChanges()) {
      askDiscard(trn("이 쪽의 수정 내용을 버릴까요?"), () => dialog.close());
    } else dialog.close();
  }
  const cancel = button(trn("취소"), cancelEdit, "quiet");
  const ok = define(
    button(
      trn("수정 적용"),
      () => {
        if (gesture || !finishText()) return;
        if (marks !== initial) apply(marks);
        dialog.close();
      },
      "primary",
      "check",
    ),
    "apply-page",
  );
  const initial = item.ink || [];
  let marks = initial,
    active = -1,
    mode = "",
    gesture = null,
    base;
  let ready = false;
  const modes = [
    ["select", trn("선택"), trn("표시를 끌어 옮기거나 Delete로 지웁니다.")],
    ["text", trn("텍스트"), trn("문구를 입력하고 넣을 위치를 클릭하세요.")],
    ["correct", trn("문구 교정"), trn("새 문구를 입력하고 흰색으로 가릴 영역을 드래그하세요. 원문은 계속 검색됩니다.")],
    ["pen", trn("펜"), trn("자유롭게 필기하세요.")],
    ["highlight", trn("형광펜"), trn("드래그한 영역을 강조합니다.")],
    ["box", trn("사각형"), trn("드래그해 테두리를 그립니다.")],
    ["crop", trn("자르기"), trn("남길 영역을 드래그하세요. 바깥 내용은 파일에서 삭제되지 않습니다.")],
  ];
  const colors = { correct: "#192236", text: "#24345f", pen: "#e2494c", highlight: "#ffcb13", box: "#2561d9" };
  const sizes = { correct: 13, text: 16, pen: 2, box: 2, highlight: 1 };
  const buttons = modes.map(([key, name]) =>
    define(
      button(
        name,
        () => {
          if (active < 0 || updateMark()) changeTool(key);
          else text.focus();
        },
        "quiet",
      ),
      "ink-" + key + "-tool",
    ),
  );
  const undo = define(
    glyph("useturn", trn("수정 실행 취소"), () => restore(false)),
    "ink-undo",
  );
  const redo = define(
    glyph("useturn", trn("수정 다시 실행"), () => restore(true)),
    "ink-redo",
  );
  const erase = define(
    glyph("trash", trn("선택 표시 삭제"), () => {
      if (active >= 0) {
        add(marks.filter((_, i) => i !== active));
        changeTool("select");
      }
    }),
    "ink-remove",
  );
  function draw(list = marks) {
    ink.getContext("2d").clearRect(0, 0, ink.width, ink.height);
    drawMarks(ink, list, item.angle, active);
    showCrop(ink, list, item.angle, list[active]);
    undo.disabled = !history.canUndo;
    redo.disabled = !history.canRedo;
    erase.disabled = active < 0;
    ok.disabled = !ready;
  }
  function add(next, index = -1) {
    history.record(marks, active < 0 ? [] : [active]);
    marks = next;
    active = index;
    draw();
  }
  function restore(forward) {
    const previous = history.travel(forward, marks, active < 0 ? [] : [active]);
    if (!previous) return;
    marks = previous.items;
    changeTool("select", [...previous.selected][0] ?? -1);
  }
  const sizeLabel = label(trn("크기"), size),
    colorLabel = label(trn("색상"), color);
  function changeTool(key, index = -1) {
    active = index;
    mode = key;
    ink.dataset.tool = key;
    const mark = marks[index];
    const kind = mark?.kind || key;
    const typing = kind === "text" || kind === "correct";
    for (const [i, b] of buttons.entries())
      b.setAttribute("aria-pressed", String(key === modes[i][0]));
    if (kind !== "select" && kind !== "crop") {
      color.value = mark?.color || colors[kind];
      size.replaceChildren();
      const list = typing ? [9, 11, 13, 16, 20, 24, 28, 36, 48] : [1, 2, 3, 4, 6, 9, 12];
      for (const n of list) size.add(new Option(String(n), String(n)));
      size.value = String(mark?.size ?? sizes[kind]);
    }
    sizeLabel.hidden = ["select", "highlight", "crop"].includes(kind);
    colorLabel.hidden = kind === "select" || kind === "crop";
    textTools.classList.toggle("inactive", kind === "select" || kind === "crop");
    text.hidden = !typing;
    text.value = mark?.text ?? (typing ? draft : "");
    status.textContent =
      kind === "crop" && index >= 0
        ? trn("테두리를 끌어 이동하고 Delete로 자르기를 해제합니다.")
        : modes.find(([k]) => k === key)[2];
    if (typing && index < 0) text.focus();
    if (mark?.correction) status.textContent = trn("가려진 원본 텍스트도 검색됩니다.");
    draw();
  }
  function fit(m) {
    if (m.correction) return m;
    const flipped = (item.angle - m.angle) % 180 !== 0;
    return fitTextMark(m, flipped ? ink.height : ink.width, flipped ? ink.width : ink.height);
  }
  function updateMark() {
    if (active < 0) {
      if (mode !== "select") {
        colors[mode] = color.value;
        sizes[mode] = Number(size.value);
      }
      return true;
    }
    const last = marks[active];
    if (last.kind === "crop") return true;
    let next = { ...last, size: Number(size.value), color: color.value };
    if (last.kind === "text") {
      if (!text.value.trim()) {
        status.textContent = trn("문구를 입력하세요.");
        return false;
      }
      next.text = text.value;
      try {
        next = fit(next);
      } catch (e) {
        status.textContent = reason(e);
        return false;
      }
    }
    if (last.size !== next.size || last.text !== next.text || last.color !== next.color)
      add(
        marks.map((m, i) => (i === active ? next : m)),
        active,
      );
    return true;
  }
  function finishText() {
    if (active >= 0 && !updateMark()) return false;
    if (draft.trim()) {
      changeTool(draftTool);
      status.textContent = trn("문구를 넣을 위치를 클릭하거나 입력란을 비우세요.");
      return false;
    }
    return true;
  }
  text.oninput = () => {
    if (mode === "text" || mode === "correct") { draft = text.value; draftTool = mode; }
  };
  color.onchange = size.onchange = text.onchange = updateMark;
  text.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      if (active >= 0 && !updateMark()) return;
      ink.focus();
    }
  };
  const point = (e) => {
    const r = ink.getBoundingClientRect();
    const clamp = (n) => Math.max(0, Math.min(n, 1));
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  };
  ink.onpointerdown = (e) => {
    if (gesture || e.button !== 0 || !e.isPrimary || !ready) return;
    if (active >= 0 && !updateMark()) {
      text.focus();
      return;
    }
    ink.focus({ preventScroll: true });
    const start = point(e);
    const m = {
      kind: mode,
      points: [start],
      color: color.value,
      size: Number(size.value),
      angle: item.angle,
    };
    if (mode === "crop") m.size = 1;
    if (mode === "text") {
      if (!text.value.trim()) {
        text.focus();
        status.textContent = trn("문구를 입력하세요.");
        return;
      }
      try {
        add([...marks, fit({ ...m, text: text.value })]);
        draft = "";
        changeTool("select", marks.length - 1);
      } catch (err) {
        status.textContent = reason(err);
      }
      return;
    }
    if (mode === "correct" && !text.value.trim()) {
      text.focus();
      status.textContent = trn("교정할 문구를 입력하세요.");
      return;
    }
    if (mode === "select") {
      const found = hitTest(marks, start, item.angle);
      changeTool("select", found);
      if (found < 0) return;
    }
    ink.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, start, mark: m };
  };
  ink.onpointermove = (e) => {
    if (gesture?.id !== e.pointerId) return;
    const p = point(e);
    if (mode === "select") {
      const m = marks[active];
      const rot = item.angle - m.angle;
      const [x, y] = inFrame(p, rot),
        [x0, y0] = inFrame(gesture.start, rot);
      gesture.next = marks.map((it, i) => (i === active ? translate(m, x - x0, y - y0) : it));
    } else {
      const m = gesture.mark;
      if (mode === "pen") {
        if (m.points.length < 12000) m.points.push(p);
      } else m.points[1] = p;
      gesture.next =
        mode === "crop" ? [...marks.filter((mark) => mark.kind !== "crop"), m] : [...marks, m];
    }
    draw(gesture.next);
  };
  ink.onpointerup = (e) => {
    if (gesture?.id !== e.pointerId) return;
    const { next, mark } = gesture;
    gesture = null;
    if (mark.kind === "correct") {
      const [left, top, right, bottom] = bounds(mark);
      if (!next || right-left < .008 || bottom-top < .005) {
        status.textContent = trn("교정 영역을 더 크게 지정하세요.");
        draw();
        return;
      }
      const correction = {
        ...mark, points: [[left, top]], width:right-left, height:bottom-top,
        text:text.value, kind:"text", correction:true,
      };
      draft="";
      add([...marks, correction]);
      changeTool("select", marks.length-1);
    } else if (next && mark.kind === "crop") {
      const [l, t, r, b] = bounds(mark);
      if (r - l < 0.04 || b - t < 0.04) {
        status.textContent = trn("남길 영역이 너무 작습니다.");
        draw();
        return;
      }
      add(next, next.length - 1);
      changeTool("select", next.length - 1);
    } else if (next) add(next, active);
    else if (mode === "pen") add([...marks, mark]);
  };
  ink.onpointercancel = ink.onlostpointercapture = (e) => {
    if (gesture?.id === e.pointerId) {
      gesture = null;
      draw();
    }
  };
  function resize() {
    if (!ready) return;
    const width = Math.max(1, area.clientWidth - 32);
    const fit = Math.min(width, (Math.max(1, area.clientHeight - 32) * ink.width) / ink.height);
    paper.style.width =
      (zoom.value === "fit"
        ? fit
        : zoom.value === "width"
          ? width
          : (fit * Number(zoom.value)) / 100) + "px";
  }
  zoom.onchange = resize;
  const observer = new ResizeObserver(resize);
  observer.observe(area);
  dialog.onkeydown = (e) => {
    if (gesture || !ready || e.isComposing || e.target.matches("input,select,textarea")) return;
    const ctrl = e.ctrlKey || e.metaKey,
      key = e.key.toLowerCase();
    if (ctrl && (key === "z" || key === "y")) {
      e.preventDefault();
      restore(key === "y" || e.shiftKey);
    } else if (key === "delete" && active >= 0) {
      e.preventDefault();
      erase.click();
    } else if (active >= 0 && key.startsWith("arrow")) {
      e.preventDefault();
      const step = e.shiftKey ? 0.02 : 0.002;
      const d = {
        arrowleft: [-step, 0],
        arrowright: [step, 0],
        arrowup: [0, -step],
        arrowdown: [0, step],
      }[key];
      if (!d) return;
      const rot = item.angle - marks[active].angle;
      const [x, y] = inFrame(d, rot),
        [x0, y0] = inFrame([0, 0], rot);
      add(
        marks.map((it, i) => (i === active ? translate(it, x - x0, y - y0) : it)),
        active,
      );
    }
  };
  dialog.oncancel = (e) => {
    e.preventDefault();
    cancelEdit();
  };
  head.append(title, zoom, glyph("x", trn("수정 닫기"), cancelEdit));
  tools.append(...buttons, el("span", "divider"), undo, redo, erase);
  tools.inert = true;
  textTools.append(text, sizeLabel, colorLabel);
  textTools.classList.add("inactive");
  textTools.append(el("span", "notice", trn("추가한 글자와 필기는 사본에 고정됩니다.")));
  footer.append(status, cancel, ok);
  ok.disabled = true;
  area.append(paper);
  dialog.append(head, tools, textTools, area, footer);
  document.body.append(dialog);
  dialog.onclose = () => {
    controller.abort();
    observer.disconnect();
    dialog.remove();
    ink.width = ink.height = 0;
    if (base) base.width = base.height = 0;
  };
  dialog.showModal();
  raster(item.source.pdf, item.n, item.angle, 2.4, 4800000, controller.signal)
    .then(({ canvas, page }) => {
      if (!dialog.open) return;
      if (!item.source.view?.tiles.has(item.n)) page.cleanup();
      base = canvas;
      ink.width = base.width;
      ink.height = base.height;
      paper.append(base, ink);
      ready = true;
      tools.inert = false;
      changeTool("select");
      resize();
    })
    .catch((e) => {
      if (dialog.open) status.textContent = reason(e, trn("미리보기를 불러오지 못했습니다."));
    });
  return () => dialog.open && hasChanges();
}
