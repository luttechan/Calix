import { describe, expect, it } from "vitest";
import { equippedPet, produce } from "./orchardPets";

describe("orchard appearance", () => {
  it("uses the earned fruit for automatic and legacy empty selections in all 30 stages", () => {
    expect(produce).toHaveLength(30);
    produce.forEach((name, tier) => {
      for (const appearance of [undefined, null, "", " ", "00", "-1", "30", "undefined"]) {
        expect(equippedPet({ tier, grape: false, appearance })).toEqual({ tier, name, grape: false });
      }
    });
  });

  it("only displays the grape as a first-stage variant or a deliberate choice", () => {
    expect(equippedPet({ tier: 0, grape: true }).grape).toBe(true);
    expect(equippedPet({ tier: 1, grape: true }).name).toBe("바나나");
    expect(equippedPet({ tier: 2, grape: true, appearance: "grape" }).name).toBe("포도");
    expect(equippedPet({ tier: 1, grape: false, appearance: "grape" }).name).toBe("바나나");
    expect(equippedPet({ tier: 29, grape: true, appearance: "0" }).name).toBe("토마토");
  });
});
