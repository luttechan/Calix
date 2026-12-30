import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  GripVertical,
  Pencil,
  Plus,
  Undo2,
  X,
} from "lucide-react";
import { t } from "./i18n";
import { AreaStamp, CourseTimes } from "./CourseLabels";
import { type TimetableSeed } from "./deskData";
import {
  blankCourse,
  evaluatePlan,
  options,
  rounded,
  type Candidate,
  type Choice,
  type Registered,
  type Sheet,
} from "./enrollment";
import {
  exact,
  courseText,
  type Catalog,
  type SourceCourse,
} from "./catalogPlan";
import {
  courseArea,
  fromOffering,
  matchingView,
  offeringTopic,
  proposeCourse,
  withdrawCourse,
} from "./catalogDesk";
import { CourseEditor } from "./EnrollmentForms";
import { CourseWeek } from "./CourseWeek";
import "./catalog-desk.css";

type Props = {
  doc: Sheet;
  term: string;
  live: Registered[];
  source: Catalog;
  unit: Choice;
  choose: (value: Choice) => void;
  lookup: ReactNode;
  matches: number[];
  dept: string;
  part: string;
  partialDept: boolean;
  busy: boolean;
  save: (next: Sheet) => Promise<boolean>;
  startManual: boolean;
};
type Selection =
  | { type: "catalog"; index: number; view: number }
  | { type: "plan"; id: string };
const mime = "application/x-calix-course";
const sectionNo = (section: string) => (section ? t("{0}분반", [section]) : "");
const credits = (n: number) => t("{0}학점", [n]);
function offerNote(c: SourceCourse, view: number) {
  const v = c.views[view];
  return [v.note, v.method].filter(Boolean).join(" / ");
}
export function CatalogDesk({
  doc,
  term,
  live,
  source,
  unit,
  choose,
  lookup,
  matches,
  dept,
  part,
  partialDept,
  busy,
  save,
  startManual,
}: Props) {
  const [selection, select] = useState<Selection>();
  const [feedback, message] = useState("");
  const [manual, edit] = useState<Candidate | undefined>(() =>
    startManual ? blankCourse(doc.areas[0].id, unit) : undefined,
  );
  const [dragging, drag] = useState<Selection>();
  const [over, enter] = useState(false);
  const dragSource = useRef<Selection | undefined>(undefined);
  const [range, expand] = useState({ matches, limit:36 });
  // Never mount hundreds of old results for one frame when the query changes.
  const limit = range.matches === matches ? range.limit : 36;
  const more = () => expand({ matches, limit: limit + 36 });
  useLayoutEffect(() => {
    // A filtered-out section must not stay ready for registration.
    select((s) => (s?.type === "catalog" ? undefined : s));
  }, [matches]);
  const current = useMemo(
    () => evaluatePlan(doc, unit, live, term),
    [doc, unit, live, term],
  );
  const pick = (next?: Selection) => {
    select(next);
    message("");
  };
  const pickRow = (row: Candidate) => pick({ type: "plan", id: row.id });
  const pickOffer = (index: number): Selection => ({
    type: "catalog",
    index,
    view: Math.max(
      0,
      matchingView(source.candidates[index], dept, part, partialDept),
    ),
  });
  const currentPick = dragging && over ? dragging : selection;
  const preview = useMemo(() => {
    if (!currentPick) return;
    if (currentPick.type === "plan") {
      const row = current.rows.find((c) => c.id === currentPick.id);
      if (!row) return;
      return { row, existing: row, sheet: doc, problem: "", detail: "" };
    }
    const c = source.candidates[currentPick.index];
    return proposeCourse(
      doc,
      unit,
      fromOffering(c, currentPick.view, doc, term, unit),
      live,
      term,
    );
  }, [currentPick, current, source, doc, live, term, unit]);
  const offered =
    currentPick?.type === "catalog"
      ? source.candidates[currentPick.index]
      : undefined;
  const view = currentPick?.type === "catalog" ? currentPick.view : 0;
  const offer = offered?.views[view];
  const row = preview?.row;
  const existing = preview?.existing;
  const topic =
    offer && !existing
      ? offeringTopic(offer)
      : row
        ? courseArea(row, doc, term).topic
        : undefined;
  const classification =
    row && (existing || !offer ? courseArea(row, doc, term).name : offer.area);
  const info = row && courseText(row);
  const note =
    row && (existing || !offered ? info?.note : offerNote(offered, view));
  const unscheduled = current.rows.filter((r) => r.mode !== "class");
  const active = (c: SourceCourse) => current.rows.some((r) => exact(r, c));
  function endDrag() {
    dragSource.current = undefined;
    drag(undefined);
    enter(false);
  }
  function allow(e: DragEvent) {
    if (!dragSource.current || busy || !e.dataTransfer.types.includes(mime))
      return false;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    return true;
  }
  function create(slot?: TimetableSeed) {
    if (busy) return;
    const seed = blankCourse(doc.areas[0].id, unit);
    if (slot)
      seed.slots = [
        { day: slot.day, start: slot.start_time, end: slot.end_time, room: "" },
      ];
    edit(seed);
  }
  function correct(course: Candidate) {
    const seed = blankCourse(course.area, unit);
    edit({
      ...course,
      id: seed.id,
      plans: [unit],
      ...(course.mode === "pending"
        ? {
            mode: "class" as const,
            slots: [{ ...seed.slots[0], room: offered?.room ?? "" }],
          }
        : {}),
    });
  }
  async function commit() {
    if (!row || !preview || busy || dragging) return;
    if (!existing && row.mode === "pending") {
      correct(row);
      return;
    }
    if (!existing && preview.problem) return;
    const sheet = existing ? withdrawCourse(doc, unit, row.id) : preview.sheet;
    if (!(await save(sheet))) {
      message(t("계획표 저장 실패"));
      return;
    }
    select(existing ? undefined : { type: "plan", id: row.id });
    message(
      t(
        existing
          ? "{0}안에서 철회했습니다. 과목은 수강 후보에 보관합니다."
          : "{0}안에 등록했습니다.",
        [unit],
      ),
    );
  }
  const manualSave = async (sheet: Sheet) => {
    const added = sheet.courses.find(
      (r) =>
        r.plans.includes(unit) && !current.rows.some((old) => old.id === r.id),
    );
    if (!added || !(await save(sheet))) return false;
    pickRow(added);
    message(t("{0}안에 등록했습니다.", [unit]));
    return true;
  };
  return (
    <section className="reg-selection cd-desk">
      <div className="reg-search">
        {lookup}
        <div
          className="reg-list cd-results"
          aria-label={t("검색 결과")}
          role="region"
          tabIndex={0}
          onScroll={(e) => {
            const list = e.currentTarget;
            if (
              list.scrollTop + list.clientHeight >= list.scrollHeight - 110 &&
              limit < matches.length
            )
              more();
          }}
        >
          {!matches.length && (
            <div className="reg-empty">
              {t(
                source.candidates.length
                  ? "검색 결과 없음"
                  : "파일 없이 직접 편성",
              )}
            </div>
          )}
          {matches.slice(0, limit).map((index) => {
            const c = source.candidates[index],
              linked = active(c);
            const viewIndex = Math.max(
                0,
                matchingView(c, dept, part, partialDept),
              ),
              v = c.views[viewIndex];
            const on =
              currentPick?.type === "catalog"
                ? currentPick.index === index
                : currentPick?.type === "plan" && !!row && exact(row, c);
            const notes = offerNote(c, viewIndex);
            return (
              <button
                key={index}
                type="button"
                className="cd-offering"
                aria-pressed={!!on}
                data-code={c.code}
                data-section={c.section}
                data-active={linked || undefined}
                disabled={busy}
                draggable
                onClick={() => pick(pickOffer(index))}
                onDragStart={(e) => {
                  const next = pickOffer(index);
                  e.dataTransfer.setData(mime, String(index));
                  e.dataTransfer.effectAllowed = "copy";
                  dragSource.current = next;
                  drag(next);
                }}
                onDragEnd={endDrag}
              >
                <span className="cd-title">
                  <b>{c.title}</b>
                  {linked ? (
                    <Check size={16} aria-label={t("등록됨")} />
                  ) : (
                    <GripVertical aria-hidden size={16} />
                  )}
                </span>
                {v.department && (
                  <span className="cd-department">{v.department}</span>
                )}
                <span className="cd-minor">
                  <AreaStamp topic={offeringTopic(v)} name={v.area} />
                  {c.section && <strong>{sectionNo(c.section)}</strong>}
                  <span>
                    {[c.code, credits(c.credits), c.professor]
                      .filter(Boolean)
                      .join(" / ")}
                  </span>
                </span>
                <CourseTimes course={c} />
                {notes && (
                  <span className="cd-note">
                    {t("비고")}　{notes}
                  </span>
                )}
                {c.conflict && (
                  <span className="cd-warning">
                    {t("같은 분반에 서로 다른 시간표가 있습니다.")}
                  </span>
                )}
              </button>
            );
          })}
          {matches.length > limit && (
            <button
              type="button"
              className="reg-more"
              onClick={() => more()}
            >
              {t("더 보기")}
            </button>
          )}
        </div>
      </div>
      <div
        className="cd-board"
        data-drag={dragging ? (over ? "over" : "drag") : undefined}
        onDragOver={(e) => {
          if (allow(e) && !over) enter(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            enter(false);
        }}
        onDrop={(e) => {
          const next = dragSource.current;
          if (
            allow(e) &&
            next?.type === "catalog" &&
            e.dataTransfer.getData(mime) === String(next.index)
          )
            pick(next);
          endDrag();
        }}
      >
        <header className="cd-row">
          <div className="cd-units" role="group" aria-label={t("포함할 계획")}>
            {options.map((o) => (
              <button
                type="button"
                key={o}
                aria-pressed={unit === o}
                disabled={busy}
                onClick={() => {
                  choose(o);
                  pick();
                }}
              >
                {o}
              </button>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => create()}>
            <Plus size={15} />
            {t("수동 입력")}
          </button>
        </header>
        <CourseWeek
          {...{ doc, term, live }}
          rows={current.rows}
          kept={current.kept}
          pick={pickRow}
          preview={!existing ? row : undefined}
          previewTopic={topic}
          selected={row?.id}
          create={create}
        />
        {unscheduled.length > 0 && (
          <div className="cd-untimed">
            {unscheduled.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-pressed={c.id === row?.id}
                onClick={() => pickRow(c)}
              >
                {c.title} /{" "}
                {t(c.mode === "online" ? "온라인 비동기" : "시간 미정")}
              </button>
            ))}
          </div>
        )}
        <section
          className="cd-preview"
          data-topic={topic}
          aria-label={t("과목 정보")}
        >
          {row && preview && topic ? (
            <>
              <div className="cd-summary">
                <div className="cd-title">
                  <b>{row.title}</b>
                </div>
                {info?.department && (
                  <span className="cd-department">{info.department}</span>
                )}
                <div className="cd-minor">
                  <AreaStamp topic={topic} name={classification || ""} />
                  {row.section && <strong>{sectionNo(row.section)}</strong>}
                  <span>
                    {[row.code, credits(row.credits), row.professor]
                      .filter(Boolean)
                      .join(" / ")}
                  </span>
                </div>
                <CourseTimes course={offered && !existing ? offered : row} />
                {offered &&
                  offered.views.length > 1 &&
                  !existing &&
                  currentPick?.type === "catalog" && (
                    <select
                      aria-label={t("개설 학과 및 이수 구분")}
                      value={view}
                      onChange={(e) =>
                        pick({ ...currentPick, view: +e.target.value })
                      }
                    >
                      {offered.views.map((v, i) => (
                        <option key={i} value={i}>
                          {[v.department, v.area].filter(Boolean).join(" / ")}
                        </option>
                      ))}
                    </select>
                  )}
                <div className="cd-note">
                  {t("비고")}　{note || "—"}
                </div>
              </div>
              <div className="cd-controls">
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("미리보기 닫기")}
                  disabled={busy}
                  onClick={() => pick()}
                >
                  <X size={15} />
                </button>
                {!existing && row.mode !== "pending" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => correct(row)}
                  >
                    <Pencil size={14} />
                    {t("수정")}
                  </button>
                )}
                <button
                  type="button"
                  className={existing ? "cd-withdraw" : "primary"}
                  disabled={
                    busy ||
                    (!existing && !!preview.problem && row.mode !== "pending")
                  }
                  onClick={() => void commit()}
                >
                  {existing ? <Undo2 size={15} /> : <Check size={15} />}
                  {t(
                    existing
                      ? "철회"
                      : row.mode === "pending"
                        ? "시간 지정"
                        : "등록",
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="cd-help">
              <GripVertical size={19} />
              <span>
                {t(
                  source.candidates.length
                    ? "과목을 클릭하거나 시간표로 끌어 놓으세요."
                    : "빈칸을 두 번 눌러 수업 시간을 지정하세요.",
                )}
              </span>
            </div>
          )}
        </section>
      </div>
      <footer className="cd-footer">
        <div
          role="status"
          className="cd-status"
          data-problem={!!preview?.problem || undefined}
        >
          {preview?.problem ? (
            <>
              <AlertCircle size={14} />
              {[t(preview.problem), preview.detail].filter(Boolean).join(" / ")}
            </>
          ) : (
            feedback ||
            (offered?.conflict && !existing
              ? t("같은 분반에 서로 다른 시간표가 있습니다.")
              : t("Calix 계획표에만 저장"))
          )}
        </div>
        <div className="cd-total" aria-live="polite" aria-atomic="true">
          <b className="cd-caption">{t("총계")}</b>
          <span>{t("{0}과목", [current.rows.length])}</span>
          <strong className="cd-sum">{credits(current.load)}</strong>
          {preview && !existing && !preview.problem && (
            <strong className="cd-next">
              <ArrowRight aria-hidden size={15} />
              {t("등록 시 {0}학점", [
                rounded(current.load + preview.row.credits),
              ])}
            </strong>
          )}
          {current.limit !== null && (
            <span>{t("상한 {0}학점", [current.limit])}</span>
          )}
        </div>
      </footer>
      {manual && (
        <CourseEditor
          doc={doc}
          busy={busy}
          close={() => edit(undefined)}
          option={unit}
          registration={{ seed: manual, term }}
          registered={live}
          save={manualSave}
        />
      )}
    </section>
  );
}
