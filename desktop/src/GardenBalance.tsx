import { useDayInk } from "./calendarInk";
import { memo, useCallback, useMemo, useState, useEffect, type CSSProperties } from "react";
import {
  Award,
  BookOpen,
  Check,
  Flame,
  LibraryBig,
  Star,
  Sparkles,
  Wind,
  Moon,
  Headphones,
  Clock3,
  Feather,
  Pause,
  Play,
  RotateCcw,
  X,
  BookMarked,
  Flower2,
  Sunrise,
  CheckCircle,
  CalendarDays,
} from "lucide-react";
import { t, useLanguage } from "./i18n";
import { currentDateEra } from "./dateEra";
import {
  checkIn,
  formatDate,
  duration,
  percentage,
  sleepMinutes,
  type Planner,
} from "./plannerData";
import { weekdayName, lookBack } from "./gardenDates";
import { useGlassSettings } from "./glassTheme";

export function breathProgress(total: number, spent: number) {
  const elapsed = Math.max(0, Math.min(spent, total)),
    remaining = Math.ceil((total - elapsed) / 1000);
  const phase = (elapsed / 1000) % 10;
  return {
    remaining,
    inhale: phase < 4,
    phaseSeconds: Math.ceil((phase < 4 ? 4 : 10) - phase),
    ratio: elapsed / total,
  };
}

export function Breathing({ close }: { close: () => void }) {
  const [length, pick] = useState(1),
    [spent, setSpent] = useState(0),
    [start, run] = useState<number>();
  const [now, sample] = useState(0);
  const total = length * 60000,
    active = start !== undefined;
  const { remaining, inhale, phaseSeconds, ratio } = breathProgress(
    total,
    spent + (active ? now - start : 0),
  );
  useEffect(() => {
    if (start === undefined) return;
    const update = () => {
      const at = performance.now();
      if (spent + at - start >= total) {
        setSpent(total);
        run(undefined);
      } else sample(at);
    };
    const timer = window.setInterval(update, 120);
    return () => window.clearInterval(timer);
  }, [start, total, spent]);
  const reset = () => {
    run(undefined);
    setSpent(0);
  };
  const toggle = () => {
    const at = performance.now();
    if (start !== undefined) {
      setSpent((v) => Math.min(total, v + at - start));
      run(undefined);
    } else {
      if (!remaining) setSpent(0);
      sample(at);
      run(at);
    }
  };
  const motion = { animationDelay: -spent + "ms" } as CSSProperties;
  return (
    <div className="breath-space" data-running={active} data-done={!remaining || undefined}>
      <div className="garden-segment" aria-label={t("시간 선택")}>
        {[1, 3, 5, 10].map((n) => (
          <button
            key={n}
            type="button"
            disabled={active}
            aria-pressed={n === length}
            onClick={() => {
              reset();
              pick(n);
            }}
          >
            {t("{0}분", [n])}
          </button>
        ))}
      </div>
      <div className="breath-flower">
        <svg viewBox="0 0 300 300" fill="none" aria-hidden="true">
          <circle cx="150" cy="150" r="146" stroke="#ffffff26" strokeWidth="2" />
          <circle
            cx="150"
            cy="150"
            r="146"
            stroke="#cef6e3"
            strokeWidth="2.7"
            pathLength="100"
            strokeDasharray={100 * ratio + " 101"}
            transform="rotate(-90 150 150)"
          />
        </svg>
        <div key={String(start ?? "pause") + spent} className="breath-petals">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} style={{ transform: "rotate(" + i * 45 + "deg)" }}>
              <i style={motion} />
            </div>
          ))}
        </div>
        <div className="breath-cue">
          <Wind size={22} />
          <b>
            {!remaining
              ? t("완료")
              : active
                ? t(inhale ? "들이쉬기" : "내쉬기")
                : spent
                  ? t("일시정지")
                  : t("준비")}
          </b>
          {active && <strong>{phaseSeconds}</strong>}
        </div>
      </div>
      <div className="breath-left">
        <time>
          {String(Math.floor(remaining / 60)).padStart(2, "0")}:
          {String(remaining % 60).padStart(2, "0")}
        </time>
        <span>{t("들이쉬기 4초, 내쉬기 6초")}</span>
      </div>
      <div className="breath-tools">
        <button
          type="button"
          className="icon-button"
          onClick={reset}
          title={t("초기화")}
          aria-label={t("초기화")}
        >
          <RotateCcw size={18} />
        </button>
        <button type="button" className="primary" onClick={toggle}>
          {active ? <Pause size={16} /> : <Play size={16} />}
          {t(active ? "일시정지" : !remaining ? "다시 시작" : spent ? "계속" : "시작")}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={close}
          aria-label={t("종료")}
          title={t("종료")}
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}

export function ledger(plan: Planner) {
  const days = lookBack(plan.day, 280);
  const activity = days.map((day) => {
    const totals = plan.days[day] ?? {};
    return {
      day,
      seconds: totals.seconds ?? 0,
      pages: totals.pages ?? 0,
      books: totals.books ?? 0,
      review: totals.review ?? 0,
    };
  });
  let streak = 0,
    best = 0,
    study = 0,
    page = 0,
    finish = 0,
    ten = 0,
    record = 0,
    last = "";
  const dates = new Map<string, string>();
  const mark = (key: string, day: string, ok: boolean) => {
    if (ok && !dates.has(key)) dates.set(key, day);
  };
  for (const { day, seconds, pages, books, review } of activity) {
    streak = seconds ? streak + 1 : 0;
    best = Math.max(best, streak);
    if (seconds || pages || books) study++;
    record = Math.max(seconds, record);
    ten += seconds;
    page += pages;
    finish += books;
    mark("opening", day, seconds > 0);
    mark("hour", day, seconds >= 3600);
    mark("review", day, review > 0);
    mark("streak", day, streak >= 7);
    mark("reading", day, page >= 100);
    mark("book", day, finish > 0);
    mark("ten", day, ten >= 36000);
    mark("thirty", day, study >= 30);
    mark("hundred", day, ten >= 360000);
    if (seconds || pages || books) last = day;
  }
  const week = activity.slice(-7).map((a) => ({ ...a, entry: checkIn(plan, a.day) }));
  const rings = [
    { label: "공부", color: "iris", count: week.filter((a) => a.seconds > 0).length },
    {
      label: "독서",
      color: "sky",
      count: week.filter((a) => a.pages > 0 || a.books > 0).length,
    },
    {
      label: "습관",
      color: "mint",
      count: week.filter((a) => a.entry.checks.length > 0).length,
    },
    {
      label: "수면 기록",
      color: "amber",
      count: week.filter((a) => sleepMinutes(a.entry) > 0).length,
    },
  ] as const;
  return { rings, activity, dates, study, best, seconds: ten, record, last, pages: page };
}
const medals = [
  ["opening", "첫 집중", "처음으로 집중 시간 기록", Feather, "amber"],
  ["hour", "한 시간의 몰입", "하루에 1시간 집중", Clock3, "sky"],
  ["review", "다시 펼친 노트", "첫 복습 시간 기록", BookMarked, "rose"],
  ["ten", "열 시간의 힘", "누적 집중 10시간", Headphones, "mint"],
  ["streak", "일주일의 리듬", "7일 연속 공부", Flame, "amber"],
  ["reading", "백 번째 쪽", "100쪽 읽기", BookOpen, "iris"],
  ["book", "마지막 장", "책 한 권 완독", LibraryBig, "lemon"],
  ["thirty", "차곡차곡", "30일 공부 또는 독서", Flower2, "mint"],
  ["hundred", "백 시간의 궤적", "누적 집중 100시간", Star, "iris"],
] as const;

type HistoryMetric = "seconds" | "pages";
type HistoryCell = { day: string; title: string; level: number };
const WeekCells = memo(function WeekCells({ cells, start, active, selected, choose, preview }: {
  cells: HistoryCell[]; start: number; active: number; selected: number;
  choose: (n: number) => void; preview: (n: number) => void;
}) {
  return cells.map((cell, i) => (
    <button
      key={cell.day}
      type="button"
      data-level={cell.level}
      aria-label={cell.title}
      aria-pressed={start + i === active}
      tabIndex={start + i === selected ? 0 : -1}
      onPointerEnter={() => preview(start + i)}
      onFocus={() => choose(start + i)}
      onClick={() => choose(start + i)}
    />
  ));
});

function metricValue(mode: HistoryMetric, n: number) {
  return mode === "seconds" ? duration(n) : t("{0}쪽", [n]);
}

function BalanceHistory({ data, openDay }: {
  data: ReturnType<typeof ledger>; openDay: (day: string) => void;
}) {
  const days = data.activity;
  const [mode, filter] = useState<HistoryMetric>("seconds");
  const [selected, select] = useState(() => data.last ? days.findIndex(r => r.day === data.last) : days.length - 1);
  const [hovered, preview] = useState(-1);
  const cursor = hovered < 0 ? selected : hovered;
  const active = days[cursor];
  // At most two calendar years, regardless of how often the pointer crosses January.
  const firstYear = days[0].day.slice(0, 4);
  const startInk = useDayInk(firstYear);
  const endInk = useDayInk(days[days.length - 1].day.slice(0, 4));
  const dateInk = active.day.startsWith(firstYear) ? startInk : endInk;
  const language = useLanguage();
  const era = currentDateEra();
  const choose = useCallback((n: number) => {
    select(n);
    preview(-1);
  }, []);
  // Each column owns seven real buttons. Crossing a boundary redraws just
  // the previous and next columns, without rebuilding 280 date labels.
  const weeks = useMemo(() => {
    const [low, medium, high] = mode === "seconds" ? [1200, 3600, 7200] : [5, 15, 30];
    const result: HistoryCell[][] = [];
    for (let i = 0; i < days.length; i += 7) {
      result.push(days.slice(i, i + 7).map(row => {
        const n = row[mode];
        return {
          day: row.day,
          title: formatDate(row.day, "long") + " / " + metricValue(mode, n),
          level: n === 0 ? 0 : n < low ? 1 : n < medium ? 2 : n < high ? 3 : 4,
        };
      }));
    }
    return result;
  }, [days, mode, language, era]);
  return (
    <section className="balance-history">
      <header>
        <h3>
          <CalendarDays size={17} />
          {t("최근 40주")}
        </h3>
        <div className="garden-segment">
          {(["seconds", "pages"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === mode}
              onClick={() => filter(key)}
            >
              {t(key === "seconds" ? "공부" : "독서")}
            </button>
          ))}
        </div>
      </header>
      <div className="balance-total">
        <strong>{metricValue(mode, mode === "seconds" ? data.seconds : data.pages)}</strong>
        <small>{mode === "seconds" ? t("최장 {0}일 연속", [data.best]) : t("독서")}</small>
      </div>
      <div
        className="forty-weeks"
        data-mode={mode}
        onPointerLeave={() => preview(-1)}
        onKeyDown={(e) => {
          if (!e.key.startsWith("Arrow")) return;
          const nextWeek = e.currentTarget.matches(":dir(rtl)") ? -7 : 7;
          const step = e.key === "ArrowRight" ? nextWeek : e.key === "ArrowLeft" ? -nextWeek :
            e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const next = Math.max(0, Math.min(days.length - 1, selected + step));
          (e.currentTarget.children.item(next) as HTMLButtonElement | null)?.focus();
        }}
      >
        {weeks.map((cells, i) => (
          <WeekCells key={cells[0].day} cells={cells} start={i * 7}
            active={Math.floor(cursor / 7) === i ? cursor : -1}
            selected={Math.floor(selected / 7) === i ? selected : -1}
            choose={choose} preview={preview}/>
        ))}
      </div>
      <div className="balance-preview">
        <button
          type="button"
          disabled={active.day < "1900-01-01"}
          onClick={() => openDay(active.day)}
        >
          <time data-calendar-ink={dateInk(active.day)}>{formatDate(active.day, "small")} {weekdayName(active.day)}</time> <b>{metricValue(mode, active[mode])}</b>
        </button>
        <span>{t("활동 {0}일", [data.study])}</span>
      </div>
    </section>
  );
}

export function Balance({ plan, openDay }: { plan: Planner; openDay: (day: string) => void }) {
  const data = useMemo(() => ledger(plan), [plan]);
  const [only, toggle] = useState(false);
  const settings = useGlassSettings();
  const today = checkIn(plan);
  return (
    <div className="balance-grid">
      <section className="balance-rings">
        <header>
          <h3>
            <Sunrise size={17} />
            {t("최근 7일")}
          </h3>
          <small>{formatDate(plan.day)}</small>
        </header>
        <div>
          <svg viewBox="0 0 176 176" fill="none" aria-hidden="true">
            {data.rings.map((r, i) => {
              const radius = 77 - i * 14;
              return (
                <g key={r.color} data-color={r.color} transform="rotate(-90 88 88)">
                  <circle
                    cx="88"
                    cy="88"
                    r={radius}
                    stroke="var(--bud)"
                    strokeOpacity=".13"
                    strokeWidth="10"
                  />
                  <circle
                    cx="88"
                    cy="88"
                    r={radius}
                    stroke="var(--bud)"
                    pathLength="100"
                    strokeDasharray={percentage(r.count, 7) + " 101"}
                    strokeWidth="10"
                    strokeLinecap={r.count ? "round" : "butt"}
                  />
                </g>
              );
            })}
            <g transform="translate(73 73)" stroke="var(--accent)" strokeWidth="1.8">
              <Sparkles width={30} height={30} />
            </g>
          </svg>
          <div>
            {data.rings.map((r) => (
              <p key={r.color} data-color={r.color}>
                <i />
                {t(r.label)}
                <strong>{t("{0}일", [r.count])}</strong>
              </p>
            ))}
          </div>
        </div>
        <button type="button" className="balance-today" onClick={() => openDay(plan.day)}>
          <Moon size={15} />
          {sleepMinutes(today) ? duration(sleepMinutes(today) * 60) : t("수면")}
          <i />
          <span>
            {t("물")} {today.water} / {settings.water}
          </span>
          <CheckCircle size={15} />
        </button>
      </section>
      <BalanceHistory data={data} openDay={openDay} />
      <section className="balance-medals">
        <header>
          <h3>
            <Award size={17} />
            {t("40주 달성 이력")}{" "}
            <small>
              {data.dates.size} / {medals.length}
            </small>
          </h3>
          <button type="button" aria-pressed={only} onClick={() => toggle(!only)}>
            {only && <Check size={14} />}
            {t("달성만")}
          </button>
        </header>
        <div>
          {medals
            .filter(([key]) => !only || data.dates.has(key))
            .map(([key, name, condition, Icon, color]) => {
              const date = data.dates.get(key);
              return (
                <button
                  type="button"
                  data-color={color}
                  key={key}
                  disabled={!date}
                  title={t(condition)}
                  onClick={() => date && openDay(date)}
                >
                  <i>
                    <Icon size={19} />
                  </i>
                  <div>
                    <strong>{t(name)}</strong>
                    <small>{date ? formatDate(date) : t(condition)}</small>
                  </div>
                </button>
              );
            })}
          {only && !data.dates.size && <p>{t("달성 이력 없음")}</p>}
        </div>
      </section>
    </div>
  );
}
