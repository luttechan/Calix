import { useDayInk } from "./calendarInk";
import { useMemo, useState, useEffect, useRef, type CSSProperties } from "react";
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
import { Modal } from "./App";
import { t } from "./i18n";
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
    <Modal title={t("호흡 타이머")} className="garden-world calm-log" onClose={close}>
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
    </Modal>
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

export function Balance({
  plan,
  close,
  openDay,
  breathe,
}: {
  plan: Planner;
  close: () => void;
  openDay: (day: string) => void;
  breathe: () => void;
}) {
  const data = useMemo(() => ledger(plan), [plan]);
  const days = data.activity;
  const [when, look] = useState(data.last || plan.day),
    [only, toggle] = useState(false);
  const [peek, highlight] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const active = days.find((a) => a.day === (peek || when)) ?? days.at(-1)!;
  const dateInk=useDayInk(when);
  const [mode, filter] = useState<"seconds" | "pages">("seconds");
  const settings = useGlassSettings();
  const value = (n: number) => (mode === "seconds" ? duration(n) : t("{0}쪽", [n]));
  const amount = active[mode];
  const today = checkIn(plan);
  const tier = (n: number) =>
    n === 0
      ? 0
      : n < (mode === "seconds" ? 1200 : 5)
        ? 1
        : n < (mode === "seconds" ? 3600 : 15)
          ? 2
          : n < (mode === "seconds" ? 7200 : 30)
            ? 3
            : 4;
  return (
    <Modal
      title={t("생활 균형")}
      className="garden-world garden-metrics"
      onClose={close}
      headerActions={
        <button type="button" className="garden-breathe" onClick={breathe}>
          <Wind size={15} />
          {t("호흡 타이머")}
        </button>
      }
    >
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
            <strong>{value(mode === "seconds" ? data.seconds : data.pages)}</strong>
            <small>{mode === "seconds" ? t("최장 {0}일 연속", [data.best]) : t("독서")}</small>
          </div>
          <div
            className="forty-weeks"
            data-mode={mode}
            ref={grid}
            onPointerLeave={() => highlight("")}
            onKeyDown={(e) => {
              const step: Record<string, number> = {
                ArrowRight: 7,
                ArrowLeft: -7,
                ArrowDown: 1,
                ArrowUp: -1,
              };
              if (!step[e.key]) return;
              e.preventDefault();
              const n = Math.max(
                0,
                Math.min(279, days.findIndex((r) => r.day === when) + step[e.key]),
              );
              grid.current?.querySelectorAll("button")[n]?.focus();
            }}
          >
            {days.map((a) => (
              <button
                key={a.day}
                type="button"
                data-level={tier(a[mode])}
                aria-pressed={a.day === active.day}
                tabIndex={when === a.day ? 0 : -1}
                onFocus={() => {
                  look(a.day);
                  highlight("");
                }}
                onPointerEnter={() => highlight(a.day)}
                onClick={() => {
                  look(a.day);
                  highlight("");
                }}
                aria-label={formatDate(a.day, "long") + " / " + value(a[mode])}
              />
            ))}
          </div>
          <div className="balance-preview">
            <button
              type="button"
              disabled={active.day < "1900-01-01"}
              onClick={() => openDay(active.day)}
            >
              <time data-calendar-ink={dateInk(active.day)}>{formatDate(active.day, "small")} {weekdayName(active.day)}</time> <b>{value(amount)}</b>
            </button>
            <span>{t("활동 {0}일", [data.study])}</span>
          </div>
        </section>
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
    </Modal>
  );
}
