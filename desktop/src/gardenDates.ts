import { locale } from "./i18n";
import { addDays, dateFrom } from "./plannerData";

let formats: ReturnType<typeof makeFormats> | undefined;
function makeFormats(language: string) {
  return {
    language,
    weekday: new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" }),
    month: new Intl.DateTimeFormat(language, { year: "numeric", month: "long", timeZone: "UTC" }),
  };
}

function current() {
  const language = locale();
  if (formats?.language !== language) formats = makeFormats(language);
  return formats;
}

export const weekdayName = (day: string) => current().weekday.format(dateFrom(day));
export const monthName = (day: string) => current().month.format(dateFrom(day));

export function neighborMonth(day: string, direction: number) {
  const d = dateFrom(day);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + direction);
  return d.toISOString().slice(0, 10);
}

export const lookBack = (day: string, n = 7) =>
  Array.from({ length: n }, (_, i) => addDays(day, i + 1 - n));
