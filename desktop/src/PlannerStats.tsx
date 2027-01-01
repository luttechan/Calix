import { currentDateEra, displayYear, displayMonth } from "./dateEra";
import { useWeekStart } from "./WeekBeginning";
import { weekColumn, weekOrders } from "./weekOrder";
import { useDayInk, weekdayInk, type DateInk } from "./calendarInk";
import { HomeTimer } from "./TodayDesk";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  GraduationCap,
  Library,
  Timer,
  Trophy,
} from "lucide-react";
import { monthGrid, monthName, shiftMonth } from "./dates";
import { t, locale, useLanguage } from "./i18n";
import {
  addDays,
  dateFrom,
  dayDiff,
  duration,
  endOfMonth,
  formatDate,
  heatLevel,
  heatMetrics,
  metricText,
  monthStats,
  weekday,
  type HeatMetric,
  type PlanView,
  type Subject,
  type Planner,
} from "./plannerData";
import { Meter } from "./PlannerControls";
import { useStudyAlbum, PhotoTray, type StudyAlbum } from "./StudyAlbum";
import { StoryButton } from "./StoryButton";

const metricIcon = {
  seconds: Timer,
  sessions: GraduationCap,
  review: BookOpen,
  pages: Library,
  rest: Coffee,
};
function dayName(day: string) {
  return dateFrom(day).toLocaleDateString(locale(), { weekday: "short", timeZone: "UTC" });
}
const DayCell = memo(function DayCell({
  plan,
  day,
  metric,
  mini = false,
  select,
  focused,
  focus,
  cover,
  tone,
}: {
  tone?: DateInk;
  cover?: string;
  plan: Planner;
  day: string;
  metric: HeatMetric;
  mini?: boolean;
  select: (day: string) => void;
  localeKey: string;
  focused?: boolean;
  focus?: (day: string) => void;
}) {
  const value = plan.days[day]?.[metric] ?? 0;
  const disabled = day > plan.today;
  const label =
    formatDate(day, "long") +
    (disabled ? "" : "  " + t(heatMetrics[metric].name) + " " + metricText(value, metric));
  const level = heatLevel(value, metric);
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === "Home" || event.key === "End") {
      const cells = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button[data-day]:enabled");
      if (!cells?.length) return;
      event.preventDefault();
      cells[event.key === "Home" ? 0 : cells.length - 1].focus();
      return;
    }
    const offsets: Record<string, number> = mini
      ? { ArrowUp: -1, ArrowDown: 1, ArrowRight: 7, ArrowLeft: -7 }
      : { ArrowUp: -7, ArrowDown: 7, ArrowRight: 1, ArrowLeft: -1 };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const lateral = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const sign = lateral && event.currentTarget.matches(":dir(rtl)") ? -1 : 1;
    const key = addDays(day, offsets[event.key] * sign);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>('button[data-day="' + key + '"]:not(:disabled)')
      ?.focus();
  };
  return (
    <button
      type="button"
      className={mini ? "heat-cell" : "month-cell"}
      data-photo={!mini && !!cover || undefined}
      data-level={level}
      data-day={day}
      disabled={disabled}
      aria-label={label}
      aria-pressed={day === plan.day}
      aria-current={day === plan.today ? "date" : undefined}
      title={label}
      onFocus={() => focus?.(day)}
      tabIndex={focused === false ? -1 : 0}
      onKeyDown={move}
      onClick={() => select(day)}
    >
      {!mini && (
        <>
          {cover && <img src={cover} alt="" />}
          <span data-calendar-ink={tone}>
            {+day.slice(8)}
            {value > 0 && <i />}
          </span>
          <small>{!disabled && value > 0 ? metricText(value, metric) : ""}</small>
        </>
      )}
    </button>
  );
});
function YearMap({ plan, actions, metric }: PlanView & { metric: HeatMetric }) {
  const year = plan.day.slice(0, 4);
  const start = year + "-01-01",
    end = year + "-12-31";
  const origin = useWeekStart();
  const offset = weekColumn(weekday(start),origin);
  const days = useMemo(
    () => Array.from({ length: dayDiff(start, end) + 1 }, (_, i) => addDays(start, i)),
    [year],
  );
  const [hover, setHover] = useState("");
  const [focus, setFocus] = useState(plan.day);
  const scroll = useRef<HTMLDivElement>(null);
  const weeks = Math.ceil((days.length + offset) / 7);
  const current = hover && hover <= plan.today ? hover : plan.day;
  const formatKey = useLanguage() + "/" + currentDateEra();
  const inspect = useCallback((key: string) => {
    setFocus(key);
    setHover(key);
  }, []);
  // Pointer previews update the caption alone. When focus moves, only its
  // two affected days change tabIndex. Keep locale and era in the cache key.
  const calendar = useMemo(() => (
      <div className="year-scroll" ref={scroll}>
        <div className="year-track" style={{ "--weeks": weeks } as CSSProperties}>
          <div className="year-months">
            {Array.from({ length: 12 }, (_, i) => {
              const month = year + "-" + String(i + 1).padStart(2, "0");
              return (
                <button
                  type="button"
                  key={month}
                  aria-current={month === plan.day.slice(0, 7) ? "date" : undefined}
                  disabled={month > plan.today.slice(0, 7)}
                  style={{
                    gridColumn: 1 + Math.floor((offset + dayDiff(start, month + "-01")) / 7) + " / span 4",
                    gridRow: 1,
                  }}
                  onClick={() =>
                    actions.read(month === plan.today.slice(0, 7) ? plan.today : endOfMonth(month))
                  }
                >
                  {monthName(i + 1)}
                </button>
              );
            })}
          </div>
          <div
            className="year-days"
            onPointerOver={(e) => setHover((e.target as HTMLElement).dataset.day ?? "")}
            onPointerLeave={() => setHover("")}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setHover("");
            }}
          >
            {Array.from({ length: offset }, (_, i) => (
              <i key={i} />
            ))}
            {days.map((day) => (
              <DayCell
                key={day}
                mini
                plan={plan}
                localeKey={formatKey}
                day={day}
                metric={metric}
                focused={day === (focus.startsWith(year) ? focus : plan.day)}
                focus={inspect}
                select={actions.read}
              />
            ))}
          </div>
        </div>
      </div>
  ), [actions.read, days, focus, formatKey, inspect, metric, offset, plan, weeks, year]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const selected = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (selected && el.scrollWidth > el.clientWidth) {
      const cell = selected.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      el.scrollLeft += cell.left + cell.width / 2 - box.left - box.width / 2;
    }
    setFocus(plan.day);
    setHover("");
  }, [plan.day, origin, formatKey]);
  return (
    <section className="glass plan-panel year-map">
      <header>
        <h2>
          <ChartNoAxesColumn size={17} />
          {displayYear(plan.day, currentDateEra() !== "gregorian")} {t(heatMetrics[metric].name)}
        </h2>
        <span className="year-readout">
          {formatDate(current)} <strong>{metricText(plan.days[current]?.[metric] ?? 0, metric)}</strong>
        </span>
      </header>
      {calendar}
      <div className="heat-legend">
        <span>{t("적음")}</span>
        {[0, 1, ...heatMetrics[metric].limits].map((n, i) => (
          <i key={i} title={metricText(n, metric) + (i ? " +" : "")} data-level={i} />
        ))}
        <span>{t("많음")}</span>
      </div>
    </section>
  );
}
function Subjects({ rows }: { rows: Subject[] }) {
  const total = rows.reduce((sum, r) => sum + r.seconds, 0);
  const [all, setAll] = useState(false);
  return rows.length ? (
    <div className="subject-list">
      {rows.slice(0, all ? rows.length : 5).map((r, i) => (
        <div key={r.title} data-tone={["mint", "sky", "iris", "amber", "rose"][i % 5]}>
          <div className="plan-meter-label">
            <strong>{r.title || t("과목 미지정")}</strong>
            <span>{duration(r.seconds)}</span>
          </div>
          <Meter label={r.title || t("과목 미지정")} target={total} value={r.seconds} />
        </div>
      ))}
      {rows.length > 5 && (
        <button type="button" className="plan-text" onClick={() => setAll(!all)}>
          {t(all ? "접기" : "전체 보기")}
        </button>
      )}
    </div>
  ) : (
    <div className="plan-empty">{t("집중 기록 없음")}</div>
  );
}

function DayDetail({ plan, actions, album }: PlanView & { album: StudyAlbum }) {
  const dateInk=useDayInk(plan.day);
  const [monthly, setMonthly] = useState(false);
  const row = plan.days[plan.day] ?? {};
  return (
    <section className="glass plan-panel stats-detail">
      <header>
        <h2 data-calendar-ink={dateInk(plan.day)}>
          <Clock3 size={16} />
          {formatDate(plan.day, "long")}
        </h2>
      </header>
      <PhotoTray key={plan.day} day={plan.day} album={album} blocked={actions.busy} />
      <dl>
        {(Object.keys(heatMetrics) as HeatMetric[]).map((key) => {
          const Icon = metricIcon[key];
          return (
            <div key={key}>
              <dt>
                <Icon size={15} />
                {t(heatMetrics[key].name)}
              </dt>
              <dd>{metricText(row[key] ?? 0, key)}</dd>
            </div>
          );
        })}
      </dl>
      <header>
        <h2>{t("과목별 집중")}</h2>
        <div className="plan-filters">
          <button type="button" aria-pressed={!monthly} onClick={() => setMonthly(false)}>
            {t("하루")}
          </button>
          <button type="button" aria-pressed={monthly} onClick={() => setMonthly(true)}>
            {t("월간")}
          </button>
        </div>
      </header>
      <Subjects key={plan.day + String(monthly)} rows={monthly ? plan.subjects : plan.daySubjects} />
    </section>
  );
}
function MonthSwitcher({ plan, actions }: PlanView) {
  const month = plan.day.slice(0, 7),
    now = plan.today.slice(0, 7);
  const move = (n: number) => {
    const next = shiftMonth(month, n);
    actions.read(next === now ? plan.today : endOfMonth(next));
  };
  return (
    <div className="plan-month">
      <button
        type="button"
        className="icon-button"
        title={t("이전 달")}
        aria-label={t("이전 달")}
        disabled={month <= "1900-01" || actions.busy}
        onClick={() => move(-1)}
      >
        <ChevronLeft size={16} />
      </button>
      <strong>{displayMonth(plan.day)}</strong>
      <button
        type="button"
        className="icon-button"
        title={t("다음 달")}
        aria-label={t("다음 달")}
        disabled={month >= now || actions.busy}
        onClick={() => move(1)}
      >
        <ChevronRight size={16} />
      </button>
      <button
        type="button"
        disabled={plan.day === plan.today || actions.busy}
        onClick={() => actions.read(plan.today)}
      >
        {t("오늘")}
      </button>
    </div>
  );
}
export function Insights(view: PlanView) {
  const { plan, actions } = view;
  const [metric, setMetric] = useState<HeatMetric>("seconds");
  const month = plan.day.slice(0, 7);
  const album = useStudyAlbum(plan.rev.slice(0, 32), month);
  const [focus, setFocus] = useState("");
  useEffect(() => setFocus(plan.day), [plan.day]);
  const stats = monthStats(plan.days, month, metric);
  const previous = monthStats(plan.days, shiftMonth(month, -1), metric);
  const dateInk=useDayInk(month);
  const origin = useWeekStart();
  const formatKey = useLanguage() + "/" + currentDateEra();
  const grid = monthGrid(month,origin);
  if (!grid[35].startsWith(month)) grid.length = 35;
  const MetricIcon = metricIcon[metric];
  return (
    <>
      <div className="plan-tools">
        <MonthSwitcher {...view} />
        <div className="plan-filters">
          {(Object.keys(heatMetrics) as HeatMetric[]).map((key) => (
            <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}>
              {t(heatMetrics[key].name)}
            </button>
          ))}
        </div>
      </div>
      <div className="glass plan-stats-summary" data-metric={metric}>
        <div>
          <small>
            <MetricIcon size={15} />
            {t(heatMetrics[metric].name)}
          </small>
          <strong>{metricText(stats.sum, metric)}</strong>
        </div>
        <div>
          <small>
            <CalendarDays size={15} />
            {t("기록한 날")}
          </small>
          <strong>{t("{0}일", [stats.active])}</strong>
        </div>
        <div>
          <small>
            <BarChart3 size={15} />
            {t("기록일 평균")}
          </small>
          <strong>{metricText(stats.mean, metric)}</strong>
        </div>
        <div>
          <small>
            <Trophy size={15} />
            {t("최고 기록")}
          </small>
          {stats.topDay ? (
            <button type="button" onClick={() => actions.read(stats.topDay)}>
              {metricText(stats.best, metric)}
              <small>{formatDate(stats.topDay, "small")}</small>
            </button>
          ) : (
            <strong>—</strong>
          )}
        </div>
      </div>
      <div className="stats-layout">
        <section className="glass plan-panel month-map">
          <header>
            <h2>
              <CalendarDays size={17} />
              {t("종합 스터디 캘린더")}
            </h2>
            <span className="month-previous">
              {t("지난달")} {metricText(previous.sum, metric)}
            </span>
            <StoryButton
              card={{
                kind: "calendar",
                month,
                today: plan.today,
                days: plan.days,
                metric,
                photos: album.photos ?? {},
                selected: plan.day,
              }}
              disabled={!album.photos || album.pending || actions.busy}
            />
          </header>
          <div className="stats-grid">
            {grid.slice(0, 7).map((day,i) => (
              <span key={day} data-calendar-ink={weekdayInk(weekOrders[origin][i])}>{dayName(day)}</span>
            ))}
            {grid.map((day) =>
              day.startsWith(month) ? (
                <DayCell
                  key={day}
                  day={day}
                  metric={metric}
                  plan={plan}
                  tone={dateInk(day)}
                  cover={album.photos?.[day]?.[0]?.thumb}
                  focused={day === (focus.startsWith(month) ? focus : plan.day)}
                  focus={setFocus}
                  localeKey={formatKey}
                  select={actions.read}
                />
              ) : (
                <i key={day} />
              ),
            )}
          </div>
          {metric === "sessions" && (
            <p className="plan-hint">{t("자정을 넘긴 학습은 시작일에 집계합니다.")}</p>
          )}
        </section>
        <DayDetail {...view} album={album} />
      </div>
      <YearMap {...view} metric={metric} />
    </>
  );
}

export function HomeFocus({ plan, open, start }: { plan: Planner; open: () => void; start: () => void }) {
  const month = plan.today.slice(0, 7);
  const last = Number(endOfMonth(month).slice(-2));
  const stats = monthStats(plan.days, month, "seconds");
  return (
    <section className="plan-focus">
      <div className="today-focus">
        <button type="button" onClick={open} aria-label={t("학습 통계")} title={t("학습 통계")}>
          <span>
            <Timer size={17} />
            {t("오늘 집중")}
          </span>
          <strong>{duration(plan.days[plan.today]?.seconds ?? 0)}</strong>
        </button>
        <HomeTimer study={start}/>
      </div>
      <button className="month-focus" type="button" onClick={open} title={t("학습 통계")}>
        <span>
          {t("이번 달")} <b>{duration(stats.sum)}</b>
          <ArrowUpRight size={15} />
        </span>
        <span className="mini-calendar" aria-hidden>
          {Array.from({ length: last }, (_, i) => {
            const day = month + "-" + String(i + 1).padStart(2, "0");
            return (
              <i
                key={day}
                data-level={heatLevel(plan.days[day]?.seconds ?? 0, "seconds")}
                data-current={day === plan.today}
                data-future={day > plan.today}
              />
            );
          })}
        </span>
      </button>
    </section>
  );
}
