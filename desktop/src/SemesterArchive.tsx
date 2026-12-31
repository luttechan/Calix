import { dayStamp, datePrinter } from "./dateEra";
import { inProgram } from "./academicProgram";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Archive, BookOpen, CheckCircle2, ChevronDown, Clock3, FileText, Search, Video, X } from "lucide-react";
import { Modal, useCalix } from "./App";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { dueText } from "./dates";
import { locale, semesterName, t, useLanguage } from "./i18n";
import { PagePicker, usePagedList } from "./PagePicker";
import { filterSemester, type ArchiveKey, type SavedCourse, type SemesterRecord, type Work } from "./semesterHistory";

const labels: Record<string, string> = {
  attendance: "출석", late: "지각", absent: "결석", excused: "공결",
};

function duration(seconds: number) {
  const parts = [[Math.floor(seconds / 3600), "hour"], [Math.floor(seconds / 60) % 60, "minute"], [seconds % 60, "second"]] as const;
  return parts.filter(([amount]) => amount > 0).map(([amount, unit]) =>
    new Intl.NumberFormat(locale(), { style: "unit", unit, unitDisplay: "short" }).format(amount),
  ).join(" ") || t("기록 없음");
}

function count(items: Work[], kind: Work["kind"]) {
  const rows = items.filter(item => item.kind === kind);
  return rows.filter(item => item.done).length + " / " + rows.length;
}

function WorkRow({ item }: { item: Work }) {
  const Icon = item.kind === "assignment" ? FileText : item.kind === "movie" ? Video : BookOpen;
  return <li>
    <Icon size={15} aria-label={t(item.kind === "assignment" ? "과제" : item.kind === "movie" ? "영상" : "직접 입력")} />
    <div>
      <strong>{item.title}</strong>
      {(item.week || item.due || item.removed) && <small>
        {item.week && <span>{item.week}</span>}{item.due && <span>{dueText(item.due)}</span>}
        {item.removed && <span>{t("이클래스 게시 종료 항목")}</span>}
      </small>}
      {item.note && <p>{item.note}</p>}
    </div>
    <span className={item.done ? "archive-done" : undefined}>
      {item.done && <CheckCircle2 size={13} aria-hidden="true" />}
      {t(item.done ? "완료" : item.verified ? "미완료" : "미확인")}
    </span>
  </li>;
}

function Pages<T>({ rows, label, render }: {
  rows: T[]; label: string; render: (row: T, index: number) => ReactNode;
}) {
  const size = 12;
  const [page, setPage] = useState(0);
  const { list, go } = usePagedList(page, setPage);
  return <div className="semester-pages" ref={list} tabIndex={-1}>
    {rows.length > size && <PagePicker page={page + 1} pages={Math.ceil(rows.length / size)}
      label={label} onChange={go} />}
    <ul className="semester-work">{rows.slice(page * size, (page + 1) * size).map(render)}</ul>
  </div>;
}

function SavedCourseRow({ course, seconds, searching }: {
  course: SavedCourse; seconds: number; searching: boolean;
}) {
  const [open, setOpen] = useState(searching);
  const any = course.items.length + course.attendance.length > 0;
  return <details className="semester-subject" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <BookOpen size={17} aria-hidden="true" />
      <strong>{course.name}</strong>
      <small>{seconds > 0 && <span>{duration(seconds)}</span>}
        {course.items.length > 0 && <span>{t("완료")} {course.items.filter(item => item.done).length} / {course.items.length}</span>}
        {course.attendance.length > 0 && <span>{t("출결")} {course.attendance.length}</span>}
      </small>
      <ChevronDown size={15} aria-hidden="true" />
    </summary>
    {open && <>
      {!any && <p className="semester-empty">{t("과제, 영상, 출결 기록 없음")}</p>}
      {course.items.length > 0 && <Pages rows={course.items} label={course.name}
        render={(item, i) => <WorkRow key={i} item={item} />} />}
      {course.attendance.length > 0 && <details className="semester-attendance" open={searching}>
        <summary>{t("출결")} ({course.attendance.length})</summary>
        <Pages rows={course.attendance} label={t("출결")} render={(item, i) =>
          <li key={i}>
            <time>{dayStamp(item.date?.slice(0, 10))}</time><strong>{item.title}</strong>
            <span>{t(labels[item.status] ?? "미확인")}</span>
          </li>} />
      </details>}
    </>}
  </details>;
}

function RecordBody({ record }: { record: SemesterRecord }) {
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const query = search.trim();
  const untitled = t("개인 학습");
  const filtered = useMemo(() => filterSemester(record, query, untitled), [record, query, untitled]);
  const all = useMemo(() => record.courses.flatMap(course => course.items), [record]);
  const seconds = new Map<number, number>();
  let total = 0;
  for (const row of record.study) {
    total += row.seconds;
    seconds.set(row.courseId, (seconds.get(row.courseId) ?? 0) + row.seconds);
  }
  const empty = !filtered.courses.length && !filtered.subjects.length && !filtered.tasks.length && !filtered.study.length;
  const clear = () => { setSearch(""); input.current?.focus(); };
  return <>
    <dl className="semester-stats">
      <div><dt>{t("과제 완료")}</dt><dd>{count(all, "assignment")}</dd></div>
      <div><dt>{t("영상 수강")}</dt><dd>{count(all, "movie")}</dd></div>
      <div><dt>{t("집중 시간")}</dt><dd>{duration(total)}</dd></div>
    </dl>
    {(!empty || search) && <div className="record-filter semester-find">
      <Search size={16} aria-hidden="true" />
      <input type="search" ref={input} value={search} onChange={event => setSearch(event.target.value)}
        aria-label={t("학기 기록 검색")} maxLength={160} placeholder={t("과목, 과제, 영상, 메모, 날짜 검색")}
        onKeyDown={event => {
          if (event.key === "Escape" && search && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            clear();
          }
        }} />
      {search && <button type="button" className="icon-button" aria-label={t("검색어 지우기")}
        onClick={clear}><X size={15} aria-hidden="true" /></button>}
    </div>}
    <div className="semester-results" key={query}>
      {filtered.courses.map(course =>
        <SavedCourseRow key={course.id} course={course} searching={!!query}
          seconds={query ? 0 : seconds.get(course.id) ?? 0} />)}
      {(filtered.subjects.length > 0 || filtered.tasks.length > 0) && <dl className="semester-personal">
        {filtered.subjects.length > 0 && <div><dt>{t("직접 추가한 과목")}</dt><dd>{filtered.subjects.join(", ")}</dd></div>}
        {filtered.tasks.length > 0 && <div><dt>{t("직접 추가한 과제")}</dt><dd>{filtered.tasks.join(", ")}</dd></div>}
      </dl>}
      {filtered.study.length > 0 && <section className="semester-study">
        <h3><Clock3 size={16} aria-hidden="true" />{t("학습 기록")}</h3>
        <Pages rows={filtered.study} label={t("학습 기록 페이지")} render={(row, i) =>
          <li key={i}>
            <time dateTime={row.day}>{dayStamp(row.day)}</time><strong>{row.title || untitled}</strong><span>{duration(row.seconds)}</span>
          </li>} />
      </section>}
      {empty && <p role="status" className="semester-empty">
  {query ? t("검색 결과 없음") : t("해당 학기 학습 기록 없음")}
      </p>}
    </div>
  </>;
}

function ArchiveDialog({ entries, onClose }: { entries: ArchiveKey[]; onClose: () => void }) {
  useLanguage();
  const [term, setTerm] = useState(entries[0].name);
  const [savedAt, setSavedAt] = useState(entries[0].savedAt);
  const [record, setRecord] = useState<SemesterRecord | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const names = [...new Set(entries.map(entry => entry.name))];
  const versions = entries.filter(entry => entry.name === term);
  const fmt = datePrinter({ dateStyle: "medium", timeStyle: "medium" });
  useEffect(() => {
    let current = true;
    setError("");
    setRecord(null);
    void rpc<SemesterRecord>("semester.archive", { name: term, savedAt }).then(
      result => { if (current) setRecord(result); },
      (err: Error) => { if (current) setError(err.message); },
    );
    return () => { current = false; };
  }, [term, savedAt, retry]);

  return <Modal title={t("학기 기록")} onClose={onClose} wide className="semester-archive">
    <div className="semester-record-tools">
      <select aria-label={t("학기")} value={term} onChange={event => {
        const name = event.target.value;
        setTerm(name);
        setSavedAt(entries.find(entry => entry.name === name)!.savedAt);
      }}>
        {names.map(name => <option key={name} value={name}>{semesterName(name)}</option>)}
      </select>
      {versions.length > 1 ? <select aria-label={t("저장 시점")} value={savedAt}
        onChange={event => setSavedAt(event.target.value)}>
        {versions.map((row, index) => <option key={row.savedAt} value={row.savedAt}>
          #{versions.length - index}  {fmt.format(new Date(row.savedAt))}
        </option>)}
      </select> : <span>{t("이 PC에 저장")} <time>{fmt.format(new Date(savedAt))}</time></span>}
    </div>
    {error ? <><InlineError message={error} /><button type="button" onClick={() => setRetry(retry + 1)}>{t("다시 시도")}</button></>
      : record && record.name === term && record.savedAt === savedAt
        ? <RecordBody key={term + savedAt} record={record} />
        : <p role="status" className="semester-empty">{t("불러오는 중")}</p>}
  </Modal>;
}

export function SemesterArchiveButton() {
  useLanguage();
  const { data } = useCalix();
  const [open, setOpen] = useState(false);
  const entries = data.semesterArchives?.filter(item => inProgram(data.mainTerm, item.name));
  if (!entries?.length) return null;
  return <>
    <button type="button" aria-haspopup="dialog" className="semester-archive-button" onClick={() => setOpen(true)}>
      <Archive size={16} aria-hidden="true" />{t("학기 기록")}
    </button>
    {open && <ArchiveDialog key={data.plannerContext} entries={entries} onClose={() => setOpen(false)} />}
  </>;
}
