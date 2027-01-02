import { describe, expect, it } from "vitest";
import { languageOptions } from "./i18n";
import { languageConfirmation } from "./languageConfirmation";

describe("language confirmation in the current interface", () => {
  it("labels every possible change without changing the current locale", () => {
    for (const [from] of languageOptions) for (const [to, name] of languageOptions) {
      if (from === to) continue;
      const { title, confirm } = languageConfirmation(from, to, name);
      expect(title).not.toMatch(/undefined|\{\}/);
      expect(confirm.length).toBeGreaterThan(0);
      if (from === "ko") expect(title).toMatch(/^언어를 .+로 바꿀까요\?$/);
    }
  });
  it("uses the selected language name in the user's current language", () => {
    expect(languageConfirmation("ko", "en", "English").title).toBe("언어를 영어로 바꿀까요?");
    expect(languageConfirmation("ko", "zh-Hant", "繁體中文").title).toBe("언어를 중국어(번체)로 바꿀까요?");
    expect(languageConfirmation("en", "ko", "한국어").title).toBe("Switch to Korean?");
    expect(languageConfirmation("ja", "ko", "한국어").title).toContain("韓国語");
  });
});
