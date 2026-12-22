import type { Policy, SchoolCourse } from "./bufsModel";
import { gainFor, project } from "./bufsPlan";
import { programOf } from "./academicProgram";
import type { Session } from "./types";

export const options = ["A", "B", "C"] as const;
export type Choice = (typeof options)[number];
export type Slot = { day: number; start: string; end: string; room: string };
export type Candidate = {
  school?: SchoolCourse;
  id: string;
  title: string;
  code: string;
  section: string;
  professor: string;
  credits: number;
  area: string;
  retake: boolean;
  plans: Choice[];
  mode: "class" | "online" | "pending";
  slots: Slot[];
  memo: string;
};
export type Area = {
  id: string;
  name: string;
  year: number | null;
  target: number | null;
  earned: number | null;
};
export type Audit = {
  year: number | null;
  track: string;
  target: number | null;
  earned: number | null;
  limit: number | null;
  areas: Area[];
  milestones: { id: string; name: string; done: boolean }[];
};
export type Sheet = Audit & { courses: Candidate[]; bufs?: Policy };
export type PlanRead = {
  semester: string;
  sheet: Sheet | null;
  revision: string;
  available: string[];
};
export type Registered = Pick<
  Session,
  | "title"
  | "professor"
  | "is_online"
  | "day"
  | "start_time"
  | "end_time"
  | "room"
>;

export const rounded = (value: number) => Math.round(value * 100) / 100;
export const norm = (text: string) => text.toLowerCase().replace(/\s+/g, "");
export const uid = (): string => crypto.randomUUID();
export const newArea = (name: string, id = uid()): Area => ({
  id,
  name,
  target: null,
  earned: null,
  year: null,
});
export function blankSheet(
  graduate: boolean,
  label: (name: string) => string = (x) => x,
): Sheet {
  const names = graduate
    ? ["공통", "전공필수", "전공선택", "논문연구"]
    : ["교양", "주전공", "제2전공", "일반선택"];
  return {
    year: null,
    earned: null,
    target: null,
    limit: null,
    track: "",
    milestones: [],
    areas: names.map((name, i) => newArea(label(name), "default-" + i)),
    courses: [],
  };
}

export function blankCourse(area: string, choice: Choice): Candidate {
  return {
    id: uid(),
    title: "",
    section: "",
    professor: "",
    area,
    credits: 3,
    code: "",
    memo: "",
    retake: false,
    plans: [choice],
    mode: "class",
    slots: [{ day: 0, start: "09:00", end: "10:00", room: "" }],
  };
}
export const toggled = (plans: Choice[], choice: Choice) =>
  options.filter((c) =>
    c === choice ? !plans.includes(c) : plans.includes(c),
  );
export const intervalOverlap = (a: Slot, b: Slot) =>
  a.day === b.day && a.start < b.end && b.start < a.end;
export const occupied = (row: Registered): Slot => ({
  day: row.day,
  start: row.start_time,
  end: row.end_time,
  room: row.room,
});
const overlaps = (a: Slot[], b: Slot[]) =>
  a.some((x) => b.some((y) => intervalOverlap(x, y)));
export function sameMeeting(row: Candidate, live: Registered[]) {
  if (!live.length || row.mode === "pending") return false;
  if (row.mode === "online") return live.length === 1 && !!live[0].is_online;
  return (
    live.length === row.slots.length &&
    row.slots.every((s) =>
      live.some(
        (l) =>
          !l.is_online &&
          s.day === l.day &&
          s.start === l.start_time &&
          s.end === l.end_time,
      ),
    )
  );
}

export function evaluatePlan(
  doc: Sheet,
  choice: Choice,
  live: Registered[],
  term = "",
) {
  const rows = doc.courses.filter((row) => row.plans.includes(choice));
  const policy =
    doc.bufs?.enabled && programOf(term) !== "graduate" ? doc.bufs : undefined;
  const review = policy ? project(policy, term, rows, doc.areas) : undefined;
  const kept = new Set<string>();
  const issues: { label: string; row: string; second?: string }[] = [];
  const used = new Map<string, number>();
  let load = 0,
    gain = 0;
  for (const [i, row] of rows.entries()) {
    load += row.credits;
    if (policy ? gainFor(row, policy) > 0 : !row.retake) {
      gain += row.credits;
      used.set(row.area, rounded((used.get(row.area) ?? 0) + row.credits));
    }
    const title = norm(row.title);
    const same = live.filter((s) => norm(s.title) === title);
    if (row.mode === "pending")
      issues.push({ label: "시간 미정", row: row.title });
    else if (sameMeeting(row, same)) kept.add(row.id);
    else if (same.length)
      issues.push({ label: "기존 분반 확인", row: row.title });
    else
      for (const s of live) {
        if (!s.is_online && overlaps(row.slots, [occupied(s)]))
          issues.push({
            label: "기존 시간표와 중복",
            row: row.title,
            second: s.title,
          });
      }
    for (const earlier of rows.slice(0, i)) {
      if (
        title === norm(earlier.title) ||
        (norm(row.code) && norm(row.code) === norm(earlier.code))
      )
        issues.push({
          label: "동일 과목",
          row: row.title,
          second: earlier.title,
        });
      else if (overlaps(row.slots, earlier.slots))
        issues.push({
          label: "시간 중복",
          row: row.title,
          second: earlier.title,
        });
    }
  }
  load = rounded(load);
  if (review) issues.push(...review.load.problems);
  const limit = review ? review.load.limit : doc.limit;
  const excess = limit !== null && load > limit;
  const earned = review
    ? (review.results.find((m) => m.key === "total")?.earned ?? null)
    : doc.earned;
  const total = earned === null ? null : rounded(earned + gain);
  return {
    limit,
    review,
    choice,
    rows,
    load,
    gain: rounded(gain),
    total,
    kept,
    used,
    issues,
    excess,
    ready: rows.length > kept.size && !issues.length && !excess,
  };
}

// Accept only the three displayed columns and discard the pasted string.
// Never store a transcript, student number or unknown portal fields.
export function parseAudit(raw: string) {
  const lines = raw
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length || lines.length > 50)
    throw Error("이수표 형식을 확인하세요.");
  const areas: Pick<Area, "name" | "target" | "earned">[] = [];
  const seen = new Set<string>();
  let totals: Pick<Audit, "target" | "earned"> | undefined;
  for (const [index, l] of lines.entries()) {
    const cells = l.split("\t").map((s) => s.trim());
    if (
      cells.length === 3 &&
      !index &&
      /구분|영역/.test(cells[0]) &&
      /기준|필요|졸업/.test(cells[1]) &&
      /취득|이수/.test(cells[2])
    )
      continue;
    const [name, target, earned] = cells;
    if (
      cells.length !== 3 ||
      !name ||
      name.length > 48 ||
      seen.has(norm(name)) ||
      ![target, earned].every(
        (s) => /^\d{1,3}(?:\.\d{1,2})?$/.test(s) && Number(s) <= 999,
      )
    )
      throw Error("이수표 형식을 확인하세요.");
    seen.add(norm(name));
    const values = { target: Number(target), earned: Number(earned) };
    if (/^(?:합계|총계|총학점|졸업학점|총이수학점)$/.test(norm(name))) {
      if (totals) throw Error("이수표 형식을 확인하세요.");
      totals = values;
    } else areas.push({ name, ...values });
  }
  if ((!areas.length && !totals) || areas.length > 48)
    throw Error("이수표 형식을 확인하세요.");
  return { areas, totals };
}

export function mergeAreas(previous: Area[], updates: Partial<Area>[]) {
  const areas = previous.slice();
  for (const item of updates) {
    if (!item.name) continue;
    const index = areas.findIndex((a) => norm(a.name) === norm(item.name!));
    const { id: _drop, ...changes } = item;
    if (index < 0) areas.push({ ...newArea(item.name), ...changes });
    else areas[index] = { ...areas[index], ...changes };
  }
  return areas;
}
