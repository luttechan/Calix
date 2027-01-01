import { useMemo, useState } from "react";
import { Check, Trash2, ChevronDown, ArrowRight, X } from "lucide-react";
import { Modal } from "./App";
import { usePlannerDraft } from "./PlannerControls";
import { t } from "./i18n";
import { dayDiff, formatDate, addDays } from "./plannerData";
import { type WorkStore } from "./useWorkPay";
import {
  clock,
  minute,
  midpoint,
  newId,
  formatMinutes,
  shiftLabel,
  shiftTag,
  shiftTags,
  won,
  reasonLabels,
  type Shift,
  type WorkData,
  type Span,
  type Overtime,
} from "./workPay";
import {
  applyChanges,
  different,
  grossPreview,
  workIssues,
  workIndex,
  totalTime,
  type WorkDraft,
} from "./workBatch";
import { Choices, DateBox, Factor, NumberBox, Period, WorkError } from "./WorkPayTerms";
import { TimeBrush } from "./TimeBrush";
const labels = {
  remove: "선택 삭제",
  reset: "근무 초기화",
  restore: "선택 복구",
  done: "완료 처리",
  plan: "예정으로 변경",
  copy: "근무 복사",
  edit: "일괄 수정",
  cancel: "근무 취소",
  sick: "병가",
};
export type BatchAction = keyof typeof labels;
const updates: Partial<Record<BatchAction, WorkDraft>> = {
  remove: { reason: "deleted" },
  reset: { reason: "deleted" },
  restore: { reason: "" },
  done: { done: true },
  plan: { done: false },
  cancel: { reason: "cancelled" },
  sick: { reason: "sick" },
};
type Props = {
  action: BatchAction;
  store: WorkStore;
  data: WorkData;
  rows: Shift[];
  scope: string;
  close: (saved: boolean) => void;
};
const fields = {
  time: "출퇴근과 휴게",
  day: "근무일 이동",
  job: "근무지",
  done: "근무 상태",
  cover: "대타 여부",
  overtime: "연장근무",
  adjustment: "조정액",
  note: "메모",
};
type Field = keyof typeof fields;
function shiftState(r: Shift) {
  return r.reason ? t(reasonLabels[r.reason]) : t(r.done ? "완료" : "예정");
}
export function WorkBatchDialog({ action, store, data, rows, scope, close }: Props) {
  const copying = action === "copy",
    editing = action === "edit",
    removing = action === "reset" || action === "remove";
  const [first] = rows;
  const [base] = useState(() => rows.map((s) => s.day).sort()[0]);
  const [destination, move] = useState(() => (copying && base <= "2200-12-24" ? addDays(base, 7) : base));
  const [field, setField] = useState<Field>("time");
  const [time, setTime] = useState<Span>(() => ({ start: first.start, end: first.end, pause: first.pause }));
  const [workplace, changeJob] = useState(
    data.jobs.find((j) => !j.archived && j.id !== first.job)?.id ?? first.job,
  );
  const [cover, substitute] = useState(!first.cover);
  const [done, finish] = useState(!first.done);
  const [withExtra, setExtra] = useState(true);
  const [extra, extend] = useState<Overtime>(
    () =>
      first.overtime ?? {
        start: first.end,
        end: clock(minute(first.end) + 60),
        pause: 0,
        pauseAt: 0,
        factor: data.jobs.find((j) => j.id === first.job)?.kind === "scholarship" ? 100 : 150,
        rate: 0,
      },
  );
  const [adjustment, adjust] = useState(0);
  const [note, memo] = useState("");
  const [noteMode, mode] = useState<"append" | "replace" | "clear">("append");
  const [omit, skip] = useState<string[]>([]);
  const [limit, show] = useState(20);
  const [copyMemo, keep] = useState(false);
  const [copyPay, keepPay] = useState(false);
  const [copyIds] = useState(() => (copying ? rows.map(() => newId()) : []));
  const owners = useMemo(() => new Map(data.jobs.map((j) => [j.id, j])), [data.jobs]);
  const schedule = useMemo(() => workIndex(data), [data]);
  const offset = dayDiff(base, destination);
  const exit = usePlannerDraft(() => close(false), store.busy, [
    field,
    destination,
    time,
    workplace,
    cover,
    done,
    withExtra,
    extra,
    adjustment,
    note,
    noteMode,
    omit,
    copyMemo,
    copyPay,
  ]);
  const computed = useMemo(() => {
    const changes: Record<Field, WorkDraft> = {
      day: { offset },
      time: { time },
      job: { job: workplace },
      done: { done },
      cover: { cover },
      overtime: { overtime: withExtra ? extra : null },
      adjustment: { adjustment },
      note: noteMode === "append" ? { append: note } : { note: noteMode === "clear" ? "" : note.trim() },
    };
    const patch = copying
      ? { offset, ...(!copyMemo ? { note: "" } : {}), ...(!copyPay ? { adjustment: 0 } : {}) }
      : editing
        ? changes[field]
        : updates[action]!;
    const ignored = new Set(omit);
    const pairs = rows
      .map((before, i) => ({ before, after: applyChanges(before, patch, copyIds[i]) }))
      .filter(({ before, after }) => !ignored.has(before.id) && different(before, after));
    const next = pairs.map(({ after }) => after);
    const missingNote = editing && field === "note" && noteMode !== "clear" && !note.trim();
    const validation = workIssues(data, next, copying, schedule);
    const preview = validation.ok ? grossPreview(data, next) : undefined;
    const issue = missingNote
      ? "메모를 입력하세요."
      : !pairs.length
        ? "변경할 내용이 없습니다."
        : validation.general;
    return { pairs, next, issue, validation, preview };
  }, [
    rows,
    offset,
    time,
    workplace,
    done,
    cover,
    withExtra,
    extra,
    adjustment,
    note,
    noteMode,
    copying,
    copyMemo,
    copyPay,
    field,
    editing,
    action,
    omit,
    copyIds,
    data,
    schedule,
  ]);
  const { pairs, next, issue, validation, preview } = computed;
  const { conflicts, issues } = validation;
  const hasErrors = (r: Shift) => conflicts.has(r.id) || issues.has(r.id);
  const blocked = !!issue || !validation.ok || store.busy || !!exit.confirmation;
  const display = pairs
    .slice()
    .sort(
      (a, b) =>
        Number(hasErrors(b.after)) - Number(hasErrors(a.after)) ||
        a.after.day.localeCompare(b.after.day) ||
        a.after.start.localeCompare(b.after.start),
    );
  const canMove = copying || (editing && field === "day");
  const ordered = display.slice(0, limit);
  const doneLabel = removing
    ? "{0}건 삭제"
    : copying
      ? "{0}건 복사"
      : action === "restore"
        ? "{0}건 복구"
        : "{0}건 변경";
  const save = async () => {
    if (blocked) return;
    if (await store.save(copying ? { addShifts: next } : { editShifts: next })) close(true);
  };
  return (
    <Modal
      title={t(labels[action])}
      className="plan-modal wp-dialog wp-batch"
      onClose={() => close(false)}
      beforeClose={exit.beforeClose}
    >
      <form
        className="wp-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="wp-inline">
          <strong>{scope}</strong>
          <small>{t("{0}건 선택", [rows.length])}</small>
        </div>
        {editing && (
          <label className="wp-field">
            <span>{t("변경 항목")}</span>
            <select
              value={field}
              onChange={(e) => {
                setField(e.target.value as Field);
                skip([]);
              }}
            >
              {Object.entries(fields).map(([key, value]) => (
                <option key={key} value={key}>
                  {t(value)}
                </option>
              ))}
            </select>
          </label>
        )}
        {canMove && (
          <>
            <DateBox
              label={copying ? "복사할 첫 날짜" : "이동할 첫 날짜"}
              day={destination}
              onChange={move}
            />
            <div className="wp-presets">
              {[-7, -1, 1, 7, 14, 28].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={offset === n}
                  disabled={addDays(base, n) < "1900-01-01" || addDays(base, n) > "2200-12-31"}
                  onClick={() => move(addDays(base, n))}
                >
                  {n > 0 ? "+" : ""}
                  {n}
                  {t("일")}
                </button>
              ))}
            </div>
            {copying && (
              <div className="wp-copy-options">
                <small>{t("복사본은 예정으로 등록됩니다.")}</small>
                <label className="wp-check">
                  <input type="checkbox" checked={copyMemo} onChange={(e) => keep(e.target.checked)} />
                  {t("메모 포함")}
                </label>
                <label className="wp-check">
                  <input type="checkbox" checked={copyPay} onChange={(e) => keepPay(e.target.checked)} />
                  {t("조정액 포함")}
                </label>
              </div>
            )}
          </>
        )}
        {editing && field === "time" && (
          <>
            <Period span={time} set={setTime} />
            <TimeBrush span={time} set={setTime} />
            {rows.some((s) => s.overtime) && <small>{t("연장근무도 퇴근 시각에 맞춰 이동합니다.")}</small>}
          </>
        )}
        {editing && field === "job" && (
          <select aria-label={t("새 근무지")} value={workplace} onChange={(e) => changeJob(e.target.value)}>
            {data.jobs
              .filter((j) => !j.archived)
              .map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
          </select>
        )}
        {editing && field === "done" && (
          <Choices
            label="근무 상태"
            items={[
              ["planned", "예정"],
              ["done", "완료"],
            ]}
            value={done ? "done" : "planned"}
            choose={(v) => finish(v === "done")}
          />
        )}
        {editing && field === "cover" && (
          <Choices
            label="근무 구분"
            items={[
              ["regular", "정규 근무"],
              ["cover", "대타"],
            ]}
            value={cover ? "cover" : "regular"}
            choose={(v) => substitute(v === "cover")}
          />
        )}
        {editing && field === "overtime" && (
          <>
            <Choices
              label="연장근무"
              items={[
                ["set", "시각 지정"],
                ["clear", "연장 삭제"],
              ]}
              value={withExtra ? "set" : "clear"}
              choose={(v) => setExtra(v === "set")}
            />
            {withExtra && (
              <>
                <Period span={extra} extra set={(v) => extend({ ...extra, ...v, pauseAt: midpoint(v) })} />
                <div className="wp-pair">
                  <Factor value={extra.factor} choose={(factor) => extend({ ...extra, factor })} />
                  <NumberBox
                    label="연장 기준 시급"
                    optional
                    max={9999999}
                    value={extra.rate}
                    placeholder={t("자동 환산")}
                    onChange={(rate) => extend({ ...extra, rate })}
                  />
                </div>
              </>
            )}
          </>
        )}
        {editing && field === "adjustment" && (
          <NumberBox
            label="건당 조정액"
            value={adjustment}
            min={-99999999}
            max={99999999}
            onChange={adjust}
          />
        )}
        {editing && field === "note" && (
          <>
            <Choices
              label="메모"
              items={[
                ["append", "뒤에 추가"],
                ["replace", "바꾸기"],
                ["clear", "메모 삭제"],
              ]}
              value={noteMode}
              choose={mode}
            />
            {noteMode !== "clear" && (
              <textarea
                aria-label={t("새 메모")}
                maxLength={240}
                rows={2}
                value={note}
                onChange={(e) => memo(e.target.value)}
              />
            )}
          </>
        )}
        {removing && (
          <p className="wp-remove-note">
            {t("제외 내역에서 복구할 수 있습니다. 근무지와 입금 내역은 유지됩니다.")}
          </p>
        )}
        {action === "reset" && <small>{t("출근일 기준입니다. 전날 시작한 근무는 포함하지 않습니다.")}</small>}
        {issue && (
          <small className="wp-warn" role="alert">
            {t(issue)}
          </small>
        )}
        {pairs.length > 0 && (
          <div className="wp-change-review">
            <div className="wp-inline">
              <strong>
                {t("{0}건", [next.length])} /{" "}
                {formatMinutes(
                  preview && !next[0]?.reason ? preview.minutes : totalTime(pairs.map((p) => p.before)),
                )}
              </strong>
              {preview && preview.gross !== undefined && !next[0]?.reason && (
                <small>
                  {t("주휴수당과 공제 전")} {won(preview.gross)}
                </small>
              )}
              {preview && preview.unknown.length > 0 && (
                <small className="wp-warn">
                  {preview.unknown.join(", ")} {t("시급 미등록")}
                </small>
              )}
            </div>
            {(!!conflicts.size || !!issues.size) && (
              <div role="alert" className="wp-inline wp-warn">
                {t("확인이 필요한 근무 {0}건", [conflicts.size + issues.size])}
                {conflicts.size > 0 && conflicts.size < next.length && (copying || action === "restore") && (
                  <button
                    type="button"
                    onClick={() =>
                      skip([
                        ...omit,
                        ...pairs
                          .filter(({ after }) => conflicts.has(after.id))
                          .map(({ before }) => before.id),
                      ])
                    }
                  >
                    {t("겹친 근무 제외")}
                  </button>
                )}
              </div>
            )}
            <ul className="wp-changes">
              {ordered.map(({ before, after }) => {
                const conflict = conflicts.get(after.id);
                const error = issues.get(after.id);
                const from = (s: Shift) => (
                  <>
                    {formatDate(s.day, "long")} <bdi dir="ltr">{shiftLabel(s)}</bdi>
                  </>
                );
                return (
                  <li key={before.id}>
                    <div>
                      <small className="wp-duty" data-duty={shiftTag(before, owners.get(before.job))}>
                        {t(shiftTags[shiftTag(before, owners.get(before.job))])}
                      </small>
                      <strong>{owners.get(before.job)?.name}</strong>
                      {after.job !== before.job && (
                        <>
                          {" "}
                          <ArrowRight size={13} /> {owners.get(after.job)?.name}
                        </>
                      )}
                      <small className="wp-previous">{from(before)}</small>
                      {before.day !== after.day ||
                      before.start !== after.start ||
                      before.end !== after.end ||
                      before.overtime !== after.overtime ? (
                        <small>
                          <ArrowRight size={13} /> {after.day && from(after)} / {shiftState(after)}
                        </small>
                      ) : (
                        <small>
                          {shiftState(before) !== shiftState(after) ? (
                            <>
                              {shiftState(before)} <ArrowRight size={13} /> {shiftState(after)}
                            </>
                          ) : (
                            shiftState(after)
                          )}
                        </small>
                      )}
                      {before.cover !== after.cover && <small>{t(after.cover ? "대타" : "정규 근무")}</small>}
                      {(removing || before.note !== after.note) && before.note && (
                        <small className="wp-annotation">{before.note}</small>
                      )}
                      {before.note !== after.note && (
                        <small className="wp-annotation">
                          <ArrowRight size={13} /> {after.note || t("메모 삭제")}
                        </small>
                      )}
                      {before.adjustment !== after.adjustment && (
                        <small>
                          {won(before.adjustment)} <ArrowRight size={13} /> {won(after.adjustment)}
                        </small>
                      )}
                      {before.pause !== after.pause && (
                        <small>
                          {t("무급 휴게")} {formatMinutes(before.pause)} <ArrowRight size={13} />{" "}
                          {formatMinutes(after.pause)}
                        </small>
                      )}
                      {conflict && (
                        <small className="wp-warn">
                          {t("{0} {1} 근무와 겹칩니다.", [formatDate(conflict.day), shiftLabel(conflict)])}{" "}
                          {owners.get(conflict.job)?.name}
                        </small>
                      )}
                      {error && <small className="wp-warn">{t(error)}</small>}
                    </div>
                    {pairs.length > 1 && (
                      <button
                        className="icon-button"
                        type="button"
                        title={t("선택에서 제외")}
                        aria-label={t("{0} 선택에서 제외", [formatDate(before.day, "long")])}
                        onClick={() => skip([...omit, before.id])}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {pairs.length > limit && (
              <button type="button" onClick={() => show(limit + 40)}>
                {t("더 보기")} <ChevronDown size={14} />
              </button>
            )}
          </div>
        )}
        {omit.length > 0 && (
          <button type="button" onClick={() => skip([])}>
            {t("제외한 {0}건 다시 선택", [omit.length])}
          </button>
        )}
        <WorkError store={store} />
        <footer className="wp-actions">
          <span />
          <button type="button" disabled={store.busy} onClick={exit.cancel}>
            {t("취소")}
          </button>
          <button type="submit" className={removing ? "danger" : "primary"} disabled={blocked}>
            {removing ? <Trash2 size={15} /> : <Check size={15} />}
            {t(doneLabel, [pairs.length])}
          </button>
        </footer>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
