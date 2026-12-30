import { trn } from "./language-ui.js";
import {
  $,
  button,
  define,
  el,
  fieldset,
  input,
  invoke,
  label,
  row,
  select,
  reason,
  glyph,
} from "./ui.js";
import { parsePages } from "./ranges.js";
import { modelName, rememberModel } from "./translation.js";
import { cite } from "./passage.js";
import { groupsOf, sourceSentences, studyBody, studyLocally, verifyAnswers } from "./evidence.js";
import { syntax, tokensFor } from "./syntax.js";
import { diagramPreview, openTree } from "./tree.js";

const compact = (s) => s.replace(/\s+/gu, " ").trim();
const signature = (s) => s?.spans?.map((r) => [r.page, r.from, r.to].join("/")).join(":");
const cancelled = () => new DOMException("Canceled", "AbortError");
const yieldUI = () => new Promise((r) => setTimeout(r, 0));
const labels = { syntax: trn("통사 분석"), summary: trn("요약"), quiz: trn("예상 문제") };

export function analysis(ctx) {
  const { info, view, desk, dialog, hint } = ctx;
  let ui,
    selection = null,
    running;
  const stop = () => {
    if (!running) return;
    const task = running;
    running = null;
    if (task.ticket) void invoke("cancel_language", { ticket: task.ticket }).catch(() => {});
    if (ui) {
      ui.lock(false);
      ui.status.textContent = trn("분석 중단");
    }
  };
  ctx.closeAnalysis = stop;
  ctx.choosePassage = (s) => {
    if (!s || (signature(s) === signature(selection) && selection?.text === s.text)) return;
    selection = s;
    if (ui) {
      ui.scope.options[0].disabled = false;
      if (ui.scope.value === "selection" || desk.current === "analysis") {
        stop();
        ui.clear();
      }
      if (desk.current === "analysis") ui.scope.value = "selection";
      ui.update();
    }
  };
  $("show-syntax").onclick = () => {
    const item = ctx.selection();
    if (!item) return;
    ctx.choosePassage(item);
    desk.show("analysis");
    stop();
    ui.scope.value = "selection";
    ui.kind.value = "syntax";
    ui.method.value = "basic";
    ui.update();
    ui.clear();
    $("copy-tools").hidden = true;
    getSelection()?.removeAllRanges();
    // An explicit click produces a local preview without sending anything.
    void ui.run(true);
  };
  $("analyze-open").onclick = () => {
    ctx.choosePassage(ctx.selection());
    desk.show("analysis");
  };
  desk.add("analysis", trn("분석"), "branch", (pane) => {
    const settings = fieldset();
    const kind = define(select(Object.entries(labels)), "analysis-kind");
    const scope = define(
      select(
        [
          ["selection", trn("선택한 구절")],
          ["current", view.flow ? trn("현재 장") : trn("현재 쪽")],
          ["range", trn("범위 지정")],
          ["all", trn("문서 전체")],
        ],
        selection ? "selection" : "current",
      ),
      "analysis-scope",
    );
    const range = define(input("1, 3-5", String(view.current)), "analysis-pages");
    const selector = label(view.flow ? trn("장 범위") : trn("쪽 범위"), range);
    const quote = el("blockquote", "analysis-input");
    const method = define(
      select([
        ["basic", trn("기본 분석  오프라인")],
        ["model", trn("Ollama  이 PC")],
      ]),
      "analysis-method",
    );
    const model = define(input(trn("설치된 모델 이름"), modelName()), "analysis-model");
    const modelLabel = label(trn("로컬 모델"), model);
    const note = el("p", "notice");
    const status = define(el("p", "notice"), "analysis-status");
    status.role = "status";
    const runButton = define(
      button(trn("분석 시작"), () => run(), "primary", "branch"),
      "analyze",
    );
    const cancel = define(button(trn("중단"), stop, "quiet"), "analysis-stop");
    cancel.hidden = true;
    const result = define(el("div", "analysis-result"), "analysis-result");
    const config = fieldset();
    config.append(
      row(label(trn("작업"), kind), label(trn("대상"), scope)),
      selector,
      quote,
      method,
      modelLabel,
      note,
    );
    settings.append(config, row(runButton, cancel), status, result);
    pane.append(settings);
    const update = () => {
      const ai = method.value === "model",
        job = kind.value;
      selector.hidden = scope.value !== "range";
      scope.options[0].disabled = !selection;
      if (!selection && scope.value === "selection") scope.value = "current";
      quote.hidden = scope.value !== "selection";
      quote.textContent = selection?.text || "";
      modelLabel.hidden = !ai;
      runButton.lastChild.textContent =
        job === "syntax"
          ? trn("수형도 보기")
          : job === "summary"
            ? ai
              ? trn("요약하기")
              : trn("핵심 구절 찾기")
            : trn("문제 만들기");
      note.textContent = ai
        ? trn("지정한 본문만 이 PC의 Ollama로 전송")
        : job === "syntax"
          ? trn("영어, 한국어, 일본어 구문 분석")
          : job === "quiz"
            ? trn("주요 단어로 빈칸 문제 출제")
            : trn("본문에서 핵심 문장을 추립니다.");
    };
    const clear = () => {
      result.replaceChildren();
      status.textContent = "";
    };
    function lock(active) {
      config.inert = active;
      runButton.disabled = active;
      cancel.hidden = !active;
    }
    for (const field of [method, scope, kind, range, model])
      field.oninput = () => {
        stop();
        clear();
        update();
      };
    function origin(excerpt) {
      const name = cite(view, excerpt.page, excerpt.from);
      const block = el("div", "evidence");
      const link = button(
        trn("원문   {0}", name),
        () => {
          if (innerWidth < 960) desk.close();
          view.locate({ ...excerpt, kind: "quote" });
        },
        "evidence-link",
        "file",
      );
      link.dataset.source = String(excerpt.page);
      block.append(link, el("blockquote", "", excerpt.text));
      return block;
    }
    async function generate(task, kind, texts) {
      const ticket = (task.ticket = info.id + "-" + crypto.randomUUID());
      const response = await invoke("analyze_excerpt", {
        ticket,
        request: { model: model.value.trim(), kind, excerpts: texts },
      });
      if (task !== running || info.id !== task.documentId || ticket !== task.ticket) throw cancelled();
      task.ticket = null;
      return response;
    }
    function card({ source, summary, question, answer, explanation }, idx, ai) {
      const block = el("section", "answer-card");
      const title = el(
        "div",
        "answer-index",
        (ai ? trn("AI 생성") : trn("원문 학습")) + "   /   " + String(idx + 1).padStart(2, "0"),
      );
      block.append(title);
      if (question) {
        const solution = el("details", "answer");
        const answerKey = el("strong", "correct", answer);
        solution.append(
          el("summary", "", trn("정답과 해설")),
          answerKey,
          el("p", "reason", explanation),
          origin(source),
        );
        block.append(el("p", "question", question), solution);
      } else {
        if (summary) block.append(el("p", "question", summary));
        block.append(origin(source));
      }
      return block;
    }
    function sentences(rows, ai, expand) {
      let index = 0,
        token = 0;
      const panel = el("section", "sentence-list");
      const count = el("strong");
      const back = glyph("left", trn("이전 문장"), () => show(index - 1)),
        next = glyph("right", trn("다음 문장"), () => show(index + 1));
      const current = el("div", "current-sentence");
      const cache = new Map();
      panel.append(row(back, count, next), current);
      result.append(panel);
      async function show(num) {
        if (num < 0 || num >= rows.length) return;
        stop();
        status.textContent = "";
        const previous = ++token;
        index = num;
        const excerpt = rows[num];
        count.textContent = trn("{0} / {1} 문장", num + 1, rows.length);
        back.disabled = num === 0;
        next.disabled = num === rows.length - 1;
        const evidence = origin(excerpt);
        current.replaceChildren(evidence);
        const task = (running = { documentId: info.id });
        try {
          lock(true);
          let tree = cache.get(num);
          if (!tree) {
            const { tokens } = tokensFor(excerpt.text);
            if (!tokens.length || tokens.length > 128)
              throw Error(trn("한 문장당 128단어 이내로 선택하세요."));
            if (ai) status.textContent = trn("문장 구조를 분석하는 중");
            const response = ai ? await generate(task, "syntax", tokens) : null;
            tree = syntax(excerpt.text, response);
            tree.sentence = excerpt.text;
            cache.set(num, tree);
            if (cache.size > 30) cache.delete(cache.keys().next().value);
          }
          if (previous !== token || running !== task) return;
          const place = cite(view, excerpt.page, excerpt.from);
          const sourceLabel = ai
            ? trn("AI 생성")
            : tree.approximate
              ? trn("기본 분석  구조 확인 필요")
              : trn("기본 분석  추정");
          current.append(el("p", "answer-index", sourceLabel), diagramPreview(ctx, tree, place));
          status.textContent = "";
          if (expand) {
            expand = false;
            openTree(ctx, tree, place);
          }
        } catch (e) {
          if (running === task) {
            status.textContent = reason(e, trn("구조를 분석하지 못했습니다."));
          }
        } finally {
          if (running === task) {
            running = null;
            lock(false);
          }
        }
      }
      return show(0);
    }
    async function run(quick = false) {
      if (!info.id || !view.shelf.initialized) {
        hint(trn("문서 확인 중"));
        return;
      }
      stop();
      clear();
      let ai = !quick && method.value === "model";
      const job = kind.value,
        scopeKey = scope.value,
        selected = selection;
      if (scopeKey === "selection" && !selected) {
        status.textContent = trn("구절을 선택하세요.");
        return;
      }
      if (ai && !model.value.trim()) {
        status.textContent = trn("설치된 모델 이름을 입력하세요.");
        model.focus();
        return;
      }
      const task = (running = { documentId: info.id });
      lock(true);
      try {
        const target =
          scopeKey === "selection"
            ? selected.spans
            : scopeKey === "range"
              ? parsePages(range.value, view.length).map((page) => ({ page }))
              : scopeKey === "all"
                ? Array.from({ length: view.length }, (_, i) => ({ page: i + 1 }))
                : [{ page: view.current }];
        if (ai && target.length === view.length && scopeKey !== "selection") {
          const question =
            trn("문서 전체에서 추출한 본문을 이 PC의 Ollama로 보냅니다. 파일과 경로는 전송하지 않습니다.");
          if (!(await dialog(trn("문서 전체를 분석할까요?"), question, trn("전체 분석"))) || running !== task)
            return;
        }
        if (ai) rememberModel(model.value);
        const chunks = [];
        let size = 0;
        for (const [i, span] of target.entries()) {
          if (running !== task) throw cancelled();
          const n = span.page;
          status.textContent = trn("본문 확인 중  {0} / {1}", i + 1, target.length);
          const content = await view.content(n);
          const entries = sourceSentences(content.items, n, scopeKey === "selection" ? span : null);
          const body =
            !view.flow && scopeKey !== "selection" && job !== "syntax" ? studyBody(entries) : entries;
          for (const e of body) {
            size += e.text.length;
            chunks.push(e);
          }
          if (size > 6000000 || chunks.length > 95000)
            throw Error(trn("분석 분량 초과. 범위를 나누세요."));
          if (i % 10 === 0) await yieldUI();
        }
        if (running !== task) throw cancelled();
        if (!chunks.length)
          throw Error(
            view.flow
              ? trn("이 범위에 본문이 없습니다.")
              : trn("추출할 본문이 없습니다. 스캔본은 문자 인식 후 분석하세요."),
          );
        if (job === "syntax") {
          running = null;
          lock(false);
          await sentences(chunks, ai, quick);
          return;
        }
        let rows = [];
        if (!ai) {
          rows = studyLocally(chunks, job, Math.min(15, Math.max(3, target.length)));
          if (!rows.length) throw Error(trn("조금 더 긴 문장을 선택하세요."));
          for (const [index, entry] of rows.entries()) result.append(card(entry, index, false));
        } else {
          const groups = groupsOf(chunks);
          for (const [i, group] of groups.entries()) {
            if (running !== task) throw cancelled();
            status.textContent = trn("분석 중  {0} / {1}", i + 1, groups.length);
            const reply = await generate(
              task,
              job,
              group.map((s) => s.text),
            );
            const entries = verifyAnswers(reply, group, job);
            for (const item of entries) {
              rows.push(item);
              result.append(card(item, rows.length - 1, true));
            }
          }
        }
        status.textContent = trn(job === "quiz" ? "예상 문제 {0}개" : "핵심 내용 {0}개", rows.length);
        if (running === task) result.firstElementChild?.scrollIntoView({ block: "nearest" });
      } catch (e) {
        if (running === task) status.textContent = reason(e, trn("분석을 완료하지 못했습니다."));
      } finally {
        if (running === task) {
          running = null;
          lock(false);
        }
      }
    }
    ui = { status, kind, scope, method, lock, clear, update, run };
    update();
    return update;
  });
}
