import { useRef, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  FilePlus2,
  Filter,
  GraduationCap,
  History,
  Languages,
  ListFilter,
  Monitor,
  NotebookPen,
  Pencil,
  Play,
  Search,
  Star,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { t, useLanguage } from "./i18n";
import { Modal } from "./App";
import { rpc } from "./bridge";
import {
  type Attempt,
  type AttemptPage,
  type Published,
  type Plan,
  type Revision,
  type Paper,
  revision,
} from "./practiceModel";
import { stampText, briefScore } from "./PracticeGrade";
import { papers, categories, byCode } from "./practiceCatalogue";
import { duration } from "./plannerData";
import { creditedSeconds, schedule } from "./practiceTime";
import { errorText } from "./usePracticeTimer";

const icons = {
  entrance: GraduationCap,
  english: Languages,
  asia: BookOpen,
  europe: Languages,
  it: Monitor,
  commerce: Boxes,
  national: Trophy,
};
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const index = papers.map((p) => ({
  p,
  terms: [p.family, p.option, categories[p.category], p.keywords, ...p.stages.map((x) => x.name)].map(normalize).join(""),
}));
export const matches = (text: string, category: string) => {
  const terms = text.split(/\s+/).map(normalize).filter(Boolean);
  const items = new Map<string, Published[]>();
  for (const { p, terms: value } of index) {
    if (category && p.category !== category) continue;
    if (terms.some(s => !value.includes(s))) {
      const names = [t(p.family), t(p.option), t(categories[p.category]), ...p.stages.map((row) => t(row.name))].map(normalize).join("");
      if (terms.some((s) => !value.includes(s) && !names.includes(s))) continue;
    }
    const group = items.get(p.family) ?? [];
    group.push(p);
    items.set(p.family, group);
  }
  return items;
};
export function Browse({
  selected,
  choose,
  custom,
  myPlans,
}: {
  selected: Paper;
  choose: (item: Published) => void;
  custom: () => void;
  myPlans: () => void;
}) {
  const [category, pick] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const [q, search] = useState("");
  const language = useLanguage();
  const options = useMemo(() => Array.from(matches(q, category)), [q, category, language]);
  const list = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const current = byCode.get(selected.code);
  const previousOptions = useRef<typeof options | null>(null);
  const [limit, setLimit] = useState(12);
  useLayoutEffect(() => {
    const container = list.current;
    if (!container) return;
    // Reveal a previously selected exam after clearing a search. Only scroll
    // the catalogue itself, leaving the preparation form at its current height.
    const index = options.findIndex(([name]) => name === current?.family);
    const need = Math.max(12, Math.ceil((index + 1) / 12) * 12);
    if (previousOptions.current !== options) {
      previousOptions.current = options;
      setLimit(need);
      container.scrollTop = 0;
    } else {
      setLimit(previous => Math.max(previous, need));
    }
    if (index < 0) return;
    const frame = requestAnimationFrame(() => {
      const active = container.querySelector('[aria-pressed="true"]');
      if (!active) return;
      const box = active.getBoundingClientRect(), area = container.getBoundingClientRect();
      if (box.top < area.top) container.scrollTop -= Math.ceil(area.top - box.top);
      else if (box.bottom > area.bottom) container.scrollTop += Math.ceil(box.bottom - area.bottom);
    });
    return () => cancelAnimationFrame(frame);
  }, [options, current?.family]);
  useEffect(() => {
    if (!more.current || !list.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setLimit(n => n + 12);
    }, { root: list.current, rootMargin: "0px 0px 176px" });
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [options, limit]);
  return (
    <aside className="exam-library glass">
      <div className="exam-lib-head">
        <button type="button" onClick={myPlans}>
          <Bookmark size={15} />
          {t("내 시간표")}
        </button>
        <button type="button" onClick={custom} aria-pressed={selected.code === "custom"}>
          <CirclePlus size={15} />
          {t("직접 만들기")}
        </button>
      </div>
      <div className="exam-search">
        <Search size={16} />
        <input
          ref={searchBox} data-list-search autoComplete="off"
          onKeyDown={event => {
            if (!event.nativeEvent.isComposing && event.key === "Escape" && q) {
              event.stopPropagation();
              event.preventDefault();
              search("");
            }
          }}
          aria-label={t("시험 검색")}
          placeholder={t("시험 검색")}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {q && (
          <button
            type="button"
            className="icon-button"
            aria-label={t("검색어 지우기")}
            onClick={() => {
              search("");
              searchBox.current?.focus();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      <div className="exam-lib-switch">
        <label>
          <ListFilter size={15} />
          <select aria-label={t("시험 분류")} value={category} onChange={(e) => pick(e.target.value)}>
            <option value="">{t("모든 시험")}</option>
            {Object.entries(categories).map(([id, title]) => (
              <option key={id} value={id}>
                {t(title)}
              </option>
            ))}
          </select>
        </label>
        <span role="status">{t("{0}개", [options.length])}</span>
      </div>
      <div className="exam-families" ref={list}>
        {options.slice(0, limit).map(([title, items]) => {
          const p = items[0],
            Icon = icons[p.category],
            active = current?.family === title && items.some((item) => item.code === current.code);
          return (
            <button
              key={title}
              type="button"
              data-category={p.category}
              aria-pressed={active}
              onClick={() => choose(p)}
            >
              <span>
                <Icon size={17} />
              </span>
              <span>
                <b>{t(title)}</b>
                <small>
                  {items.length > 1 ? t("양식 {0}개", [items.length]) : t(p.option || categories[p.category])}
                </small>
              </span>
              {active ? <Check size={15} /> : <ChevronRight size={14} />}
            </button>
          );
        })}
        {limit < options.length && <button type="button" ref={more} className="exam-more"
          onClick={() => {
            const first = limit;
            setLimit(n => n + 12);
            requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>("button[data-category]")[first]?.focus());
          }}>{t("더 보기")}</button>}
        {!options.length && (
          <div className="exam-empty">
            <p role="status">{t("검색 결과 없음")}</p>
            <button
              type="button"
              onClick={() => {
                pick("");
                search("");
                searchBox.current?.focus();
              }}
            >
              {t("전체 보기")}
            </button>
            <button type="button" onClick={custom}>
              {t("직접 만들기")}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
export function ChooseFormat({ current, choose }: { current: Published; choose: (p: Published) => void }) {
  const related = papers.filter((p) => p.family === current.family);
  if (related.length < 2) return <span>{t(current.option || categories[current.category])}</span>;
  return (
    <select
      aria-label={t("시험 양식")}
      value={current.code}
      onChange={(e) => {
        const next = byCode.get(e.target.value);
        if (next) choose(next);
      }}
    >
      {related.map((p) => (
        <option value={p.code} key={p.code}>
          {t(p.option || p.family)}
        </option>
      ))}
    </select>
  );
}

type ListProps = { context: string; version: number; onDelete: (id: string) => void };
function useList<T extends Revision>(props: ListProps, kind: "record" | "plan", code = "") {
  const [page, go] = useState(1);
  const [error, setError] = useState("");
  const [busy, wait] = useState(false);
  const [list, fill] = useState<AttemptPage<T>>();
  const [update, read] = useState(0);
  const [deleting, erase] = useState<T>();
  const { context, version, onDelete } = props;
  useEffect(() => {
    let alive = true;
    wait(true);
    setError("");
    void rpc<AttemptPage<T>>("practice.read", { context, kind, page, code })
      .then(
        (data) => {
          if (alive) {
            fill(data);
            go(data.page);
          }
        },
        (e) => {
          if (alive) setError(errorText(e));
        },
      )
      .finally(() => {
        if (alive) wait(false);
      });
    return () => {
      alive = false;
    };
  }, [context, kind, code, page, version, update]);
  const remove = async () => {
    if (!deleting || busy) return;
    wait(true);
    setError("");
    try {
      await rpc("practice.delete", { context, kind, ...revision(deleting) });
      onDelete(deleting.id);
      read((x) => x + 1);
    } catch (e) {
      setError(errorText(e));
    } finally {
      wait(false);
      erase(undefined);
    }
  };
  const pager = list && list.pages > 1 && (
    <div className="exam-pagination">
      <button
        type="button"
        className="icon-button"
        disabled={busy || list.page === 1}
        aria-label={t("이전 페이지")}
        onClick={() => go(list.page - 1)}
      >
        <ChevronLeft size={17} />
      </button>
      <span>
        {list.page} / {list.pages}
      </span>
      <button
        type="button"
        className="icon-button"
        disabled={busy || list.page === list.pages}
        aria-label={t("다음 페이지")}
        onClick={() => go(list.page + 1)}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
  const alert = error && (
    <p role="alert" className="exam-warning">
      {t(error)}
      <button type="button" onClick={() => read((x) => x + 1)}>
        {t("다시 시도")}
      </button>
    </p>
  );
  return { go, list, alert, pager, erase, deleting, busy, remove };
}
function RemoveConfirm({
  ok,
  cancel,
  subject,
  busy,
}: {
  ok: () => void;
  cancel: () => void;
  subject: string;
  busy: boolean;
}) {
  return (
    <Modal title={t("삭제할까요?")} className="exam-dialog exam-small" onClose={cancel}>
      <div className="exam-body">
        <b>{subject}</b>
        <p className="exam-hint">{t("삭제 후에는 복구할 수 없습니다.")}</p>
      </div>
      <div className="exam-foot">
        <button type="button" onClick={cancel}>
          {t("취소")}
        </button>
        <button type="button" className="exam-danger" onClick={ok} disabled={busy}>
          <Trash2 size={15} />
          {t("삭제")}
        </button>
      </div>
    </Modal>
  );
}
export function SavedPapers(props: ListProps & { close: () => void; choose: (p: Plan) => void }) {
  const { list, alert, pager, erase, deleting, busy, remove } = useList<Plan>(props, "plan");
  return (
    <Modal title={t("내 시간표")} className="exam-dialog exam-plans" onClose={props.close}>
      <div className="exam-body">
        {alert}
        {list?.items.map((p) => (
          <div className="exam-plan" key={p.id}>
            <button type="button" onClick={() => props.choose(p)}>
              <Bookmark size={16} />
              <span>
                <b>{p.paper.title}</b>
                <small>
                  {t("{0}개 교시", [p.paper.stages.length])} / {duration(schedule(p.paper).end / 1000)}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              title={t("삭제")}
              aria-label={p.paper.title + " " + t("삭제")}
              onClick={() => erase(p)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {list && !list.count && (
          <div className="exam-empty">
            <Bookmark size={26} />
            <strong>{t("저장한 시간표 없음")}</strong>
            <p>{t("시험 시간과 쉬는 시간을 정한 뒤 ‘시간표 저장’을 누르세요.")}</p>
          </div>
        )}
        {pager}
        {deleting && (
          <RemoveConfirm
            ok={remove}
            cancel={() => erase(undefined)}
            subject={deleting.paper.title}
            busy={busy}
          />
        )}
      </div>
    </Modal>
  );
}
export function Attempts(
  props: ListProps & {
    paper: Paper;
    edit: (item: Attempt) => void;
    repeat: (item: Attempt) => void;
    add: () => void;
  },
) {
  const [filter, pick] = useState(false);
  const { list, alert, pager, erase, deleting, busy, remove, go } = useList<Attempt>(
    props,
    "record",
    filter ? props.paper.code : "",
  );
  return (
    <section className="exam-history glass" aria-label={t("응시 기록")}>
      <div className="exam-section-heading">
        <h3>
          <History size={18} />
          {t("응시 기록")} {list && <small>{list.count}</small>}
        </h3>
        <div className="exam-group">
          <button
            type="button"
            aria-pressed={filter}
            onClick={() => {
              go(1);
              pick(!filter);
            }}
          >
            <Filter size={15} />
            {t("선택한 시험만")}
          </button>
          <button type="button" onClick={props.add}>
            <FilePlus2 size={15} />
            {t("기록 추가")}
          </button>
        </div>
      </div>
      {alert}
      {list && !list.count && (
        <div className="exam-empty">
          <NotebookPen size={26} />
          <strong>{t("응시 기록 없음")}</strong>
          <p>{t("지난 시험은 직접 등록 가능")}</p>
        </div>
      )}
      {list?.items.map((item) => (
        <article key={item.id}>
          <div>
            <strong>{item.paper.title}</strong>
            {item.label && <span>{item.label}</span>}
            <time>
              {stampText(item.stamp)}
              {item.spent ? " / " + (item.spent >= 1000 ? duration(creditedSeconds(item.spent)) : t("{0}초", [0])) : ""}
            </time>
          </div>
          <div className="exam-score">
            <b>{briefScore(item.paper, item.assessment)}</b>
            {item.assessment.stars > 0 && (
              <span aria-label={t("만족도 {0}점", [item.assessment.stars])}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star size={13} key={n} fill={item.assessment.stars >= n ? "currentColor" : "none"} />
                ))}
              </span>
            )}
          </div>
          <div className="exam-group">
            <button type="button" onClick={() => props.edit(item)}>
              <Pencil size={14} />
              {t("기록 보기")}
            </button>
            <button
              type="button"
              className="icon-button"
              title={t("다시 풀기")}
              aria-label={t("다시 풀기")}
              onClick={() => props.repeat(item)}
            >
              <Play size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              title={t("삭제")}
              aria-label={t("삭제")}
              onClick={() => erase(item)}
            >
              <Trash2 size={15} />
            </button>
          </div>
          {item.assessment.note && <p>{item.assessment.note}</p>}
        </article>
      ))}
      {pager}
      {deleting && (
        <RemoveConfirm
          ok={remove}
          cancel={() => erase(undefined)}
          busy={busy}
          subject={deleting.paper.title + " / " + stampText(deleting.stamp)}
        />
      )}
    </section>
  );
}
