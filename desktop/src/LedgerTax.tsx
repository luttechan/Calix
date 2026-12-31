import { useMemo, useState } from "react";
import { ArrowRight, ReceiptText } from "lucide-react";
import { t } from "./i18n";
import { addDays, dayDiff, formatDate } from "./plannerData";
import { won, payPeriod, monthRange } from "./workPay";
import { Choices, DateBox, NumberBox } from "./WorkPayTerms";
import { afterMonths } from "./ledgerSchedule";
import { entriesFor, newEntry } from "./ledgerData";
import { severance, simpleSettlement, tuitionCredit, vat, withholding } from "./ledgerMath";
import { CashField, Jump, Metric, Panel, Percent, SelectField, Switch, useLedger } from "./LedgerUI";
import { Source } from "./LedgerSource";

export function Retirement() {
  const { work, today } = useLedger();
  const [start, begin] = useState(afterMonths(today, -12)),
    [end, finish] = useState(today);
  const [excluded, exclude] = useState(0),
    [unpaid, skip] = useState(0);
  const [wages, pay] = useState(0),
    [bonus, premium] = useState(0),
    [annual, leave] = useState(0);
  const [ordinary, normal] = useState(0),
    [regular, check] = useState(false);
  const jobs = work.data?.jobs.filter((j) => j.kind === "job") ?? [];
  const [job, choose] = useState("");
  const id = job || jobs[0]?.id;
  const from = afterMonths(end, -3),
    to = addDays(end, -1);
  const days = dayDiff(start, end) - excluded,
    periodDays = dayDiff(from, end) - unpaid;
  const period = useMemo(
    () =>
      id && work.data
        ? payPeriod({ ...work.data, shifts: work.data.shifts.filter((s) => s.done) }, { from, to }, id)
        : undefined,
    [from, to, id, work.data],
  );
  const valid =
    regular &&
    days >= 365 &&
    periodDays > 0 &&
    excluded >= 0 &&
    unpaid >= 0 &&
    [wages, bonus, annual, ordinary, excluded, unpaid].every((v) => Number.isSafeInteger(v) && v >= 0);
  const result = valid ? severance(days, periodDays, wages, bonus, annual, ordinary) : null;
  return (
    <div className="wp-form">
      <div className="wp-pair">
        <DateBox label="입사일" day={start} onChange={begin} />
        <DateBox label="퇴직일 (마지막 근무 다음 날)" day={end} onChange={finish} />
        <NumberBox
          label="근속 제외 일수"
          value={excluded}
          unit="일"
          onChange={exclude}
          optional
          placeholder="0"
        />
        <NumberBox
          label="평균임금 산정 제외 일수"
          value={unpaid}
          unit="일"
          onChange={skip}
          optional
          max={dayDiff(from, end) - 1}
          placeholder="0"
        />
      </div>
      <small>
        {formatDate(from, "long")} – {formatDate(to, "long")} / {periodDays}
        {t("일")}
      </small>
      {id && (
        <div className="lg-wrap">
          <select aria-label={t("퇴직 근무지")} value={id} onChange={(e) => choose(e.target.value)}>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!period?.count || !!period.missing.length}
            onClick={() => period && pay(Math.max(0, period.total.gross))}
          >
            {t("완료 근무의 세전 합계 불러오기")}
          </button>
        </div>
      )}
      <div className="wp-pair">
        <CashField label="직전 3개월 산입 임금" value={wages} set={pay} zero />
        <CashField label="1일 통상임금" value={ordinary} set={normal} zero />
        <CashField label="연간 산입 상여금" value={bonus} set={premium} zero />
        <CashField label="산입 대상 연차수당" value={annual} set={leave} zero />
      </div>
      <Switch on={regular} toggle={check}>
        {t("계속근로 1년 이상, 4주 평균 주 소정근로시간 15시간 이상")}
      </Switch>
      {days < 365 || periodDays < 1 ? (
        <small className="wp-warn">{t("계속근로 기간과 산정 일수를 확인하세요.")}</small>
      ) : (
        result && (
          <div className="lg-estimate">
            <Metric
              label="예상 퇴직금 (세전)"
              amount={result.gross}
              sub={t("재직 {0}일, 하루 평균임금 {1}, 적용액 {2}", [
                days,
                won(result.average),
                won(result.daily),
              ])}
            />
          </div>
        )
      )}
      <div className="lg-wrap">
        <Source id="eligible" />
        <Source id="severance" />
      </div>
    </div>
  );
}

function Withheld() {
  const { work, period } = useLedger();
  const [base, enter] = useState(0),
    [rate, set] = useState(330);
  const [job, choose] = useState("");
  const jobs = work.data?.jobs.filter((j) => j.kind === "job") ?? [];
  const site = job || jobs[0]?.id;
  const p = useMemo(
    () => (work.data && site ? payPeriod(work.data, monthRange(period.month), site) : undefined),
    [work.data, period.month, site],
  );
  const valid = base > 0 && Number.isInteger(base) && rate >= 0 && rate <= 10000;
  const r = valid ? withholding(base, rate) : undefined;
  return (
    <div className="wp-form">
      <div className="wp-pair">
        <CashField label="세전 금액" value={base} set={enter} zero />
        <Percent label="공제율" value={rate} set={set} />
      </div>
      <div className="lg-wrap">
        <button type="button" aria-pressed={rate === 330} onClick={() => set(330)}>
          {t("인적용역 사업소득")} 3.3%
        </button>
        <button type="button" aria-pressed={rate === 0} onClick={() => set(0)}>
          {t("공제 없음")}
        </button>
      </div>
      {site && (
        <div className="lg-wrap">
          <select aria-label={t("급여 근무지")} value={site} onChange={(e) => choose(e.target.value)}>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!p?.count || !!p.missing.length}
            onClick={() => p && enter(Math.max(0, p.total.gross))}
          >
            {period.month} {t("세전 급여 불러오기")}
          </button>
        </div>
      )}
      {r && (
        <div className="lg-estimate">
          <Metric label="공제 후" amount={r.net} sub={t("공제액") + " " + won(r.amount)} />
        </div>
      )}
      <small>{t("3.3%는 인적용역 사업소득에 적용합니다. 근로소득은 급여명세서를 확인하세요.")}</small>
      <div className="lg-wrap">
        <Source id="withhold" />
        <Jump label="아르바이트 도우미" tab="workPay" />
      </div>
    </div>
  );
}
function ValueAdded() {
  const [amount, set] = useState(0),
    [mode, choose] = useState<"in" | "out">("in");
  const r = vat(amount, mode === "in");
  return (
    <div className="wp-form">
      <Choices
        label="부가세 처리"
        value={mode}
        choose={choose}
        items={[
          ["in", "부가세 포함"],
          ["out", "부가세 별도"],
        ]}
      />
      <CashField label={mode === "in" ? "결제 금액" : "공급가액"} value={amount} set={set} zero />
      <dl className="wp-breakdown">
        <div>
          <dt>{t("공급가액")}</dt>
          <dd>{won(r.supply)}</dd>
        </div>
        <div>
          <dt>{t("부가세")} 10%</dt>
          <dd>{won(r.amount)}</dd>
        </div>
        <div className="wp-gross">
          <dt>{t("합계")}</dt>
          <dd>{won(r.total)}</dd>
        </div>
      </dl>
      <small>{t("일반과세 거래의 금액 분리용입니다.")}</small>
      <Source id="vat" />
    </div>
  );
}
function Education({ transfer }: { transfer: (n: number) => void }) {
  const [self, choose] = useState<"self" | "family">("self"),
    [annual, set] = useState(0);
  const amount = tuitionCredit(annual, self === "self");
  return (
    <div className="wp-form">
      <Choices
        label="교육비 대상"
        value={self}
        choose={choose}
        items={[
          ["self", "본인"],
          ["family", "기본공제 대상 대학생 1명"],
        ]}
      />
      <CashField label="연간 공제 대상 교육비" value={annual} set={set} zero />
      <div className="wp-inline">
        <Metric
          label="세액공제 예상액"
          amount={amount}
          sub={self === "self" ? t("본인 (15%)") : t("교육비 연 900만 원 한도 (15%)")}
        />
        <button type="button" disabled={!amount} onClick={() => transfer(amount)}>
          {t("소득세 계산에 적용")}
          <ArrowRight size={14} />
        </button>
      </div>
      <small>
        {t("교육비 납입증명서상 공제 대상액만 입력하세요. 부양가족의 대학원 교육비는 제외합니다.")}
      </small>
      <div className="lg-wrap">
        <Source id="salary" label="교육비 세액공제" />
        <Jump label="장학금" tab="awards" />
      </div>
    </div>
  );
}
const calculators = {
  income: "종합소득세",
  withholding: "원천징수",
  education: "교육비 공제",
  vat: "부가세",
  retirement: "퇴직금",
};
export function Taxes() {
  const { data, day, today, record } = useLedger();
  const [mode, show] = useState<keyof typeof calculators>("income");
  const [taxable, base] = useState(0),
    [credit, set] = useState(0),
    [paid, withheld] = useState(0);
  const r = simpleSettlement(taxable, credit, paid);
  const year = day.slice(0, 4);
  const amounts = useMemo(() => {
    const rows = entriesFor(data, { from: year + "-01-01", to: year + "-12-31" });
    const sum = (category: string) => rows.reduce((n, e) => n + (e.category === category ? e.amount : 0), 0);
    return { paid: sum("세금"), refund: sum("환급"), salary: sum("급여") };
  }, [data, year]);
  return (
    <>
      <Choices
        label="세금 계산"
        value={mode}
        choose={show}
        items={Object.entries(calculators) as [keyof typeof calculators, string][]}
      />
      <div className="lg-board">
        <Panel title={calculators[mode]} action={<ReceiptText size={18} />}>
          {mode === "income" ? (
            <div className="wp-form">
              <CashField label="종합소득 과세표준 (소득공제 후)" value={taxable} set={base} zero />
              <div className="wp-pair">
                <CashField label="국세 세액공제 및 감면액" value={credit} set={set} zero />
                <CashField label="기납부세액 (지방세 포함)" value={paid} set={withheld} zero />
              </div>
              <dl className="wp-breakdown">
                {r.rows.map((row) => (
                  <div key={row.rate}>
                    <dt>
                      {won(row.taxable)} × {row.rate}%
                    </dt>
                    <dd>{won(row.tax)}</dd>
                  </div>
                ))}
                <div>
                  <dt>{t("산출세액")}</dt>
                  <dd>{won(r.national)}</dd>
                </div>
                <div>
                  <dt>{t("공제 후 국세")}</dt>
                  <dd>{won(r.total - r.local)}</dd>
                </div>
                <div>
                  <dt>{t("개인지방소득세 추정")}</dt>
                  <dd>{won(r.local)}</dd>
                </div>
                <div className="wp-gross">
                  <dt>{t(r.delta < 0 ? "예상 환급액" : "추가 납부 예상액")}</dt>
                  <dd>{won(Math.abs(r.delta))}</dd>
                </div>
              </dl>
              <small>
                {t(
                  "2026년 말 기본세율 기준. 지방소득세는 공제 후 국세의 10%로 추정하며 별도 감면과 가산세는 제외합니다.",
                )}
              </small>
              <div className="wp-inline">
                <div className="lg-wrap">
                  <Source id="income" />
                  <Source id="filing" />
                </div>
                <button
                  type="button"
                  disabled={!r.delta}
                  onClick={() =>
                    record({
                      ...newEntry(today, r.delta < 0 ? "in" : "out"),
                      title: r.delta < 0 ? "종합소득세 환급" : "종합소득세 납부",
                      category: r.delta < 0 ? "환급" : "세금",
                      amount: Math.abs(r.delta),
                    })
                  }
                >
                  {t(r.delta < 0 ? "환급 기록" : "납부 기록")}
                </button>
              </div>
            </div>
          ) : mode === "vat" ? (
            <ValueAdded />
          ) : mode === "education" ? (
            <Education
              transfer={(n) => {
                set(n);
                show("income");
              }}
            />
          ) : mode === "retirement" ? (
            <Retirement />
          ) : (
            <Withheld />
          )}
        </Panel>
        <div className="lg-stack">
          <Panel title={year + "년 가계부"} action={<Jump label="거래 내역" tab="entries" />}>
            <dl className="wp-breakdown">
              <div>
                <dt>{t("급여 입금")}</dt>
                <dd>{won(amounts.salary)}</dd>
              </div>
              <div>
                <dt>{t("세금 지출")}</dt>
                <dd>{won(amounts.paid)}</dd>
              </div>
              <div>
                <dt>{t("환급 수입")}</dt>
                <dd>{won(amounts.refund)}</dd>
              </div>
            </dl>
            <small>{t("입금액과 과세표준이 달라 자동으로 채우지 않습니다.")}</small>
          </Panel>
          <Panel title="공제와 지원 제도" action={<Jump label="전체 보기" tab="support" />}>
            <Source id="eic" />
            <Source id="salary" label="연말정산 교육비" />
            <Source id="home" label="청약저축 소득공제" />
          </Panel>
        </div>
      </div>
    </>
  );
}
