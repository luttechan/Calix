import { useWeekStart } from "./WeekBeginning";
import { weekOrders } from "./weekOrder";
import { useDayInk, weekdayInk } from "./calendarInk";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type DragEvent,
  type ReactNode,
  type HTMLAttributes,
} from "react";
import {
  AlarmClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns3,
  Flag,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid2X2,
  GripVertical,
  ListPlus,
  Plus,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { Modal, useDraftExit } from "./App";
import { t } from "./i18n";
import { rpc } from "./bridge";
import { plannedActivity } from "./focusState";
import { FocusFrom } from "./TodayDesk";
import { PlanError, ColorPicker } from "./PlannerControls";
import { BlockEditor } from "./PlannerBlock";
import { DateField } from "./ChecklistDeadline";
import {
  addDays,
  clockTime,
  duration,
  formatDate,
  minutes,
  weekDays,
  type Block,
  type Color,
  type PlanView,
} from "./plannerData";
import { monthName, neighborMonth, weekdayName } from "./gardenDates";
import {
  placement,
  quadrants,
  nextGap,
  canPlace,
  inWindow,
  byOrder,
  monthDays,
  type MonthBoard,
  type BoardMode,
  type Folder as Project,
} from "./projectData";
import "./project-board.css";

type Pick = Partial<Block> & { id?: string };
const views = [
  ["matrix", "우선순위", Grid2X2],
  ["week", "요일별", Columns3],
  ["day", "시간별", Clock3],
  ["month", "월간", CalendarDays],
] as const;
const between = (day: string) => day >= "1900-01-01" && day <= "2199-12-31";
const plural = (n: number) => t("{0}개", [n]);
const sortTime = (a: Block, b: Block) =>
  (a.at || "99").localeCompare(b.at || "99") || byOrder(a, b);
const byProject = (b: Block, f: string | undefined) =>
  f === undefined || (b.project || "") === f;

function BoardTask({
  item,
  edit,
  mini,
  save,
  disabled,
  send,
}: {
  item: Block;
  edit: (b: Block) => void;
  mini?: boolean;
  save: (row: Pick) => void;
  disabled: boolean;
  send: (id: string) => void;
}) {
  const { source, source_id } = plannedActivity(item);
  const meta = [
    mini ? "" : formatDate(item.day, "small"),
    item.project || item.subject,
    item.at,
    item.duration ? duration(item.duration * 60) : "",
  ]
    .filter(Boolean)
    .join(" / ");
  return (
    <article
      className="grid-job"
      data-color={item.color}
      data-done={item.done}
      data-compact={mini || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/x-calix-plan", item.id);
        e.dataTransfer.effectAllowed = "move";
        send(item.id);
      }}
      onDragEnd={() => send("")}
    >
      <button
        className="job-complete"
        type="button"
        disabled={disabled}
        aria-pressed={item.done}
        aria-label={item.title + " " + t("완료")}
        onClick={() => save({ id: item.id, done: !item.done })}
      >
        {item.done && <Check size={14} />}
      </button>
      <button
        type="button"
        className="job-name"
        title={[item.title, meta].filter(Boolean).join("\n")}
        onClick={() => edit(item)}
      >
        <strong>{item.title}</strong>
        <small>
          {item.priority && <Star size={12} fill="currentColor" />}
          {item.urgent && <AlarmClock size={13} />}
          <span>{meta || formatDate(item.day)}</span>
        </small>
      </button>
      {!mini && !item.done && (
        <FocusFrom
          small
          source={source}
          id={source_id}
          title={item.title}
          details={{ category: item.category, subject: item.subject }}
        />
      )}
      {!mini && <GripVertical size={15} className="job-grip" />}
    </article>
  );
}

const keyFor = (day: string, rev: string) => day.slice(0, 7) + "/" + rev;
type BoardView = { key: string; data: MonthBoard };
export function ProjectFlow({ plan, actions, close }: PlanView & { close: () => void }) {
  const [day, visit] = useState(plan.day);
  const dateInk=useDayInk(day);
  const origin = useWeekStart();
  const [mode, view] = useState<BoardMode>("matrix");
  const [folder, select] = useState<string>();
  const [draft, write] = useState("");
  const [project, name] = useState("");
  const [color, tint] = useState<Color>("mint");
  const [creating, expand] = useState(false);
  const [important, star] = useState(false);
  const [urgent, rush] = useState(false);
  const [at, time] = useState("");
  const [board, show] = useState<BoardView>();
  const [editing, edit] = useState<Pick>();
  const [missing, fail] = useState("");
  const [notice, say] = useState("");
  const [reload, refresh] = useState(0);
  const dragged = useRef("");
  const [over, lift] = useState("");
  const [pending, selectMove] = useState<Block>();
  const quick = useRef<HTMLInputElement>(null);
  const key = keyFor(day, plan.rev);
  const week = weekDays(day);
  // Keep the old cells painted during a same-month save. Only accept a
  // result matching this plan's revision. A new month has a separate key.
  useEffect(() => {
    let live = true;
    fail("");
    rpc<MonthBoard>("planner.board", { day, rev: plan.rev })
      .then((data) => {
        if (live) show({ data, key });
      })
      .catch((e) => {
        if (live) fail((e as Error).message || t("불러오지 못했습니다."));
      });
    return () => {
      live = false;
    };
  }, [key, reload]);
  const visible = board?.key.slice(0, 7) === day.slice(0, 7) ? board.data : undefined;
  const rows = visible?.blocks || [];
  const folders = visible?.projects || [];

  const busy = actions.busy || board?.key !== key;
  const exit = useDraftExit(
    close,
    () => !!(draft.trim() || (project.trim() && creating)),
    actions.busy,
  );
  const current = folder === undefined ? t("전체") : folder || t("미분류");
  const range = inWindow(rows, day, mode);
  const tasks = range.filter((b) => byProject(b, folder)).sort(byOrder);
  const done = tasks.filter((b) => b.done).length;
  const targetFolder = creating ? project.trim() : folder || "";
  const theme =
    folders.find((f) => f.name === targetFolder)?.color ?? (creating ? color : "mint");
  const nav = (d: string) => {
    if (!between(d) || actions.busy) return;
    visit(d);
    say("");
    lift("");
    selectMove(undefined);
  };
  const neighbor = (n: number) =>
    mode === "month" ? neighborMonth(day, n) : addDays(day, (mode === "day" ? 1 : 7) * n);
  async function save(row: Pick) {
    if (busy) return;
    say("");
    if (await actions.save("block", row)) selectMove(undefined);
  }
  function fill(p: Project | undefined) {
    expand(false);
    name("");
    select(p?.name);
    selectMove(undefined);
    say("");
  }
  function addFields(): Pick {
    return {
      title: draft.trim(),
      day,
      at,
      color: theme,
      priority: important,
      urgent,
      project: targetFolder,
      duration: at ? 30 : 0,
    };
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !draft.trim() || (creating && !targetFolder)) return;
    const issue = canPlace(rows, { id: "", day, duration: 30, at }, plan.today);
    if (issue) {
      say(t(issue));
      return;
    }
    say("");
    if (await actions.save("block", addFields())) {
      if (creating) fill({ name: targetFolder, color: theme });
      time("");
      write("");
      star(false);
      rush(false);
      requestAnimationFrame(() => quick.current?.focus());
    }
  }
  function create(initial: Pick) {
    edit({ ...addFields(), duration: 30, ...initial });
  }
  const person = (item: Block, mini = false) => (
    <BoardTask
      key={item.id}
      item={item}
      mini={mini}
      disabled={busy || item.day > plan.today}
      edit={edit}
      save={save}
      send={(id) => {
        dragged.current = id;
        lift("");
      }}
    />
  );
  const place = (row: Block, delta: Pick) => {
    if (delta.at && !row.duration) delta = { ...delta, duration: 30 };
    const item = { ...row, ...delta };
    if (item.day !== row.day || item.at !== row.at) {
      const issue = canPlace(rows, item, plan.today);
      if (issue) {
        say(t(issue));
        return;
      }
    }
    void save({ id: row.id, ...delta });
  };
  function target(id: string, patch: Pick) {
    const drag = (e: DragEvent) => {
      if (dragged.current && !busy) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        lift(id);
      }
    };
    return {
      "data-over": over === id || undefined,
      onDragOver: drag,
      onDragEnter: drag,
      onDragLeave: (e: DragEvent) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          lift("");
      },
      onDrop: (e: DragEvent) => {
        const job = rows.find((b) => b.id === dragged.current);
        lift("");
        dragged.current = "";
        if (!job || busy || e.dataTransfer.getData("text/x-calix-plan") !== job.id) return;
        e.preventDefault();
        place(job, patch);
      },
    };
  }
  const nameInput = creating && (
    <div className="flow-folder-form">
      <input
        aria-label={t("프로젝트 이름")}
        value={project}
        maxLength={48}
        placeholder={t("새 프로젝트 이름")}
        onChange={(e) => name(e.target.value)}
        data-initial-focus
        autoFocus
      />
      <ColorPicker color={theme} choose={tint} />
      <button
        type="button"
        aria-label={t("취소")}
        className="icon-button"
        onClick={() => {
          name("");
          expand(false);
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
  const shift = (n: number) => (
    <button
      type="button"
      className="icon-button"
      aria-label={t(n < 0 ? "이전" : "다음")}
      disabled={!between(neighbor(n)) || actions.busy}
      onClick={() => nav(neighbor(n))}
    >
      {n < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
    </button>
  );
  return (
    <Modal
      title={t("프로젝트")}
      className="garden-world project-flow"
      beforeClose={exit.beforeClose}
      onClose={close}
      headerActions={
        <div className="garden-segment project-modes">
          {views.map(([key, s, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={mode === key}
              onClick={() => {
                view(key);
                selectMove(undefined);
                say("");
              }}
            >
              <Icon size={14} />
              {t(s)}
            </button>
          ))}
        </div>
      }
    >
      <div className="flow-window">
        <aside className="flow-rail" aria-label={t("프로젝트 필터")}>
          <button
            className="flow-create"
            type="button"
            aria-pressed={creating}
            onClick={() => {
              expand(!creating);
              say("");
            }}
          >
            <FolderPlus size={16} />
            {t("새 프로젝트")}
          </button>
          <div>
            <button
              type="button"
              aria-pressed={folder === undefined}
              onClick={() => fill(undefined)}
            >
              <FolderOpen size={16} />
              <b>{t("전체")}</b>
              <small>{range.length}</small>
            </button>
            {[{ name: "", color: "mint" as const }, ...folders].map((f) => (
              <button
                type="button"
                key={f.name}
                data-color={f.color}
                title={f.name || t("미분류")}
                aria-pressed={folder === f.name}
                onClick={() => fill(f)}
                {...target("f-" + f.name, { project: f.name, color: f.color })}
              >
                <Folder size={15} />
                <b>{f.name || t("미분류")}</b>
                <small>{range.filter((b) => byProject(b, f.name)).length}</small>
              </button>
            ))}
          </div>
          <footer>
            <div>
              <span>{t("완료")}</span>
              <b>
                {done} / {tasks.length}
              </b>
            </div>
            <progress value={done} max={Math.max(1, tasks.length)} aria-label={t("완료")} />
          </footer>
        </aside>
        <div className="flow-main">
          <div className="flow-dates">
            {shift(-1)}
            <strong>
              {mode === "month"
                ? monthName(day)
                : mode === "day"
                  ? formatDate(day, "long")
                  : formatDate(week[0]) + " – " + formatDate(week[6])}
            </strong>
            {shift(1)}
            <button
              type="button"
              onClick={() => nav(plan.today)}
              disabled={actions.busy || day === plan.today}
            >
              {t("오늘")}
            </button>
            <small title={current}>{current}</small>
            <button type="button" disabled={busy} onClick={() => create({})}>
              <ListPlus size={16} />
              {t("상세 입력")}
            </button>
          </div>
          {missing && (
            <div className="flow-warning" role="alert">
              {t(missing)}
              <button
                type="button"
                onClick={() => {
                  actions.read();
                  refresh((x) => x + 1);
                }}
              >
                {t("다시 시도")}
              </button>
            </div>
          )}
          {notice && (
            <p className="flow-warning" role="alert">
              {notice}
            </p>
          )}
          <PlanError actions={actions} inline />
          <form className="flow-new" onSubmit={submit}>
            {nameInput}
            <div data-color={theme}>
              <Plus size={16} />
              <input
                placeholder={t("할 일 추가")}
                aria-label={t("할 일 추가")}
                ref={quick}
                value={draft}
                maxLength={96}
                onChange={(e) => write(e.target.value)}
              />
              <button
                type="button"
                title={t("중요")}
                aria-label={t("중요")}
                aria-pressed={important}
                onClick={() => star(!important)}
              >
                <Star size={17} />
              </button>
              <button
                type="button"
                title={t("긴급")}
                aria-label={t("긴급")}
                aria-pressed={urgent}
                onClick={() => rush(!urgent)}
              >
                <AlarmClock size={17} />
              </button>
              <DateField
                value={day}
                maxDate="2199-12-31"
                label={t("날짜 선택")}
                disabled={actions.busy}
                onChange={nav}
              />
              <input
                type="time"
                aria-label={t("시작 시간")}
                value={at}
                onChange={(e) => time(e.target.value)}
              />
              <button
                type="submit"
                className="primary"
                disabled={busy || !draft.trim() || (creating && !project.trim())}
              >
                {t("추가")}
              </button>
            </div>
          </form>
          <div className="flow-scroll" aria-busy={busy}>
            {!visible && !missing && (
              <div role="status" className="plan-placeholder">
                <i />
                <i />
                <i />
              </div>
            )}
            {visible && mode === "matrix" && (
              <div className="flow-matrix">
                {quadrants.map(({ label, priority, urgent, color }, i) => {
                  const list = tasks.filter((b) => placement(b) === i);
                  return (
                    <section
                      key={i}
                      data-color={color}
                      {...target("q" + i, { priority, urgent })}
                    >
                      <header>
                        <Flag size={15} />
                        <h3>{t(label)}</h3>
                        <small>{list.length}</small>
                        <button
                          type="button"
                          aria-label={t(label) + " / " + t("추가")}
                          className="icon-button"
                          disabled={busy}
                          onClick={() => create({ priority, urgent })}
                        >
                          <Plus size={16} />
                        </button>
                      </header>
                      <div>
                        {list.map((b) => person(b))}
                        {!list.length && (
                          <button
                            className="flow-empty"
                            type="button"
                            disabled={busy}
                            onClick={() => create({ priority, urgent })}
                          >
                            <Plus size={15} />
                            {t("할 일 추가")}
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
            {visible && mode === "week" && (
              <div className="flow-week">
                {week.map((d) => {
                  const list = tasks.filter((b) => b.day === d).sort(sortTime);
                  return (
                    <section
                      key={d}
                      data-on={day === d || undefined}
                      data-today={plan.today === d || undefined}
                      {...target(d, { day: d })}
                    >
                      <button
                        type="button"
                        className="week-pick"
                        onClick={() => {
                          nav(d);
                          view("day");
                        }}
                        disabled={!between(d)}
                      >
                        <span data-calendar-ink={dateInk(d)}>{weekdayName(d)}</span>
                        <strong data-calendar-ink={dateInk(d)}>{+d.slice(-2)}</strong>
                        <small>{plural(list.length)}</small>
                      </button>
                      {list.map((b) => person(b, true))}
                      <button
                        type="button"
                        className="flow-empty"
                        disabled={busy || !between(d)}
                        aria-label={formatDate(d) + " " + t("추가")}
                        onClick={() => create({ day: d })}
                      >
                        <Plus size={16} />
                      </button>
                    </section>
                  );
                })}
              </div>
            )}
            {visible && mode === "day" && (
              <DayList
                day={day}
                all={rows}
                tasks={tasks}
                open={create}
                select={selectMove}
                choice={pending}
                place={place}
                busy={busy}
                person={person}
                target={target}
              />
            )}
            {visible && mode === "month" && (
              <div className="flow-month">
                {weekOrders[origin].map(i => (
                  <small key={i} data-calendar-ink={weekdayInk(i)}>{weekdayName(week[i])}</small>
                ))}
                {monthDays(day,origin).map((d) => {
                  const list = rows
                    .filter((b) => b.day === d && byProject(b, folder))
                    .sort(sortTime);
                  return (
                    <button
                      type="button"
                      key={d}
                      disabled={busy || !between(d)}
                      {...target(d, { day: d })}
                      onClick={() => {
                        nav(d);
                        view("day");
                      }}
                      aria-pressed={day === d}
                      data-adjacent={d.slice(0, 7) !== day.slice(0, 7) || undefined}
                      data-today={plan.today === d || undefined}
                      title={[formatDate(d), ...list.map((b) => b.title)].join("\n")}
                    >
                      <div>
                        <time data-calendar-ink={dateInk(d)}>{+d.slice(-2)}</time>
                        {list.length > 2 && <small>+{list.length - 2}</small>}
                      </div>
                      {list.slice(0, 2).map((b) => (
                        <span data-color={b.color} key={b.id} data-done={b.done}>
                          {b.title}
                        </span>
                      ))}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      {editing && (
        <BlockEditor
          plan={{ ...plan, blocks: rows }}
          actions={actions}
          initial={editing}
          projects={folders}
          onSaved={() => {
            if (!editing.id) {
              select(undefined);
              write("");
              time("");
              star(false);
              rush(false);
              expand(false);
              name("");
            }
          }}
          close={() => {
            edit(undefined);
            actions.clear();
          }}
        />
      )}
      {exit.confirmation}
    </Modal>
  );
}

function DayList({
  day,
  all,
  tasks,
  open,
  select,
  choice,
  place,
  busy,
  person,
  target,
}: {
  day: string;
  all: Block[];
  tasks: Block[];
  open: (p: Pick) => void;
  select: (task?: Block) => void;
  choice?: Block;
  place: (item: Block, p: Pick) => void;
  busy: boolean;
  person: (b: Block, mini?: boolean) => ReactNode;
  target: (id: string, p: Pick) => HTMLAttributes<HTMLElement>;
}) {
  const [stamp, when] = useState("");
  const show = (item: Block) => {
    when(item.at || nextGap(all, day, item.duration || 30));
    select(item);
  };
  const listed = tasks.slice().sort(sortTime);
  const gap = nextGap(all, day, 30);
  const groups = [
    ["시간 미정", -1, 0],
    ["새벽", 0, 360],
    ["오전", 360, 720],
    ["오후", 720, 1080],
    ["저녁", 1080, 1440],
  ] as const;
  return (
    <div className="flow-hours">
      <header>
        {choice ? (
          <>
            <strong>{choice.title}</strong>
            <input
              type="time"
              value={stamp}
              onChange={(e) => when(e.target.value)}
              aria-label={t("배치할 시각")}
            />
            <button
              type="button"
              disabled={busy || !stamp}
              className="primary"
              onClick={() => place(choice, { at: stamp })}
            >
              {t("시간 지정")}
            </button>
            {choice.at && (
              <button type="button" disabled={busy} onClick={() => place(choice, { at: "" })}>
                {t("시각 지우기")}
              </button>
            )}
            <button
              type="button"
              aria-label={t("취소")}
              className="icon-button"
              onClick={() => select()}
            >
              <X size={15} />
            </button>
          </>
        ) : (
          <>
            <strong>{t("공부 계획")}</strong>
            <button
              type="button"
              disabled={busy || !gap}
              onClick={() => open({ day, at: gap })}
            >
              <Sparkles size={15} />
              {t("빈 시간에 추가")} {gap}
            </button>
          </>
        )}
      </header>
      <div className="flow-groups">
        {groups.map(([name, start, end]) => {
          const list = listed.filter((b) =>
            b.at ? minutes(b.at) >= start && minutes(b.at) < end : start === -1,
          );
          if (!list.length && start === 0) return null;
          const at = start < 0 ? "" : clockTime(start === 360 ? 540 : start);
          return (
            <section key={start} {...target("h" + start, { day, at })}>
              <header>
                <h3>{t(name)}</h3>
                {start >= 0 && (
                  <small>
                    {clockTime(start)} – {clockTime(end)}
                  </small>
                )}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={t(name) + " " + t("계획 추가")}
                  className="icon-button"
                  onClick={() => open({ day, at })}
                >
                  <Plus size={16} />
                </button>
              </header>
              <div>
                {list.map((row) => (
                  <div className="hour-job" key={row.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => show(row)}
                      aria-pressed={row.id === choice?.id}
                      title={t("시간 지정")}
                    >
                      {row.at || t("시간 지정")}
                    </button>
                    {person(row)}
                  </div>
                ))}
                {!list.length && (
                  <button
                    type="button"
                    className="flow-empty"
                    onClick={() => open({ day, at })}
                  >
                    <Plus size={13} />
                    {t("계획 추가")}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
