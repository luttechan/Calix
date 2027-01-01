import { useMemo, useState, type ReactNode } from "react";
import { WonField } from "./WonField";
import { addDays, dayDiff, formatDate } from "./plannerData";
import { weekdays } from "./dates";
import {
  BriefcaseBusiness,
  Calculator,
  Check,
  ChevronDown,
  GraduationCap,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Modal, useDraftExit } from "./App";
import { usePlannerDraft } from "./PlannerControls";
import { DateField } from "./ChecklistDeadline";
import { TimeField } from "./TimeField";
import { displayYear } from "./dateEra";
import { t } from "./i18n";
import {
  basisLabels,
  changeBasis,
  defaultTerms,
  estimate,
  firstDay,
  formatMinutes,
  hourly,
  hours,
  lastDay,
  minimumOn,
  newId,
  paid,
  termsOn,
  withTerms,
  won,
  type Amounts,
  type Basis,
  type Job,
  type Rates,
  type Span,
  type Terms,
} from "./workPay";
import type { WorkStore } from "./useWorkPay";
import {
  annualRate,
  exampleWeek,
  forecast,
  maxRepeatDays,
  rateCode,
  rateLabels,
  readRateCode,
  repeatDays,
  type PayLine,
  type RateKind,
  type WorkSeries,
} from "./workPay";
import "./work-pay.css";

export function Choices<T extends string>({
  label,
  value,
  items,
  choose,
}: {
  label: string;
  value: T;
  items: readonly (readonly [T, ReactNode])[];
  choose: (next: T) => void;
}) {
  return (
    <div className="wp-choice" role="group" aria-label={t(label)}>
      {items.map(([key, caption]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => choose(key)}>
          {typeof caption === "string" ? t(caption) : caption}
        </button>
      ))}
    </div>
  );
}

export function NumberBox({
  label,
  value,
  onChange,
  unit = "원",
  min = 0,
  max = 999999999,
  step = 1,
  optional = false,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  optional?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="wp-field">
      <span>{t(label)}</span>
      <span className="wp-number">
        {unit === "원" && step === 1 ? (
          <WonField {...{ value, label, onChange, min, max, optional, placeholder }} />
        ) : (
          <input
            type="number"
            aria-label={t(label)}
            dir="ltr"
            inputMode={step === 1 ? "numeric" : "decimal"}
            min={min}
            max={max}
            step={step}
            required={!optional}
            placeholder={placeholder}
            value={Number.isFinite(value) && (!optional || value !== 0) ? value : ""}
            onChange={(e) => onChange(e.target.value === "" && optional ? 0 : e.target.valueAsNumber)}
          />
        )}
        <small>{t(unit)}</small>
      </span>
    </label>
  );
}
export function DateBox({
  label,
  day,
  onChange,
  max = lastDay,
}: {
  label: string;
  day: string;
  onChange: (day: string) => void;
  max?: string;
}) {
  return (
    <div className="wp-field">
      <span>{t(label)}</span>
      <DateField
        label={t(label)}
        value={day}
        maxDate={max}
        onChange={(value) => {
          if (value >= firstDay && value <= max) onChange(value);
        }}
      />
    </div>
  );
}
export function Period({
  span,
  set,
  extra = false,
}: {
  span: Span;
  set: (span: Span) => void;
  extra?: boolean;
}) {
  const start = extra ? "연장 시작" : "출근";
  const end = extra ? "연장 종료" : "퇴근";
  return (
    <div className="wp-period">
      <TimeField label={t(start)} value={span.start} onChange={(v) => set({ ...span, start: v })} />
      <TimeField
        label={t(end)}
        caption={t(end) + (span.end < span.start ? " / " + t("다음 날") : "")}
        value={span.end}
        onChange={(v) => set({ ...span, end: v })}
      />
      <NumberBox
        label={extra ? "연장 중 휴게" : "무급 휴게"}
        value={span.pause}
        max={1439}
        unit="분"
        onChange={(v) => set({ ...span, pause: v })}
      />
    </div>
  );
}
export function WorkError({ store }: { store: Pick<WorkStore, "error" | "busy" | "close" | "retry"> }) {
  if (!store.error) return null;
  return (
    <div className="work-read-error" role="alert">
      <span>{t(store.error)}</span>
      <button
        type="button"
        disabled={store.busy}
        onClick={() => {
          store.close();
          void store.retry();
        }}
      >
        {t("다시 불러오기")}
      </button>
    </div>
  );
}

export function Breakdown({
  amount,
  grant = false,
  rate,
  holiday,
}: {
  amount: Amounts | null;
  grant?: boolean;
  rate?: number;
  holiday?: Terms["holiday"];
}) {
  const val = (n?: number) => (n === undefined ? "—" : won(n));
  return (
    <dl className="wp-breakdown">
      <div>
        <dt>{t(grant ? "근로장학금" : "기본급")}</dt>
        <dd>{val(amount?.base)}</dd>
      </div>
      {(!grant || !!amount?.holiday) && (
        <div>
          <dt>{t("주휴수당")}</dt>
          <dd>
            {holiday === "included"
              ? t("급여에 포함")
              : holiday === "none"
                ? t("미적용")
                : val(amount?.holiday)}
          </dd>
        </div>
      )}
      <div>
        <dt>{t("연장근무 수당")}</dt>
        <dd>{val(amount?.overtime)}</dd>
      </div>
      {!!amount?.adjustment && (
        <div>
          <dt>{t("기타 수당과 조정")}</dt>
          <dd>{val(amount.adjustment)}</dd>
        </div>
      )}
      <div className="wp-gross">
        <dt>{t("공제 전")}</dt>
        <dd>{val(amount?.gross)}</dd>
      </div>
      <div>
        <dt>
          {t("공제액")}
          {rate !== undefined && rate > 0 ? " / " + rate / 100 + "%" : ""}
        </dt>
        <dd>{amount?.deduction ? "−" + val(amount.deduction) : val(amount?.deduction)}</dd>
      </div>
    </dl>
  );
}

export function RateDialog({
  day,
  store,
  close,
  initialScale = "minimum",
}: {
  day: string;
  store: WorkStore;
  close: () => void;
  initialScale?: RateKind;
}) {
  const rates = store.data!.rates;
  const [year, changeYear] = useState(day.slice(0, 4));
  const [scale, setScale] = useState(initialScale);
  const key = rateCode(year, scale);
  const current = rates[key];
  const date = year + day.slice(4);
  const official = annualRate(date, {}, scale);
  const [input, set] = useState<number>(current ?? official ?? 0);
  const exit = useDraftExit(close, () => input !== (current ?? official ?? 0), store.busy);
  async function save(value: number | null) {
    if (await store.save({ rate: { year: key, value } })) close();
  }
  return (
    <Modal
      title={t("연도별 시급")}
      className="plan-modal wp-dialog wp-rate"
      onClose={close}
      beforeClose={exit.beforeClose}
    >
      <form
        className="wp-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save(input === official ? null : input);
        }}
      >
        <Choices
          label="시급 구분"
          items={[
            ["minimum", "최저시급"],
            ["campus", "국가근로 교내"],
            ["offsite", "국가근로 교외"],
          ]}
          value={scale}
          choose={(v) => {
            setScale(v);
            set(annualRate(date, rates, v) ?? 0);
          }}
        />
        <div className="wp-pair">
          <label className="wp-field">
            <span>{t("적용 연도")}</span>
            <select
              value={year}
              onChange={(e) => {
                const y = e.target.value;
                changeYear(y);
                set(annualRate(y + day.slice(4), rates, scale) ?? 0);
              }}
            >
              {Array.from({ length: 302 }, (_, i) => String(1900 + i)).map((y) => (
                <option key={y} value={y}>
                  {displayYear(y)}
                </option>
              ))}
            </select>
          </label>
          <NumberBox label={rateLabels[scale]} value={input} onChange={set} min={1} max={9999999} />
        </div>
        <div className="wp-message">
          <span>{t(scale === "minimum" ? "고시 시급" : "국가근로 안내 단가")}</span>
          <strong>{official ? won(official) : t("기준표에 없음")}</strong>
        </div>
        <small>{t("같은 연도와 단가를 쓰는 모든 근무지에 적용됩니다. 직접 정한 급여는 유지됩니다.")}</small>
        {year === "2027" && scale !== "minimum" && (
          <small>{t("2027년 교내외 시급은 소속 대학의 최종 공지가 기준입니다.")}</small>
        )}
        <WorkError store={store} />
        <footer className="wp-actions">
          {current !== undefined && (
            <button type="button" disabled={store.busy} onClick={() => void save(null)}>
              <RotateCcw size={15} />
              {t(official ? "기준액 복원" : "직접 입력 해제")}
            </button>
          )}
          <span />
          <button type="button" onClick={exit.cancel}>
            {t("닫기")}
          </button>
          <button
            className="primary"
            disabled={store.busy || !Number.isInteger(input) || input < 1 || input > 9999999}
            type="submit"
          >
            {t("적용")}
          </button>
        </footer>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
export function rateText(term: Terms, day: string, rates: Rates) {
  const amount = term.minimum ? annualRate(day, rates, term.scale) : term.amount;
  return (
    t(term.minimum ? rateLabels[term.scale ?? "minimum"] : basisLabels[term.basis]) +
    " " +
    (amount ? won(amount) : t("미등록"))
  );
}

export function YearBreakdown({
  report,
  edit,
  receipts,
}: {
  report: ReturnType<typeof forecast>;
  edit: (code: string) => void;
  receipts?: Map<string, number>;
}) {
  return (
    <div className="wp-annual">
      {report.years.map((row) => (
        <div key={row.year} className="wp-annual-row">
          <div>
            <strong>{displayYear(row.year)}</strong>
            <small>
              {formatMinutes(row.minutes + row.extraMinutes)}
              {!!row.rates.length &&
                " / " +
                  t("시급") +
                  " " +
                  (row.rates.length === 1
                    ? won(row.rates[0])
                    : won(Math.min(...row.rates)) + "–" + won(Math.max(...row.rates)))}
            </small>
          </div>
          {row.missing.length ? (
            <div>
              {row.missing.map((code) => (
                <button key={code} type="button" className="wp-warn" onClick={() => edit(code)}>
                  {t(rateLabels[readRateCode(code).scale])} {t("입력")}
                </button>
              ))}
            </div>
          ) : (
            <div>
              <strong>{won(row.total.net)}</strong>
              {receipts && (
                <small>
                  {t("입금")} {won(receipts.get(row.year) ?? 0)}
                </small>
              )}
              {!!row.total.deduction && (
                <small>
                  {t("공제")} {won(row.total.deduction)}
                </small>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function WeekSelect({ days, set }: { days: number[]; set: (days: number[]) => void }) {
  return (
    <div className="wp-week" role="group" aria-label={t("반복 요일")}>
      {weekdays.map((d, i) => (
        <button
          type="button"
          aria-pressed={days.includes(i)}
          key={d}
          onClick={() => set(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}
        >
          {t(d)}
        </button>
      ))}
    </div>
  );
}
type JobProps = {
  store: WorkStore;
  job?: Job;
  day: string;
  onClose?: () => void;
  onSave: (job: Job, series?: WorkSeries) => void;
  addAfter?: boolean;
  calculator?: boolean;
  scholarship?: boolean;
};
const bases = ["hour", "day", "week", "month"] as const;
const validAmount = (n: number) => Number.isInteger(n) && n > 0 && n <= 999999999;

export function JobEditor({ store, job, day, onClose, onSave, addAfter, calculator, scholarship }: JobProps) {
  const data = store.data!;
  const [name, setName] = useState(job?.name ?? "");
  const [kind, setKind] = useState<Job["kind"]>(job?.kind ?? (scholarship ? "scholarship" : "job"));
  const [applicable, setDate] = useState(day);
  const date = job ? applicable : day;
  const [term, assign] = useState<Terms>(() =>
    job
      ? termsOn(job, day)
      : scholarship
        ? { ...defaultTerms(), scale: "campus", holiday: "none" }
        : defaultTerms(),
  );
  const [unit, select] = useState<Exclude<Basis, "hour"> | "period">(calculator ? "period" : "month");
  const [manual, setManual] = useState(term.deduction !== 0 && term.deduction !== 330);
  const [rateOpen, showRate] = useState("");
  const [series, setSeries] = useState<WorkSeries>();
  const start = series?.from ?? date;
  const end = series?.to ?? (addDays(start, 89) > lastDay ? lastDay : addDays(start, 89));
  const chosen = useMemo(() => series?.days ?? exampleWeek(term.days), [series, term.days]);
  const period = unit === "period";
  const dates = useMemo(
    () =>
      period && end >= start && dayDiff(start, end) < maxRepeatDays ? repeatDays(start, end, chosen) : [],
    [period, start, end, chosen],
  );
  const seriesValid = !period || !!dates.length;
  const [extraMinutes, extra] = useState(0);
  const [factor, multiply] = useState(kind === "scholarship" ? 100 : 150);
  const [archived, archive] = useState(job?.archived ?? false);
  const exit = usePlannerDraft(onClose ?? (() => {}), store.busy, [name, kind, term, date, archived]);
  const grant = kind === "scholarship";
  const scale = term.scale ?? "minimum";
  const priceDate = period ? start : date;
  const minimum = annualRate(priceDate, data.rates, scale);
  const rateKey = rateCode(priceDate, scale);
  const set = (patch: Partial<Terms>) => assign((prev) => ({ ...prev, ...patch }));
  const h = hours(term);
  const validSpan = paid(term) > 0 && Number.isInteger(term.pause) && term.pause >= 0;
  const validWage = term.minimum ? !!minimum : validAmount(term.amount);
  const usable =
    validSpan &&
    validWage &&
    Number.isInteger(term.deduction) &&
    term.deduction >= 0 &&
    term.deduction <= 10000;
  const rate = usable ? hourly(term, priceDate, data.rates) : undefined;
  const projection = useMemo(
    () =>
      period && dates.length && validSpan && (term.minimum || validWage)
        ? forecast({ id: "preview", name: "", kind, archived: false, terms: [term] }, dates, data.rates)
        : undefined,
    [period, dates, validSpan, validWage, kind, term, data.rates],
  );
  const preview =
    unit === "period"
      ? projection && !projection.missing.length
        ? projection.total
        : null
      : usable && Number.isInteger(extraMinutes) && extraMinutes >= 0 && extraMinutes <= 44640
        ? estimate(term, priceDate, data.rates, unit, extraMinutes, factor)
        : null;
  const existing = job && termsOn(job, date);
  const duplicate = data.jobs.some((item) => item.id !== job?.id && item.name.trim() === name.trim());
  const setBasis = (basis: Basis) => assign(changeBasis(term, basis, rate ?? minimum ?? 0));
  const changeKind = (next: Job["kind"]) => {
    if (kind === next) return;
    setKind(next);
    if (next === "scholarship") {
      set({ basis: "hour", minimum: true, scale: "campus", amount: 0, holiday: "none", deduction: 0 });
      setManual(false);
      multiply(100);
    } else {
      set({ scale: "minimum", basis: "hour", minimum: true, holiday: "auto" });
      multiply(150);
    }
  };
  const form = (
    <form
      id={onClose ? undefined : "first-workplace"}
      className="wp-form wp-terms"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || duplicate || !usable || !seriesValid || store.busy || exit.confirmation) return;
        const base: Job = {
          id: job?.id ?? newId(),
          name: name.trim(),
          kind,
          archived,
          terms: job?.terms ?? [],
        };
        const next =
          existing && JSON.stringify(existing) === JSON.stringify(term)
            ? base
            : withTerms(base, { ...term, from: job ? date : firstDay });
        if (await store.save({ job: next }))
          onSave(next, period && !job ? { from: start, to: end, days: chosen } : undefined);
      }}
    >
      <div className="wp-contract">
        <div className="wp-pair">
          <label className="wp-field">
            <span>{t("근무지")}</span>
            <input
              data-initial-focus
              required
              maxLength={48}
              value={name}
              placeholder={t("카페, 교내 도서관")}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="wp-field">
            <span>{t("구분")}</span>
            <Choices
              label="구분"
              value={kind}
              choose={changeKind}
              items={[
                [
                  "job",
                  <>
                    <BriefcaseBusiness size={15} />
                    {t("알바")}
                  </>,
                ],
                [
                  "scholarship",
                  <>
                    <GraduationCap size={16} />
                    {t("근로장학")}
                  </>,
                ],
              ]}
            />
          </div>
        </div>
        {duplicate && (
          <small className="wp-warn" role="alert">
            {t("이미 등록한 근무지입니다.")}
          </small>
        )}
        {job && (
          <div className="wp-pair">
            <DateBox
              label="급여 조건 적용일"
              day={date}
              onChange={(d) => {
                setDate(d);
                assign(termsOn(job, d));
                setManual(![0, 330].includes(termsOn(job, d).deduction));
              }}
            />
            <label className="wp-field">
              <span>{t("적용 이력")}</span>
              <select
                aria-label={t("적용 이력")}
                value={existing?.from}
                onChange={(e) => {
                  const d = e.target.value;
                  setDate(
                    d === firstDay
                      ? job.terms[1] && date >= job.terms[1].from
                        ? addDays(job.terms[1].from, -1)
                        : date
                      : d,
                  );
                  assign(termsOn(job, d));
                  setManual(![0, 330].includes(termsOn(job, d).deduction));
                }}
              >
                {[...job.terms].reverse().map((v, i) => (
                  <option key={v.from} value={v.from}>
                    {v.from === firstDay ? t("최초 조건") : v.from} / {t(basisLabels[v.basis])}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <Choices
          label="급여 단위"
          value={term.basis}
          choose={setBasis}
          items={bases.map((key) => [key, basisLabels[key]] as const)}
        />
        {grant && term.basis === "hour" && (
          <Choices
            label="근로 단가"
            value={term.minimum ? scale : "manual"}
            items={[
              ["campus", "교내"],
              ["offsite", "교외"],
              ["manual", "직접 입력"],
            ]}
            choose={(v) =>
              set(
                v === "manual"
                  ? { minimum: false, amount: Math.round(rate ?? 0) }
                  : { minimum: true, scale: v, amount: 0 },
              )
            }
          />
        )}
        <div className="wp-pair wp-wage">
          {term.minimum ? (
            <div className="wp-field">
              <span>{t("시급")}</span>
              <strong className="wp-fixed">{minimum ? won(minimum) : t("미등록")}</strong>
            </div>
          ) : (
            <NumberBox
              label={basisLabels[term.basis]}
              value={term.amount}
              onChange={(amount) => set({ amount })}
              min={1}
            />
          )}
          <div className="wp-field">
            <button type="button" className="text-button wp-rate-link" onClick={() => showRate(rateKey)}>
              {displayYear(priceDate)} {data.rates[rateKey] ? t("직접 입력") : t(rateLabels[scale])}{" "}
              {term.minimum ? "" : minimum ? won(minimum) : t("입력")}
            </button>
            {term.basis === "hour" && !grant ? (
              <label className="wp-check">
                <input
                  type="checkbox"
                  checked={term.minimum}
                  onChange={(e) => set({ minimum: e.target.checked, amount: term.amount || minimum || 0 })}
                />
                {t("최저시급 자동 적용")}
              </label>
            ) : (
              <small className="wp-fixed">
                {grant && term.minimum ? t("연도별 적용") : t("시간당 환산") + " " + (rate ? won(rate) : "—")}
              </small>
            )}
          </div>
        </div>
        {grant && term.minimum && priceDate.startsWith("2027") && !data.rates[rateKey] && (
          <small>{t("2027년 대학 공지 기준")}</small>
        )}
        {term.minimum && !minimum && (
          <button type="button" className="wp-warn" onClick={() => showRate(rateKey)}>
            {displayYear(priceDate)} {t(rateLabels[scale])} {t("입력")}
          </button>
        )}
        {!grant && !term.minimum && rate !== undefined && minimum !== undefined && rate < minimum - 0.5 && (
          <small className="wp-warn">{t("환산 시급이 해당 연도의 최저시급보다 낮습니다.")}</small>
        )}
        <Period span={term} set={set} />
        {!validSpan && (
          <small role="alert" className="wp-warn">
            {t("근무 시각과 휴게 시간을 확인하세요.")}
          </small>
        )}
        <div className="wp-pair">
          <label className="wp-field">
            <span>{t("주 근무일")}</span>
            <select
              value={term.days}
              onChange={(e) => {
                const n = Number(e.target.value);
                set({ days: n });
                if (series) setSeries({ ...series, days: exampleWeek(n) });
              }}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {t("주 {0}일", [n])}
                </option>
              ))}
            </select>
          </label>
          <label className="wp-field">
            <span>{t("주휴수당")}</span>
            <select
              value={term.holiday}
              onChange={(e) => set({ holiday: e.target.value as Terms["holiday"] })}
            >
              <option value="auto">{t("조건 충족 시 별도 지급")}</option>
              <option value="included">{t("급여에 포함")}</option>
              <option value="none">{t("미적용")}</option>
            </select>
          </label>
        </div>
        <div className="wp-pair">
          <label className="wp-field">
            <span>{t("공제")}</span>
            <select
              value={manual ? "custom" : String(term.deduction)}
              onChange={(e) => {
                const v = e.target.value;
                setManual(v === "custom");
                set({ deduction: v === "custom" ? term.deduction : Number(v) });
              }}
            >
              <option value="0">{t("공제 없음")}</option>
              <option value="330">{t("사업소득 3.3%")}</option>
              <option value="custom">{t("공제율 직접 입력")}</option>
            </select>
          </label>
          {manual ? (
            <NumberBox
              label="공제율"
              min={0}
              max={100}
              step={0.01}
              unit="%"
              value={term.deduction / 100}
              onChange={(v) => set({ deduction: Math.round(v * 100) })}
            />
          ) : (
            <div className="wp-field">
              <span>{t("공제율")}</span>
              <span className="wp-fixed">{term.deduction / 100}%</span>
            </div>
          )}
        </div>
        {period && (
          <div className="wp-projection">
            <div className="wp-pair">
              <DateBox
                label="근무 시작일"
                day={start}
                onChange={(from) => setSeries({ from, to: from > end ? from : end, days: chosen })}
              />
              <DateBox
                label="근무 종료일"
                day={end}
                onChange={(to) => setSeries({ from: start, to, days: chosen })}
              />
            </div>
            <WeekSelect
              days={chosen}
              set={(days) => {
                setSeries({ from: start, to: end, days });
                if (days.length) set({ days: days.length });
              }}
            />
            {!dates.length && (
              <small className="wp-warn" role="alert">
                {t("선택한 요일과 기간을 확인하세요. 최대 3,660일입니다.")}
              </small>
            )}
          </div>
        )}
        {job && (
          <label className="wp-check">
            <input type="checkbox" checked={archived} onChange={(e) => archive(e.target.checked)} />
            {t("근무 종료 후 보관")}
          </label>
        )}
      </div>
      <aside className="wp-quote">
        <div className="wp-eyebrow">
          <Calculator size={16} />
          {t("급여 계산기")}
        </div>
        <Choices
          label="환산 단위"
          value={unit}
          choose={select}
          items={[
            ["day", "일급"],
            ["week", "주급"],
            ["month", "월급"],
            ["period", "전체 기간"],
          ]}
        />
        <div className="wp-quote-number" aria-live="polite">
          <span>
            {t(
              period
                ? "전체 기간 예상 실수령액"
                : unit === "month"
                  ? "월평균 예상 실수령액"
                  : unit === "day"
                    ? "일평균 예상 실수령액"
                    : "주간 예상 실수령액",
            )}
          </span>
          <strong>{preview ? won(preview.net) : "—"}</strong>
          <small>
            {period && projection
              ? t("총 {0}회, {1}", [dates.length, formatMinutes(projection.minutes)])
              : validSpan
                ? t("하루 {0}, 주 {1}", [formatMinutes(paid(term)), formatMinutes(paid(term) * term.days)])
                : "—"}
          </small>
        </div>
        {projection && <YearBreakdown report={projection} edit={showRate} />}
        <Breakdown amount={preview} grant={grant} rate={term.deduction} holiday={term.holiday} />
        {term.holiday === "auto" && (
          <small className="wp-rule">
            {h.scheduled < 15
              ? t("주 소정근로시간이 15시간 미만이라 주휴수당을 제외합니다.")
              : t("고정 근무일에 개근하면 주휴 {0}", [formatMinutes(h.rest * 60)])}
          </small>
        )}
        {period ? (
          <small className="wp-rule">{t("연장 근무와 휴무일을 반영하기 전 금액입니다.")}</small>
        ) : (
          <details className="wp-more">
            <summary>
              {t("연장근무 미리 계산")}
              <ChevronDown size={15} />
            </summary>
            <div className="wp-pair">
              <NumberBox
                label={unit === "month" ? "월 연장" : unit === "week" ? "주 연장" : "하루 연장"}
                value={extraMinutes}
                unit="분"
                max={44640}
                onChange={extra}
              />
              <Factor value={factor} choose={multiply} />
            </div>
            <small>{t("실제 연장근무는 퇴근할 때 기록합니다.")}</small>
          </details>
        )}
        {term.holiday !== "none" && (
          <details className="wp-more">
            <summary>
              {t("주휴 산정 기준")}
              <ChevronDown size={15} />
            </summary>
            <label className="wp-field">
              <span>{t("통상근로자의 주 근무일")}</span>
              <select value={term.normalDays} onChange={(e) => set({ normalDays: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {t("주 {0}일", [n])}
                  </option>
                ))}
              </select>
            </label>
            <small>{t("4주 평균 주 15시간 이상, 1주간 근로관계 유지와 소정근로일 개근을 가정합니다.")}</small>
          </details>
        )}
      </aside>
      <WorkError store={store} />
      <footer className="wp-actions">
        {job && <small>{t("적용일 이전 급여는 유지됩니다.")}</small>}
        <span />
        {onClose && (
          <button type="button" disabled={store.busy} onClick={exit.cancel}>
            {t("취소")}
          </button>
        )}
        <button
          className="primary work-new-job"
          type="submit"
          disabled={!usable || !seriesValid || store.busy || duplicate}
        >
          {job ? <Check size={16} /> : <Plus size={16} />}
          {t(job ? "저장" : period ? "등록 후 근무표 확인" : addAfter ? "등록 후 근무 추가" : "근무지 등록")}
        </button>
      </footer>
    </form>
  );
  return (
    <>
      {onClose ? (
        <Modal
          title={t(calculator ? "급여 계산기" : job ? "근무지 수정" : "근무지 등록")}
          className="plan-modal wp-dialog wp-job-modal"
          wide
          onClose={onClose}
          beforeClose={exit.beforeClose}
        >
          {form}
          {exit.confirmation}
        </Modal>
      ) : (
        form
      )}
      {rateOpen && (
        <RateDialog
          day={readRateCode(rateOpen).day}
          initialScale={readRateCode(rateOpen).scale}
          store={store}
          close={() => showRate("")}
        />
      )}
    </>
  );
}
export function Factor({ value, choose }: { value: number; choose: (n: number) => void }) {
  return (
    <label className="wp-field">
      <span>{t("연장 배율")}</span>
      <select value={value} onChange={(e) => choose(Number(e.target.value))}>
        {[100, 150, 200, 250, 300].map((n) => (
          <option key={n} value={n}>
            {n / 100}
            {t("배")}
          </option>
        ))}
      </select>
    </label>
  );
}
