import { locale, t } from "./i18n";
import { currentDateEra, yearPart, type DateEra } from "./calendarSystem";
export { currentDateEra, dateEras, setDateEra, type DateEra } from "./calendarSystem";

type Formatter = Pick<Intl.DateTimeFormat, "format">;
const cache = new Map<string, Formatter>();

// Only for display strings that include a year. Time zones belong to callers:
// a Seoul deadline, a UTC-only day and a local save time need not be the same day.
export function datePrinter(options: Intl.DateTimeFormatOptions, language = locale(), era = currentDateEra()): Formatter {
  const key = language + ":" + era + ":" + JSON.stringify(options);
  let result = cache.get(key);
  if (result) return result;
  const fields = { ...options };
  if (era !== "gregorian" && fields.year) fields.year = "numeric";
  if (era !== "gregorian" && language.startsWith("ko")) {
    // Numeric short dates omit 년 and may truncate the year to two digits.
    if (fields.dateStyle && fields.dateStyle !== "full") fields.dateStyle = "long";
    if (fields.month) fields.month = "long";
    if (fields.day) fields.day = "numeric";
  }
  if (language === "ar") fields.numberingSystem = "latn";
  const base = new Intl.DateTimeFormat(language, {
    ...fields, calendar: era === "japanese" ? "japanese" : "gregory",
  });
  if (era === "dangi" || era === "buddhist") {
    result = {
      format: value => base.formatToParts(value).map(part =>
        part.type === "year" ? yearPart(part.value, language, t, era) : part.value
      ).join(""),
    };
  } else {
    result = base;
  }
  if (cache.size >= 128) cache.clear();
  cache.set(key, result);
  return result;
}

export function displayYear(date: number | string, suffix = true) {
  return yearPart(String(date), locale(), t) + (suffix ? t("년") : "");
}

const day = { timeZone: "UTC", dateStyle: "long" } as const;
const stampCache = new Map<string, string>();
const month = { timeZone: "UTC", year: "numeric", month: "long" } as const;
export function displayMonth(isoMonth: string) {
  const anchor = isoMonth.length >= 10 ? isoMonth.slice(0, 10) : isoMonth.slice(0, 7) + "-01";
  return datePrinter(month).format(Date.parse(anchor + "T00:00:00Z"));
}

// Slots previously displaying an ISO date (e.g. notebook stamps). Don't
// reinterpret a title, custom label or unknown value as a date.
export function dayStamp(iso: string | null | undefined, separator = "-", era = currentDateEra()) {
  if (!iso) return "";
  if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return iso;
  if (era === "gregorian") return separator === "-" ? iso : iso.replaceAll("-", separator);
  const key = era + ":" + locale() + ":" + iso;
  const previous = stampCache.get(key);
  if (previous) return previous;
  const time = Date.parse(iso + "T00:00:00Z");
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== iso) return iso;
  const label = datePrinter(day, locale(), era).format(time);
  if (stampCache.size >= 256) stampCache.clear();
  stampCache.set(key, label);
  return label;
}

export function formatFullDate(isoDate: string, era: DateEra = currentDateEra()) {
  return dayStamp(isoDate.slice(0, 10), " / ", era);
}

export function dateFieldLabel(iso: string) {
  const value = iso.slice(0, 10);
  return currentDateEra() === "gregorian" ? value.split("-").map(Number).join(". ") : dayStamp(value);
}

export function localTimestamp(value: number | string | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return datePrinter({ dateStyle: "medium", timeStyle: "medium" }).format(date);
}
