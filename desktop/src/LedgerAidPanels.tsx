import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { t } from "./i18n";
import { displayMonth, displayYear } from "./dateEra";
import {
  academicCheck,
  academicOptions,
  academicResults,
  distributeHousing,
  exemptions,
  housingRows,
  scholarshipHistory,
  standardLimits,
  studyHours,
  type GradeInput,
} from "./ledgerAid";
import { studyWindow, type AidBand } from "./ledgerData";
import { formatDate } from "./plannerData";
import { shiftMonth } from "./dates";
import { CashField, Metric, Panel, SelectField, Switch, useLedger } from "./LedgerUI";
import { DateBox, NumberBox } from "./WorkPayTerms";
import { Source } from "./LedgerSource";
import { formatMinutes, won } from "./workPay";

export function AcademicCheck({ band }: { band: AidBand }) {
  const [status, select] = useState<GradeInput["status"]>("regular");
  const [exemption, change] = useState<GradeInput["exemption"]>("none");
  const [score, setScore] = useState(NaN);
  const [credits, setCredits] = useState(NaN);
  const [warnings, setWarnings] = useState("unknown");
  const result = academicCheck({
    status,
    exemption,
    credits,
    score,
    band,
    warnings: warnings === "2" ? 2 : 0,
  });
  const test = status !== "first" && exemption !== "both";
  return (
    <details className="lg-details lg-academic">
      <summary>{t("Ⅰ유형 성적 기준 확인")}</summary>
      <div className="wp-form">
        <div className="wp-pair">
          <SelectField label="학적" items={academicOptions} value={status} set={select} />
          {status !== "first" && (
            <SelectField label="성적 기준 예외" value={exemption} items={exemptions} set={change} />
          )}
          {test && status === "regular" && (
            <NumberBox
              label="직전 학기 이수학점"
              value={credits}
              min={0}
              max={100}
              step={0.1}
              onChange={setCredits}
              unit="학점"
            />
          )}
          {test && exemption !== "grade" && (
            <NumberBox
              label="대학 산출 백분위"
              value={score}
              min={0}
              max={100}
              step={0.01}
              onChange={setScore}
              unit="점"
            />
          )}
          {(result === "warning" || result === "warningLimit") && (
            <SelectField
              label="C학점 경고제 사용 횟수"
              value={warnings}
              items={{ unknown: "모름", "0": "0회", "1": "1회", "2": "2회" }}
              set={setWarnings}
            />
          )}
        </div>
        <b
          role="status"
          data-tone={
            result === "meets" ? "in" : result === "incomplete" || result === "exempt" ? undefined : "warn"
          }
        >
          {t(academicResults[result])}
        </b>
        <small>
          {t(
            "직전 학기 성적만 비교합니다. 수혜 횟수와 중복지원 등은 재단 심사 대상입니다. 입력값은 저장하지 않습니다.",
          )}
        </small>
        <Source id="academic" />
      </div>
    </details>
  );
}

export function HousingAid({ term, create }: { term: string; create: (amount: number) => void }) {
  const { data } = useLedger();
  const [seasonal, change] = useState(false);
  const [amounts, edit] = useState<Record<string, number>>({});
  const [bill, charge] = useState(0);
  const rows = useMemo(() => housingRows(data, term, seasonal, amounts), [data, term, seasonal, amounts]);
  const active = rows.filter((r) => r.enabled);
  const shared = distributeHousing(
    bill,
    active.map((r) => r.month),
  );
  const sum = rows.reduce((n, r) => n + r.amount, 0);
  return (
    <Panel title="주거안정장학금" action={<Source id="residence" />}>
      <small>{t("선발 시 월 최대 20만 원 (인정 주거비 이내)")}</small>
      <details className="lg-details lg-housing">
        <summary>{t("월별 지원 예상액")}</summary>
        <div className="wp-form">
          <Switch on={seasonal} toggle={change}>
            {t("계절학기 수강 (방학 포함)")}
          </Switch>
          <div className="lg-bill">
            <CashField label="기숙사비 등 일괄 납부액" value={bill} set={charge} zero />
            <button
              type="button"
              disabled={!Object.keys(shared).length}
              onClick={() => edit((values) => ({ ...values, ...shared }))}
            >
              {t("{0}개월로 나누기", [active.length])}
            </button>
          </div>
          {bill > 0 && active.some((r) => r.cost > 0) && (
            <small>{t("나누면 아래 월별 인정액이 바뀝니다.")}</small>
          )}
          <div className="wp-pair">
            {active.map((r) => (
              <CashField
                label={displayMonth(r.month) + " " + t("인정액")}
                key={r.month}
                value={r.cost}
                set={(v) => edit((old) => ({ ...old, [r.month]: v }))}
                zero
              />
            ))}
          </div>
          {rows.some((r) => r.enabled && r.total > 0) && (
            <button
              type="button"
              onClick={() =>
                edit((old) => ({
                  ...old,
                  ...Object.fromEntries(
                    rows
                      .filter((r) => r.enabled && r.total > 0 && !(r.month in old))
                      .map((r) => [r.month, r.total]),
                  ),
                }))
              }
            >
              {t("빈칸에 가계부 주거비 불러오기")}
            </button>
          )}
          <div className="wp-inline">
            <Metric label="학기 예상액" amount={sum} />
            <button type="button" disabled={!sum} onClick={() => create(sum)}>
              {t("장학금 내역 작성")}
            </button>
          </div>
          <small>
            {t("지출일 기준으로 불러옵니다. 지원 대상이 아닌 지출과 방학 중 미수강 월은 제외하세요.")}
          </small>
        </div>
      </details>
    </Panel>
  );
}

export function StudyLimitCheck({ term }: { term: string }) {
  const { work } = useLedger();
  const { from, to } = studyWindow(term);
  const [vacation, setVacation] = useState(() => shiftMonth(from.slice(0, 7), 4) + "-01");
  const [monthly, setMonth] = useState("80");
  const [total, setTotal] = useState("640");
  const report = useMemo(
    () =>
      work.data
        ? studyHours(work.data, term, vacation, {
            ...standardLimits,
            month: Number(monthly),
            term: Number(total),
          })
        : undefined,
    [term, work.data, vacation, monthly, total],
  );
  if (!report?.minutes) return null;
  return (
    <details className="lg-details lg-work-check">
      <summary>
        {t("국가근로 시간 점검")} /{" "}
        <span data-tone={report.over.length ? "warn" : "in"}>
          {report.over.length
            ? t("초과 {0}건", [report.over.length])
            : t("학기 잔여 {0}", [formatMinutes(report.remaining)])}
        </span>
      </summary>
      <div className="wp-form">
        <small>{t("2026년 재단 기준. 모든 근무지의 완료 시간과 예정 시간을 합산합니다.")}</small>
        <DateBox label="방학 시작일" day={vacation} max={to} onChange={setVacation} />
        {vacation < from && <small className="wp-warn">{t("방학 시작일이 학기 시작 전입니다.")}</small>}
        <div className="wp-pair">
          <SelectField
            label="학기 중 월 한도"
            value={monthly}
            set={setMonth}
            items={{ "80": "80시간", "160": "160시간 (예외)" }}
          />
          <SelectField
            label="학기 한도"
            value={total}
            set={setTotal}
            items={{ "640": "640시간", "800": "800시간 (예외)" }}
          />
        </div>
        <small>{t("하루 8시간, 방학 중에는 주 40시간 한도입니다. 방학 시작일부터 월요일~일요일 단위로 계산합니다.")}</small>
        <div className="wp-inline">
          <span>
            {t("완료")} {formatMinutes(report.completed)}
          </span>
          <span>
            {t("예정")} {formatMinutes(report.minutes - report.completed)}
          </span>
        </div>
        {report.over.length > 0 && (
          <ul className="lg-limits">
            {report.over.map((r) => (
              <li className="wp-inline" key={r.kind + r.key}>
                <span>
                  {r.kind === "term"
                    ? t("학기 전체")
                    : r.kind === "month"
                      ? displayMonth(r.key)
                      : formatDate(r.key, "small") + (r.kind === "week" ? " " + t("시작 주") : "")}
                </span>
                <b data-tone="warn">
                  {formatMinutes(r.extra)} {t("초과")}
                </b>
              </li>
            ))}
          </ul>
        )}
        <small>{t("대학별 인정 한도와 예외는 별도입니다. 초과한 시간도 예상액에 포함합니다.")}</small>
      </div>
    </details>
  );
}

export function AwardHistory({ choose }: { choose: (term: string) => void }) {
  const { data } = useLedger();
  const rows = useMemo(() => scholarshipHistory(data), [data]);
  if (!rows.length) return null;
  const sum = rows.reduce((n, r) => n + r.tuition + r.living, 0);
  const paid = rows.reduce((n, r) => n + r.received, 0);
  const pending = rows.reduce((n, r) => n + r.pending, 0);
  return (
    <Panel title="전체 학기" action={<small>{t("근로장학 별도")}</small>}>
      <dl className="wp-breakdown">
        <div>
          <dt>{t("선발 누계")}</dt>
          <dd>{won(sum)}</dd>
        </div>
        <div>
          <dt>{t("그중 계좌 지급 완료")}</dt>
          <dd>{won(paid)}</dd>
        </div>
        <div>
          <dt>{t("지급 또는 감면 대기")}</dt>
          <dd>{won(pending)}</dd>
        </div>
      </dl>
      {rows.map((row) => (
        <button type="button" className="lg-row" key={row.term} onClick={() => choose(row.term)}>
          <span className="lg-name">
            <strong>
              {displayYear(row.term.slice(0, 4))} {row.term.slice(-1)}
              {t("학기")} / {row.count}
              {t("건")}
            </strong>
            <small>
              {t("등록금")} {won(row.tuition)} / {t("생활비")} {won(row.living)}
            </small>
          </span>
          <b>{won(row.tuition + row.living)}</b>
          <ChevronRight size={15} />
        </button>
      ))}
    </Panel>
  );
}
