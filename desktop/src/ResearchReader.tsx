import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Minus,
  Plus,
  Search,
  TextSelect,
  Quote,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { InlineError } from "./InlineError";
import { t } from "./i18n";
import { useDesk, message } from "./researchController";
import { clip, type Paper } from "./researchData";
import { Discard } from "./ResearchForms";
import { Small } from "./ResearchParts";

type Render = { done: boolean; png: string; pages: number; page: number; text: string };
type Hits = { done: boolean; truncated: boolean; matches: { page: number; excerpt: string }[] };

function Match({ text, term }: { text: string; term: string }) {
  const index = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

function PdfSearch({
  paper,
  select,
  close,
  page,
}: {
  paper: Paper;
  select: (p: number, term: string) => void;
  close: () => void;
  page: number;
}) {
  const { call } = useDesk();
  const [term, input] = useState("");
  const [query, submit] = useState<{ value: string }>();
  const [hits, show] = useState<Hits>();
  const [error, fail] = useState("");
  const searching = !!query && !hits && !error;
  useEffect(() => {
    if (!query) return;
    let alive = true,
      timer: number | undefined;
    async function search(tries = 0) {
      try {
        const token = await call<{ job: string }>("search_text", { id: paper.id, term: query!.value });
        async function poll() {
          try {
            const result = await call<Hits>("matches", token);
            if (!alive) return;
            if (result.done) show(result);
            else timer = window.setTimeout(poll, 175);
          } catch (e) {
            if (alive) fail(message(e));
          }
        }
        if (alive) timer = window.setTimeout(poll, 150);
      } catch (e) {
        if (!alive) return;
        if (e instanceof Error && e.message === "미리보기를 준비하고 있습니다." && tries < 90)
          timer = window.setTimeout(() => void search(tries + 1), 210);
        else fail(message(e));
      }
    }
    void search();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [call, paper.id, query]);
  return (
    <div className="lab-pdf-search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (term.trim() && !searching) {
            fail("");
            show(undefined);
            submit({ value: term.trim() });
          }
        }}
      >
        <input
          type="search"
          aria-label={t("본문 검색")}
          placeholder={t("본문 검색")}
          maxLength={120}
          autoFocus
          value={term}
          onChange={(e) => input(e.target.value)}
        />
        <button
          type="submit"
          className="lab-small"
          aria-label={t("검색")}
          disabled={!term.trim() || searching}
        >
          <Search size={16} />
        </button>
        <Small label="닫기" onClick={close}>
          <X size={15} />
        </Small>
      </form>
      <InlineError message={error} />
      {searching && <small role="status">{t("검색 중")}</small>}
      {hits && (
        <div className="lab-pdf-matches">
          <small role="status">
            {hits.truncated
              ? t("일부 검색 결과만 표시됩니다.")
              : hits.matches.length
                ? t("검색어가 포함된 페이지 {0}개", [hits.matches.length])
                : t("검색 결과 없음")}
          </small>
          {hits.matches.map((r) => (
            <button
              type="button"
              key={r.page}
              onClick={() => select(r.page, query?.value || "")}
              aria-current={page === r.page ? "page" : undefined}
            >
              <b>{t("{0}쪽", [r.page])}</b>
              <span>
                <Match text={r.excerpt} term={query?.value || ""} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Reader({ paper, onClose }: { paper: Paper; onClose: () => void }) {
  const { today, call, open, interpreter, save, busy, reload } = useDesk();
  const [total, setTotal] = useState(paper.file?.pages || paper.target || 1);
  const [visit] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join(""),
  );
  const [search, showSearch] = useState(false);
  const [reading, read] = useState(false);
  const [snippet, select] = useState("");
  const [highlight, focus] = useState("");
  const [counted, remember] = useState(false);
  const [page, setPage] = useState(Math.max(1, Math.min(paper.current || 1, total)));
  const [jump, setJump] = useState(String(page)),
    [scale, zoom] = useState(1);
  const [result, setResult] = useState<Render>();
  const [error, setError] = useState(""),
    [savingError, setSavingError] = useState("");
  const [memo, write] = useState(""),
    [quote, cite] = useState("");
  const [mark, setMark] = useState(page);
  const [discard, setDiscard] = useState(false);
  const [retry, setRetry] = useState(0);
  const [last, saved] = useState("");
  const view = useRef<HTMLDivElement>(null);
  const latest = useRef(page);
  latest.current = page;
  const dirty = memo.trim() !== "" || quote.trim() !== "";
  useEffect(() => {
    if (highlight && reading && result?.page === page) {
      view.current?.querySelector("mark")?.scrollIntoView({ block: "center" });
    }
  }, [highlight, reading, result, page]);
  function change(n: number) {
    select("");
    n = Math.max(1, Math.min(Math.round(n) || page, total));
    setJump(String(n));
    setPage(n);
    if (!dirty) setMark(n);
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!discard && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        showSearch(true);
        document.querySelector<HTMLInputElement>(".lab-pdf-search input")?.select();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [discard]);
  useEffect(() => {
    if (counted) void reload();
  }, [counted, reload]);
  useEffect(() => {
    let current = true,
      timer: number | undefined;
    setResult(undefined);
    setError("");
    view.current?.scrollTo(0, 0);
    async function paint(wait = 0) {
      try {
        const token = await call<{ job: string }>("preview", { id: paper.id, page });
        if (!current) return;
        async function get() {
          try {
            const output = await call<Render>("page", { ...token, visit });
            if (!current) return;
            if (output.done) {
              setResult(output);
              setTotal(output.pages);
              remember(true);
            } else timer = window.setTimeout(get, 105);
          } catch (e) {
            if (current) setError(message(e));
          }
        }
        timer = window.setTimeout(get, 120);
      } catch (e) {
        if (!current) return;
        if (e instanceof Error && e.message === "미리보기를 준비하고 있습니다." && wait < 60)
          timer = window.setTimeout(() => void paint(wait + 1), 195);
        else setError(message(e));
      }
    }
    timer = window.setTimeout(() => void paint(), 100);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [page, paper.id, call, retry, visit]);
  async function bookmark() {
    const number = page;
    try {
      setSavingError("");
      await save({
        ...paper,
        current: number,
        target: total,
        status: paper.status === "done" ? "done" : "doing",
      });
      saved(t("{0}쪽에 책갈피를 꽂았습니다.", [number]));
    } catch (e) {
      setSavingError(message(e));
    }
  }
  async function annotate() {
    if (busy || !dirty) return;
    try {
      setSavingError("");
      await save({
        kind: "note",
        type: "reading",
        title: clip(paper.title, 252) + " / p. " + mark,
        note: memo,
        quote,
        day: today,
        links: [paper.id],
        project: paper.project,
        tags: paper.tags,
      });
      write("");
      cite("");
      setMark(latest.current);
      saved(t("문헌 노트에 저장했습니다."));
    } catch (e) {
      setSavingError(message(e));
    }
  }
  return (
    <Modal
      wide
      title={paper.title}
      className="lab-dialog lab-reader"
      beforeClose={() => {
        if (busy) return false;
        if (dirty) {
          setDiscard(true);
          return false;
        }
        return true;
      }}
      onClose={onClose}
    >
      <div className="lab-read-body">
        <div className="lab-page">
          <div className="lab-line">
            <Small label="이전 쪽" disabled={page <= 1} onClick={() => change(page - 1)}>
              <ChevronLeft size={17} />
            </Small>
            <input
              aria-label={t("쪽 번호")}
              value={jump}
              inputMode="numeric"
              maxLength={7}
              onChange={(e) => setJump(e.target.value)}
              onBlur={() => change(Number(jump))}
              onKeyDown={(e) => {
                if (e.key === "Enter") change(Number(jump));
              }}
            />
            <span>/ {total}</span>
            <Small label="다음 쪽" disabled={page >= total} onClick={() => change(page + 1)}>
              <ChevronRight size={17} />
            </Small>
            <Small label="본문 검색" active={search} onClick={() => showSearch(!search)}>
              <Search size={16} />
            </Small>
            <Small
              label="텍스트 보기"
              active={reading}
              onClick={() => {
                select("");
                read(!reading);
              }}
            >
              <TextSelect size={16} />
            </Small>
            <span className="lab-flex" />
            <Small label="축소" disabled={scale <= 0.75} onClick={() => zoom(scale - 0.25)}>
              <Minus size={15} />
            </Small>
            <button type="button" onClick={() => zoom(1)}>
              {Math.round(scale * 100)}%
            </button>
            <Small label="확대" disabled={scale >= 2} onClick={() => zoom(scale + 0.25)}>
              <Plus size={15} />
            </Small>
          </div>
          <div
            className="lab-canvas"
            ref={view}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                change(page + (e.key === "ArrowRight" ? 1 : -1));
              }
            }}
          >
            {result?.page === page ? (
              reading ? (
                <article
                  className="lab-extracted"
                  style={{ fontSize: scale * 16 }}
                  onMouseUp={(e) => {
                    const selection = window.getSelection();
                    select(
                      selection?.rangeCount &&
                        e.currentTarget.contains(selection.getRangeAt(0).commonAncestorContainer)
                        ? selection.toString().trim()
                        : "",
                    );
                  }}
                >
                  <Match
                    text={result.text || t("추출할 수 있는 텍스트가 없습니다.")}
                    term={search ? highlight : ""}
                  />
                </article>
              ) : (
                <img
                  src={"data:image/png;base64," + result.png}
                  alt={t("{0}쪽", [page])}
                  style={{ width: scale * 100 + "%" }}
                />
              )
            ) : error ? (
              <div>
                <InlineError message={error} />
                <button onClick={() => setRetry((x) => x + 1)}>{t("다시 시도")}</button>
              </div>
            ) : (
              <div role="status" className="loading-state" aria-busy="true" />
            )}
          </div>
        </div>
        <aside>
          <div className="lab-line">
            <button
              type="button"
              className="primary lab-interpreter"
              title={t("이 페이지부터 열기")}
              onClick={() => void interpreter(paper, page)}
            >
              <FileText size={16} />
              Calix Interpreter
            </button>
            <button type="button" onClick={() => void open(paper)}>
              <ExternalLink size={15} />
              {t("원문 열기")}
            </button>
            <button type="button" disabled={busy || result?.page !== page} onClick={() => void bookmark()}>
              <Bookmark size={15} />
              {t("책갈피")}
            </button>
          </div>
          {search && (
            <PdfSearch
              paper={paper}
              page={page}
              select={(n, q) => {
                change(n);
                focus(q);
                read(true);
              }}
              close={() => {
                showSearch(false);
                focus("");
              }}
            />
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void annotate();
            }}
          >
            {snippet && (
              <div className="lab-selection">
                <button
                  type="button"
                  disabled={
                    busy ||
                    !!(dirty && mark !== page) ||
                    quote.length + snippet.length + (quote ? 1 : 0) > 2500
                  }
                  onClick={() => {
                    setMark(page);
                    cite((old) => (old ? old + "\n" : "") + snippet);
                    select("");
                    saved("");
                  }}
                >
                  <Quote size={15} />
                  {t("선택한 구절 인용")}
                </button>
                {dirty && mark !== page ? (
                  <small>{t("작성 중인 노트를 먼저 저장하세요.")}</small>
                ) : quote.length + snippet.length + (quote ? 1 : 0) > 2500 ? (
                  <small>{t("인용 구절은 2,500자까지 저장할 수 있습니다.")}</small>
                ) : null}
              </div>
            )}
            <h3>
              {t("문헌 노트")}
              <small>p. {mark}</small>
            </h3>
            <label>
              {t("인용 구절")}
              <textarea
                rows={4}
                maxLength={2500}
                value={quote}
                disabled={busy}
                onChange={(e) => {
                  if (!dirty) setMark(page);
                  cite(e.target.value);
                  saved("");
                }}
              />
            </label>
            <label>
              {t("메모")}
              <textarea
                rows={5}
                maxLength={12000}
                value={memo}
                disabled={busy}
                onChange={(e) => {
                  if (!dirty) setMark(page);
                  write(e.target.value);
                  saved("");
                }}
              />
            </label>
            <InlineError message={savingError} />
            {last && <small role="status">{last}</small>}
            <button type="submit" disabled={!dirty || busy} className="primary">
              <Check size={15} />
              {t("노트 저장")}
            </button>
          </form>
        </aside>
      </div>
      {discard && <Discard back={() => setDiscard(false)} close={onClose} />}
    </Modal>
  );
}
