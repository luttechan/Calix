import { GuidePreference } from "./MenuGuide";
import { WeekBeginning } from "./WeekBeginning";
import { EmptyDesk } from "./DeskReadouts";
import { activeDayTask, dueDay, FocusFrom } from "./TodayDesk";
import { addDays } from "./plannerData";
import { useKoreanDay } from "./HomeClock";
import { AssistantSettings } from "./companion/Buddy";
import { languageOptions, t, useLanguage, type Language } from "./i18n";
import { languageConfirmation } from "./languageConfirmation";
import { performanceOptions, setPerformanceMode, usePerformanceMode } from "./performanceMode";
import { PageHeading } from "./PageHeading";
import { PagePicker, usePagedList } from "./PagePicker";
import { quickFind } from "./quickFind";
import { ColorField } from "./ColorField";
import { dateEras, dayStamp, formatFullDate, type DateEra } from "./dateEra";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { appLinks, categories, type SettingJump } from "./settingsFind";
import { legacyLabel } from "./legacyLabel";
import {
  Plus,
  Trash2,
  Download,
  Check,
  Palette,
  CalendarDays,
  Search,
  SlidersHorizontal,
  ArrowUpRight,
  Languages,
} from "lucide-react";
import { Modal, TypeBadge, useCalix, useDraftExit } from "./App";
import { OrchardContentSettings } from "./OrchardContent";
import { rpc } from "./bridge";
import { InlineCell } from "./InlineCell";
import { ChecklistDeadline, DateField } from "./ChecklistDeadline";
import { useChecklistWidths } from "./checklistWidths";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { UpdateDialog } from "./UpdateDialog";
import { ProfileSettings, ResetSettings } from "./Profile";
import { FocusGrowthRecords, FocusHistoryList } from "./Study";
import { ReminderSettingsPanel } from "./Reminders";
import { DevPanel } from "./DevPanel";
import { SecuritySettings } from "./Security";
import { SemesterSettings } from "./SemesterSettings";
import { dateKey, dueText, status, weekdays } from "./dates";
import type { Task } from "./types";
import { groupTasks, taskCounts } from "./checklistIndex";
import { ThemePicker } from "./ThemePicker";
import { GlassControl } from "./GlassControl";
import { useGlassSettings } from "./glassTheme";
import { ClockSetting } from "./HomeClock";
import { AnkiSetup } from "./AnkiReview";
import { CalixCloud } from "./CalixCloud";
import { VesperPairing } from "./VesperPairing";
import { DiscordSettings } from "./DiscordSettings";
import { ChangedNumber } from "./ChangedNumber";
const taskCollator = new Intl.Collator("ko", { numeric: true });
function NewChecklistRow({ section, finish }: {
  section: number;
  finish: (created?: string, focus?: boolean) => void;
}) {
  const { mutate } = useCalix();
  const committed = useRef(false);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState("");
  const cancel = (restore: boolean) => {
    if (committed.current) return;
    committed.current = true;
    finish(undefined, restore);
  };
  const submit = async (restore: boolean) => {
    if (committed.current) return;
    if (!text.trim()) return cancel(restore);
    committed.current = true;
    setSaving(true);
    try {
      const id = await mutate("checklist.add", { section_id: section, title: text.trim() });
      finish(String(id), restore);
    } catch {
      // A failed write leaves the original input available for retry.
      committed.current = false;
      setSaving(false);
    }
  };
  return <tr className="checklist-draft"><td colSpan={8}>
    <form className="task-title" onSubmit={event => {
      event.preventDefault();
      void submit(true);
    }} onBlur={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) void submit(false);
    }} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel(true);
      }
    }}>
      <input autoFocus aria-label={t("할 일")} placeholder={t("새 할 일")} maxLength={200}
        value={text} readOnly={saving} onChange={e => setText(e.target.value)} />
      <button type="submit" className="primary" disabled={saving || !text.trim()}>{t("추가")}</button>
      <button type="button" disabled={saving} onClick={() => cancel(true)}>{t("취소")}</button>
    </form>
  </td></tr>;
}

export function ChecklistPage({jump,onStudy,onCalendar}:{jump?:{id:string};onStudy:()=>void;onCalendar:(day:string)=>void}) {
  const today=useKoreanDay();
  const [scope,filter]=useState<"all"|"today"|"late"|"later"|"blank">("all");
  const [allSections,showAll]=useState(false);
  const [destination,setDestination]=useState(1);
  const linked=useRef<string>("");
  const target=useRef<typeof jump>(undefined);
  useLanguage();
  const { data, mutate, notify, openEvent } = useCalix();
  const columns = useChecklistWidths();
  const [reveal, setReveal] = useState<string | null>(null);
  const [draftSection, setDraftSection] = useState<number | null>(null);
  const adding = draftSection !== null;
  const addButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const newRow = useRef<HTMLTableRowElement>(null);
  const [listPage, setListPage] = useState(0),
    [section, setSection] = useState(1),
    [search, setSearch] = useState(""),
    [pending, setPending] = useState(false),
    [batch, setBatch] = useState(false),
    [remove, setRemove] = useState<Task | null>(null),
    [sectionEdit, setSectionEdit] = useState(false),
    [statusEdit, setStatusEdit] = useState(false),
    [statusColor, setStatusColor] = useState("#af527f"),
    [sort, setSort] = useState<{ key: keyof Task; descending: boolean }>({
      key: "due_at",
      descending: false,
    });
  const multiple=allSections&&data.sections.length>1;
  const newSection=allSections
    ? data.sections.find(s=>s.id===destination)?.id ?? data.sections[0]?.id ?? 1
    : section;
  const sectionName=(id:number)=>{
    const name=data.sections.find(s=>s.id===id)?.name;
    return id===1&&name==="수업"?t("수업"):name;
  };
  const selectSection = (id: number) => {
    setSection(id);
    showAll(false);
    setListPage(0);
    setReveal(null);
  };
  useLayoutEffect(() => {
    if (data.sections.length && !data.sections.some(s => s.id === section)) {
      selectSection(data.sections[0].id);
    }
  }, [data.sections, section]);
  useLayoutEffect(()=>{
    if(!jump||target.current===jump)return;
    target.current=jump;
    const row=data.tasks.find(x=>x.id===jump.id);
    if(!row)return;
    selectSection(row.section_id);
    filter("all");setSearch("");setPending(false);
    linked.current=row.id;
    setReveal(row.id);
  },[jump,data.tasks]);
  const find = useMemo(() => quickFind(search), [search]);
  const category=useMemo(()=>data.tasks.filter(x=>(allSections||x.section_id===section)&&
    find(x.title,x.category??"",x.role??"",x.professor??"",x.note??"")),[allSections,data.tasks,section,find]);
  const { groups, done, openCounts } = useMemo(() => groupTasks(category, today), [category,today]);
  const sectionCounts = useMemo(() => taskCounts(data.tasks), [data.tasks]);
  const rows = useMemo(
    () =>
      groups[scope].filter(row=>!pending||row.status_kind==="open")
        .sort((a, b) => {
          const x = a[sort.key] ?? "",
            y = b[sort.key] ?? "";
          return (
            taskCollator.compare(String(x), String(y)) *
            (sort.descending ? -1 : 1)
          );
        }),
    [groups,scope,pending,sort],
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 25)),
    currentPage = Math.min(listPage, pageCount - 1),
    visibleRows = rows.slice(currentPage * 25, currentPage * 25 + 25);
  const pager = usePagedList(currentPage, setListPage);
  // A new task can land on any page when the table is sorted.
  useLayoutEffect(() => {
    if (!reveal) {
      if (listPage !== currentPage) setListPage(currentPage);
      return;
    }
    const index = rows.findIndex(row => row.id === reveal);
    if (index < 0) return;
    const page = Math.floor(index / 25);
    if (listPage !== page) {
      setListPage(page);
      return;
    }
    const frame = requestAnimationFrame(() => {
      const row = newRow.current;
      if (row?.getClientRects().length && !document.querySelector("dialog[open]")) {
        const field = row.querySelector<HTMLButtonElement>(".task-title .cell-value");
        field?.scrollIntoView({ block: "center", inline: "nearest" });
        if(linked.current===reveal){
          field?.focus({preventScroll:true});
          linked.current="";
        }
      }
      setReveal(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [rows, reveal, currentPage, listPage]);
  const suggestions = useMemo(() => {
    const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
    return {
      category: unique([...data.tasks.map((task) => task.category), ...data.courses.map((course) => course.name)]),
      role: unique([...data.tasks.map((task) => task.role), "작성", "자료 조사", "발표", "검토"]),
      professor: unique([...data.tasks.map((task) => task.professor), ...data.sessions.filter((session) => session.semester === data.mainTerm).map((session) => session.professor)]),
    };
  }, [data.tasks, data.courses, data.sessions, data.mainTerm]);
  const save = (task: Task, field: string, value: unknown) => {
    if (task[field as keyof Task] !== value)
      void mutate("checklist.save", { id: task.id, field, value }).catch(
        () => {},
      );
  };
  return (
    <>
      <PageHeading title={t("체크리스트")}>
        {multiple&&<select className="checklist-destination" title={sectionName(newSection)} aria-label={t("할 일을 추가할 섹션")}
          value={newSection} disabled={adding} onChange={event=>setDestination(Number(event.target.value))}>
          {data.sections.map(s=><option key={s.id} value={s.id}>{sectionName(s.id)}</option>)}
        </select>}
        <button type="button" className="primary" disabled={adding} ref={addButton}
          onClick={() => { setDraftSection(newSection); setReveal(null); }}>
          <Plus size={17} />{t("할 일 추가")}{" "}</button>
      </PageHeading>
      <div className="checklist-top">
        <div className="section-tabs">
          <button type="button" aria-pressed={allSections} className={allSections?"selected":""} onClick={()=>{showAll(true);setListPage(0);setReveal(null)}}>{t("전체")}<small>{data.tasks.length}</small></button>
          {data.sections.map((s) => (
            <button
              aria-pressed={!allSections&&s.id===section} className={!allSections&&s.id === section ? "selected" : ""}
              key={s.id}
              onClick={() => selectSection(s.id)}
            >
              <span title={sectionName(s.id)}>{sectionName(s.id)}</span>
              <small>
                {sectionCounts.get(s.id) ?? 0}
              </small>
            </button>
          ))}
          {data.sections.length < 5 && (
            <button
              className="icon-button"
              aria-label={t("섹션 추가")}
              title={t("섹션 추가")}
              onClick={() => setSectionEdit(true)}
            >
              <Plus size={17} />
            </button>
          )}
        </div>
        <div className="toolbar">
          <button onClick={() => { setStatusColor("#af527f"); setStatusEdit(true); }}>
            <SlidersHorizontal size={15} />{t("상태 편집")}{" "}</button>
          {(allSections || section === 1) && (
            <button onClick={() => setBatch(true)}>
              <Download size={15} />{t("일괄 가져오기")}{" "}</button>
          )}
        </div>
      </div>
      <section className="glass checklist-panel">
        <header className="check-groups">
          <div role="group" aria-label={t("기한")}>
            {([["all","전체"],["today","오늘"],["late","기한 지남"],["later","예정"],["blank","기한 없음"]] as const).map(([id,label])=>
              <button key={id} type="button" aria-pressed={scope===id} onClick={()=>{filter(id);setListPage(0);setReveal(null)}}>
                {t(label)}<small>{pending ? openCounts[id] : groups[id].length}</small>
              </button>)}
          </div>
          <div><span>{t("완료")} <b>{done} / {category.length}</b></span>
            <progress aria-label={t("완료")} max={category.length||1} value={done}/></div>
        </header>
        <div className="checklist-tools">
          <input
            ref={searchInput} type="search" autoComplete="off"
            aria-label={t("할 일 검색")}
            placeholder={t("할 일 검색")}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setListPage(0); setReveal(null); }}
          />
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={pending}
              onChange={(e) => { setPending(e.target.checked); setListPage(0); }}
            />{t("미완료만")}{" "}</label>
          <span className="muted"><ChangedNumber value={rows.length} />{t("개")}</span>
        </div>
        <div className="table-scroll" ref={pager.list} tabIndex={-1}>
          <table className="checklist-table" data-resized={Boolean(columns.widths)} style={columns.tableWidth ? {width: columns.tableWidth, minWidth: columns.tableWidth} : undefined}>
            {columns.widths && <colgroup>{columns.widths.map((width, index) => <col key={index} style={{width}} />)}<col style={{width:columns.actionWidth}} /></colgroup>}
            <thead>
              <tr>
                {[
                  ["title", "할 일"],
                  ["due_at", "기한"],
                  ["category", "분류"],
                  ["role", "내 역할"],
                  ["professor", "담당 교수"],
                  ["status_name", "상태"],
                  ["note", "비고"],
                ].map(([key, title], index) => (
                  <th key={key} aria-sort={sort.key === key ? (sort.descending ? "descending" : "ascending") : "none"}>
                    <button
                      onClick={() => {
                        setListPage(0);
                        setSort({
                          key: key as keyof Task,
                          descending:
                            sort.key === key ? !sort.descending : false,
                        });
                      }}
                    >
                      {t(title)}
                      {sort.key === key ? (
                        <span>{sort.descending ? "↓" : "↑"}</span>
                      ) : null}
                    </button>
                    <span className="checklist-resize" {...columns.handle(index, t(title))} />
                  </th>
                ))}
                <th className="delete-cell" aria-label={t("삭제")} />
              </tr>
            </thead>
            <tbody>
              {draftSection !== null && <NewChecklistRow section={draftSection} finish={(id, restore) => {
                setDraftSection(null);
                if (!id) {
                  if (restore) requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }));
                  return;
                }
                if (restore) {
                  setSearch("");
                  filter("all");
                  setPending(false);
                  linked.current = id;
                  setReveal(id);
                }
              }} />}
              {visibleRows.map((task) => (
                <tr key={task.id} ref={reveal === task.id ? newRow : undefined}>
                  <td>
                    {multiple && <span className="task-origin" title={sectionName(task.section_id)}>{sectionName(task.section_id)}</span>}
                    <div className="task-title">
                      <input
                        aria-label={t("{0} 완료", [String(task.title)])}
                        type="checkbox"
                        checked={task.status_kind === "done"}
                        onChange={(e) =>
                          void mutate("checklist.toggle", {
                            id: task.id,
                            checked: e.target.checked,
                          }).catch(() => {})
                        }
                      />
                      <InlineCell
                        label={t("할 일")}
                        value={task.title}
                        onCommit={(value) =>
                          save(task, "title", value || t("새 할 일"))
                        }
                      />
                    </div>
                    <div className="task-links">
                      {task.status_kind==="open"&&<FocusFrom source="checklist" id={String(task.id)} small title={task.title} onActive={onStudy}/>}
                      {task.due_at&&<button className="icon-button" type="button" aria-label={t("달력으로")+" "+task.title}
                        title={t("달력으로")} onClick={()=>onCalendar(dueDay(task))}><CalendarDays size={14}/></button>}
                      {task.source_key&&data.events.some(x=>x.key===task.source_key)&&<button className="icon-button"
                        type="button" aria-label={t("일정")+" "+task.title} title={t("일정")} onClick={()=>openEvent(task.source_key!)}>
                        <ArrowUpRight size={14}/></button>}
                      {task.status_kind==="open"&&!task.due_at&&<button type="button" title={dayStamp(today)}
                        onClick={()=>save(task,"due_at",today+"T23:59:00+09:00")}>{t("오늘")}</button>}
                      {task.status_kind==="open"&&activeDayTask(task,today,today)&&<button type="button"
                        title={dayStamp(addDays(today,1))} onClick={()=>save(task,"due_at",addDays(today,1)+"T23:59:00+09:00")}>{t("내일")}</button>}
                    </div>
                  </td>
                  <td>
                    <ChecklistDeadline value={task.due_at} onCommit={(value) => save(task, "due_at", value)} />
                  </td>
                  {(["category", "role", "professor"] as const).map((field) => (
                    <td key={field}>
                      <InlineCell
                        label={
                          field === "category"
                            ? t("분류")
                            : field === "role"
                              ? t("내 역할")
                              : t("담당 교수")
                        }
                        value={task[field]}
                        suggestions={suggestions[field]}
                        maxLength={field === "professor" ? 120 : 100}
                        onCommit={(value) => save(task, field, value || "")}
                      />
                    </td>
                  ))}
                  <td>
                    <InlineCell
                      label={t("상태")}
                      value={task.status_id}
                      display={task.status_name}
                      color={task.status_color}
                      options={data.statuses.map((s) => ({
                        value: s.id,
                        label: s.name,
                      }))}
                      onCommit={(value) => save(task, "status_id", value)}
                    />
                  </td>
                  <td>
                    <InlineCell
                      label={t("비고")}
                      value={task.note}
                      maxLength={20000}
                      onCommit={(value) => save(task, "note", value || "")}
                    />
                  </td>
                  <td className="delete-cell">
                    <button
                      className="icon-button row-delete"
                      title={t("삭제")}
                      aria-label={t("{0} 삭제", [String(task.title)])}
                      onClick={() => setRemove(task)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!adding && !rows.length && <div className="empty af-tasks-empty" role="status">
            <EmptyDesk/>
            {scope!=="all"||pending||search.trim()?<>
              <span>{t(search.trim() ? "검색 결과 없음" : "할 일 없음")}</span>
              <button type="button" onClick={()=>{setSearch("");filter("all");setPending(false);setListPage(0);setReveal(null);searchInput.current?.focus()}}>{t("필터 초기화")}</button>
            </>:t("할 일 없음")}
          </div>}
        </div>
        {pageCount > 1 && (
          <div className="pagination">
            <PagePicker page={currentPage + 1} pages={pageCount} label={t("체크리스트")} onChange={pager.go} />
          </div>
        )}
      </section>
      {batch && <BatchImport onClose={() => setBatch(false)} onImported={() => {
        setSearch(""); filter("all"); setPending(false); setListPage(0); setReveal(null);
      }} />}
      {remove && (
        <Modal title={t("할 일을 삭제할까요?")} onClose={() => setRemove(null)}>
          <p>{remove.title}</p>
          <p className="muted">{t("되돌릴 수 없습니다.")}</p>
          <div className="dialog-actions">
            <span />
            <button autoFocus onClick={() => setRemove(null)}>{t("취소")}</button>
            <button
              className="danger"
              onClick={() =>
                void mutate("checklist.delete", { id: remove.id })
                  .then(() => {
                    setRemove(null);
                    notify("삭제됨");
                  })
                  .catch(() => {})
              }
            >{t("삭제")}{" "}</button>
          </div>
        </Modal>
      )}
      {sectionEdit && (
        <Modal title={t("섹션 추가")} onClose={() => setSectionEdit(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("name");
              void mutate("section.save", { name })
                .then((id) => {
                  selectSection(Number(id));
                  setSectionEdit(false);
                })
                .catch(() => {});
            }}
          >
            <label>{t("이름")}{" "}<input name="name" autoFocus required maxLength={32} />
            </label>
            <div className="dialog-actions">
              <span />
              <button className="primary">{t("추가")}</button>
            </div>
          </form>
        </Modal>
      )}
      {statusEdit && (
        <Modal title={t("상태 편집")} onClose={() => setStatusEdit(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void mutate("status.save", {
                id: f.get("id") ? Number(f.get("id")) : null,
                name: f.get("name"),
                color: f.get("color"),
                kind: f.get("kind"),
              })
                .then(() => setStatusEdit(false))
                .catch(() => {});
            }}
          >
            <label>{t("상태")}{" "}<select
                name="id"
                onChange={(e) => {
                  const s = data.statuses.find(
                    (s) => s.id === Number(e.target.value),
                  );
                  const form = e.currentTarget.form!;
                  setStatusColor(s?.color || "#af527f");
                  for (const [key, value] of Object.entries({
                    name: s?.name || "",
                    kind: s?.kind || "open",
                  })) {
                    (form.elements.namedItem(key) as HTMLInputElement).value =
                      value;
                  }
                }}
              >
                <option value="">{t("새 상태")}</option>
                {data.statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>{t("이름")}{" "}<input name="name" maxLength={24} required />
            </label>
            <div className="form-grid">
              <ColorField caption label={t("색상")} name="color" value={statusColor} onChange={setStatusColor} />
              <label>{t("처리")}{" "}<select name="kind">
                  <option value="open">{t("진행할 일")}</option>
                  <option value="done">{t("완료")}</option>
                  <option value="cancel">{t("취소")}</option>
                </select>
              </label>
            </div>
            <div className="dialog-actions">
              <span />
              <button className="primary">{t("저장")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
function BatchImport({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  useLanguage();
  const { data, mutate, notify } = useCalix(),
    [page, setPage] = useState(0),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState("all"),
    [keys, setKeys] = useState(new Set<string>()),
    [saving, setSaving] = useState(false);
  const importSearch = useRef<HTMLInputElement>(null);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [error, setError] = useState("");
  const available = useMemo(() => {
    const imported = new Set(data.tasks.map(t => t.source_key));
    return data.events.filter(e => !e.manual && !imported.has(e.key));
  }, [data.tasks,data.events]);
  const selected = useMemo(() => available.filter(e => keys.has(e.key)), [available,keys]);
  const reviewing = selectedOnly && selected.length > 0;
  const matches = useMemo(() => {
    if (!query.trim() && kind === "all") return available;
    const find = quickFind(query);
    return available.filter(e =>
      (kind === "all" || e.kind === kind) && find(e.title, e.course_name ?? ""));
  }, [available,query,kind]);
  const rows = reviewing ? selected : matches;
  const checked = useMemo(() => reviewing ? rows.length :
    rows.reduce((n,e) => n + Number(keys.has(e.key)), 0), [rows,keys,reviewing]);
  const filtered = kind !== "all" || query.trim() !== "";
  const allChecked = rows.length > 0 && checked === rows.length;
  const toggleResults = () => {
    const next = new Set(keys);
    for (const row of rows) {
      if (allChecked) next.delete(row.key);
      else next.add(row.key);
    }
    setKeys(next);
  };
  const exit = useDraftExit(onClose, () => selected.length > 0, saving, "selection");
  const pageCount = Math.max(1, Math.ceil(rows.length / 50)),
    currentPage = Math.min(page, pageCount - 1);
  const pager = usePagedList(currentPage, setPage);
  useLayoutEffect(() => {
    if (pager.list.current) pager.list.current.scrollTop = 0;
  }, [query, kind, reviewing, pager.list]);
  useLayoutEffect(() => {
    if (page !== currentPage) setPage(currentPage);
    if (!selected.length) setSelectedOnly(false);
  }, [page, currentPage, selected.length]);
  const toggle = (key: string) =>
    setKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <Modal title={t("일괄 가져오기")} onClose={onClose} beforeClose={exit.beforeClose} className="checklist-import" wide>
      <div className="import-toolbar" inert={saving}>
        <input
          ref={importSearch} type="search" data-initial-focus autoComplete="off" disabled={reviewing}
          aria-label={t("가져올 일정 검색")}
          placeholder={t("일정 또는 과목 검색")}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(0); }}
        />
        <select
          disabled={reviewing} aria-label={t("가져올 유형")}
          value={kind}
          onChange={(e) => { setKind(e.target.value); setPage(0); }}
        >
          <option value="all">{t("모든 유형")}</option>
          <option value="assignment">{t("과제")}</option>
          <option value="movie">{t("영상")}</option>
        </select>
      </div>
      <div className="import-list" ref={pager.list} tabIndex={-1} inert={saving}>
        {rows.slice(currentPage * 50, currentPage * 50 + 50).map((e) => (
          <label key={e.key} className="import-row">
            <input
              type="checkbox"
              checked={keys.has(e.key)}
              onChange={() => toggle(e.key)}
            />
            <TypeBadge event={e} />
            <span>
              <strong>{e.title}</strong>
              <small>{e.course_name}</small>
            </span>
            <small>{dueText(e.due_at)}</small>
          </label>
        ))}
      {!rows.length && <div className="empty">
        <span role="status">{t(available.length ? "검색 결과 없음" : "가져올 일정 없음")}</span>
        {filtered && <button type="button" onClick={() => {
          setQuery(""); setKind("all"); setPage(0); importSearch.current?.focus();
        }}>{t("필터 초기화")}</button>}
      </div>}
      </div>
      <div className="selection-tools" inert={saving}>
        <button type="button" aria-pressed={reviewing} disabled={!selected.length}
          onClick={() => { setSelectedOnly(!reviewing); setPage(0); }}>
          <Check size={15} aria-hidden="true" />{t("선택한 일정만")} <span>{selected.length}</span>
        </button>
        {!reviewing && <span aria-live="polite">{filtered
          ? t("검색 결과 {0}개 중 {1}개 선택", [String(rows.length), String(checked)])
          : t("전체 {0}개", [String(rows.length)])}</span>}
        {pageCount > 1 && <PagePicker page={currentPage + 1} pages={pageCount} label={t("일괄 가져오기")} onChange={pager.go} />}
      </div>
      {error && <small className="danger" role="alert">{error}</small>}
      <div className="dialog-actions">
        {!reviewing && <button type="button" disabled={saving || !rows.length} onClick={toggleResults}>
          {allChecked
            ? t(filtered ? "검색 결과 선택 해제" : "선택 해제")
            : t(filtered ? "검색 결과 선택" : "전체 선택")}
        </button>}
        {selected.length > 0 && (reviewing || !allChecked || selected.length > checked) && <button type="button" disabled={saving}
          onClick={() => { setKeys(new Set()); setPage(0); }}>{t("전체 해제")}</button>}
        <span />
        <small>{selected.length}{t("개 선택")}</small>
        <button
          className="primary"
          disabled={!selected.length || saving}
          onClick={() => {
            setSaving(true);
            setError("");
            void mutate("checklist.import", { keys: selected.map(e => e.key) }, { inlineError: true })
              .then(count => {
                if (Number(count) > 0) onImported();
                notify(t("{0}개 추가됨", [String(count)]));
                onClose();
              })
              .catch(error => setError((error as Error).message))
              .finally(() => setSaving(false));
          }}
        >{t("가져오기")}{" "}</button>
      </div>
      {exit.confirmation}
    </Modal>
  );
}
export function SettingsPage({ jump, onSearch }: { jump?: SettingJump; onSearch: () => void }) {
  const rtl = useLanguage() === "ar";
  const { data, mutate, notify, requestInstall, requestRestart, openCredits, openLegacy } =
      useCalix(),
    [type, setType] = useState(false),
    [holiday, setHoliday] = useState(false),
    [special, setSpecial] = useState(false),
    [updates, setUpdates] = useState(false),
    [restore, setRestore] = useState<string | null>(null),
    [backupPassword, setBackupPassword] = useState(""),
    [fileBusy, setFileBusy] = useState(false),
    [autosaveSaving, setAutosaveSaving] = useState(false),
    [languageSaving, setLanguageSaving] = useState<Language | null>(null),
    [languageChoice, setLanguageChoice] = useState<Language | null>(null),
    [dateEraSaving, setDateEraSaving] = useState<DateEra | null>(null),
    [ankiSelection, setAnkiSelection] = useState<boolean | null>(null),
    [ankiFocus, setAnkiFocus] = useState<boolean | null>(null),
    [focusRecords, setFocusRecords] = useState<"study" | "growth" | null>(null);
  const currentLanguage = data.preferences.language ?? "ko";
  const languageLock = useRef(false);
  const languagePrompt = languageChoice && languageChoice !== currentLanguage
    ? languageConfirmation(currentLanguage, languageChoice,
      languageOptions.find(([code]) => code === languageChoice)?.[1] ?? languageChoice) : null;
  const confirmLanguage = () => {
    if (!languageChoice || !languagePrompt || languageLock.current) return;
    languageLock.current = true;
    setLanguageSaving(languageChoice);
    void mutate("preferences.save", { language: languageChoice })
      .then(() => setLanguageChoice(null))
      .catch(() => {})
      .finally(() => { languageLock.current = false; setLanguageSaving(null); });
  };
  const [category, setCategory] = useState<string>(jump?.category ?? "profile");
  const performance = usePerformanceMode();
  const glassBeta = useGlassSettings().enabled;
  useLayoutEffect(() => {
    if (!jump) return;
    setCategory(jump.category);
    let highlight: HTMLElement | null = null;
    let clear: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => {
      const tab = document.getElementById("settings-tab-" + jump.category);
      const pane = document.getElementById("settings-pane-" + jump.category);
      const target = jump.target ? pane?.querySelector<HTMLElement>(jump.target) : null;
      if (!target || !target.getClientRects().length) {
        tab?.focus({ preventScroll: true });
        tab?.scrollIntoView({ block: "nearest" });
        return;
      }
      const control = target.matches("button, input, select, textarea") ? target
        : target.querySelector<HTMLElement>("input:not([hidden]):not(:disabled), select:not(:disabled), textarea, button:not(:disabled)");
      (control ?? tab)?.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
      highlight = target;
      highlight.classList.add("setting-found");
      clear = setTimeout(() => highlight?.classList.remove("setting-found"), 2200);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(clear);
      highlight?.classList.remove("setting-found");
    };
  }, [jump]);
  const selectCategory = (id: string) => {
    setCategory(id);
    document.querySelector(".workspace main")?.scrollTo({ top: 0 });
  };
  const requestFile = async (mode: string) => {
    if (!isTauri()) {
      notify("파일 선택은 Windows 앱에서만 지원합니다.");
      return;
    }
    setFileBusy(true);
    try {
      const path = await invoke<string | null>("backup_file", { mode });
      if (!path) return;
      if (mode === "restore") setRestore(path);
      else {
        await mutate("backup.export", { path });
        notify("백업됨");
      }
    } catch (error) {
      notify(String(error), true);
    } finally {
      setFileBusy(false);
    }
  };
  return (
    <>
      <PageHeading title={t("설정")}>
        <button type="button" className="settings-find" onClick={onSearch}>
          <Search size={15} aria-hidden />{t("설정 검색")}
        </button>
      </PageHeading>
      <div
        className="settings-categories"
        role="tablist"
        aria-label={t("설정 카테고리")}
      >
        {categories.map(([id, label, Icon], index) => (
          <button
            key={id}
            id={`settings-tab-${id}`}
            role="tab"
            aria-selected={category === id}
            aria-controls={`settings-pane-${id}`}
            tabIndex={category === id ? 0 : -1}
            onClick={() => selectCategory(id)}
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? -1
                    : 0;
              if (step || event.key === "Home" || event.key === "End") {
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? categories.length - 1
                      : (index + (rtl ? -step : step) + categories.length) % categories.length;
                selectCategory(categories[next][0]);
                document
                  .getElementById(`settings-tab-${categories[next][0]}`)
                  ?.focus();
              }
            }}
          >
            <Icon aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        ))}
      </div>
      {category === "assistant" && <div role="tabpanel" id="settings-pane-assistant" aria-labelledby="settings-tab-assistant"><AssistantSettings/></div>}
      {category === "semester" && (
        <div role="tabpanel" id="settings-pane-semester" aria-labelledby="settings-tab-semester">
          <SemesterSettings />
        </div>
      )}
      {category === "security" && (
        <div role="tabpanel" id="settings-pane-security" aria-labelledby="settings-tab-security">
          <SecuritySettings />
        </div>
      )}
      {category === "devices" && (
        <div role="tabpanel" id="settings-pane-devices" aria-labelledby="settings-tab-devices">
          <CalixCloud key={data.plannerContext} />
          <DiscordSettings />
          <VesperPairing />
        </div>
      )}
      {category === "menus" && (
        <div
          role="tabpanel"
          id="settings-pane-menus"
          aria-labelledby="settings-tab-menus"
        >
          <section className="glass settings-panel menu-settings">
            <div className="settings-heading"><SlidersHorizontal aria-hidden="true" /><h2>{t("출결")}</h2></div>
            {([
              ["attendance_visible", "사이드바에 출결 메뉴 표시", ""],
              ["attendance_sync", "출결 동기화", "다음 동기화부터 출결 기록 포함"],
            ] as const).map(([key, label, description]) => (
              <label className="menu-option" key={key} data-setting={key}>
                <span>
                  <strong>{t(label)}</strong>
                  {description && <small>{t(description)}</small>}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={t(label)}
                  checked={data.preferences[key] === true}
                  onChange={(event) => {
                    void mutate("preferences.save", {
                      [key]: event.target.checked,
                    }).catch(() => {});
                  }}
                />
              </label>
            ))}
          </section>
        </div>
      )}
      <div
        role="tabpanel"
        id="settings-pane-dev"
        aria-labelledby="settings-tab-dev"
        hidden={category !== "dev"}
      >
        <DevPanel active={category === "dev"} />
      </div>
      <div
        role="tabpanel"
        id="settings-pane-profile"
        aria-labelledby="settings-tab-profile"
        hidden={category !== "profile"}
      >
        <ProfileSettings />
      </div>
      <div
        role="tabpanel"
        id="settings-pane-alarms"
        aria-labelledby="settings-tab-alarms"
        hidden={category !== "alarms"}
      >
        <ReminderSettingsPanel active={category === "alarms"} jump={jump} />
      </div>
      <div
        role="tabpanel"
        id="settings-pane-appearance"
        aria-labelledby="settings-tab-appearance"
        hidden={category !== "appearance"}
      >
        <section className="glass settings-panel">
          <div className="settings-heading">
            <Palette aria-hidden="true" />
            <h2>{t("화면")}</h2>
          </div>
          <div className="setting-row performance-setting" data-setting="performance">
            <div>
              <strong id="performance-label">{t("성능 모드")}</strong>
              <small id="performance-hint" aria-live="polite">
                {t(performanceOptions.find(([id]) => id === performance)![2])}
              </small>
            </div>
            <div className="segmented" role="group" aria-labelledby="performance-label" aria-describedby="performance-hint">
              {performanceOptions.map(([id, name, hint]) => (
                <button key={id} type="button" className={performance === id ? "selected" : ""}
                  aria-pressed={performance === id} title={t(hint)} onClick={() => {
                    if (!setPerformanceMode(id)) notify(t("이 PC에 성능 설정을 저장하지 못했습니다."), true);
                  }}>{t(name)}</button>
              ))}
            </div>
          </div>
          <GlassControl />
          {!glassBeta && <div data-setting="theme"><ThemePicker value={data.preferences.theme} onChange={theme => {
            void mutate("preferences.save", { theme }).catch(() => {});
          }} /></div>}
          <ClockSetting />
          {!glassBeta && <div className="setting-row" data-setting="glass">
            <div>
              <strong>{t("글래스")}</strong>
              <small>{t("배경 블러와 반투명 패널")}</small>
            </div>
            <button
              className={`switch ${data.preferences.glass && performance === "standard" ? "on" : ""}`}
              role="switch"
              disabled={performance !== "standard"}
              aria-checked={data.preferences.glass && performance === "standard"}
              aria-label={t("글래스")}
              onClick={() =>
                void mutate("preferences.save", {
                  glass: !data.preferences.glass,
                }).catch(() => {})
              }
            >
              <i />
            </button>
          </div>}
          <div className="setting-row" data-setting="motion">
            <strong>{t("모션 줄이기")}</strong>
            <button
              type="button"
              className={`switch ${data.preferences.reduce_motion || performance === "low" ? "on" : ""}`}
              disabled={performance === "low"}
              role="switch"
              aria-label={t("모션 줄이기")}
              aria-checked={data.preferences.reduce_motion === true || performance === "low"}
              onClick={() => void mutate("preferences.save", {
                reduce_motion: !data.preferences.reduce_motion,
              }).catch(() => {})}
            >
              <i />
            </button>
          </div>
          <div className="setting-row" data-setting="font">
            <strong>{t("글꼴")}</strong>
            <select
              aria-label={t("글꼴")}
              value={data.preferences.font_mode}
              onChange={(e) =>
                void mutate("preferences.save", {
                  font_mode: e.target.value,
                }).catch(() => {})
              }
            >
              <option value="pretendard">Pretendard</option>
              <option value="windows">{t("Windows 기본")}</option>
            </select>
          </div>
        </section>
      </div>
      <div
        role="tabpanel"
        id="settings-pane-general"
        aria-labelledby="settings-tab-general"
        hidden={category !== "general"}
      >
        <section className="glass settings-panel">
          <div className="settings-heading">
            <Languages aria-hidden="true" />
            <h2 id="language-heading">{t("언어")}</h2>
          </div>
          <fieldset
            className="language-options"
            aria-labelledby="language-heading"
            disabled={languageSaving !== null}
          >
            {languageOptions.map(([language, name]) => (
              <label className="language-option" key={language}>
                <input
                  type="radio"
                  name="calix-language"
                  value={language}
                  checked={currentLanguage === language}
                  onChange={() => { if (language !== currentLanguage && !languageLock.current) setLanguageChoice(language); }}
                />
                <span lang={language}>{name}</span>
                <Check className="language-option-mark" size={17} aria-hidden="true" />
              </label>
            ))}
          </fieldset>
          <div className="setting-row" data-setting="era">
            <div>
              <strong>{t("날짜 표기")}</strong>
              <small><time>{formatFullDate(dateKey(), dateEraSaving ?? data.preferences.date_era)}</time></small>
            </div>
            <select aria-label={t("날짜 표기")} value={dateEraSaving ?? data.preferences.date_era ?? "gregorian"}
              disabled={dateEraSaving !== null} onChange={event => {
                const date_era = event.target.value as DateEra;
                setDateEraSaving(date_era);
                void mutate("preferences.save", { date_era }).catch(() => {}).finally(() => setDateEraSaving(null));
              }}>
              {dateEras.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </div>
        </section>
      </div>
      <div
        role="tabpanel"
        id="settings-pane-calendar"
        aria-labelledby="settings-tab-calendar"
        hidden={category !== "calendar"}
      >
        <section className="glass settings-panel">
          <div className="settings-heading">
            <CalendarDays aria-hidden="true" />
            <h2>{t("일정")}</h2>
          </div>
          <WeekBeginning/>
          <button className="settings-link" data-setting="event-type" onClick={() => setType(true)}>{t("내 일정 카테고리")}{" "}<ArrowUpRight size={17} />
          </button>
          <button className="settings-link" data-setting="holiday" onClick={() => setHoliday(true)}>{t("공휴일 등록")}{" "}<ArrowUpRight size={17} />
          </button>
          <button className="settings-link" data-setting="special" onClick={() => setSpecial(true)}>{t("특수 일정 등록")}{" "}<ArrowUpRight size={17} />
          </button>
        </section>
      </div>
      <div
        role="tabpanel"
        id="settings-pane-app"
        aria-labelledby="settings-tab-app"
        hidden={category !== "app"}
      >
        <section className="glass settings-panel">
          <div className="settings-heading">
            <Download aria-hidden="true" />
            <h2>{t("앱 관리")}</h2>
          </div>
          <GuidePreference/>
          <div className="setting-row settings-autosave">
            <strong>{t("자동 저장 주기")}</strong>
            <select aria-label={t("자동 저장 주기")} value={data.preferences.autosave_minutes ?? 5} disabled={autosaveSaving}
              onChange={event => {
                const minutes = Number(event.target.value);
                setAutosaveSaving(true);
                void mutate("preferences.save", { autosave_minutes: minutes }).catch(() => {}).finally(() => setAutosaveSaving(false));
              }}>
              {[0, 1, 3, 5, 10, 15].map(minutes => <option key={minutes} value={minutes}>
                {minutes ? t("{0}분마다", [minutes]) : t("끄기")}
              </option>)}
            </select>
          </div>
          <OrchardContentSettings onBackup={() => void requestFile("backup")} />
          {appLinks.map(([mode, label]) => (
            <button
              key={mode}
              data-setting={mode}
              className="settings-link"
              disabled={fileBusy}
              onClick={() => {
                if (mode === "credits") openCredits();
                else if (mode === "updates") setUpdates(true);
                else if (mode === "focus-study" || mode === "focus-growth") setFocusRecords(mode === "focus-study" ? "study" : "growth");
                else void requestFile(mode);
              }}
            >
              {t(label)}
              <ArrowUpRight size={17} />
            </button>
          ))}
          {([["guide", "사용 설명서"], ["report-bug", "버그 제보"]] as const).map(([page, label]) => (
            <button key={page} type="button" className="settings-link" data-setting={page}
              onClick={() => void rpc("app.open", { page }).catch((e) => notify(e.message, true))}>
              {t(label)} <ArrowUpRight size={17} aria-hidden="true" />
            </button>
          ))}

          {isTauri() && <button type="button" className="settings-link" data-setting="markdown-default"
            onClick={() => void rpc("interpreter.defaultApps").catch((e) => notify(e.message, true))}>
            {t("Markdown 기본 앱 설정")} <ArrowUpRight size={17} />
          </button>}
          {data.legacyImport && <button type="button" className="settings-link" data-setting="legacy" onClick={openLegacy}>
            {t(legacyLabel(data.legacyImport.mode, data.legacyImport.recovery))}
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>}
          <button
            className="settings-link" data-setting="restart"
            onClick={() => {
              if (isTauri()) requestRestart();
              else notify("앱 재시작은 Windows에서만 가능합니다.");
            }}
          >{t("재시작")}{" "}<ArrowUpRight size={17} />
          </button>
        </section>
        <section className="glass settings-panel">
          <div className="settings-heading"><h2>{t("외부 연동")}</h2></div>
          <label className="menu-option" data-setting="anki">
            <span>
              <strong>{t("Anki 동기화")}</strong>
              <small>{t("이 PC의 Anki 덱별 카드 수와 복습 일정 조회")}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label={t("Anki 동기화")}
              checked={ankiSelection ?? data.preferences.anki_sync === true}
              disabled={ankiSelection !== null || ankiFocus !== null}
              onChange={(event) => {
                const enabled = event.target.checked;
                setAnkiSelection(enabled);
                void mutate("preferences.save", { anki_sync: enabled })
                  .catch(() => {})
                  .finally(() => setAnkiSelection(null));
              }}
            />
          </label>
          {data.preferences.anki_sync && <label className="menu-option" data-setting="anki-focus">
            <span>
              <strong>{t("Anki 학습 자동 기록")}</strong>
              <small>{t("첫 카드부터 ‘Anki / 덱 이름’으로 기록합니다. 학습 화면을 벗어나거나 Anki를 닫으면 기록을 중단합니다.")}</small>
            </span>
            <input type="checkbox" role="switch" aria-label={t("Anki 학습 자동 기록")}
              checked={ankiFocus ?? data.preferences.anki_auto_focus !== false}
              disabled={ankiSelection !== null || ankiFocus !== null}
              onChange={(event) => {
                const enabled = event.target.checked;
                setAnkiFocus(enabled);
                void mutate("preferences.save", { anki_auto_focus: enabled })
                  .catch(() => {})
                  .finally(() => setAnkiFocus(null));
              }}
            />
          </label>}
          <div className="setting-row anki-setup-row">
            <strong>AnkiConnect</strong>
            <AnkiSetup />
          </div>
        </section>
        <ResetSettings />
      </div>
      {languagePrompt && (
        <Modal title={languagePrompt.title} className="settings-choice-dialog"
          beforeClose={() => !languageLock.current} onClose={() => setLanguageChoice(null)}>
          <div className="dialog-actions">
            <span />
            <button type="button" autoFocus disabled={!!languageSaving} onClick={() => setLanguageChoice(null)}>{t("취소")}</button>
            <button type="button" className="primary" disabled={!!languageSaving} onClick={confirmLanguage}>
              {languagePrompt.confirm}
            </button>
          </div>
        </Modal>
      )}
      {focusRecords && <Modal className="focus-record-settings" title={t(focusRecords === "study" ? "학습 기록" : "육성 기록")}
        onClose={() => setFocusRecords(null)}>
        {focusRecords === "study" ? <FocusHistoryList hideTitle /> : <FocusGrowthRecords />}
        <div className="dialog-actions">
          <button type="button" disabled={fileBusy} onClick={() => void requestFile("backup")}>{t("개인 자료 백업")}</button>
        </div>
      </Modal>}
      {type && (
        <Modal title={t("내 일정 카테고리")} onClose={() => setType(false)}>
          <div className="type-list">
            {data.types.map((t) => (
              <div key={t.id}>
                <span style={{ background: t.color }} />
                {t.name}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void mutate("type.save", {
                name: f.get("name"),
                color: f.get("color"),
              })
                .then(() => setType(false))
                .catch(() => {});
            }}
          >
            <div className="form-grid">
              <label>{t("이름")}{" "}<input name="name" required maxLength={40} />
              </label>
              <ColorField caption label={t("색상")} name="color" />
            </div>
            <div className="dialog-actions">
              <span />
              <button className="primary">{t("추가")}</button>
            </div>
          </form>
        </Modal>
      )}
      {holiday && (
        <Modal title={t("공휴일 등록")} onClose={() => setHoliday(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void mutate("holiday.save", {
                date: f.get("date"),
                name: f.get("name"),
                enabled: true,
              })
                .then(() => setHoliday(false))
                .catch(() => {});
            }}
          >
            <label>{t("날짜")}{" "}<DateField label={t("공휴일 날짜")} name="date" defaultValue={dateKey()} />
            </label>
            <label>{t("이름")}{" "}<input name="name" maxLength={80} required />
            </label>
            <div className="dialog-actions">
              <span />
              <button className="primary">{t("등록")}</button>
            </div>
          </form>
        </Modal>
      )}
      {updates && (
        <UpdateDialog
          onClose={() => setUpdates(false)}
          onInstall={() => {
            setUpdates(false);
            requestInstall();
          }}
        />
      )}
      {restore && (
        <Modal
          title={t("백업을 복원할까요?")}
          onClose={() => setRestore(null)}
        >
          <p className="muted">{t("현재 자료를 자동 백업한 뒤 선택한 백업으로 교체합니다.")}</p>
          <label>{t("백업 비밀번호")}<input type="password" autoComplete="current-password" placeholder={t("암호화된 백업만 입력")} value={backupPassword} onChange={event => setBackupPassword(event.target.value)} /></label>
          <div className="dialog-actions">
            <span />
            <button onClick={() => setRestore(null)}>{t("취소")}</button>
            <button
              className="primary"
              disabled={fileBusy}
              onClick={() => {
                setFileBusy(true);
                void mutate("backup.restore", { path: restore, password: backupPassword })
                  .then(() => {
                    setRestore(null);
                    setBackupPassword("");
                    notify("복원됨");
                  })
                  .catch(() => {})
                  .finally(() => setFileBusy(false));
              }}
            >{t("복원")}{" "}</button>
          </div>
        </Modal>
      )}
      {special && (
        <Modal title={t("특수 일정 등록")} className="settings-choice-dialog" onClose={() => setSpecial(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void mutate("special.save", {
                catholic: f.has("catholic"),
                birthday: f.has("birthday"),
              })
                .then(() => setSpecial(false))
                .catch(() => {});
            }}
          >
            <div className="settings-choice-list">
              <label className="menu-option">
                <strong>{t("가톨릭 일정")}</strong>
                <input name="catholic" type="checkbox" role="switch" defaultChecked={data.preferences.catholic} />
              </label>
              <label className="menu-option">
                <strong>???</strong>
                <input name="birthday" type="checkbox" role="switch" defaultChecked={data.preferences.birthday} />
              </label>
            </div>
            <div className="dialog-actions">
              <span />
              <button type="button" onClick={() => setSpecial(false)}>{t("취소")}</button>
              <button className="primary">{t("저장")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
