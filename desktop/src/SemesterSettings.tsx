import { currentDateEra } from "./dateEra";
import { semesterName, t, useLanguage } from "./i18n";
import { useState } from "react";
import { inProgram, programOf, programTerms, type Program } from "./academicProgram";
import { Archive, ArrowRight, GraduationCap, CalendarRange, Check, ChevronDown, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { InlineError } from "./InlineError";
import { SemesterArchiveButton } from "./SemesterArchive";
import { Modal, useCalix } from "./App";
import { NumberField } from "./NumberField";
import { rpc } from "./bridge";
import { usePendingFocus } from "./Study";
import type { Snapshot } from "./types";
import "./semester-settings.css";

type Term = Snapshot["timetableTerms"][number];
type Rosters = Record<string, number[]>;
type TransferOptions = { rosters: Rosters; protected: Rosters };

type Destination = { name: string; year?: number; term?: number | string; program?: Program };

function nextRegularTerm(main: string) {
  const match = /^(\d{4})학년도 (1학기|2학기|여름 계절학기|겨울 계절학기)$/.exec(main.replace(/^대학원 /, ""));
  if (!match) return null;
  const second = match[2] === "1학기" || match[2] === "여름 계절학기";
  return { year: Math.min(2200, Number(match[1]) + (second ? 0 : 1)), term: second ? "2" : "1" };
}

function FinishSemester({ destination, onClose, onBack }: {
  destination: Destination; onClose: () => void; onBack?: () => void;
}) {
  useLanguage();
  const { data, mutate } = useCalix();
  const [previous] = useState(data.mainTerm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { name, year, term } = destination;
  const returning = year == null;
  const changing = !inProgram(previous, name);
  const pending = usePendingFocus();

  async function save() {
    if (saving || pending || previous === name) return;
    setSaving(true);
    setError("");
    try {
      await mutate(changing && !data.timetableConfigured ? "semester.configure" : "semester.main",
        year == null ? { name, previous } : { create: true, year, term, previous, program: destination.program },
        { inlineError: true });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return <Modal title={t(changing ? "학업 과정을 변경할까요?" : "이번 학기를 마칠까요?")} className="semester-finish"
    beforeClose={() => !saving} onClose={onClose}>
    <div className="semester-transition">
      <div><small>{t("현재 학기")}</small><strong>{semesterName(previous)}</strong></div>
      <ArrowRight size={18} aria-hidden="true" />
      <div><small>{t("변경할 학기")}</small><strong>{semesterName(name)}</strong></div>
    </div>
    <p className="semester-explain"><Archive size={18} aria-hidden="true" />
      <span>{t(changing ? "과목, 시간표, 학점은 과정별로 관리합니다." : "이번 학기 과목과 학습 기록을 이 PC에 보관합니다.")}
        <small>{t("누적 집중 시간과 과수원 보상 유지")}</small>
      </span>
    </p>
    <p className="semester-destination">{returning
      ? t("선택한 학기의 과목과 시간표를 불러옵니다.")
      : t("새 학기는 과목과 시간표가 비어 있습니다.")}</p>
    <InlineError message={pending ? t("학기를 변경하려면 학습 타이머를 종료하세요. 누적 집중 시간은 유지됩니다.") : error} />
    <div className="dialog-actions">
      {onBack && <button type="button" className="semester-back" disabled={saving} onClick={onBack}>{t("이전")}</button>}
      <button type="button" disabled={saving} onClick={onClose}>{t("취소")}</button>
      <button type="button" className="primary" disabled={saving || pending} onClick={() => void save()}>
        <Check size={16} aria-hidden="true" />{t(saving ? "저장 중" : "저장하고 전환")}
      </button>
    </div>
  </Modal>;
}

export function SetMainSemester({ name }: { name: string }) {
  useLanguage();
  const { data } = useCalix();
  const [confirm, setConfirm] = useState(false);
  if (name === data.mainTerm) return null;
  return <>
    <button type="button" className="semester-use" aria-haspopup="dialog" onClick={() => setConfirm(true)}>
      {t("메인 학기로 설정")}
    </button>
    {confirm && <FinishSemester destination={{ name }} onClose={() => setConfirm(false)} />}
  </>;
}

export function ProgramControl() {
  useLanguage();
  const { data } = useCalix();
  const current = programOf(data.mainTerm);
  const other = current === "graduate" ? "undergraduate" : "graduate";
  const [adding, setAdding] = useState(false);
  const [destination, setDestination] = useState<Destination>();
  const [initial, setInitial] = useState<Destination>();
  function choose() {
    const previous = data.otherProgramTerm ?? programTermsForOther();
    if (previous) setDestination({ name: previous });
    else { setInitial(undefined); setAdding(true); }
  }
  function programTermsForOther() {
    return [...data.timetableTerms].reverse().find(item => programOf(item.name) === other)?.name;
  }
  return <>
    <div className="academic-toggle" role="group" aria-label={t("학업 과정")}>
      {(["undergraduate", "graduate"] as const).map(id =>
        <button type="button" aria-pressed={current === id} key={id}
          aria-haspopup={id !== current ? "dialog" : undefined}
          onClick={() => { if (id !== current) choose(); }}>
          {id === "graduate" ? <><GraduationCap size={16} aria-hidden="true"/>{t("대학원")}<small>Beta</small></> : t("학부")}
        </button>
      )}
    </div>
    {adding && <TermEditor setup={false} program={other} initial={initial} onClose={() => setAdding(false)}
      onSaved={() => setAdding(false)} onDraft={draft => { setAdding(false); setDestination(draft); }}/>}
    {destination && <FinishSemester destination={destination} onClose={() => setDestination(undefined)}
      onBack={destination.year == null ? undefined : () => {
        setInitial(destination); setDestination(undefined); setAdding(true);
      }}/>}
  </>;
}

export function MainSemesterControl() {
  useLanguage();
  const { data } = useCalix();
  const [dialog, setDialog] = useState<"change" | "add" | "setup" | null>(null);
  const [next, setNext] = useState<Destination | null>(null);
  const [draft, setDraft] = useState<Destination>();
  const term = data.timetableConfigured ? semesterName(data.mainTerm) : t("학기 설정");
  const choose = (destination: Destination) => {
    setDialog(null);
    setNext(destination);
  };

  return <>
    <button className="home-semester-button" type="button" aria-haspopup="dialog"
      aria-label={data.timetableConfigured ? t("메인 학기") + " " + term : term}
      title={t("메인 학기")} onClick={() => setDialog(data.timetableConfigured ? "change" : "setup")}>
      <CalendarRange size={17} aria-hidden="true" />
      <span>{term}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </button>
    {dialog === "change" && (
      <Modal title={t("학기 변경")} onClose={() => setDialog(null)} className="semester-picker">
        <div className="semester-current">
          <CalendarRange size={19} aria-hidden="true" /><strong>{term}</strong>
          <span className="count-pill">{t("현재 학기")}</span>
        </div>
        <button type="button" className="semester-create" onClick={() => { setDraft(undefined); setDialog("add"); }}>
          <Plus size={17} aria-hidden="true" />{t("새 학기 추가")}
        </button>
        <div className="semester-options">
          {programTerms(data).reverse().filter(entry => entry.name !== data.mainTerm).map(entry => (
            <button type="button" key={entry.name} onClick={() => choose({ name: entry.name })}>
              {semesterName(entry.name)}<ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        <SemesterArchiveButton />
      </Modal>
    )}
    {(dialog === "setup" || dialog === "add") && (
      <TermEditor setup={dialog === "setup"} initial={dialog === "add" ? draft : undefined} onClose={() => setDialog(dialog === "add" ? "change" : null)}
        onDraft={dialog === "add" ? choose : undefined} onSaved={() => setDialog(null)} />
    )}
    {next && <FinishSemester destination={next} onClose={() => setNext(null)} onBack={() => {
      setDraft(next);
      setNext(null);
      setDialog(next.year == null ? "change" : "add");
    }} />}
  </>;
}

export function SemesterSettings() {
  useLanguage();
  const { data, notify } = useCalix();
  const [add, setAdd] = useState(false);
  const [transfer, setTransfer] = useState<TransferOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const { timetableTerms: terms, mainTerm } = data;
  const openMove = async () => {
    setLoading(true);
    try {
      setTransfer(await rpc<TransferOptions>("semester.roster", { forMove: true }));
    } catch (error) {
      notify((error as Error).message, true);
    } finally {
      setLoading(false);
    }
  };
  return <>
    <section className="glass settings-panel semester-settings">
      <div className="settings-heading"><CalendarRange aria-hidden="true" /><h2>{t("학기")}</h2><ProgramControl /></div>
      {data.timetableConfigured ? <>
        <div className="semester-settings-controls">
          <button type="button" onClick={() => setAdd(true)}><Plus size={16} aria-hidden="true" />{t("학기 추가")}</button>
          <button type="button" disabled={loading || terms.length < 2 || !(data.coursesByTerm ? Object.values(data.coursesByTerm).some(rows => rows.length) : data.courses.length)}
            onClick={() => void openMove()}>{t("Canvas 과목 옮기기")}</button>
          <SemesterArchiveButton />
        </div>
        <ul className="semester-list">
          {programTerms(data).map((term) => <li key={term.name}>
            <strong>{semesterName(term.name)}</strong>
            {term.name === mainTerm ? <span className="count-pill">{t("메인 학기")}</span> : <SetMainSemester name={term.name} />}
          </li>)}
        </ul>
      </> : <p className="muted">{t("홈에서 메인 학기를 설정하세요.")}</p>}
    </section>
    {add && <TermEditor setup={false} onClose={() => setAdd(false)} onSaved={() => setAdd(false)} />}
    {transfer && <CourseTransfer terms={terms} options={transfer} onClose={() => setTransfer(null)} />}
  </>;
}

export function TermEditor({ setup, onClose, onSaved, onDraft, initial, program }: {
  program?: Program;
  initial?: Destination;
  onDraft?: (destination: Destination) => void;
  setup: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  useLanguage();
  const { data, mutate } = useCalix();
  const today = new Date();
  const programId = program ?? programOf(data.mainTerm);
  const firstTerm = program && !data.timetableTerms.some(entry => programOf(entry.name) === program);
  const suggested = setup || firstTerm ? null : nextRegularTerm(data.mainTerm);
  const [year, setYear] = useState(initial?.year ?? suggested?.year ?? today.getFullYear());
  const [term, setTerm] = useState(String(initial?.term ?? suggested?.term ?? (today.getMonth() < 7 ? "1" : "2")));
  const name = (programId === "graduate" ? "대학원 " : "") + String(year) + "학년도 " + term + (term === "1" || term === "2" ? "학기" : " 계절학기");
  const exists = !setup && data.timetableTerms.some(entry => entry.name === name);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Modal title={firstTerm ? t(program === "graduate" ? "대학원 첫 학기" : "학부 첫 학기") : setup ? t("메인 학기 설정") : t("학기 추가")} onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (saving || exists) return;
        const params = { year, program: programId, term: term === "1" || term === "2" ? Number(term) : term };
        if (onDraft) {
          onDraft({ name, ...params });
          return;
        }
        setSaving(true);
        void mutate(setup ? "semester.configure" : "semester.add", params, { inlineError: true })
          .then((result) => onSaved(String(result))).catch((e: Error) => setError(e.message)).finally(() => setSaving(false));
      }}>
        {setup && <p className="semester-warning"><TriangleAlert size={18} aria-hidden="true" />
          <span>{t("기존 시간표와 학점을 이 학기에 연결합니다.")}</span>
        </p>}
        <div className="form-grid">
          <label>{t("학년도")}{currentDateEra() !== "gregorian" && " (" + t("서력") + ")"}<NumberField aria-label={t("학년도")} onFocus={e=>e.currentTarget.select()} min={1900} max={2200}
            step={1} required value={year} onValueChange={setYear} /></label>
          <label>{t("학기")}<select value={term} onChange={(event) => setTerm(event.target.value)}>
            <option value="1">{t("1학기")}</option><option value="2">{t("2학기")}</option>
            <option value="여름">{t("여름 계절학기")}</option><option value="겨울">{t("겨울 계절학기")}</option>
          </select></label>
        </div>
        {currentDateEra() !== "gregorian" && <output>{semesterName(name)}</output>}
        <InlineError message={exists ? t("이미 등록된 학기입니다.") : error} />
        <div className="dialog-actions">
          <span />
          <button type="button" disabled={saving} onClick={onClose}>{t("취소")}</button>
          <button className="primary" disabled={saving || exists}>{t(setup ? "설정" : onDraft ? "다음" : "추가")}</button>
        </div>
      </form>
    </Modal>
  );
}

function CourseTransfer({ terms, options, onClose }: { terms: Term[]; options: TransferOptions; onClose: () => void }) {
  const { rosters } = options;
  useLanguage();
  const { data, mutate, notify } = useCalix();
  const [source, setSource] = useState(
    [...terms].reverse().find((term) => term.name !== data.mainTerm && rosters[term.name]?.length)?.name ?? data.mainTerm,
  );
  const [target, setTarget] = useState(
    source === data.mainTerm ? [...terms].reverse().find((term) => term.name !== source)?.name ?? "" : data.mainTerm,
  );
  const [selected, setSelected] = useState(new Set<number>());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const enrolled = new Set(rosters[source]);
  const protectedIds = new Set(options.protected[source]);
  const courses = (data.coursesByTerm?.[source] ?? data.courses).filter((course) => enrolled.has(course.id));
  return <Modal title={t("Canvas 과목 옮기기")} onClose={() => { if (!saving) onClose(); }}>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (saving || !selected.size || source === target) return;
      setSaving(true);
      setError("");
      void mutate("semester.move", { source, target, course_ids: [...selected] }, { inlineError: true })
        .then(count => { notify(t("과목 {0}개 이동 완료", [String(count)])); onClose(); })
        .catch((e: Error) => setError(e.message)).finally(() => setSaving(false));
    }}>
      <div className="form-grid">
        <label>{t("출발 학기")}<select value={source} disabled={saving} onChange={(event) => {
          if (event.target.value === target) setTarget(source);
          setSource(event.target.value);
          setError("");
          setSelected(new Set());
        }}>{terms.map((term) => <option key={term.name} value={term.name}>{semesterName(term.name)}</option>)}</select></label>
        <label>{t("이동할 학기")}<select value={target} disabled={saving} onChange={event => { setTarget(event.target.value); setError(""); }}>
          {terms.filter(term => term.name !== source).map((term) => <option key={term.name} value={term.name}>{semesterName(term.name)}</option>)}
        </select></label>
      </div>
      {courses.length ? <div className="grade-import-list">
        {courses.map((course) => <label key={course.id}>
          <input type="checkbox" checked={selected.has(course.id)} disabled={saving || protectedIds.has(course.id)} onChange={(event) => {
            setError("");
            const next = new Set(selected);
            if (event.target.checked) next.add(course.id);
            else next.delete(course.id);
            setSelected(next);
          }} />
          <span>{course.name}</span>
          {protectedIds.has(course.id) && <small className="semester-protected">{t("학점 기록 있음")}</small>}
        </label>)}
      </div> : <p className="muted">{t("등록된 Canvas 과목 없음")}</p>}
      <InlineError message={error} />
      <div className="dialog-actions">
        <span />
        <button type="button" disabled={saving} onClick={onClose}>{t("취소")}</button>
        <button className="primary" disabled={saving || !selected.size || source === target}>{t("과목 옮기기")}</button>
      </div>
    </form>
  </Modal>;
}
