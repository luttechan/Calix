import { describe, expect, it } from "vitest";
import { glassColors, glassDefaults, glassLooks, parseGlass } from "./glassTheme";
import { matchingTimetableTheme, recommendedTimetableTheme, timetableThemes } from "./timetableThemes";
import type { ThemeId } from "./types";

describe("timetable recommendations", () => {
  it.each([
    ["dusk", "오로라"], ["air", "조수"], ["polar", "숲"], ["wine", "오디"], ["dawn", "장미"],
  ])("uses the current glass look %s instead of the saved 1.x theme", (look, name) => {
    const glass = parseGlass(JSON.stringify({ enabled: true, look }));
    const index = recommendedTimetableTheme("aurora-dawn", glass);
    expect(timetableThemes[index].label).toBe(name);
  });

  it("keeps the classic mappings when the preview is disabled", () => {
    const glass = { ...glassDefaults, enabled: false };
    for (const theme of Object.keys(matchingTimetableTheme) as ThemeId[]) {
      expect(recommendedTimetableTheme(theme, glass)).toBe(matchingTimetableTheme[theme]);
    }
  });

  it("does not recommend a contrasting brightness after accent changes", () => {
    for (const { id: look, light } of glassLooks) for (const [palette] of glassColors) {
      const glass = { enabled: true, look, palette };
      const index = recommendedTimetableTheme("aurora-dawn", glass);
      expect(timetableThemes[index].dark).toBe(!light);
      expect(index).not.toBe(1);
      expect(recommendedTimetableTheme("aurora", glass)).toBe(index);
    }
  });
});
