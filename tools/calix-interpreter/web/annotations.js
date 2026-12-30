import { trn } from "./language-ui.js";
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
      hint(trn("표시 삭제 완료 (Ctrl+Z로 실행 취소)"));
    }
  }
  async function undo() {
    if (!removed.length) return;
    if (await edit(removed.map((mark) => ({ mark, add: true })))) {
      remembered([]);
      hint(trn("표시 복원 완료"));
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
      const b = glyph("check", [trn("노랑"), trn("민트"), trn("파랑"), trn("분홍"), trn("보라")][index], () => {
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
    note.placeholder = trn("이 구절에 남길 메모");
    note.value = first.note || "";
    const kind = select(
      [
        ["highlight", trn("형광펜")],
        ["underline", trn("밑줄")],
        ["note", trn("메모")],
      ],
      first.kind,
    );
    const example = el("blockquote", "", marks.map((m) => m.text || "").join("\n"));
    form.append(example, label(trn("표시 방식"), kind), colors, label(trn("메모"), note));
    queueMicrotask(() => note.focus());
    if (!(await dialog(isNew ? trn("메모 남기기") : trn("주석 편집"), form, trn("저장")))) return;
    const entries = marks.map((mark) => ({
      mark: { ...mark, color, note: note.value.trim(), kind: kind.value },
      add: true,
    }));
    if (await edit(entries)) window.getSelection().removeAllRanges();
  }
  async function mark(kind, s) {
    if (!s) {
      hint(trn("표시할 구절을 선택하세요."));
      return;
    }
    if (!view.shelf.initialized) {
      hint(trn("문서 확인 후 표시 가능"));
      return;
    }
    if (s.spans.some((m) => m.to - m.from > 16384 || m.rects?.length > 2000)) {
      hint(trn("표시할 범위를 줄이세요."));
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
      hint(kind === "underline" ? trn("밑줄 표시") : trn("형광펜 표시"));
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
      root.append(el("p", "empty", trn("저장된 표시 없음")));
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const m of marks) {
      const item = el("div", "annotation");
      item.style.setProperty("--mark", m.kind === "bookmark" ? "var(--accent)" : m.color);
      const jump = button("", () => view.locate(m), "annotation-main");
      const name = { highlight: trn("형광펜"), underline: trn("밑줄"), note: trn("메모"), bookmark: trn("책갈피") }[
        m.kind
      ];
      jump.append(el("b", "", (view.label?.(m.page, m.from) || trn("{0}쪽", m.page)) + "   " + name));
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
      if (m.from >= 0) ops.append(glyph("pencil", trn("주석 편집"), () => editor([m], false)));
      ops.append(glyph("trash", trn("표시 삭제"), () => erase([m])));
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
