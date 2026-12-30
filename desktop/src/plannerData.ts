import { datePrinter, currentDateEra } from "./dateEra";
import type { Nutrition } from "./nutrition";
import { locale, t } from "./i18n";

export const plannerTabs = ["agenda", "memos", "goals", "daily", "nutrition", "insights", "library", "anki"] as const;
export type PlannerTab = (typeof plannerTabs)[number];
export const colors = ["mint", "sky", "rose", "amber", "iris", "lemon"] as const;
export const colorNames = ["민트", "하늘", "장미", "주황", "보라", "레몬"] as const;
export type Color = (typeof colors)[number];
export const metrics = {
  focus: "집중 시간",
  studyDays: "공부한 날",
  review: "복습 시간",
  pages: "읽은 쪽수",
  books: "완독한 책",
  count: "직접 기록",
  steps: "단계별 목표",
} as const;
export type Metric = keyof typeof metrics;
export type GoalSymbol = "target" | "book" | "graduation" | "coffee" | "sprout" | "languages" | "run" | "music" | "star" | "plane" | "code" | "heart";
export type Goal = {
  icon?: GoalSymbol;
  why?: string;
  id: string;
  title: string;
  color: Color;
  metric: Metric;
  start: string;
  end: string;
  target: number;
  count: number;
  value: number;
  unit: string;
  archived: boolean;
  pinned: boolean;
  steps: { text: string; done: boolean }[];
};
export type Habit = {
  id: string;
  title: string;
  weekdays: number[];
  start: string;
  color: Color;
  archived: boolean;
};
export type Food = { id?: string; menu: string; at: string; nutrition?: Nutrition };
export const skies = {
  sun: "맑음",
  partly: "구름 조금",
  cloud: "흐림",
  rain: "비",
  storm: "뇌우",
  snow: "눈",
  fog: "안개",
  wind: "바람",
};
export type Sky = keyof typeof skies;
export type Dose = {
  medicine: string;
  slot: string;
  name: string;
  at: string;
  state: "taken" | "skipped";
  note: string;
};
export type Medicine = {
  id: string;
  name: string;
  start: string;
  until: string;
  times: string[];
  paused: boolean;
  showName: boolean;
};
export type ReadingKind = "glucose" | "pressure";
export type Alcohol = "" | "yes" | "no";
export type ReadingContext = "" | "fasting" | "before" | "after" | "bedtime";
export type GlucoseUnit = "mg/dL" | "mmol/L";
export type Measurement = { at: string; note: string } & (
  | { kind: "pressure"; systolic: number; diastolic: number; pulse: number | null }
  | { kind: "glucose"; value: number; unit: GlucoseUnit; context: ReadingContext }
);
export type WeeklyReview = { highlight: string; thoughts: string; goal: string };
export type CheckIn = {
  gratitude?: string[];
  energy?: number;
  reflection?: WeeklyReview;
  alcohol: Alcohol;
  readings: Measurement[];
  doses: Dose[];
  night: string;
  id: string;
  bed: string;
  wake: string;
  quality: number;
  meals: number[];
  foods: Food[];
  snacks: Food[];
  checks: string[];
  oneLine: string;
  note: string;
  win: string;
  tomorrow: string;
  weather: Sky | "";
  temperature: number | null;
  mood: number;
  water: number;
};
export const blockModes = {
  study: "공부",
  review: "복습",
  exam: "시험",
  assignment: "과제",
  reading: "독서",
};
export type Mode = keyof typeof blockModes;
export type Block = {
  id: string;
  day: string;
  at: string;
  duration: number;
  title: string;
  subject: string;
  category: Mode;
  done: boolean;
  priority: boolean;
  urgent?: boolean;
  project?: string;
  color: Color;
  note: string;
};
export type StudyLink = Pick<Block, "category" | "title" | "subject"> & {id?:string};
export type StudyLaunch = (item?: StudyLink) => void;
export const shelves = { reading: "읽는 중", later: "읽을 책", finished: "읽은 책" } as const;
export type Shelf = keyof typeof shelves;
export type Book = {
  cover?: string;
  id: string;
  title: string;
  author: string;
  page: number;
  total: number;
  color: Color;
  state: Shelf;
  pinned: boolean;
  finished: string;
  updated: string;
  quotes: number;
};
export type Quote = { id: string; book: string; text: string; day: string; star: boolean; page: number };
export type DailyTotals = Partial<
  Record<"seconds" | "review" | "rest" | "sessions" | "pages" | "books", number>
>;
export type Subject = { title: string; seconds: number };
export type FocusInterval = { start: number; end: number; title: string };
export type Planner = {
  today: string;
  day: string;
  rev: string;
  changed?: string;
  created?: string[];
  blocks: Block[];
  upcomingExams: Block[];
  backlog: Block[];
  recentSubjects: string[];
  goals: Goal[];
  habits: Habit[];
  medicines: Medicine[];
  journal: Record<string, CheckIn>;
  books: Book[];
  favorite: Quote | null;
  days: Record<string, DailyTotals>;
  subjects: Subject[];
  daySubjects: Subject[];
  focusIntervals?: FocusInterval[];
};
export type PlannerMemo = {
  id: string;
  text: string;
  color: Color;
  pinned: boolean;
  updated: string;
};

export type PlannerEntities = {
  memo: PlannerMemo;
  block: Block;
  goal: Goal;
  habit: Habit;
  medicine: Medicine;
  day: CheckIn;
  book: Book & { coverPhoto?: string | null };
  quote: Quote;
};
export type Kind = keyof PlannerEntities;
export type PlanActions = {
  toggleHabit: (id: string) => void;
  setAlcohol: (value: Alcohol) => { done: Promise<void>; failed?: Error } | undefined;
  water: (delta: 1 | -1) => { value: number; done: Promise<void> } | undefined;
  read: (day?: string) => void;
  retry: () => void;
  save: <K extends Kind>(kind: K, item: Partial<PlannerEntities[K]>) => Promise<Planner | null>;
  wake: (origin: string, wake: string) => Promise<Planner | null>;
  schedule: (items: Partial<Block>[]) => Promise<Planner | null>;
  review: (monday: string, reflection: WeeklyReview, items: Partial<Block>[]) => Promise<Planner | null>;
  remove: (kind: Kind, id: string) => Promise<Planner | null>;
  busy: boolean;
  error: string;
  clear: () => void;
};
export type PlanView = { plan: Planner; actions: PlanActions };

export const dateFrom = (day: string) => new Date(day + "T12:00:00Z");
export function addDays(day: string, n: number) {
  const d = dateFrom(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function dayDiff(from: string, to: string) {
  return Math.round((dateFrom(to).getTime() - dateFrom(from).getTime()) / 86400000);
}
export const weekday = (day: string) => (dateFrom(day).getUTCDay() + 6) % 7;
const dateFormats = new Map<string, ReturnType<typeof datePrinter>>();
export function formatDate(day: string, detail: "long" | "small" | "short" = "short") {
  const language = locale();
  const key = language + "/" + detail + (detail === "long" ? currentDateEra() : "");
  let format = dateFormats.get(key);
  if (!format) {
    format = datePrinter({
      month: detail === "small" ? "numeric" : "short",
      day: "numeric",
      timeZone: "UTC",
      ...(detail === "long" ? { year: "numeric", weekday: "short" } : {}),
    }, language, detail === "long" ? currentDateEra() : "gregorian");
    dateFormats.set(key,format);
  }
  return format.format(dateFrom(day));
}
export function endOfMonth(month: string) {
  const [year, n] = month.split("-").map(Number);
  return new Date(Date.UTC(year, n, 0)).toISOString().slice(0, 10);
}
export const numberOf = (n: number) => n.toLocaleString(locale());
export function duration(seconds: number) {
  if (seconds > 0 && seconds < 60) return t("{0}초", [seconds]);
  const hours = Math.floor(seconds / 3600),
    mins = Math.floor(seconds / 60) % 60;
  return [hours ? t("{0}시간", [numberOf(hours)]) : "", mins || !hours ? t("{0}분", [mins]) : ""]
    .filter(Boolean)
    .join(" ");
}
export function goalUnits(g: Goal, n: number) {
  if (g.metric === "focus" || g.metric === "review") return duration(n * 60);
  if (g.metric === "count" && g.unit) return numberOf(n) + " " + g.unit;
  return t(
    g.metric === "studyDays"
      ? "{0}일"
      : g.metric === "pages"
        ? "{0}쪽"
        : g.metric === "books"
          ? "{0}권"
          : "{0}개",
    [numberOf(n)],
  );
}
export function percentage(n: number, total: number) {
  return total > 0 ? Math.max(0, Math.min(100, Math.floor((n / total) * 100))) : 0;
}
export const checkIn = (plan: Planner, day = plan.day): CheckIn =>
  plan.journal[day] ?? {
    id: day,
    alcohol: "",
    readings: [],
    night: "",
    doses: [],
    bed: "",
    wake: "",
    quality: 0,
    meals: [0, 0, 0],
    foods: [0, 1, 2].map(() => ({ menu: "", at: "" })),
    snacks: [],
    checks: [],
    oneLine: "",
    note: "",
    win: "",
    tomorrow: "",
    weather: "",
    temperature: null,
    mood: 0,
    water: 0,
  };
// Calendar days in the desktop engine are in Korea Standard Time.
export const kstClock = (now = Date.now()) => new Date(now + 9 * 3_600_000).toISOString().slice(11, 16);
export const mealLabels = ["아침", "점심", "저녁"];
export const mealStates = ["미기록", "먹음", "거름"];
export function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
export function sleepMinutes({ bed, wake }: Pick<CheckIn, "bed" | "wake">) {
  if (!bed || !wake) return 0;
  return (minutes(wake) - minutes(bed) + 1440) % 1440;
}
export const dueOn = (habit: Habit, day: string) =>
  !habit.archived && habit.start <= day && habit.weekdays.includes(weekday(day));
export function goalStatus(g: Goal, today: string) {
  if (g.archived) return "archive";
  if (g.value >= g.target) return "complete";
  if (g.start > today) return "next";
  if (g.end < today) return "past";
  return "active";
}
export function remainingGoal(g: Goal, today: string) {
  switch (goalStatus(g, today)) {
    case "archive":
      return t("보관함");
    case "complete":
      return t("달성");
    case "next":
      return t("{0}일 뒤 시작", [dayDiff(today, g.start)]);
    case "past":
      return t("기간 종료");
    default:
      return g.end === today ? t("오늘까지") : t("{0}일 남음", [dayDiff(today, g.end)]);
  }
}
export function featuredGoal(plan: Planner) {
  const unarchived = plan.goals.filter((g) => !g.archived);
  return (
    unarchived.find((g) => g.pinned) ??
    unarchived.find((g) => goalStatus(g, plan.today) === "active") ??
    unarchived.find((g) => g.start > plan.today) ??
    unarchived.find((g) => g.value >= g.target)
  );
}
export const heatMetrics = {
  seconds: { name: "집중 시간", limits: [600, 3600, 10800] },
  sessions: { name: "학습 횟수", limits: [2, 3, 5] },
  review: { name: "복습 시간", limits: [300, 900, 3600] },
  pages: { name: "읽은 쪽수", limits: [5, 15, 30] },
  rest: { name: "휴식 시간", limits: [300, 900, 3600] },
} as const;
export type HeatMetric = keyof typeof heatMetrics;
export function heatLevel(value: number, key: HeatMetric) {
  return value <= 0 ? 0 : 1 + heatMetrics[key].limits.filter((n) => value >= n).length;
}
export function metricText(value: number, key: HeatMetric) {
  return key === "sessions"
    ? t("{0}회", [numberOf(value)])
    : key === "pages"
      ? t("{0}쪽", [numberOf(value)])
      : duration(value);
}
export function monthStats(days: Planner["days"], month: string, key: HeatMetric) {
  let sum = 0,
    active = 0,
    best = 0,
    topDay = "";
  for (const [day, row] of Object.entries(days)) {
    if (!day.startsWith(month + "-")) continue;
    const n = row[key] ?? 0;
    if (n > 0) {
      sum += n;
      active++;
      if (n > best || (n === best && day < topDay)) {
        best = n;
        topDay = day;
      }
    }
  }
  return { sum, active, best, topDay, mean: active ? Math.round(sum / active) : 0 };
}
export function routineStats(plan: Planner, habit: Habit, end: string) {
  let done = 0,
    expected = 0,
    consecutive = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(end, -i);
    if (!dueOn(habit, day)) continue;
    expected++;
    if (plan.journal[day]?.checks.includes(habit.id)) done++;
  }
  for (let i = 0; i < 30; i++) {
    const day = addDays(end, -i);
    if (!dueOn(habit, day)) continue;
    if (plan.journal[day]?.checks.includes(habit.id)) consecutive++;
    else if (day !== plan.today) break;
  }
  return { done, expected, consecutive };
}

export function weekDays(day: string) {
  const start = addDays(day, -weekday(day));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
export function clockTime(min: number) {
  return [Math.floor(min / 60), Math.round(min % 60)].map((n) => String(n).padStart(2, "0")).join(":");
}
export function sortedBlocks(plan: Planner, day = plan.day) {
  return plan.blocks
    .filter((b) => b.day === day)
    .sort(
      (a, b) => (a.at || "25:00").localeCompare(b.at || "25:00") || Number(b.priority) - Number(a.priority),
    );
}
export function blockMinutes(items: Block[]) {
  return items.reduce((acc, item) => acc + item.duration, 0);
}
export function blockConflicts(b: Pick<Block, "at" | "duration" | "id">, others: Block[]) {
  if (!b.at || !b.duration) return [];
  const start = minutes(b.at);
  return others.filter(
    (x) =>
      x.id !== b.id &&
      x.at &&
      x.duration > 0 &&
      minutes(x.at) < start + b.duration &&
      minutes(x.at) + x.duration > start,
  );
}
