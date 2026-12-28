import { nutritionDraft, parseNutrition, consumed } from "./nutrition";
import { NutritionFields, amountText } from "./NutritionFields";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  Annoyed,
  Check,
  Clock3,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Coffee,
  Cookie,
  Droplet,
  Frown,
  GlassWater,
  Laugh,
  Meh,
  Moon,
  NotebookPen,
  PenLine,
  Pencil,
  Pill,
  Plus,
  Salad,
  Smile,
  Snowflake,
  Soup,
  Star,
  StickyNote,
  Sun,
  Sunrise,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { WeatherButton } from "./Weather";
import { dateKey } from "./dates";
import { t } from "./i18n";
import { ConfirmRemove, SaveRow, usePlannerDraft } from "./PlannerControls";
import { MeasurementEditor } from "./PlannerHealth";
import { DoseEditor } from "./PlannerMedication";
import { canPair, pendingSleep, updateMeal } from "./dayRecord";
import {
  addDays,
  checkIn,
  duration,
  formatDate,
  kstClock,
  mealLabels,
  mealStates,
  skies,
  sleepMinutes,
  type CheckIn,
  type Food,
  type PlanView,
  type Sky,
} from "./plannerData";

export const mealIcons = [Coffee, Salad, Soup];
const weatherIcons = {
  sun: Sun,
  partly: CloudSun,
  cloud: Cloud,
  rain: CloudRain,
  storm: CloudLightning,
  snow: Snowflake,
  fog: CloudFog,
  wind: Wind,
};
export const moods = [Frown, Annoyed, Meh, Smile, Laugh];
export const moodLabels = ["많이 지침", "울적함", "보통", "좋음", "아주 좋음"];
export const noteNames = {
  oneLine: "오늘의 한 줄",
  win: "잘한 일",
  tomorrow: "내일 할 일",
  note: "하루 메모",
};
export type Moment =
  | { part: "meal" | "snack"; index: number; nutrition?: boolean }
  | {
      part:
        | "weather"
        | "mood"
        | "sleep"
        | "night"
        | "medicine"
        | "glucose"
        | "pressure"
        | "water"
        | keyof typeof noteNames;
    };
type MomentProps = PlanView & { target: Moment; close: () => void };

export function WeatherBadge({ entry }: { entry: CheckIn }) {
  const Weather = entry.weather ? weatherIcons[entry.weather] : CloudSun;
  return (
    <span className="journal-badges">
      <span data-weather={entry.weather}>
        <Weather size={17} />
        {entry.weather ? t(skies[entry.weather]) : t("날씨")}
        {entry.temperature !== null ? " " + entry.temperature + "°C" : ""}
      </span>
    </span>
  );
}
export function MoodBadge({ entry }: { entry: CheckIn }) {
  const Face = moods[entry.mood - 1] ?? Smile;
  return (
    <span className="journal-badges">
      <span className="mood-tag">
        <Face size={17} />
        {entry.mood ? t(moodLabels[entry.mood - 1]) : t("기분")}
      </span>
    </span>
  );
}
function MealInfo({ food }: { food: Food }) {
  const kcal = consumed(food.nutrition, "kcal");
  if (kcal === undefined) return null;
  return <small className="meal-info">{amountText(kcal)} kcal</small>;
}

export function MealLog({ entry, edit }: { entry: CheckIn; edit: (target: Moment) => void }) {
  return (
    <div className="day-dishes">
      {mealIcons.map((Icon, i) => (
        <button
          key={i}
          type="button"
          data-meal={entry.meals[i]}
          onClick={() => edit({ part: "meal", index: i })}
        >
          <span>
            <Icon size={16} />
            {t(mealLabels[i])}
          </span>
          <strong>{entry.foods[i].menu || t(mealStates[entry.meals[i]])}<MealInfo food={entry.foods[i]} /></strong>
          {entry.foods[i].at ? (
            <time>{entry.foods[i].at}</time>
          ) : entry.meals[i] === 0 ? (
            <Plus size={14} />
          ) : (
            <Check size={14} />
          )}
        </button>
      ))}
      {entry.snacks.map((food, index) => (
        <button type="button" key={index} data-meal="1" onClick={() => edit({ part: "snack", index })}>
          <span>
            <Cookie size={16} />
            {t("간식")}
          </span>
          <strong>{food.menu || t("먹음")}<MealInfo food={food} /></strong>
          {food.at ? <time>{food.at}</time> : <Pencil size={13} />}
        </button>
      ))}
      {entry.snacks.length < 12 && (
        <button type="button" onClick={() => edit({ part: "snack", index: -1 })}>
          <span>
            <Cookie size={16} />
            {t("간식")}
          </span>
          <strong>{t("간식 추가")}</strong>
          <Plus size={14} />
        </button>
      )}
    </div>
  );
}
interface Piece {
  title: string;
  body: ReactNode;
  valid?: boolean;
  remove?: ReactNode;
  commit: () => Promise<unknown>;
}

function DishEditor({
  plan,
  actions,
  close,
  target,
}: MomentProps & { target: Extract<Moment, { index: number }> }) {
  const [entry] = useState(() => checkIn(plan));
  const i = target.index;
  const snack = target.part === "snack";
  const [dish, set] = useState<Food>(() =>
    snack ? (entry.snacks[i] ?? {
      id: crypto.randomUUID().replaceAll("-", ""), menu: "", at: entry.id === plan.today ? kstClock() : "",
    }) : entry.foods[i],
  );
  const [draft, setDraft] = useState(() => nutritionDraft(dish.nutrition));
  const { invalid, values } = parseNutrition(draft);
  const food: Food = {
    ...(snack && dish.id ? { id: dish.id } : {}),
    menu: dish.menu, at: dish.at, ...(values ? { nutrition: values } : {}),
  };
  const [state, setState] = useState(snack ? 1 : entry.meals[i] || 1);
  const label = snack ? t("간식") : t(mealLabels[i]);
  const examples = ["예: 달걀 샌드위치, 우유", "예: 제육덮밥, 미역국", "예: 카레, 오이무침"];
  const save = async () => {
    if (!snack) return actions.save("day", { id: entry.id, ...updateMeal(entry, i, state, food) });
    const snacks = i < 0 ? [...entry.snacks, food] : entry.snacks.map((old, k) => (k === i ? food : old));
    return actions.save("day", { id: entry.id, snacks });
  };
  const described = !snack || !!food.menu.trim() || !!food.at;
  const valid = described && (state !== 1 || invalid.size === 0);
  return (
    <PieceDialog fields={[dish.menu, dish.at, draft, state]}
      title={label}
      day={entry.id}
      actions={actions}
      close={close}
      valid={valid}
      commit={save}
      remove={
        snack &&
        i >= 0 && (
          <ConfirmRemove
            actions={actions}
            title={food.menu || label}
            remove={async () => {
              const result = await actions.save("day", {
                id: entry.id,
                snacks: entry.snacks.filter((_, k) => k !== i),
              });
              if (result) close();
              return result;
            }}
          />
        )
      }
      body={
        <>
          {!snack && (
            <div className="plan-filters moment-choice" role="group" aria-label={label}>
              {[1, 2, 0].map((n) => (
                <button
                  key={n}
                  type="button"
                  data-meal={n}
                  aria-pressed={state === n}
                  onClick={() => setState(n)}
                >
                  {t(mealStates[n])}
                </button>
              ))}
            </div>
          )}
          {state === 1 && (
            <>
              <label>
                {t("메뉴")}
                <input
                  aria-label={t("{0} 메뉴", [label])}
                  autoFocus
                  maxLength={160}
                  value={food.menu}
                  onChange={(e) => set({ ...food, menu: e.target.value })}
                  placeholder={t(snack ? "예: 요거트" : examples[i])}
                />
              </label>
              <div className="plan-input">
                <div className="plan-label">
                  <span>{t("먹은 시각")}</span>
                  {entry.id === plan.today && (
                    <button
                      type="button"
                      className="plan-text"
                      onClick={() => set({ ...food, at: kstClock() })}
                    >
                      <Clock3 size={14} />
                      {t("지금")}
                    </button>
                  )}
                </div>
                <input
                  aria-label={t("{0} 시간", [label])}
                  type="time"
                  step={60}
                  value={food.at}
                  onChange={(e) => set({ ...food, at: e.target.value })}
                />
              </div>
              <NutritionFields draft={draft} set={setDraft} expanded={!!target.nutrition || !!food.nutrition} />
              {!described && <small className="plan-hint">{t("메뉴나 식사 시각 중 하나를 입력하세요.")}</small>}
            </>
          )}
        </>
      }
    />
  );
}
function PieceDialog({
  day,
  fields,
  actions,
  close,
  title,
  body,
  remove,
  valid = true,
  commit,
}: Piece & Pick<MomentProps, "close" | "actions"> & { day: string; fields: unknown[] }) {
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (valid && !actions.busy && (await commit())) close();
  };
  const exit = usePlannerDraft(close, actions.busy, fields);
  return (
    <Modal
      title={title}
      className="plan-modal moment-dialog"
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy} onSubmit={save} className="plan-form">
        <div className="moment-date">{formatDate(day, "long")}</div>
        {body}
        <SaveRow actions={actions} close={exit.cancel} valid={valid}>
          {remove}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
function SleepEditor({ entry, patch }: { entry: CheckIn; patch: (row: Partial<CheckIn>) => void }) {
  const { bed, wake, id, quality } = entry;
  const mins = sleepMinutes(entry);
  return (
    <>
      <div className="plan-label">
        <span>
          <Moon size={16} />
          {t("수면")}
        </span>
        <small>{t("기상일 기준")}</small>
      </div>
      <div className="plan-two">
        <label>
          {t("취침")}
          <input
            autoFocus
            aria-label={t("취침")}
            type="time"
            step="60"
            value={bed}
            onChange={(e) => patch({ bed: e.target.value })}
          />
        </label>
        <label>
          {t("기상")}
          <input
            aria-label={t("기상")}
            type="time"
            step="60"
            value={wake}
            onChange={(e) => patch({ wake: e.target.value })}
          />
        </label>
      </div>
      {(bed || wake) && (
        <div className="log-duration">
          <span>
            {mins ? (
              <>
                {formatDate(bed > wake ? addDays(id, -1) : id)} {bed} – {formatDate(id)} {wake}{" "}
                <b>{duration(mins * 60)}</b>
              </>
            ) : bed && wake ? (
              t("취침과 기상 시각을 확인하세요.")
            ) : bed ? (
              t("취침만 기록")
            ) : (
              t("기상만 기록")
            )}
          </span>
          <button
            className="icon-button"
            type="button"
            aria-label={t("수면 기록 지우기")}
            title={t("수면 기록 지우기")}
            onClick={() => patch({ bed: "", wake: "", quality: 0 })}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="plan-label">
        <span>
          <Sunrise size={16} />
          {t("수면 만족도")}
        </span>
        <div className="journal-stars" role="group" aria-label={t("수면 만족도")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              aria-label={t("{0}점", [n])}
              aria-pressed={quality === n}
              data-active={quality >= n}
              onClick={() => patch({ quality: quality === n ? 0 : n })}
            >
              <Star size={20} fill={quality >= n ? "currentColor" : "none"} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
function NightEditor({ plan, actions, close }: MomentProps) {
  const [pending] = useState(() => pendingSleep(plan));
  const [wake, setWake] = useState("");
  const [bed, setBed] = useState(pending?.bed ?? "");
  if (!pending) return null;
  const entry = checkIn(plan);
  const origin = checkIn(plan, pending.origin);
  const changeBed = (value: string) =>
    actions.save("day", { id: origin.id, ...(origin.night ? { night: value } : { bed: value }) });
  const canWake = !entry.bed && !entry.wake;
  const valid = !!bed && (!wake || canPair(entry, pending, wake));
  return (
    <PieceDialog fields={[bed, wake]}
      title={t("취침 기록")}
      day={origin.id}
      actions={actions}
      close={close}
      valid={valid}
      commit={() => (wake ? actions.wake(origin.id, wake) : changeBed(bed))}
      remove={
        <ConfirmRemove
          actions={actions}
          title={t("취침") + " " + pending.bed}
          remove={async () => {
            const result = await changeBed("");
            if (result) close();
            return result;
          }}
        />
      }
      body={
        <>
          <label>
            {t("취침")}
            <input
              type="time"
              step={60}
              disabled={!!wake}
              value={bed}
              onChange={(e) => setBed(e.target.value)}
            />
          </label>
          {canWake && (
            <div className="plan-input">
              <div className="plan-label">
                <span>
                  {formatDate(entry.id)} {t("기상")}
                </span>
                {entry.id === plan.today && (
                  <button
                    type="button"
                    disabled={bed !== pending.bed}
                    className="plan-text"
                    onClick={() => setWake(kstClock())}
                  >
                    {t("지금")}
                  </button>
                )}
              </div>
              <input
                type="time"
                step={60}
                aria-label={t("기상")}
                disabled={bed !== pending.bed}
                value={wake}
                onChange={(e) => setWake(e.target.value)}
              />
              {!valid && <small role="alert">{t("취침과 기상 시각을 확인하세요.")}</small>}
            </div>
          )}
        </>
      }
    />
  );
}

function SingleEntry({ plan, actions, close, target }: MomentProps) {
  const [entry, setEntry] = useState(() => checkIn(plan));
  const { part } = target;
  const patch = (values: Partial<CheckIn>) => setEntry((e) => ({ ...e, ...values }));
  const save = (values: Partial<CheckIn>) => actions.save("day", { id: entry.id, ...values });
  const make = (piece: Piece) => <PieceDialog {...piece} fields={[entry]} day={entry.id} actions={actions} close={close} />;
  if (part === "weather") {
    const { weather, temperature } = entry;
    const valid =
      temperature === null ||
      (Number.isInteger(temperature * 10) && temperature >= -100 && temperature <= 70);
    return make({
      title: t("날씨"),
      valid,
      commit: () => save({ weather, temperature }),
      body: (
        <>
          {entry.id===plan.today && entry.id===dateKey() &&
            <WeatherButton apply={({sky,temperature})=>{
              if (entry.id===dateKey()) patch({weather:sky,temperature});
            }}/>}
          <div className="journal-weather" role="group" aria-label={t("날씨")}>
            {(Object.keys(skies) as Sky[]).map((key) => {
              const Icon = weatherIcons[key];
              return (
                <button
                  type="button"
                  key={key}
                  data-weather={key}
                  aria-pressed={entry.weather === key}
                  onClick={() => patch({ weather: entry.weather === key ? "" : key })}
                >
                  <Icon size={23} />
                  {t(skies[key])}
                </button>
              );
            })}
          </div>
          <label className="journal-temp">
            <span>
              <Thermometer size={16} />
              {t("기온")}
            </span>
            <input
              type="number"
              aria-label={t("기온")}
              min={-100}
              max={70}
              step="0.1"
              placeholder="—"
              value={entry.temperature ?? ""}
              onChange={(e) => patch({ temperature: e.target.value === "" ? null : e.target.valueAsNumber })}
            />
            <span>°C</span>
          </label>
          {!valid && <small role="alert">{t("기온을 확인하세요.")}</small>}
        </>
      ),
    });
  }
  if (part === "mood")
    return make({
      title: t("기분"),
      commit: () => save({ mood: entry.mood }),
      body: (
        <div className="journal-moods" role="group" aria-label={t("오늘의 기분")}>
          {moods.map((Icon, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={entry.mood === i + 1}
              onClick={() => patch({ mood: entry.mood === i + 1 ? 0 : i + 1 })}
            >
              <Icon size={24} />
              {t(moodLabels[i])}
            </button>
          ))}
        </div>
      ),
    });
  if (part === "sleep") {
    const { bed, wake, quality } = entry;
    const valid = !bed || bed !== wake;
    return make({
      title: t("수면 기록"),
      valid,
      commit: () => save({ bed, wake, quality }),
      body: <SleepEditor entry={entry} patch={patch} />,
    });
  }
  if (part === "water")
    return make({
      title: t("물"),
      commit: () => save({ water: entry.water }),
      body: (
        <label>
          {t("마신 물")}
          <input
            type="number"
            min={0}
            max={99}
            step={1}
            value={entry.water || ""}
            placeholder="0"
            onChange={(e) => patch({ water: Number(e.target.value) })}
          />
        </label>
      ),
    });
  if (part === "oneLine") {
    return make({
      title: entry.id === plan.today ? t("오늘의 한 줄") : t("{0}의 한 줄", [formatDate(entry.id)]),
      commit: () => save({ oneLine: entry.oneLine }),
      valid: entry.oneLine.trim() !== checkIn(plan, entry.id).oneLine,
      body: (
        <div className="memo-one-line">
          <input
            autoFocus
            type="text"
            aria-label={t("한 줄 기록")}
            maxLength={80}
            placeholder={t("한 줄 작성")}
            value={entry.oneLine}
            onChange={(e) => patch({ oneLine: e.target.value.replace(/[\u0085\u2028\u2029]/g, " ") })}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (!/[\r\n\t\u0085\u2028\u2029]/.test(pasted)) return;
              e.preventDefault();
              const field = e.currentTarget;
              const start = field.selectionStart ?? field.value.length;
              const end = field.selectionEnd ?? start;
              const text = pasted
                .replace(/[\r\n\t\u0085\u2028\u2029]+/g, " ")
                .slice(0, field.maxLength - field.value.length + end - start)
                .replace(/[\uD800-\uDBFF]$/, "");
              field.setRangeText(text, start, end, "end");
              patch({ oneLine: field.value });
            }}
          />
          <small>{entry.oneLine.length} / 80</small>
        </div>
      ),
    });
  }
  if (part in noteNames) {
    const key = part as keyof typeof noteNames;
    return make({
      title: t(noteNames[key]),
      commit: () => save({ [key]: entry[key] }),
      body: (
        <textarea
          aria-label={t(noteNames[key])}
          autoFocus
          rows={4}
          maxLength={key === "note" ? 600 : 320}
          value={entry[key]}
          onChange={(e) => patch({ [key]: e.target.value })}
        />
      ),
    });
  }
  return null;
}
export function LogEditor(props: MomentProps) {
  const { target } = props;
  if (target.part === "glucose" || target.part === "pressure")
    return <MeasurementEditor {...props} target={{ part: target.part }} />;
  if (target.part === "medicine") return <DoseEditor {...props} />;
  if (target.part === "night") return <NightEditor {...props} />;
  if ("index" in target) return <DishEditor {...props} target={target} />;
  return <SingleEntry {...props} />;
}

export function MomentChoices({
  onPick,
  addMemo,
}: {
  onPick: (target: Moment) => void;
  addMemo: () => void;
}) {
  return (
    <>
      <div className="memo-quick">
        <button type="button" onClick={addMemo}>
          <StickyNote size={16} />
          {t("메모 추가")}
        </button>
        <button type="button" onClick={() => onPick({ part: "oneLine" })}>
          <PenLine size={16} />
          {t("한 줄 기록")}
        </button>
      </div>
      <div className="moment-grid">
        {mealIcons.map((Icon, index) => (
          <button key={index} type="button" data-tone="amber" onClick={() => onPick({ part: "meal", index })}>
            <Icon size={20} />
            {t(mealLabels[index])}
          </button>
        ))}
        <button type="button" data-tone="lemon" onClick={() => onPick({ part: "snack", index: -1 })}>
          <Cookie size={20} />
          {t("간식")}
        </button>
        <button type="button" data-tone="sky" onClick={() => onPick({ part: "glucose" })}>
          <Droplet size={20} />
          {t("혈당")}
        </button>
        <button type="button" data-tone="rose" onClick={() => onPick({ part: "pressure" })}>
          <Activity size={20} />
          {t("혈압")}
        </button>
        <button type="button" data-tone="rose" onClick={() => onPick({ part: "medicine" })}>
          <Pill size={20} />
          {t("약 복용")}
        </button>
        <button type="button" data-tone="sky" onClick={() => onPick({ part: "water" })}>
          <GlassWater size={20} />
          {t("물")}
        </button>
        <button type="button" data-tone="iris" onClick={() => onPick({ part: "sleep" })}>
          <Moon size={20} />
          {t("수면")}
        </button>
        <button type="button" data-tone="mint" onClick={() => onPick({ part: "weather" })}>
          <CloudSun size={20} />
          {t("날씨")}
        </button>
        <button type="button" data-tone="amber" onClick={() => onPick({ part: "mood" })}>
          <Smile size={20} />
          {t("기분")}
        </button>
        <button type="button" data-tone="mint" onClick={() => onPick({ part: "note" })}>
          <NotebookPen size={20} />
          {t("하루 메모")}
        </button>
      </div>
    </>
  );
}
