import { describe, expect, it } from "vitest";
import { equippedPet, produce, wardrobeSelection, wardrobeTier } from "./orchardPets";

describe("orchard appearance", () => {
  it("uses the earned fruit for automatic and legacy empty selections in all 30 stages", () => {
    expect(produce).toHaveLength(30);
    produce.forEach((name, tier) => {
      for (const appearance of [undefined, null, "", " ", "00", "-1", "30", "undefined"]) {
        expect(equippedPet({ tier, grape: false, appearance })).toEqual({ tier, name, grape: false });
      }
    });
  });

  it("limits the wardrobe and every portrait to the active grade, even with a stale unlock ceiling", () => {
    for (let tier = 0; tier < produce.length; tier++) {
      const preview = { tier, earnedTier: 29, appearanceTier: 29, grape: false };
      expect(wardrobeTier(preview)).toBe(tier);
      for (let form = 0; form < produce.length; form++) {
        const reward = { ...preview, appearance: String(form) };
        expect(wardrobeSelection(reward)).toBe(form <= tier ? String(form) : null);
        expect(equippedPet(reward).tier).toBe(form <= tier ? form : tier);
      }
    }
    const up = { tier: 19, earnedTier: 7, appearance: "19", grape: false };
    expect(wardrobeSelection(up)).toBeNull();
    expect(wardrobeSelection({ ...up, appearanceTier: 19 })).toBe("19");
    expect(wardrobeSelection({ ...up, appearanceTier: 0, appearance: "1" })).toBeNull();
    expect(wardrobeSelection({ ...up, appearanceTier: 0 }, null)).toBeNull();
  });

  it("only displays the grape as a first-stage variant or a deliberate choice", () => {
    expect(equippedPet({ tier: 0, grape: true }).grape).toBe(true);
    expect(equippedPet({ tier: 1, grape: true }).name).toBe("바나나");
    expect(equippedPet({ tier: 2, grape: true, appearance: "grape" }).name).toBe("포도");
    expect(equippedPet({ tier: 1, grape: false, appearance: "grape" }).name).toBe("바나나");
    expect(equippedPet({ tier: 29, grape: true, appearance: "0" }).name).toBe("토마토");
  });
});
