import { useDayInk, weekdayInk } from "./calendarInk";
import { memo, useState, type FormEvent } from "react";
import { sameDailyHistory } from "./plannerRequests";
import { currentDateEra } from "./dateEra";
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleMinus,
  Droplet,
  HeartPulse,
  Minus,
  Moon,
  NotebookPen,
  Pencil,
  Pill,
  Plus,
  SquarePen,
  Sun,
  Sunrise,
} from "lucide-react";
import { Modal } from "./App";
import { MemoEditor } from "./PlannerMemos";
import { DateField } from "./ChecklistDeadline";
import { t, locale, useLanguage } from "./i18n";
import {
  useWaterCount,
  ColorPicker,
  ConfirmRemove,
  PlanDay,
  PlanError,
  RequiredField,
  SaveRow,
  usePlannerDraft,
  PlanLoading,
} from "./PlannerControls";
import {
  addDays,
  checkIn,
  dateFrom,
  duration,
  dueOn,
  formatDate,
  mealLabels,
  mealStates,
  routineStats,
  sleepMinutes,
  minutes,
  kstClock,
  type Color,
  type Habit,
  type PlanView,
} from "./plannerData";
import {
  LogEditor,
  MealLog,
  WeatherBadge,
  MoodBadge,
  MomentChoices,
  noteNames,
  mealIcons,
  type Moment,
} from "./PlannerJournal";
import { Measurements, AlcoholRow } from "./PlannerHealth";
import { Medication } from "./PlannerMedication";
import { usePlanner } from "./usePlanner";
import { canPair, pendingSleep, dailyDoses } from "./dayRecord";
const weekdayLabel = (day: string) =>
  dateFrom(day).toLocaleDateString(locale(), { weekday: "short", timeZone: "UTC" });
const weekLabels = () => Array.from({ length: 7 }, (_, i) => weekdayLabel(addDays("2024-01-01", i)));

function MomentPicker({ today, close }: { today: string; close: () => void }) {
  const [target, setTarget] = useState<Moment>();
  const [memo, setMemo] = useState(false);
  const { plan, actions } = usePlanner(today, false);
  if (plan && memo) return <MemoEditor actions={actions} close={close} />;
  if (plan && target) return <LogEditor target={target} plan={plan} actions={actions} close={close} />;
  return (
    <Modal title={t("지금 기록")} className="plan-modal moment-dialog" onClose={close}>
      <div className="plan-form">
        {plan ? (
          <>
            <PlanDay plan={plan} actions={actions} />
            <PlanError actions={actions} />
            <fieldset className="moment-field" disabled={actions.busy}>
              <MomentChoices onPick={setTarget} addMemo={() => setMemo(true)} />
              <AlcoholRow key={plan.day} plan={plan} actions={actions} done={close} />
            </fieldset>
          </>
        ) : (
          <PlanLoading actions={actions} />
        )}
      </div>
    </Modal>
  );
}
export function QuickRecord({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  function close() {
    setOpen(false);
    // The planner may be looking at another week. Preserve that selection.
    requestAnimationFrame(() => window.dispatchEvent(new Event("calix:quick-logged")));
  }
  return (
    <>
      <button className="plan-instant" type="button" onClick={() => setOpen(true)}>
        <SquarePen size={15} />
        {t("지금 기록")}
      </button>
      {open && <MomentPicker today={today} close={close} />}
    </>
  );
}

export function HomeDaily({ plan, actions, open }: PlanView & { open: () => void }) {
  const [edit, setEdit] = useState<Moment>();
  const entry = checkIn(plan);
  const minutes = sleepMinutes(entry);
  const pending = dailyDoses(plan.day, plan.medicines, entry.doses).filter((d) => d.index === -1).length;
  const sleep = pendingSleep(plan);
  const habits = plan.habits.filter((h) => dueOn(h, plan.day));
  return (
    <section className="glass plan-widget plan-checkin" data-tone="iris">
      <header>
        <button type="button" className="plan-jump" onClick={open}>
          <HeartPulse size={17} />
          {t("생활 기록")}
          <ChevronRight size={14} />
        </button>
        {habits.length > 0 && (
          <span>
            {t("습관")} {habits.filter((h) => entry.checks.includes(h.id)).length} / {habits.length}
          </span>
        )}
      </header>
      <button
        type="button"
        className="home-sleep"
        onClick={() => setEdit({ part: sleep ? "night" : "sleep" })}
        aria-label={t("수면 기록")}
      >
        <Moon size={15} />
        <strong>
          {sleep ? t("취침") + " " + sleep.bed : minutes ? duration(minutes * 60) : t("수면 기록")}
        </strong>
        {!sleep && minutes > 0 && (
          <small dir="ltr">
            {entry.bed} – {entry.wake}
          </small>
        )}
        <Pencil size={13} />
      </button>
      <div className="moment-strip">
        <button
          type="button"
          className="home-weather"
          aria-label={t("날씨")}
          onClick={() => setEdit({ part: "weather" })}
        >
          <WeatherBadge entry={entry} />
        </button>
        <button
          type="button"
          className="home-weather"
          aria-label={t("기분")}
          onClick={() => setEdit({ part: "mood" })}
        >
          <MoodBadge entry={entry} />
        </button>
      </div>
      <div className="home-meals">
        {mealIcons.map((Icon, i) => {
          const state = entry.meals[i];
          const Badge = state === 1 ? CircleCheck : state === 2 ? CircleMinus : Icon;
          return (
            <button
              key={i}
              type="button"
              disabled={actions.busy}
              data-meal={state}
              title={[t(mealLabels[i]), entry.foods[i].menu || t(mealStates[state]), entry.foods[i].at]
                .filter(Boolean)
                .join(" / ")}
              onClick={() => setEdit({ part: "meal", index: i })}
            >
              <Badge size={14} />
              {t(mealLabels[i])}
            </button>
          );
        })}
      </div>
      <button type="button" className="home-med" onClick={() => setEdit({ part: "medicine" })}>
        <Pill size={14} />
        {t("복용 기록")}
        {pending > 0 ? (
          <span>
            {t("미기록")} {pending}
          </span>
        ) : (
          <Plus size={13} />
        )}
      </button>
      {edit && (
        <LogEditor
          plan={plan}
          actions={actions}
          target={edit}
          close={() => {
            setEdit(undefined);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}

export function HabitEditor({ initial, plan, actions, close, preset }: PlanView & { initial?: Habit; close: () => void; preset?: Pick<Habit,"title"|"color"> }) {
  const [title, setTitle] = useState(initial?.title ?? preset?.title ?? "");
  const [color, setColor] = useState<Color>(initial?.color ?? preset?.color ?? "sky");
  const [start, setStart] = useState(initial?.start ?? plan.day);
  const [days, setDays] = useState(initial?.weekdays ?? [0, 1, 2, 3, 4, 5, 6]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await actions.save("habit", { id: initial?.id, title, start, weekdays: days, color })) close();
  };
  const exit = usePlannerDraft(close, actions.busy, [title, color, start, [...days].sort()]);
  return (
    <Modal title={t(initial ? "습관 수정" : "습관 추가")} className="plan-modal" onClose={close} beforeClose={exit.beforeClose}>
      <form inert={actions.busy} className="plan-form" onSubmit={submit}>
        <label>
          <RequiredField label="습관 이름" />
          <input
            aria-label={t("습관 이름")}
            autoFocus
            required
            maxLength={54}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("예: 점심 먹고 산책")}
          />
        </label>
        <ColorPicker color={color} choose={setColor} />
        <div className="plan-input">
          <span>{t("시작일")}</span>
          <DateField label={t("시작일")} value={start} onChange={setStart} />
        </div>
        <div className="plan-label">
          <RequiredField label="반복 요일" />
          <div className="plan-filters">
            <button type="button" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>
              {t("매일")}
            </button>
            <button type="button" onClick={() => setDays([0, 1, 2, 3, 4])}>
              {t("평일")}
            </button>
            <button type="button" onClick={() => setDays([5, 6])}>
              {t("주말")}
            </button>
          </div>
        </div>
        <div className="habit-weekdays">
          {weekLabels().map((day, i) => (
            <button
              key={i}
              type="button"
              data-calendar-ink={weekdayInk(i)}
              aria-pressed={days.includes(i)}
              onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
            >
              {day}
            </button>
          ))}
        </div>
        <SaveRow valid={days.length > 0 && !!title.trim()} actions={actions} close={exit.cancel}>
          {initial && (
            <ConfirmRemove
              actions={actions}
              title={initial.title}
              detail="실천 기록도 함께 삭제합니다."
              remove={async () => {
                if (await actions.remove("habit", initial.id)) {
                  close();
                  return true;
                }
              }}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

function Habits({ plan, actions }: PlanView) {
  const dateInk=useDayInk(plan.day);
  const [editor, setEditor] = useState<Habit | null | undefined>(undefined);
  const [archived, setArchived] = useState(false);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(plan.day, i - 6));
  const active = plan.habits.filter((h) => h.archived === archived);
  return (
    <section className="glass plan-panel plan-habits">
      <header>
        <h2>
          <CircleCheck size={17} />
          {t("습관")}
        </h2>
        {(archived || plan.habits.some((h) => h.archived)) && (
          <button
            type="button"
            className="quiet"
            aria-pressed={archived}
            onClick={() => setArchived(!archived)}
          >
            {t(archived ? "목록으로" : "보관함")}
          </button>
        )}
        <button type="button" onClick={() => setEditor(null)}>
          <Plus size={15} />
          {t("습관 추가")}
        </button>
      </header>
      {active.length ? (
        <div className="habit-table">
          <div className="habit-grid habit-head">
            <span>{t("최근 7일")}</span>
            {dates.map((day) => (
              <span key={day} data-today={day === plan.today} data-calendar-ink={dateInk(day)}>
                {weekdayLabel(day)}
                <b>{+day.slice(-2)}</b>
              </span>
            ))}
          </div>
          {active.map((habit) => {
            const info = routineStats(plan, habit, plan.day);
            return (
              <div className="habit-grid" key={habit.id} data-tone={habit.color}>
                <div className="habit-name">
                  <strong title={habit.title}>{habit.title}</strong>
                  <small>
                    {habit.archived
                      ? t("보관함")
                      : habit.start > plan.day
                        ? t("{0}부터", [habit.start])
                        : [
                            info.done + " / " + info.expected,
                            info.consecutive ? t("최근 30일 동안 {0}회 연속", [info.consecutive]) : "",
                          ]
                            .filter(Boolean)
                            .join("   ")}
                  </small>
                </div>
                {dates.map((day) => {
                  const checks = checkIn(plan, day).checks;
                  const checked = checks.includes(habit.id);
                  const due = dueOn(habit, day);
                  const label = habit.title + " " + formatDate(day, "long");
                  return !checked && !due ? (
                    <span key={day} className="habit-na">
                      —
                    </span>
                  ) : (
                    <button
                      key={day}
                      type="button"
                      className="habit-check"
                      disabled={actions.busy || !due}
                      aria-label={label}
                      title={label}
                      aria-pressed={checked}
                      onClick={() => {
                        if (day === plan.day) actions.toggleHabit(habit.id);
                        else void actions.save("day", {
                          id: day,
                          checks: checked ? checks.filter((id) => id !== habit.id) : [...checks, habit.id],
                        });
                      }}
                    >
                      {checked ? <Check size={15} /> : <Circle size={12} />}
                    </button>
                  );
                })}
                <div className="habit-actions">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setEditor(habit)}
                    title={t("습관 수정")}
                    aria-label={t("습관 수정")}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    title={t(archived ? "보관 해제" : "보관")}
                    aria-label={t(archived ? "보관 해제" : "보관")}
                    disabled={actions.busy}
                    onClick={async () => {
                      if (
                        (await actions.save("habit", { id: habit.id, archived: !archived })) &&
                        archived &&
                        active.length === 1
                      )
                        setArchived(false);
                    }}
                  >
                    {archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <button
          className="plan-empty habit-new"
          type="button"
          onClick={() => {
            setArchived(false);
            setEditor(null);
          }}
        >
          <div className="habit-sample" aria-hidden>
            {[true, true, false, true, false, false, false].map((on, i) => (
              <i key={i}>{on && <Check size={13} />}</i>
            ))}
          </div>
          {t("요일별 반복 습관 추가")}
        </button>
      )}
      {editor !== undefined && (
        <HabitEditor
          initial={editor ?? undefined}
          plan={plan}
          actions={actions}
          close={() => {
            setEditor(undefined);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}

function Rhythm({ plan, actions }: PlanView) {
  const dateInk=useDayInk(plan.day);
  const [period, setPeriod] = useState(7);
  const series = Array.from({ length: period }, (_, i) => {
    const day = addDays(plan.day, i + 1 - period);
    const entry = checkIn(plan, day);
    const length = sleepMinutes(entry);
    const wake = length ? minutes(entry.wake) : 0;
    return { day, entry, length, wake, start: wake - length };
  });
  const logged = series.filter((d) => d.length);
  const average = logged.length ? Math.round(logged.reduce((n, d) => n + d.length, 0) / logged.length) : 0;
  const min = Math.floor(Math.min(-120, ...logged.map((d) => d.start)) / 180) * 180;
  const max = Math.ceil(Math.max(540, ...logged.map((d) => d.wake)) / 180) * 180;
  const point = (v: number) => (100 * (v - min)) / (max - min) + "%";
  const time = (v: number) => String(((v + 1440) % 1440) / 60).padStart(2, "0") + ":00";
  const meals = series.flatMap(({ entry }) => entry.meals);
  const eaten = meals.filter((n) => n === 1).length,
    skipped = meals.filter((n) => n === 2).length;
  return (
    <section className="glass plan-panel plan-rhythm" data-tone="iris">
      <header>
        <h2>
          <Moon size={17} />
          {t("수면 패턴")}
        </h2>
        <div className="plan-filters">
          {[7, 30].map((n) => (
            <button key={n} type="button" aria-pressed={n === period} onClick={() => setPeriod(n)}>
              {t("{0}일", [n])}
            </button>
          ))}
        </div>
      </header>
      <div className="rhythm-overview">
        <div>
          <small>{t("평균 수면")}</small>
          <b>{average ? duration(average * 60) : "—"}</b>
        </div>
        <div>
          <small>{t("수면 기록")}</small>
          <b>
            {logged.length} / {t("{0}일", [period])}
          </b>
        </div>
        <div>
          <small>{t("먹은 끼니")}</small>
          <b>{t("{0}회", [eaten])}</b>
        </div>
        <div>
          <small>{t("거른 끼니")}</small>
          <b>{t("{0}회", [skipped])}</b>
        </div>
      </div>
      <div className="rhythm-axis">
        <span>{t("기상일")}</span>
        <div>
          <span>{time(min)}</span>
          <span>{time(max)}</span>
        </div>
        <span>{t("수면 시간")}</span>
        <span>{t("식사")}</span>
      </div>
      <div className="rhythm-rows">
        {[...series].reverse().map(({ day, entry, length, start }) => (
          <button
            type="button"
            className="rhythm-day"
            key={day}
            disabled={actions.busy}
            aria-label={
              formatDate(day, "long") +
              " " +
              (length ? entry.bed + " – " + entry.wake + " " + duration(length * 60) : t("미기록")) +
              " " +
              mealLabels.map((l, i) => t(l) + " " + t(mealStates[entry.meals[i]])).join(", ")
            }
            title={formatDate(day, "long") + "  " + (length ? entry.bed + " – " + entry.wake : t("미기록"))}
            onClick={() => actions.read(day)}
          >
            <time dateTime={day} data-calendar-ink={dateInk(day)}>{formatDate(day, "small")}</time>
            <div className="rhythm-track">
              <i style={{ left: point(0) }} />
              {length > 0 && <b style={{ left: point(start), width: (length * 100) / (max - min) + "%" }} />}
            </div>
            <span>{length ? duration(length * 60) : "—"}</span>
            <span className="meal-dots">
              {entry.meals.map((v, i) => (
                <i key={i} data-meal={v} title={t(mealLabels[i]) + " / " + t(mealStates[v])} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="rhythm-legend">
        {mealStates.map((name, i) => (
          <span key={i}>
            <i data-meal={i} />
            {t(name)}
          </span>
        ))}
      </div>
    </section>
  );
}

function SleepStrip({ plan, actions, edit }: PlanView & { edit: (target: Moment) => void }) {
  const entry = checkIn(plan);
  const total = sleepMinutes(entry);
  const pending = pendingSleep(plan);
  const canStart = plan.day === plan.today && !entry.night;
  const canEnd = !entry.wake && plan.day === plan.today && !pending && entry.bed !== kstClock();
  const wake = () => {
    const at = kstClock();
    if (pending) {
      if (!canPair(entry, pending, at)) return edit({ part: "night" });
      void actions.wake(pending.origin, at);
    } else void actions.save("day", { id: plan.day, wake: at });
  };
  return (
    <div className="sleep-strip">
      <button type="button" className="plan-sleep-entry" onClick={() => edit({ part: "sleep" })}>
        <span>
          <Moon size={16} />
          {t("취침")}
          <strong>{entry.bed || "—"}</strong>
        </span>
        <span>
          <Sunrise size={16} />
          {t("기상")}
          <strong>{entry.wake || "—"}</strong>
        </span>
        <b>
          {total ? duration(total * 60) : t("수면 기록")}
          {entry.quality > 0 && <small>{"★".repeat(entry.quality)}</small>}
        </b>
        <Pencil size={13} />
      </button>
      {(pending || canStart || canEnd) && (
        <div className="sleep-moments">
          {pending && (
            <button type="button" className="plan-text" onClick={() => edit({ part: "night" })}>
              <Moon size={14} />
              {pending.origin !== entry.id && formatDate(pending.origin, "small")} {pending.bed} {t("취침")}
              <Pencil size={12} />
            </button>
          )}
          {canStart && (!pending || !canPair(entry, pending)) && (
            <button
              type="button"
              disabled={actions.busy}
              onClick={() => void actions.save("day", { id: entry.id, night: kstClock() })}
            >
              <Moon size={14} />
              {t("지금 취침")}
            </button>
          )}
          {(canEnd || (plan.day === plan.today && canPair(entry, pending))) && (
            <button type="button" disabled={actions.busy} onClick={wake}>
              <Sunrise size={14} />
              {t("지금 기상")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function WaterCounter({ plan, actions, edit }: PlanView & { edit: () => void }) {
  const { value, step } = useWaterCount({ plan, actions });
  return (
    <div className="water-count">
      <button type="button" className="plan-text" onClick={edit}>
        <Droplet size={15} />
        {t("물")} <b>{t("{0}잔", [value])}</b>
      </button>
      <div>
        {Array.from({ length: 12 }, (_, i) => (
          <Droplet key={i} size={14} fill={value ? "currentColor" : "none"}
            style={{ display: i < Math.max(1, value) ? undefined : "none" }} />
        ))}
      </div>
      <button
        type="button"
        className="icon-button"
        disabled={actions.busy || !value}
        aria-label={t("한 잔 빼기")}
        title={t("한 잔 빼기")}
        onClick={() => step(-1)}
      >
        <Minus size={15} />
      </button>
      <button
        type="button"
        className="icon-button"
        disabled={actions.busy || value >= 99}
        aria-label={t("한 잔 추가")}
        title={t("한 잔 추가")}
        onClick={() => step(1)}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}

const DailyHistory = memo(function DailyHistory({ view }: {
  view: PlanView; era: ReturnType<typeof currentDateEra>;
}) {
  useLanguage();
  return <>
    <div className="plan-life-side">
      <Medication {...view} />
      <Measurements {...view} />
      <Rhythm {...view} />
    </div>
    <Habits {...view} />
  </>;
}, (a, b) => a.era === b.era && a.view.actions === b.view.actions && sameDailyHistory(a.view.plan, b.view.plan));

export function Daily(view: PlanView) {
  const { plan, actions } = view;
  const [editing, setEditing] = useState<Moment>();
  const entry = checkIn(plan);
  return (
    <>
      <div className="plan-tools daily-date">
        <PlanDay {...view} />
      </div>
      <div className="daily-layout">
        <section className="glass plan-panel plan-life" data-tone="iris">
          <header>
            <h2>
              <Sun size={17} />
              {formatDate(plan.day, "long")}
            </h2>
          </header>
          <div className="moment-strip">
            <button type="button" className="day-weather" onClick={() => setEditing({ part: "weather" })}>
              <WeatherBadge entry={entry} />
              <Pencil size={13} />
            </button>
            <button type="button" className="day-weather" onClick={() => setEditing({ part: "mood" })}>
              <MoodBadge entry={entry} />
              <Pencil size={13} />
            </button>
          </div>
          <SleepStrip {...view} edit={setEditing} />
          <MealLog entry={entry} edit={setEditing} />
          <WaterCounter {...view} edit={() => setEditing({ part: "water" })} />
          <AlcoholRow {...view} />
          <div className="moment-notes">
            {(Object.keys(noteNames) as (keyof typeof noteNames)[]).map((key) => (
              <button
                key={key}
                type="button"
                className="plan-note"
                data-entry={key}
                onClick={() => setEditing({ part: key })}
              >
                <NotebookPen size={14} />
                <b>{key === "oneLine" && plan.day !== plan.today ? t("한 줄 기록") : t(noteNames[key])}</b>
                <span title={key === "oneLine" && entry.oneLine ? entry.oneLine : undefined}>{entry[key]}</span>
                {entry[key] ? <Pencil size={13} /> : <Plus size={13} />}
              </button>
            ))}
          </div>
        </section>
        <DailyHistory view={view} era={currentDateEra()} />
      </div>
      {editing && (
        <LogEditor
          {...view}
          target={editing}
          close={() => {
            setEditing(undefined);
            actions.clear();
          }}
        />
      )}
    </>
  );
}
