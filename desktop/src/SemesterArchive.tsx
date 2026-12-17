import { useEffect, useState } from "react";
import { Archive, BookOpen, CheckCircle2, ChevronDown, Clock3, FileText, Video } from "lucide-react";
import { Modal, useCalix } from "./App";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { dueText } from "./dates";
import { locale, semesterName, t, useLanguage } from "./i18n";
import type { Snapshot } from "./types";

type ArchiveKey = NonNullable<Snapshot["semesterArchives"]>[number];
type Work = {
  title: string; kind: "assignment" | "movie" | "manual";
  week: string; due: string | null; done: boolean; verified: boolean; removed: boolean; note: string;
};
type SavedCourse = {
  id: number; name: string; items: Work[];
  attendance: { date: string | null; title: string; status: string }[];
};
type SemesterRecord = ArchiveKey & {
  courses: SavedCourse[]; subjects: string[]; tasks: string[];
  study: { day: string; title: string; courseId: number; seconds: number }[];
};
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
        {item.removed && <span>{t("이클래스에서 내려간 항목")}</span>}
      </small>}
      {item.note && <p>{item.note}</p>}
    </div>
    <span className={item.done ? "archive-done" : undefined}>
      {item.done && <CheckCircle2 size={13} aria-hidden="true" />}
      {t(item.done ? "완료" : item.verified ? "미완료" : "미확인")}
    </span>
  </li>;
}

function SavedCourseRow({ course, seconds }: { course: SavedCourse; seconds: number }) {
  const [open, setOpen] = useState(false);
  const any = course.items.length + course.attendance.length > 0;
  return <details className="semester-subject" onToggle={event => setOpen(event.currentTarget.open)}>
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
      {!any && <p className="semester-empty">{t("과제, 영상, 출결 기록이 없습니다.")}</p>}
      {course.items.length > 0 && <ul className="semester-work">
        {course.items.map((item, i) => <WorkRow key={i} item={item} />)}
      </ul>}
      {course.attendance.length > 0 && <details className="semester-attendance">
        <summary>{t("출결")} ({course.attendance.length})</summary>
        <ul className="semester-work">
          {course.attendance.map((item, i) => <li key={i}>
            <time>{item.date?.slice(0, 10)}</time><strong>{item.title}</strong>
            <span>{t(labels[item.status] ?? "미확인")}</span>
          </li>)}
        </ul>
      </details>}
    </>}
  </details>;
}

function SavedStudy({ rows }: { rows: SemesterRecord["study"] }) {
  const [shown, setShown] = useState(12);
  return <section className="semester-study">
    <h3><Clock3 size={16} aria-hidden="true" />{t("학습 기록")}</h3>
    <ul className="semester-work">
      {rows.slice(0, shown).map((row, i) => <li key={i}>
        <time>{row.day}</time><strong>{row.title || t("개인 학습")}</strong><span>{duration(row.seconds)}</span>
      </li>)}
    </ul>
    {shown < rows.length && <button type="button" onClick={() => setShown(shown + 24)}>{t("더 보기")}</button>}
  </section>;
}

function RecordBody({ record }: { record: SemesterRecord }) {
  const all = record.courses.flatMap(course => course.items);
  const seconds = new Map<number, number>();
  let total = 0;
  for (const row of record.study) {
    total += row.seconds;
    seconds.set(row.courseId, (seconds.get(row.courseId) ?? 0) + row.seconds);
  }
  return <>
    <dl className="semester-stats">
      <div><dt>{t("과제 완료")}</dt><dd>{count(all, "assignment")}</dd></div>
      <div><dt>{t("영상 수강")}</dt><dd>{count(all, "movie")}</dd></div>
      <div><dt>{t("집중 시간")}</dt><dd>{duration(total)}</dd></div>
    </dl>
    {record.courses.map(course =>
      <SavedCourseRow key={course.id} course={course} seconds={seconds.get(course.id) ?? 0} />)}
    {(record.subjects.length > 0 || record.tasks.length > 0) && <dl className="semester-personal">
      {record.subjects.length > 0 && <div><dt>{t("직접 추가한 과목")}</dt><dd>{record.subjects.join(", ")}</dd></div>}
      {record.tasks.length > 0 && <div><dt>{t("직접 추가한 과제")}</dt><dd>{record.tasks.join(", ")}</dd></div>}
    </dl>}
    {record.study.length > 0 && <SavedStudy rows={record.study} />}
    {!record.courses.length && !record.subjects.length && !record.tasks.length && !record.study.length &&
      <p className="semester-empty">{t("이 학기에 저장된 학습 내역이 없습니다.")}</p>}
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
  const fmt = new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "medium" });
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
        {versions.map(row => <option key={row.savedAt} value={row.savedAt}>{fmt.format(new Date(row.savedAt))}</option>)}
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
  const entries = data.semesterArchives;
  if (!entries?.length) return null;
  return <>
    <button type="button" aria-haspopup="dialog" className="semester-archive-button" onClick={() => setOpen(true)}>
      <Archive size={16} aria-hidden="true" />{t("학기 기록")}
    </button>
    {open && <ArchiveDialog key={data.plannerContext} entries={entries} onClose={() => setOpen(false)} />}
  </>;
}
