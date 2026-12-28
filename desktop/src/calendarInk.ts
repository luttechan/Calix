import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { dateKey } from "./dates";
import { peekMenuRead, readMenu } from "./menuReads";

type Holidays = Readonly<Record<string, string>>;
const empty: Holidays = Object.freeze({});
export const HolidayDates = createContext<Holidays>(empty);
export type DateInk = "holiday" | "sunday" | "saturday";

// Column headers name weekdays, not particular dates. Indices are Monday-based regardless of display order.
export function weekdayInk(mondayFirst: number): DateInk | undefined {
  return mondayFirst === 6 ? "sunday" : mondayFirst === 5 ? "saturday" : undefined;
}

export function dayInk(day: string, holidays: Holidays): DateInk | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  if (holidays[day]) return "holiday";
  return weekdayInk((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7);
}

// One subscription per displayed calendar, never a request per cell. The initial
// snapshot includes this year, next year and their boundary months. The engine
// knows which dates were explicitly added or hidden on this installation.
export function useDayInk(monthOrDay: string) {
  const initial = useContext(HolidayDates);
  const year = Number(monthOrDay.slice(0, 4));
  const current = Number(dateKey().slice(0, 4));
  const read = Number.isInteger(year) && year >= 1900 && year <= 9999 &&
    year !== current && year !== current + 1 && initial !== empty;
  const [history, setHistory] = useState<{ year: number; holidays: Holidays; initial: Holidays }>();
  useEffect(() => {
    if (!read) return;
    let active = true;
    void readMenu<{ holidays: Holidays }>("calendar.year", { year }).then(result => {
      if (active) setHistory({year, holidays: result.holidays, initial});
    }).catch(() => { /* Weekend colors still work while offline. */ });
    return () => { active = false; };
  }, [year, read, initial]);
  const holidays = read ?
    peekMenuRead<{ holidays: Holidays }>("calendar.year", { year })?.holidays ??
    (history?.year === year && history.initial === initial ? history.holidays : initial) : initial;
  return useCallback((day: string) => dayInk(day, holidays), [holidays]);
}
