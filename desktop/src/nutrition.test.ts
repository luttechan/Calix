import { describe, expect, it } from "vitest";
import { basalRate, consumed, mealEnergy, nutritionDraft, parseNutrition, summarizeMeals, wholePercentages } from "./nutrition";

describe("meal records", () => {
  it("trusts explicit calories, understands a labelled zero and requires three macros to estimate", () => {
    expect(mealEnergy()).toBeUndefined();
    expect(mealEnergy({ fat: 8, carbs: 20 })).toBeUndefined();
    const meal = { carbs: 10, protein: 5, fat: 2, sugars: 9, saturated: 1, fiber: 0.5, sodium: 300 };
    expect(mealEnergy(meal)).toBe(78);
    expect(mealEnergy({ ...meal, kcal: 0 })).toBe(0);
    expect(consumed({ ...meal, servings: 1.5 }, "kcal")).toBe(117);
    expect(consumed({ ...meal, servings: 1.5 }, "sodium")).toBe(450);
    expect(consumed({ ...meal, kcal: 5, servings: 0.5 }, "kcal")).toBe(2.5);
  });
  it("adds snacks exactly once and excludes skipped and unknown meals", () => {
    const result = summarizeMeals({
      meals: [1, 1, 2],
      foods: [
        { nutrition: { carbs: 60, protein: 18, fat: 12 } },
        {}, { nutrition: { kcal: 1000 } },
      ],
      snacks: [{ nutrition: { kcal: 170, servings: 0.5, protein: 8 } }, { nutrition: { kcal: 0 } }],
    });
    expect(result.count).toBe(4);
    expect(result.coverage.kcal).toBe(3);
    expect(result.coverage.protein).toBe(2);
    expect(result.estimated).toBe(1);
    expect(result.totals).toEqual({ kcal: 505, carbs: 60, fat: 12, protein: 22 });
    expect(summarizeMeals({ meals: [1], foods: [{}], snacks: [] }).totals.kcal).toBeUndefined();
  });
  it("round trips thousands separators without treating a thousand as one", () => {
    expect(parseNutrition({ kcal: "1,000", sodium: "1,200", carbs: "1,000.525" }).values)
      .toEqual({ kcal: 1000, sodium: 1200, carbs: 1000.525 });
    expect(parseNutrition({ sodium: "1,000,000.000" }).values).toEqual({ sodium: 1000000 });
    expect(parseNutrition({ servings: "1,125", fat: "0,125", fiber: ",5", sugars: "1,25" }).values)
      .toEqual({ servings: 1.125, fat: 0.125, fiber: 0.5, sugars: 1.25 });
    expect(parseNutrition({ kcal: "1,000,00", carbs: "1,25.5", protein: "1,000.0001", sodium: "1,000,001" }).invalid.size).toBe(4);
    expect(basalRate("female", "18-29", "60,500")).toBe(basalRate("female", "18-29", "60.5"));
  });
  it("does not turn blanks into zero and validates quantities without silent clamping", () => {
    expect(parseNutrition({ kcal:"", fat:" " }).values).toBeUndefined();
    const n = { kcal: 20, carbs: 0, servings: 0.125 };
    expect(parseNutrition(nutritionDraft(n)).values).toEqual(n);
    expect(parseNutrition({ servings: ",5" }).values).toEqual({ servings: 0.5 });
    expect(parseNutrition({ servings: "0", fat: "-1", carbs: "1e3", sodium:"0.0001", kcal:"Infinity", fiber:"10001" }).invalid.size).toBe(6);
  });
});

describe("Schofield BMR", () => {
  it("requires an adult band, sex and valid weight", () => {
    for (const weight of ["-1", "0", "1e4", " ", "Infinity", "3.1.4", "1001"]) {
      expect(basalRate("male", "18-29", weight)).toBeNull();
    }
    expect(basalRate("", "30-59", "52")).toBeNull();
    expect(basalRate("female", "", "52")).toBeNull();
  });
  it("uses the kcal/day coefficients in all six groups and rounds the result only", () => {
    expect(basalRate("male", "18-29", "70")).toBe(1746);
    expect(basalRate("male", "30-59", "70")).toBe(1676);
    expect(basalRate("male", "60+", "70")).toBe(1407);
    expect(basalRate("female", "18-29", "60")).toBe(1376);
    expect(basalRate("female", "30-59", "60")).toBe(1333);
    expect(basalRate("female", "60+", "60")).toBe(1203);
    expect(basalRate("female", "18-29", "60.5")).toBe(1383);
  });
});

it("keeps displayed shares at 100% even if individually rounded to 101%", () => {
  expect(wholePercentages([666, 186, 346.5])).toEqual([56, 15, 29]);
  expect(wholePercentages([0,0,0])).toEqual([0, 0, 0]);
  expect(wholePercentages([1,1,1])).toEqual([34, 33, 33]);
});
