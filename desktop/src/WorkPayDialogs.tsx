import { useMemo, useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Trash2,
  X,
} from "lucide-react";
import { Modal, useCalix } from "./App";
import { usePlannerDraft } from "./PlannerControls";
import { TimeField } from "./TimeField";
import { addDays, dayDiff, weekday, formatDate } from "./plannerData";
import { WorkBatchDialog } from "./WorkBatchDialog";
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
  courseConflicts,
  workClock,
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
import { WorkMonth } from "./WorkMonth";
import { TimeBrush } from "./TimeBrush";
import {
  workIndex,
  workIssues,
  datedShifts,
  applyChanges,
  differentHours,
  moveExtra,
  selectKeys,
  baseTimes,
  onDay,
  grossPreview,
} from "./workBatch";
import "./work-schedule.css";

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
  if (intent.kind === "batch") {
    const batch = intent.batch,
      ids = new Set(batch?.ids);
    const rows = data.shifts.filter((s) => ids.has(s.id) && !s.reason);
    if (!batch || batch.rev !== data.rev || !rows.length || rows.length !== ids.size)
      return (
        <Modal title={t("근무 기록")} onClose={close}>
          {t("근무 기록이 변경됐습니다.")}
        </Modal>
      );
    return (
      <WorkBatchDialog
        action={batch.action}
        rows={rows}
        store={store}
        data={data}
        close={() => close()}
        scope={batch.scope}
      />
    );
  }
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
            store.open({
              kind: "add",
              day: series?.from ?? intent.day,
              job: saved.id,
              series,
              days: series ? undefined : intent.days,
              record: intent.record,
            });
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
          if (row && (await store.save({ editShifts: [{ ...row, reason }] }))) store.close();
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
  const [shift, setShift] = useState<Shift>(() => {
    if (original) return { ...original, done: finish || original.done };
    const template = intent.copyOf
      ? data.shifts.find((s) => s.id === intent.copyOf && s.job === initial.id && !s.reason)
      : undefined;
    if (template)
      return { ...template, id: newId(), day: intent.day, done: false, reason: "", adjustment: 0, note: "" };
    return { ...newShift(initial, intent.day), done: !!intent.record && intent.day <= today };
  });
  const [picked, setPicked] = useState<string[] | undefined>(() =>
    !original && intent.days?.length ? [...new Set(intent.days)].sort() : undefined,
  );
  const [month, browse] = useState(intent.day.slice(0, 7));
  const [calendar, expand] = useState(false);
  const [autoStatus, setAutoStatus] = useState(!!intent.record);
  const [followHours, follow] = useState(!original && !intent.copyOf);
  const owners = useMemo(() => new Map(data.jobs.map((j) => [j.id, j])), [data.jobs]);
  const existing = useMemo(
    () => (calendar ? onDay(data.shifts.filter((s) => !s.reason)) : new Map<string, Shift[]>()),
    [calendar, data.shifts],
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
  const exit = usePlannerDraft(store.close, store.busy, [
    shift,
    repeat,
    until,
    onDays,
    picked,
    autoStatus,
    followHours,
  ]);
  const error = shiftError(shift);
  const dates = useMemo(
    () =>
      picked ??
      (!repeat
        ? [shift.day]
        : until < shift.day || dayDiff(shift.day, until) >= maxRepeatDays
          ? []
          : repeatDays(shift.day, until, onDays)),
    [picked, shift.day, repeat, until, onDays],
  );
  const varying = useMemo(
    () => !original && dates.some((day) => differentHours(termsOn(job, day), term)),
    [job, dates, original, term],
  );
  const byDate = varying && followHours;
  function chooseDates(keys: Set<string>) {
    const sorted = [...keys].sort();
    setPicked(sorted);
    setRepeat(false);
    failed("");
    if (sorted.length) {
      const day = sorted[0];
      const next = followHours ? applyChanges(shift, { time: baseTimes(job, day) }) : shift;
      change({ ...next, day, ...(autoStatus ? { done: day <= today } : {}) });
    }
  }
  const schedule = useMemo(() => workIndex(data), [data]);
  const prepared = useMemo(
    () => datedShifts(shift, dates, job, byDate, autoStatus ? today : undefined),
    [dates, shift, job, byDate, autoStatus, today],
  );
  const groups = useMemo(() => {
    if (!byDate) return [];
    const list: { start: string; end: string; count: number; sample: Shift }[] = [];
    for (const row of prepared) {
      const last = list.at(-1);
      if (last && !differentHours(row, last.sample)) {
        last.end = row.day;
        last.count++;
      } else list.push({ start: row.day, end: row.day, count: 1, sample: row });
    }
    return list;
  }, [prepared, byDate]);
  const validation = useMemo(
    () => workIssues(data, prepared, !original, schedule),
    [data, prepared, original, schedule],
  );
  const conflictDays = useMemo(
    () => prepared.filter((row) => validation.conflicts.has(row.id)),
    [prepared, validation],
  );
  const full = useMemo(
    () => ((byDate || dates.length > 1) && !error ? grossPreview(data, prepared) : undefined),
    [prepared, dates.length, data, error, byDate],
  );
  const parts = error ? [] : shiftParts(job, shift, data.rates);
  const missingDay =
    (full ? undefined : parts.find((p) => p.amount === undefined)?.day) ??
    (full?.unknown.length
      ? prepared
          .filter((s) => Number(s.day.slice(0, 4)) >= Number(full.unknown[0]) - 1)
          .flatMap((s) => shiftParts(job, s, data.rates))
          .find((p) => p.amount === undefined)?.day
      : undefined);
  const missing = missingDay ? rateCode(missingDay, termsOn(job, missingDay).scale) : "";
  const extraPay = parts.reduce((sum, p) => (p.extra ? sum + (p.amount ?? 0) : sum), 0);
  const normalPay = parts.reduce((sum, p) => (p.extra ? sum : sum + (p.amount ?? 0)), 0);
  const allMinutes = paid(shift) + (extra ? paid(extra) : 0);
  const matches = useMemo(() => {
    if (error) return [];
    return prepared.flatMap((row) => courseConflicts(app, row).map((hit) => ({ ...hit, workDay: row.day })));
  }, [prepared, app, error]);
  const affectedDays = useMemo(() => new Set(matches.map((row) => row.workDay)), [matches]);
  const match = matches[0];
  const lastClass = matches.reduce<typeof match | undefined>(
    (end, item) =>
      !end || item.day > end.day || (item.day === end.day && item.course.end_time > end.course.end_time)
        ? item
        : end,
    undefined,
  );
  const changeHours = (v: Span) => {
    const next = moveBreak(shift, v);
    if (extra && shift.end !== v.end && workClock(v.end) && workClock(shift.end))
      next.overtime = moveExtra(extra, minute(v.end) - minute(shift.end));
    follow(false);
    change(next);
  };
  const resetHours = () => {
    change(applyChanges(shift, { time: baseTimes(job, shift.day) }));
    follow(true);
  };
  function afterClass(day: string, end: string) {
    const start = minute(end);
    const normal = elapsed(shift);
    const next = clock(start + normal);
    follow(false);
    change({
      day,
      start: end,
      end: next,
      pauseAt: midpoint(shift),
      ...(autoStatus ? { done: day <= today } : {}),
    });
    if (picked) setPicked([day]);
  }
  const submit = async () => {
    if (error || store.busy || exit.confirmation) return;
    if (!dates.length) {
      failed("반복 종료일과 요일을 확인하세요. 한 번에 최대 3,660일입니다.");
      return;
    }
    if (!validation.ok) return;
    const rows = prepared.map((row, i) => (i ? { ...row, id: newId() } : row));
    if (await store.save(original ? { editShifts: rows } : { addShifts: rows })) store.close();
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
              const next = followHours ? applyChanges(shift, { time: baseTimes(chosen, shift.day) }) : shift;
              change({ ...next, job: chosen.id });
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
        {picked ? (
          <div className="wp-field">
            <span>{t("근무일")}</span>
            <button type="button" onClick={() => expand(!calendar)}>
              {dates.length === 1 ? formatDate(dates[0], "long") : t("{0}일 선택", [dates.length])}
              <ChevronDown size={15} />
            </button>
          </div>
        ) : (
          <DateBox
            label="근무일"
            day={shift.day}
            onChange={(d) => {
              const next = followHours ? applyChanges(shift, { time: baseTimes(job, d) }) : shift;
              change({ ...next, day: d, ...(autoStatus ? { done: d <= today } : {}) });
              if (!repeat || onDays.length === 1) setDays([weekday(d)]);
              if (d > until) through(d);
            }}
          />
        )}
      </div>
      {!original && (
        <>
          <div className="wp-inline">
            <button
              type="button"
              className="wp-pick-dates"
              aria-expanded={calendar}
              onClick={() => {
                if (!calendar) browse(shift.day.slice(0, 7));
                expand(!calendar);
              }}
            >
              {t(calendar ? "달력 접기" : "달력에서 선택")}
            </button>
            {!repeat && !picked && (
              <div className="wp-presets">
                {[-1, 0, 1].map((n) => (
                  <button type="button" key={n} onClick={() => chooseDates(new Set([addDays(today, n)]))}>
                    {t(n === 0 ? "오늘" : n < 0 ? "어제" : "내일")}
                  </button>
                ))}
              </div>
            )}
            {picked && (
              <button
                type="button"
                onClick={() => {
                  setPicked(undefined);
                  setDays([weekday(shift.day)]);
                  expand(false);
                }}
              >
                {t("하루만 입력")}
              </button>
            )}
          </div>
          {calendar && (
            <WorkMonth
              compact
              month={month}
              today={today}
              go={browse}
              rows={existing}
              owners={owners}
              value={new Set(dates)}
              setValue={chooseDates}
            />
          )}
          {picked && dates.length > 1 && (
            <div className="wp-day-bag">
              {dates.slice(0, 31).map((day) => (
                <button
                  type="button"
                  key={day}
                  title={formatDate(day, "long")}
                  aria-label={t("{0} 제외", [formatDate(day, "long")])}
                  onClick={() => chooseDates(selectKeys(new Set(dates), [day], false))}
                >
                  {formatDate(day, "small")}
                  <X size={12} />
                </button>
              ))}
              {dates.length > 31 && <small>+{dates.length - 31}</small>}
            </div>
          )}
        </>
      )}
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
        <Choices<"auto" | "planned" | "done">
          label="근무 상태"
          value={autoStatus && dates.length > 1 ? "auto" : shift.done ? "done" : "planned"}
          items={
            dates.length > 1
              ? [
                  ["auto", "오늘까지 완료"],
                  ["planned", "예정"],
                  ["done", "완료"],
                ]
              : [
                  ["planned", "예정"],
                  ["done", "완료"],
                ]
          }
          choose={(v) => {
            setAutoStatus(v === "auto");
            change({ done: v === "auto" ? shift.day <= today : v === "done" });
          }}
        />
      </div>
      {varying && (
        <Choices<"byDate" | "fixed">
          label="시간 적용"
          value={byDate ? "byDate" : "fixed"}
          items={[
            ["byDate", "날짜별 기본 시간"],
            ["fixed", "같은 시간"],
          ]}
          choose={(key) => {
            if (key === "byDate") change(applyChanges(shift, { time: baseTimes(job, shift.day) }));
            follow(key === "byDate");
          }}
        />
      )}
      {byDate ? (
        <ul className="wp-contract-times">
          {groups.map(({ start, end, sample, count }) => (
            <li key={start}>
              <span>
                {formatDate(start, "long")}
                {end !== start ? " – " + formatDate(end, "long") : ""} <small>{t("{0}회", [count])}</small>
              </span>
              <bdi dir="ltr">
                {sample.start}–{sample.end < sample.start ? t("익일") + " " : ""}
                {sample.end}
              </bdi>
              <small>{sample.pause ? t("휴게 {0}", [formatMinutes(sample.pause)]) : t("휴게 없음")}</small>
              {sample.overtime && (
                <small>
                  {t("연장")}{" "}
                  <bdi dir="ltr">
                    {sample.overtime.start}–{sample.overtime.end}
                  </bdi>
                </small>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <Period span={shift} set={changeHours} />
          <details className="wp-more wp-set-time">
            <summary>
              {t("드래그로 시간 설정")}
              <ChevronDown size={15} />
            </summary>
            <TimeBrush span={shift} set={changeHours} />
            <button type="button" onClick={resetHours}>
              {t("근무지 기본 시간으로 초기화")}
            </button>
          </details>
          <MidnightBreak
            span={shift}
            set={(pauseAt) => {
              follow(false);
              change({ pauseAt });
            }}
            label="휴게 시작"
          />
        </>
      )}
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
                  <small>
                    {t("사업장과 계약에 따른 배율을 적용하세요. 야간 및 휴일 가산은 별도입니다.")}
                  </small>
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
              {matches.length > 1 && (
                <details className="wp-more wp-conflicts">
                  <summary>{t("겹치는 수업 {0}건", [matches.length])}</summary>
                  <ul>
                    {matches.map((hit, i) => (
                      <li key={i}>
                        {formatDate(hit.day, "long")} / {hit.course.title}{" "}
                        <bdi dir="ltr">
                          {hit.course.start_time}–{hit.course.end_time}
                        </bdi>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {!original && dates.length > affectedDays.size && dates.length > 1 && (
                <button
                  type="button"
                  onClick={() => chooseDates(new Set(dates.filter((d) => !affectedDays.has(d))))}
                >
                  {t("수업과 겹친 {0}일 제외", [affectedDays.size])}
                </button>
              )}
              {!finish &&
                !extra &&
                !repeat &&
                dates.length === 1 &&
                lastClass &&
                lastClass.day <= lastDay &&
                (lastClass.day > shift.day || lastClass.course.end_time > shift.start) && (
                  <button type="button" onClick={() => afterClass(lastClass.day, lastClass.course.end_time)}>
                    {t("수업 뒤로 이동")}
                    <ArrowRight size={14} />
                  </button>
                )}
            </div>
          )}
          {!original && !picked && (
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
              label={dates.length > 1 ? "회당 수당과 조정액" : "수당과 조정액"}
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
          {conflictDays.length > 0 && (
            <div className="wp-conflicts wp-warn" role="alert">
              <strong>{t("겹치는 근무 {0}건", [conflictDays.length])}</strong>
              <ul>
                {conflictDays.slice(0, 40).map((row) => {
                  const other = validation.conflicts.get(row.id)!;
                  return (
                    <li key={row.id}>
                      {t("{0} {1} 근무와 겹칩니다.", [formatDate(other.day, "long"), shiftLabel(other)])}{" "}
                      {owners.get(other.job)?.name}
                    </li>
                  );
                })}
              </ul>
              {conflictDays.length > 40 && <span>+{conflictDays.length - 40}</span>}
              {!original && conflictDays.length < prepared.length && (
                <button
                  type="button"
                  onClick={() =>
                    chooseDates(
                      new Set(prepared.filter((s) => !validation.conflicts.has(s.id)).map((s) => s.day)),
                    )
                  }
                >
                  {t("겹친 날짜 제외")}
                </button>
              )}
            </div>
          )}
          {!error && validation.issues.size > 0 && (
            <span className="wp-warn" role="alert">
              {t([...validation.issues.values()][0])}
            </span>
          )}
          {validation.general && (
            <span className="wp-warn" role="alert">
              {t(validation.general)}
            </span>
          )}
          {full && (
            <div className="wp-totals">
              <span>{t("근무 {0}회", [dates.length])}</span>
              <span>
                {t("완료 {0}일 / 예정 {1}일", [
                  prepared.filter((s) => s.done).length,
                  prepared.filter((s) => !s.done).length,
                ])}
              </span>
              <strong>{formatMinutes(full.minutes)}</strong>
              <strong>
                {full.gross === undefined
                  ? full.fixed
                    ? t("계약 기준")
                    : t("시급 미등록")
                  : won(full.gross)}
              </strong>
              {full.gross !== undefined && <small>{t("주휴수당과 공제 전")}</small>}
            </div>
          )}
          {!full && (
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
          )}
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
            <button type="submit" className="primary" disabled={store.busy || !!error || !validation.ok}>
              <Check size={15} />
              {t(
                finish
                  ? "근무 완료"
                  : original
                    ? "저장"
                    : dates.length > 1 || repeat
                      ? "{0}회 추가"
                      : "근무 추가",
                [dates.length],
              )}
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
