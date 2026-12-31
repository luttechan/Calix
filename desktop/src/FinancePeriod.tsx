import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentDateEra, displayMonth, displayYear } from "./dateEra";
import { monthName, shiftMonth } from "./dates";
import { t, useLanguage } from "./i18n";
import { Choices, DateBox } from "./WorkPayTerms";
import { firstDay, lastDay, monthRange, type Range } from "./workPay";

const years = Array.from({ length: 301 }, (_, i) => String(1900 + i));
export function usePeriod(today: string, day: string, select: (value: string) => void) {
  const [mode, change] = useState<"month" | "all" | "range">("month");
  const [custom, choose] = useState<Range>(() => monthRange(day.slice(0, 7)));
  const month = day.slice(0, 7);
  const range = useMemo(
    () => (mode === "all" ? undefined : mode === "range" ? custom : monthRange(month)),
    [mode, custom, month],
  );
  function move(value: string) {
    select(value === today.slice(0, 7) ? today : value + "-01");
    change("month");
  }
  return { day, today, range, custom, choose, mode, change, month, move };
}
export type PeriodState = ReturnType<typeof usePeriod>;
export const inPeriod = (day: string, range?: Range) => !range || (day >= range.from && day <= range.to);

export function PeriodSelect({ period, monthly = false }: { period: PeriodState; monthly?: boolean }) {
  const { range, custom, choose, change, mode, today, month, move } = period;
  const language = useLanguage();
  const era = currentDateEra();
  const monthPart = month.slice(4);
  const yearOptions = useMemo(
    () =>
      years.map((y) => (
        <option key={y} value={y}>
          {displayYear(y + monthPart + "-01")}
        </option>
      )),
    [monthPart, era, language],
  );
  return (
    <div className="wp-period-select">
      {!monthly && (
        <Choices
          label="조회 기간"
          value={mode}
          choose={(v) => {
            if (v === "range" && mode === "month") choose(monthRange(month));
            change(v);
          }}
          items={[
            ["month", "월별"],
            ["all", "전체 기간"],
            ["range", "기간 지정"],
          ]}
        />
      )}
      {(monthly || mode === "month") && (
        <div className="wp-month">
          <button
            type="button"
            className="icon-button"
            aria-label={t("이전 달")}
            disabled={month === firstDay.slice(0, 7)}
            onClick={() => move(shiftMonth(month, -1))}
          >
            <ChevronLeft size={17} />
          </button>
          <div
            className="calendar-jump"
            data-era={era === "japanese" ? "japanese" : undefined}
            aria-label={displayMonth(month)}
          >
            <select
              aria-label={t("조회 연도")}
              value={month.slice(0, 4)}
              onChange={(e) => move(e.target.value + monthPart)}
            >
              {yearOptions}
            </select>
            <select
              aria-label={t("조회 월")}
              value={Number(month.slice(5))}
              onChange={(e) => move(month.slice(0, 5) + e.target.value.padStart(2, "0"))}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option value={i + 1} key={i}>
                  {monthName(i + 1)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t("다음 달")}
            disabled={month === lastDay.slice(0, 7)}
            onClick={() => move(shiftMonth(month, 1))}
          >
            <ChevronRight size={17} />
          </button>
          <button type="button" onClick={() => move(today.slice(0, 7))}>
            {t("이번 달")}
          </button>
        </div>
      )}
      {!monthly && mode === "range" && range && (
        <div className="wp-range wp-form">
          <DateBox
            label="조회 시작일"
            day={custom.from}
            onChange={(from) => choose({ from, to: from > custom.to ? from : custom.to })}
          />
          <span>–</span>
          <DateBox
            label="조회 종료일"
            day={custom.to}
            onChange={(to) => choose({ to, from: to < custom.from ? to : custom.from })}
          />
        </div>
      )}
    </div>
  );
}
