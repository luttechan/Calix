import { useDayInk } from "./calendarInk";
import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flower2,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { Modal, useCalix } from "./App";
import { PlanError, usePlannerDraft } from "./PlannerControls";
import { weekdayName } from "./gardenDates";
import { t } from "./i18n";
import {
  addDays,
  checkIn,
  formatDate,
  duration,
  weekDays,
  dueOn,
  percentage,
  goalUnits,
  blockConflicts,
  minutes,
  type Block,
  type PlanView,
  type Planner,
} from "./plannerData";
import { GoalIcon } from "./GoalIcons";

export function periodReview(plan: Planner, days: string[]) {
  const dates = days.filter((d) => d <= plan.today);
  const points = dates.map((day) => {
    const meter = plan.days[day] ?? {},
      entry = checkIn(plan, day),
      tasks = plan.blocks.filter((b) => b.day === day);
    const active = plan.habits.filter((h) => dueOn(h, day));
    return {
      day,
      time: meter.seconds || 0,
      pages: meter.pages || 0,
      marked: tasks.filter((b) => b.done).length,
      taskCount: tasks.length,
      checks: active.filter((h) => entry.checks.includes(h.id)).length,
      habits: active.length,
      mood: entry.mood,
    };
  });
  const sum = (key: Exclude<keyof (typeof points)[number], "day">) =>
    points.reduce((s, m) => s + m[key], 0);
  return {
    points,
    time: sum("time"),
    pages: sum("pages"),
    marked: sum("marked"),
    tasks: sum("taskCount"),
    checks: sum("checks"),
    habits: sum("habits"),
  };
}

type Intent = { day: string; title: string; at: string; duration: string };
const newIntent = (day: string): Intent => ({ day, title: "", at: "", duration: "30" });
const steps = ["이번 주", "돌아보기", "목표", "다음 주"];
export function WeekLog({ plan, actions, close }: PlanView & { close: () => void }) {
  const dateInk=useDayInk(plan.day);
  const { notify } = useCalix(),
    week = weekDays(plan.day),
    monday = week[0],
    next = week.map((day) => addDays(day, 7));
  const [stage, show] = useState(0);
  const initial = checkIn(plan, monday).reflection ?? { highlight: "", thoughts: "", goal: "" };
  const [memo, change] = useState(initial);
  const [tasks, edit] = useState<Intent[]>([newIntent(next[0])]);
  const filled = tasks.filter((item) => item.title.trim());
  const exit = usePlannerDraft(close, actions.busy, [memo, tasks]);
  const busy = actions.busy;
  const dirty = JSON.stringify(initial) !== JSON.stringify(memo) || filled.length > 0;
  const canChange = !busy && !dirty;
  const info = periodReview(plan, week);
  const max = Math.max(3600, ...info.points.map((d) => d.time));
  const goals = plan.goals.filter((g) => !g.archived || g.id === memo.goal);
  const target = goals.find((g) => g.id === memo.goal);
  const items: Partial<Block>[] = filled.map((p) => ({
    title: p.title.trim(),
    day: p.day,
    at: p.at,
    duration: +p.duration,
    color: target?.color || "iris",
    category: "study",
  }));
  const bad = items.some(
    (x) =>
      !Number.isInteger(x.duration) ||
      x.duration! < 1 ||
      x.duration! > 1440 ||
      x.day! > "2199-12-31" ||
      (!!x.at && minutes(x.at) + x.duration! > 1440),
  );
  const collision = items.some(
    (a, i) =>
      !!a.at &&
      blockConflicts(
        { id: String(i), at: a.at, duration: a.duration! },
        items.flatMap((b, j) =>
          i !== j && b.day === a.day && b.at ? [{ ...b, id: String(j) } as Block] : [],
        ),
      ).length > 0,
  );
  const update = (i: number, patch: Partial<Intent>) =>
    edit((prev) => prev.map((v, k) => (i === k ? { ...v, ...patch } : v)));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (stage < 3) {
      show(stage + 1);
      return;
    }
    if (bad || collision) return;
    const result = await actions.review(monday, { ...memo, goal: target?.id ?? "" }, items);
    if (result) {
      const n = result.created?.length ?? 0;
      notify(n ? t("주간 회고 저장 / 다음 주 계획 {0}개 추가", [n]) : t("주간 회고 저장"));
      close();
    }
  }
  return (
    <Modal
      title={t("주간 회고")}
      className="garden-world week-log"
      onClose={close}
      beforeClose={exit.beforeClose}
    >
      <form onSubmit={submit}>
        <div className="garden-dayline">
          <button
            type="button"
            className="icon-button"
            aria-label={t("이전 주")}
            disabled={!canChange || monday <= "1900-01-01"}
            onClick={() => actions.read(addDays(monday, -7))}
          >
            <ChevronLeft size={16} />
          </button>
          <strong>
            {formatDate(monday, "long")} – {formatDate(week[6])}
          </strong>
          <button
            type="button"
            className="icon-button"
            aria-label={t("다음 주")}
            disabled={!canChange || next[0] > plan.today}
            onClick={() => actions.read(next[0])}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="week-steps">
          {steps.map((s, i) => (
            <button
              type="button"
              key={s}
              aria-current={stage === i ? "step" : undefined}
              data-past={stage > i || undefined}
              disabled={busy}
              onClick={() => show(i)}
            >
              <span>0{i + 1}</span> {t(s)}
            </button>
          ))}
        </div>
        <section className="week-sheet" key={stage} inert={busy}>
          {stage === 0 && (
            <div className="week-overview">
              <div className="week-bars">
                <h3>
                  <Clock size={16} />
                  {t("집중 시간")}
                </h3>
                <strong>{duration(info.time)}</strong>
                <div>
                  {week.map((day) => {
                    const n = info.points.find((p) => p.day === day);
                    return (
                      <div
                        key={day}
                        data-on={!!n?.time || undefined}
                        title={formatDate(day) + (n ? " / " + duration(n.time) : "")}
                      >
                        <span>{n?.time ? Math.round(n.time / 60) : ""}</span>
                        <i style={{ height: Math.max(3, ((n?.time ?? 0) / max) * 75) + "%" }} />
                        <small data-calendar-ink={dateInk(day)}>{weekdayName(day)}</small>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="week-counts">
                <div data-color="mint">
                  <CalendarCheck2 />
                  <span>{t("완료한 계획")}</span>
                  <b>
                    {info.marked} / {info.tasks}
                  </b>
                </div>
                <div data-color="amber">
                  <Flower2 />
                  <span>{t("실천한 습관")}</span>
                  <b>
                    {info.checks} / {info.habits}
                  </b>
                </div>
                <div data-color="sky">
                  <BookOpen />
                  <span>{t("읽은 쪽수")}</span>
                  <b>{t("{0}쪽", [info.pages])}</b>
                </div>
              </div>
            </div>
          )}
          {stage === 1 && (
            <div className="week-notes">
              <label>
                <span>{t("기억에 남는 순간")}</span>
                <textarea
                  maxLength={600}
                  rows={4}
                  value={memo.highlight}
                  onChange={(e) => change({ ...memo, highlight: e.target.value })}
                />
              </label>
              <label>
                <span>{t("아쉬운 점과 바꿀 점")}</span>
                <textarea
                  maxLength={1200}
                  rows={5}
                  value={memo.thoughts}
                  onChange={(e) => change({ ...memo, thoughts: e.target.value })}
                />
              </label>
              <div className="week-quotes">
                {week.map((d) => {
                  const row = plan.journal[d],
                    words = row?.oneLine || row?.win || row?.gratitude?.find(Boolean);
                  return words ? (
                    <p key={d}>
                      <time data-calendar-ink={dateInk(d)}>{formatDate(d)}</time>
                      {words}
                    </p>
                  ) : null;
                })}
              </div>
            </div>
          )}
          {stage === 2 && (
            <>
              <h3>
                <Target size={17} />
                {t("다음 주에 집중할 목표")}
              </h3>
              <div className="week-goals">
                {goals.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    data-color={g.color}
                    aria-pressed={g.id === memo.goal}
                    onClick={() => change({ ...memo, goal: memo.goal === g.id ? "" : g.id })}
                  >
                    <GoalIcon icon={g.icon} size={22} />
                    <div>
                      <strong>{g.title}</strong>
                      <small>
                        {g.why || goalUnits(g, g.value) + " / " + goalUnits(g, g.target)}
                      </small>
                      <i>
                        <b style={{ width: percentage(g.value, g.target) + "%" }} />
                      </i>
                    </div>
                    <span>{percentage(g.value, g.target)}%</span>
                  </button>
                ))}
              </div>
              {!goals.length && <p>{t("등록한 목표 없음")}</p>}
            </>
          )}
          {stage === 3 && (
            <>
              <h3>
                <CalendarCheck2 size={17} />
                {formatDate(next[0])} – {formatDate(next[6])}
              </h3>
              {target && (
                <button
                  type="button"
                  className="week-seed"
                  onClick={() => {
                    const title = target.steps.find((s) => !s.done)?.text || target.title;
                    const i = tasks.findIndex((x) => !x.title.trim());
                    if (i >= 0) update(i, { title });
                    else if (tasks.length < 21)
                      edit([...tasks, { ...newIntent(next[0]), title }]);
                  }}
                >
                  <Plus size={15} />
                  {target.steps.find((s) => !s.done)?.text || target.title}
                </button>
              )}
              <div className="week-intents">
                {tasks.map((r, i) => (
                  <div key={i}>
                    <input
                      aria-label={t("할 일")}
                      placeholder={t("할 일")}
                      maxLength={96}
                      value={r.title}
                      onChange={(e) => update(i, { title: e.target.value })}
                    />
                    <select
                      aria-label={t("요일")}
                      value={r.day}
                      onChange={(e) => update(i, { day: e.target.value })}
                    >
                      {next.map((d) => (
                        <option key={d} value={d} data-calendar-ink={dateInk(d)}>
                          {weekdayName(d)} {formatDate(d, "small")}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={t("시작 시간")}
                      type="time"
                      value={r.at}
                      onChange={(e) => update(i, { at: e.target.value })}
                    />
                    <label>
                      <input
                        aria-label={t("시간(분)")}
                        type="number"
                        min={1}
                        max={1440}
                        step={1}
                        value={r.duration}
                        onChange={(e) => update(i, { duration: e.target.value })}
                      />
                      {t("분")}
                    </label>
                    <button
                      type="button"
                      aria-label={t("삭제")}
                      className="icon-button"
                      onClick={() => edit(tasks.filter((_, j) => i !== j))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="week-add"
                disabled={tasks.length >= 21}
                onClick={() => edit([...tasks, newIntent(next[tasks.length % 7])])}
              >
                <Plus size={16} />
                {t("계획 추가")}
              </button>
              {bad && <p role="alert">{t("시작 시각과 소요 시간을 확인하세요.")}</p>}
              {collision && <p role="alert">{t("시간이 겹치는 계획")}</p>}
            </>
          )}
        </section>
        <PlanError actions={actions} inline />
        <footer className="garden-footer">
          {stage > 0 && (
            <button type="button" disabled={busy} onClick={() => show(stage - 1)}>
              <ArrowLeft size={16} />
              {t("이전")}
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={busy || (stage === 3 && (bad || collision))}
          >
            {stage === 3 ? (
              <>
                <Check size={16} />
                {t("저장")}
              </>
            ) : (
              <>
                {t("다음")}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </footer>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
