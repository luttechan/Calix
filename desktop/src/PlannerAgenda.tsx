import { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  ClipboardList,
  Copy,
  CopyPlus,
  CornerDownLeft,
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
  SlidersHorizontal,
} from "lucide-react";
import { FocusFrom, activeDayTask, dueDay } from "./TodayDesk";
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
  weekDays,
  type Block,
  type PlanView,
  type StudyLaunch,
} from "./plannerData";
import { PlannerTimeline } from "./PlannerTimeline";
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

function WeekStrip({ plan, actions, close, copy }: PlanView & { close: () => void; copy?: () => void }) {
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
          <button
            type="button"
            className="icon-button"
            aria-label={t("이전 주")}
            disabled={actions.busy || addDays(plan.day, -7) < "1900-01-01"}
            onClick={() => actions.read(addDays(plan.day, -7))}
          >
            <ChevronLeft size={16} />
          </button>
          {formatDate(dates[0])} – {formatDate(dates[6])}
          <button
            type="button"
            className="icon-button"
            aria-label={t("다음 주")}
            disabled={actions.busy || addDays(plan.day, 7) > "2199-12-31"}
            onClick={() => actions.read(addDays(plan.day, 7))}
          >
            <ChevronRight size={16} />
          </button>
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
        {copy && (
          <button type="button" className="plan-text" disabled={actions.busy} onClick={copy}>
            <CopyPlus size={15} />
            {t("지난주에서 가져오기")}
          </button>
        )}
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
            onClick={() => {
              actions.read(day);
              close();
            }}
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
    </section>
  );
}

function LinkPanel({ plan, actions, edit }: PlanView & { edit: Edit }) {
  const { data, openEvent } = useCalix();
  const date = plan.day;
  const [filter, setFilter] = useState<"upcoming" | "backlog" | "exam">();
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
          <button
            type="button"
            key={id}
            aria-expanded={filter === id}
            onClick={() => setFilter(filter === id ? undefined : id)}
          >
            {t(label)}
            {count > 0 && (
              <span>
                {count}
                {(id === "backlog" && count === 20) || (id === "exam" && count === 12) ? "+" : ""}
              </span>
            )}
            <ChevronDown size={14} />
          </button>
        ))}
      </div>
      {filter && (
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
      )}
    </section>
  );
}

type QuickEntry = {
  draft: string;
  setDraft: (value: string) => void;
  details: () => void;
};

function QuickPlan({ plan, actions, draft, setDraft, details }: PlanView & QuickEntry) {
  const field = useRef<HTMLInputElement>(null);
  const submit = async () => {
    const title = draft.trim();
    if (!title || actions.busy) return;
    // An untimed entry is a task, not a scheduled half-hour of study.
    if (await actions.save("block", { day: plan.day, title, duration: 0 })) {
      setDraft("");
      field.current?.focus({ preventScroll: true });
    }
  };
  return (
    <div className="plan-quick" role="group" aria-label={t("계획 추가")}>
      <Plus size={17} aria-hidden />
      <input
        ref={field}
        maxLength={96}
        autoComplete="off"
        aria-label={t("할 일")}
        placeholder={t("할 일 입력")}
        readOnly={actions.busy}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          if (!e.repeat) void submit();
        }}
      />
      <button
        className="plan-quick-detail"
        type="button"
        disabled={actions.busy}
        onClick={details}
        aria-label={t("세부 설정")}
        title={t("세부 설정")}
      >
        <SlidersHorizontal size={15} />
        <span>{t("세부 설정")}</span>
      </button>
      <button
        type="button"
        className="primary"
        disabled={actions.busy || !draft.trim()}
        onClick={() => void submit()}
        aria-label={t("할 일 추가")}
      >
        {t("추가")}
        <CornerDownLeft size={13} />
      </button>
    </div>
  );
}

function StudyList({
  plan,
  actions,
  edit,
  study,
  items,
  ...quick
}: Show & QuickEntry & { edit: Edit; items: Block[] }) {
  const {data,mutate}=useCalix();
  const tasks=data.tasks.filter(x=>activeDayTask(x,plan.day,plan.today));
  const [limit, setLimit] = useState(15);
  const [onlyActive, setOnlyActive] = useState(false);
  const future = plan.day > plan.today;
  const yesterday = checkIn(plan, addDays(plan.day, -1));
  const done = countDone(items);
  const displayed = items.filter((item) => !onlyActive || !item.done);
  return (
    <section className="glass plan-panel agenda-list">
      <header>
        <h2>
          <ListChecks size={20} />
          {t(plan.day === plan.today ? "오늘의 계획" : "공부 계획")}
        </h2>
        {items.length > 0 && (
          <span className="plan-tally" aria-live="polite">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <circle cx="12" cy="12" r="9" pathLength="100" />
              <circle
                cx="12"
                cy="12"
                r="9"
                pathLength="100"
                strokeDasharray={`${(done / items.length) * 100} 100`}
              />
            </svg>
            <b>{done}</b> / {items.length} {t("완료")}
          </span>
        )}
        {done > 0 && (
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
      <QuickPlan plan={plan} actions={actions} {...quick} />
      {tasks.length>0&&<details className="agenda-checks" open={tasks.length<=3}>
        <summary>{t("체크리스트")}<small>{tasks.filter(x=>x.status_kind==="done").length} / {tasks.length}</small></summary>
        <div className="calendar-check">
          {tasks.filter(x=>!onlyActive||x.status_kind==="open").map(task=>
            <div key={task.id}>
              <label><input type="checkbox" checked={task.status_kind==="done"}
                onChange={e=>void mutate("checklist.toggle",{id:task.id,checked:e.target.checked},{quiet:true}).catch(()=>{})}/>
                <span>{task.title}</span></label>
              {!!task.due_at&&dueDay(task)<plan.day&&task.status_kind==="open"&&<small>{t("기한 지남")}</small>}
              {task.status_kind==="open"&&<FocusFrom small title={task.title} onActive={()=>study()}/>}
            </div>)}
        </div>
      </details>}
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
      {items.length > 0 &&
        (displayed.length === 0 ? (
          <div className="plan-clear">
            <CircleCheckBig size={16} />
            {t("모든 계획 완료")}
          </div>
        ) : (
          <div className="agenda-entries">
            {displayed.slice(0, limit).map((item) => {
              const Icon = modeIcons[item.category];
              const conflict = blockConflicts(item, items);
              return (
                <div className="agenda-entry" key={item.id} data-tone={item.color} data-done={item.done}>
                  {item.at && (
                    <div
                      className="entry-time"
                      data-conflict={!!conflict.length}
                      title={
                        conflict.length
                          ? t("시간이 겹치는 계획") + "  " + conflict.map((b) => b.title).join(", ")
                          : undefined
                      }
                    >
                      <time>{item.at}</time>
                      {item.duration > 0 ? (
                        <small>
                          <span className="time-dash">–</span>
                          {clockTime(minutes(item.at) + item.duration)}
                        </small>
                      ) : null}
                    </div>
                  )}
                  <button
                    className="block-toggle"
                    type="button"
                    aria-pressed={item.done}
                    aria-label={item.title + " " + t("완료")}
                    disabled={actions.busy || future}
                    onClick={() => void actions.save("block", { id: item.id, done: !item.done })}
                  >
                    {item.done && <Check size={14} />}
                  </button>
                  <button
                    className="block-main"
                    type="button"
                    onClick={() => edit(item)}
                    title={t("공부 계획 수정")}
                  >
                    <strong>{item.title}</strong>
                    {(item.category !== "study" || item.subject || (item.duration > 0 && !item.at)) && (
                      <span className="entry-caption">
                        {item.category !== "study" && (
                          <span>
                            <Icon size={13} />
                            {t(blockModes[item.category])}
                          </span>
                        )}
                        {item.subject && <b>{item.subject}</b>}
                        {item.duration > 0 && !item.at && <span>{duration(item.duration * 60)}</span>}
                      </span>
                    )}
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
        ))}
      <footer className="agenda-footer">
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

type DayDrafts = {
  draft: string;
  setDraft: (value: string) => void;
};

export function Agenda(view: Show & DayDrafts & { openMemos: () => void }) {
  const { plan, actions, draft, setDraft } = view;
  const [editing, setEditing] = useState<{ item: Partial<Block>; quick?: boolean }>();
  const edit: Edit = (item) => setEditing({ item });
  const [copy, chooseCopy] = useState(false);
  const [weekly, showWeek] = useState(false);
  const [daily, writeDaily] = useState<Moment>();
  const { day, today } = plan;
  const week = weekDays(day);
  const last = plan.blocks.filter((b) => b.day < week[0]);
  const items = sortedBlocks(plan);
  const entry = checkIn(plan);
  const line = entry.oneLine;
  const maxDate = "2199-12-31",
    minDate = "1900-01-01";
  const date = dateFrom(day);
  const month = new Intl.DateTimeFormat(locale(), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  const weekday = new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
  return (
    <>
      <div className="agenda-layout">
        <div className="agenda-notebook">
          <div className="agenda-tools">
            <div className="agenda-cover" aria-hidden="true" />
            <DateField
              label={t("날짜 선택")}
              displayValue={
                <>
                  <small>
                    <CalendarDays size={14} aria-hidden />
                    {month}
                    <ChevronDown size={14} aria-hidden />
                  </small>
                  <time dateTime={day}>{weekday}</time>
                </>
              }
              maxDate={maxDate}
              disabled={actions.busy}
              value={day}
              onChange={(value) => actions.read(value)}
            />
            <div className="agenda-nav">
              <button
                className="icon-button"
                type="button"
                disabled={actions.busy || day <= minDate}
                title={t("이전 날")}
                aria-label={t("이전 날")}
                onClick={() => actions.read(addDays(day, -1))}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="plan-pin"
                type="button"
                disabled={actions.busy || day === today}
                onClick={() => actions.read(today)}
              >
                {t("오늘")}
              </button>
              <button
                className="icon-button"
                type="button"
                disabled={actions.busy || day >= maxDate}
                title={t("다음 날")}
                aria-label={t("다음 날")}
                onClick={() => actions.read(addDays(day, 1))}
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                className="plan-pin agenda-week-button"
                aria-expanded={weekly}
                onClick={() => showWeek(!weekly)}
              >
                {t("주간 보기")}
                <ChevronDown size={14} />
              </button>
            </div>
          </div>
          {weekly && (
            <WeekStrip
              plan={plan}
              actions={actions}
              close={() => showWeek(false)}
              copy={last.length ? () => chooseCopy(true) : undefined}
            />
          )}
          <StudyList
            {...view}
            key={day}
            items={items}
            edit={edit}
            details={() => setEditing({ item: { title: draft }, quick: true })}
          />
          {day <= today && (
            <section className="glass agenda-reflection">
              <button
                type="button"
                className="agenda-line"
                onClick={() => writeDaily({ part: "oneLine" })}
                disabled={actions.busy}
              >
                <PenLine size={16} />
                <b>{day === today ? t("오늘의 한 줄") : t("한 줄 기록")}</b>
                <span title={line}>{line || t("한 줄 작성")}</span>
                {line ? <Pencil size={14} /> : <Plus size={16} />}
              </button>
              <div className="agenda-moments">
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
            </section>
          )}
          <LinkPanel key={"links-" + day} plan={plan} actions={actions} edit={edit} />
          <PlannerMemos plan={plan} actions={actions} openMemos={view.openMemos} />
        </div>
        <PlannerTimeline key={day} plan={plan} items={items} study={view.study} />
      </div>
      {editing && (
        <BlockEditor
          {...view}
          initial={editing.item}
          onSaved={editing.quick ? () => setDraft("") : undefined}
          close={() => {
            setEditing(undefined);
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
