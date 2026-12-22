import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheckBig,
  ClipboardList,
  Copy,
  CopyPlus,
  CornerDownRight,
  GraduationCap,
  ListChecks,
  NotebookPen,
  Pencil,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Star,
  Timer,
} from "lucide-react";
import { useCalix } from "./App";
import { dateKey, dueText } from "./dates";
import { DateField } from "./ChecklistDeadline";
import { t, locale } from "./i18n";
import {
  addDays,
  blockConflicts,
  blockMinutes,
  blockModes,
  checkIn,
  clockTime,
  dateFrom,
  dayDiff,
  duration,
  formatDate,
  minutes,
  sortedBlocks,
  tenMinuteRows,
  weekDays,
  type Block,
  type PlanView,
  type Planner,
  type StudyLaunch,
} from "./plannerData";
import { PlannerMemos } from "./PlannerMemos";
import { BlockEditor, CopyWeek } from "./PlannerBlock";
import { LogEditor, WeatherBadge, MoodBadge, type Moment } from "./PlannerJournal";

const modeIcons = {
  study: BookOpen,
  exam: GraduationCap,
  review: RotateCcw,
  assignment: ClipboardList,
  reading: NotebookPen,
};
type Show = PlanView & { study: StudyLaunch };
type Edit = (item: Partial<Block>) => void;
const dayName = (day: string) =>
  dateFrom(day).toLocaleDateString(locale(), { weekday: "short", timeZone: "UTC" });
const countDone = (items: Block[]) => items.filter((b) => b.done).length;
const titleOf = (b: Block) => [b.subject, b.title].filter(Boolean).join(" / ");
const examText = (today: string, day: string) => (day === today ? "D-Day" : "D−" + dayDiff(today, day));

export function HomeAgenda({ plan, actions, open, study }: Show & { open: (day?: string) => void }) {
  const [editor, setEditor] = useState(false);
  const items = sortedBlocks(plan);
  const current = items.find((b) => !b.done && b.priority) ?? items.find((b) => !b.done);
  const exam = plan.upcomingExams[0];
  return (
    <section className="home-agenda">
      <button type="button" className="plan-jump" onClick={() => open()}>
        <ListChecks size={17} />
        {t("공부 계획")}
        {items.length > 0 && (
          <b>
            {countDone(items)} / {items.length}
          </b>
        )}
        <ChevronRight size={15} />
      </button>
      {current ? (
        <button
          type="button"
          className="agenda-next"
          data-tone={current.color}
          onClick={() => study(current)}
          title={t("학습 타이머로 열기")}
        >
          <Play size={13} />
          {current.at && <time>{current.at}</time>}
          <strong>{titleOf(current)}</strong>
        </button>
      ) : (
        items.length > 0 && (
          <span className="home-agenda-done">
            <CheckCheck size={15} />
            {t("오늘 계획 완료")}
          </span>
        )
      )}
      {exam && (
        <button type="button" onClick={() => open(exam.day)} className="home-exam" title={exam.title}>
          <b>{examText(plan.today, exam.day)}</b>
          <span>{exam.title}</span>
        </button>
      )}
      <button
        type="button"
        className="plan-text add-lesson"
        aria-label={t("계획 추가")}
        title={t("계획 추가")}
        onClick={() => setEditor(true)}
      >
        <Plus size={16} />
        <span>{t("계획 추가")}</span>
      </button>
      {editor && (
        <BlockEditor
          plan={plan}
          actions={actions}
          close={() => {
            setEditor(false);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}

function WeekStrip({ plan, actions, onLine }: PlanView & { onLine: () => void }) {
  const line = plan.journal[plan.day]?.oneLine;
  const dates = weekDays(plan.day);
  const week = dates.map((day) => {
    const blocks = sortedBlocks(plan, day);
    return {
      day,
      blocks,
      done: countDone(blocks),
      planned: blockMinutes(blocks) * 60,
      real: plan.days[day]?.seconds ?? 0,
    };
  });
  const sum = week.reduce(
    (total, d) => ({
      planned: total.planned + d.planned,
      real: total.real + d.real,
      count: total.count + d.blocks.length,
      done: total.done + d.done,
    }),
    { planned: 0, real: 0, count: 0, done: 0 },
  );
  const max = Math.max(3600, ...week.flatMap((d) => [d.planned, d.real]));
  const pc = (n: number) => (n > 0 ? Math.max(2, (n / max) * 100) + "%" : "0");
  return (
    <section className="glass plan-panel agenda-week">
      <header>
        <h2>
          <CalendarDays size={17} />
          {formatDate(dates[0])} – {formatDate(dates[6])}
        </h2>
        <div className="week-totals">
          <span>
            <i />
            {t("계획")} <b>{duration(sum.planned)}</b>
          </span>
          <span>
            <i />
            {t("집중")} <b>{duration(sum.real)}</b>
          </span>
          <span>
            <CheckCheck size={14} />
            {t("완료")}{" "}
            <b>
              {sum.done} / {sum.count}
            </b>
          </span>
        </div>
      </header>
      <div className="week-strip">
        {week.map(({ day, planned, real, blocks, done }) => (
          <button
            type="button"
            key={day}
            aria-pressed={day === plan.day}
            aria-current={day === plan.today ? "date" : undefined}
            aria-label={
              formatDate(day, "long") +
              " " +
              t("계획") +
              " " +
              duration(planned) +
              " " +
              t("집중") +
              " " +
              duration(real)
            }
            disabled={actions.busy || day > "2199-12-31" || day < "1900-01-01"}
            onClick={() => actions.read(day)}
          >
            <span>
              <time dateTime={day}>
                {dayName(day)} <b>{Number(day.slice(-2))}</b>
              </time>
              {blocks.some((b) => b.category === "exam") ? (
                <GraduationCap size={15} />
              ) : blocks.length > 0 ? (
                <small>
                  {done}/{blocks.length}
                </small>
              ) : null}
            </span>
            <div aria-hidden="true">
              <i style={{ width: pc(planned) }} />
              <i style={{ width: pc(real) }} />
            </div>
            <span data-planned={!real && planned > 0}>
              {real ? duration(real) : planned ? duration(planned) : "—"}
            </span>
          </button>
        ))}
      </div>
      {plan.day <= plan.today && (
        <button type="button" className="agenda-line" onClick={onLine} disabled={actions.busy}>
          <PenLine size={16} />
          <b>{plan.day === plan.today ? t("오늘의 한 줄") : t("{0}의 한 줄", [formatDate(plan.day)])}</b>
          <span title={line}>{line || t("한 줄 작성")}</span>
          {line ? <Pencil size={14} /> : <Plus size={16} />}
        </button>
      )}
    </section>
  );
}

function FocusTiles({ plan, items, study }: { plan: Planner; items: Block[]; study: StudyLaunch }) {
  const planned = blockMinutes(items);
  const { seconds = 0, sessions = 0, review = 0 } = plan.days[plan.day] ?? {};
  const slots = tenMinuteRows(seconds, planned);
  const future = plan.day > plan.today;
  return (
    <section className="glass plan-panel agenda-actual">
      <header>
        <h2>
          <Timer size={17} />
          {t(future ? "계획 시간" : "공부 시간")}
        </h2>
        {plan.day === plan.today && (
          <button type="button" onClick={() => study()} className="plan-text">
            {t("타이머")}
            <ArrowRight size={14} />
          </button>
        )}
      </header>
      <div className="agenda-track">
        <strong>{future ? duration(planned * 60) : duration(seconds)}</strong>
        {!future && (
          <span>
            {t("계획")} {duration(planned * 60)}
          </span>
        )}
      </div>
      <div className="study-squares" aria-hidden>
        {slots.map((hour, i) => (
          <div key={i}>
            {hour.map(({ goal, part }, j) => (
              <div key={j}>
                <i style={{ width: goal * 100 + "%" }} />
                <b style={{ width: part * 100 + "%" }} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="agenda-note">
        <span>{t("한 칸에 10분")}</span>
        <span>
          {planned > 0 && !future
            ? seconds >= planned * 60
              ? t("계획 시간 달성")
              : t("{0} 남음", [duration(planned * 60 - seconds)])
            : future
              ? null
              : t("누적 시간")}
        </span>
      </div>
      {!future && seconds > 0 && (
        <div className="agenda-facts">
          <span>
            {t("학습 횟수")} <b>{t("{0}회", [sessions])}</b>
          </span>
          <span>
            {t("복습")} <b>{duration(review)}</b>
          </span>
        </div>
      )}
      {!future && plan.daySubjects.length > 0 && (
        <div className="agenda-subjects">
          {plan.daySubjects.map((s) => (
            <div key={s.title}>
              <span>{s.title || t("개인 학습")}</span>
              <b>{duration(s.seconds)}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
function LinkPanel({ plan, actions, edit }: PlanView & { edit: Edit }) {
  const { data, openEvent } = useCalix();
  const date = plan.day;
  const [filter, setFilter] = useState<"upcoming" | "backlog" | "exam">("upcoming");
  const dates = weekDays(date);
  const lo = dates[0],
    hi = dates[6];
  const upcoming = data.events
    .filter((e) => !e.completed && e.due_at && Number.isFinite(Date.parse(e.due_at)))
    .filter((e) => {
      const d = dateKey(e.due_at!);
      return d >= lo && d <= hi;
    })
    .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
  const options = [
    ["upcoming", "이번 주 마감", upcoming.length],
    ["backlog", "미룬 계획", plan.backlog.length],
    ["exam", "시험", plan.upcomingExams.length],
  ] as const;
  return (
    <section className="glass plan-panel agenda-links">
      <div className="plan-filters" role="group" aria-label={t("일정")}>
        {options.map(([id, label, count]) => (
          <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {t(label)}
            {count > 0 && (
              <span>
                {count}
                {(id === "backlog" && count === 20) || (id === "exam" && count === 12) ? "+" : ""}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="agenda-linked">
        {filter === "upcoming" ? (
          upcoming.length ? (
            upcoming.map((e) => (
              <div key={e.key}>
                <button className="plan-link-name" type="button" onClick={() => openEvent(e.key)}>
                  <small>
                    <CalendarClock size={13} />
                    {dueText(e.due_at)} {e.course_name}
                  </small>
                  <b>{e.title}</b>
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={t("계획에 추가")}
                  title={t("계획에 추가")}
                  onClick={() =>
                    edit({
                      subject: (e.course_name ?? "").slice(0, 48),
                      title: e.title.slice(0, 96),
                      category: e.kind === "assignment" ? "assignment" : "study",
                      color: "sky",
                    })
                  }
                >
                  <Plus size={16} />
                </button>
              </div>
            ))
          ) : (
            <p className="plan-hint">{t("이번 주 마감 없음")}</p>
          )
        ) : filter === "exam" ? (
          <>
            {plan.upcomingExams.map((b) => (
              <div key={b.id}>
                <button className="plan-link-name" type="button" onClick={() => actions.read(b.day)}>
                  <small>
                    <strong>{examText(plan.today, b.day)}</strong>
                    {formatDate(b.day)} {b.at}
                  </small>
                  <b>{titleOf(b)}</b>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title={t("수정")}
                  aria-label={t("수정")}
                  onClick={() => edit(b)}
                >
                  <Pencil size={15} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="plan-text"
              onClick={() => edit({ category: "exam", color: "rose", priority: true })}
            >
              <Plus size={15} />
              {t("시험 추가")}
            </button>
          </>
        ) : plan.backlog.length ? (
          plan.backlog.map((b) => (
            <div key={b.id}>
              <button className="plan-link-name" type="button" onClick={() => edit(b)}>
                <small>
                  {formatDate(b.day)} {b.at}
                </small>
                <b>{titleOf(b)}</b>
              </button>
              <button
                type="button"
                className="plan-text"
                disabled={actions.busy}
                onClick={() => void actions.save("block", { id: b.id, day: date, at: "" })}
              >
                <CornerDownRight size={13} />
                {t("가져오기")}
              </button>
            </div>
          ))
        ) : (
          <p className="plan-hint">{t("미룬 계획 없음")}</p>
        )}
      </div>
    </section>
  );
}

function StudyList({ plan, actions, edit, study, items }: Show & { edit: Edit; items: Block[] }) {
  const [limit, setLimit] = useState(15);
  const [onlyActive, setOnlyActive] = useState(false);
  const future = plan.day > plan.today;
  const yesterday = checkIn(plan, addDays(plan.day, -1));
  const displayed = items.filter((item) => !onlyActive || !item.done);
  return (
    <section className="glass plan-panel agenda-list">
      <header>
        <h2>
          <ListChecks size={18} />
          {plan.day === plan.today ? t("오늘의 계획") : formatDate(plan.day, "long")}
        </h2>
        <span>
          {t("완료")} {countDone(items)} / {items.length}
        </span>
        {items.length > 0 && (
          <button
            className="plan-pin"
            type="button"
            aria-pressed={onlyActive}
            onClick={() => setOnlyActive(!onlyActive)}
          >
            {t("남은 계획")}
          </button>
        )}
      </header>
      {yesterday.tomorrow && (
        <button
          type="button"
          className="agenda-memo"
          onClick={() =>
            edit({ title: yesterday.tomorrow.split("\n")[0].slice(0, 96), note: yesterday.tomorrow })
          }
        >
          <NotebookPen size={15} />
          <span>
            <small>{t("어제 남긴 메모")}</small>
            {yesterday.tomorrow}
          </span>
          <Plus size={15} />
        </button>
      )}
      {items.length === 0 ? (
        <button type="button" className="plan-empty empty-block" onClick={() => edit({})}>
          <ListChecks size={28} />
          {t("첫 공부 계획 추가")}
        </button>
      ) : displayed.length === 0 ? (
        <div className="plan-empty">
          <CircleCheckBig size={28} />
          {t("모든 계획 완료")}
        </div>
      ) : (
        <div className="agenda-entries">
          {displayed.slice(0, limit).map((item) => {
            const Icon = modeIcons[item.category];
            const conflict = blockConflicts(item, items);
            return (
              <div className="agenda-entry" key={item.id} data-tone={item.color} data-done={item.done}>
                <div
                  className="entry-time"
                  data-conflict={!!conflict.length}
                  title={
                    conflict.length
                      ? t("시간이 겹치는 계획") + "  " + conflict.map((b) => b.title).join(", ")
                      : undefined
                  }
                >
                  <time>{item.at || t("자율")}</time>
                  {item.at && item.duration > 0 ? (
                    <small>{clockTime(minutes(item.at) + item.duration)}</small>
                  ) : null}
                </div>
                <button
                  className="block-toggle"
                  type="button"
                  aria-pressed={item.done}
                  aria-label={item.title + " " + t("완료")}
                  disabled={actions.busy || future}
                  onClick={() => void actions.save("block", { id: item.id, done: !item.done })}
                >
                  {item.done ? <Check size={14} /> : <Circle size={15} />}
                </button>
                <button
                  className="block-main"
                  type="button"
                  onClick={() => edit(item)}
                  title={t("공부 계획 수정")}
                >
                  <span className="entry-caption">
                    <span>
                      <Icon size={13} />
                      {t(blockModes[item.category])}
                    </span>
                    {item.subject && <b>{item.subject}</b>}
                    {item.duration > 0 && <span>{duration(item.duration * 60)}</span>}
                  </span>
                  <strong>{item.title}</strong>
                  {item.note && <small>{item.note}</small>}
                </button>
                <div className="entry-actions">
                  {!future && (
                    <button
                      type="button"
                      className="icon-button entry-start"
                      title={t("학습 타이머로 열기")}
                      aria-label={t("학습 타이머로 열기")}
                      onClick={() => study(item)}
                    >
                      <Play size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-button"
                    title={t("복사")}
                    aria-label={t("복사")}
                    onClick={() => edit({ ...item, id: undefined, done: false, at: "" })}
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button plan-priority"
                    title={t("먼저 할 일")}
                    aria-label={t("먼저 할 일")}
                    aria-pressed={!!item.priority}
                    disabled={actions.busy}
                    onClick={() => void actions.save("block", { id: item.id, priority: !item.priority })}
                  >
                    <Star size={15} fill={item.priority ? "currentColor" : "none"} />
                  </button>
                </div>
              </div>
            );
          })}
          {limit < displayed.length && (
            <button type="button" className="plan-text" onClick={() => setLimit((n) => n + 15)}>
              {t("더 보기")}
            </button>
          )}
        </div>
      )}
      <footer className="agenda-footer">
        {items.length > 0 && (
          <button type="button" className="plan-text" onClick={() => edit({})}>
            <Plus size={15} />
            {t("계획 추가")}
          </button>
        )}
        <button
          type="button"
          className="plan-text"
          onClick={() => edit({ category: "exam", priority: true, color: "rose" })}
        >
          <GraduationCap size={15} />
          {t("시험 추가")}
        </button>
        <button
          type="button"
          className="plan-text"
          onClick={() => edit({ category: "review", color: "iris" })}
        >
          <RotateCcw size={14} />
          {t("복습 추가")}
        </button>
      </footer>
    </section>
  );
}
export function Agenda(view: Show & { openMemos: () => void }) {
  const { plan, actions } = view;
  const [editing, edit] = useState<Partial<Block>>();
  const [copy, chooseCopy] = useState(false);
  const [daily, writeDaily] = useState<Moment>();
  const { day, today } = plan;
  const week = weekDays(day);
  const last = plan.blocks.filter((b) => b.day < week[0]);
  const items = sortedBlocks(plan);
  const entry = checkIn(plan);
  const maxDate = "2199-12-31",
    minDate = "1900-01-01";
  return (
    <>
      <div className="plan-tools agenda-tools">
        <div className="plan-day">
          <button
            className="icon-button"
            type="button"
            disabled={actions.busy || addDays(day, -7) < minDate}
            title={t("이전 주")}
            aria-label={t("이전 주")}
            onClick={() => actions.read(addDays(day, -7))}
          >
            <ChevronLeft size={17} />
          </button>
          <DateField
            label={t("날짜 선택")}
            disabled={actions.busy}
            value={day}
            onChange={(value) => actions.read(value)}
          />
          <button
            className="icon-button"
            type="button"
            disabled={actions.busy || addDays(day, 7) > maxDate}
            title={t("다음 주")}
            aria-label={t("다음 주")}
            onClick={() => actions.read(addDays(day, 7))}
          >
            <ChevronRight size={17} />
          </button>
          <button type="button" disabled={actions.busy || day === today} onClick={() => actions.read(today)}>
            {t("오늘")}
          </button>
        </div>
        <div className="plan-inline">
          {last.length > 0 && (
            <button type="button" disabled={actions.busy} onClick={() => chooseCopy(true)}>
              <CopyPlus size={15} />
              {t("지난주에서 가져오기")}
            </button>
          )}
          <button type="button" className="primary" disabled={actions.busy} onClick={() => edit({})}>
            <Plus size={16} />
            {t("계획 추가")}
          </button>
        </div>
      </div>
      <WeekStrip {...view} onLine={() => writeDaily({ part: "oneLine" })} />
      <div className="agenda-layout">
        <div>
          <StudyList {...view} key={day} items={items} edit={edit} />
          {day <= today && (
            <div className="glass agenda-moments">
              <button type="button" className="plan-text" onClick={() => writeDaily({ part: "weather" })}>
                <WeatherBadge entry={entry} />
              </button>
              <button type="button" className="plan-text" onClick={() => writeDaily({ part: "mood" })}>
                <MoodBadge entry={entry} />
              </button>
              <button type="button" className="plan-text" onClick={() => writeDaily({ part: "note" })}>
                <span>{entry.note || t("하루 메모")}</span>
                <Pencil size={14} />
              </button>
            </div>
          )}
        </div>
        <div>
          <FocusTiles plan={plan} items={items} study={view.study} />
          <LinkPanel {...view} edit={edit} />
        </div>
      </div>
      <PlannerMemos plan={plan} actions={actions} openMemos={view.openMemos} />
      {editing && (
        <BlockEditor
          {...view}
          initial={editing}
          close={() => {
            edit(undefined);
            actions.clear();
          }}
        />
      )}
      {copy && (
        <CopyWeek
          {...view}
          initial={last}
          close={() => {
            chooseCopy(false);
            actions.clear();
          }}
        />
      )}
      {daily && (
        <LogEditor
          {...view}
          target={daily}
          close={() => {
            writeDaily(undefined);
            actions.clear();
          }}
        />
      )}
    </>
  );
}
