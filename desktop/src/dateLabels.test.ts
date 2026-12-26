import { afterEach, describe, expect, it } from "vitest";
import calendar from "../../asset/calendar/kr_public_holidays.json";
import { dayHeading, greetingEditor, greetingStorage, holidayLabels, nicknameField, welcomeText } from "./dateLabels";
import { languageOptions, setLanguage } from "./i18n";

afterEach(() => setLanguage("ko"));

describe("calendar labels and name substitutions", () => {
  for (const [lang] of languageOptions) {
    it("localizes preset holidays only and keeps personal labels in " + lang, () => {
      setLanguage(lang);
      const holidays = Object.assign({}, ...Object.values(calendar.years));
      const labels = holidayLabels({
        holidays: { ...holidays, custom: "신정" },
        personalHolidays: ["custom"],
        specialDates: { test: "클로네 생일" },
      });
      expect(labels.custom).toBe("신정");
      expect(Object.keys(labels).length).toBe(Object.keys(holidays).length + 2);
      if (lang !== "ko") {
        delete labels.custom;
        expect(Object.values(labels).filter(label => /[가-힣]/.test(label))).toEqual([]);
      }
      const message = "A {닉네임} / {닉네임}";
      expect(greetingStorage(greetingEditor(message))).toBe(message);
      expect(welcomeText(message, "$&")).toBe("A $& / $&");
      expect(welcomeText("{닉네임}님, 오셨군요!", "Ada")).toContain("Ada");
      if (lang !== "ko") expect(nicknameField()).not.toContain("닉네임");
    });
  }
  it("formats the selected calendar day in the requested language", () => {
    setLanguage("en");
    expect(dayHeading("2027-01-01")).toBe("January 1");
    setLanguage("ko");
    expect(dayHeading("2026-12-31")).toBe("12월 31일");
  });
});
