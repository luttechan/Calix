import { afterEach, describe, expect, it } from "vitest";
import { catalogName, currentLanguage, languageOptions, locale, prepareLanguage, semesterName, setLanguage, t } from "./i18n";
import { findSettings } from "./settingsFind";
import { messages } from "./messages";
import { academicMessages } from "./academicMessages";
import { nutritionMessages } from "./nutritionMessages";
import { researchMessages } from "./researchMessages";
import { glassMessages } from "./glassMessages";
import { scheduleMessages } from "./scheduleMessages";
import { guideMessages } from "./guideMessages";
import { auroraMessages } from "./auroraMessages";
import De from "./messagesDe";
import Es from "./messagesEs";
import Fr from "./messagesFr";
import Pt from "./messagesPt";
import Vi from "./messagesVi";
import Ru from "./messagesRu";
import Ar from "./messagesAr";

const extended = [
  ["de", "de-DE", De],
  ["es", "es-ES", Es],
  ["fr", "fr-FR", Fr],
  ["pt-BR", "pt-BR", Pt],
  ["vi", "vi-VN", Vi],
  ["ru", "ru-RU", Ru],
  ["ar", "ar-u-nu-latn", Ar],
] as const;
const shared = new Set([messages, academicMessages, nutritionMessages, researchMessages, glassMessages,
  scheduleMessages, guideMessages, auroraMessages].flatMap(catalogue => Object.keys(catalogue)));
const tokens = (s: string) => (s.match(/\{(?:\d+|닉네임)\}/g) ?? []).sort().join("|");
afterEach(() => setLanguage("ko"));

describe("additional interface languages", () => {
  it("keeps a stable list of autonyms without falling back to a neighbouring language", async () => {
    expect(languageOptions.map(([id]) => id)).toEqual(["ko","en","ja","zh-Hans","zh-Hant","de","es","fr","pt-BR","vi","ru","ar"]);
    for (const [id, region, table] of extended) {
      await prepareLanguage(id);
      setLanguage(id);
      expect(currentLanguage()).toBe(id);
      expect(locale()).toBe(region);
      expect(t("언어 및 달력")).toBe(table["언어 및 달력"]);
      expect(t("언어 및 달력")).not.toBe("언어 및 달력");
      expect(t("toString")).toBe("toString");
      expect(t("삭제하려면 ‘초기화’를 입력하세요.")).toContain(t("초기화"));
      expect(t("‘과수원 제거’를 입력하세요.")).toContain(t("과수원 제거"));
      expect(semesterName("내 시간표 101")).toBe("내 시간표 101");
      expect(t("강의 목록 {0}", ["$&"])).toContain("$&");
    }
  });
  it("distinguishes undo, permanent deletion and backup recovery in every interface language", async () => {
    for (const [id] of languageOptions) {
      await prepareLanguage(id);
      setLanguage(id);
      const outcomes = [
        "이 PC에 저장된 현재 프로필의 자료를 삭제합니다.",
        "현재 프로필의 모든 기록과 로그인 정보를 이 PC에서 삭제합니다. 다른 프로필과 내보낸 백업은 남습니다.",
        "저장 전까지 삭제를 취소할 수 있습니다.",
        "되돌릴 수 없습니다.",
        "삭제한 과수원 기록은 백업으로만 복구할 수 있습니다.",
        "현재 자료를 자동 백업한 뒤 선택한 백업으로 교체합니다.",
      ];
      const translated = outcomes.map(key => t(key));
      expect(new Set(translated).size).toBe(outcomes.length);
      if (id !== "ko") {
        expect(translated.join(" ")).not.toMatch(/[가-힣]/);
        expect(t("학교 로그인 화면을 불러오지 못했습니다.")).not.toMatch(/[가-힣]/);
      }
      const cost = t("이름 변경권 1장 사용 (보유 {0}장)", [37]);
      expect(cost).toContain("37");
      expect(cost).not.toContain("{0}");
    }
  });
  it("uses local number forms without changing the number or stored ID", () => {
    for (const [id, unit, many] of [
      ["de", "1 Tag", "4 Tage"], ["es", "1 día", "4 días"],
      ["fr", "1 jour", "4 jours"], ["pt-BR", "1 dia", "4 dias"],
      ["ar", "1 يوم", "4 أيام"],
    ]) {
      setLanguage(id);
      expect(t("{0}일", [1])).toBe(unit);
      expect(t("{0}일", [4])).toBe(many);
    }
    expect(t("{0}일", [11])).toBe("11 يوم");
    expect(t("{0}일", [103])).toBe("103 أيام");
    expect(t("toString", [1])).toBe("toString");
  });
  it("matches native-language search hints and keeps the original terms available", () => {
    const hits = (query:string) => findSettings(query, false).map(r => r.target);
    for (const [id, day, pin] of [
      ["de","Montag","Passwort"], ["es","lunes","contraseña"], ["fr","lundi","verrouillage"],
      ["pt-BR","segunda-feira","senha"], ["vi","thu hai","mat khau"],
      ["ru","понедельник","пароль"], ["ar","الاثنين","كلمة المرور"],
    ]) {
      setLanguage(id);
      expect(hits(day)).toContain("[data-setting=week-start] button[aria-pressed=true]");
      expect(findSettings(pin, false).some(s=>s.category === "security")).toBe(true);
      expect(hits("월요일")).toContain("[data-setting=week-start] button[aria-pressed=true]");
      expect(hits("Sunday")).toContain("[data-setting=week-start] button[aria-pressed=true]");
    }
  });
  it("shares furniture and location names across the map, catalogue and workshop", () => {
    for (const [id,,table] of extended) {
      for (const [ko,en] of [["배꽃 아치창","Pear Blossom Arch"],["하늘의 균열","Rima Caeli"]]) {
        expect(table[ko]).toBeTruthy();
        expect(catalogName(id,ko,en)).toBe(table[ko]);
        expect(catalogName(id,ko,en)).not.toBe(en);
        expect(catalogName("ko",ko,en)).toBe(ko);
        expect(catalogName("en",ko,en)).toBe(en);
      }
      expect(catalogName(id, "constructor", "Test")).toBe("Test");
      expect(catalogName(id, "비 갠 뒤 도토리 스툴", "After the Rain Acorn Stool"))
        .toBe(table["도토리 스툴"] + " (" + table["비 갠 뒤"] + ")");
      expect(catalogName(id, "별 모빌", "Star Mobile")).toBe(table["별 모빌"]);
      expect(catalogName(id, "비 갠 뒤 미등록소품", "Misc")).toBe("Misc");
    }
  });
  for (const [id,,table] of extended) {
    it(id + " covers every shared entry and keeps formatting arguments", () => {
      const missing = [...shared].filter(key => !Object.hasOwn(table, key));
      const invalid = Object.entries(table).filter(([key, value]) =>
        (!value && !["년","개","건"].includes(key)) || tokens(key) !== tokens(value) || /[가-힣]/.test(value.replaceAll("{닉네임}", "")));
      expect({ missing: missing.slice(0,10), count: missing.length }).toEqual({missing: [],count: 0});
      const notices = Object.entries(table).filter(([key]) => key.includes("**"));
      expect(notices.length).toBeGreaterThanOrEqual(5);
      for (const [key, value] of notices) {
        expect(value.split("**").length).toBe(key.split("**").length);
        for (const name of ["Supabase Pte. Ltd.", "Supabase, Inc.", "iPhone", "privacy@supabase.com", "lutte_laurent@naver.com"]) {
          if (key.includes(name)) expect(value).toContain(name);
        }
      }
      expect(invalid.slice(0,10)).toEqual([]);
    });
  }
});
