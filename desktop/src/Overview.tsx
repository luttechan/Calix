import { locale, t, useLanguage } from "./i18n";
import { useMemo, useState } from "react";
import { TypeBadge, useCalix } from "./App";
import { quickFind } from "./quickFind";
import { SemesterArchiveButton } from "./SemesterArchive";
import { ChevronRight, FileText, ListFilter, Search, Video } from "lucide-react";
import type { EventItem } from "./types";
import { deadlineGroup, orderByDeadline } from "./overviewState";
import "./overview.css";
import { ChangedNumber } from "./ChangedNumber";
import { PlanningPanel } from "./Planning";
function Items({ items }: { items: EventItem[] }) {
  useLanguage();
  const { openEvent } = useCalix();
  return (
    <div className="overview-items">
      {items.length ? (
        items.map((item) => (
          <button
            className="overview-event"
            key={item.key}
            onClick={() => openEvent(item.key)}
          >
            <TypeBadge event={item} />
            <span className="overview-event-copy">
              <strong title={item.title}>{item.title}</strong>
              <small>{item.course_name}</small>
            </span>
            <time
              dateTime={
                item.due_at && Number.isFinite(Date.parse(item.due_at))
                  ? item.due_at
                  : undefined
              }
            >
              {item.due_at && Number.isFinite(Date.parse(item.due_at))
                ? new Date(item.due_at).toLocaleString(locale(), {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : t("기한 없음")}
            </time>
            <ChevronRight
              size={15}
              className="overview-chevron"
              aria-hidden="true"
            />
          </button>
        ))
      ) : (
        <p className="empty">{t("일정 없음")}</p>
      )}
    </div>
  );
}
export function DeadlinePage() {
  useLanguage();
  const { data } = useCalix();
  const now = new Date();
  const [query, setQuery] = useState(""),
    [kind, setKind] = useState("all"),
    [planning, setPlanning] = useState(false),
    [planningOpened, setPlanningOpened] = useState(false);
  const find = useMemo(() => quickFind(query), [query]);
  const items = useMemo(
    () =>
      orderByDeadline(
        data.events.filter(
          (e) =>
            !e.completed &&
            (kind === "all" || e.kind === kind) &&
            find(e.title, e.course_name ?? ""),
        ),
      ),
    [data.events, kind, find],
  );
  return (
    <>
      <PageHeading title={t("마감 보드")}>
        <button
          type="button"
          aria-expanded={planning}
          aria-controls="deadline-planning"
          onClick={() => {
            setPlanningOpened(true);
            setPlanning((open) => !open);
          }}
        >{t("학습 계획")}{" "}<ChevronRight size={16} aria-hidden="true" />
        </button>
      </PageHeading>
    <section className="overview-page">
      <div id="deadline-planning" hidden={!planning}>
        {planningOpened && <PlanningPanel now={now} />}
      </div>
      <div className="deadline-list">
        <div className="deadline-filters">
          <label className="deadline-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search" autoComplete="off"
              aria-label={t("마감 일정 검색")}
              placeholder={t("일정, 과목 검색")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="segmented deadline-kinds" role="group" aria-label={t("일정 종류")}>
            {([
              ["all", "전체 유형", ListFilter], ["assignment", "과제", FileText], ["movie", "영상", Video],
            ] as const).map(([value, label, Icon]) => <button type="button" key={value}
              className={kind === value ? "selected" : undefined} aria-pressed={kind === value} onClick={() => setKind(value)}>
              <Icon size={15} aria-hidden="true" /><span>{t(label)}</span>
            </button>)}
          </div>
        </div>
        {[
          ["overdue", "기한 경과"],
          ["today", "오늘"],
          ["week", "7일 이내"],
          ["later", "이후"],
          ["undated", "기한 없음"],
        ].map(([id, label]) => {
          const selected = items.filter((e) => deadlineGroup(e, now) === id);
          if (!selected.length) return null;
          return (
            <section key={id} className={`deadline-group ${id}`}>
              <h2>
                {t(label)}
                <ChangedNumber value={selected.length} />
              </h2>
              <Items items={selected} />
            </section>
          );
        })}
        {!items.length && (
          <p className="deadline-empty" role="status">
            {query.trim() || kind !== "all"
              ? t("검색 결과 없음")
              : t("남은 일정 없음")}
          </p>
        )}
      </div>
    </section>
    </>
  );
}
export function CourseOverviewPage() {
  useLanguage();
  const { data } = useCalix();
  const [query, setQuery] = useState(""),
    [onlyPending, setOnlyPending] = useState(false);
  const groups = useMemo(() => {
    const find = quickFind(query);
    const names = new Map(data.courses.map((c) => [c.id, c.name]));
    data.events.forEach((e) => {
      if (!names.has(e.course_id))
        names.set(e.course_id, e.course_name || "개인 일정");
    });
    return [...names]
      .map(([id, name]) => ({
        id,
        name,
        items: orderByDeadline(data.events.filter((e) => e.course_id === id)),
      }))
      .filter(
        (c) =>
          find(c.name) &&
          (!onlyPending || c.items.some((e) => !e.completed)),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }, [data.courses, data.events, query, onlyPending]);
  return (
    <>
    <PageHeading title={t("과목별 현황")}><SemesterArchiveButton /></PageHeading>
    <section className="overview-page">
      <div className="overview-tools">
        <input
          type="search" autoComplete="off"
          aria-label={t("과목 검색")}
          placeholder={t("과목 검색")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="overview-checkbox">
          <input
            type="checkbox"
            checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)}
          />{t("미완료 있는 과목")}{" "}</label>
      </div>
      <div className="deadline-grid">
        {groups.map((course) => {
          const pending = course.items.filter((e) => !e.completed),
            done = course.items.length - pending.length,
            percent = course.items.length
              ? Math.round((done / course.items.length) * 100)
              : 0;
          const progress = (kind: EventItem["kind"]) => {
            const items = course.items.filter(item => item.kind === kind);
            return `${items.filter(item => item.completed).length}/${items.length}`;
          };
          return (
            <article className="overview-card" key={course.id}>
              <h2>{course.name}</h2>
              <div className="course-counts">
                <span className="type-badge assignment">{t("과제")}{" "}<ChangedNumber value={progress("assignment")} />
                </span>
                <span className="type-badge movie">{t("영상")}{" "}<ChangedNumber value={progress("movie")} />
                </span>
                <span>{t("전체 완료")}{" "}<ChangedNumber value={`${done}/${course.items.length}`} />
                </span>
              </div>
              <progress
                aria-label={t("{0} 완료율", [String(course.name)])}
                max={100}
                value={percent}
              />
              {pending.length > 0 && (
                <details>
                  <summary>{t("미완료 일정")}{" "}{pending.length}{t("개")}</summary>
                  <Items items={pending} />
                </details>
              )}
            </article>
          );
        })}
      </div>
      {!groups.length && <p className="empty">{t("과목 없음")}</p>}
    </section>
    </>
  );
}
import { PageHeading } from "./PageHeading";
