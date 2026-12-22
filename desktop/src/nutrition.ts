export const nutrients = ["kcal", "carbs", "protein", "fat", "sugars", "fiber", "saturated", "sodium"] as const;
export type Nutrient = typeof nutrients[number];
type Field = Nutrient | "servings";
export type Nutrition = Partial<Record<Field, number>>;
export type NutritionDraft = Partial<Record<Field, string>>;
export const limits: Record<Field, number> = {
  servings: 100, kcal: 100000, carbs: 10000, protein: 10000, fat: 10000,
  sugars: 10000, fiber: 10000, saturated: 10000, sodium: 1000000,
};

export function nutritionDraft(values?: Nutrition): NutritionDraft {
  return Object.fromEntries(Object.entries(values ?? {}).map(([key, n]) => [key, String(n)]));
}

export function decimalAmount(raw: string, grouped = false): number | null {
  const trimmed = raw.trim();
  // Labelled amounts are also pasted back from localized totals such as 1,200 mg.
  // Fractions of a serving and body weight keep their decimal-comma syntax.
  const text = grouped && /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d{0,3})?$/.test(trimmed)
    ? trimmed.replaceAll(",", "")
    : trimmed.replace(",", ".");
  return /^(?:\d+\.?\d{0,3}|\.\d{1,3})$/.test(text) && Number.isFinite(Number(text)) ? Number(text) : null;
}

export function parseNutrition(draft: NutritionDraft) {
  const invalid = new Set<Field>();
  const values: Nutrition = {};
  for (const key of [...nutrients, "servings"] as const) {
    const raw = draft[key]?.trim();
    if (!raw) continue;
    const n = decimalAmount(raw, key !== "servings");
    if (n === null || n > limits[key] || (key === "servings" && n === 0)) invalid.add(key);
    else values[key] = n;
  }
  // The empty portion field denotes one serving. Do not add a new object to legacy meals.
  return { invalid, values: Object.keys(values).length ? values : undefined };
}

// General Atwater factors, per serving. A label value (including 0) wins.
// Fibre/sugars and saturated fat are subsets, never extra energy.
export function mealEnergy(value?: Nutrition) {
  if (!value) return undefined;
  const { kcal, carbs, protein, fat } = value;
  if (kcal !== undefined) return kcal;
  if (carbs === undefined || protein === undefined || fat === undefined) return undefined;
  return 4 * (carbs + protein) + 9 * fat;
}

export function consumed(value: Nutrition | undefined, key: Nutrient) {
  const amount = key === "kcal" ? mealEnergy(value) : value?.[key];
  return amount === undefined ? undefined : amount * (value?.servings ?? 1);
}

type Meal = { nutrition?: Nutrition };
type MealDay = { meals: number[]; foods: Meal[]; snacks: Meal[] };

export function summarizeMeals(day: MealDay) {
  const eaten = day.foods.filter((_, i) => day.meals[i] === 1).concat(day.snacks);
  const totals: Partial<Record<Nutrient, number>> = {};
  const coverage = Object.fromEntries(nutrients.map(k => [k, 0])) as Record<Nutrient, number>;
  let estimated = 0;
  for (const meal of eaten) {
    for (const key of nutrients) {
      const amount = consumed(meal.nutrition, key);
      if (amount !== undefined) {
        coverage[key]++;
        totals[key] = (totals[key] ?? 0) + amount;
        if (key === "kcal" && meal.nutrition?.kcal === undefined) estimated++;
      }
    }
  }
  return { totals, coverage, count: eaten.length, estimated };
}

export type BmrSex = "female" | "male";
export type AdultBand = "18-29" | "30-59" | "60+";
// Schofield adult BMR equations (kcal/day), FAO/WHO/UNU, Table 5.2.
// https://www.fao.org/4/y5686e/y5686e07.htm
const coefficients = {
  female: { "18-29": [14.818, 486.6], "30-59": [8.126, 845.6], "60+": [9.082, 658.5] },
  male: { "18-29": [15.057, 692.2], "30-59": [11.472, 873.1], "60+": [11.711, 587.7] },
} as const;

export function basalRate(sex: BmrSex | "", band: AdultBand | "", weight: string) {
  const kg = decimalAmount(weight);
  if (!sex || !band || kg === null || kg <= 0 || kg > 1000) return null;
  const [factor, offset] = coefficients[sex][band];
  return Math.round(kg * factor + offset);
}

// Allocate the final percentage points by largest remainder (sum = 100).
export function wholePercentages(parts: number[]) {
  const total = parts.reduce((a, b) => a + b, 0);
  if (!total) return parts.map(() => 0);
  const ratios = parts.map(n => 100 * n / total);
  const rounded = ratios.map(Math.floor);
  const missing = 100 - rounded.reduce((a, b) => a + b, 0);
  const order = rounded.map((n, i) => ({ i, fraction: ratios[i] - n }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const item of order.slice(0, missing)) rounded[item.i]++;
  return rounded;
}
