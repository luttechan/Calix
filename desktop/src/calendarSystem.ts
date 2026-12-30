// Calendar choice affects labels only. Dates and year values passed to forms,
// search, sorting, sync and the engine stay Gregorian.
export const dateEras = [
  ["gregorian", "서력"], ["dangi", "단기"], ["buddhist", "불기"], ["japanese", "일본력"],
] as const;
export type DateEra = typeof dateEras[number][0];

let activeEra: DateEra = "gregorian";
export const currentDateEra = () => activeEra;
export function setDateEra(value: unknown) {
  activeEra = dateEras.find(([code]) => code === value)?.[0] ?? "gregorian";
}

const japaneseYears = new Map<string, Intl.DateTimeFormat>();
type Translate = (key: string) => string;

// Suffix-free so a field can use either 年 / 년 or 年度 / 학년도. Use an
// actual day for reign changes within a calendar year (e.g. 2019-05-01).
export function yearPart(iso: string, language: string, t: Translate, era = activeEra) {
  const y = iso.slice(0, 4);
  if (!/^\d{4}$/.test(y)) return iso;
  if (era === "gregorian") return y;
  if (era === "dangi") return t("단기") + " " + (+y + 2333);
  // Korean Buddhist years use +544, unlike the Thai Buddhist calendar.
  if (era === "buddhist") return t("불기") + " " + (+y + 544);

  const time = Date.parse((iso.length >= 10 ? iso.slice(0, 10) : iso.length === 7 ? iso + "-01" : y + "-01-01") + "T00:00:00Z");
  if (!Number.isFinite(time)) return y;
  let format = japaneseYears.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language, { calendar: "japanese", year: "numeric", timeZone: "UTC" });
    japaneseYears.set(language, format);
  }
  return format.format(time).replace(/[년年]$/, "");
}
