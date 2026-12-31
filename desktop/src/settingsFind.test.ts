import { describe, expect, it } from "vitest";
import { categories, findSettings } from "./settingsFind";

describe("language and calendar preferences", () => {
  it("keeps the same destination and the older search terms", () => {
    expect(categories.find(([key]) => key === "general")?.[1]).toBe("언어 및 달력");
    for (const query of ["일반", "일반 설정", "General", "언어 및 달력", "달력"]) {
      expect(findSettings(query, false)).toContainEqual(
        expect.objectContaining({ category: "general", label: "언어 및 달력" })
      );
    }
    expect(findSettings("연호", false)).toContainEqual(
      expect.objectContaining({ category: "general", target: "[data-setting=era]" })
    );
  });
});
