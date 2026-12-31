import { shiftMonth } from "./dates";
import { addDays, weekday } from "./plannerData";
import { shiftParts, type WorkData } from "./workPay";
import type { AidBand, LedgerData } from "./ledgerData";
import { studyWindow, awardReceipts, remainingAward } from "./ledgerData";

export const academicOptions = {
  regular: "재학생",
  first: "신입, 편입, 재입학 첫 학기",
  final: "졸업 또는 초과 학기",
};
export const exemptions = {
  none: "일반",
  grade: "자립준비청년, 보호아동, 가정 밖 청소년",
  both: "장애학생",
};
export type GradeInput = {
  status: keyof typeof academicOptions;
  exemption: keyof typeof exemptions;
  credits: number;
  score: number;
  band: AidBand;
  warnings: number;
};
export const academicResults = {
  exempt: "이수학점과 백분위 기준 미적용",
  incomplete: "직전 학기 성적을 입력하세요.",
  credits: "기본 이수 기준인 12학점 미만",
  warning: "C학점 경고제 심사 가능 (적용 이력 확인)",
  warningLimit: "성적 기준 미달 (C학점 경고 2회 사용)",
  low: "백분위 기준 미달",
  meets: "입력한 성적 기준 충족",
};
// 2027-1 KOSAF I-type academic conditions alone, never a final eligibility decision.
export function academicCheck(g: GradeInput): keyof typeof academicResults {
  if (g.status === "first" || g.exemption === "both") return "exempt";
  if (g.status !== "final") {
    if (!Number.isFinite(g.credits) || g.credits < 0 || g.credits > 100) return "incomplete";
    if (g.credits < 12) return "credits";
  }
  if (g.exemption === "grade") return g.status === "final" ? "exempt" : "meets";
  if (!Number.isFinite(g.score) || g.score < 0 || g.score > 100) return "incomplete";
  if (g.score >= (g.band === "base" ? 70 : 80)) return "meets";
  if (g.band === "a" && g.score >= 70) return g.warnings < 2 ? "warning" : "warningLimit";
  return "low";
}
export function housingRows(
  data: LedgerData,
  term: string,
  seasonal: boolean,
  overrides: Record<string, number>,
) {
  const from = studyWindow(term).from.slice(0, 7);
  const expenses = new Map<string, number>();
  for (const row of data.entries) {
    if (!row.removed && row.kind === "out" && row.category === "주거") {
      const month = row.day.slice(0, 7);
      expenses.set(month, (expenses.get(month) ?? 0) + row.amount);
    }
  }
  return Array.from({ length: 6 }, (_, i) => {
    const month = shiftMonth(from, i);
    const total = expenses.get(month) ?? 0;
    const cost = overrides[month] ?? 0;
    const enabled = seasonal || i < 4;
    return {
      month,
      total,
      cost,
      enabled,
      amount: enabled && Number.isSafeInteger(cost) && cost > 0 ? Math.min(200000, cost) : 0,
    };
  });
}

// Split a single bill into integer won without losing its remainder.
export function distributeHousing(total: number, months: string[]) {
  if (!Number.isSafeInteger(total) || total <= 0 || total > 999999999999 || !months.length) return {};
  return Object.fromEntries(
    months.map((m, i) => [m, Math.floor(total / months.length) + (i < total % months.length ? 1 : 0)]),
  );
}

export type StudyLimits = { day: number; month: number; week: number; term: number };
export const standardLimits: StudyLimits = { day: 8, month: 80, week: 40, term: 640 };
export function studyHours(
  work: WorkData,
  term: string,
  vacationFrom: string,
  limits: StudyLimits = standardLimits,
) {
  const { from, to } = studyWindow(term);
  const sites = new Map(work.jobs.filter((job) => job.kind === "scholarship").map((job) => [job.id, job]));
  const days = new Map<string, number>();
  const regularMonths = new Map<string, number>();
  const vacationWeeks = new Map<string, number>();
  let minutes = 0,
    completed = 0;
  const increment = (map: Map<string, number>, key: string, n: number) =>
    map.set(key, (map.get(key) ?? 0) + n);
  const previous = addDays(from, -1);
  for (const shift of work.shifts) {
    const job = sites.get(shift.job);
    if (!job || shift.reason || shift.day < previous || shift.day > to) continue;
    for (const p of shiftParts(job, shift, work.rates)) {
      if (p.day < from || p.day > to) continue;
      minutes += p.minutes;
      if (shift.done) completed += p.minutes;
      increment(days, p.day, p.minutes);
      if (vacationFrom && p.day >= vacationFrom)
        increment(vacationWeeks, addDays(p.day, -weekday(p.day)), p.minutes);
      else increment(regularMonths, p.day.slice(0, 7), p.minutes);
    }
  }
  const over: { kind: keyof StudyLimits; key: string; extra: number }[] = [];
  const compare = (kind: keyof StudyLimits, values: Map<string, number>) => {
    for (const [key, value] of values) {
      const extra = value - limits[kind] * 60;
      if (extra > 0) over.push({ kind, key, extra });
    }
  };
  compare("day", days);
  compare("month", regularMonths);
  compare("week", vacationWeeks);
  compare("term", new Map([[term, minutes]]));
  over.sort((a, b) => a.key.localeCompare(b.key));
  return { minutes, completed, remaining: Math.max(0, limits.term * 60 - minutes), over };
}

export function scholarshipHistory(data: LedgerData) {
  const receipts = awardReceipts(data.entries);
  const terms = new Map<
    string,
    { term: string; tuition: number; living: number; pending: number; received: number; count: number }
  >();
  for (const a of data.awards) {
    if (a.kind === "work" || (a.state !== "paid" && a.state !== "won")) continue;
    const row = terms.get(a.term) ?? {
      term: a.term,
      tuition: 0,
      living: 0,
      pending: 0,
      received: 0,
      count: 0,
    };
    row.count++;
    if (a.purpose === "tuition") row.tuition += a.amount;
    if (a.purpose === "living") row.living += a.amount;
    const group = a.method === "cash" ? receipts.get(a.id) : undefined;
    row.pending += remainingAward(a, group);
    if (a.method === "cash") row.received += group?.total ?? (a.state === "paid" ? a.amount : 0);
    terms.set(a.term, row);
  }
  return [...terms.values()].sort((a, b) => b.term.localeCompare(a.term));
}
