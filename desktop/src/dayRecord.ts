import {
  addDays,
  checkIn,
  kstClock,
  type CheckIn,
  type Dose,
  type Medicine,
  type Planner,
  type Food,
  type ReadingKind,
} from "./plannerData";

export type DailySlot = { key: string; dose: Dose; index: number };
export function scheduleFor(m: Medicine, day: string) {
  return !m.paused && m.start <= day && (!m.until || m.until >= day);
}

export const emptyDose = (at = ""): Dose => ({
  medicine: "",
  slot: "",
  at,
  state: "taken",
  name: "",
  note: "",
});

// Each log carries its own name and time. A retired schedule must not hide it.
export function dailyDoses(day: string, medicines: Medicine[], doses: Dose[]): DailySlot[] {
  const result = doses.map((dose, index) => ({
    key: dose.medicine ? dose.medicine + "@" + dose.slot : "once@" + index,
    dose,
    index,
  }));
  const logged = new Set(result.map((row) => row.key));
  for (const m of medicines) {
    if (!scheduleFor(m, day)) continue;
    for (const slot of m.times) {
      const key = m.id + "@" + slot;
      if (!logged.has(key))
        result.push({ key, index: -1, dose: { ...emptyDose(), slot, name: m.name, medicine: m.id } });
    }
  }
  const time = ({ dose }: DailySlot) => dose.slot || dose.at || "99:99";
  return result.sort((a, b) => time(a).localeCompare(time(b)));
}

export function updateDose(doses: Dose[], index: number, value: Dose | null) {
  if (!value) return doses.filter((_, i) => i !== index);
  const dose = value.state === "skipped" ? { ...value, at: "" } : value;
  return index < 0 ? [...doses, dose] : doses.map((old, i) => (i === index ? dose : old));
}
export function updateMeal(entry: CheckIn, index: number, state: number, food: Food) {
  return {
    meals: entry.meals.map((n, i) => (i === index ? state : n)),
    foods: entry.foods.map((v, i) => (i === index ? (state === 1 ? food : { menu: "", at: "" }) : v)),
  };
}

export function pendingSleep(plan: Planner) {
  const entry = checkIn(plan);
  if (entry.night) return { origin: entry.id, bed: entry.night };
  if (entry.wake || entry.bed) return null;
  const yesterday = checkIn(plan, addDays(plan.day, -1));
  const bed = yesterday.night || (!yesterday.wake && yesterday.bed);
  return bed ? { origin: yesterday.id, bed } : null;
}
export function canPair(entry: CheckIn, sleep: ReturnType<typeof pendingSleep>, at = kstClock()) {
  if (!sleep || !at || entry.bed || entry.wake) return false;
  return sleep.origin === entry.id ? sleep.bed < at : sleep.bed > at;
}

// Keep source indexes stable so editing a sorted or filtered row updates just that reading.
export function readingHistory(plan: Planner, period: number, kind: ReadingKind | "all" = "all") {
  const start = addDays(plan.day, 1 - period);
  return Object.values(plan.journal)
    .filter((day) => day.id >= start && day.id <= plan.day && day.readings.length)
    .sort((a, b) => b.id.localeCompare(a.id))
    .flatMap((day) =>
      day.readings
        .map((row, index) => ({ day: day.id, row, index }))
        .filter(({ row }) => kind === "all" || row.kind === kind)
        .sort((a, b) => b.row.at.localeCompare(a.row.at) || b.index - a.index),
    );
}
