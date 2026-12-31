import { afterEach, describe, expect, it } from "vitest";
import { currentDateEra, datePrinter, displayYear, displayMonth, dateFieldLabel, dayStamp, formatFullDate, localTimestamp, setDateEra } from "./dateEra";
import { localCloudTime } from "./CloudSyncTimes";
import { semesterName } from "./i18n";
import { monthGrid, monthTitle, localInput, dateKey } from "./dates";
import { monthName as gardenMonth } from "./gardenDates";
import { formatDate, addDays } from "./plannerData";
import { languageOptions, setLanguage } from "./i18n";

afterEach(() => setLanguage("ko"));

describe("era labels in the selected interface language", () => {
  it.each([
    ["1989-01-07", "쇼와 64년"],
    ["1989-01-08", "헤이세이 1년"],
    ["2019-04-30", "헤이세이 31년"],
    ["2019-05-01", "레이와 1년"],
    ["2026-12-29", "레이와 8년"],
  ])("shows a Korean era name on %s", (day, label) => {
    setLanguage("ko");
    const value = formatFullDate(day, "japanese");
    expect(value).toContain(label);
    expect(value).not.toMatch(/[\p{Script=Han}]/u);
  });

describe("one display calendar, unchanged record keys", () => {
  afterEach(() => setDateEra("gregorian"));
  it.each([
    ["gregorian", "2026", "2026학년도 2학기"],
    ["japanese", "레이와 8년", "레이와 8학년도 2학기"],
    ["buddhist", "불기 2570년", "불기 2570학년도 2학기"],
    ["dangi", "단기 4359년", "단기 4359학년도 2학기"],
  ])("keeps %s on the home clock, profile, calendar, journal, research and semester labels", (calendar, expected, term) => {
    setLanguage("ko");
    setDateEra(calendar);
    const date = "2026-12-29";
    for (const label of [formatFullDate(date), displayMonth(date), monthTitle(2026, 12),
      displayYear(date), formatDate(date, "long"), gardenMonth(date), dayStamp(date), dateFieldLabel(date),
      localTimestamp("2026-12-29T13:10:00"), localCloudTime("2026-12-29T13:10:00", "ko")]) {
      expect(label).toContain(expected);
      if (calendar !== "gregorian") expect(label).not.toContain("2026");
    }
    expect(semesterName("2026학년도 2학기")).toBe(term);
    expect(semesterName("대학원 2026학년도 2학기")).toBe("대학원 " + term);
    expect(semesterName("2026학년도 별도 학기 이름")).toBe("2026학년도 별도 학기 이름");
    expect(formatDate(date, "small")).not.toContain(expected);
    expect(dateKey("2026-12-28T17:00:00Z")).toBe(date);
    expect(monthGrid("2026-12")).toContain(date);
    expect(addDays(date, 3)).toBe("2027-01-01");
    expect(localInput("2026-12-28T17:00:00Z")).toBe("2026-12-29T02:00");
    expect(dayStamp("2026-02-30")).toBe("2026-02-30");
    expect(dayStamp("2026 / 연구 자료")).toBe("2026 / 연구 자료");
    expect(formatFullDate("")).toBe("");
    expect(localTimestamp("invalid")).toBe("");
  });

  it("honors the calendar on the day and in the time zone of the event", () => {
    setLanguage("ko");
    setDateEra("japanese");
    const boundary = Date.parse("2019-04-30T15:00:00Z");
    const atSeoul = datePrinter({ timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle:"h23" });
    expect(atSeoul.format(boundary - 1)).toContain("헤이세이 31년 4월 30일 23:59");
    expect(atSeoul.format(boundary)).toContain("레이와 1년 5월 1일 00:00");
    expect(datePrinter({ timeZone:"UTC", dateStyle:"medium" }).format(boundary)).toContain("헤이세이 31년");
    expect(semesterName("2019학년도 1학기")).toBe("헤이세이 31학년도 1학기");
    expect(semesterName("2019학년도 2학기")).toBe("레이와 1학년도 2학기");
    expect(displayMonth("1989-01-07")).toBe("쇼와 64년 1월");
    expect(displayMonth("1989-01-08")).toBe("헤이세이 1년 1월");
    expect(dayStamp("2024-02-29")).toBe("레이와 6년 2월 29일");
    setDateEra("dangi");
    expect(atSeoul.format(boundary)).toContain("레이와 1년");
    expect(datePrinter({ timeZone:"Asia/Seoul", dateStyle:"short" }).format(boundary)).toContain("단기 4352년");
    setDateEra("unexpected");
    expect(currentDateEra()).toBe("gregorian");
  });

  for (const [lang] of languageOptions) {
    it("does not reuse a previous era or locale on refresh in " + lang, () => {
      setLanguage(lang);
      for (const [era, year] of [["gregorian", "2026"], ["japanese", "8"], ["dangi", "4359"], ["buddhist", "2570"], ["gregorian", "2026"]]) {
        setDateEra(era);
        const sample = "2026-12-29";
        for (const value of [formatDate(sample, "long"), gardenMonth(sample), localTimestamp(sample + "T00:00:00"), dayStamp(sample),
          monthTitle(2026, 12), semesterName("2026학년도 2학기"), localCloudTime(sample+"T05:01:01",lang)]) {
          expect(value, lang + " " + era + " " + value).toContain(year);
          expect(value).not.toMatch(/undefined|NaN/);
          if (era !== "gregorian") expect(value).not.toContain("2026");
          if (lang !== "ko") expect(value).not.toMatch(/[가-힣]/);
        }
      }
    });
  }
});

  it("keeps native labels after toggling between languages", () => {
    const date = "2026-12-29";
    for (const [lang] of languageOptions) {
      setLanguage(lang);
      const label = formatFullDate(date, "japanese");
      expect(label).toContain("8");
      expect(label).not.toMatch(/2026|undefined|Invalid|NaN/);
      if (lang === "ja") expect(label).toContain("令和8年");
      if (lang === "en") expect(label).toMatch(/Reiwa/);
      if (lang !== "ja" && !lang.startsWith("zh")) expect(label).not.toMatch(/[令和]/);
    }
  });
});
