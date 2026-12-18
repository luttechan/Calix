import { $, el, fieldset, button, glyph, label, row, select, reason } from "./ui.js";
import { PALETTE } from "./shelf.js";

export function annotations(ctx) {
  const { view, dialog, hint, changed } = ctx;
  let removed = [];
  const restoreButton = $("undo");
  const remembered = (marks) => {
    removed = marks;
    restoreButton.hidden = !marks.length;
  };
  const edit = async (changes) => {
    try {
      await view.shelf.editMany(changes);
      changed();
      return true;
    } catch (e) {
      hint(reason(e));
      return false;
    }
  };
  async function erase(marks) {
    if (await edit(marks.map((mark) => ({ mark, add: false })))) {
      remembered(marks);
      hint("표시를 삭제했습니다.  Ctrl Z로 실행 취소");
    }
  }
  async function undo() {
    if (!removed.length) return;
    if (await edit(removed.map((mark) => ({ mark, add: true })))) {
      remembered([]);
      hint("표시를 복원했습니다.");
    }
  }
  restoreButton.onclick = undo;
  async function editor(marks, isNew) {
    const first = marks[0];
    const form = fieldset(),
      colors = row(),
      note = el("textarea");
    colors.classList.add("swatches");
    let color = first.color || PALETTE[0];
    for (const [index, token] of PALETTE.entries()) {
      const b = glyph("check", ["노랑", "민트", "파랑", "분홍", "보라"][index], () => {
        color = token;
        for (const opt of colors.children) opt.setAttribute("aria-pressed", opt === b);
      });
      b.type = "button";
      b.style.background = token;
      b.setAttribute("aria-pressed", color === token);
      colors.append(b);
    }
    note.id = "note-body";
    note.maxLength = 8000;
    note.placeholder = "이 구절에 남길 메모";
    note.value = first.note || "";
    const kind = select(
      [
        ["highlight", "형광펜"],
        ["underline", "밑줄"],
        ["note", "메모"],
      ],
      first.kind,
    );
    const example = el("blockquote", "", marks.map((m) => m.text || "").join("\n"));
    form.append(example, label("표시 방식", kind), colors, label("메모", note));
    queueMicrotask(() => note.focus());
    if (!(await dialog(isNew ? "메모 남기기" : "주석 편집", form, "저장"))) return;
    const entries = marks.map((mark) => ({
      mark: { ...mark, color, note: note.value.trim(), kind: kind.value },
      add: true,
    }));
    if (await edit(entries)) window.getSelection().removeAllRanges();
  }
  async function mark(kind, s) {
    if (!s) {
      hint("표시할 구절을 먼저 선택하세요.");
      return;
    }
    if (!view.shelf.initialized) {
      hint("문서 확인이 끝나면 표시할 수 있습니다.");
      return;
    }
    if (s.spans.some((m) => m.to - m.from > 16384 || m.rects?.length > 2000)) {
      hint("표시할 범위를 줄여 주세요.");
      return;
    }
    const old = s.spans.map((span) =>
      view.shelf.marks.find(
        (m) => m.page === span.page && m.from === span.from && m.to === span.to && m.kind === kind,
      ),
    );
    if (kind !== "note" && old.every(Boolean)) {
      await erase(old);
      window.getSelection().removeAllRanges();
      return;
    }
    const marks = s.spans.map(
      (m, index) =>
        old[index] || {
          ...m,
          id: crypto.randomUUID(),
          kind,
          color: kind === "underline" ? PALETTE[2] : PALETTE[0],
        },
    );
    if (kind === "note") return editor(marks, true);
    if (await edit(marks.map((mark) => ({ mark, add: true })))) {
      window.getSelection().removeAllRanges();
      hint(kind === "underline" ? "밑줄 표시" : "형광펜 표시");
    }
  }
  const lazy = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      lazy.unobserve(target);
      const m = target.entry;
      view
        .raw(m.page)
        .then((text) => {
          if (target.isConnected) target.textContent = text.slice(m.from, m.to);
        })
        .catch(() => {});
    }
  });
  function list() {
    const marks = view.shelf.marks,
      root = $("marks");
    lazy.disconnect();
    root.replaceChildren();
    $("mark-count").textContent = marks.length.toLocaleString();
    if (!marks.length) {
      root.append(el("p", "empty", "아직 남긴 표시가 없습니다."));
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const m of marks) {
      const item = el("div", "annotation");
      item.style.setProperty("--mark", m.kind === "bookmark" ? "var(--accent)" : m.color);
      const jump = button("", () => view.locate(m), "annotation-main");
      const name = { highlight: "형광펜", underline: "밑줄", note: "메모", bookmark: "책갈피" }[
        m.kind
      ];
      jump.append(el("b", "", (view.label?.(m.page, m.from) || m.page + "쪽") + "   " + name));
      if (m.from >= 0) {
        const quote = el("span", "", m.text || "…");
        quote.title = m.text;
        jump.append(quote);
        if (!m.text) {
          quote.entry = m;
          lazy.observe(quote);
        }
      }
      if (m.note) jump.append(el("small", "", m.note));
      const ops = el("div", "mark-actions");
      if (m.from >= 0) ops.append(glyph("pencil", "주석 편집", () => editor([m], false)));
      ops.append(glyph("trash", "표시 삭제", () => erase([m])));
      item.append(jump, ops);
      fragment.append(item);
    }
    root.append(fragment);
  }
  return {
    mark,
    erase,
    undo,
    list,
    forget: () => remembered([]),
    dispose: () => lazy.disconnect(),
  };
}
