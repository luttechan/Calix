import { useMemo, useState } from "react";
import { CalendarDays, ChevronRight } from "lucide-react";
import { t } from "./i18n";
import { addDays, formatDate } from "./plannerData";
import { newEntry } from "./ledgerData";
import { monthRange, won } from "./workPay";
import { scheduleItems, scheduleRecords, type Due } from "./ledgerSchedule";
import { NoRows, Panel, useLedger } from "./LedgerUI";
import type { LedgerTab } from "./ledgerMenu";

export function Upcoming({ only }: { only?: LedgerTab }) {
  const { data, day, today, open, record, calendar } = useLedger();
  const [limit, show] = useState(5);
  const month = day.slice(0, 7);
  const live = !only && month === today.slice(0, 7);
  const items = useMemo(() => {
    const range = monthRange(month);
    const end = addDays(today, 30);
    if (live && end > range.to) range.to = end;
    const rows = scheduleItems(scheduleRecords(data), range).filter((item) => !only || item.tab === only);
    return rows.sort((a, b) => Number(a.day < today) - Number(b.day < today) || a.day.localeCompare(b.day));
  }, [data, month, only, today, live]);
  function describe(r: Due) {
    if (r.tab === "entries") return data.plans.find((p) => p.id === r.ref)?.name;
    if (r.tab === "awards") return data.awards.find((a) => a.id === r.ref)?.name;
    if (r.tab === "accounts") return data.accounts.find((a) => a.id === r.ref)?.name;
    return data.products.find((p) => p.id === r.ref)?.name;
  }
  function visit(r: Due) {
    const plan = r.tab === "entries" && data.plans.find((p) => p.id === r.ref);
    if (plan)
      record({
        ...newEntry(r.day, plan.kind),
        origin: "rule",
        ref: r.ref,
        category: plan.category,
        stamp: r.day,
        title: plan.name,
        amount: plan.amount,
        account: plan.account,
      });
    else open(r.tab, r.day, r.tab === "awards" ? r.ref : undefined);
  }
  return (
    <Panel
      title={t(live ? "앞으로 30일 일정" : "예정 내역")}
      action={
        <button type="button" className="text-button" onClick={() => calendar(day)}>
          <CalendarDays size={14} />
          {t("달력")}
        </button>
      }
    >
      {!items.length && <NoRows>{t("예정 내역이 없습니다.")}</NoRows>}
      {items.slice(0, limit).map((r) => {
        const plan = r.tab === "entries" && data.plans.find((p) => p.id === r.ref);
        return (
          <button className="lg-row" key={r.ref + r.day + r.title} type="button" onClick={() => visit(r)}>
            <b className="lg-month-day" data-tone={r.day < today ? "out" : undefined}>
              {formatDate(r.day, "small")}
            </b>
            <span className="lg-name">
              <strong>{describe(r)}</strong>
              <small>
                {t(r.title)} {plan && " / " + won(plan.amount)}
              </small>
            </span>
            {plan ? <span className="lg-tag">{t("기록")}</span> : <ChevronRight size={15} />}
          </button>
        );
      })}
      {items.length > limit && (
        <button type="button" className="text-button" onClick={() => show(limit + 10)}>
          {t("더 보기")} ({items.length - limit})
        </button>
      )}
    </Panel>
  );
}
