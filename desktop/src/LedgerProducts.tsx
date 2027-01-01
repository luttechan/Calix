import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Landmark, PiggyBank, Plus } from "lucide-react";
import { t } from "./i18n";
import { formatDate } from "./plannerData";
import { newId, won } from "./workPay";
import { Choices, DateBox, NumberBox } from "./WorkPayTerms";
import { methods, newEntry, productKinds, type Entry, type Product, type ProductKind } from "./ledgerData";
import { afterMonths } from "./ledgerSchedule";
import {
  policyIssue,
  loanPlan,
  pendingPrincipal,
  productPayments,
  savingPlan,
  validProduct,
  type ScheduleRow,
} from "./ledgerMath";
import {
  AccountField,
  BookDialog,
  CalendarLink,
  CashField,
  Edit,
  Jump,
  Metric,
  NoRows,
  Panel,
  Percent,
  SelectField,
  Summary,
  Switch,
  TextField,
  useFormRow,
  useLedger,
} from "./LedgerUI";
import { Source } from "./LedgerSource";

function blank(kind: ProductKind, start: string): Product {
  const loan = kind === "loan";
  return {
    id: newId(),
    kind,
    name: "",
    amount: 0,
    start,
    rate: 0,
    months: 12,
    grace: 0,
    method: loan ? "even" : "simple",
    tax: loan ? 0 : 1540,
    support: 0,
    account: "",
    note: "",
    archived: false,
  };
}
type Result = ReturnType<typeof loanPlan> | ReturnType<typeof savingPlan>;
const pct = (rate: number) => Number((rate / 100).toFixed(2)) + "%";
function ProductSummary({ result }: { result: Result }) {
  const saving = "support" in result;
  return (
    <dl className="wp-breakdown">
      <div>
        <dt>{t("원금")}</dt>
        <dd>{won(result.principal)}</dd>
      </div>
      <div>
        <dt>{t(saving ? "세전 이자" : "총 이자")}</dt>
        <dd>{won(result.interest)}</dd>
      </div>
      {saving ? (
        <>
          <div>
            <dt>{t("이자 과세")}</dt>
            <dd>− {won(result.tax)}</dd>
          </div>
          {result.matchingInterest > 0 && (
            <div>
              <dt>{t("이자 중 기여금 이자")}</dt>
              <dd>{won(result.matchingInterest)}</dd>
            </div>
          )}
          <div>
            <dt>{t("지원금")}</dt>
            <dd>{won(result.support)}</dd>
          </div>
        </>
      ) : (
        <div>
          <dt>{t("첫 회차 납부액")}</dt>
          <dd>{won(result.rows[0].amount)}</dd>
        </div>
      )}
      <div className="wp-gross">
        <dt>{t(saving ? "예상 만기 수령액" : "총 상환 예정액")}</dt>
        <dd>{won(result.total)}</dd>
      </div>
    </dl>
  );
}
function ProductDialog({
  initial,
  close,
  select,
  locked,
}: {
  initial: Product;
  close: () => void;
  select: (id: string) => void;
  locked: boolean;
}) {
  const { data } = useLedger();
  const [r, set] = useFormRow(initial);
  const loan = r.kind === "loan";
  const valid = validProduct(r);
  const future = r.program === "future",
    busan = r.program === "busan";
  const plan = valid ? (loan ? loanPlan(r) : savingPlan(r)) : null;
  const existing = data.products.some((a) => a.id === r.id);
  const tooHeavy = r.months > 0 && r.amount > 0 && !valid;
  return (
    <BookDialog
      title={(loan ? "대출" : "예적금") + (existing ? " 수정" : " 추가")}
      original={initial}
      current={r}
      valid={valid && !!r.name.trim()}
      writes={[{ table: "products", record: { ...r, name: r.name.trim(), note: r.note.trim() } }]}
      wide
      close={close}
      after={() => select(r.id)}
      save={existing ? "저장" : "등록"}
    >
      <div className="wp-pair">
        <TextField
          label="상품명"
          value={r.name}
          set={(name) => set({ name })}
          focus
          placeholder={loan ? "등록금 대출, 전세자금" : "졸업 여행 적금"}
        />
        <AccountField
          label={loan ? "상환 계좌" : "거래 계좌"}
          value={r.account}
          set={(account) => set({ account })}
        />
      </div>
      {locked ? (
        <small>{t("연결된 거래가 있어 계약 조건을 바꿀 수 없습니다.")}</small>
      ) : (
        <div className="wp-pair">
          {!loan && !r.program && (
            <SelectField
              label="상품 종류"
              items={{ saving: "매월 적금", deposit: "일시 예금" }}
              value={r.kind as "saving" | "deposit"}
              set={(kind) => set({ kind, support: 0 })}
            />
          )}
          <DateBox
            label={loan ? "대출 실행일" : "가입일"}
            day={r.start}
            onChange={(start) => set({ start })}
          />
          {busan ? (
            <div className="wp-field">
              <span>{t("월 납입액")}</span>
              <strong className="wp-fixed">{won(r.amount)}</strong>
            </div>
          ) : (
            <CashField
              label={loan ? "대출 원금" : r.kind === "saving" ? "월 납입액" : "예치금"}
              value={r.amount}
              set={(amount) => set({ amount })}
            />
          )}
          <Percent label="연이율" value={r.rate} set={(rate) => set({ rate })} />
          {future ? (
            <div className="wp-field">
              <span>{t("가입 기간")}</span>
              <strong className="wp-fixed">{t("36개월")}</strong>
            </div>
          ) : busan ? (
            <SelectField
              label="가입 기간"
              value={String(r.months)}
              items={{ "24": "24개월", "36": "36개월" }}
              set={(months) => set({ months: Number(months) })}
            />
          ) : (
            <NumberBox
              label={loan ? "전체 기간 (거치 포함)" : "가입 기간"}
              value={r.months}
              onChange={(months) => set({ months })}
              unit="개월"
              min={1}
              max={600}
            />
          )}
          {loan ? (
            <>
              <SelectField
                label="상환 방식"
                items={{ even: methods.even, flat: methods.flat, bullet: methods.bullet }}
                value={r.method as "even" | "flat" | "bullet"}
                set={(method) => set({ method, ...(method === "bullet" ? { grace: 0 } : {}) })}
              />
              {r.method !== "bullet" && (
                <NumberBox
                  label="거치 기간"
                  unit="개월"
                  value={r.grace}
                  optional
                  placeholder="0"
                  onChange={(grace) => set({ grace })}
                  max={r.months > 0 ? r.months - 1 : 0}
                />
              )}
            </>
          ) : future ? (
            <SelectField
              label="기여금 유형"
              value={String(r.support)}
              items={{ "0": "비과세만", "600": "일반형 6%", "1200": "우대형 12%" }}
              set={(v) => set({ support: Number(v) })}
            />
          ) : (
            <>
              <SelectField
                label="이자 계산"
                value={r.method as "simple" | "compound"}
                items={{ simple: methods.simple, compound: methods.compound }}
                set={(method) => set({ method })}
              />
              <Percent label="이자 과세율" value={r.tax} set={(tax) => set({ tax })} />
              {!busan && (
                <Percent label="납입액 대비 지원율" value={r.support} set={(support) => set({ support })} />
              )}{" "}
            </>
          )}
        </div>
      )}
      {tooHeavy && (
        <small className="wp-warn" role="alert">
          {t(
            policyIssue(r) ||
              (r.grace >= r.months
                ? "거치 기간은 전체 기간보다 짧아야 합니다."
                : "기간, 금리, 원 단위 금액 범위를 확인하세요."),
          )}
        </small>
      )}
      {future && (
        <small>
          {t(
            "2026년 공고 기준, 월 최대 50만 원. 매달 같은 금액을 납입하고 기여금은 한 달 뒤에 들어온다고 가정합니다. 기여금 이자는 연 5%로 계산합니다.",
          )}
        </small>
      )}
      {!loan && !locked && !future && (
        <div className="lg-wrap">
          <button type="button" onClick={() => set({ tax: 1540 })}>
            {t("일반과세")} 15.4%
          </button>
          <button type="button" onClick={() => set({ tax: 0 })}>
            {t("비과세")}
          </button>
          {r.support > 0 && <small>{t("지원금의 추가 이자는 제외합니다.")}</small>}
        </div>
      )}
      {plan && (
        <div className="lg-estimate">
          <ProductSummary result={plan} />
          <small>
            {t("만기")} / {formatDate(plan.end, "long")} / {t("월 단위 추정")}
          </small>
        </div>
      )}
      <TextField note label="메모" value={r.note} set={(note) => set({ note })} />
      {existing && (
        <Switch on={r.archived} toggle={(archived) => set({ archived })}>
          {t("일정 숨기기 (잔액 유지)")}
        </Switch>
      )}
    </BookDialog>
  );
}

type Payments = Map<string, Entry>;
function Contract({ p, payments, edit }: { p: Product; payments?: Payments; edit: () => void }) {
  const { day, record, today } = useLedger();
  const loan = p.kind === "loan";
  const plan = useMemo(() => (loan ? loanPlan(p) : savingPlan(p)), [loan, p]);
  const [page, move] = useState(() => {
    const i = plan.rows.findIndex((r) => r.day === day);
    const pending = plan.rows.findIndex((r) => r.amount && !payments?.has(String(r.index)));
    return Math.floor(Math.max(0, i < 0 ? pending : i) / 12);
  });
  const pages = Math.ceil(plan.rows.length / 12);
  const offset = Math.min(pages - 1, page) * 12;
  const deposited = plan.rows.filter((r) => payments?.has(String(r.index))).length;
  const balance = pendingPrincipal(p, payments, today);
  const maturity = payments?.get("maturity");
  const draw = payments?.get("draw");
  function post(stamp: string, r?: ScheduleRow) {
    const existing = payments?.get(stamp);
    if (existing) {
      record(existing);
      return;
    }
    const kind = r ? (loan ? "repay" : "save") : loan ? "draw" : "redeem";
    const principal = r?.principal ?? plan.principal;
    const amount = r?.amount ?? (loan ? principal : plan.total);
    const title = p.name + " " + (r ? r.index + 1 + t("회차") : loan ? t("대출금 입금") : t("만기 수령"));
    record({
      ...newEntry(r?.day ?? (loan ? p.start : plan.end), kind),
      title: title.slice(0, 60),
      amount,
      principal,
      origin: "product",
      stamp,
      ref: p.id,
      account: p.account,
      category: r ? (loan ? "대출이자" : "저축") : loan ? "대출금" : "이자 및 지원금",
    });
  }
  return (
    <Panel title={p.name} action={<Edit title={t("계약 수정")} click={edit} />}>
      <div className="lg-wrap">
        <span className="lg-tag">
          {t(productKinds[p.kind])} / {t(methods[p.method])}
        </span>
        <span className="lg-tag">
          {t("연")} {pct(p.rate)} / {p.months}
          {t("개월")}
          {p.grace ? " / " + t("거치 {0}개월", [p.grace]) : ""}
        </span>
        {!loan && (
          <span className="lg-tag">
            {t("과세")} {pct(p.tax)} / {t("지원")} {pct(p.support)}
          </span>
        )}
      </div>
      <div className="wp-inline">
        <Metric label={loan ? "남은 원금" : "납입 잔액"} amount={balance} sub={formatDate(today, "long")} />
        <span className="lg-name">
          <small>{t("만기일")}</small>
          <CalendarLink day={plan.end} />
        </span>
        <button
          type="button"
          disabled={!loan && !maturity && deposited < plan.rows.length}
          onClick={() => post(loan ? "draw" : "maturity")}
        >
          {(loan ? draw : maturity) ? <Check size={14} /> : <Plus size={14} />}
          {t(loan ? "대출금 입금" : "만기 수령")}
        </button>
      </div>
      <ProductSummary result={plan} />
      {p.program === "future" && <small>{t("기여금은 다음 달 입금, 기본금리 연 5% 가정")}</small>}
      {p.note && <small className="lg-note">{p.note}</small>}
      <div className="lg-divider wp-inline">
        <h3>{t(loan ? "회차별 상환" : "납입 일정")}</h3>
        {pages > 1 && (
          <div className="lg-wrap">
            <button
              type="button"
              className="icon-button"
              aria-label={t("이전 회차")}
              disabled={!offset}
              onClick={() => move(offset / 12 - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <small>
              {offset / 12 + 1} / {pages}
            </small>
            <button
              type="button"
              className="icon-button"
              aria-label={t("다음 회차")}
              disabled={page + 1 >= pages}
              onClick={() => move(offset / 12 + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="lg-schedule" data-loan={loan} role="table" aria-label={t("납부 예정표")}>
        <div className="lg-installment" role="row">
          <small role="columnheader">{t("예정일")}</small>
          <small role="columnheader">{t(loan ? "원금" : "납입액")}</small>
          <small role="columnheader">{t(loan ? "이자" : "예상 이자")}</small>
          {loan && <small role="columnheader">{t("납부액")}</small>}
          <small role="columnheader">{t(loan ? "잔금" : "누적액")}</small>
          <small role="columnheader">{t("거래")}</small>
        </div>
        {plan.rows.slice(offset, offset + 12).map((r) => {
          const stamp = String(r.index);
          const posted = payments?.get(stamp);
          return (
            <div key={stamp} role="row" className="lg-installment" data-selected={r.day === day}>
              <span role="cell">
                <CalendarLink day={r.day} label={r.day} />
              </span>
              <span role="cell">{won(r.principal)}</span>
              <span role="cell">{won(r.interest)}</span>
              {loan && (
                <span role="cell">
                  <b>{won(r.amount)}</b>
                </span>
              )}
              <span role="cell">{won(r.balance)}</span>
              <span role="cell">
                {r.amount > 0 ? (
                  <button
                    type="button"
                    disabled={p.archived && !posted}
                    aria-pressed={!!posted}
                    aria-label={t("{0}회차", [r.index + 1]) + " " + t(posted ? "내역" : "기록")}
                    onClick={() => post(stamp, r)}
                  >
                    {posted ? <Check size={14} /> : t("기록")}
                  </button>
                ) : (
                  "—"
                )}
              </span>
            </div>
          );
        })}
      </div>
      <small>
        {t(
          loan
            ? "지출에는 이자만 포함됩니다. 상환액은 고정금리로 매월 계산합니다."
            : "만기 수령은 마지막 납입을 기록한 뒤에 등록하세요. 이자는 세전 예상액입니다.",
        )}
      </small>
    </Panel>
  );
}
export function Products({ loan }: { loan: boolean }) {
  const { data, day, today } = useLedger();
  const [selected, select] = useState("");
  const [archived, show] = useState(false);
  const [editor, edit] = useState<Product>();
  const payments = useMemo(() => productPayments(data.entries), [data.entries]);
  const group = data.products.filter((p) => loan === (p.kind === "loan"));
  const rows = group.filter((p) => archived || !p.archived);
  const balance = group.reduce((sum, p) => sum + pendingPrincipal(p, payments.get(p.id), today), 0);
  const current =
    rows.find((p) => p.id === selected) ??
    rows.find((p) => {
      const n =
        (Number(day.slice(0, 4)) - Number(p.start.slice(0, 4))) * 12 +
        Number(day.slice(5, 7)) -
        Number(p.start.slice(5, 7));
      return n >= 0 && n <= p.months && afterMonths(p.start, n) === day;
    }) ??
    rows[0];
  function add(kind: ProductKind, preset: Partial<Product> = {}) {
    edit({ ...blank(kind, day), ...preset });
  }
  function future(support: number) {
    add("saving", {
      name: "청년미래적금",
      program: "future",
      tax: 0,
      support,
      rate: 500,
      amount: 500000,
      months: 36,
    });
  }
  return (
    <>
      <div className="wp-top">
        <div className="lg-wrap">
          <Metric label={loan ? "대출 잔액" : "예치 및 납입 잔액"} amount={balance} />
          <small>
            {formatDate(today, "long")} {t("기준")}
          </small>
        </div>
        <div className="lg-wrap">
          <button type="button" className="primary" onClick={() => add(loan ? "loan" : "saving")}>
            <Plus size={15} />
            {t(loan ? "대출 추가" : "예적금 추가")}
          </button>
        </div>
      </div>
      <div className="lg-board lg-products">
        <div className="lg-stack">
          <Panel
            title={loan ? "대출 목록" : "예금과 적금"}
            action={
              group.some((p) => p.archived) && (
                <Switch on={archived} toggle={show}>
                  {t("보관 포함")}
                </Switch>
              )
            }
          >
            {rows.map((p) => (
              <button
                type="button"
                className="lg-row"
                key={p.id}
                aria-pressed={p === current}
                onClick={() => select(p.id)}
              >
                <span className="lg-icon">{loan ? <Landmark size={17} /> : <PiggyBank size={17} />}</span>
                <span className="lg-name">
                  <strong>{p.name}</strong>
                  <small>
                    {t(methods[p.method])} / {pct(p.rate)} / {p.months}
                    {t("개월")}
                    {p.archived ? " / " + t("보관") : ""}
                  </small>
                </span>
                <b>{won(pendingPrincipal(p, payments.get(p.id), today))}</b>
              </button>
            ))}
            {!rows.length && (
              <NoRows>{t(group.length ? "모두 보관 중" : loan ? "등록한 대출이 없습니다." : "등록한 예적금이 없습니다.")}</NoRows>
            )}
          </Panel>
          {loan ? (
            <Panel title="학자금대출" action={<Jump label="장학금" tab="awards" />}>
              <strong>{t("2026년 2학기 일반 상환")}</strong>
              <div className="wp-inline">
                <button
                  type="button"
                  onClick={() => add("loan", { name: "일반 상환 학자금대출", rate: 170, method: "flat" })}
                >
                  {t("연 1.7%로 계산")}
                </button>
                <Source id="tuition" />
              </div>
              <small>{t("취업 후 상환은 소득에 따라 납부 시기가 달라집니다.")}</small>
              <Source id="incomeLoan" />
            </Panel>
          ) : (
            <Panel title="청년미래적금" action={<Source id="future" />}>
              <small>
                {t("3년 만기, 월 최대 50만 원. 2026년 공고에 따라 유형별 기여금과 비과세를 적용한 예상액입니다.")}
              </small>
              <div className="lg-wrap">
                <button type="button" onClick={() => future(0)}>
                  {t("비과세만")}
                </button>
                <button type="button" onClick={() => future(600)}>
                  {t("일반형")} 6%
                </button>
                <button type="button" onClick={() => future(1200)}>
                  {t("우대형")} 12%
                </button>
              </div>
            </Panel>
          )}
          {!loan && (
            <Panel title="부산청년 기쁨두배통장" action={<Source id="busan" />}>
              <small>
                {t(
                  "월 10만 원 저축 시 요건에 따라 같은 금액 지원 (2026년 공고). 약정 이율과 이자 과세율은 직접 입력합니다.",
                )}
              </small>
              <div className="lg-wrap">
                {[24, 36].map((months) => (
                  <button
                    type="button"
                    key={months}
                    onClick={() =>
                      add("saving", {
                        name: "부산청년 기쁨두배통장",
                        program: "busan",
                        amount: 100000,
                        support: 10000,
                        months,
                      })
                    }
                  >
                    {months}
                    {t("개월")}
                  </button>
                ))}
              </div>
            </Panel>
          )}
          <Panel
            title={loan ? "대학생 금융 지원" : "저축 지원"}
            action={<Jump label="지원제도" tab="support" />}
          >
            {loan ? (
              <>
                <Source id="youthLoan" label="햇살론유스" />
                <Source id="loanAid" label="부산시 학자금대출 이자 지원" />
              </>
            ) : (
              <>
                <small>
                  {t(
                    "예금보호 대상 상품은 같은 금융회사 내 1인당 원금과 소정 이자를 합쳐 1억 원까지 보호됩니다.",
                  )}
                </small>
                <Source id="protection" />
              </>
            )}
          </Panel>
        </div>
        {current ? (
          <Contract
            key={current.id + current.start + current.months}
            p={current}
            payments={payments.get(current.id)}
            edit={() => edit(current)}
          />
        ) : (
          <Panel title={loan ? "상환 방식 비교" : "만기 예상액"}>
            {loan ? (
              <LoanComparison add={(p) => add("loan", p)} />
            ) : (
              <SavingsComparison add={(p) => add("saving", p)} />
            )}
          </Panel>
        )}
      </div>
      {current && (
        <details className="glass lg-details">
          <summary>{t(loan ? "상환 방식 비교" : "단리 또는 월복리 비교")}</summary>
          {loan ? (
            <LoanComparison add={(p) => add("loan", p)} />
          ) : (
            <SavingsComparison add={(p) => add("saving", p)} />
          )}
        </details>
      )}
      {editor && (
        <ProductDialog
          initial={editor}
          locked={!!payments.get(editor.id)?.size}
          close={() => edit(undefined)}
          select={select}
        />
      )}
    </>
  );
}

function LoanComparison({ add }: { add: (p: Product) => void }) {
  const { day } = useLedger();
  const [p, set] = useFormRow({ ...blank("loan", day), amount: 3000000, rate: 350 });
  return (
    <div className="wp-form">
      <div className="wp-three">
        <CashField label="비교 원금" value={p.amount} set={(amount) => set({ amount })} />
        <Percent label="비교 연이율" value={p.rate} set={(rate) => set({ rate })} />
        <NumberBox
          label="비교 기간"
          value={p.months}
          min={1}
          max={600}
          unit="개월"
          onChange={(months) => set({ months })}
        />
      </div>
      {validProduct(p) &&
        (["even", "flat", "bullet"] as const).map((method) => {
          const r = loanPlan({ ...p, method });
          return (
            <button type="button" key={method} className="lg-row lg-compare" aria-haspopup="dialog" onClick={() => add({ ...p, method })}>
              <span className="lg-name">
                <strong>{t(methods[method])}</strong>
                <small>
                  {t("첫 달")} {won(r.rows[0].amount)} / {t("만기 월")} {won(r.rows.at(-1)!.amount)}
                </small>
              </span>
              <span className="lg-name lg-end">
                <small>{t("총 이자")}</small>
                <strong>{won(r.interest)}</strong>
              </span>
              <span className="lg-add"><Plus size={15} aria-hidden />{t("추가")}</span>
            </button>
          );
        })}
    </div>
  );
}
function SavingsComparison({ add }: { add: (p: Product) => void }) {
  const { day } = useLedger();
  const [p, set] = useFormRow({ ...blank("saving", day), amount: 200000, rate: 350 });
  return (
    <div className="wp-form">
      <Choices
        label="비교 상품"
        value={p.kind as "deposit" | "saving"}
        items={[
          ["saving", "월 적금"],
          ["deposit", "정기예금"],
        ]}
        choose={(kind) => set({ kind })}
      />
      <div className="wp-pair">
        <CashField
          label={p.kind === "saving" ? "월 납입액" : "예치금"}
          value={p.amount}
          set={(amount) => set({ amount })}
        />
        <NumberBox
          label="기간"
          value={p.months}
          min={1}
          max={600}
          unit="개월"
          onChange={(months) => set({ months })}
        />
        <Percent label="연이율" value={p.rate} set={(rate) => set({ rate })} />
        <Percent label="이자 과세율" value={p.tax} set={(tax) => set({ tax })} />
      </div>
      {(["simple", "compound"] as const)
        .filter((method) => validProduct({ ...p, method }))
        .map((method) => {
          const r = savingPlan({ ...p, method });
          return (
            <button type="button" key={method} className="lg-row lg-compare" aria-haspopup="dialog" onClick={() => add({ ...p, method })}>
              <span className="lg-name">
                <strong>{t(methods[method])}</strong>
                <small>
                  {t("세후 이자")} {won(r.interest - r.tax)}
                </small>
              </span>
              <span className="lg-name lg-end">
                <small>{t("만기 수령액")}</small>
                <strong>{won(r.total)}</strong>
              </span>
              <span className="lg-add"><Plus size={15} aria-hidden />{t("추가")}</span>
            </button>
          );
        })}
    </div>
  );
}
