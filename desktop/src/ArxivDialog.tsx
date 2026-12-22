import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "./App";
import { t } from "./i18n";
import { message, useDesk } from "./researchController";
import type { Paper } from "./researchData";

type Article = Pick<
  Paper,
  "title" | "author" | "year" | "doi" | "venue" | "note"
> & { arxiv: string; categories: string[] };
type Page = { rows: Article[]; total: number; start: number };
type Query = { q: string; field: string; sort: string; start: number };
const first = { q: "", field: "all", sort: "relevance", start: 0 };
const normal = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const versionless = (s: string) => normal(s).replace(/v\d+$/, "");
const fields = [
  ["all", "전체"],
  ["ti", "제목"],
  ["au", "저자"],
  ["abs", "초록"],
  ["cat", "분류 코드"],
  ["id", "arXiv ID"],
];

export function findRecord(collection: Paper[], article: Article) {
  return (
    collection.find(
      (p) => p.arxiv && versionless(p.arxiv) === versionless(article.arxiv),
    ) ??
    collection.find(
      (p) => p.doi && article.doi && normal(p.doi) === normal(article.doi),
    ) ??
    collection.find(
      (p) =>
        !p.arxiv &&
        normal(p.title) === normal(article.title) &&
        (!p.year || p.year === article.year) &&
        (!p.author || normal(p.author) === normal(article.author)),
    )
  );
}

export function ArxivLink({ id }: { id: string }) {
  const { call, notify } = useDesk();
  return (
    <button
      type="button"
      className="lab-doi"
      title={t("arXiv 원문 페이지")}
      onClick={() =>
        void call("arxiv_open", { id }).catch((e) => notify(message(e), true))
      }
    >
      arXiv:{id}
      <ExternalLink size={13} />
    </button>
  );
}

export function ArxivDialog({
  close,
  onPick,
}: {
  close: () => void;
  onPick?: (id: string) => Promise<void>;
}) {
  const { call, save, go, all, busy, notify } = useDesk();
  const [draft, edit] = useState<Query>(first);
  const [query, submit] = useState<Query>();
  const [data, show] = useState<Page>();
  const [loading, wait] = useState(false);
  const [problem, fail] = useState("");
  const lock = useRef(false);
  const [saved, mark] = useState(new Set<string>());
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!query) return;
    let active = true,
      job = "",
      timer: number | undefined;
    fail("");
    wait(true);
    show(undefined);
    const cancel = (id: string) =>
      void call("arxiv_cancel", { job: id }).catch(() => {});
    async function poll() {
      try {
        const next = await call<Page & { done: boolean }>("arxiv_poll", {
          job,
        });
        if (!active) return;
        if (!next.done) {
          timer = window.setTimeout(poll, 320);
          return;
        }
        job = "";
        show(next);
        wait(false);
        results.current?.scrollTo({ top: 0 });
      } catch (e) {
        if (active) {
          fail(message(e));
          wait(false);
        }
      }
    }
    void call<{ job: string }>("arxiv_search", query)
      .then((res) => {
        if (!active) {
          cancel(res.job);
          return;
        }
        job = res.job;
        void poll();
      })
      .catch((e) => {
        if (active) {
          fail(message(e));
          wait(false);
        }
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (job) cancel(job);
    };
  }, [call, query]);
  async function add(article: Article, found?: Paper) {
    if (lock.current) return;
    lock.current = true;
    try {
      if (found && !onPick) {
        close();
        go("library-papers", found.id);
        return;
      }
      const { categories, ...meta } = article;
      const paper =
        found ?? (await save({ ...meta, kind: "paper", tags: categories }));
      if (onPick) {
        await onPick(paper.id);
        close();
      } else {
        mark((prev) => new Set(prev).add(article.arxiv));
        notify(t("서재에 추가했습니다."));
      }
    } catch (e) {
      notify(message(e), true);
    } finally {
      lock.current = false;
    }
  }
  return (
    <Modal
      title={t("arXiv 검색")}
      className="ax-dialog"
      onClose={close}
      beforeClose={() => !busy && !lock.current}
    >
      <div className="ax-wrap">
        <form
          className="ax-query"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.q.trim()) submit({ ...draft, start: 0 });
          }}
        >
          <select
            value={draft.field}
            aria-label={t("검색 범위")}
            onChange={(e) => edit({ ...draft, field: e.target.value })}
          >
            {fields.map(([key, name]) => (
              <option value={key} key={key}>
                {t(name)}
              </option>
            ))}
          </select>
          <input
            type="search"
            autoFocus
            aria-label={t("arXiv 검색어")}
            placeholder={t("제목, 저자, arXiv ID")}
            maxLength={220}
            value={draft.q}
            onChange={(e) => edit({ ...draft, q: e.target.value })}
          />
          <select
            value={draft.sort}
            aria-label={t("정렬")}
            onChange={(e) => edit({ ...draft, sort: e.target.value })}
          >
            <option value="relevance">{t("관련도순")}</option>
            <option value="submittedDate">{t("최신 등록순")}</option>
          </select>
          <button
            className="primary"
            type="submit"
            disabled={!draft.q.trim() || busy}
          >
            <Search size={15} />
            {t("검색")}
          </button>
        </form>
        <div className="ax-info">
          <span>{t("검색어를 arXiv에 전송합니다.")}</span>
          {data && query && (
            <span>{t("검색 결과 {0}건", [data.total.toLocaleString()])}</span>
          )}
        </div>
        <div className="ax-results" ref={results} tabIndex={0}>
          {loading && (
            <div className="ax-message" role="status">
              <LoaderCircle className="lab-rotate" size={23} />
              {t("검색 중")}
              <button
                type="button"
                onClick={() => {
                  submit(undefined);
                  wait(false);
                }}
              >
                {t("취소")}
              </button>
            </div>
          )}
          {problem && (
            <div className="ax-message" role="alert">
              {problem}
              {query && (
                <button type="button" onClick={() => submit({ ...query })}>
                  {t("다시 시도")}
                </button>
              )}
            </div>
          )}
          {!query && !loading && (
            <div className="ax-message">
              <Search size={25} />
              {t("논문 제목 또는 저자로 검색")}
            </div>
          )}
          {data && !data.rows.length && (
            <div className="ax-message" role="status">
              {t("검색 결과 없음")}
            </div>
          )}
          {data?.rows.map((a) => {
            const p = findRecord(all, a),
              exists = !!p || saved.has(a.arxiv);
            const useExisting = exists && !onPick;
            return (
              <article className="ax-article" key={a.arxiv}>
                <header>
                  <div>
                    <ArxivLink id={a.arxiv} />
                    <strong>{a.title}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={
                      busy || !!(onPick && p?.archived) || (!p && exists)
                    }
                    onClick={() => void add(a, p)}
                  >
                    {useExisting ? <Check size={15} /> : <Plus size={15} />}
                    {t(
                      onPick
                        ? p?.archived
                          ? "보관 중"
                          : "분류에 추가"
                        : useExisting
                          ? "서재에서 보기"
                          : "서재에 추가",
                    )}
                  </button>
                </header>
                <p>{[a.year, a.author].filter(Boolean).join(" / ")}</p>
                <footer>
                  {a.categories.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </footer>
                {a.note && (
                  <details>
                    <summary>{t("초록")}</summary>
                    <p>{a.note}</p>
                  </details>
                )}
              </article>
            );
          })}
        </div>
        {query && data && data.total > 10 && (
          <nav className="ax-pages">
            <button
              type="button"
              aria-label={t("이전")}
              disabled={data.start <= 0 || busy}
              onClick={() => submit({ ...query, start: data.start - 10 })}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {1 + data.start / 10} /{" "}
              {Math.min(100, Math.ceil(data.total / 10))}
            </span>
            <button
              type="button"
              aria-label={t("다음")}
              disabled={data.start + 10 >= Math.min(data.total, 1000) || busy}
              onClick={() => submit({ ...query, start: data.start + 10 })}
            >
              <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </div>
    </Modal>
  );
}
