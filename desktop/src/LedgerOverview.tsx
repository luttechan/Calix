import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpenCheck,
  BriefcaseBusiness,
  ChevronRight,
  PiggyBank,
  Plus,
  Wallet,
} from "lucide-react";
import { shiftMonth } from "./dates";
import { displayMonth } from "./dateEra";
import { t } from "./i18n";
import { PeriodSelect } from "./FinancePeriod";
import { newId, monthRange, payMonth, won } from "./workPay";
import {
  accountsAt,
  awardReceipts,
  categories,
  entriesFor,
  expense,
  income,
  remainingAward,
  totals,
  type Budget,
  type LedgerData,
} from "./ledgerData";
import { pendingPrincipal, productPayments } from "./ledgerMath";
import { BookDialog, CashField, Edit, Jump, Metric, NoRows, Panel, SelectField, useLedger } from "./LedgerUI";
import { EntryList } from "./LedgerEntries";
import { Upcoming } from "./LedgerUpcoming";

function BudgetDialog({ initial, close }: { initial: Budget; close: () => void }) {
  const { data } = useLedger();
  const exists = data.budgets.some((b) => b.id === initial.id);
  const [category, choose] = useState(initial.category);
  const same = data.budgets.find((b) => b.month === initial.month && b.category === category);
  const [amount, enter] = useState(initial.amount);
  const row = { ...(same ?? initial), category, amount };
  return (
    <BookDialog
      title={t("월 예산") + " / " + displayMonth(initial.month)}
      original={initial}
      current={row}
      close={close}
      save={amount === 0 && !!same ? "해제" : "저장"}
      valid={amount >= 0 && (!!same || amount > 0)}
      writes={[{ table: "budgets", record: row }]}
    >
      {exists ? (
        <b>{t(initial.category || "전체 지출")}</b>
      ) : (
        <SelectField
          label="예산 범위"
          items={Object.fromEntries([["", "전체 지출"], ...categories.out.map((c) => [c, c])])}
          value={category}
          set={(v) => {
            choose(v);
            enter(data.budgets.find((b) => b.month === initial.month && b.category === v)?.amount ?? 0);
          }}
        />
      )}
      <CashField label="한도" value={amount} set={enter} zero />
      {same && <small>{t("0원을 저장하면 해당 예산만 해제됩니다.")}</small>}
    </BookDialog>
  );
}
function Spending({ items, total, parts }: { items: Budget[]; total: number; parts: Map<string, number> }) {
  const { period, data, book } = useLedger();
  const [editor, edit] = useState<Budget>();
  const month = period.month;
  const add = () => edit({ id: newId(), month, category: "", amount: 0 });
  const prev = data.budgets.filter(
    (r) => r.month === shiftMonth(month, -1) && r.amount > 0 && !items.some((i) => i.category === r.category),
  );
  function carry() {
    return book.save({
      writes: prev.map((r) => ({
        table: "budgets",
        record: {
          ...r,
          month,
          id: data.budgets.find((b) => b.month === month && b.category === r.category)?.id ?? newId(),
        },
      })),
    });
  }
  return (
    <Panel
      title="월 예산"
      action={
        <button type="button" onClick={add}>
          <Plus size={15} />
          {t("예산 설정")}
        </button>
      }
    >
      {!items.length && <NoRows>{t("전체 지출 또는 항목별로 한도를 정할 수 있습니다.")}</NoRows>}
      {items.map((b) => {
        const used = b.category ? (parts.get(b.category) ?? 0) : total;
        const diff = b.amount - used,
          pct = Math.round((used / b.amount) * 100);
        return (
          <div key={b.id} className="lg-budget">
            <div className="wp-inline">
              <strong>{t(b.category || "전체 지출")}</strong>
              <span data-tone={diff < 0 ? "out" : "in"}>
                {won(Math.abs(diff))} {t(diff < 0 ? "초과" : "남음")}
              </span>
              <Edit title={t(b.category || "전체 지출") + " " + t("예산 수정")} click={() => edit(b)} />
            </div>
            <progress
              value={Math.min(used, b.amount)}
              max={b.amount}
              aria-label={t(b.category || "전체 지출")}
              data-exceeded={diff < 0}
            />
            <div className="wp-inline">
              <small>
                {won(used)} / {won(b.amount)}
              </small>
              <small>{pct}%</small>
            </div>
          </div>
        );
      })}
      {prev.length > 0 && (
        <button type="button" className="text-button" onClick={() => void carry()} disabled={book.busy}>
          {t("지난달 예산 가져오기")} / {prev.length}
        </button>
      )}
      {editor && <BudgetDialog initial={editor} close={() => edit(undefined)} />}
    </Panel>
  );
}
function Trend({ data, month }: { data: LedgerData; month: string }) {
  const { period } = useLedger();
  const rows = useMemo(() => {
    const buckets = new Map(
      Array.from({ length: 6 }, (_, i) => [shiftMonth(month, i - 5), { received: 0, spent: 0 }]),
    );
    for (const e of data.entries) {
      const r = buckets.get(e.day.slice(0, 7));
      if (r && !e.removed) {
        r.received += income(e);
        r.spent += expense(e);
      }
    }
    return Array.from(buckets.entries()).filter(([m]) => m >= "1900-01");
  }, [data.entries, month]);
  const max = Math.max(1, ...rows.flatMap(([, r]) => [r.received, r.spent]));
  return (
    <Panel
      title="6개월 흐름"
      action={
        <span className="lg-wrap">
          <small data-tone="in">● {t("수입")}</small>
          <small data-tone="out">● {t("지출")}</small>
        </span>
      }
    >
      <div className="lg-chart">
        {rows.map(([m, r]) => (
          <button
            key={m}
            type="button"
            onClick={() => period.move(m)}
            title={
              displayMonth(m) +
              " / " +
              t("수입") +
              " " +
              won(r.received) +
              " / " +
              t("지출") +
              " " +
              won(r.spent)
            }
          >
            <span>
              <i data-tone="in" style={{ height: (r.received * 100) / max + "%" }} />
              <i data-tone="out" style={{ height: (r.spent * 100) / max + "%" }} />
            </span>
            <small>
              {Number(m.slice(-2))}
              {t("월")}
            </small>
          </button>
        ))}
      </div>
    </Panel>
  );
}
export function Overview() {
  const { period, data, work, open, today } = useLedger();
  const month = period.month;
  const rows = useMemo(() => entriesFor(data, monthRange(month)), [data, month]);
  const s = useMemo(() => totals(rows), [rows]);
  const salary = useMemo(() => (work.data ? payMonth(work.data, month) : undefined), [work.data, month]);
  const items = data.budgets
    .filter((b) => b.amount && b.month === month)
    .sort((a, b) => Number(!!a.category) - Number(!!b.category));
  const wallets = [...accountsAt(data, today).values()].reduce((a, b) => a + b, 0);
  const payments = productPayments(data.entries);
  let savings = 0,
    outstanding = 0;
  for (const p of data.products) {
    const amount = pendingPrincipal(p, payments.get(p.id), today);
    if (p.kind === "loan") outstanding += amount;
    else savings += amount;
  }
  const incoming = useMemo(() => awardReceipts(data.entries), [data.entries]);
  const awaiting = data.awards
    .filter((a) => a.state === "won" && !a.archived && a.method === "cash")
    .reduce((n, a) => n + remainingAward(a, incoming.get(a.id)), 0);
  const parts = [...s.byCategory.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <div className="wp-top">
        <PeriodSelect period={period} monthly />
        <small>{t("거래일 기준 (원)")}</small>
      </div>
      <section className="glass lg-hero">
        <div className="lg-cashflow">
          <span>
            <Wallet size={17} />
            {t("월 수지")}
          </span>
          <strong>{won(s.net)}</strong>
          <div className="lg-wrap">
            <span data-tone="in">
              <ArrowDownLeft size={16} />
              {t("수입")} {won(s.received)}
            </span>
            <span data-tone="out">
              <ArrowUpRight size={16} />
              {t("지출")} {won(s.spent)}
            </span>
          </div>
        </div>
        <div className="lg-forecasts">
          <button type="button" className="lg-row" onClick={() => open("workPay")}>
            <span className="lg-icon">
              <BriefcaseBusiness size={17} />
            </span>
            <span className="lg-name">
              <strong>{t("월 근무 예상액")}</strong>
              <small>
                {salary?.count
                  ? t("근무 {0}회 (공제 후)", [salary.count])
                  : salary?.lines.length
                    ? t("이월 근무와 수당")
                    : t("아르바이트 도우미")}
              </small>
            </span>
            <b>
              {salary?.missing.length ? "—" : salary?.lines.length ? won(salary.total.net) : t("급여 계산")}
            </b>
            <ChevronRight size={15} />
          </button>
          <button type="button" className="lg-row" onClick={() => open("awards")}>
            <span className="lg-icon">
              <BookOpenCheck size={17} />
            </span>
            <span className="lg-name">
              <strong>{t("장학금")}</strong>
              <small>{t("전체 학기 입금 대기액")}</small>
            </span>
            <b>{awaiting ? won(awaiting) : t("신청 관리")}</b>
            <ChevronRight size={15} />
          </button>
        </div>
      </section>
      <div className="lg-board">
        <div className="lg-stack">
          <Panel title="최근 거래" action={<Jump label="거래 내역" tab="entries" />}>
            <EntryList rows={rows.slice(0, 5)} />
          </Panel>
          <Spending items={items} total={s.spent} parts={s.byCategory} />
          {parts.length > 0 && (
            <Panel title="지출 비중">
              {parts.map(([c, n], i) => (
                <div className="lg-spent" key={c}>
                  <span>{t(c)}</span>
                  <progress aria-label={t(c)} value={n} max={s.spent} data-color={i % 4} />
                  <small>{Math.round((n / s.spent) * 100)}%</small>
                  <b>{won(n)}</b>
                </div>
              ))}
            </Panel>
          )}
          <Trend data={data} month={month} />
        </div>
        <div className="lg-stack">
          <Upcoming />
          <Panel title="오늘의 자산" action={<Jump label="계좌와 카드" tab="accounts" />}>
            <Metric label="순자산" amount={wallets + savings - outstanding} />
            <dl className="wp-breakdown">
              <div>
                <dt>{t("지갑과 카드 순잔액")}</dt>
                <dd>{won(wallets)}</dd>
              </div>
              <div>
                <dt>
                  <Jump label="예적금 원금" tab="savings" />
                </dt>
                <dd>{won(savings)}</dd>
              </div>
              <div>
                <dt>
                  <Jump label="대출 잔액" tab="loans" />
                </dt>
                <dd>− {won(outstanding)}</dd>
              </div>
            </dl>
          </Panel>
          <button type="button" className="lg-row lg-more" onClick={() => open("support")}>
            <PiggyBank size={18} />
            {t("대학생과 청년 지원제도")}
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </>
  );
}
