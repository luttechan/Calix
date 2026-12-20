import { ChevronDown, Utensils } from "lucide-react";
import { useState } from "react";
import { t, locale } from "./i18n";
import { consumed, limits, parseNutrition, type NutritionDraft, type Nutrient } from "./nutrition";

export const nutrientNames = {
  kcal: "열량", carbs: "탄수화물", protein: "단백질", fat: "지방",
  sugars: "당류", fiber: "식이섬유", saturated: "포화지방", sodium: "나트륨",
  servings: "섭취량",
} as const;
export const measure = (k: Nutrient) => k === "kcal" ? "kcal" : k === "sodium" ? "mg" : "g";
export function amountText(n?: number) {
  if (n === undefined) return "—";
  if (n > 0 && n < 0.1) return "<0.1";
  return n.toLocaleString(locale(), { maximumFractionDigits: 1 });
}

type Props = {
  draft: NutritionDraft;
  set: (value: NutritionDraft) => void;
  expanded: boolean;
};

export function NutritionFields({ draft, set, expanded }: Props) {
  const [open, toggle] = useState(expanded);
  const [extra, toggleExtra] = useState(() => ["sodium", "sugars", "saturated", "fiber"].some(k => k in draft));
  const { values, invalid } = parseNutrition(draft);
  const total = invalid.size ? undefined : consumed(values, "kcal");
  const field = (key: keyof NutritionDraft) => {
    const unit = key === "servings" ? t("인분") : measure(key);
    return <label className="diet-field">
      <span>{t(nutrientNames[key])}</span>
      <span className="diet-value">
        <input type="text" inputMode="decimal" maxLength={12} spellCheck={false} autoComplete="off"
          aria-label={t(nutrientNames[key])} aria-invalid={invalid.has(key) || undefined}
          placeholder={key === "servings" ? "1" : key === "kcal" ? t("자동 계산") : "—"}
          value={draft[key] ?? ""}
          onChange={e => {
            const next = { ...draft };
            if (!e.target.value) delete next[key]; else next[key] = e.target.value;
            set(next);
          }} />
        <small>{unit}</small>
      </span>
    </label>;
  };
  const firstError = invalid.values().next().value;
  return <section className="diet-fields">
    <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
      <Utensils size={15} />{t("영양성분")}
      <strong>{total !== undefined && <>{amountText(total)} kcal</>}</strong>
      <ChevronDown size={16} />
    </button>
    {open && <>
      <div className="diet-input-title">{t("1인분 기준")}</div>
      <div className="diet-inputs">{field("kcal")}{field("servings")}</div>
      <div className="diet-inputs three">{field("carbs")}{field("protein")}{field("fat")}</div>
      <small className="diet-formula">{t("열량을 비워 두면 탄수화물, 단백질, 지방으로 계산합니다.")}</small>
      <button type="button" className="diet-more" aria-expanded={extra} onClick={() => toggleExtra(!extra)}>
        {t("기타 영양성분")}<ChevronDown size={14} />
      </button>
      {extra && <div className="diet-inputs">{field("sugars")}{field("fiber")}{field("saturated")}{field("sodium")}</div>}
    </>}
    {firstError && <small role="alert">
      {t("{0} 입력 범위 {1}~{2}, 소수점 셋째 자리까지", [t(nutrientNames[firstError]), firstError === "servings" ? "0.001" : 0, limits[firstError]])}
    </small>}
  </section>;
}
