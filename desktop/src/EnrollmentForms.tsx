import { weekdayInk } from "./calendarInk";
import {
  BookOpen,
  Check,
  ClipboardPaste,
  CopyPlus,
  ExternalLink,
  GraduationCap,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { BufsCourse } from "./BufsCourse";
import { courseInfo } from "./bufsPlan";
import { Modal, useCalix, useDraftExit } from "./App";
import { rpc } from "./bridge";
import { proposeCourse } from "./catalogDesk";
import { classMemo, courseText } from "./catalogPlan";
import { semesterName, t } from "./i18n";
import { weekdays } from "./dates";
import {
  blankCourse,
  intervalOverlap,
  mergeAreas,
  newArea,
  norm,
  occupied,
  options,
  parseAudit,
  toggled,
  uid,
  type Area,
  type Audit,
  type Candidate,
  type Choice,
  type PlanRead,
  type Registered,
  type Sheet,
  type Slot,
} from "./enrollment";

type Actions = {
  save: (doc: Sheet) => Promise<boolean>;
  close: () => void;
  busy: boolean;
  doc: Sheet;
};
const toNum = (s: string) => (s === "" ? null : Number(s));

function Figure({
  value,
  onChange,
  label,
  year = false,
  max,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  year?: boolean;
  max?: number;
}) {
  return (
    <input
      aria-label={label}
      type="number"
      min={year ? 1900 : 0}
      max={year ? 2200 : (max ?? 999)}
      step={year ? 1 : 0.01}
      placeholder="—"
      value={value ?? ""}
      onChange={(e) => onChange(toNum(e.currentTarget.value))}
    />
  );
}

export function CourseEditor({
  doc,
  save,
  close,
  busy,
  initial,
  option,
  registered,
  registration,
}: Actions & {
  registration?: { seed: Candidate; term: string };
  initial?: Candidate;
  option: Choice;
  registered: Registered[];
}) {
  const [first] = useState(
    () => initial ?? registration?.seed ?? blankCourse(doc.areas[0].id, option),
  );
  const [row, setRow] = useState(first);
  const [department, setDepartment] = useState(() => courseText(first).department);
  const [note, setNote] = useState(() => courseText(first).note);
  const memo = classMemo(department,note);
  const [error, fail] = useState("");
  const oldSlots = useRef(first.slots);
  const exit = useDraftExit(
    close,
    () => JSON.stringify(row) !== JSON.stringify(first) || memo !== first.memo,
    busy,
  );
  const change = (next: Partial<Candidate>) => {
    setRow((prev) => ({ ...prev, ...next }));
    fail("");
  };
  const changeSlot = (i: number, next: Partial<Slot>) =>
    change({
      slots: row.slots.map((s, k) => (i === k ? { ...s, ...next } : s)),
    });
  const mode = (mode: Candidate["mode"]) => {
    if (row.mode === "class") oldSlots.current = row.slots;
    change({
      mode,
      slots:
        mode === "class"
          ? oldSlots.current.length
            ? oldSlots.current
            : blankCourse(row.area, option).slots
          : [],
    });
  };
  const available = Array.from(
    new Set(
      registered
        .map((s) => s.title)
        .filter(
          (name) =>
            name && !doc.courses.some((c) => norm(c.title) === norm(name)),
        ),
    ),
  );
  function importSlot(title: string) {
    const rows = registered.filter((s) => s.title === title);
    if (!rows.length) return;
    const slots = rows.filter((s) => !s.is_online).map(occupied);
    change({
      title,
      professor: rows[0].professor,
      slots,
      mode: slots.length ? "class" : "online",
    });
  }
  const submit = async () => {
    if (busy) return;
    if (!row.title.trim()) return fail("과목명을 입력하세요.");
    for (const [i, slot] of row.slots.entries()) {
      if (slot.end <= slot.start) return fail("종료 시각을 확인하세요.");
      if (row.slots.slice(0, i).some((other) => intervalOverlap(slot, other)))
        return fail("한 과목의 수업 시간이 서로 겹칩니다.");
    }
    if (memo.length > 600) return fail("학과명과 비고를 줄여 주세요.");
    const saved = {
      ...row, memo,
      ...(doc.bufs?.enabled ? { school: courseInfo(row, doc.areas) } : {}),
      title: row.title.trim(),
      code: row.code.trim(),
      section: row.section.trim(),
      professor: row.professor.trim(),
    };
    if (registration) {
      const proposal = proposeCourse(doc, option, saved, registered, registration.term);
      if (proposal.existing) return fail("이미 등록한 분반입니다.");
      if (proposal.problem) return fail([t(proposal.problem), proposal.detail].filter(Boolean).join(" / "));
      if (await save(proposal.sheet)) close();
      else fail("계획표 저장 실패");
      return;
    }
    if (
      await save({
        ...doc,
        courses: initial
          ? doc.courses.map((c) => (c.id === saved.id ? saved : c))
          : [...doc.courses, saved],
      })
    )
      close();
  };
  return (
    <Modal
      title={t(registration ? "수동 입력" : initial ? "과목 수정" : "과목 추가")}
      onClose={close}
      beforeClose={exit.beforeClose}
      className="enroll-edit"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy} className="ep-grid">
          {!initial && !registration && !!available.length && (
            <label className="ep-wide">
              {t("시간표에서 선택")}
              <select
                value=""
                onChange={(e) => importSlot(e.currentTarget.value)}
              >
                <option value="">{t("직접 입력")}</option>
                {available.map((title) => (
                  <option key={title}>{title}</option>
                ))}
              </select>
            </label>
          )}
          <label className="ep-span">
            {t("과목명")}{" "}
            <input
              required
              autoFocus
              maxLength={120}
              value={row.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            {t("학점")}
            <input
              type="number"
              step={0.01}
              min={0}
              max={30}
              required
              value={Number.isFinite(row.credits) ? row.credits : ""}
              onChange={(e) => change({ credits: e.target.valueAsNumber })}
            />
          </label>
          <label className="ep-span">
            {t("개설 학과")}
            <input maxLength={120} value={department} onChange={e=>setDepartment(e.target.value)}/>
          </label>
          {doc.bufs?.enabled ? (
            <BufsCourse doc={doc} row={row} change={change} />
          ) : (
            <label>
              {t("이수 구분")}
              <select
                value={row.area}
                onChange={(e) => change({ area: e.target.value, school: undefined })}
              >
                {doc.areas.map((area) => (
                  <option value={area.id} key={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t("학수번호")}
            <input
              maxLength={48}
              value={row.code}
              onChange={(e) => change({ code: e.target.value })}
            />
          </label>
          <label>
            {t("분반")}
            <input
              maxLength={18}
              value={row.section}
              onChange={(e) => change({ section: e.target.value })}
            />
          </label>
          <label>
            {t("담당 교수")}
            <input
              maxLength={120}
              value={row.professor}
              onChange={(e) => change({ professor: e.target.value })}
            />
          </label>
          <label className="ep-check ep-span">
            <input
              type="checkbox"
              checked={row.retake}
              onChange={(e) => change({ retake: e.target.checked })}
            />
            {t(doc.bufs?.enabled ? "재수강" : "기취득 학점과 중복")}
          </label>
          <div className="ep-wide ep-row">
            <div className="segmented ep-mode">
              {(["class", "online", "pending"] as const).filter(m => !registration || m !== "pending").map((m, i) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={row.mode === m}
                  onClick={() => mode(m)}
                >
                  {t(["시간 지정", "온라인 비동기", "시간 미정"][i])}
                </button>
              ))}
            </div>
            {row.mode === "class" && (
              <button
                type="button"
                disabled={row.slots.length >= 14}
                onClick={() => {
                  const last = row.slots.at(-1)!;
                  change({
                    slots: [...row.slots, { ...last, day: (last.day + 1) % 7 }],
                  });
                }}
              >
                <Plus size={14} />
                {t("시간 추가")}
              </button>
            )}
          </div>
          {row.slots.map((slot, i) => (
            <div className="ep-wide ep-slot" key={i}>
              <label>
                {t("요일")}
                <select
                  value={slot.day}
                  onChange={(e) => changeSlot(i, { day: +e.target.value })}
                >
                  {weekdays.map((label, k) => (
                    <option key={k} value={k} data-calendar-ink={weekdayInk(k)}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("시작")}
                <input
                  type="time"
                  required
                  value={slot.start}
                  onChange={(e) => changeSlot(i, { start: e.target.value })}
                />
              </label>
              <label>
                {t("종료")}
                <input
                  type="time"
                  required
                  value={slot.end}
                  onChange={(e) => changeSlot(i, { end: e.target.value })}
                />
              </label>
              <label>
                {t("강의실")}
                <input
                  maxLength={100}
                  value={slot.room}
                  onChange={(e) => changeSlot(i, { room: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="icon-button"
                aria-label={t("시간 삭제")}
                disabled={row.slots.length === 1}
                onClick={() =>
                  change({ slots: row.slots.filter((_, k) => k !== i) })
                }
              >
                <X size={15} />
              </button>
            </div>
          ))}
          <label className="ep-wide">
            {t("비고")}
            <textarea rows={2}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {!registration && <div className="ep-row ep-wide">
            <strong>{t("포함할 계획")}</strong>
            <div className="ep-pillset">
              {options.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={row.plans.includes(c)}
                  onClick={() => change({ plans: toggled(row.plans, c) })}
                >
                  {c}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={!row.plans.length}
                onClick={() => change({ plans: [] })}
              >
                {t("예비")}
              </button>
            </div>
          </div>}
        </fieldset>
        {error && <p role="alert">{t(error)}</p>}
        <div className="dialog-actions">
          <button type="button" disabled={busy} onClick={exit.cancel}>
            {t("취소")}
          </button>
          <button className="primary" disabled={busy}>
            <Check size={16} />
            {t(registration ? "등록" : "저장")}
          </button>
        </div>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

export function AuditEditor({
  doc,
  save,
  close,
  busy,
  semester,
  available,
}: Actions & { semester: string; available: string[] }) {
  const { data } = useCalix();
  const original = useRef(doc);
  const [draft, setDraft] = useState<Audit>(original.current);
  const [error, fail] = useState("");
  const [text, setText] = useState("");
  const [pending, load] = useState(false);
  const [source, setSource] = useState(available[0] ?? "");
  const [preview, show] = useState<{ title: string; apply: Partial<Audit> }>();
  const exit = useDraftExit(
    close,
    () => draft !== original.current || !!text,
    busy || pending,
  );
  const change = (next: Partial<Audit>) => {
    setDraft((a) => ({ ...a, ...next }));
    fail("");
  };
  const area = (id: string, next: Partial<Area>) =>
    change({
      areas: draft.areas.map((a) => (a.id === id ? { ...a, ...next } : a)),
    });
  const read = async (op: "read" | "earned" | "source", page?: string) => {
    fail("");
    load(true);
    try {
      const params = {
        context: data.plannerContext,
        semester: op === "read" ? source : semester,
        page,
      };
      if (op === "source") {
        await rpc("timetable.plan.source", params);
        return;
      }
      if (op === "read") {
        const result = await rpc<PlanRead>("timetable.plan.read", params);
        if (result.sheet) {
          const a = result.sheet;
          show({
            title: semesterName(source),
            apply: {
              track: a.track,
              year: a.year,
              target: a.target,
              earned: a.earned,
              areas: mergeAreas(draft.areas, a.areas),
              milestones: a.milestones,
            },
          });
        }
      } else {
        const result = await rpc<{
          credits: number;
          areas: Record<string, number>;
        }>("timetable.plan.earned", params);
        if (!result.credits) return fail("이전에 취득한 학점이 없습니다.");
        const areas = draft.areas.map((a) => ({
          ...a,
          earned: result.areas[a.name] ?? null,
        }));
        show({
          title: t("이전 학기 취득학점"),
          apply: {
            earned: result.credits,
            areas: mergeAreas(
              areas,
              Object.entries(result.areas).map(([name, earned]) => ({
                name,
                earned,
              })),
            ),
          },
        });
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      load(false);
    }
  };
  const paste = () => {
    try {
      const parsed = parseAudit(text);
      show({
        title: t("학업성적사정표"),
        apply: {
          ...parsed.totals,
          areas: mergeAreas(draft.areas, parsed.areas),
        },
      });
    } catch (e) {
      fail((e as Error).message);
    }
  };
  const submit = async () => {
    if (busy || pending) return;
    const areas = draft.areas.map((a) => ({ ...a, name: a.name.trim() }));
    if (
      areas.length > 48 ||
      areas.some((a) => !a.name) ||
      new Set(areas.map((a) => norm(a.name))).size !== areas.length
    )
      return fail("이수 구분의 이름과 중복 여부를 확인하세요.");
    if (await save({ ...draft, areas, courses: doc.courses })) close();
  };
  return (
    <Modal
      title={t("졸업사정 기준")}
      className="enroll-edit ep-audit"
      beforeClose={exit.beforeClose}
      onClose={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy || pending} className="ep-audit-form">
          <div className="ep-grid">
            <label>
              {t("사정 기준연도")}
              <Figure
                label={t("사정 기준연도")}
                value={draft.year}
                year
                onChange={(year) => change({ year })}
              />
            </label>
            <label className="ep-span">
              {t("전공 및 이수 유형")}
              <input
                maxLength={80}
                value={draft.track}
                onChange={(e) => change({ track: e.target.value })}
              />
            </label>
            {(["target", "earned", "limit"] as const).map((k, i) => {
              const label = t(
                ["졸업 기준학점", "기취득 학점", "학기 신청 한도"][i],
              );
              return (
                <label key={k}>
                  {label}
                  <Figure
                    label={label}
                    max={k === "limit" ? 99 : 999}
                    value={draft[k]}
                    onChange={(v) => change({ [k]: v })}
                  />
                </label>
              );
            })}
          </div>
          <details className="ep-import">
            <summary>
              <ClipboardPaste size={16} />
              {t("학업성적사정표 및 기존 기록")}
            </summary>
            <div>
              <p>{t("학생포털 → 졸업 → 학업성적사정표")}</p>
              <label>
                {t("이수 구분, 기준학점, 취득학점 순으로 세 열만 복사")}
                <textarea
                  value={text}
                  maxLength={8192}
                  placeholder={t("교양\t30\t24")}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="ep-inline">
                <button type="button" disabled={!text.trim()} onClick={paste}>
                  <ClipboardPaste size={15} />
                  {t("붙여넣은 값 확인")}
                </button>
                <button type="button" onClick={() => void read("earned")}>
                  <GraduationCap size={15} />
                  {t("학점 계산기에서 불러오기")}
                </button>
              </div>
              {available.length > 0 && (
                <div className="ep-inline">
                  <select
                    value={source}
                    aria-label={t("학기")}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {available.map((s) => (
                      <option key={s} value={s}>
                        {semesterName(s)}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => void read("read")}>
                    <CopyPlus size={15} />
                    {t("이수 기준 복사")}
                  </button>
                </div>
              )}
            </div>
          </details>
          <div className="ep-row">
            <strong>{t("이수 구분")}</strong>
            <button
              type="button"
              disabled={draft.areas.length >= 48}
              onClick={() => change({ areas: [...draft.areas, newArea("")] })}
            >
              <Plus size={15} />
              {t("구분 추가")}
            </button>
          </div>
          <div className="ep-areas">
            <div className="ep-area" aria-hidden>
              <span>{t("영역명")}</span>
              <span>{t("기준연도")}</span>
              <span>{t("기준학점")}</span>
              <span>{t("취득학점")}</span>
            </div>
            {draft.areas.map((a) => (
              <div key={a.id} className="ep-area">
                <input
                  aria-label={t("영역명")}
                  value={a.name}
                  required
                  maxLength={48}
                  onChange={(e) => area(a.id, { name: e.target.value })}
                />
                <input
                  aria-label={a.name + " " + t("기준연도")}
                  type="number"
                  min={1900}
                  max={2200}
                  step={1}
                  placeholder={String(draft.year ?? "—")}
                  value={a.year ?? ""}
                  onChange={(e) => area(a.id, { year: toNum(e.target.value) })}
                />
                {(["target", "earned"] as const).map((k, i) => (
                  <Figure
                    key={k}
                    label={a.name + " " + t(i ? "취득학점" : "기준학점")}
                    value={a[k]}
                    onChange={(v) => area(a.id, { [k]: v })}
                  />
                ))}
                <button
                  type="button"
                  className="icon-button"
                  disabled={
                    draft.areas.length < 2 ||
                    doc.courses.some((c) => c.area === a.id)
                  }
                  title={
                    doc.courses.some((c) => c.area === a.id)
                      ? t("과목에 사용 중")
                      : t("삭제")
                  }
                  aria-label={a.name + " " + t("삭제")}
                  onClick={() =>
                    change({ areas: draft.areas.filter((item) => item !== a) })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="ep-row">
            <strong>{t("졸업 인증 및 필수 요건")}</strong>
            <button
              type="button"
              disabled={draft.milestones.length >= 40}
              onClick={() =>
                change({
                  milestones: [
                    ...draft.milestones,
                    { id: uid(), name: "", done: false },
                  ],
                })
              }
            >
              <Plus size={15} />
              {t("요건 추가")}
            </button>
          </div>
          {draft.milestones.map((m) => (
            <div className="ep-req" key={m.id}>
              <input
                type="checkbox"
                checked={m.done}
                aria-label={t("완료")}
                onChange={() =>
                  change({
                    milestones: draft.milestones.map((i) =>
                      i === m ? { ...m, done: !m.done } : i,
                    ),
                  })
                }
              />
              <input
                required
                aria-label={t("요건")}
                value={m.name}
                maxLength={120}
                onChange={(e) =>
                  change({
                    milestones: draft.milestones.map((i) =>
                      i === m ? { ...m, name: e.target.value } : i,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="icon-button"
                aria-label={t("삭제")}
                onClick={() =>
                  change({
                    milestones: draft.milestones.filter((i) => i !== m),
                  })
                }
              >
                <X size={15} />
              </button>
            </div>
          ))}
          <div className="ep-sources">
            <BookOpen size={16} />
            {(["guide", "curriculum", "rules"] as const).map((s, i) => (
              <button
                type="button"
                key={s}
                onClick={() => void read("source", s)}
              >
                {t(["사정표 조회 안내", "교육과정", "학사안내"][i])}
                <ExternalLink size={12} />
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert">{t(error)}</p>}
        <div className="dialog-actions">
          <button
            type="button"
            onClick={exit.cancel}
            disabled={busy || pending}
          >
            {t("취소")}
          </button>
          <button className="primary" disabled={busy || pending}>
            <Check size={15} />
            {t("저장")}
          </button>
        </div>
      </form>
      {preview && (
        <Modal title={preview.title} onClose={() => show(undefined)}>
          <div className="ep-import-preview">
            {preview.apply.year && (
              <strong>
                {t("기준연도")} {preview.apply.year}
              </strong>
            )}
            <strong>
              {t("취득학점")} {preview.apply.earned ?? "—"} /{" "}
              {preview.apply.target ?? draft.target ?? "—"}
            </strong>
            {preview.apply.areas?.map((a) => (
              <div key={a.id}>
                <span>{a.name}</span>
                <span>
                  {a.earned ?? "—"} / {a.target ?? "—"}
                </span>
              </div>
            ))}
            {preview.apply.milestones && (
              <small>{t("졸업 요건 목록 교체")}</small>
            )}
          </div>
          <div className="dialog-actions">
            <button type="button" onClick={() => show(undefined)}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                change(preview.apply);
                setText("");
                show(undefined);
              }}
            >
              {t("적용")}
            </button>
          </div>
        </Modal>
      )}
      {exit.confirmation}
    </Modal>
  );
}
