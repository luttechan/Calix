import { afterEach, expect, it } from "vitest";
import { setLanguage, t } from "./i18n";
import { matches } from "./practiceSearch";
import { papers } from "./practiceCatalogue";

afterEach(() => setLanguage("ko"));

it.each([
  ["vi", "thi thu dai hoc"], ["fr", "entree universite"], ["es", "simulacro"],
  ["pt-BR", "vestibular"], ["de", "Hochschulzulassung"], ["ru", "поступление"],
  ["ar", "اختبار تَجْريبِي"],
])("searches translated keywords and original names in %s", (lang, query) => {
  setLanguage(lang);
  expect(matches(query, "entrance").size).toBeGreaterThan(0);
  expect(matches(query, "commerce").size).toBe(0);
  expect(matches("대학수학능력시험", "entrance").size).toBeGreaterThan(0);
  setLanguage("ko");
  expect(matches(query, "entrance").size).toBe(0);
});

it("covers every generated preset, including numbered levels", () => {
  for (const lang of ["de", "es", "fr", "pt-BR", "vi", "ru", "ar"]) {
    setLanguage(lang);
    const labels = new Set(papers.flatMap(p => [p.family, p.option, p.note, p.keywords,
      ...p.stages.map(x => x.name), ...p.fields.map(x => x.name)]));
    expect([...labels].filter(label => /[가-힣]/.test(t(label)))).toEqual([]);
    expect(Array.from(matches("", "").values()).flat()).toHaveLength(papers.length);
  }
});
