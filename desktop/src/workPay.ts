import { addDays, weekday } from "./plannerData";
import type { Snapshot } from "./types";

export const rateLabels = { minimum: "최저시급", campus: "국가근로 교내", offsite: "국가근로 교외" };
export type RateKind = keyof typeof rateLabels;
export type Range = { from: string; to: string };
export type Basis = "hour" | "day" | "week" | "month";
export type Span = { start: string; end: string; pause: number };
export type Terms = Span & {
  from: string;
  basis: Basis;
  amount: number;
  minimum: boolean;
  scale?: RateKind;
  deduction: number; // hundredths of one percent
  holiday: "auto" | "included" | "none";
  days: number;
  normalDays: number;
};
export type Job = {
  id: string;
  name: string;
  kind: "job" | "scholarship";
  terms: Terms[];
  archived: boolean;
};
export type Overtime = Span & { pauseAt: number; factor: number; rate: number };
export type Reason = "" | "deleted" | "cancelled" | "sick";
export type Shift = Span & {
  id: string;
  job: string;
  day: string;
  pauseAt: number; // offset from the start, for a break across midnight
  overtime: Overtime | null;
  adjustment: number;
  done: boolean;
  cover: boolean;
  reason: Reason;
  note: string;
};
export type Rates = Record<string, number>;
export type WorkData = { rev: string; rates: Rates; jobs: Job[]; shifts: Shift[] };
export type Change =
  | { job: Job }
  | { shifts: Shift[] }
  | { editShifts: Shift[] }
  | { addShifts: Shift[] }
  | { rate: { year: string; value: number | null } };
export const shiftTags = { work: "근무", part: "알바", cover: "대타" } as const;
export type ShiftTag = keyof typeof shiftTags;
export function shiftTag(shift: Shift, owner?: Job): ShiftTag {
  if (shift.cover) return "cover";
  return owner?.kind === "job" ? "part" : "work";
}
export function shiftsByTag(rows: readonly Shift[], owners: ReadonlyMap<string, Job>) {
  const groups: Record<ShiftTag, Shift[]> = { work: [], part: [], cover: [] };
  for (const row of rows) groups[shiftTag(row, owners.get(row.job))].push(row);
  return (Object.keys(groups) as ShiftTag[])
    .filter((tag) => groups[tag].length > 0)
    .map((tag) => ({ tag, rows: groups[tag] }));
}

export const basisLabels = { hour: "시급", day: "일급", week: "주급", month: "월급" };
export const reasonLabels = { deleted: "삭제", cancelled: "근무 취소", sick: "병가" };
export const firstDay = "1900-01-01";
export const lastDay = "2200-12-31";
export const newId = () => crypto.randomUUID().replaceAll("-", "");
export const defaultTerms = (): Terms => ({
  from: firstDay,
  basis: "hour",
  minimum: true,
  amount: 0,
  holiday: "auto",
  deduction: 0,
  days: 3,
  normalDays: 5,
  start: "16:00",
  end: "21:30",
  pause: 30,
});
const integer = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
export const won = (value: number) => integer.format(value) + "원";
export const formatMinutes = (n: number) => {
  const m = Math.round(n);
  return [m >= 60 ? Math.floor(m / 60) + "시간" : "", m % 60 || !m ? (m % 60) + "분" : ""]
    .filter(Boolean)
    .join(" ");
};
export const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const clock = (n: number) =>
  [Math.floor(n / 60) % 24, n % 60].map((v) => String(v).padStart(2, "0")).join(":");
export const elapsed = (s: Span) => (minute(s.end) - minute(s.start) + 1440) % 1440;
export const paid = (s: Span) => elapsed(s) - s.pause;
export const midpoint = (s: Span) => Math.max(0, Math.floor(paid(s) / 2));
export const shiftEnd = (s: Shift) => s.overtime?.end ?? s.end;
export const shiftLabel = (s: Shift) => s.start + "–" + (shiftEnd(s) <= s.start ? "익일 " : "") + shiftEnd(s);
export const termsOn = (job: Job, day: string) => {
  for (let i = job.terms.length - 1; i > 0; i--) if (job.terms[i].from <= day) return job.terms[i];
  return job.terms[0];
};
export function withTerms(job: Job, term: Terms): Job {
  const terms = job.terms
    .filter((v) => v.from !== term.from)
    .concat(term)
    .sort((a, b) => a.from.localeCompare(b.from));
  return { ...job, terms };
}
export function newShift(job: Job, day: string, id: string = newId()): Shift {
  const { start, end, pause } = termsOn(job, day);
  return {
    id,
    job: job.id,
    day,
    start,
    end,
    pause,
    pauseAt: midpoint({ start, end, pause }),
    overtime: null,
    adjustment: 0,
    done: false,
    cover: false,
    reason: "",
    note: "",
  };
}

// Minimum Wage Commission, https://www.minimumwage.go.kr/minWage/policy/decisionMain.do
// Through 2005 the rate could change on 1 September rather than 1 January.
const ratesByYear: Rates = {
  1989: 600,
  1990: 690,
  1991: 820,
  1992: 925,
  1993: 1005,
  1994: 1085,
  1995: 1170,
  1996: 1275,
  1997: 1400,
  1998: 1485,
  1999: 1525,
  2000: 1600,
  2001: 1865,
  2002: 2100,
  2003: 2275,
  2004: 2510,
  2005: 2840,
  2006: 3100,
  2007: 3480,
  2008: 3770,
  2009: 4000,
  2010: 4110,
  2011: 4320,
  2012: 4580,
  2013: 4860,
  2014: 5210,
  2015: 5580,
  2016: 6030,
  2017: 6470,
  2018: 7530,
  2019: 8350,
  2020: 8590,
  2021: 8720,
  2022: 9160,
  2023: 9620,
  2024: 9860,
  2025: 10030,
  2026: 10320,
  2027: 10700,
};
export function minimumOn(day: string, overrides: Rates = {}): number | undefined {
  const year = Number(day.slice(0, 4));
  return (
    overrides[year] ?? ratesByYear[year + (year >= 1994 && year <= 2005 && day.slice(5, 7) >= "09" ? 1 : 0)]
  );
}
// Korea Student Aid Foundation, 국가근로장학금 지원금액. A grant rate
// is independent of statutory wages, even when the numbers coincide.
const grants: Record<string, number> = {
  "2024:campus": 9860,
  "2024:offsite": 12220,
  "2025:campus": 10030,
  "2025:offsite": 12430,
  "2026:campus": 10320,
  "2026:offsite": 12790,
  // University notice https://khcu.ac.kr/notice/detail.do?page=1&seq=200385871
  "2027:campus": 10700,
  "2027:offsite": 12790,
};
export function readRateCode(code: string) {
  const [year, scale] = code.split(":");
  return { day: year + "-01-01", scale: (scale ?? "minimum") as RateKind };
}
export const rateCode = (day: string, kind: RateKind = "minimum") =>
  day.slice(0, 4) + (kind === "minimum" ? "" : ":" + kind);
export function annualRate(day: string, rates: Rates = {}, scale: RateKind = "minimum"): number | undefined {
  const code = rateCode(day, scale);
  return scale === "minimum" ? minimumOn(day, rates) : (rates[code] ?? grants[code]);
}
export const monthRange = (month: string): Range => ({
  from: month + "-01",
  to: addDays(addDays(month + "-01", 32).slice(0, 7) + "-01", -1),
});
export const decimal = (n: number) => Math.round(n * 100) / 100;
export const monthWeeks = 365 / 7 / 12;
export function hours(t: Terms) {
  const daily = paid(t) / 60,
    weekly = daily * t.days;
  const scheduled = Math.min(Math.min(daily, 8) * t.days, 40);
  // Fixed repeating contract, one paid rest day per qualifying full week.
  const rest = scheduled >= 15 ? Math.min(8, scheduled / t.normalDays) : 0;
  const included = t.holiday === "included" ? rest : 0;
  const weeklyPaid = weekly + included;
  const monthlyPaid = weeklyPaid === 48 && weekly === 40 ? 209 : weeklyPaid * monthWeeks;
  return { daily, weekly, scheduled, rest, weeklyPaid, monthlyPaid };
}
export function hourly(t: Terms, day: string, rates: Rates) {
  if (t.minimum) return annualRate(day, rates, t.scale);
  if (t.basis === "hour") return t.amount;
  const h = hours(t);
  const divisor =
    t.basis === "day" ? h.weeklyPaid / t.days : t.basis === "week" ? h.weeklyPaid : h.monthlyPaid;
  return divisor > 0 ? t.amount / divisor : 0;
}

// Keep a deliberate opt-out (including work-study grants) when comparing units.
// Weekly/monthly equivalents include paid rest only if the contract does.
export function changeBasis(t: Terms, basis: Basis, rate: number): Terms {
  if (t.basis === basis) return t;
  const holiday = t.holiday === "none" ? "none" : basis === "week" || basis === "month" ? "included" : "auto";
  const next: Terms = { ...t, basis, holiday, minimum: false, scale: "minimum" };
  const h = hours(next);
  const paidHours =
    basis === "hour" ? 1 : basis === "day" ? h.daily : basis === "week" ? h.weeklyPaid : h.monthlyPaid;
  return { ...next, amount: Number.isFinite(paidHours) ? Math.max(0, Math.round(rate * paidHours)) : 0 };
}

type Sums = { base: number; overtime: number; holiday: number; adjustment: number; deduction: number };
const zero = (): Sums => ({ base: 0, overtime: 0, holiday: 0, adjustment: 0, deduction: 0 });
function amounts(total: Sums) {
  const gross = Math.round(total.base + total.holiday + total.overtime + total.adjustment);
  const holiday = Math.round(total.holiday),
    overtime = Math.round(total.overtime);
  const deduction = Math.max(0, Math.round(total.deduction));
  return {
    base: gross - holiday - overtime - total.adjustment,
    holiday,
    overtime,
    adjustment: total.adjustment,
    gross,
    deduction,
    net: gross - deduction,
  };
}
export type Amounts = ReturnType<typeof amounts>;
export function estimate(
  t: Terms,
  day: string,
  rates: Rates,
  unit: "day" | "week" | "month" = "month",
  extraMinutes = 0,
  factor = 150,
): Amounts | null {
  const h = hours(t),
    rate = hourly(t, day, rates);
  if (rate === undefined || !Number.isFinite(rate) || h.daily <= 0) return null;
  const weekly =
    t.basis === "month"
      ? t.amount / monthWeeks
      : t.basis === "week"
        ? t.amount
        : t.basis === "day"
          ? t.amount * t.days
          : h.weekly * rate;
  const scale = unit === "day" ? 1 / t.days : unit === "week" ? 1 : monthWeeks;
  const holiday = t.holiday === "auto" ? h.rest * rate * scale : 0;
  let base = weekly * scale;
  if (unit === "month" && t.basis === "month") base = t.amount;
  // The published full-time monthly reference uses 209 paid hours.
  const includesRest = t.holiday === "auto" || (t.holiday === "included" && t.basis !== "hour");
  if (unit === "month" && h.weekly === 40 && h.rest === 8 && includesRest && t.basis !== "month")
    base = 209 * rate - holiday;
  const overtime = ((extraMinutes / 60) * rate * factor) / 100;
  return amounts({
    base,
    holiday,
    overtime,
    adjustment: 0,
    deduction: ((base + holiday + overtime) * t.deduction) / 10000,
  });
}

type Window = { from: number; to: number };
export function periods(s: Shift) {
  const from = minute(s.start);
  const spans: Window[] = [{ from, to: from + elapsed(s) }];
  if (s.overtime) {
    const next = minute(s.overtime.start) + (s.overtime.start < s.start ? 1440 : 0);
    spans.push({ from: next, to: next + elapsed(s.overtime) });
  }
  return spans;
}
export function validWorkDay(day: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < firstDay || day > lastDay) return false;
  const stamp = Date.parse(day);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(day);
}
export const workClock = (s: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
export function shiftError(s: Shift) {
  const valid = (p: Span & { pauseAt: number }) =>
    Number.isInteger(p.pause) &&
    p.pause >= 0 &&
    paid(p) > 0 &&
    Number.isInteger(p.pauseAt) &&
    p.pauseAt >= 0 &&
    p.pauseAt <= paid(p);
  if (!validWorkDay(s.day)) return "근무일을 확인하세요.";
  if (!workClock(s.start) || !workClock(s.end)) return "출퇴근 시각을 확인하세요.";
  if (Array.from(s.note).length > 240) return "메모는 240자까지 입력할 수 있습니다.";
  if (!elapsed(s)) return "출퇴근 시각을 다르게 설정하세요.";
  if (!valid(s)) return "휴게 시간과 위치를 확인하세요.";
  if (!Number.isInteger(s.adjustment) || Math.abs(s.adjustment) > 99_999_999) return "조정액을 확인하세요.";
  if (s.overtime) {
    const [a, b] = periods(s);
    if (!workClock(s.overtime.start) || !workClock(s.overtime.end)) return "연장 시각을 확인하세요.";
    if (!valid(s.overtime)) return "연장 시각과 휴게 시간을 확인하세요.";
    if (b.from < a.to) return "연장근무가 정규 근무와 겹칩니다.";
    if (b.to - a.from > 1440) return "출근부터 연장 종료까지 24시간을 넘길 수 없습니다.";
    if (
      !Number.isInteger(s.overtime.factor) ||
      s.overtime.factor < 100 ||
      s.overtime.factor > 500 ||
      !Number.isInteger(s.overtime.rate) ||
      s.overtime.rate < 0 ||
      s.overtime.rate > 9999999
    )
      return "연장 배율과 시급을 확인하세요.";
  }
  return "";
}
export function overlap(existing: Shift[], incoming: Shift[]): Shift | undefined {
  const replacing = new Set(incoming.map((s) => s.id));
  const intervals: { a: number; b: number; shift: Shift; next: boolean }[] = [];
  function append(shift: Shift, next: boolean) {
    if (shift.reason) return;
    const day = Date.parse(shift.day) / 60000;
    for (const span of periods(shift)) intervals.push({ a: day + span.from, b: day + span.to, shift, next });
  }
  existing.forEach((s) => {
    if (!replacing.has(s.id)) append(s, false);
  });
  incoming.forEach((s) => append(s, true));
  intervals.sort((a, b) => a.a - b.a);
  for (let i = 1; i < intervals.length; i++) {
    const a = intervals[i - 1],
      b = intervals[i];
    if (a.b > b.a) return a.next ? b.shift : a.shift;
  }
}
export function courseConflicts(
  data: Pick<Snapshot, "security" | "offDays" | "sessions" | "mainTerm" | "holidays">,
  s: Shift,
) {
  const hits: { day: string; course: Snapshot["sessions"][number] }[] = [];
  if (data.security?.policy.timetable) return hits;
  const slots = periods(s);
  for (const offset of [0, 1]) {
    if (offset && !slots.some((p) => p.to > 1440)) break;
    const day = offset ? addDays(s.day, 1) : s.day;
    const dow = weekday(day);
    if (data.offDays.includes(dow) || data.holidays[day]) continue;
    for (const session of data.sessions) {
      if (
        session.semester !== data.mainTerm ||
        session.day !== dow ||
        session.is_online ||
        !session.start_time ||
        !session.end_time
      )
        continue;
      const a = minute(session.start_time) + offset * 1440,
        b = minute(session.end_time) + offset * 1440;
      if (slots.some((p) => p.from < b && p.to > a)) hits.push({ course: session, day });
    }
  }
  return hits.sort(
    (a, b) => a.day.localeCompare(b.day) || a.course.start_time.localeCompare(b.course.start_time),
  );
}
export function findCourseConflict(data: Parameters<typeof courseConflicts>[0], s: Shift) {
  return courseConflicts(data, s)[0];
}
export function courseConflict(data: Parameters<typeof findCourseConflict>[0], s: Shift) {
  return findCourseConflict(data, s)?.course;
}
export function repeatDays(first: string, end: string, weekdays: number[]) {
  const result: string[] = [];
  if (!weekdays.length || !validWorkDay(first) || !validWorkDay(end) || first > end) return result;
  for (let day = first; day <= end; day = addDays(day, 1)) {
    if (weekdays.includes(weekday(day))) result.push(day);
    if (day >= lastDay) break;
  }
  return result;
}

// Split only hourly earnings at midnight. A fixed payment belongs to exactly one pay period.
function split(s: Span & { pauseAt: number }, start: number) {
  const stop = start + elapsed(s);
  const restStart = start + s.pauseAt,
    restEnd = restStart + s.pause;
  const segments: { offset: number; minutes: number }[] = [];
  for (let offset = 0; offset <= 1; offset++) {
    const lo = Math.max(offset * 1440, start),
      hi = Math.min(stop, (offset + 1) * 1440);
    const minutes = hi - lo - Math.max(0, Math.min(restEnd, hi) - Math.max(restStart, lo));
    if (minutes > 0) segments.push({ offset, minutes });
  }
  return segments;
}

export function workedDates(s: Shift, range?: Range): Range | undefined {
  if (range && s.day > range.to) return;
  let from = s.day,
    to = s.day;
  const spans = periods(s);
  if (spans.at(-1)!.to > 1440) {
    const offsets = split(s, spans[0].from);
    if (s.overtime) offsets.push(...split(s.overtime, spans[1].from));
    if (offsets.at(-1)?.offset) to = addDays(s.day, 1);
    if (offsets[0]?.offset) from = to;
  }
  if (!range) return { from, to };
  if (to < range.from || from > range.to) return;
  return { from: from < range.from ? range.from : from, to: to > range.to ? range.to : to };
}

export function shiftParts(job: Job, s: Shift, rates: Rates) {
  const parts: {
    day: string;
    minutes: number;
    extra: boolean;
    amount: number | undefined;
    rate: number | undefined;
  }[] = [];
  const spans = periods(s);
  const entries = s.overtime ? [s, s.overtime] : [s];
  for (const [i, span] of entries.entries()) {
    for (const p of split(span, spans[i].from)) {
      const day = p.offset ? addDays(s.day, 1) : s.day;
      const t = termsOn(job, day);
      const factor = i ? s.overtime!.factor / 100 : 1;
      const rate = (i && s.overtime?.rate) || hourly(t, day, rates);
      parts.push({
        day,
        minutes: p.minutes,
        extra: i === 1,
        rate,
        amount: rate === undefined ? undefined : ((rate * p.minutes) / 60) * factor,
      });
    }
  }
  return parts;
}

export type PayLine = {
  job: Job;
  total: Amounts;
  earned: number;
  minutes: number;
  extraMinutes: number;
  missing: string[];
  weeks: { day: string; eligible: boolean; paid: number; days: number; expected: number }[];
};
type Totals = Omit<PayLine, "job" | "weeks">;
type YearTotal = Totals & { year: string; rates: number[] };
function blankTotal(): Totals {
  return { total: amounts(zero()), earned: 0, minutes: 0, extraMinutes: 0, missing: [] };
}
function accumulate(to: Totals, from: Totals) {
  for (const key of Object.keys(to.total) as (keyof Amounts)[]) to.total[key] += from.total[key];
  to.earned += from.earned;
  to.minutes += from.minutes;
  to.extraMinutes += from.extraMinutes;
  for (const code of from.missing) if (!to.missing.includes(code)) to.missing.push(code);
}
type Bucket = {
  projected: Sums;
  worked: Sums;
  minutes: number;
  extraMinutes: number;
  missing: Set<string>;
  rates: Set<number>;
  weeks: PayLine["weeks"];
};

// Aggregate once per workplace per payment month. The all-time result therefore
// agrees with adding the rounded monthly statements, including across New Year.
export function payPeriod(data: WorkData, range?: Range, filter = "") {
  const result = blankTotal();
  const byYear = new Map<string, YearTotal>();
  const lines: PayLine[] = [];
  const inRange = (day: string) => !range || (day >= range.from && day <= range.to);
  const rowsByJob = new Map<string, Shift[]>();
  const from = range && range.from.slice(0, 7) + "-01";
  const start = from && addDays(from, -6);
  const end = range && monthRange(range.to.slice(0, 7)).to;
  let first = "",
    last = "",
    count = 0;
  for (const s of data.shifts) {
    if (s.reason || (filter && filter !== s.job) || (start && s.day < start) || (end && s.day > end))
      continue;
    const rows = rowsByJob.get(s.job) ?? [];
    rows.push(s);
    rowsByJob.set(s.job, rows);
    const dates = workedDates(s, range);
    if (dates) {
      count++;
      if (!first || dates.from < first) first = dates.from;
      if (dates.to > last) last = dates.to;
    }
  }
  for (const job of data.jobs) {
    const rows = rowsByJob.get(job.id);
    if (!rows) continue;
    const months = new Map<string, Bucket>();
    const fixed = new Map<string, Shift[]>(),
      weeks = new Map<string, Shift[]>();
    function group(map: Map<string, Shift[]>, key: string, row: Shift) {
      const entries = map.get(key) ?? [];
      entries.push(row);
      map.set(key, entries);
    }
    function bucket(day: string) {
      const month = day.slice(0, 7);
      let b = months.get(month);
      if (!b) {
        b = {
          projected: zero(),
          worked: zero(),
          minutes: 0,
          extraMinutes: 0,
          missing: new Set(),
          rates: new Set(),
          weeks: [],
        };
        months.set(month, b);
      }
      return b;
    }
    function add(
      b: Bucket,
      field: Exclude<keyof Sums, "deduction">,
      value: number,
      term: Terms,
      done: boolean,
    ) {
      for (const target of done ? [b.projected, b.worked] : [b.projected]) {
        target[field] += value;
        target.deduction += (value * term.deduction) / 10000;
      }
    }
    for (const s of rows.sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start))) {
      const t = termsOn(job, s.day);
      const sunday = addDays(s.day, 6 - weekday(s.day));
      if (inRange(sunday)) group(weeks, sunday, s);
      if (t.basis !== "hour") {
        const stamp = t.basis === "week" ? sunday : t.basis === "month" ? s.day.slice(0, 7) : s.day;
        group(fixed, t.basis + "-" + stamp, s);
      }
      if (inRange(s.day) && s.adjustment) add(bucket(s.day), "adjustment", s.adjustment, t, s.done);
      for (const p of shiftParts(job, s, data.rates)) {
        if (!inRange(p.day)) continue;
        const b = bucket(p.day);
        if (p.extra) b.extraMinutes += p.minutes;
        else b.minutes += p.minutes;
        if (t.basis !== "hour" && !p.extra) continue;
        const terms = termsOn(job, p.day);
        if (p.amount === undefined) {
          b.missing.add(rateCode(p.day, terms.scale));
          continue;
        }
        if (p.rate !== undefined) b.rates.add(Math.round(p.rate));
        add(b, p.extra ? "overtime" : "base", p.amount, terms, s.done);
      }
    }
    for (const entries of fixed.values()) {
      const first = entries[0].day;
      const t = termsOn(job, first);
      const day = t.basis === "week" ? addDays(first, 6 - weekday(first)) : first;
      if (inRange(day))
        add(
          bucket(day),
          "base",
          t.amount,
          t,
          entries.every((s) => s.done),
        );
    }
    for (const [day, entries] of weeks) {
      const t = termsOn(job, day);
      if (t.holiday !== "auto") continue;
      const regular = entries.filter((s) => !s.cover);
      const days = new Set(regular.map((s) => s.day)).size;
      const h = hours(t);
      const eligible = h.rest > 0 && days >= t.days;
      const rate = hourly(t, day, data.rates);
      const b = bucket(day);
      if (eligible && rate === undefined) b.missing.add(rateCode(day, t.scale));
      const value = eligible && rate !== undefined ? rate * h.rest : 0;
      if (value)
        add(
          b,
          "holiday",
          value,
          t,
          regular.every((s) => s.done),
        );
      b.weeks.push({ day, eligible, paid: Math.round(value), days, expected: t.days });
    }
    const line: PayLine = { job, ...blankTotal(), weeks: [] };
    for (const [month, b] of months) {
      const total = amounts(b.projected);
      if (!b.minutes && !b.extraMinutes && !total.gross && !b.missing.size) continue;
      const statement: Totals = {
        total,
        earned: amounts(b.worked).net,
        minutes: b.minutes,
        extraMinutes: b.extraMinutes,
        missing: [...b.missing],
      };
      const year = month.slice(0, 4);
      const annual: YearTotal = byYear.get(year) ?? { year, ...blankTotal(), rates: [] };
      for (const rate of b.rates) if (!annual.rates.includes(rate)) annual.rates.push(rate);
      accumulate(annual, statement);
      byYear.set(year, annual);
      accumulate(line, statement);
      line.weeks.push(...b.weeks);
    }
    if (line.minutes || line.extraMinutes || line.total.gross || line.missing.length) {
      lines.push(line);
      accumulate(result, line);
    }
  }
  return {
    ...result,
    lines,
    years: [...byYear.values()].sort((a, b) => a.year.localeCompare(b.year)),
    count,
    first,
    last,
  };
}
export const payMonth = (data: WorkData, month: string, filter = "") =>
  payPeriod(data, monthRange(month), filter);

export const maxRepeatDays = 3660;
export type WorkSeries = Range & { days: number[] };
export const exampleWeek = (count: number) =>
  [[0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]][
    count - 1
  ].slice();
export function forecast(job: Job, dates: string[], rates: Rates) {
  const shifts = dates.map((day, i): Shift => {
    const { start, end, pause } = termsOn(job, day);
    return {
      id: String(i),
      job: job.id,
      day,
      start,
      end,
      pause,
      pauseAt: midpoint({ start, end, pause }),
      overtime: null,
      adjustment: 0,
      done: false,
      cover: false,
      reason: "",
      note: "",
    };
  });
  return payPeriod({ rev: "", rates, jobs: [job], shifts });
}
