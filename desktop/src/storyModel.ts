import {
  addDays,
  dateFrom,
  dayDiff,
  endOfMonth,
  weekday,
  type HeatMetric,
  type Planner,
} from "./plannerData";
import type { MonthPhotos, PhotoSource } from "./studyPhotos";
import type { FocusScene } from "./FocusScenery";

export const formats = { story: 1920, portrait: 1350, square: 1080 } as const;
export type StoryFormat = keyof typeof formats;
export const periods = {
  today: "오늘",
  week: "이번 주",
  seven: "최근 7일",
  month: "이번 달",
  thirty: "최근 30일",
  custom: "직접 지정",
} as const;
export type Period = keyof typeof periods;
export type Range = { start: string; end: string };
export type StudySummary = Range & { days: Record<string, number> };
export type OrchardCard = {
  kind: "orchard";
  tier: number;
  grape: boolean;
  hyper: number;
  scene?: FocusScene;
  sceneryDays: number;
  oathRank: number;
  space?: { id: string; label: string };
};
export type CalendarCard = {
  kind: "calendar";
  month: string;
  today: string;
  metric: HeatMetric;
  days: Planner["days"];
  photos: MonthPhotos;
  selected: string;
};
export type StoryCard = OrchardCard | CalendarCard;
export type StoryBook = { date: string; index: number; id: string; thumb: string };

export function periodDates(preset: Period, today: string, custom: Range): Range {
  if (preset === "custom") return custom;
  const start =
    preset === "today"
      ? today
      : preset === "week"
        ? addDays(today, -weekday(today))
        : preset === "month"
          ? today.slice(0, 7) + "-01"
          : addDays(today, preset === "seven" ? -6 : -29);
  return { start, end: today };
}
export function validPeriod({ start, end }: Range, today: string) {
  const real = (d: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(+dateFrom(d)) &&
    dateFrom(d).toISOString().slice(0, 10) === d;
  return real(start) && real(end) && start >= "1900-01-01" && start <= end && end <= today;
}
export function calendarSummary(card: CalendarCard): StudySummary {
  const start = card.month + "-01";
  const end = [card.today, endOfMonth(card.month)].sort()[0];
  const days: Record<string, number> = {};
  for (const [day, row] of Object.entries(card.days)) {
    const amount = row[card.metric] ?? 0;
    if (day >= start && day <= end && amount > 0) days[day] = amount;
  }
  return { start, end, days };
}
export function summaryStats(summary: StudySummary) {
  const { days, start, end } = summary;
  const active = Object.entries(days).filter(
    ([day, n]) => day >= start && day <= end && Number.isFinite(n) && n > 0,
  );
  return {
    total: active.reduce((sum, [, n]) => sum + n, 0),
    active: active.length,
    length: dayDiff(start, end) + 1,
    peak: active.reduce((top, [, n]) => Math.max(top, n), 0),
  };
}

export function storyPhotos(card: CalendarCard): StoryBook[] {
  const result: StoryBook[] = [];
  for (const [date, photos] of Object.entries(card.photos)) {
    if (date.startsWith(card.month + "-") && date <= card.today)
      photos.forEach(({ id, thumb }, index) => result.push({ date, index, id, thumb }));
  }
  return result.sort((a, b) =>
    a.date === b.date
      ? a.index - b.index
      : a.date === card.selected
        ? -1
        : b.date === card.selected
          ? 1
          : b.date.localeCompare(a.date),
  );
}

// A short period keeps every date. Longer ranges use equal-sized bins, including empty ones.
export function studyBars(summary: StudySummary) {
  const length = Math.max(1, dayDiff(summary.start, summary.end) + 1);
  const stride = length <= 31 ? 1 : length <= 112 ? 7 : length <= 224 ? 14 : Math.ceil(length / 18);
  const bins = Array.from({ length: Math.ceil(length / stride) }, (_, i) => {
    const start = addDays(summary.start, i * stride);
    return { start, end: addDays(summary.start, Math.min(length - 1, (i + 1) * stride - 1)), seconds: 0 };
  });
  for (const [date, value] of Object.entries(summary.days)) {
    if (value > 0 && Number.isFinite(value) && date >= summary.start && date <= summary.end) {
      const bin = bins[Math.floor(dayDiff(summary.start, date) / stride)];
      if (bin) bin.seconds += value;
    }
  }
  const peak = Math.max(...bins.map((b) => b.seconds));
  // Use one axis unit. Avoid switching between 90m, 135m and 3h on adjacent ticks.
  const candidates = [
    1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 7200, 10800, 14400, 18000, 21600,
    28800, 36000, 54000, 72000, 90000, 108000, 144000, 180000, 252000, 360000, 540000, 720000,
  ];
  const step = !peak
    ? 3600
    : (candidates.find((n) => n * 4 >= peak) ?? Math.ceil(peak / 4 / 360000) * 360000);
  const ticks = peak ? Math.max(2, Math.ceil(peak / step)) : 4;
  return { stride, bins, peak, step, ticks };
}
export function tickLabel(step: number, tick: number) {
  if (!tick) return "0";
  const seconds = tick * step;
  return step % 3600 === 0 || step >= 1800
    ? +(seconds / 3600).toFixed(1) + "h"
    : step % 60 === 0
      ? seconds / 60 + "m"
      : seconds + "s";
}
export function compactTime(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  return n === 0
    ? "0"
    : n < 60
      ? n + "s"
      : Math.floor(n / 3600) + ":" + String(Math.floor(n / 60) % 60).padStart(2, "0");
}

export const themes = [
  {
    id: "rose",
    name: "로즈 밀크",
    paper: "#fff6f3",
    ink: "#50132d",
    dim: "#814156",
    pop: "#ce225c",
    light: "#f8bfd2",
    sky: "#ff83aa",
    flare: "#ffceb5",
    style: "aura",
  },
  {
    id: "pearl",
    name: "진줏빛 오후",
    paper: "#fffcf9",
    ink: "#2b2123",
    dim: "#625151",
    pop: "#ac344c",
    light: "#eeafb9",
    sky: "#ffdfe5",
    flare: "#d3ceba",
    style: "air",
  },
  {
    id: "cherry",
    name: "체리 레드",
    paper: "#89132b",
    ink: "#fff8f1",
    dim: "#ffdadc",
    pop: "#ffacbb",
    light: "#c94559",
    sky: "#e72e36",
    flare: "#540529",
    style: "cover",
  },
  {
    id: "petal",
    name: "라일락",
    paper: "#f2f0ff",
    ink: "#322154",
    dim: "#594b7c",
    pop: "#733bb2",
    light: "#d7bef2",
    sky: "#b1a3fa",
    flare: "#ff9dc9",
    style: "aura",
  },
  {
    id: "blue",
    name: "블루 아워",
    paper: "#152349",
    ink: "#fbfdff",
    dim: "#d4e4ff",
    pop: "#bccaff",
    light: "#505e9a",
    sky: "#020e2f",
    flare: "#6b96eb",
    style: "air",
  },
  {
    id: "butter",
    name: "허니 버터",
    paper: "#fff6cf",
    ink: "#713311",
    dim: "#8c501a",
    pop: "#be4928",
    light: "#ffca75",
    sky: "#fbb544",
    flare: "#f6936c",
    style: "cover",
  },
  {
    id: "tea",
    name: "말차 라테",
    paper: "#f4f6ec",
    ink: "#263d26",
    dim: "#515d3a",
    pop: "#4c682f",
    light: "#cde298",
    sky: "#c4df73",
    flare: "#89b396",
    style: "aura",
  },
  {
    id: "vinyl",
    name: "흑백 필름",
    paper: "#171512",
    ink: "#fffcfa",
    dim: "#e1dcd8",
    pop: "#fff9cf",
    light: "#777265",
    sky: "#34312d",
    flare: "#050403",
    style: "cover",
  },
  {
    id: "ice",
    name: "소다 플로트",
    paper: "#f4fbff",
    ink: "#1e3560",
    dim: "#415b81",
    pop: "#2665d3",
    light: "#a2d7fe",
    sky: "#6fbeff",
    flare: "#9ddece",
    style: "air",
  },
] as const;
export type Theme = (typeof themes)[number];
export const effects = {
  none: "원본",
  glow: "소프트",
  sakura: "꽃잎",
  sparkle: "별빛",
  film: "필름",
  mono: "흑백",
} as const;
export type VisualEffect = keyof typeof effects;
export type StoryContent = {
  origin?: import("./weekOrder").WeekStart;
  dateInk?: (day:string)=>import("./calendarInk").DateInk|undefined;
  card: StoryCard;
  summary: StudySummary;
  theme: Theme;
  format: StoryFormat;
  username: string;
  title: boolean;
  effect: VisualEffect;
  blur: number;
  tint: number;
  zoom: number;
  x: number;
  y: number;
  photo?: PhotoSource;
  covers?: Record<string, PhotoSource>;
};
export const defaultCrop = { blur: 0, tint: 23, zoom: 1, x: 50, y: 50 };
export const fileName = (kind: StoryCard["kind"], range: Range, f: StoryFormat) =>
  "Calix-" +
  (kind === "orchard" ? "Orchard" : "Calendar") +
  "-" +
  range.start +
  (range.start === range.end ? "" : "-" + range.end) +
  "-" +
  f;
