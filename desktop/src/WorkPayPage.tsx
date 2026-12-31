import { useMemo, useState } from "react";
import {
  ArchiveRestore,
  BriefcaseBusiness,
  CalendarPlus,
  Check,
  ChevronDown,
  Clock3,
  Coins,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  Calculator,
} from "lucide-react";
import { PageLoading } from "./PageLoading";
import { displayYear } from "./dateEra";
import { t, useLanguage } from "./i18n";
import { formatDate, weekday } from "./plannerData";
import type { WorkStore } from "./useWorkPay";
import {
  formatMinutes,
  minimumOn,
  overlap,
  paid,
  payPeriod,
  rateLabels,
  readRateCode,
  reasonLabels,
  shiftLabel,
  shiftParts,
  workedDates,
  termsOn,
  won,
  type Job,
  type Shift,
  type WorkData,
  type WorkSeries,
  type Range,
  type PayLine,
} from "./workPay";
import { Breakdown, Choices, JobEditor, rateText, WorkError, YearBreakdown } from "./WorkPayTerms";
import { WorkPayDialogs } from "./WorkPayDialogs";
import { weekdays } from "./dates";
import { PeriodSelect, inPeriod, type PeriodState } from "./FinancePeriod";
import { wageReceipts, paymentsBySite, newEntry, type Entry } from "./ledgerData";

type Deposit = { entries: Entry[]; record: (entry: Entry) => void };
type Props = { store: WorkStore; period: PeriodState; deposit: Deposit };

function PayDeposits({
  lines,
  period,
  deposit,
}: {
  lines: PayLine[];
  period: PeriodState;
  deposit: Deposit;
}) {
  const { month, today } = period;
  const entries = useMemo(
    () => paymentsBySite(deposit.entries, month, today),
    [deposit.entries, month, today],
  );
  return (
    <div className="wp-deposits">
      {lines.map((line) => {
        const payments = entries.get(line.job.id) ?? [];
        const received = payments.reduce((n, e) => n + e.amount, 0);
        const add = () => {
          const e = newEntry(today, "in");
          deposit.record({
            ...e,
            origin: "job",
            ref: line.job.id,
            stamp: month + ":" + e.id,
            title: (line.job.name + " 급여").slice(0, 60),
            category: line.job.kind === "scholarship" ? "근로장학금" : "급여",
            amount: line.missing.length ? 0 : Math.max(line.total.net - received, 0),
          });
        };
        return (
          <div key={line.job.id}>
            <div className="wp-inline">
              <strong>{line.job.name}</strong>
              <span>
                {t("예상")} {line.missing.length ? "—" : won(line.total.net)}
              </span>
              {payments.length === 1 && (
                <button type="button" onClick={() => deposit.record(payments[0])}>
                  <Check size={14} />
                  {t("입금")} {won(received)}
                </button>
              )}
              {payments.length > 1 && (
                <b>
                  {t("입금")} {won(received)}
                </b>
              )}
              <button type="button" onClick={add}>
                <Plus size={14} />
                {t(payments.length ? "추가 입금" : "입금 기록")}
              </button>
            </div>
            {payments.length > 1 && (
              <details className="wp-more wp-payments">
                <summary>
                  {t("입금 내역")} / {payments.length}
                  {t("건")}
                  <ChevronDown size={15} />
                </summary>
                {payments.map((row) => (
                  <button type="button" key={row.id} className="lg-row" onClick={() => deposit.record(row)}>
                    <span className="lg-name">{formatDate(row.day, "long")}</span>
                    <strong>{won(row.amount)}</strong>
                    <Pencil size={14} />
                  </button>
                ))}
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MonthlySummary({
  data,
  store,
  period,
  filter,
  deposit,
}: {
  data: WorkData;
  store: WorkStore;
  period: PeriodState;
  filter: string;
  deposit: Deposit;
}) {
  const { range, day, mode } = period;
  const report = useMemo(() => payPeriod(data, range, filter), [data, range, filter]);
  const { lines, total, earned, minutes, extraMinutes, missing } = report;
  const receipts = useMemo(
    () => wageReceipts(deposit.entries, period.today, filter, mode === "month" ? period.month : range),
    [deposit.entries, period.today, filter, mode, period.month, range],
  );
  const ready = !missing.length;
  const single = lines.length === 1 ? lines[0] : undefined;
  const soleTerms = single && termsOn(single.job, report.first || day);
  return (
    <section className="wp-summary glass" aria-label={t("기간 급여")}>
      <div className="wp-takehome">
        <span className="wp-eyebrow">
          <Coins size={17} />
          {t(
            mode === "month"
              ? "예상 실수령액"
              : mode === "all"
                ? "전체 기간 예상 실수령액"
                : "선택 기간 예상 실수령액",
          )}
        </span>
        {mode === "all" && report.first && (
          <small className="wp-period-note">
            {report.first} – {report.last} / {t("근무 {0}회", [report.count])}
          </small>
        )}
        <h2 aria-live="polite">{ready ? won(total.net) : "—"}</h2>
        <div className="wp-worked">
          <span>
            <Clock3 size={15} />
            {t("총 {0}", [formatMinutes(minutes + extraMinutes)])}
          </span>
          {!!extraMinutes && <span>{t("연장 포함 {0}", [formatMinutes(extraMinutes)])}</span>}
        </div>
        <div className="wp-pay-track" aria-hidden="true" data-empty={!total.net || !ready}>
          <i
            style={{
              width:
                (ready && total.net > 0 ? Math.max(0, Math.min(100, (earned / total.net) * 100)) : 0) + "%",
            }}
          />
        </div>
        <div className="wp-split">
          <div>
            <small>{t("근무 완료")}</small>
            <b>{ready ? won(earned) : "—"}</b>
          </div>
          <div>
            <small>{t("근무 예정")}</small>
            <b>{ready ? won(total.net - earned) : "—"}</b>
          </div>
        </div>
        <div className="wp-receipts">
          <span>
            {t("실제 입금액")}
            <small>
              {t(mode === "range" ? "입금일 기준" : "근무월 기준")} / {receipts.count}
              {t("건")}
            </small>
          </span>
          <strong>{won(receipts.total)}</strong>
        </div>
      </div>
      <div className="wp-pay-items">
        <Breakdown
          amount={ready ? total : null}
          grant={single?.job.kind === "scholarship"}
          holiday={!total.holiday ? soleTerms?.holiday : undefined}
        />
        {mode === "month" &&
          missing.map((code) => (
            <button
              key={code}
              className="wp-warn"
              type="button"
              onClick={() => store.open({ kind: "rate", ...readRateCode(code) })}
            >
              {displayYear(code.slice(0, 4))} {t(rateLabels[readRateCode(code).scale])} {t("입력")}
            </button>
          ))}
      </div>
      {mode !== "month" && !!lines.length && (
        <div className="wp-period-total">
          <h3>{t("연도별 예상 실수령액")}</h3>
          <YearBreakdown
            report={report}
            receipts={mode === "all" ? receipts.years : undefined}
            edit={(code) => store.open({ kind: "rate", ...readRateCode(code) })}
          />
        </div>
      )}
      {mode === "month" && lines.length > 0 && (
        <PayDeposits lines={lines} period={period} deposit={deposit} />
      )}
      {lines.length > 0 && (
        <details className="wp-more wp-earnings">
          <summary>
            {t("근무지별 급여와 주휴 내역")}
            <ChevronDown size={15} />
          </summary>
          <div className="wp-pay-grid">
            {lines.map((line) => (
              <div className="wp-site-total" key={line.job.id}>
                <div className="wp-inline">
                  <strong>{line.job.name}</strong>
                  <b>{line.missing.length ? "—" : won(line.total.net)}</b>
                </div>
                <small>
                  {t("근무 {0}, 연장 {1}, 공제 {2}", [
                    formatMinutes(line.minutes),
                    formatMinutes(line.extraMinutes),
                    line.missing.length ? "—" : won(line.total.deduction),
                  ])}
                </small>
                {!!line.weeks.length && (
                  <details className="wp-weeks">
                    <summary>
                      {t("주휴 내역")} / {line.weeks.length}
                    </summary>
                    {line.weeks.map((w) => (
                      <div key={w.day} className="wp-inline">
                        <span>
                          {formatDate(w.day)} / {t("정규 {0}/{1}일", [w.days, w.expected])}
                        </span>
                        <span>
                          {w.eligible
                            ? line.missing.length
                              ? "—"
                              : t("주휴 {0}", [won(w.paid)])
                            : t("주휴 제외")}
                        </span>
                      </div>
                    ))}
                  </details>
                )}
              </div>
            ))}
          </div>
          <small>
            {t(
              "월~일 기준으로 정규 근무일을 채운 주의 주휴수당을 일요일에 반영합니다. 대타는 개근 일수에서 제외합니다.",
            )}
          </small>
          <small>
            {t(
              "일급, 주급, 월급은 근무가 있는 기간에 한 번 계산합니다. 주급은 일요일, 월급은 첫 근무일 기준입니다. 중도 입사와 퇴사는 일할 계산 전입니다.",
            )}
          </small>
        </details>
      )}
    </section>
  );
}

function ShiftRow({
  shift: s,
  range,
  owner,
  store,
  long,
  today,
}: {
  shift: Shift;
  range?: Range;
  owner: Job;
  store: WorkStore;
  long: boolean;
  today: string;
}) {
  const term = termsOn(owner, s.day);
  const parts = shiftParts(owner, s, store.data!.rates).filter((p) => inPeriod(p.day, range));
  const amount = parts.some((p) => p.amount === undefined)
    ? undefined
    : parts.reduce((sum, p) => sum + (p.amount ?? 0), inPeriod(s.day, range) ? s.adjustment : 0);
  const [restoreError, setError] = useState("");
  async function restore() {
    const restored: Shift = { ...s, reason: "" };
    if (overlap(store.data!.shifts, [restored])) {
      setError("같은 시간에 다른 근무가 있습니다. 먼저 시간을 조정하세요.");
      return;
    }
    setError("");
    await store.save({ shifts: [restored] });
  }
  return (
    <li className="wp-row" data-done={s.done} data-removed={!!s.reason}>
      <div className="wp-date" data-dow={weekday(s.day)}>
        <strong>{Number(s.day.slice(-2))}</strong>
        <small>{t(weekdays[weekday(s.day)])}</small>
      </div>
      <div className="wp-row-name">
        <strong>
          {s.day === today && !s.reason ? t("오늘") + " / " : long ? s.day.slice(0, 7) + " / " : ""}
          {owner.name}
        </strong>
        <div>
          <bdi dir="ltr">{shiftLabel(s)}</bdi>
          {s.cover && <small className="wp-tag">{t("대타")}</small>}
          {s.overtime && <small className="wp-tag">{t("연장 {0}", [formatMinutes(paid(s.overtime))])}</small>}
          {s.reason && <small>{t(reasonLabels[s.reason])}</small>}
        </div>
        {s.note && <small className="wp-note">{s.note}</small>}
      </div>
      <div className="wp-row-pay">
        {!s.reason && (
          <strong>
            {term.basis === "hour"
              ? amount === undefined
                ? t("시급 미등록")
                : won(amount)
              : rateText(term, s.day, store.data!.rates)}
          </strong>
        )}
        <small>{formatMinutes(parts.reduce((sum, part) => sum + part.minutes, 0))}</small>
      </div>
      <div className="wp-row-buttons">
        {s.reason ? (
          <button type="button" onClick={() => void restore()} disabled={store.busy}>
            <ArchiveRestore size={15} />
            {t("복구")}
          </button>
        ) : (
          <>
            {s.done ? (
              <span className="wp-done">
                <Check size={14} />
                {t("완료")}
              </span>
            ) : (
              <button
                type="button"
                className="wp-checkout-btn"
                onClick={() => store.open({ kind: "finish", shift: s.id, day: s.day })}
              >
                {t("근무 완료")}
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={t("근무 수정")}
              title={t("근무 수정")}
              onClick={() => store.open({ kind: "edit", shift: s.id, day: s.day })}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t("근무 삭제")}
              title={t("근무 삭제")}
              onClick={() => store.open({ kind: "remove", shift: s.id, day: s.day })}
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>
      {restoreError && (
        <small className="wp-warn" role="alert">
          {t(restoreError)}
        </small>
      )}
    </li>
  );
}

function ShiftList({
  store,
  data,
  day,
  site,
  range,
  today,
}: {
  store: WorkStore;
  data: WorkData;
  day: string;
  site: string;
  range?: Range;
  today: string;
}) {
  const [mode, select] = useState<"all" | "planned" | "done" | "removed">("all");
  const [limit, show] = useState(40);
  const owners = useMemo(() => new Map(data.jobs.map((j) => [j.id, j])), [data.jobs]);
  const candidates = useMemo(
    () =>
      data.shifts
        .filter((s) => (!site || s.job === site) && workedDates(s, range))
        .sort(
          (a, b) =>
            Number(b.day === today && !b.done) - Number(a.day === today && !a.done) ||
            a.day.localeCompare(b.day) ||
            a.start.localeCompare(b.start),
        ),
    [data.shifts, site, range, today],
  );
  const hidden = candidates.filter((s) => s.reason).length;
  const rows = candidates.filter((s) =>
    mode === "removed" ? !!s.reason : !s.reason && (mode === "all" || (mode === "done") === s.done),
  );
  return (
    <section className="wp-section glass">
      <div className="wp-inline">
        <h2>
          {t("근무 내역")} <small>{rows.length}</small>
        </h2>
        <Choices
          label="근무 내역"
          value={mode}
          choose={select}
          items={[
            ["all", "전체"],
            ["planned", "예정"],
            ["done", "완료"],
            ["removed", t("제외 내역") + (hidden ? " " + hidden : "")],
          ]}
        />
      </div>
      {rows.length ? (
        <ul className="wp-list">
          {rows.slice(0, limit).map((row) => (
            <ShiftRow
              range={range}
              long={!range || !inPeriod(row.day, range) || range.to.slice(0, 7) !== range.from.slice(0, 7)}
              today={today}
              key={row.id}
              store={store}
              shift={row}
              owner={owners.get(row.job)!}
            />
          ))}
          {rows.length > limit && (
            <li className="wp-more">
              <button type="button" onClick={() => show(limit + 40)}>
                {t("더 보기")} ({rows.length - limit})
              </button>
            </li>
          )}
        </ul>
      ) : (
        <div className="wp-none">
          <CalendarPlus size={24} />
          <span>
            {t(
              mode === "removed"
                ? "제외된 근무가 없습니다."
                : mode === "done"
                  ? "완료한 근무가 없습니다."
                  : "등록된 근무가 없습니다.",
            )}
          </span>
          {mode !== "removed" && mode !== "done" && (
            <button type="button" onClick={() => store.open({ kind: "add", day, job: site })}>
              <Plus size={15} />
              {t("근무 추가")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function WorkPayPage({ store, period, deposit }: Props) {
  useLanguage();
  const { data } = store;
  const { day, today, range, mode } = period;
  const [site, choose] = useState("");
  const minimum = data && minimumOn(day, data.rates);
  if (!data) return store.error ? <WorkError store={store} /> : <PageLoading />;
  const add = (job?: string, series?: WorkSeries) =>
    store.open({
      kind: "add",
      day: series?.from ?? (range && !inPeriod(day, range) ? range.from : day),
      job,
      series,
    });
  const sites = data.jobs.filter((j) => !j.archived);
  const archived = data.jobs.filter((j) => j.archived);
  const jobRow = (job: Job) => (
    <div className="wp-site" key={job.id}>
      <button
        type="button"
        className="wp-site-name"
        onClick={() => store.open({ kind: "job", day, job: job.id })}
        title={t("근무지 수정")}
      >
        {job.kind === "scholarship" ? <GraduationCap size={18} /> : <BriefcaseBusiness size={17} />}
        <span>
          <strong>{job.name}</strong>
          <small>{rateText(termsOn(job, day), day, data.rates)}</small>
        </span>
        <Pencil size={14} />
      </button>
      {!job.archived && (
        <button
          type="button"
          className="icon-button"
          aria-label={t("{0} 근무 추가", [job.name])}
          title={t("근무 추가")}
          onClick={() => add(job.id)}
        >
          <Plus size={16} />
        </button>
      )}
    </div>
  );
  return (
    <div className="wp-page">
      <div className="wp-top">
        <PeriodSelect period={period} monthly={!data.jobs.length} />
        <div className="wp-toolbar">
          {data.jobs.length > 0 && (
            <select aria-label={t("근무지 필터")} value={site} onChange={(e) => choose(e.target.value)}>
              <option value="">{t("모든 근무지")}</option>
              {data.jobs.map((job) => (
                <option value={job.id} key={job.id}>
                  {job.name}
                </option>
              ))}
            </select>
          )}
          {data.jobs.length > 0 && (
            <button type="button" className="wp-min" onClick={() => store.open({ kind: "rate", day })}>
              {t("최저시급")} {minimum ? won(minimum) : t("입력")}
              {data.rates[day.slice(0, 4)] ? " / " + t("직접 입력") : ""} <Pencil size={14} />
            </button>
          )}
          {data.jobs.length > 0 && (
            <button type="button" onClick={() => store.open({ kind: "job", day, calculator: true })}>
              <Calculator size={16} />
              {t("급여 계산기")}
            </button>
          )}
          <button
            type={data.jobs.length ? "button" : "submit"}
            form={!data.jobs.length ? "first-workplace" : undefined}
            className="primary work-add-shift"
            onClick={data.jobs.length ? () => add(site) : undefined}
          >
            <Plus size={16} />
            {t("근무 추가")}
          </button>
        </div>
      </div>
      {store.error && !store.intent && !!data.jobs.length && <WorkError store={store} />}
      {!data.jobs.length ? (
        <section className="glass wp-intro">
          <h2>{t("근무 조건")}</h2>
          <JobEditor day={day} store={store} onSave={(job, series) => add(job.id, series)} addAfter />
        </section>
      ) : (
        <>
          <MonthlySummary data={data} store={store} filter={site} period={period} deposit={deposit} />
          <div className="wp-layout">
            <ShiftList store={store} data={data} site={site} day={day} range={range} today={today} />
            <section className="wp-section glass wp-sites">
              <div className="wp-inline">
                <h2>{t("근무지")}</h2>
                <button
                  type="button"
                  className="work-new-job"
                  onClick={() => store.open({ kind: "job", day })}
                >
                  <Plus size={15} />
                  {t("근무지 등록")}
                </button>
              </div>
              {sites.map(jobRow)}
              {!!archived.length && (
                <details className="wp-more">
                  <summary>
                    {t("근무 종료")} / {archived.length}
                    <ChevronDown size={15} />
                  </summary>
                  {archived.map(jobRow)}
                </details>
              )}
            </section>
          </div>
        </>
      )}
      <WorkPayDialogs today={today} store={store} />
    </div>
  );
}
