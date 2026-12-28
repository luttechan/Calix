import { weekdayInk } from "./calendarInk";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileCheck2,
  FileUp,
  GraduationCap,
  Undo2,
  Layers3,
  ListChecks,
  Pin,
  PencilLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { programOf, sortedTerms } from "./academicProgram";
import { semesterName, t } from "./i18n";
import { weekdays } from "./dates";
import { fields, fieldName, type AreaKey } from "./bufsModel";
import {
  evaluatePlan,
  rounded,
  options,
  uid,
  type Candidate,
  type Choice,
  type Registered,
  type Sheet,
  type Slot,
} from "./enrollment";
import {
  applyCandidates,
  areaFor,
  catalogIndex,
  courseText,
  courseKey,
  recommend,
  suggestArea,
  type Catalog,
  type Filters,
  type Picked,
  type SourceCourse,
} from "./catalogPlan";
import "./course-guide.css";
import { courseArea, courseSearchText, courseTokens, matchingView, offeringTopic, savedCatalog, topicLabel } from "./catalogDesk";
import { CatalogDesk } from "./CourseDesk";
import { AreaStamp, CourseTimes } from "./CourseLabels";
import { SuggestField } from "./SuggestField";

type Props = {
  context?: string;
  term: string;
  doc: Sheet;
  live: Registered[];
  option: Choice;
  openTerm: (term: string, source: Catalog) => void;
  initial?: Catalog;
  close: () => void;
  busy: boolean;
  save: (sheet: Sheet, unit: Choice, stay?: boolean) => Promise<boolean>;
  week: (rows: Candidate[], kept: Set<string>) => ReactNode;
};
const kinds = ["시간표 가져오기", "희망 과목", "희망 조건", "추천 시간표"] as const;
const courseLabel = (row: Pick<SourceCourse, "code" | "section">) =>
  [row.code, row.section].filter(Boolean).join("-");
const credit = (n: number) => t("{0}학점", [n]);
const available = (source: SourceCourse) => source.mode !== "pending" && !source.conflict;
const sorted = new Intl.Collator("ko", { numeric: true }).compare;
const uniq = (values: string[]) => [...new Set(values)].filter(Boolean).sort(sorted);

function asData(chunk: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error(t("파일을 읽지 못했습니다.")));
    reader.readAsDataURL(chunk);
  });
}
// Local sidecar only. Do not send the filename, native path or bytes to cloud.
async function readCatalog(
  file: Blob,
  context: string | undefined,
  active: () => boolean,
  progress: (n: number) => void,
) {
  if (!file.size) throw new Error(t("빈 파일입니다."));
  const upload = uid();
  const windowSize = 512 * 1024;
  let offset = 0, complete = false, sequential = true;
  try {
    while (offset < file.size) {
      const part = file.slice(offset, offset + windowSize);
      const document = await asData(part);
      if (!active()) break;
      const reply = await rpc<Catalog | { nextOffset: number } | null>("timetable.plan.catalog", {
        context,
        upload,
        seekable: true,
        offset,
        size: file.size,
        document,
      });
      if (reply && !("nextOffset" in reply)) {
        complete = true;
        if (active()) progress(100);
        return reply;
      }
      if (!active()) break;
      // Seek directly to OLE / ZIP entries. The last byte may be requested
      // before the body, so switch to an indeterminate progress bar on seek.
      const next: number = reply?.nextOffset ?? offset + part.size;
      if (!Number.isSafeInteger(next) || next <= 0 || next >= file.size ||
          next % windowSize || next === offset) break;
      sequential = sequential && next === offset + part.size;
      offset = next;
      progress(sequential ? Math.floor((offset / file.size) * 100) : -1);
    }
    throw new Error(t("시간표를 다시 선택하세요."));
  } finally {
    if (!complete)
      void rpc("timetable.plan.catalog", { context, upload, cancel: true }).catch(() => {});
  }
}

function Correction({
  source,
  confirm,
  close,
}: {
  source: SourceCourse;
  confirm: (row: SourceCourse) => void;
  close: () => void;
}) {
  const [online, choose] = useState(false);
  const blank = (): Slot => ({ day: 0, start: "09:00", end: "09:50", room: source.room });
  const [slots, set] = useState<Slot[]>([blank()]);
  const patch = (i: number, data: Partial<Slot>) =>
    set((s) => s.map((item, n) => (i === n ? { ...item, ...data } : item)));
  const invalid = slots.some(
    (s, i) =>
      !s.start ||
      !s.end ||
      s.start >= s.end ||
      slots.slice(0, i).some((m) => s.day === m.day && s.start < m.end && s.end > m.start),
  );
  return (
    <Modal title={t("수업 시간 확인")} onClose={close} className="reg-correction">
      <h3>
        {source.title} <small>{courseLabel(source)}</small>
      </h3>
      <p>
        {[source.time || t("시간 미정"), source.room, source.professor, ...source.notes]
          .filter(Boolean)
          .join(" / ")}
      </p>
      <div className="segmented">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            aria-pressed={v === online}
            type="button"
            onClick={() => choose(v)}
          >
            {t(v ? "온라인 비동기" : "수업 시간 지정")}
          </button>
        ))}
      </div>
      {!online && (
        <>
          {slots.map((s, i) => (
            <div className="reg-slot" key={i}>
              <select
                aria-label={t("요일")}
                value={s.day}
                onChange={(e) => patch(i, { day: +e.target.value })}
              >
                {weekdays.map((d, n) => (
                  <option value={n} key={d} data-calendar-ink={weekdayInk(n)}>
                    {t(d)}
                  </option>
                ))}
              </select>
              <input
                type="time"
                aria-label={t("시작 시간")}
                value={s.start}
                onChange={(e) => patch(i, { start: e.target.value })}
              />
              <input
                type="time"
                aria-label={t("종료 시간")}
                value={s.end}
                onChange={(e) => patch(i, { end: e.target.value })}
              />
              <input
                placeholder={t("강의실")}
                aria-label={t("강의실")}
                maxLength={100}
                value={s.room}
                onChange={(e) => patch(i, { room: e.target.value })}
              />
              <button
                type="button"
                className="icon-button"
                disabled={slots.length <= 1}
                aria-label={t("삭제")}
                onClick={() => set((all) => all.filter((_, n) => n !== i))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="quiet"
            disabled={slots.length >= 14}
            onClick={() => set((list) => [...list, blank()])}
          >
            <Plus size={16} />
            {t("시간 추가")}
          </button>
          {invalid && <p role="alert">{t("시작과 종료 시간, 중복 여부를 확인하세요.")}</p>}
        </>
      )}
      <div className="dialog-actions">
        <button type="button" onClick={close}>
          {t("취소")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!online && invalid}
          onClick={() =>
            confirm({
              ...source,
              mode: online ? "online" : "class",
              slots: online ? [] : slots,
            })
          }
        >
          {t("확인 후 담기")}
        </button>
      </div>
    </Modal>
  );
}

export function CourseGuide({
  context,
  term,
  live,
  doc,
  option,
  initial,
  openTerm,
  close,
  busy,
  save,
  week,
}: Props) {
  const { data } = useCalix();
  const [imported, setSource] = useState(initial);
  const [destination, setDestination] = useState(term);
  const source = useMemo(() => imported?.candidates.length === 0
    ? savedCatalog(doc,term) : imported, [imported,doc,term]);
  const searchField = useRef<HTMLInputElement>(null);
  const [page, go] = useState(initial ? 1 : 0);
  const [message, fail] = useState("");
  const [working, wait] = useState(false);
  const [percent, progress] = useState(0);
  const [paste, showPaste] = useState(false);
  const [raw, pasteText] = useState("");
  const [drag, hover] = useState(false);
  const [direct, showDirect] = useState(true);
  const [manualStart, setManual] = useState(false);
  const [section, setSection] = useState("");
  const [day, setDay] = useState("");
  const [query, find] = useState("");
  const needle = useDeferredValue(query);
  const [dept, department] = useState("");
  const [year, grade] = useState("");
  const [part, subject] = useState("");
  const resetSearch = () => { find(""); department(""); grade(""); subject(""); setSection(""); setDay(""); };
  const [open, expand] = useState("");
  const [fix, correct] = useState<number>();
  const [basket, setBasket] = useState<Picked[]>([]);
  const [size, more] = useState(40);
  const [active, look] = useState(0);
  const [exit, checkExit] = useState(false);
  const [filters, adjust] = useState<Filters>({
    unit: option,
    free: [],
    from: "08:00",
    to: "23:00",
    target: null,
    priority: "compact",
  });
  const [tryPlan, generate] = useState<ReturnType<typeof recommend>>();
  const token = useRef(0),
    file = useRef<HTMLInputElement>(null),
    body = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      ++token.current;
    },
    [],
  );
  useEffect(() => {
    body.current?.scrollTo(0, 0);
    fail("");
    checkExit(false);
  }, [page]);
  useEffect(() => {
    more(40);
    body.current?.querySelector(".reg-list")?.scrollTo(0, 0);
  }, [dept, year, part, section, day, needle]);
  const sourceTerm = (c: Catalog) =>
    c.term ? (programOf(term) === "graduate" ? "대학원 " : "") + c.term : term;
  const failedImport = page === 0 && !!message;
  const canRestore = failedImport && !!imported?.candidates.length;
  const mismatched = imported && sourceTerm(imported) !== term;
  const unspecified = !!imported?.candidates.length && !imported.term;
  useEffect(() => {
    if (page !== 1) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "f" || e.isComposing) return;
      if (Array.from(document.querySelectorAll("dialog[open]")).at(-1) !== body.current?.closest("dialog")) return;
      e.preventDefault();searchField.current?.focus();searchField.current?.select();
    };
    document.addEventListener("keydown",key);
    return () => document.removeEventListener("keydown",key);
  },[page]);
  const take = async (blob?: Blob) => {
    if (!blob || busy || working) return;
    const serial = ++token.current;
    wait(true);
    progress(0);
    fail("");
    try {
      const doc = await readCatalog(
        blob,
        context,
        () => serial === token.current,
        (n) => {
          if (serial === token.current) progress(n);
        },
      );
      if (serial !== token.current) return;
      setSource(doc);
      setBasket([]);
      resetSearch();
      showDirect(true);
      setManual(false);
      expand("");
      pasteText("");
      showPaste(false);
      setDestination(term);
      if (doc.term && sourceTerm(doc) === term) go(1);
    } catch (e) {
      if (serial === token.current) fail((e as Error).message);
    } finally {
      if (serial === token.current) wait(false);
    }
  };
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    void take(e.target.files?.[0]);
    e.target.value = "";
  };
  const catalog = useMemo(() => {
    if (!source) return;
    const all = source.candidates;
    const labels = weekdays.map(d=>t(d));
    return {
      index: catalogIndex(source),
      text: all.map((r) => courseSearchText(r, labels)),
      sections: uniq(all.map(r => r.section)),
      topics: [...new Set(all.flatMap(r => r.views.map(offeringTopic)))],
      depts: uniq(all.flatMap((r) => r.departments)),
      years: uniq(all.map((r) => r.grade)),
      parts: uniq(all.flatMap((r) => r.areas)),
    };
  }, [source]);
  const partialDept = !!dept && !catalog?.depts.includes(dept);
  const shownGroups = useMemo(() => {
    if (!catalog || !source) return [];
    const tokens = courseTokens(needle);
    return [...catalog.index].flatMap(([key, indices]) => {
      const visible = indices.filter((i) => {
        const r = source.candidates[i];
        return (
          (!section || r.section === section) &&
          (!day || (day === "online" ? r.mode === "online" : r.slots.some(s=>s.day===Number(day)))) &&
          matchingView(r, dept, part, partialDept) >= 0 &&
          (!year || year === r.grade) &&
          tokens.every((k) => catalog.text[i].includes(k))
        );
      });
      return visible.length ? [{ key, indices: visible }] : [];
    });
  }, [catalog, source, needle, dept, year, part, section, day, partialDept]);
  const matches = useMemo(() => shownGroups.flatMap(g => g.indices), [shownGroups]);
  const sectionsFound = useMemo(() => new Set(matches.map(i => {
    const c=source!.candidates[i];
    return JSON.stringify([courseKey(c), c.section]);
  })).size,[matches,source]);
  const picker = (
    key: string,
    pin: number | null,
    override?: SourceCourse,
    subset?: number[],
  ) => {
    if (!source || !catalog) return;
    const indices = subset ?? catalog.index.get(key) ?? [];
    const first = source.candidates[pin ?? indices[0]];
    const group = first.views[matchingView(first,dept,part,partialDept)] ?? first.views[0];
    const pick: Picked = {
      key,
      pin,
      dept: group.department,
      school: areaFor(group.area),
      required: true,
      override,
      allowed: pin === null ? indices : undefined,
    };
    setBasket((prev) => [...prev.filter((r) => r.key !== key), pick]);
    fail("");
  };
  const remove = (key: string) => setBasket((rows) => rows.filter((r) => r.key !== key));
  const update = (key: string, patch: Partial<Picked>) =>
    setBasket((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const row = (p: Picked) =>
    p.override ?? source!.candidates[p.pin ?? p.allowed?.[0] ?? catalog!.index.get(p.key)![0]];
  const current = evaluatePlan(doc, filters.unit, live, term);
  const plan = tryPlan?.results[active];
  const analyze = () => {
    if (!source) return;
    const next = recommend(source, basket, doc, term, live, filters);
    generate(next);
    look(0);
    if (next.results.length) go(3);
    else fail(next.reason);
  };
  const store = async () => {
    if (!plan || busy) return;
    const sheet = applyCandidates(doc, filters.unit, plan.additional);
    const final = evaluatePlan(sheet, filters.unit, live, term);
    if (!final.ready || final.load !== plan.points) {
      fail("현재 안의 시간과 학점을 먼저 확인하세요.");
      return;
    }
    if (!(await save(sheet, filters.unit))) fail("계획표 저장 실패");
  };
  const closeGuard = useCallback(() => {
    if (busy) return false;
    if (basket.length || raw.trim()) {
      checkExit(true);
      return false;
    }
    return true;
  }, [busy, basket.length, raw]);
  const activeBasket = rounded(basket.reduce((v, p) => v + row(p).credits, 0));
  const onDesk = direct && page === 1;
  const lookup = catalog && source && <>
              <div className="cd-top-filters">
                <div className="cd-dept">
                  <span><GraduationCap size={15}/>{t("개설 학과")}</span>
                  <SuggestField label={t("개설 학과")} maxLength={120}
                    items={[t("전체 학과"),...catalog.depts]}
                    placeholder={t("학과명 검색")} value={dept}
                    setValue={v=>department(v===t("전체 학과")?"":v)}/>
                  {!!dept && <button type="button" aria-label={t("학과 선택 해제")}
                    onClick={()=>department("")}><X size={14}/></button>}
                </div>
                <label>
                  <span>{t("분반")}</span>
                  <select aria-label={t("분반")} value={section} onChange={e=>setSection(e.target.value)}>
                    <option value="">{t("전체 분반")}</option>
                    {catalog.sections.map(n=><option key={n} value={n}>{t("{0}분반",[n])}</option>)}
                  </select>
                </label>
              </div>
              <label className="cd-query">
                <Search size={18} />
                <input
                  aria-label={t("과목 검색")} ref={searchField}
                  placeholder={t("강의명, 교수, 학수번호, 시간, 비고")} maxLength={160}
                  value={query}
                  onKeyDown={e=>{
                    if (e.key==="Enter" && needle===query && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229) {
                      e.preventDefault();
                      body.current?.querySelector<HTMLButtonElement>(".cd-offering, .reg-summary>button")?.click();
                    }
                  }}
                  onChange={(e) => find(e.target.value)}
                />
                {query && (
                  <button type="button" onClick={() => find("")} aria-label={t("검색 지우기")}>
                    <X size={16} />
                  </button>
                )}
              </label>
              <div className="reg-filters cd-filters">
                <select
                  aria-label={t("이수 구분")}
                  value={part}
                  onChange={(e) => subject(e.target.value)}
                >
                  <option value="">{t("이수 구분")}</option>
                  {catalog.topics.map(topic => <option key={topic} value={"topic:"+topic}>{t(topicLabel[topic])}</option>)}
                  <optgroup label={t("세부 구분")}>
                  {catalog.parts.map((n) => (
                    <option key={n}>{n}</option>
                  ))}</optgroup>
                </select>
                <select
                  aria-label={t("학년")}
                  value={year}
                  onChange={(e) => grade(e.target.value)}
                >
                  <option value="">{t("전체 학년")}</option>
                  {catalog.years.map((n) => (
                    <option key={n} value={n}>
                      {t("{0}학년", [n])}
                    </option>
                  ))}
                </select>
                <select aria-label={t("요일")} value={day} onChange={e=>setDay(e.target.value)}>
                  <option value="">{t("전체 요일")}</option>
                  {weekdays.map((d,i)=><option key={d} value={String(i)} data-calendar-ink={weekdayInk(i)}>{t(d)}</option>)}
                  <option value="online">{t("온라인 비동기")}</option>
                </select>
                <button type="button" className="cd-reset" disabled={!query && !dept && !year && !part && !section && !day}
                  onClick={resetSearch}>{t("초기화")}</button>
              </div>
              <div className="reg-count">
                <b>{t("{0}과목", [shownGroups.length])}</b>
                <span>
                  {t("{0}개 분반", [sectionsFound])} {imported?.candidates.length ? "/ "+source.format : ""}
                </span>
                {!!source.skipped && <strong>{t("{0}행 인식 불가", [source.skipped])}</strong>}
              </div>

  </>;
  return (
    <Modal
      title={t("수강신청 도우미")}
      onClose={close}
      className={onDesk ? "course-wizard cd-wizard" : "course-wizard"}
      beforeClose={closeGuard}
      headerActions={<small className="reg-term" title={semesterName(term)}>{semesterName(term)}</small>}
    >
      {page === 1 && <div className="cd-switch">
        <button type="button" disabled={busy} onClick={()=>{setManual(false);go(0);}}>
          <ArrowLeft size={15}/>{t("파일 선택")}
        </button>
        <div className="cd-units" role="group" aria-label={t("편성 방식")}>
          <button type="button" aria-pressed={direct} disabled={busy} onClick={()=>{showDirect(true);setManual(false);}}>{t("직접 편성")}</button>
          <button type="button" aria-pressed={!direct} disabled={busy || !imported?.candidates.length}
            onClick={()=>{showDirect(false);setManual(false);}}>{t("자동 추천")}</button>
        </div>
        <button type="button" className="primary" disabled={busy}
          onClick={()=>{ if(closeGuard()) close(); }}><Check size={15}/>{t("완료")}</button>
      </div>}
      {page !== 1 && <ol className="reg-steps" aria-label={t("진행 단계")}>
        {kinds.map((k, i) => (
          <li key={k} aria-current={page === i ? "step" : undefined}>
            <button type="button" disabled={i >= page || busy} onClick={() => go(i)}>
              <b>{i < page ? <Check size={14} /> : i + 1}</b>
              {t(k)}
            </button>
          </li>
        ))}
      </ol>}
      <div className="reg-body" data-step={page} ref={body}>
        {page === 0 && (
          <div className="reg-source">
            <div
              className="reg-drop"
              data-drag={drag || undefined}
              onDragOver={(e) => {
                e.preventDefault();
                hover(true);
              }}
              onDragLeave={() => hover(false)}
              onDrop={(e) => {
                e.preventDefault();
                hover(false);
                void take(e.dataTransfer.files[0]);
              }}
            >
              <input
                hidden
                ref={file}
                type="file"
                accept=".hwp,.hwpx,.csv,.tsv,.txt"
                onChange={onFile}
              />
              <div className="reg-paper" aria-hidden>
                <i />
                <span>
                  {working ? <Layers3 /> : failedImport ? <AlertCircle /> : imported?.candidates.length ? <FileCheck2 /> : <CalendarDays />}
                </span>
              </div>
              <h3>
                {t(
                  working
                    ? "시간표 분석 중"
                    : failedImport
                      ? "시간표 분석 실패"
                      : imported?.candidates.length
                        ? "시간표 분석 완료"
                        : "수업시간표를 넣으세요",
                )}
              </h3>
              {working ? (
                <progress aria-label={t("시간표 분석 중")} value={percent < 0 ? undefined : percent} max={100} />
              ) : (
                <>
                  {!failedImport && source && imported?.candidates.length ? (
                    <p>
                      {source.format} / {unspecified ? t("학기 미표기") : semesterName(sourceTerm(source))} /{" "}
                      {t("{0}개 분반", [source.sections])}
                    </p>
                  ) : (
                    <p>HWP / HWPX / CSV / TSV / TXT</p>
                  )}
                  <button
                    type="button"
                    className="primary"
                    onClick={() => file.current?.click()}
                  >
                    <FileUp size={17} />
                    {t(!failedImport && imported?.candidates.length ? "다른 파일 선택" : "파일 선택")}
                  </button>
                  <div className="cd-import">
                    <button type="button" className="quiet" onClick={() => showPaste(!paste)}>
                      {t("표 붙여넣기")}
                    </button>
                    <button type="button" className="quiet" disabled={busy || canRestore || !!mismatched || unspecified}
                      onClick={()=>{
                        if (!source) setSource({term:"",format:"TEXT",matched:0,sections:0,skipped:0,candidates:[]});
                        setManual(true); showDirect(true); go(1);
                      }}>
                      <PencilLine size={15}/>{t("수동 입력")}
                    </button>
                  </div>
                </>
              )}
            </div>
            {paste && (
              <div className="reg-paste">
                <textarea
                  aria-label={t("표 붙여넣기")}
                  value={raw}
                  rows={4}
                  onChange={(e) => pasteText(e.target.value)}
                  placeholder={t("제목 행과 수업 목록을 함께 붙여넣으세요.")}
                />
                <button
                  type="button"
                  disabled={working || !raw.trim()}
                  onClick={() => void take(new Blob([raw]))}
                >
                  {t("표 분석")}
                </button>
              </div>
            )}
            {!working && !failedImport && source && unspecified && (
              <div className="reg-mismatch">
                <label>{t("계획 학기")}
                  <select value={destination} onChange={e=>setDestination(e.target.value)}>
                    {sortedTerms(data).map(s=><option value={s.name} key={s.name}>{semesterName(s.name)}</option>)}
                  </select>
                </label>
                <button type="button" disabled={working} onClick={()=>openTerm("",source)}>
                  <CalendarPlus size={16}/>{t("학기 추가")}
                </button>
              </div>
            )}
            {!working && !failedImport && source && mismatched && (
              <div className="reg-mismatch">
                <div>
                  <b>{semesterName(sourceTerm(source))}</b>
                  <p>{t("파일과 계획표의 학기가 다릅니다.")}</p>
                </div>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => openTerm(sourceTerm(source), source)}
                >
                  <CalendarPlus size={17} />
                  {t(
                    sortedTerms(data).some((s) => s.name === sourceTerm(source))
                      ? "파일의 학기로 전환"
                      : "파일의 학기 추가",
                  )}
                </button>
              </div>
            )}
            <small>{t("PC에서 분석합니다. 원본 파일은 저장하지 않습니다.")}</small>
          </div>
        )}{" "}
        {onDesk && source && <CatalogDesk doc={doc} source={source} term={term} live={live}
          unit={filters.unit} choose={unit=>adjust(f=>({...f,unit}))}
          lookup={lookup} matches={matches} dept={dept} part={part} partialDept={partialDept} busy={busy} startManual={manualStart}
          save={sheet=>save(sheet,filters.unit,true)}/>}
        {page === 1 && !direct && source && catalog && (
          <section className="reg-selection">
            <div className="reg-search">
              {lookup}
              <div className="reg-list" role="region" aria-label={t("검색 결과")} tabIndex={0}>
                {shownGroups.slice(0, size).map(({ key, indices }) => {
                  const main = source.candidates[indices[0]],
                    picked = basket.find((p) => p.key === key);
                  const many = indices.length > 1,
                    canPick = indices.some((i) => available(source.candidates[i]));
                  const expanded = key === open,
                    full = !picked && basket.length >= 20;
                  return (
                    <article key={key} data-on={!!picked || undefined}>
                      <div className="reg-summary">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => expand(expanded ? "" : key)}
                        >
                          <b>{main.title}</b>
                          <small className="cd-department">{main.departments.join(" / ")}</small>
                          <small>
                            {[
                              main.code,
                              credit(main.credits),
                              many ? t("{0}개 분반", [indices.length]) : main.professor,
                              ...main.areas,
                            ]
                              .filter(Boolean)
                              .join(" / ")}
                          </small>
                          {!many && <small><CourseTimes course={main}/></small>}
                          <ChevronDown size={14} />
                        </button>
                        {picked ? (
                          <button
                            type="button"
                            className="reg-picked"
                            onClick={() => remove(key)}
                          >
                            <Check size={15} />
                            {t("담음")}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="reg-add"
                            disabled={full}
                            onClick={() => {
                              if (!canPick || !many) {
                                expand(key);
                                if (main.mode === "pending" && !many) correct(indices[0]);
                                else if (canPick) picker(key, indices[0]);
                                return;
                              }
                              picker(
                                key,
                                null,
                                undefined,
                                indices.filter((i) => available(source.candidates[i])),
                              );
                            }}
                          >
                            {canPick ? <Plus size={15} /> : <AlertCircle size={15} />}
                            {t(canPick ? (many ? "자동 분반" : "담기") : "확인")}
                          </button>
                        )}
                      </div>
                      {expanded && (
                        <div className="reg-sections">
                          {many && canPick && (
                            <button
                              type="button"
                              className="reg-any"
                              disabled={full}
                              onClick={() =>
                                picker(
                                  key,
                                  null,
                                  undefined,
                                  indices.filter((i) => available(source.candidates[i])),
                                )
                              }
                            >
                              <Sparkles size={14} />
                              {t("검색 결과에서 분반 자동 선택")}
                            </button>
                          )}
                          {indices.map((i) => {
                            const entry = source.candidates[i];
                            return (
                              <div
                                className="reg-detail"
                                key={i}
                                data-set={picked?.pin === i || undefined}
                              >
                                <div>
                                  <b>
                                    {[courseLabel(entry), entry.professor]
                                      .filter(Boolean)
                                      .join("  ")}
                                  </b>
                                  <span className="cd-department">{entry.departments.join(" / ")}</span>
                                  <span><CourseTimes course={entry}/></span>
                                  <small>
                                    {entry.notes
                                      .filter(Boolean)
                                      .join(" / ")}
                                  </small>
                                  {entry.conflict && (
                                    <strong>
                                      {t("같은 분반에 서로 다른 시간표가 있습니다.")}
                                    </strong>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={full}
                                  onClick={() => {
                                    if (entry.mode === "pending") correct(i);
                                    else picker(key, i);
                                  }}
                                  aria-pressed={picked?.pin === i}
                                >
                                  {picked?.pin === i ? <Check size={15} /> : <Pin size={15} />}
                                  {t(entry.mode === "pending" ? "시간 지정" : "지정")}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
                {!shownGroups.length && <p className="reg-empty">{t("검색 결과 없음")}</p>}
                {shownGroups.length > size && (
                  <button
                    type="button"
                    className="reg-more"
                    onClick={() => more((n) => n + 40)}
                  >
                    {t("더 보기")}
                  </button>
                )}
              </div>
            </div>
            <div className="reg-tray">
              <header>
                <BookOpen size={18} />
                <b>
                  {t("희망 과목")} {basket.length}
                </b>
              </header>
              <div className="reg-bag">
                {!basket.length && (
                  <div className="reg-empty">
                    <ListChecks size={30} />
                    <b>{t("희망 과목을 담으세요.")}</b>
                    <p>{t("자동 분반은 시간표에 맞는 분반을 찾습니다.")}</p>
                  </div>
                )}
                {basket.map((p) => {
                  const c = row(p);
                  return (
                    <div className="reg-item" key={p.key}>
                      <button
                        type="button"
                        onClick={() => {
                          resetSearch();
                          find(c.code || c.title);
                          expand(p.key);
                        }}
                      >
                        <b>{c.title}</b>
                        {p.dept && <small className="cd-department">{p.dept}</small>}
                        <small>
                          {p.pin === null ? t("자동 분반") : courseLabel(c)} /{" "}
                          {credit(c.credits)}
                        </small>
                      </button>
                      <button
                        type="button"
                        aria-label={c.title + " " + t("삭제")}
                        onClick={() => remove(p.key)}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>
              <small>
                {basket.length === 20
                  ? t("한 번에 최대 20과목")
                  : t("이수 조건은 분반을 펼쳐 확인하세요.")}
              </small>
            </div>
          </section>
        )}
        {page === 2 && source && (
          <div className="reg-rules">
            <section>
              <h3>
                <Clock3 size={18} />
                {t("희망 시간")}
              </h3>
              <div className="reg-groups">
                {options.map((u) => {
                  const rows = doc.courses.filter((c) => c.plans.includes(u));
                  return (
                    <button
                      type="button"
                      key={u}
                      aria-pressed={filters.unit === u}
                      onClick={() => {
                        adjust((o) => ({ ...o, unit: u }));
                        fail("");
                      }}
                    >
                      <b>{u}</b>
                      <span>
                        {rows.length ? t("기존 {0}과목", [rows.length]) : t("빈 계획")}
                      </span>
                    </button>
                  );
                })}
              </div>
              <label className="reg-line">
                {t("희망 학점 상한")}
                <input
                  type="number"
                  min={0}
                  max={99}
                  step={0.5}
                  placeholder={current.limit === null ? t("제한 없음") : String(current.limit)}
                  value={filters.target ?? ""}
                  onChange={(e) =>
                    adjust((o) => ({
                      ...o,
                      target: e.target.value === "" ? null : +e.target.value,
                    }))
                  }
                />
              </label>
              {current.limit !== null && (
                <small>{t("학기 신청 상한 {0}학점", [current.limit])}</small>
              )}
              <label className="reg-line">
                {t("수업 시작")}
                <input
                  type="time"
                  value={filters.from}
                  onChange={(e) => adjust((o) => ({ ...o, from: e.target.value }))}
                />
              </label>
              <label className="reg-line">
                {t("수업 종료")}
                <input
                  type="time"
                  value={filters.to}
                  onChange={(e) => adjust((o) => ({ ...o, to: e.target.value }))}
                />
              </label>
              <b>{t("공강 요일")}</b>
              <div className="reg-free">
                {weekdays.map((day, i) => (
                  <button
                    key={day}
                    type="button"
                    data-calendar-ink={weekdayInk(i)}
                    aria-pressed={filters.free.includes(i)}
                    onClick={() =>
                      adjust((o) => ({
                        ...o,
                        free: o.free.includes(i)
                          ? o.free.filter((n) => n !== i)
                          : [...o.free, i],
                      }))
                    }
                  >
                    {t(day)}
                  </button>
                ))}
              </div>
              <label className="reg-line">
                {t("우선순위")}
                <select
                  value={filters.priority}
                  onChange={(e) =>
                    adjust((o) => ({ ...o, priority: e.target.value as Filters["priority"] }))
                  }
                >
                  <option value="compact">{t("빈 시간 최소")}</option>
                  <option value="fewDays">{t("등교 일수 최소")}</option>
                  <option value="late">{t("늦은 등교")}</option>
                </select>
              </label>
              <small>{t("기존 계획과 시간표를 유지합니다.")}</small>
            </section>
            <section className="reg-must">
              <h3>
                <GraduationCap size={19} />
                {t("과목별 조건")}
              </h3>
              <p>{t("꼭 들을 과목은 필수로 두세요.")}</p>
              {basket.map((p) => {
                const c = row(p),
                  raw = c.views.find((v) => v.department === p.dept) ?? c.views[0];
                const school = p.school ?? areaFor(raw.area);
                return (
                  <div className="reg-rule" key={p.key}>
                    <div>
                      <strong>{c.title}</strong>
                      {raw.department && <small className="cd-department">{raw.department}</small>}
                      <small>
                        {[
                          p.pin === null ? t("자동 분반") : courseLabel(c),
                          credit(c.credits),
                          raw.area,
                        ].join(" / ")}
                      </small>
                      {p.pin !== null && <small><CourseTimes course={c}/></small>}
                      {raw.note && <p>{raw.note}</p>}
                    </div>
                    <button
                      type="button"
                      aria-pressed={p.required}
                      onClick={() => update(p.key, { required: !p.required })}
                    >
                      {p.required && <Check size={14} />}
                      {t(p.required ? "필수" : "선택")}
                    </button>
                    {doc.bufs?.enabled && programOf(term) !== "graduate" ? (
                      <select
                        aria-label={t("이수 구분") + " " + c.title}
                        value={school}
                        onChange={(e) => update(p.key, { school: e.target.value as AreaKey })}
                      >
                        {(Object.keys(fields) as AreaKey[])
                          .filter((k) => !["total", "transfer"].includes(k))
                          .map((k) => (
                            <option key={k} value={k}>
                              {t(fieldName(k, doc.bufs!.basis))}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <select
                        aria-label={t("이수 구분") + " " + c.title}
                        value={p.area ?? suggestArea(doc, raw.area, school, term)}
                        onChange={(e) => update(p.key, { area: e.target.value })}
                      >
                        {doc.areas.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        )}
        {page === 3 && plan && tryPlan && (
          <div className="reg-result">
            <div className="reg-rank">
              <h3>
                <Sparkles size={17} />
                {t("추천 시간표")}
              </h3>
              <div className="reg-groups">
                {tryPlan.results.map((r, n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active === n}
                    onClick={() => look(n)}
                  >
                    <b>{t("{0}안", [n + 1])}</b>
                    <small>{credit(r.points)}</small>
                  </button>
                ))}
              </div>
              <div className="reg-win">
                <CheckCircle2 size={18} />
                <b>{t("시간 중복 없음")}</b>
                <small>
                  {t("수업 {0}일", [plan.days])} / {t("빈 시간 {0}분", [plan.gap])}
                </small>
              </div>
              {plan.additional.map((c) => {
                const { department, note } = courseText(c);
                return (
                  <div key={courseKey(c)} className="reg-unit">
                    <b>{c.title}</b>
                    {department && <small className="cd-department">{department}</small>}
                    <span>
                      <AreaStamp {...courseArea(c, doc, term)} />{" "}
                      {[courseLabel(c), c.professor, credit(c.credits)].filter(Boolean).join(" / ")}
                    </span>
                    <small><CourseTimes course={c} /></small>
                    {note && <small className="cd-note">{t("비고")}　{note}</small>}
                  </div>
                );
              })}
              {!!plan.missing.length && (
                <p className="reg-warning">
                  {t("제외한 선택 과목")} / {plan.missing.map((p) => row(p).title).join(", ")}
                </p>
              )}
              {tryPlan.trimmed && <small>{t("후보가 많아 일부 조합만 비교했습니다.")}</small>}
            </div>
            <div className="reg-preview">
              <header>
                <b>
                  {semesterName(term)} / {filters.unit}
                </b>
              </header>
              {week([...current.rows, ...plan.additional], current.kept)}
              <small>
                {t("계획표에만 저장됩니다. 수강신청은 학교에서 별도로 진행하세요.")}
              </small>
            </div>
          </div>
        )}
      </div>
      {message && (
        <div className="reg-error" role="alert">
          <AlertCircle size={17} />
          {t(message)}
        </div>
      )}
      {exit ? (
        <footer className="reg-actions">
          <b>{t("담은 과목을 지우고 닫을까요?")}</b>
          <button type="button" onClick={() => checkExit(false)}>
            {t("계속 편집")}
          </button>
          <button type="button" onClick={close}>
            {t("닫기")}
          </button>
        </footer>
      ) : !onDesk && (
        <footer className="reg-actions">
          {page ? (
            <button type="button" disabled={busy} onClick={() => go(page - 1)}>
              <ArrowLeft size={15} />
              {t("이전")}
            </button>
          ) : (
            <button type="button" onClick={() => { if (closeGuard()) close(); }}>
              {t("취소")}
            </button>
          )}
          <span>
            {page > 0 &&
              [t("총계"), t("{0}과목", [page===3 && plan ? current.rows.length+plan.additional.length : basket.length]),
                credit(page===3 && plan ? plan.points : activeBasket)].join(" / ")}
          </span>
          {canRestore ? (
            <button type="button" onClick={() => { fail(""); showPaste(false); }}>
              <Undo2 size={16} />{t("이전 시간표 사용")}
            </button>
          ) : page === 0 ? (
            <button
              className="primary"
              type="button"
              disabled={working || failedImport || !source}
              onClick={() => {
                if (source && unspecified && destination !== term) openTerm(destination,source);
                else {setManual(false);go(1);}
              }}
            >
              {mismatched ? t("현재 학기로 계속") : unspecified ? t("선택한 학기로 계속") : t("다음")}
              <ArrowRight size={16} />
            </button>
          ) : page === 1 ? (
            <button
              className="primary"
              type="button"
              disabled={!basket.length}
              onClick={() => go(2)}
            >
              {t("조건 설정")}
              <ArrowRight size={16} />
            </button>
          ) : page === 2 ? (
            <button
              className="primary"
              type="button"
              disabled={
                !basket.length ||
                busy ||
                (filters.target !== null && (filters.target < 0 || filters.target > 99))
              }
              onClick={analyze}
            >
              <Sparkles size={16} />
              {t("시간표 추천")}
            </button>
          ) : (
            <button
              className="primary"
              type="button"
              disabled={busy || !plan}
              onClick={() => void store()}
            >
              <Check size={16} />
              {t("{0}안에 추가", [filters.unit])}
            </button>
          )}
        </footer>
      )}
      {fix !== undefined && source && (
        <Correction
          source={source.candidates[fix]}
          close={() => correct(undefined)}
          confirm={(entry) => {
            picker(courseKey(entry), fix, entry);
            correct(undefined);
          }}
        />
      )}
    </Modal>
  );
}
