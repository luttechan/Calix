import { useState } from "react";
import { Calculator, Candy, ChevronRight, Moon, Plus, Sun, Sunrise, Utensils } from "lucide-react";
import { Modal } from "./App";
import { t, locale } from "./i18n";
import { PlanDay } from "./PlannerControls";
import { LogEditor, type Moment } from "./PlannerJournal";
import { checkIn, mealLabels, type Food, type PlanView } from "./plannerData";
import { amountText, measure, nutrientNames } from "./NutritionFields";
import { basalRate, consumed, decimalAmount, summarizeMeals, wholePercentages, type AdultBand, type BmrSex, type Nutrient } from "./nutrition";
import "./nutrition.css";

const macros = ["carbs", "protein", "fat"] as const;
const secondary = ["sugars", "fiber", "saturated", "sodium"] as const;
const meals = [Sunrise, Sun, Moon];

function BasalCalculator({ close }: { close: () => void }) {
  const [sex, select] = useState<BmrSex | "">("");
  const [band, choose] = useState<AdultBand | "">("");
  const [weight, set] = useState("");
  const result = basalRate(sex, band, weight);
  const kg = decimalAmount(weight);
  const invalid = weight !== "" && (kg === null || kg <= 0 || kg > 1000);
  return <Modal title={t("기초대사량 계산기")} className="plan-modal bmr-dialog" onClose={close}>
    <div className="plan-form">
      <fieldset><legend>{t("성별")}</legend>
        <div className="plan-filters">
          {(["female", "male"] as const).map(id => <button key={id} type="button" aria-pressed={sex === id}
            onClick={() => select(id)}>{t(id === "male" ? "남성" : "여성")}</button>)}
        </div>
      </fieldset>
      <fieldset><legend>{t("만 나이")}</legend>
        <div className="plan-filters">
          {(["18-29", "30-59", "60+"] as const).map((id, i) => <button key={id} type="button" aria-pressed={band === id}
            onClick={() => choose(id)}>{t(["18~29세", "30~59세", "60세 이상"][i])}</button>)}
        </div>
      </fieldset>
      <label>{t("체중")}
        <span className="diet-value">
          <input type="text" aria-label={t("체중")} inputMode="decimal" autoComplete="off" maxLength={24}
            aria-invalid={invalid || undefined} value={weight} placeholder="—" onChange={e => set(e.target.value)} />
          <small>kg</small>
        </span>
      </label>
      {invalid && <small role="alert">{t("체중을 확인하세요.")}</small>}
      <div className="bmr-result">
        <strong>{t("추정 기초대사량")}</strong>
        <output aria-live="polite">{result?.toLocaleString(locale()) ?? "—"} <small>{t("kcal/일")}</small></output>
        <span>{t("성인용 Schofield 공식")}</span>
      </div>
      <small>{t("휴식 상태의 에너지 소비량으로, 하루 권장 섭취량과 다릅니다.")}</small>
    </div>
  </Modal>;
}

export function NutritionPage(view: PlanView) {
  const { plan, actions } = view;
  const [editing, edit] = useState<Moment>();
  const [calculator, show] = useState(false);
  const entry = checkIn(plan);
  const { totals, coverage, count, estimated } = summarizeMeals(entry);
  const missing = count - coverage.kcal;
  const energy = macros.map(k => (totals[k] ?? 0) * (k === "fat" ? 9 : 4));
  const sum = energy.reduce((a,b) => a + b, 0);
  const percentages = wholePercentages(energy);
  const showSplit = sum > 0 && macros.every(k => coverage[k] === count);
  const amount = (key: Nutrient) => <span className="diet-amount">
    {amountText(totals[key])} <small>{measure(key)}</small>
  </span>;
  function meal(food: Food, index: number, snack = false) {
    const status = snack ? 1 : entry.meals[index];
    const Icon = snack ? Candy : meals[index];
    const kcal = status === 1 ? consumed(food.nutrition, "kcal") : undefined;
    const name = snack ? t("간식") : t(mealLabels[index]);
    const label = status === 2 ? t("거름") : !status ? t("기록 추가") : food.menu || t("메뉴 미입력");
    return <button type="button" className="diet-row" disabled={actions.busy} key={(snack ? "snack" : "meal") + index}
      data-state={status} onClick={() => edit({ part: snack ? "snack" : "meal", index, nutrition: true })}>
      <span className="diet-mark" data-index={snack ? 3 : index}><Icon size={19} /></span>
      <span className="diet-dish">
        <strong>{name}{status === 1 && food.at && <time>{food.at}</time>}</strong>
        <span>{label}</span>
      </span>
      {status === 1 && <span className="diet-amount">{amountText(kcal)} <small>kcal</small></span>}
      {status === 0 ? <Plus size={16} /> : <ChevronRight size={16} />}
    </button>;
  }
  return <>
    <div className="plan-tools diet-toolbar">
      <PlanDay {...view} />
      <button type="button" className="diet-action" onClick={() => show(true)}><Calculator size={16} />{t("기초대사량 계산기")}</button>
    </div>
    <div className="diet-grid">
      <section className="glass plan-panel diet-overview" data-tone="mint">
        <h2>{t(plan.day === plan.today ? "오늘 섭취 열량" : "하루 섭취 열량")}</h2>
        <div className="diet-energy" aria-live="polite">{amount("kcal")}</div>
        <div className="diet-status">
          {count === 0 ? t("아직 식사 기록이 없습니다.") : t("식사 및 간식 {0}건", [count])}
          {estimated > 0 && <span>{t("자동 계산 {0}건", [estimated])}</span>}
          {missing > 0 && <span className="diet-missing">{t("열량 미입력 {0}건", [missing])}</span>}
        </div>
        <div className="diet-nutrients">
          <div className="diet-macros">
            {macros.map((k, i) => <div key={k} data-macro={k}>
              <span><i />{t(nutrientNames[k])}</span>
              {amount(k)}
              {showSplit && <small>{percentages[i]}%</small>}
            </div>)}
          </div>
          {showSplit && <div className="diet-share" aria-label={t("영양소별 열량 비율")} role="img">
            {macros.map((k, i) => energy[i] > 0 && <i key={k} data-macro={k} style={{flex: energy[i]}} />)}
          </div>}
          <dl>{secondary.map(k => <div key={k}><dt>{t(nutrientNames[k])}</dt><dd>{amount(k)}</dd></div>)}</dl>
          {count > 1 && [...macros, ...secondary].some(k => coverage[k] && coverage[k] < count)
            && <small className="diet-partial">{t("영양성분은 입력한 항목만 합산합니다.")}</small>}
        </div>
      </section>
      <section className="glass plan-panel diet-log" data-tone="mint">
        <header>
          <h2><Utensils size={17} />{t("식사 기록")}</h2>
          {entry.snacks.length < 12 && <button type="button" className="plan-text" disabled={actions.busy}
            onClick={() => edit({ part: "snack", index: -1, nutrition: true })}><Plus size={15} />{t("간식 추가")}</button>}
        </header>
        <div>{entry.foods.map((food, i) => meal(food, i))}
          {entry.snacks.map((food, i) => meal(food, i, true))}
        </div>
      </section>
    </div>
    {editing && <LogEditor {...view} target={editing} close={() => edit(undefined)} />}
    {calculator && <BasalCalculator close={() => show(false)} />}
  </>;
}
