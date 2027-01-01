import { DeadlineStrip, EmptyDesk } from "./DeskReadouts";
import { weekLoad } from "./deskData";
import { useGlassSettings } from "./glassTheme";
import { dateKey, deadlineDay, deadlineTime } from "./dates";
import { locale, t, useLanguage } from "./i18n";
import { useMemo, useRef, useState } from "react";
import { TypeBadge, useCalix } from "./App";
import { quickFind } from "./quickFind";
import { SemesterArchiveButton } from "./SemesterArchive";
import { ChevronRight, FileText, ListFilter, Search, Video } from "lucide-react";
import type { EventItem } from "./types";
import { courseProgress, groupDeadlines, indexCourses, orderByDeadline } from "./overviewState";
import "./overview.css";
import { ChangedNumber } from "./ChangedNumber";
import { PlanningPanel } from "./Planning";
const batch = 24;
function Items({ items }: { items: EventItem[] }) {
  const language = useLanguage();
  const { openEvent } = useCalix();
  const [limit, setLimit] = useState(batch);
  const list = useRef<HTMLDivElement>(null);
  const clock = useMemo(() => new Intl.DateTimeFormat(locale(), {
    timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  }), [language]);
  return (
    <div className="overview-items" ref={list}>
      {items.length ? (
        items.slice(0, limit).map((item) => {
          const due = deadlineTime(item);
          return (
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
            <time dateTime={due === undefined ? undefined : item.due_at ?? undefined}>
              {due === undefined ? t("기한 없음") : clock.format(due)}
            </time>
            <ChevronRight
              size={15}
              className="overview-chevron"
              aria-hidden="true"
            />
          </button>
          );
        })
      ) : (
        <p className="empty">{t("일정 없음")}</p>
      )}
      {limit < items.length && <button className="overview-more" type="button" onClick={() => {
        setLimit(n => n + batch);
        requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>(".overview-event")[limit]?.focus());
      }}>
        {t("더 보기")} <small>{limit} / {items.length}</small>
      </button>}
    </div>
  );
}

function CoursePending({ pending }: { pending: EventItem[] }) {
  const [open, setOpen] = useState(false);
  const sorted = useMemo(() => open ? orderByDeadline(pending) : [], [open, pending]);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t("미완료 일정")}{" "}{pending.length}{t("개")}</summary>
    {open && <Items items={sorted}/>}
  </details>;
}

export function DeadlinePage() {
  useLanguage();
  const { data } = useCalix();
  const now = new Date();
  const today=dateKey(now);
  const beta=useGlassSettings().enabled;
  const [day,pick]=useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(""),
    [kind, setKind] = useState("all"),
    [planning, setPlanning] = useState(false),
    [planningOpened, setPlanningOpened] = useState(false);
  const find = useMemo(() => quickFind(query), [query]);
  // Search and type filters preserve deadline order. Sorting on each
  // keystroke was needlessly expensive after importing a whole semester.
  const incomplete = useMemo(() =>
    orderByDeadline(data.events.filter(item => !item.completed)), [data.events]);
  const pending = useMemo(() => incomplete.filter(e =>
    (kind === "all" || e.kind === kind) && find(e.title, e.course_name ?? "")), [incomplete, kind, find]);
  const load=useMemo(()=>beta?weekLoad(pending,today):undefined,[beta,pending,today]);
  const chosen=load?.week.some(s=>s.key===day) ? day : "";
  const items=useMemo(() => chosen ? pending.filter(e => deadlineDay(e) === chosen) : pending, [pending, chosen]);
  const groups = groupDeadlines(items, now);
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
              ref={searchInput} type="search" autoComplete="off"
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
        {load&&<DeadlineStrip load={load} today={today} chosen={chosen} change={pick}/>}
        {[
          ["overdue", "기한 경과"],
          ["today", "오늘"],
          ["week", "7일 이내"],
          ["later", "이후"],
          ["undated", "기한 없음"],
        ].map(([id, label]) => {
          const selected = groups.get(id);
          if (!selected) return null;
          return (
            <section key={id} className={`deadline-group ${id}`}>
              <h2>
                {t(label)}
                <ChangedNumber value={selected.length} />
              </h2>
              <Items key={JSON.stringify([query, kind, chosen])} items={selected} />
            </section>
          );
        })}
        {!items.length && (
          <div className="deadline-empty" role="status">
            <EmptyDesk/>
            {query.trim() || kind !== "all" || chosen
              ? <><span>{t("검색 결과 없음")}</span>
                <button type="button" onClick={()=>{setKind("all");setQuery("");pick("");searchInput.current?.focus()}}>{t("필터 초기화")}</button></>
              : t("남은 일정 없음")}
          </div>
        )}
      </div>
    </section>
    </>
  );
}
export function CourseOverviewPage() {
  useLanguage();
  const { data } = useCalix();
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(""),
    [onlyPending, setOnlyPending] = useState(false);
  const personal = t("개인 일정");
  const index = useMemo(() => indexCourses(data.courses, data.events, personal)
    .map(course => ({ ...course, progress: courseProgress(course.items) })), [data.courses, data.events, personal]);
  const groups = useMemo(() => {
    const find = quickFind(query);
    return index.filter(c => find(c.name) && (!onlyPending || c.pending.length > 0));
  }, [index, query, onlyPending]);
  return (
    <>
    <PageHeading title={t("과목별 현황")}><SemesterArchiveButton /></PageHeading>
    <section className="overview-page">
      <div className="overview-tools">
        <input
          ref={searchInput} type="search" autoComplete="off"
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
          const pending = course.pending,
            done = course.items.length - pending.length,
            percent = course.items.length
              ? Math.round((done / course.items.length) * 100)
              : 0;
          return (
            <article className="overview-card" key={course.id}>
              <h2>{course.name}</h2>
              <div className="course-counts">
                <span className="type-badge assignment">{t("과제")}{" "}<ChangedNumber value={course.progress.assignments} />
                </span>
                <span className="type-badge movie">{t("영상")}{" "}<ChangedNumber value={course.progress.videos} />
                </span>
                <span>{t("전체 완료")}{" "}<ChangedNumber value={`${done}/${course.items.length}`} />
                </span>
              </div>
              <progress
                aria-label={t("{0} 완료율", [String(course.name)])}
                max={100}
                value={percent}
              />
              {pending.length > 0 && <CoursePending pending={pending} />}
            </article>
          );
        })}
      </div>
      {!groups.length && <div role="status" className="empty af-courses-empty">
        <EmptyDesk/>
        {query.trim()||onlyPending
          ? <><span>{t(query.trim() ? "검색 결과 없음" : "미완료 일정 없음")}</span>
            <button type="button" onClick={()=>{setQuery("");setOnlyPending(false);searchInput.current?.focus()}}>{t("필터 초기화")}</button></>
          : t("과목 없음")}
      </div>}
    </section>
    </>
  );
}
import { PageHeading } from "./PageHeading";
