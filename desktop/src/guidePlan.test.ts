import { describe, expect, it } from "vitest";
import { lessons, lessonOrder, sections } from "./guidePlan";
import { guideMessages } from "./guideMessages";

describe("guided exercises", () => {
  it("makes each exercise available in exactly one group", () => {
    expect(lessonOrder.slice().sort()).toEqual(Object.keys(lessons).sort());
    expect(lessonOrder).toHaveLength(28);
    expect(lessonOrder).toContain("ledger");
    expect(new Set(lessonOrder.map(key => lessons[key].title)).size).toBe(lessonOrder.length);
    expect(sections.every(section=>section.entries.length>0)).toBe(true);
  });
  it("supplies a visible target and four translations of every instruction", () => {
    for (const id of lessonOrder) {
      const lesson=lessons[id];
      expect(lesson.landmark.trim()).toBeTruthy();
      expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
      for (const text of [lesson.title,...lesson.steps,lesson.result]) {
        const translations=guideMessages[text];
        expect(translations,text).toHaveLength(4);
        expect(translations.every(word=>word.trim().length>0),text).toBe(true);
      }
    }
  });
});
