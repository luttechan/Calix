import { useId, useState, type FormEvent } from "react";
import { AlarmClock,CalendarDays, Check, CircleAlert, Clock3, CopyPlus, Plus, Star, X } from "lucide-react";
import { useGlassSettings } from "./glassTheme";
import type {Folder} from "./projectData";
import { Modal, useCalix } from "./App";
import { SuggestField } from "./SuggestField";
import { DateField } from "./ChecklistDeadline";
import { t } from "./i18n";
import { ConfirmRemove, ColorPicker, RequiredField, SaveRow, usePlannerDraft } from "./PlannerControls";
import {
  addDays,
  blockConflicts,
  blockModes,
  clockTime,
  duration,
  formatDate,
  minutes,
  type PlanView,
  type Block,
  type Mode,
} from "./plannerData";

type EditView = PlanView & { projects?: Folder[];initial?: Partial<Block>; close: () => void; onSaved?: () => void };
export function BlockEditor({ initial, plan, actions, close, onSaved,projects }: EditView) {
  const {enabled}=useGlassSettings();
  const projectId=useId();
  const names=projects??plan.blocks.flatMap(b=>b.project?[{name:b.project,color:b.color}]:[]);
  const { data, notify } = useCalix();
  const [item, setItem] = useState<Block>({
    id: "",
    day: plan.day,
    title: "",
    subject: "",
    duration: 30,
    at: "",
    category: "study",
    color: "mint",
    priority: false,
    done: false,
    note: "",
    ...initial,
  });
  const [length, setLength] = useState(String(item.duration));
  const [review, setReview] = useState<number[]>([]);
  const [notes, setNotes] = useState(!!item.note);
  const { day, title, subject, category, at } = item;
  const mins = Number(length);
  const change = (delta: Partial<Block>) => setItem((old) => ({ ...old, ...delta }));
  const conflict = blockConflicts(
    { ...item, duration: mins },
    plan.blocks.filter((x) => x.day === day),
  );
  const end = at && mins ? minutes(at) + mins : 0;
  const tooLate = end > 1440;
  const badDate =
    day > "2199-12-31" || day < "1900-01-01" || review.some((n) => addDays(day, n) > "2199-12-31");
  const valid = !!title.trim() && Number.isInteger(mins) && mins >= 0 && mins <= 1440 && !tooLate && !badDate;
  const setCategory = (value: Mode) => change({ category: value });
  const subjectId = useId();
  const subjects = [
    ...new Set([
      ...plan.recentSubjects,
      ...data.courses.map((c) => c.name),
      ...plan.books.filter((b) => b.state === "reading").map((b) => b.title),
    ]),
  ];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const row = { ...item, id: item.id || undefined, duration: mins, done: item.done && day <= plan.today };
    const result = review.length
      ? await actions.schedule([
          row,
          ...review.map((n) => ({
            ...row,
            day: addDays(day, n),
            priority: false,
            category: "review" as const,
          })),
        ])
      : await actions.save("block", row);
    if (result) {
      onSaved?.();
      if (review.length) notify(t("계획 {0}개 추가 완료", [result.created?.length ?? 0]));
      close();
      if (!projects && plan.day !== day) actions.read(day);
    }
  };
  const exit = usePlannerDraft(close, actions.busy, [item, length, review]);
  return (
    <Modal
      className="plan-modal block-modal"
      title={t(item.id ? "공부 계획 수정" : "공부 계획 추가")}
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy} className="plan-form" onSubmit={submit}>
        <div className="plan-filters block-kind" role="group" aria-label={t("학습 유형")}>
          {(Object.keys(blockModes) as Mode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={category === mode}
              onClick={() => setCategory(mode)}
            >
              {t(blockModes[mode])}
            </button>
          ))}
        </div>
        <div className="block-intro">
          <div className="plan-input">
            <label htmlFor={subjectId}>{t("과목")}</label>
            <SuggestField label={t("과목")} fieldId={subjectId} items={subjects}
              maxLength={48} value={subject} setValue={value => change({ subject: value })}
              placeholder={t("직접 입력")} />
          </div>
          <label>
            <RequiredField label="할 일" />
            <input
              aria-label={t("할 일")}
              value={title}
              data-initial-focus
              required
              placeholder={t("예: 3단원 기출문제 15개")}
              maxLength={96}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
        </div>
        {enabled&&<div className="plan-input project-input">
         <label htmlFor={projectId}>{t("프로젝트")}</label>
         <SuggestField label={t("프로젝트")} fieldId={projectId} items={[...new Set(names.map(p=>p.name))]}
           maxLength={48} value={item.project??""} setValue={value=>{
             const match=names.find(p=>p.name===value);
             change({project:value,...(match?{color:match.color}:{})});
           }} placeholder={t("미분류")}/>
        </div>}
        <div className="plan-inline">
          <ColorPicker color={item.color} choose={(color) => change({ color })} />
          <button
            type="button"
            className="plan-pin"
            aria-pressed={item.priority}
            onClick={() => change({ priority: !item.priority })}
          >
            <Star size={15} fill={item.priority ? "currentColor" : "none"} />
            {t(enabled?"중요":"우선순위")}
          </button>
          {enabled&&<button type="button" className="plan-pin" aria-pressed={!!item.urgent}
           onClick={()=>change({urgent:!item.urgent})}><AlarmClock size={15}/>{t("긴급")}</button>}
        </div>
        <div className="block-time">
          <div className="plan-input">
            <span>{t("날짜")}</span>
            <DateField value={day} maxDate="2199-12-31" label={t("날짜 선택")} onChange={(date) => change({ day: date })} />
          </div>
          <label>
            {t("시작 시각")}
            <input type="time" step={60} value={at} onChange={(e) => change({ at: e.target.value })} />
          </label>
          <label>
            {t("예상 시간")}
            <div className="planner-quantity">
              <input
                aria-label={t("예상 시간")}
                type="number"
                min={0}
                max={1440}
                value={length}
                onChange={(e) => setLength(e.target.value)}
                placeholder="0"
              />
              <span>{t("분")}</span>
            </div>
          </label>
        </div>
        <div className="plan-inline block-length">
          <div className="plan-filters">
            {[0, 10, 25, 30, 50, 60, 90].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={length === String(n)}
                onClick={() => setLength(String(n))}
              >
                {n || t("미정")}
              </button>
            ))}
          </div>
          {end > 0 && valid ? (
            <small>
              <Clock3 size={14} />
              {at} – {clockTime(end)}
              <button
                type="button"
                className="icon-button"
                title={t("시각 지우기")}
                aria-label={t("시각 지우기")}
                onClick={() => change({ at: "" })}
              >
                <X size={14} />
              </button>
            </small>
          ) : null}
        </div>
        {badDate || tooLate || conflict.length > 0 ? (
          <div className="plan-hint agenda-overlap">
            <CircleAlert size={14} />
            {badDate
              ? t("날짜를 확인하세요.")
              : tooLate
                ? t("자정을 넘기는 계획은 날짜별로 나눠 등록하세요.")
                : t("시간이 겹치는 계획") + "  " + conflict.map((x) => x.title).join(", ")}
          </div>
        ) : null}
        {item.done && day > plan.today && (
          <p className="plan-hint">{t("계획을 옮기면 완료 표시가 해제됩니다.")}</p>
        )}
        {!item.id && category !== "exam" && (
          <div className="plan-label block-reviews">
            <span>
              <CalendarDays size={15} />
              {t("복습 예약")}
            </span>
            <div className="plan-filters">
              {[1, 3, 7, 14].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={review.includes(n)}
                  title={formatDate(addDays(day, n), "long")}
                  onClick={() =>
                    setReview((old) => (old.includes(n) ? old.filter((d) => d !== n) : [...old, n]))
                  }
                >
                  {t("{0}일 뒤", [n])}
                </button>
              ))}
            </div>
          </div>
        )}
        {notes ? (
          <label>
            {t("메모")}
            <textarea
              rows={2}
              maxLength={500}
              value={item.note}
              onChange={(e) => change({ note: e.target.value })}
            />
          </label>
        ) : (
          <button type="button" className="plan-text" onClick={() => setNotes(true)}>
            <Plus size={14} />
            {t("메모 추가")}
          </button>
        )}
        <SaveRow actions={actions} close={exit.cancel} valid={valid} label={item.id ? "저장" : "추가"}>
          {!!item.id && (
            <ConfirmRemove
              actions={actions}
              title={initial?.title ?? title}
              remove={async () => {
                if (await actions.remove("block", item.id)) {
                  close();
                  return true;
                }
              }}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

export function CopyWeek({ initial, actions, close }: PlanView & { initial: Block[]; close: () => void }) {
  const { notify } = useCalix();
  const [ids, setIds] = useState(
    () => new Set(initial.filter((b) => b.category !== "exam").map((b) => b.id)),
  );
  const copy = async (e: FormEvent) => {
    e.preventDefault();
    const rows = initial
      .filter((b) => ids.has(b.id))
      .map((b) => ({ ...b, id: undefined, day: addDays(b.day, 7), done: false }));
    const result = await actions.schedule(rows);
    if (result) {
      notify(t("계획 {0}개 추가 완료", [result.created?.length ?? 0]));
      close();
    }
  };
  return (
    <Modal className="plan-modal" title={t("지난주에서 가져오기")} onClose={close}>
      <form className="plan-form" onSubmit={copy}>
        <div className="plan-label">
          <span>
            <CopyPlus size={16} />
            {t("같은 요일로 복사")}
          </span>
          <button
            type="button"
            className="plan-text"
            onClick={() => setIds(new Set(ids.size === initial.length ? [] : initial.map((b) => b.id)))}
          >
            {t(ids.size === initial.length ? "전체 해제" : "전체 선택")}
          </button>
        </div>
        <div className="block-copy">
          {initial.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={ids.has(b.id)}
              data-tone={b.color}
              onClick={() =>
                setIds((before) => {
                  const next = new Set(before);
                  if (next.has(b.id)) next.delete(b.id);
                  else next.add(b.id);
                  return next;
                })
              }
            >
              <i>{ids.has(b.id) && <Check size={13} />}</i>
              <span>
                {formatDate(addDays(b.day, 7), "small")} {b.at}
              </span>
              <b>{[b.subject, b.title].filter(Boolean).join(" / ")}</b>
              <span>{b.duration > 0 && duration(b.duration * 60)}</span>
            </button>
          ))}
        </div>
        <SaveRow actions={actions} close={close} valid={ids.size > 0 && ids.size <= 100} label="복사">
          <small>{t("{0}개", [ids.size])} / 100</small>
        </SaveRow>
      </form>
    </Modal>
  );
}
