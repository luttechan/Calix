import { dayStamp } from "./dateEra";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  BookText,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FileText,
  FlaskConical,
  GraduationCap,
  ListChecks,
  Mic2,
  NotebookPen,
  Network,
  Pencil,
  Plus,
  Search,
  Square,
  Users,
} from "lucide-react";
import { useDesk, message } from "./researchController";
import { Modal } from "./App";
import { InlineError } from "./InlineError";
import { t } from "./i18n";
import { quickFind } from "./quickFind";
import { formatDate } from "./plannerData";
import {
  byDue,
  clip,
  dueText,
  kindName,
  kinds,
  phases,
  percent,
  statusName,
  type Entry,
  type Kind,
  type Phase,
  type Draft,
} from "./researchData";
import { notesText } from "./researchIO";
import { Empty, EntryActions, Meter, More, PinButton, Small, Status, Topics } from "./ResearchParts";

function DateTag({ row }: { row: Entry }) {
  const { today } = useDesk();
  if (!row.day) return null;
  const dated = row.kind === "note" || row.status === "done";
  return (
    <span className="lab-date" data-late={!dated && row.day < today}>
      <CalendarDays size={13} />
      {dated ? formatDate(row.day, "long") : dueText(row.day, today)}
      {row.at ? " " + row.at : ""}
    </span>
  );
}

function FilterRow({
  q,
  setQ,
  filter,
  setFilter,
  children,
  archive,
  toggle,
}: {
  q: string;
  setQ: (value: string) => void;
  filter?: string;
  setFilter?: (s: string) => void;
  children?: ReactNode;
  archive: boolean;
  toggle: () => void;
}) {
  const { projects } = useDesk();
  return (
    <div className="lab-line lab-record-tools">
      <label className="lab-search">
        <Search size={15} />
        <input
          type="search"
          aria-label={t("연구 기록 검색")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={140}
          placeholder={t("연구 기록 검색")}
        />
      </label>
      {setFilter && (
        <select aria-label={t("연구 과제")} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">{t("모든 과제")}</option>
          {[...projects.values()].map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      )}
      {children}
      <button type="button" aria-pressed={archive} onClick={toggle}>
        {t("보관함")}
      </button>
    </div>
  );
}
export function DetailsCard({ row }: { row: Entry }) {
  const { entries, all, byId, projects, edit, jump, go, exportText, today } = useDesk();
  const project = projects.get(row.project);
  const papers = all.filter((p) => !p.archived && p.project === row.id);
  const attached = [...new Set([...row.links, ...papers.map((p) => p.id)])];
  const labels = {
    question: row.kind === "meeting" ? "안건" : row.type === "experiment" ? "가설과 목표" : "연구 질문",
    method: row.kind === "note" ? "실험 조건과 절차" : "연구 방법",
    finding: row.kind === "meeting" ? "논의 결과" : "주요 결과",
    limits: "한계",
    quote: "인용 구절",
    note: "메모",
    action: "후속 작업",
  };
  const related = entries.filter((e) => !e.archived && e.project === row.id);
  const next =
    !!row.action &&
    entries.find(
      (e) =>
        e.id !== row.id &&
        e.kind === "task" &&
        !e.archived &&
        e.project === (row.kind === "project" ? row.id : row.project) &&
        e.title === clip(row.action.split("\n")[0], 300),
    );
  return (
    <section className="glass lab-details lab-card-detail">
      <div className="lab-line">
        <span className="lab-label">{kindName(row)}</span>
        <span className="lab-flex" />
        {!row.archived && (row.kind === "meeting" || row.kind === "note") && (
          <Small label="연결 노트" onClick={() => go("linked-notes", row.id)}><Network size={15} /></Small>
        )}
        <Small label="텍스트로 저장" onClick={() => void exportText("txt", notesText([row]))}>
          <Download size={15} />
        </Small>
        {!row.archived && <PinButton entry={row} />}
      </div>
      <h3>{row.title}</h3>
      <DateTag row={row} />
      {project && (
        <button type="button" className="lab-plain" onClick={() => jump(project)}>
          {project.title}
          <ChevronRight size={14} />
        </button>
      )}
      {(row.location || row.people || row.topic) && (
        <p className="lab-canvas-text">{[row.topic, row.people, row.location].filter(Boolean).join(" / ")}</p>
      )}
      <Topics tags={row.tags} />
      {row.kind !== "note" && row.kind !== "degree" && !row.archived && <Status entry={row} />}
      <EntryActions compact entry={row} />
      {(Object.keys(labels) as (keyof typeof labels)[]).map((field) =>
        row[field] ? (
          <section key={field} className="lab-idea">
            <h4>{t(labels[field])}</h4>
            <p>{row[field]}</p>
            {field === "action" && !row.archived && (
              <button
                className="lab-plain"
                onClick={() =>
                  next
                    ? jump(next)
                    : edit({
                        kind: "task",
                        project: row.kind === "project" ? row.id : row.project,
                        title: clip(row.action.split("\n")[0], 300),
                        note: row.action,
                        links: row.links,
                        day: today,
                        tags: row.tags,
                      })
                }
              >
                {next ? <ArrowRight size={14} /> : <Plus size={14} />}
                {t(next ? "할 일 보기" : "할 일로 등록")}
              </button>
            )}
          </section>
        ) : null,
      )}
      {!!attached.length && (
        <>
          <h4>
            {t("연결한 논문")} ({attached.length})
          </h4>
          <div className="lab-linked-papers">
            {attached.map((key) => {
              const paper = byId.get(key);
              return (
                <button
                  type="button"
                  key={key}
                  className="lab-relation"
                  disabled={!paper}
                  onClick={() => paper && jump(paper)}
                >
                  <span>{paper?.title || t("연결이 끊긴 논문")}</span>
                  <small>{paper?.author || paper?.year}</small>
                </button>
              );
            })}
          </div>
        </>
      )}
      {!!related.length && (
        <>
          <h4>
            {t("관련 기록")} ({related.length})
          </h4>
          <div className="lab-linked-papers">
            <More
              items={related}
              step={6}
              render={(item) => (
                <button key={item.id} type="button" className="lab-relation" onClick={() => jump(item)}>
                  <span>{item.title}</span>
                  <small>
                    {kindName(item)} {dayStamp(item.day)}
                  </small>
                </button>
              )}
            />
          </div>
        </>
      )}
    </section>
  );
}

function matches(q: string) {
  const find = quickFind(q);
  return (row: Entry) =>
    !q ||
    find(
      row.title,
      row.topic,
      row.question,
      row.location,
      row.people,
      row.method,
      row.note,
      row.finding,
      row.action,
      row.quote,
      ...row.tags,
    );
}

export function Projects() {
  const { page, entries, projects, edit, today, update, all } = useDesk();
  const first = useMemo(() => entries.find(r => r.id === page.id), [entries,page.id]);
  const [filter, choose] = useState(first?.kind === "project" ? first.id : first?.project || "");
  const [q, search] = useState("");
  const [archive, toggle] = useState(!!first?.archived);
  const [id, select] = useState(page.id || "");
  const [drag, setDrag] = useState("");
  const [over, setOver] = useState("");
  useEffect(() => {
    const entry = first;
    if (entry) {
      select(entry.id);
      choose(entry.kind === "project" ? entry.id : entry.project);
      toggle(entry.archived);
      search("");
    }
  }, [page.serial]);
  const list = useMemo(() => [...projects.values()]
    .filter(p => p.archived === archive)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || byDue(a, b)), [projects, archive]);
  const project = list.find(p => p.id === filter);
  const shownProjects = useMemo(() => list.filter(matches(q)), [list, q]);
  const {tasks, lanes, deadlines} = useMemo(() => {
    const tasks = entries
      .filter(r => r.kind === "task" && r.archived === archive && (!project || project.id === r.project))
      .filter(matches(q)).sort(byDue);
    const lanes: Record<Phase,Entry[]> = {todo:[],doing:[],done:[]};
    const deadlines: Entry[] = [];
    for (const row of tasks) {
      lanes[row.status]?.push(row);
      if (row.status !== "done" && row.day && deadlines.length < 3) deadlines.push(row);
    }
    return {tasks,lanes,deadlines};
  }, [entries, archive, project, q]);
  const active = tasks.find((x) => x.id === id) || project || tasks[0] || list[0];
  const assigned = project?.id || "";
  const done = lanes.done.length;
  const papers = useMemo(() => all.filter(
    p => !p.archived && !!p.project && (!assigned || p.project === assigned),
  ).length, [all,assigned]);
  const addTask = (status: Phase = "todo") => edit({ kind: "task", project: assigned, status });
  const drop = (to: Phase) => {
    const task = tasks.find((x) => x.id === drag);
    setOver("");
    setDrag("");
    if (task && task.status !== to) void update(task, { status: to });
  };
  return (
    <>
      <div className="lab-line lab-bar">
        <h2>
          {t("연구 과제")} <small>{list.length}</small>
        </h2>
        <span className="lab-flex" />
        <button type="button" onClick={() => edit({ kind: "project" })}>
          <Plus size={16} />
          {t("새 연구 과제")}
        </button>
        <button type="button" className="primary" onClick={() => addTask()}>
          <Plus size={16} />
          {t("할 일 추가")}
        </button>
      </div>
      <FilterRow
        q={q}
        setQ={search}
        archive={archive}
        toggle={() => {
          toggle(!archive);
          choose("");
          select("");
          search("");
        }}
      />
      <div className="lab-line lab-chips lab-project-list">
        <button
          aria-pressed={!assigned}
          onClick={() => {
            choose("");
            select("");
          }}
        >
          {t("전체")}
        </button>
        {shownProjects.map((row) => (
          <button
            type="button"
            key={row.id}
            aria-pressed={assigned === row.id}
            onClick={() => {
              choose(row.id);
              select(row.id);
            }}
            title={row.title}
          >
            <span>{row.title}</span>
          </button>
        ))}
      </div>
      {!active && !assigned ? (
        <div className="glass">
          <Empty
            title={q ? "검색 결과 없음" : archive ? "보관한 기록 없음" : "등록한 연구 과제 없음"}
          />
        </div>
      ) : (
        <div className="lab-list-detail lab-work">
          <div className="lab-stack">
            {!archive && (
              <section className="glass lab-task-summary">
                <div className="lab-line">
                  <span className="lab-label">
                    <ListChecks size={16} />
                    {t("할 일")}
                  </span>
                  <strong>
                    {done} / {tasks.length}
                  </strong>
                  <span className="lab-flex" />
                  <span className="lab-date">
                    <FileText size={14} />
                    {t("{0}편", [papers])}
                  </span>
                </div>
                <Meter label={t("진행률")} value={done} total={tasks.length} />
                {deadlines.length > 0 && (
                  <div className="lab-upcoming">
                    {deadlines.map((task) => (
                      <button key={task.id} onClick={() => select(task.id)}>
                        <span>{task.title}</span>
                        <DateTag row={task} />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
            <div className="lab-board">
              {phases.map((s) => {
                const group = lanes[s];
                return (
                  <section
                    className="lab-lane"
                    key={s}
                    data-over={over === s}
                    data-phase={s}
                    onDragLeave={(event) => {
                      if (over === s && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOver("");
                    }}
                    onDragOver={(e) => {
                      if (drag && !archive) {
                        e.preventDefault();
                        setOver(s);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      drop(s);
                    }}
                  >
                    <div className="lab-line">
                      <h3>
                        {statusName("task", s)} <small>{group.length}</small>
                      </h3>
                      <div className="lab-flex" />
                      {!archive && (
                        <Small label="할 일 추가" onClick={() => addTask(s)}>
                          <Plus size={14} />
                        </Small>
                      )}
                    </div>
                    <More
                      items={group}
                      render={(row) => (
                        <button
                          type="button"
                          className="lab-task"
                          key={row.id}
                          draggable={!archive}
                          onDragStart={(e) => {
                            setDrag(row.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", row.id);
                          }}
                          onDragEnd={() => {
                            setDrag("");
                            setOver("");
                          }}
                          onClick={() => select(row.id)}
                          aria-pressed={active?.id === row.id}
                        >
                          <strong>{row.title}</strong>
                          {!assigned && row.project && <small>{projects.get(row.project)?.title}</small>}
                          <DateTag row={row} />
                        </button>
                      )}
                    />
                  </section>
                );
              })}
            </div>
            {project && !archive && (
              <div className="lab-line">
                <button onClick={() => edit({ kind: "paper", project: assigned })}>
                  <BookOpen size={15} />
                  {t("논문 추가")}
                </button>
                <button onClick={() => edit({ kind: "meeting", project: assigned, day: today })}>
                  <Users size={15} />
                  {t("미팅 추가")}
                </button>
                <button
                  onClick={() => edit({ kind: "note", project: assigned, type: "experiment", day: today })}
                >
                  <FlaskConical size={15} />
                  {t("실험 기록")}
                </button>
              </div>
            )}
          </div>
          {active && <DetailsCard row={active} />}
        </div>
      )}
    </>
  );
}

export function Notebooks() {
  const { entries, page, edit, today, exportText } = useDesk();
  const [id, select] = useState(page.id || "");
  const [filter, setFilter] = useState(""),
    [q, search] = useState(""),
    [kind, type] = useState("");
  const [archive, toggle] = useState(false);
  useEffect(() => {
    const item = entries.find((row) => row.id === page.id);
    if (item) {
      select(item.id);
      toggle(item.archived);
      search("");
      type("");
      setFilter("");
    }
  }, [page.serial]);
  const list = entries
    .filter(
      (x) =>
        (x.kind === "note" || x.kind === "meeting") &&
        (!kind || x.kind === kind || x.type === kind) &&
        x.archived === archive &&
        (!filter || x.project === filter),
    )
    .filter(matches(q))
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.day.localeCompare(a.day) ||
        b.at.localeCompare(a.at) ||
        b.updated.localeCompare(a.updated),
    );
  const item = list.find((x) => x.id === id) || list[0];
  const upcoming = list
    .filter((x) => !archive && x.kind === "meeting" && x.day >= today && x.status !== "done")
    .sort(byDue);
  return (
    <>
      <div className="lab-line lab-bar">
        <h2>
          {t("노트와 미팅")} <small>{list.length}</small>
        </h2>
        <span className="lab-flex" />
        <Small
          label="텍스트로 저장"
          disabled={!list.length}
          onClick={() => void exportText("txt", notesText(list))}
        >
          <Download size={15} />
        </Small>
        <button type="button" onClick={() => edit({ kind: "meeting", day: today, project: filter })}>
          <Users size={16} />
          {t("미팅 추가")}
        </button>
        <button
          type="button"
          onClick={() => edit({ kind: "note", type: "experiment", day: today, project: filter })}
        >
          <FlaskConical size={16} />
          {t("실험 기록")}
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => edit({ kind: "note", day: today, project: filter })}
        >
          <NotebookPen size={16} />
          {t("노트 쓰기")}
        </button>
      </div>
      <FilterRow
        q={q}
        setQ={search}
        filter={filter}
        setFilter={setFilter}
        archive={archive}
        toggle={() => toggle(!archive)}
      >
        <select aria-label={t("유형")} value={kind} onChange={(e) => type(e.target.value)}>
          {[
            ["", "전체"],
            ["note", "연구 노트"],
            ["reading", "문헌 노트"],
            ["experiment", "실험"],
            ["analysis", "분석"],
            ["idea", "아이디어"],
            ["writing", "집필"],
            ["meeting", "미팅"],
            ["seminar", "세미나"],
            ["advisor", "지도 면담"],
            ["lab", "랩 미팅"],
            ["conference", "학회"],
          ].map(([v, label]) => (
            <option key={v} value={v}>
              {t(label)}
            </option>
          ))}
        </select>
      </FilterRow>
      {item ? (
        <div className="lab-list-detail lab-notes">
          <div className="lab-stack">
            {!!upcoming.length && (
              <div className="glass lab-task-summary">
                <h3>
                  <CalendarDays size={16} />
                  {t("다가오는 미팅")}
                </h3>
                <div className="lab-upcoming">
                  {upcoming.slice(0, 3).map((row) => (
                    <button key={row.id} onClick={() => select(row.id)}>
                      <span>{row.title}</span>
                      <DateTag row={row} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="glass lab-note-list">
              <More
                items={list}
                step={14}
                render={(row) => (
                  <button
                    type="button"
                    key={row.id}
                    aria-pressed={row.id === item.id}
                    onClick={() => select(row.id)}
                  >
                    <span className="lab-label">
                      {row.kind === "note" ? <BookText size={14} /> : <Users size={14} />}
                      {kindName(row)}
                    </span>
                    <strong>{row.title}</strong>
                    <small>{row.finding || row.note || row.question || row.quote || row.action}</small>
                    <time>
                      {row.day ? formatDate(row.day, "long") : ""} {row.at}
                    </time>
                  </button>
                )}
              />
            </div>
          </div>
          <DetailsCard row={item} />
        </div>
      ) : (
        <div className="glass">
          <Empty
            title={archive ? "보관한 기록 없음" : q || kind || filter ? "검색 결과 없음" : "노트와 미팅"}
            hint={
              !archive && !q && !kind && !filter
                ? "면담 안건과 결정 사항, 후속 과제"
                : undefined
            }
          />
        </div>
      )}
    </>
  );
}

const defaults = {
  chapter: ["1. 서론", "2. 이론적 배경과 선행 연구", "3. 연구 방법", "4. 연구 결과", "5. 논의와 결론"],
  requirement: [
    "지도교수 선정",
    "연구 윤리 교육",
    "외국어 시험",
    "종합시험",
    "연구계획서 승인",
    "예비 심사",
    "본심사",
    "수정본 제출",
    "학위논문 최종 제출",
  ],
} as const;
type DegreeItem = keyof typeof defaults;

function Template({ kind, close }: { kind: DegreeItem; close: () => void }) {
  const { entries, batch, busy } = useDesk();
  const titles = defaults[kind].map((s) => t(s));
  const existing = new Set(entries.filter((e) => e.kind === kind && !e.archived).map((e) => e.title));
  const [selected, set] = useState(new Set(titles.filter((v) => !existing.has(v))));
  const [error, errorText] = useState("");
  async function apply() {
    if (busy || !selected.size) return;
    try {
      await batch(titles.filter((label) => selected.has(label)).map((title) => ({ title, kind })));
      close();
    } catch (e) {
      errorText(message(e));
    }
  }
  return (
    <Modal
      title={t(kind === "chapter" ? "목차 예시" : "학위 요건 예시")}
      onClose={close}
      beforeClose={() => !busy}
      className="lab-dialog"
    >

      <div className="lab-template">
        {titles.map((title) => (
          <label className="lab-check" key={title}>
            <input
              type="checkbox"
              disabled={busy || existing.has(title)}
              checked={existing.has(title) || selected.has(title)}
              onChange={() => {
                const next = new Set(selected);
                if (next.has(title)) next.delete(title);
                else next.add(title);
                set(next);
              }}
            />
            {title}
          </label>
        ))}
      </div>
      <InlineError message={error} />
      <div className="dialog-actions">
        <button type="button" disabled={busy} onClick={close}>
          {t("취소")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || !selected.size}
          onClick={() => void apply()}
        >
          {t("{0}개 추가", [selected.size])}
        </button>
      </div>
    </Modal>
  );
}

function Milestones({ kind, id, select }: { kind: DegreeItem; id: string; select: (id: string) => void }) {
  const { entries, busy, edit, update } = useDesk();
  const [adding, set] = useState(false);
  const items = entries
    .filter((e) => e.kind === kind && !e.archived)
    .sort(
      kind === "chapter" ? (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }) : byDue,
    );
  const done = items.filter((r) => r.status === "done").length;
  const chars = items.reduce((n, r) => n + r.current, 0);
  const target = items.reduce((n, r) => n + r.target, 0);
  return (
    <section className="glass lab-milestones">
      <div className="lab-line">
        <h3>
          {kind === "chapter" ? <Pencil size={16} /> : <ListChecks size={16} />}
          {t(kinds[kind])}{" "}
          <small>
            {done} / {items.length}
          </small>
        </h3>
        <span className="lab-flex" />
        <button type="button" className="lab-plain" onClick={() => set(true)}>
          {t(kind === "chapter" ? "목차 예시" : "학위 요건 예시")}
        </button>
        <Small label={kind === "chapter" ? "장 추가" : "요건 추가"} onClick={() => edit({ kind })}>
          <Plus size={17} />
        </Small>
      </div>
      {kind === "chapter" && (target > 0 || chars > 0) && (
        <p className="muted">
          {t("작성한 글자 수")} {chars.toLocaleString()}
          {target ? " / " + target.toLocaleString() : ""}
        </p>
      )}
      <Meter
        label={t(kinds[kind])}
        value={kind === "chapter" && target ? chars : done}
        total={kind === "chapter" && target ? target : items.length}
      />
      <div className="lab-outline">
        <More
          items={items}
          render={(row) => (
            <div key={row.id} data-active={row.id === id}>
              <Small
                label={row.status === "done" ? "완료 취소" : "완료"}
                disabled={busy}
                active={row.status === "done"}
                onClick={() => void update(row, { status: row.status === "done" ? "todo" : "done" })}
              >
                {row.status === "done" ? <CheckCircle2 size={16} /> : <Square size={16} />}
              </Small>
              <button type="button" onClick={() => select(row.id)}>
                <span>{row.title}</span>
                {kind === "chapter" && row.target > 0 && (
                  <small>
                    {row.current.toLocaleString()} / {row.target.toLocaleString()}
                  </small>
                )}
                <DateTag row={row} />
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        />
      </div>
      {items.length === 0 && (
        <button type="button" className="lab-more" onClick={() => edit({ kind })}>
          <Plus size={14} />
          {t(kind === "chapter" ? "장 추가" : "요건 추가")}
        </button>
      )}
      {adding && <Template kind={kind} close={() => set(false)} />}
    </section>
  );
}

export function Degree() {
  const { page, entries, stack, edit, today, exportText } = useDesk();
  const [id, select] = useState(page.id || "");
  const [archive, toggle] = useState(false);
  useEffect(() => {
    select(page.id || "");
    toggle(false);
  }, [page.serial]);
  const records = entries.filter((row) => ["degree", "chapter", "requirement"].includes(row.kind));
  const archived = records.filter((r) => r.archived);
  const active = records.filter((r) => !r.archived);
  const current = active.find((e) => e.kind === "degree");
  const dated = active.filter((e) => e.day && e.status !== "done").sort(byDue);
  const selected = archive
    ? archived.find((row) => row.id === id) || archived[0]
    : active.find((r) => r.id === id) || current || dated[0] || active[0];
  const credits = stack.credits;
  return (
    <>
      <div className="lab-line lab-bar">
        <h2>{t("학위 과정")}</h2>
        <span className="lab-flex" />
        {!!archived.length && (
          <button aria-pressed={archive} onClick={() => toggle((v) => !v)}>
            {t("보관함")} ({archived.length})
          </button>
        )}
        <Small
          label="텍스트로 저장"
          disabled={!active.length}
          onClick={() => void exportText("txt", notesText(active.sort(byDue)))}
        >
          <Download size={15} />
        </Small>
        <button type="button" className="primary" onClick={() => edit(current || { kind: "degree" })}>
          <GraduationCap size={16} />
          {t(current ? "학위 정보 편집" : "학위 정보 등록")}
        </button>
      </div>
      {!archive && (
        <section className="glass lab-degree">
          <button
            type="button"
            className="lab-degree-title"
            onClick={() => (current ? select(current.id) : edit({ kind: "degree" }))}
          >
            <span className="lab-medallion">
              <GraduationCap size={28} />
            </span>
            <span>
              <small>
                {current ? [kindName(current), current.topic].filter(Boolean).join(" / ") : t("대학원")}
              </small>
              <strong>{current?.title || t("학위논문 주제")}</strong>
              <small>
                {[
                  current?.people ? t("지도교수") + " " + current.people : "",
                  current?.location,
                  current?.day ? dueText(current.day, today) : "",
                ]
                  .filter(Boolean)
                  .join(" / ")}
              </small>
            </span>
          </button>
          {typeof credits === "number" && (
            <div className="lab-credits">
              <small>{t("대학원 취득 학점")}</small>
              <strong>
                {credits}
                {!!current?.target && <small> / {current.target}</small>}
              </strong>
              {!!current?.target && (
                <Meter label={t("대학원 취득 학점")} value={credits} total={current.target} />
              )}
            </div>
          )}
        </section>
      )}
      <div className="lab-list-detail lab-work">
        <div className="lab-stack">
          {archive ? (
            <div className="glass lab-note-list">
              {archived.map((item) => (
                <button key={item.id} onClick={() => select(item.id)} aria-pressed={selected?.id === item.id}>
                  <strong>{item.title}</strong>
                  <small>{kindName(item)}</small>
                </button>
              ))}
            </div>
          ) : (
            <>
              {!!dated.length && (
                <div className="glass lab-task-summary">
                  <h3>
                    <Clock3 size={15} />
                    {t("주요 일정")}
                  </h3>
                  <div className="lab-upcoming">
                    {dated.slice(0, 4).map((item) => (
                      <button type="button" key={item.id} onClick={() => select(item.id)}>
                        <span>{item.title}</span>
                        <DateTag row={item} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Milestones kind="chapter" id={selected?.id || ""} select={select} />
              <Milestones kind="requirement" id={selected?.id || ""} select={select} />
            </>
          )}
        </div>
        {selected ? (
          <DetailsCard row={selected} />
        ) : (
          <div className="glass lab-details">
            <Empty title="학위 정보" hint="논문 주제, 지도교수, 학위 취득 목표일" />
          </div>
        )}
      </div>
    </>
  );
}
