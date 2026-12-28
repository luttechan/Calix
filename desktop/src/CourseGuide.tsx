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
  Layers3,
  ListChecks,
  Pin,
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
  norm,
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
  courseKey,
  recommend,
  suggestArea,
  type Catalog,
  type Filters,
  type Picked,
  type SourceCourse,
} from "./catalogPlan";
import "./course-guide.css";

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
  save: (sheet: Sheet, unit: Choice) => Promise<boolean>;
  week: (rows: Candidate[], kept: Set<string>) => ReactNode;
};
const kinds = ["시간표 가져오기", "희망 과목", "희망 조건", "추천 시간표"] as const;
const hours = (slots: Slot[]) =>
  slots
    .map((s) => t(weekdays[s.day]) + " " + s.start + "–" + s.end + (s.room ? " " + s.room : ""))
    .join(", ");
const shown = (row: SourceCourse) =>
  row.mode === "online"
    ? t("온라인 비동기")
    : row.mode === "pending"
      ? (row.time ? row.time + "  /  " : "") + t("시간 확인 필요")
      : hours(row.slots);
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
  if (!file.size || file.size > 8 * 1024 * 1024)
    throw new Error(t("빈 파일이거나 8MB를 초과합니다."));
  const upload = uid();
  let offset = 0;
  try {
    while (offset < file.size) {
      const part = file.slice(offset, offset + 512 * 1024);
      const document = await asData(part);
      if (!active()) break;
      const reply = await rpc<Catalog | null>("timetable.plan.catalog", {
        context,
        upload,
        offset,
        size: file.size,
        document,
      });
      offset += part.size;
      progress(Math.floor((offset / file.size) * 100));
      if (reply) return reply;
    }
    throw new Error(t("시간표를 다시 선택하세요."));
  } finally {
    if (offset < file.size)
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
  const [source, setSource] = useState(initial);
  const [page, go] = useState(initial ? 1 : 0);
  const [message, fail] = useState("");
  const [working, wait] = useState(false);
  const [percent, progress] = useState(0);
  const [paste, showPaste] = useState(false);
  const [raw, pasteText] = useState("");
  const [drag, hover] = useState(false);
  const [query, find] = useState("");
  const needle = useDeferredValue(query);
  const [dept, department] = useState("");
  const [year, grade] = useState("");
  const [part, subject] = useState("");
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
  }, [dept, year, part, needle]);
  const sourceTerm = (c: Catalog) =>
    c.term ? (programOf(term) === "graduate" ? "대학원 " : "") + c.term : term;
  const mismatched = source && sourceTerm(source) !== term;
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
      find("");
      subject("");
      grade("");
      department("");
      expand("");
      pasteText("");
      showPaste(false);
      if (sourceTerm(doc) === term) go(1);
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
    return {
      index: catalogIndex(source),
      text: all.map((r) =>
        norm(
          [
            r.title,
            r.code,
            r.section,
            r.room,
            r.professor,
            r.time,
            ...r.notes,
            ...r.areas,
            ...r.departments,
          ].join(" "),
        ),
      ),
      depts: uniq(all.flatMap((r) => r.departments)),
      years: uniq(all.map((r) => r.grade)),
      parts: uniq(all.flatMap((r) => r.areas)),
    };
  }, [source]);
  const shownGroups = useMemo(() => {
    if (!catalog || !source) return [];
    const tokens = needle.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return [...catalog.index].flatMap(([key, indices]) => {
      const visible = indices.filter((i) => {
        const r = source.candidates[i];
        return (
          (!dept || r.departments.includes(dept)) &&
          (!part || r.areas.includes(part)) &&
          (!year || year === r.grade) &&
          tokens.every((k) => catalog.text[i].includes(k))
        );
      });
      return visible.length ? [{ key, indices: visible }] : [];
    });
  }, [catalog, source, needle, dept, year, part]);
  const picker = (
    key: string,
    pin: number | null,
    override?: SourceCourse,
    subset?: number[],
  ) => {
    if (!source || !catalog) return;
    const indices = subset ?? catalog.index.get(key) ?? [];
    const first = source.candidates[pin ?? indices[0]];
    const group =
      first.views.find((v) => (!dept || v.department === dept) && (!part || v.area === part)) ??
      first.views[0];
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
  const activeBasket = basket.reduce((v, p) => v + row(p).credits, 0);
  return (
    <Modal
      title={t("수강신청 도우미")}
      onClose={close}
      className="course-wizard"
      beforeClose={closeGuard}
      headerActions={<small className="reg-term">{semesterName(term)}</small>}
    >
      <ol className="reg-steps" aria-label={t("진행 단계")}>
        {kinds.map((k, i) => (
          <li key={k} aria-current={page === i ? "step" : undefined}>
            <button type="button" disabled={i >= page || busy} onClick={() => go(i)}>
              <b>{i < page ? <Check size={14} /> : i + 1}</b>
              {t(k)}
            </button>
          </li>
        ))}
      </ol>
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
                  {working ? <Layers3 /> : source ? <FileCheck2 /> : <CalendarDays />}
                </span>
              </div>
              <h3>
                {t(
                  working
                    ? "시간표 분석 중"
                    : source
                      ? "시간표 분석 완료"
                      : "수업시간표를 넣으세요",
                )}
              </h3>
              {working ? (
                <progress aria-label={t("시간표 분석 중")} value={percent} max={100} />
              ) : (
                <>
                  {source ? (
                    <p>
                      {source.format} / {semesterName(sourceTerm(source))} /{" "}
                      {t("{0}개 분반", [source.sections])}
                    </p>
                  ) : (
                    <p>HWP / HWPX / CSV / TSV</p>
                  )}
                  <button
                    type="button"
                    className="primary"
                    onClick={() => file.current?.click()}
                  >
                    <FileUp size={17} />
                    {t(source ? "다른 파일 선택" : "파일 선택")}
                  </button>
                  <button type="button" className="quiet" onClick={() => showPaste(!paste)}>
                    {t("표 붙여넣기")}
                  </button>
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
            {source && mismatched && (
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
        {page === 1 && source && catalog && (
          <section className="reg-selection">
            <div className="reg-search">
              <label>
                <Search size={18} />
                <input
                  aria-label={t("과목 검색")}
                  placeholder={t("과목명, 학수번호, 교수명")}
                  value={query}
                  onChange={(e) => find(e.target.value)}
                />
                {query && (
                  <button type="button" onClick={() => find("")} aria-label={t("검색 지우기")}>
                    <X size={16} />
                  </button>
                )}
              </label>
              <div className="reg-filters">
                <select
                  aria-label={t("개설 학과")}
                  value={dept}
                  onChange={(e) => department(e.target.value)}
                >
                  <option value="">{t("전체 학과")}</option>
                  {catalog.depts.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <select
                  aria-label={t("이수 구분")}
                  value={part}
                  onChange={(e) => subject(e.target.value)}
                >
                  <option value="">{t("이수 구분")}</option>
                  {catalog.parts.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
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
              </div>
              <div className="reg-count">
                <b>{t("{0}과목", [shownGroups.length])}</b>
                <span>
                  {t("{0}개 분반", [source.sections])} / {source.format}
                </span>
                {!!source.skipped && <strong>{t("{0}행 인식 불가", [source.skipped])}</strong>}
              </div>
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
                          {!many && <small>{shown(main)}</small>}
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
                                  <span>{shown(entry)}</span>
                                  <small>
                                    {[...entry.departments, ...entry.notes]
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
                <strong>{credit(activeBasket)}</strong>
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
                          find(c.code || c.title);
                          department("");
                          subject("");
                          grade("");
                          expand(p.key);
                        }}
                      >
                        <b>{c.title}</b>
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
                      <small>
                        {[
                          p.pin === null ? t("자동 분반") : courseLabel(c),
                          credit(c.credits),
                          raw.area,
                        ].join(" / ")}
                      </small>
                      {p.pin !== null && <small>{shown(c)}</small>}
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
              {plan.additional.map((c) => (
                <div key={courseKey(c)} className="reg-unit">
                  <b>{c.title}</b>
                  <span>
                    {[courseLabel(c), c.professor, credit(c.credits)]
                      .filter(Boolean)
                      .join(" / ")}
                  </span>
                  <small>{c.mode === "online" ? t("온라인 비동기") : hours(c.slots)}</small>
                  {c.memo
                    .split("\n")
                    .slice(2, -1)
                    .map((n, i) => (
                      <small key={i}>{n}</small>
                    ))}
                </div>
              ))}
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
                <span>{credit(plan.points)}</span>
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
      ) : (
        <footer className="reg-actions">
          {page ? (
            <button type="button" disabled={busy} onClick={() => go(page - 1)}>
              <ArrowLeft size={15} />
              {t("이전")}
            </button>
          ) : (
            <button type="button" onClick={close}>
              {t("취소")}
            </button>
          )}
          <span>
            {!!basket.length &&
              [t("{0}과목", [basket.length]), credit(activeBasket)].join(" / ")}
          </span>
          {page === 0 ? (
            <button
              className="primary"
              type="button"
              disabled={working || !source}
              onClick={() => go(1)}
            >
              {mismatched ? t("현재 학기로 계속") : t("다음")}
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
