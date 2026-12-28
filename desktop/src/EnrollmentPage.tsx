import { weekdayInk } from "./calendarInk";
import {
  ArrowLeft,
  BookOpenCheck,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CircleAlert,
  Clock3,
  Copy,
  GraduationCap,
  WandSparkles,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { PageHeading } from "./PageHeading";
import { TermEditor } from "./SemesterSettings";
import { weekdays } from "./dates";
import { semesterName, t, useLanguage } from "./i18n";
import { sortedTerms, programOf } from "./academicProgram";
import { sessionLanes } from "./planningState";
import { BufsEditor } from "./BufsEditor";
import { Summary } from "./BufsResults";
import { courseInfo, included } from "./bufsPlan";
import { fieldName } from "./bufsModel";
import { AuditEditor, CourseEditor } from "./EnrollmentForms";
import {
  blankSheet,
  evaluatePlan,
  options,
  rounded,
  toggled,
  type Candidate,
  type Choice,
  type PlanRead,
  type Registered,
  type Sheet,
} from "./enrollment";
import "./enrollment.css";
import { CourseGuide } from "./CourseGuide";
import type { Catalog } from "./catalogPlan";

const credits = (value: number) => t("{0}학점", [value]);
const modeName = (row: Candidate) =>
  t(row.mode === "pending" ? "시간 미정" : "온라인 비동기");
const schedule = (row: Candidate) =>
  row.mode === "class"
    ? row.slots
        .map((s) =>
          `${t(weekdays[s.day])} ${s.start}–${s.end} ${s.room}`.trim(),
        )
        .join(", ")
    : modeName(row);
const time = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(-2));
const tint = ["#57acb1", "#a089e8", "#de9658", "#589bd5", "#de769d", "#7cb777"];

function Week({
  rows,
  kept,
  live,
}: {
  rows: Candidate[];
  kept: Set<string>;
  live: Registered[];
}) {
  const blocks = [
    ...live
      .filter((s) => !s.is_online)
      .map((s) => ({ ...s, existing: true, color: "var(--muted)" })),
    ...rows.flatMap((r, i) =>
      kept.has(r.id)
        ? []
        : r.slots.map((s) => ({
            existing: false,
            title: r.title,
            room: s.room,
            day: s.day,
            start_time: s.start,
            end_time: s.end,
            professor: r.professor,
            is_online: 0,
            color: tint[i % tint.length],
          })),
    ),
  ].map((s, id) => ({ ...s, id, semester: "", course_id: 0 }));
  if (!blocks.length)
    return (
      <div className="ep-no-clock">
        <Clock3 size={20} />
        {t("시간 지정 과목 없음")}
      </div>
    );
  const start = Math.min(
    9,
    ...blocks.map((b) => Math.floor(time(b.start_time) / 60)),
  );
  const end = Math.max(
    17,
    ...blocks.map((b) => Math.ceil(time(b.end_time) / 60)),
  );
  const days = blocks.some((b) => b.day >= 5) ? 7 : 5;
  const lanes = sessionLanes(blocks, 20);
  return (
    <div className="ep-scrollweek" tabIndex={0} aria-label={t("주간 미리보기")}>
      <div className="ep-week" style={{ minWidth: days * 62 + 35 }}>
        <div className="ep-weekdays">
          {weekdays.slice(0, days).map((w, i) => (
            <span key={w} data-calendar-ink={weekdayInk(i)}>{t(w)}</span>
          ))}
        </div>
        <div className="ep-cells" style={{ height: (end - start) * 42 }}>
          {Array.from({ length: end - start }, (_, n) => (
            <div key={n} className="ep-hour" style={{ top: n * 42 }}>
              <span>{start + n}</span>
            </div>
          ))}
          {blocks.map((b) => {
            const a = lanes.get(b.id)!;
            const label = `${b.title}  ${b.start_time}–${b.end_time}  ${b.room}`;
            return (
              <div
                key={b.id}
                className="ep-block"
                title={label}
                aria-label={label}
                data-existing={b.existing || undefined}
                style={{
                  left: `calc(${((b.day + a.lane / a.count) / days) * 100}% + 2px)`,
                  width: `calc(${100 / days / a.count}% - 4px)`,
                  top: (time(b.start_time) - start * 60) * 0.7 + 1,
                  height: Math.max(
                    14,
                    (time(b.end_time) - time(b.start_time)) * 0.7 - 2,
                  ),
                  borderColor: b.color,
                  backgroundColor: `color-mix(in srgb, ${b.color} 22%,var(--surface))`,
                }}
              >
                <strong>{b.title}</strong>
                <span>{b.room || b.start_time}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Bar({
  name,
  year,
  earned,
  goal,
  added,
}: {
  name: string;
  year?: number | null;
  earned: number | null;
  goal: number | null;
  added: number;
}) {
  const predicted = earned === null ? null : rounded(earned + added);
  const remaining =
    goal === null || predicted === null
      ? null
      : Math.max(0, rounded(goal - predicted));
  const base =
    goal && earned !== null ? Math.min(100, (earned / goal) * 100) : 0;
  const delta =
    goal && earned !== null ? Math.min(100 - base, (added / goal) * 100) : 0;
  return (
    <div className="ep-progress">
      <div>
        <strong>
          {name} {year && <small>{year}</small>}
        </strong>
        <span>
          {earned ?? "—"} {added > 0 && <b>+{added}</b>} / {goal ?? "—"}
        </span>
      </div>
      <div className="ep-track" aria-hidden>
        <i style={{ width: base + "%" }} />
        <i style={{ width: delta + "%" }} />
      </div>
      {remaining !== null && (
        <small>
          {remaining
            ? t("이수 후 {0}학점 부족", [remaining])
            : t("학점 기준 충족 예상")}
        </small>
      )}
    </div>
  );
}

type Editor =
  | { view: "edit"; row?: Candidate }
  | { view: "delete"; row: Candidate }
  | { view: "audit" | "apply" | "bufs" };
function PlanBody({
  term,
  live,
  back, guide, openTerm, closeGuide,
}: {
  guide?:{catalog?:Catalog};
  openTerm:(destination:string,source:Catalog)=>void;
  closeGuide:()=>void;
  term: string;
  live: Registered[];
  back: () => void;
}) {
  const { data, refresh, notify } = useCalix();
  const [response, setResponse] = useState<PlanRead>();
  const [error, fail] = useState("");
  const [busy, pending] = useState(false);
  const lock = useRef(false);
  const active = useRef(false);
  const [option, choose] = useState<Choice>("A");
  const [dialog, open] = useState<Editor>();
  const close = () => open(undefined);
  const context = data.plannerContext;
  const read = useCallback(async () => {
    fail("");
    try {
      const result = await rpc<PlanRead>("timetable.plan.read", {
        context,
        semester: term,
      });
      if (active.current) setResponse(result);
    } catch (e) {
      if (active.current) fail((e as Error).message);
    }
  }, [context, term]);
  useEffect(() => {
    active.current = true;
    void read();
    return () => {
      active.current = false;
    };
  }, [read]);
  if (!response)
    return (
      <div className="glass ep-placeholder" role="status">
        {error ? t(error) : t("불러오는 중")}
        {error && (
          <button type="button" onClick={() => void read()}>
            <RefreshCw size={15} />
            {t("다시 시도")}
          </button>
        )}
      </div>
    );
  const doc = response.sheet ?? blankSheet(programOf(term) === "graduate", t);
  const params = { context, semester: term, revision: response.revision };
  const plans = options.map((c) => evaluatePlan(doc, c, live, term));
  const selected = plans.find((p) => p.choice === option)!;
  const save = async (sheet: Sheet) => {
    if (lock.current) return false;
    lock.current = true;
    pending(true);
    try {
      const next = await rpc<PlanRead>("timetable.plan.save", {
        ...params,
        sheet,
      });
      if (active.current) {
        setResponse(next);
        fail("");
      }
      return true;
    } catch (e) {
      notify((e as Error).message, true);
      return false;
    } finally {
      lock.current = false;
      pending(false);
    }
  };
  const apply = async () => {
    if (!selected.ready || lock.current) return;
    lock.current = true;
    pending(true);
    try {
      const result = await rpc<{ added: number; kept: number }>(
        "timetable.plan.apply",
        { ...params, choice: option },
      );
      await refresh();
      if (active.current) {
        close();
        notify(t("시간표에 {0}과목 추가", [result.added]));
        back();
      }
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      lock.current = false;
      pending(false);
    }
  };
  const school = selected.review ? doc.bufs : undefined;
  const areaName = (row: Candidate) =>
    school
      ? t(fieldName(courseInfo(row, doc.areas).area, school.basis))
      : (doc.areas.find((a) => a.id === row.area)?.name ?? "");
  const copy = async () => {
    const clean = (s: string) =>
      s.replace(/[\t\n\r]/g, " ").replace(/^\s*[=+\-@]/, "'$&");
    const rows = [
      [
        "학기",
        "계획",
        "학수번호",
        "분반",
        "과목명",
        "학점",
        "이수 구분",
        "담당 교수",
        "수업 시간",
        "메모",
      ].map((s) => t(s)),
      ...selected.rows.map((r) => [
        semesterName(term),
        option,
        r.code,
        r.section,
        r.title,
        String(r.credits),
        areaName(r),
        r.professor,
        schedule(r),
        r.memo,
      ]),
    ];
    try {
      await navigator.clipboard.writeText(
        rows.map((r) => r.map(clean).join("\t")).join("\n"),
      );
      notify(t("계획표 복사 완료"));
    } catch {
      notify(t("복사하지 못했습니다."), true);
    }
  };
  return (
    <>
      <div className="ep-variants" role="group" aria-label={t("계획 비교")}>
        {plans.map((p) => (
          <button
            key={p.choice}
            type="button"
            aria-pressed={p.choice === option}
            onClick={() => choose(p.choice)}
          >
            <b>{p.choice}</b>
            <span>
              {t("{0}과목", [p.rows.length])}
              <strong>{credits(p.load)}</strong>
            </span>
            {p.excess || p.issues.length > 0 ? (
              <CircleAlert className="ep-caution" size={18} />
            ) : (
              p.choice === option && <Check size={17} />
            )}
          </button>
        ))}
      </div>
      <div className="ep-layout">
        <div className="ep-column">
          <section className="glass ep-card">
            <header className="ep-row">
              <h2>
                {t("수강 후보")} <span>{doc.courses.length}</span>
              </h2>
              <button
                type="button"
                className="primary"
                disabled={busy || doc.courses.length >= 120}
                onClick={() => open({ view: "edit" })}
              >
                <Plus size={16} />
                {t("과목 추가")}
              </button>
            </header>
            {!doc.courses.length && (
              <div className="ep-placeholder">
                <BookOpenCheck size={30} />
                <strong>{t("수강 후보 없음")}</strong>
              </div>
            )}
            {doc.courses.map((row) => (
              <div
                key={row.id}
                className="ep-course"
                data-picked={row.plans.includes(option) || undefined}
              >
                <button
                  type="button"
                  className="ep-open"
                  disabled={busy}
                  onClick={() => open({ view: "edit", row })}
                >
                  <strong>
                    {row.title} <Pencil size={12} />
                  </strong>
                  <small>
                    {[
                      areaName(row),
                      credits(row.credits),
                      row.code,
                      row.section && t("{0}분반", [row.section]),
                      row.professor,
                      row.retake ? t("재수강") : "",
                      school && included(row, school) ? t("사정표 반영") : "",
                      !row.plans.length ? t("예비") : "",
                      selected.kept.has(row.id) ? t("등록됨") : "",
                    ]
                      .filter(Boolean)
                      .join(" / ")}
                  </small>
                  <small>{schedule(row)}</small>
                </button>
                <div className="ep-pillset">
                  {options.map((c) => (
                    <button
                      type="button"
                      key={c}
                      disabled={busy}
                      aria-label={row.title + " " + c}
                      aria-pressed={row.plans.includes(c)}
                      onClick={() =>
                        void save({
                          ...doc,
                          courses: doc.courses.map((s) =>
                            s.id === row.id
                              ? { ...s, plans: toggled(s.plans, c) }
                              : s,
                          ),
                        })
                      }
                    >
                      {c}
                    </button>
                  ))}
                  <button
                    className="icon-button"
                    aria-label={row.title + " " + t("삭제")}
                    type="button"
                    disabled={busy}
                    onClick={() => open({ view: "delete", row })}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
            <div className="ep-row ep-total">
              <span>
                {t("계획 학점")}{" "}
                <strong>
                  {selected.load} / {selected.limit ?? "—"}
                </strong>
              </span>
              <span>
                {t("신규 취득 예상")} <b>+{credits(selected.gain)}</b>
              </span>
            </div>
            {selected.excess && (
              <p className="ep-caution" role="alert">
                {t("신청 한도를 초과했습니다.")}
              </p>
            )}
            {!!selected.issues.length && (
              <ul className="ep-warnings">
                {selected.issues.map((i, k) => (
                  <li key={k}>
                    <CircleAlert size={15} />
                    <strong>{t(i.label)}</strong>
                    <span>{[i.row, i.second].filter(Boolean).join(" / ")}</span>
                  </li>
                ))}
              </ul>
            )}
            <footer className="ep-inline">
              <button
                type="button"
                disabled={busy || !selected.rows.length}
                onClick={() => void copy()}
              >
                <Copy size={15} />
                {t("계획표 복사")}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!selected.ready || busy}
                onClick={() => open({ view: "apply" })}
              >
                <CalendarCheck2 size={16} />
                {t("시간표에 추가")}
              </button>
            </footer>
          </section>
          <section className="glass ep-card">
            <header className="ep-row">
              <h2>
                <GraduationCap size={18} />
                {t("졸업사정 기준")}
              </h2>
              <div className="ep-inline bf-buttons">
                {programOf(term) !== "graduate" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => open({ view: "bufs" })}
                  >
                    <GraduationCap size={16} />
                    {t("부산외대 학점사정")}
                  </button>
                )}
                {!school && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => open({ view: "audit" })}
                  >
                    <Pencil size={14} />
                    {t("기준 설정")}
                  </button>
                )}
              </div>
            </header>
            {school && selected.review ? (
              <Summary p={school} view={selected.review} />
            ) : (
              <>
                <p className="ep-meta">
                  {[
                    doc.year
                      ? t("{0}학년도", [doc.year])
                      : t("기준연도 미지정"),
                    doc.track,
                  ]
                    .filter(Boolean)
                    .join(" / ")}
                </p>
                <Bar
                  name={t("총학점")}
                  earned={doc.earned}
                  goal={doc.target}
                  added={selected.gain}
                />
                <div className="ep-meters">
                  {doc.areas
                    .filter(
                      (a) =>
                        a.target !== null ||
                        a.earned !== null ||
                        selected.used.has(a.id),
                    )
                    .map((a) => (
                      <Bar
                        name={a.name}
                        key={a.id}
                        year={a.year}
                        earned={a.earned}
                        goal={a.target}
                        added={selected.used.get(a.id) ?? 0}
                      />
                    ))}
                </div>
                {doc.milestones.map((m) => (
                  <label className="ep-check" key={m.id}>
                    <input
                      type="checkbox"
                      checked={m.done}
                      disabled={busy}
                      onChange={() =>
                        void save({
                          ...doc,
                          milestones: doc.milestones.map((i) =>
                            i === m ? { ...m, done: !m.done } : i,
                          ),
                        })
                      }
                    />
                    {m.name}
                  </label>
                ))}
              </>
            )}
          </section>
        </div>
        <section className="glass ep-card ep-calendar">
          <header className="ep-row">
            <h2>{t("주간 미리보기")}</h2>
            <span className="ep-stamp">{option}</span>
          </header>
          <Week rows={selected.rows} kept={selected.kept} live={live} />
          {live.length > 0 && (
            <p className="ep-meta">{t("계획표에 선택한 과목만 합산")}</p>
          )}
          {selected.rows
            .filter((r) => r.mode !== "class")
            .map((r) => (
              <div className="ep-row ep-meta" key={r.id}>
                <span>{modeName(r)}</span>
                <strong>{r.title}</strong>
              </div>
            ))}
        </section>
      </div>
      {guide&&<CourseGuide term={term} live={live} context={context} doc={doc} option={option}
        busy={busy} close={closeGuide} openTerm={openTerm} initial={guide.catalog}
        week={(rows,kept)=><Week rows={rows} kept={kept} live={live}/>}
        save={async(sheet,choice)=>{
          if(!await save(sheet))return false;
          choose(choice);
          closeGuide();
          notify(t("{0}안에 추가했습니다.",[choice]));
          return true;
        }}/>}
      {dialog?.view === "edit" && (
        <CourseEditor
          doc={doc}
          initial={dialog.row}
          registered={live}
          option={option}
          busy={busy}
          close={close}
          save={save}
        />
      )}
      {dialog?.view === "bufs" && (
        <BufsEditor
          doc={doc}
          term={term}
          option={option}
          busy={busy}
          close={close}
          save={save}
        />
      )}
      {dialog?.view === "audit" && (
        <AuditEditor
          doc={doc}
          available={response.available}
          semester={term}
          busy={busy}
          close={close}
          save={save}
        />
      )}
      {dialog?.view === "delete" && (
        <Modal
          title={t("계획표에서 삭제할까요?")}
          beforeClose={() => !busy}
          onClose={close}
        >
          <p>{dialog.row.title}</p>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={close}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                void save({
                  ...doc,
                  courses: doc.courses.filter((r) => r.id !== dialog.row.id),
                }).then((ok) => {
                  if (ok) close();
                })
              }
            >
              {t("삭제")}
            </button>
          </div>
        </Modal>
      )}
      {dialog?.view === "apply" && (
        <Modal
          title={t("Calix 시간표에 추가")}
          beforeClose={() => !busy}
          onClose={close}
        >
          <strong>
            {semesterName(term)} / {option} / {credits(selected.load)}
          </strong>
          <ul className="ep-review">
            {selected.rows
              .filter((r) => !selected.kept.has(r.id))
              .map((r) => (
                <li key={r.id}>
                  <b>{r.title}</b>
                  <span>{schedule(r)}</span>
                </li>
              ))}
          </ul>
          <p>{t("포털 수강신청 별도")}</p>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={close}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy || !selected.ready}
              onClick={() => void apply()}
            >
              {t("추가")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function EnrollmentPage({
  initial,
  onClose,
}: {
  initial: string;
  onClose: (term: string) => void;
}) {
  useLanguage();
  const { data } = useCalix();
  const [name, select] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [guide, setGuide] = useState<{catalog?:Catalog}>();
  const [incoming, queue] = useState<{catalog:Catalog;term:string}>();
  const [afterSetup, startGuide] = useState(false);
  const terms = sortedTerms(data);
  const term = terms.some((r) => r.name === name) ? name : data.mainTerm;
  const setup = !data.timetableConfigured;
  const live = data.sessions
    .filter((s) => s.semester === term)
    .map((s) => ({
      ...s,
      title:
        s.title ||
        (data.coursesByTerm?.[term] ?? data.courses).find(
          (c) => c.id === s.course_id,
        )?.name ||
        t("수업"),
    }));
  return (
    <section className="ep-page">
      <PageHeading title={t("수강신청 계획표")}>
        <div className="ep-inline">
          <button type="button" className="primary ep-wizard" onClick={()=>{
            if(setup){startGuide(true);setAdding(true)}
            else setGuide({});
          }}><WandSparkles size={16}/>{t("수강신청 도우미")}</button>
          <button type="button" onClick={() => onClose(term)}>
            <ArrowLeft size={16} />
            {t("시간표")}
          </button>
          {!setup && (
            <select
              aria-label={t("계획 학기")}
              value={term}
              onChange={(e) => select(e.target.value)}
            >
              {terms.map((th) => (
                <option key={th.name} value={th.name}>
                  {semesterName(th.name)}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setAdding(true)}>
            <CalendarPlus size={16} />
            {t(setup ? "메인 학기 설정" : "학기 추가")}
          </button>
        </div>
      </PageHeading>
      {adding && (
        <TermEditor
          setup={setup}
          initial={incoming?{name:incoming.term,year:+incoming.catalog.term.slice(0,4),term:incoming.term.endsWith("1학기")?1:2}:undefined}
          onClose={() => {setAdding(false);queue(undefined);startGuide(false)}}
          onSaved={(s) => {
            setAdding(false);
            if(incoming)setGuide({catalog:incoming.catalog});
            if(afterSetup)setGuide({});
            startGuide(false);
            queue(undefined);
            select(s);
          }}
        />
      )}
      {setup ? (
        <div className="glass ep-placeholder">{t("메인 학기 설정")}</div>
      ) : (
        <PlanBody
          key={JSON.stringify([data.plannerContext, term])}
          term={term}
          live={live}
          back={() => onClose(term)}
          guide={guide}
          closeGuide={()=>setGuide(undefined)}
          openTerm={(destination,catalog)=>{
            if(terms.some(s=>s.name===destination)){
              select(destination);setGuide({catalog});
            }else{
              queue({term:destination,catalog});setAdding(true);
            }
          }}
        />
      )}
    </section>
  );
}
