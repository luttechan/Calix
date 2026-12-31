import { useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, Check, ChevronDown, CircleAlert, Clock3, Trash2 } from "lucide-react";
import { Modal, useCalix } from "./App";
import { usePlannerDraft } from "./PlannerControls";
import { TimeField } from "./TimeField";
import { addDays, dayDiff, weekday, formatDate } from "./plannerData";
import { displayYear } from "./dateEra";
import { t } from "./i18n";
import {
  Choices,
  DateBox,
  Factor,
  JobEditor,
  NumberBox,
  Period,
  RateDialog,
  WorkError,
  WeekSelect,
  rateText,
} from "./WorkPayTerms";
import {
  clock,
  findCourseConflict,
  elapsed,
  formatMinutes,
  lastDay,
  midpoint,
  minute,
  newId,
  newShift,
  maxRepeatDays,
  rateCode,
  readRateCode,
  rateLabels,
  overlap,
  paid,
  reasonLabels,
  repeatDays,
  shiftError,
  shiftLabel,
  shiftParts,
  termsOn,
  won,
  type Job,
  type Overtime,
  type Reason,
  type Shift,
  type Span,
  type WorkData,
} from "./workPay";
import type { WorkIntent, WorkStore } from "./useWorkPay";

type Props = { store: WorkStore; today: string };
type Loaded = Props & { data: WorkData; intent: WorkIntent };
export function WorkPayDialogs(props: Props) {
  const { store } = props;
  const { data, intent, close } = store;
  if (!intent) return null;
  if (!data)
    return (
      <Modal title={t("근무 기록")} className="plan-modal wp-dialog" onClose={close}>
        {store.error ? <WorkError store={store} /> : <div role="status">{t("불러오는 중")}</div>}
      </Modal>
    );
  const job = data.jobs.find((j) => j.id === intent.job);
  const selected = data.shifts.find((s) => s.id === intent.shift);
  const first = job && !job.archived ? job : data.jobs.find((j) => !j.archived);
  if (intent.kind === "rate")
    return <RateDialog store={store} day={intent.day} initialScale={intent.scale} close={close} />;
  if (intent.kind === "job" || (intent.kind === "add" && !first)) {
    const addAfter = intent.kind === "add" || intent.calculator;
    return (
      <JobEditor
        store={store}
        day={intent.day}
        onClose={close}
        job={addAfter ? undefined : job}
        addAfter={addAfter}
        calculator={intent.calculator}
        scholarship={intent.scholarship}
        onSave={(saved, series) => {
          if (addAfter || series)
            store.open({ kind: "add", day: series?.from ?? intent.day, job: saved.id, series });
          else close();
        }}
      />
    );
  }
  if (intent.kind === "remove") return <RemoveShift {...props} data={data} intent={intent} />;
  const owner = selected ? data.jobs.find((j) => j.id === selected.job) : first;
  if (!owner || (intent.shift && !selected))
    return (
      <Modal title={t("근무 기록")} onClose={close}>
        {t("근무 기록이 변경됐습니다.")}
      </Modal>
    );
  return (
    <EditShift
      key={selected?.id ?? "new"}
      {...props}
      data={data}
      intent={intent}
      job={owner}
      original={selected}
    />
  );
}

function RemoveShift({ store, data, intent }: Loaded) {
  const rows = data.shifts
    .filter((s) => !s.reason && s.day === intent.day && (!intent.shift || intent.shift === s.id))
    .sort((a, b) => a.start.localeCompare(b.start));
  const [id, select] = useState(rows.length === 1 ? rows[0].id : "");
  const [reason, choose] = useState<Exclude<Reason, "">>("deleted");
  const row = rows.find((s) => s.id === id);
  const describe = (s: Shift) =>
    [data.jobs.find((j) => j.id === s.job)?.name, shiftLabel(s), s.cover ? t("대타") : ""]
      .filter(Boolean)
      .join(", ");
  return (
    <Modal
      title={t("근무 삭제")}
      className="plan-modal wp-dialog wp-remove"
      onClose={store.close}
      beforeClose={() => !store.busy}
    >
      <form
        className="wp-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (row && (await store.save({ shifts: [{ ...row, reason }] }))) store.close();
        }}
      >
        <strong>{formatDate(intent.day, "long")}</strong>
        {rows.length > 1 ? (
          <label className="wp-field">
            <span>{t("근무 선택")}</span>
            <select required value={id} onChange={(e) => select(e.target.value)}>
              <option value="" disabled>
                {t("삭제할 근무 선택")}
              </option>
              {rows.map((s) => (
                <option key={s.id} value={s.id}>
                  {describe(s)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="wp-message">
            <BriefcaseBusiness size={16} />
            {row ? describe(row) : t("근무 없음")}
          </div>
        )}
        <Choices
          label="제외 사유"
          value={reason}
          choose={choose}
          items={[
            ["deleted", reasonLabels.deleted],
            ["cancelled", reasonLabels.cancelled],
            ["sick", reasonLabels.sick],
          ]}
        />
        <small>{t("이 근무만 달력과 급여 계산에서 제외합니다. ‘제외 내역’에서 복구할 수 있습니다.")}</small>
        <WorkError store={store} />
        <footer className="wp-actions">
          <span />
          <button type="button" disabled={store.busy} onClick={store.close}>
            {t("돌아가기")}
          </button>
          <button className="danger" type="submit" disabled={!row || store.busy}>
            <Trash2 size={15} />
            {t(reason === "deleted" ? "근무 삭제" : reason === "cancelled" ? "근무 취소 처리" : "병가 처리")}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function moveBreak<P extends Span & { pauseAt: number }>(current: P, patch: Span) {
  const changed = { ...current, ...patch };
  if (current.pause !== patch.pause || current.start !== patch.start || current.end !== patch.end)
    changed.pauseAt = midpoint(changed);
  return changed;
}
function MidnightBreak({
  span,
  set,
  label,
}: {
  span: Span & { pauseAt: number };
  set: (offset: number) => void;
  label: string;
}) {
  if (!span.pause || !(span.end < span.start) || paid(span) <= 0) return null;
  return (
    <TimeField
      label={t(label)}
      value={clock(minute(span.start) + span.pauseAt)}
      onChange={(v) => set((minute(v) - minute(span.start) + 1440) % 1440)}
    />
  );
}
function overtimeFor(s: Span, grant: boolean): Overtime {
  return {
    start: s.end,
    end: clock(minute(s.end) + 60),
    factor: grant ? 100 : 150,
    pause: 0,
    pauseAt: 0,
    rate: 0,
  };
}

function EditShift({
  store,
  data,
  intent,
  today,
  job: initial,
  original,
}: Loaded & { job: Job; original?: Shift }) {
  const { data: app } = useCalix();
  const finish = intent.kind === "finish";
  const [shift, setShift] = useState<Shift>(() =>
    original ? { ...original, done: finish || original.done } : newShift(initial, intent.day),
  );
  const [repeat, setRepeat] = useState(!!intent.series);
  const [until, through] = useState(
    () => intent.series?.to ?? (addDays(intent.day, 27) > lastDay ? lastDay : addDays(intent.day, 27)),
  );
  const [onDays, setDays] = useState<number[]>(intent.series?.days ?? [weekday(intent.day)]);
  const [inputError, failed] = useState("");
  const [yearOpen, setYearOpen] = useState("");
  const job = data.jobs.find((j) => j.id === shift.job)!;
  const term = termsOn(job, shift.day);
  const [savedExtra, keepExtra] = useState<Overtime | null>(null);
  const change = (patch: Partial<Shift>) => {
    failed("");
    setShift((prev) => ({ ...prev, ...patch }));
  };
  const extra = shift.overtime;
  const setExtra = (patch: Partial<Overtime>) => {
    if (extra) change({ overtime: { ...extra, ...patch } });
  };
  const exit = usePlannerDraft(store.close, store.busy, [shift, repeat, until, onDays]);
  const error = shiftError(shift);
  const dates = useMemo(
    () =>
      !repeat
        ? [shift.day]
        : until < shift.day || dayDiff(shift.day, until) >= maxRepeatDays
          ? []
          : repeatDays(shift.day, until, onDays),
    [shift.day, repeat, until, onDays],
  );
  const parts = error ? [] : shiftParts(job, shift, data.rates);
  const missingDay = parts.find((p) => p.amount === undefined)?.day;
  const missing = missingDay ? rateCode(missingDay, termsOn(job, missingDay).scale) : "";
  const extraPay = parts.reduce((sum, p) => (p.extra ? sum + (p.amount ?? 0) : sum), 0);
  const normalPay = parts.reduce((sum, p) => (p.extra ? sum : sum + (p.amount ?? 0)), 0);
  const allMinutes = paid(shift) + (extra ? paid(extra) : 0);
  const match = useMemo(() => {
    if (error) return;
    for (const day of dates) {
      const conflict = findCourseConflict(app, { ...shift, day });
      if (conflict) return conflict;
    }
  }, [dates, app, shift, error]);
  function afterClass(day: string, end: string) {
    const start = minute(end);
    const normal = elapsed(shift);
    const next = clock(start + normal);
    change({ day, start: end, end: next, pauseAt: midpoint(shift) });
  }
  const submit = async () => {
    if (error || store.busy || exit.confirmation) return;
    if (!dates.length) {
      failed("반복 종료일과 요일을 확인하세요. 한 번에 최대 3,660일입니다.");
      return;
    }
    const rows = dates.map((day, i) => ({
      ...shift,
      day,
      id: i ? newId() : shift.id,
      note: shift.note.trim(),
    }));
    const conflict = overlap(data.shifts, rows);
    if (conflict) {
      failed(t("{0} {1} 근무와 겹칩니다.", [formatDate(conflict.day), shiftLabel(conflict)]));
      return;
    }
    if (await store.save({ shifts: rows })) store.close();
  };
  const regular = (
    <>
      <div className="wp-pair">
        <label className="wp-field">
          <span>{t("근무지")}</span>
          <select
            value={shift.job}
            onChange={(e) => {
              const chosen = data.jobs.find((j) => j.id === e.target.value)!;
              const next = termsOn(chosen, shift.day);
              if (
                !original &&
                !extra &&
                shift.start === term.start &&
                shift.end === term.end &&
                shift.pause === term.pause
              )
                change({
                  job: chosen.id,
                  start: next.start,
                  end: next.end,
                  pause: next.pause,
                  pauseAt: midpoint(next),
                });
              else change({ job: chosen.id });
            }}
          >
            {data.jobs
              .filter((j) => j.id === job.id || !j.archived)
              .map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
          </select>
        </label>
        <DateBox
          label="근무일"
          day={shift.day}
          onChange={(d) => {
            const next = termsOn(job, d);
            const keep =
              !!original ||
              !!extra ||
              shift.start !== term.start ||
              shift.end !== term.end ||
              shift.pause !== term.pause;
            change({
              day: d,
              ...(keep
                ? {}
                : { start: next.start, end: next.end, pause: next.pause, pauseAt: midpoint(next) }),
            });
            if (!repeat || onDays.length === 1) setDays([weekday(d)]);
            if (d > until) through(d);
          }}
        />
      </div>
      <div className="wp-pair">
        <Choices
          label="근무 구분"
          value={shift.cover ? "cover" : "regular"}
          items={[
            ["regular", "정규 근무"],
            ["cover", "대타"],
          ]}
          choose={(v) => change({ cover: v === "cover" })}
        />
        <Choices
          label="근무 상태"
          value={shift.done ? "done" : "planned"}
          items={[
            ["planned", "예정"],
            ["done", "완료"],
          ]}
          choose={(v) => change({ done: v === "done" })}
        />
      </div>
      <Period
        span={shift}
        set={(v) => {
          const next = moveBreak(shift, v);
          if (extra && extra.start === shift.end && shift.end !== v.end)
            next.overtime = { ...extra, start: v.end, end: clock(minute(v.end) + elapsed(extra)) };
          change(next);
        }}
      />
      <MidnightBreak span={shift} set={(pauseAt) => change({ pauseAt })} label="휴게 시작" />
    </>
  );
  return (
    <>
      <Modal
        title={t(finish ? "근무 완료" : original ? "근무 수정" : "근무 추가")}
        onClose={store.close}
        beforeClose={exit.beforeClose}
        className="plan-modal wp-dialog wp-shift-modal"
      >
        <form
          className="wp-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {finish ? (
            <div className="wp-message wp-checkout">
              <span>
                <BriefcaseBusiness size={16} />
                {job.name}
              </span>
              <strong>
                {formatDate(shift.day)} / {shift.start}–{shift.end}
              </strong>
            </div>
          ) : (
            regular
          )}
          <div className="wp-overtime">
            <div className="wp-inline">
              <strong>
                {t(
                  shift.day === today && shift.done
                    ? "오늘 연장근무 했나요?"
                    : shift.done
                      ? "연장근무 했나요?"
                      : "연장근무",
                )}
              </strong>
              <Choices
                label="연장근무 여부"
                value={extra ? "yes" : "no"}
                items={[
                  ["no", shift.done ? "아니요" : "없음"],
                  ["yes", shift.done ? "예" : "있음"],
                ]}
                choose={(v) => {
                  if (v === "yes" && !extra)
                    change({ overtime: savedExtra ?? overtimeFor(shift, job.kind === "scholarship") });
                  if (v === "no" && extra) {
                    keepExtra(extra);
                    change({ overtime: null });
                  }
                }}
              />
            </div>
            {extra && (
              <>
                <Period extra span={extra} set={(v) => setExtra(moveBreak(extra, v))} />
                <MidnightBreak span={extra} set={(pauseAt) => setExtra({ pauseAt })} label="연장 휴게 시작" />
                <div className="wp-inline wp-overtime-pay">
                  <span>
                    <Clock3 size={15} />
                    {!error ? formatMinutes(paid(extra)) : "—"} / {extra.factor / 100}
                    {t("배")}
                  </span>
                  <strong aria-live="polite">{error || missing ? "—" : "+" + won(extraPay)}</strong>
                </div>
                <details className="wp-more">
                  <summary>
                    {t("연장 배율과 기준 시급")}
                    <ChevronDown size={15} />
                  </summary>
                  <div className="wp-pair">
                    <Factor value={extra.factor} choose={(factor) => setExtra({ factor })} />
                    <NumberBox
                      label="연장 기준 시급"
                      optional
                      value={extra.rate}
                      max={9999999}
                      placeholder={t("자동 환산")}
                      onChange={(rate) => setExtra({ rate })}
                    />
                  </div>
                  <small>{t("사업장과 계약에 따른 배율을 적용하세요. 야간 및 휴일 가산은 별도입니다.")}</small>
                </details>
              </>
            )}
          </div>
          {match && (
            <div className="wp-message wp-warn">
              <span>
                <CircleAlert size={15} />
                {formatDate(match.day)} / {match.course.title} {match.course.start_time}–
                {match.course.end_time} {t("수업과 겹침")}
              </span>
              {!finish && !extra && !repeat && match.day <= lastDay && (match.day > shift.day || match.course.end_time > shift.start) && (
                <button type="button" onClick={() => afterClass(match.day, match.course.end_time)}>
                  {t("수업 뒤로 이동")}
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
          {!original && (
            <div className="wp-repeat">
              <label className="wp-check">
                <input
                  type="checkbox"
                  checked={repeat}
                  onChange={(e) => {
                    setRepeat(e.target.checked);
                    failed("");
                  }}
                />
                {t("매주 반복")}
              </label>
              {repeat && (
                <>
                  <WeekSelect
                    days={onDays}
                    set={(v) => {
                      setDays(v);
                      failed("");
                    }}
                  />
                  <DateBox
                    label="반복 종료일"
                    day={until}
                    onChange={(v) => {
                      through(v);
                      failed("");
                    }}
                  />
                  <small>
                    {dates.length
                      ? t("총 {0}회, {1} – {2}", [
                          dates.length,
                          formatDate(dates[0]),
                          formatDate(dates[dates.length - 1]),
                        ])
                      : t("요일과 종료일을 선택하세요. 최대 3,660일입니다.")}
                  </small>
                </>
              )}
            </div>
          )}
          <details className="wp-more" open={shift.adjustment !== 0 || !!shift.note || undefined}>
            <summary>
              {t("메모 및 기타 수당")}
              <ChevronDown size={15} />
            </summary>
            <NumberBox
              label={repeat ? "회당 수당과 조정액" : "수당과 조정액"}
              min={-99999999}
              max={99999999}
              value={shift.adjustment}
              onChange={(adjustment) => change({ adjustment })}
            />
            <label className="wp-field">
              <span>{t("메모")}</span>
              <input
                maxLength={240}
                value={shift.note}
                onChange={(e) => change({ note: e.target.value })}
                placeholder={t("특이사항")}
              />
            </label>
          </details>
          {missing && (
            <button type="button" className="wp-warn" onClick={() => setYearOpen(missing)}>
              {displayYear(missing.slice(0, 4))} {t(rateLabels[readRateCode(missing).scale])} {t("입력")}
            </button>
          )}
          <div className="wp-summary-mini" aria-live="polite">
            <div>
              <small>
                {t(repeat ? "첫 근무 기준" : "근무 시간")} / {rateText(term, shift.day, data.rates)}
              </small>
              <strong>{error ? "—" : formatMinutes(allMinutes)}</strong>
            </div>
            <div>
              <small>{t(term.basis === "hour" ? "주휴수당과 공제 전" : "연장수당과 조정액")}</small>
              <strong>
                {error || missing
                  ? "—"
                  : won((term.basis === "hour" ? normalPay : 0) + extraPay + shift.adjustment)}
              </strong>
            </div>
          </div>
          {(error || inputError) && (
            <div className="wp-warn" role="alert">
              {t(error || inputError)}
            </div>
          )}
          <WorkError store={store} />
          <footer className="wp-actions">
            {original && !finish && (
              <button
                type="button"
                className="danger"
                disabled={store.busy}
                onClick={() => store.open({ kind: "remove", day: original.day, shift: original.id })}
              >
                <Trash2 size={15} />
                {t("근무 삭제")}
              </button>
            )}
            <span />
            <button type="button" disabled={store.busy} onClick={exit.cancel}>
              {t("취소")}
            </button>
            <button type="submit" className="primary" disabled={store.busy || !!error || !dates.length}>
              <Check size={15} />
              {t(finish ? "근무 완료" : original ? "저장" : repeat ? "{0}회 추가" : "근무 추가", [
                dates.length,
              ])}
            </button>
          </footer>
        </form>
        {exit.confirmation}
      </Modal>
      {yearOpen && (
        <RateDialog
          day={readRateCode(yearOpen).day}
          initialScale={readRateCode(yearOpen).scale}
          store={store}
          close={() => setYearOpen("")}
        />
      )}
    </>
  );
}
