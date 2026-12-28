import { classify, registeredLoad } from "./bufsPlan";
import type { AreaKey } from "./bufsModel";
import {
  evaluatePlan,
  intervalOverlap,
  norm,
  occupied,
  rounded,
  uid,
  type Candidate,
  type Choice,
  type Registered,
  type Sheet,
  type Slot,
} from "./enrollment";
import { programOf } from "./academicProgram";

type Offering = { department: string; area: string; note: string; method: string };
export type SourceCourse = Pick<
  Candidate,
  "code" | "title" | "professor" | "credits" | "mode" | "slots" | "section"
> & {
  departments: string[];
  areas: string[];
  notes: string[];
  views: Offering[];
  time: string;
  room: string;
  grade: string;
  conflict: boolean;
};
export type Catalog = {
  term: string;
  format: "HWP" | "HWPX" | "TEXT";
  matched: number;
  sections: number;
  skipped: number;
  candidates: SourceCourse[];
};
export type Picked = {
  key: string;
  pin: number | null;
  required: boolean;
  dept: string;
  allowed?: number[];
  area?: string;
  school?: AreaKey;
  override?: SourceCourse;
};
export type Filters = {
  unit: Choice;
  free: number[];
  from: string;
  to: string;
  target: number | null;
  priority: "compact" | "fewDays" | "late";
};
export const courseKey = (course: Pick<SourceCourse, "code" | "title">) =>
  norm(course.code || course.title);
export function areaFor(raw: string): AreaKey {
  const korean = norm(raw);
  const fields: [string, AreaKey][] = [
    ["전필", "major"],
    ["교필", "general"],
    ["교선", "general"],
    ["채플", "chapel"],
    ["psc", "psc"],
    ["세계시민", "civic"],
    ["기업가정신", "leader"],
    ["사회봉사", "service"],
    ["글쓰기", "writing"],
    ["독서와토론", "reading"],
    ["it활용", "digital"],
    ["인성체험", "experience"],
    ["기초교양", "basic"],
    ["균형교양", "balance"],
    ["교직전공", "teaching"],
    ["전공심화", "advanced"],
    ["마이크로", "micro"],
    ["연계전공", "double"],
  ];
  return fields.find(([k]) => korean.includes(k))?.[1] ?? classify(raw) ?? "free";
}
export function suggestArea(doc: Sheet, raw: string, school: AreaKey, term: string) {
  const matches = doc.areas.find((a) => norm(a.name) === norm(raw)) ??
    doc.areas.find((a) => classify(a.name) === school);
  const major = ["major", "elective", "core", "advanced", "teaching", "job", "design"].includes(
    school,
  );
  const second = ["minor", "minor2", "second", "double", "double2", "micro"].includes(school);
  const bucket = major ? "major" : second ? "second" : school === "free" ? "free" : "general";
  const fallback =
    programOf(term) === "graduate"
      ? /필수|전필/.test(raw) ? 1 : /논문/.test(raw) ? 3 : major ? 2 : 0
      : ["general", "major", "second", "free"].indexOf(bucket);
  return (
    matches ??
    doc.areas.find((a) => classify(a.name) === bucket) ??
    doc.areas.find((a) => a.id === "default-" + fallback) ??
    doc.areas[0]
  ).id;
}
// The 1.x plan format only has a free-text note. Keep the department
// readable in older versions without changing their strict sync schema.
const prefix = "[개설 학과] ";
export function courseText(row: Pick<Candidate, "memo">) {
  const [head, ...tail] = row.memo.split("\n");
  return head.startsWith(prefix)
    ? {department:head.slice(prefix.length), note:tail.join("\n")}
    : {department:"", note:row.memo};
}
export const classMemo = (department:string, note:string) =>
  department.trim() ? prefix+department.trim()+(note ? "\n"+note : "") : note;

export function toCandidate(
  source: SourceCourse,
  pick: Picked,
  doc: Sheet,
  term: string,
  unit: Choice,
  id: string,
): Candidate {
  const view = source.views.find((v) => v.department === pick.dept) ?? source.views[0];
  const key = pick.school ?? areaFor(view.area);
  const { code, title, section, professor, credits, slots, mode } = source;
  const area = pick.area || suggestArea(doc, view.area, key, term);
  const memo = classMemo(view.department, [view.note, view.method, mode==="pending" && source.time]
    .filter(Boolean).join("\n")).slice(0, 600);
  return {
    id,
    code,
    title,
    section,
    professor,
    credits,
    slots,
    mode,
    plans: [unit],
    memo,
    area,
    retake: false,
    ...(programOf(term) !== "graduate"
      ? { school: { area: key, bonus: "normal" as const, prior: "", included: false } }
      : {}),
  };
}

export const catalogIndex = (catalog: Catalog) => {
  const groups = new Map<string, number[]>();
  catalog.candidates.forEach((row, i) => {
    const key = courseKey(row);
    const list = groups.get(key) ?? [];
    list.push(i);
    groups.set(key, list);
  });
  return groups;
};
const minutes = (clock: string) => +clock.slice(0, 2) * 60 + Number(clock.slice(-2));
function rate(slots: Slot[], priority: Filters["priority"]) {
  let days = 0,
    gap = 0,
    early = 0;
  for (let i = 0; i < 7; i++) {
    const pieces = slots
      .filter((s) => s.day === i)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (!pieces.length) continue;
    ++days;
    early += Math.max(0, 720 - minutes(pieces[0].start));
    for (let j = 1; j < pieces.length; j++)
      gap += Math.max(0, minutes(pieces[j].start) - minutes(pieces[j - 1].end) - 10);
  }
  const penalty =
    priority === "fewDays"
      ? days * 6000 + gap
      : priority === "late"
        ? early * 6 + gap
        : gap * 2 + days * 30;
  return { days, gap, penalty };
}
const same = (a: Candidate, b: Pick<Candidate, "title" | "code">) =>
  norm(a.title) === norm(b.title) || (!!a.code && norm(a.code) === norm(b.code));
export const exact = (a: Candidate, b: Candidate | SourceCourse) =>
  same(a, b) &&
  norm(a.title) === norm(b.title) &&
  norm(a.code) === norm(b.code) &&
  norm(a.section) === norm(b.section) &&
  a.credits === b.credits &&
  a.mode === b.mode &&
  norm(a.professor) === norm(b.professor) &&
  a.slots.length === b.slots.length &&
  a.slots.every((s, i) => {
    const t = b.slots[i];
    return s.day === t.day && s.start === t.start && s.end === t.end && s.room === t.room;
  });
const hits = (slots: Slot[], row: Candidate) =>
  row.slots.some((s) => slots.some((p) => intervalOverlap(p, s)));
const eligible = (row: Candidate, f: Filters) =>
  row.slots.every((s) => !f.free.includes(s.day) && s.start >= f.from && s.end <= f.to);

type Option = {
  additional: Candidate[];
  slots: Slot[];
  points: number;
  days: number;
  gap: number;
  penalty: number;
};
export type Proposal = Option & { missing: Picked[] };
export type Suggestions = { results: Proposal[]; reason: string; trimmed: boolean };
export function applyCandidates(doc: Sheet, unit: Choice, chosen: Candidate[]): Sheet {
  const courses = doc.courses.slice();
  for (const row of chosen) {
    // Keep annotations, retake, academic classification and IDs of previously
    // edited candidates. Never touch membership in the two other plans.
    const i = courses.findIndex((prior) => exact(prior, row));
    if (i >= 0) {
      const existing = courses[i];
      if (!existing.plans.includes(unit))
        courses[i] = { ...existing, plans: [...existing.plans, unit].sort() };
    } else courses.push({ ...row, id: uid(), plans: [unit] });
  }
  return { ...doc, courses };
}
const quantity = (x: number) => Math.round(x * 100);
export function recommend(
  catalog: Catalog,
  basket: Picked[],
  doc: Sheet,
  term: string,
  live: Registered[],
  f: Filters,
): Suggestions {
  const empty = (reason: string, trimmed = false): Suggestions => ({
    reason,
    results: [],
    trimmed,
  });
  if (!basket.length) return empty("희망 과목을 담으세요.");
  if (f.from >= f.to || !f.from || !f.to) return empty("수업 시간 범위를 확인하세요.");
  const index = catalogIndex(catalog);
  const old = evaluatePlan(doc, f.unit, live, term);
  if (old.issues.length || old.excess) return empty("현재 안의 시간과 학점을 먼저 확인하세요.");
  const liveSlots = live.filter((l) => !l.is_online).map(occupied);
  const fixed = old.rows;
  const fixedSlots = [
    ...liveSlots,
    ...fixed.filter((r) => !old.kept.has(r.id)).flatMap((c) => c.slots),
  ];
  if (fixedSlots.some((s) => f.free.includes(s.day) || s.start < f.from || s.end > f.to))
    return empty("기존 수업이 희망 시간과 겹칩니다.");
  const schools = doc.bufs?.enabled && programOf(term) === "undergraduate" ? doc.bufs : null;
  const limit = Math.min(f.target ?? Infinity, schools ? Infinity : (old.limit ?? Infinity));
  if (old.load > limit) return empty("기존 계획의 학점이 희망 학점을 초과합니다.");
  const groups = basket
    .map((pick) => {
      const ids = pick.pin === null ? (pick.allowed ?? index.get(pick.key) ?? []) : [pick.pin];
      const notes = new Set<string>();
      const rows: Candidate[] = [];
      for (const n of ids) {
        const raw = pick.override ?? catalog.candidates[n];
        if (!raw || courseKey(raw) !== pick.key) continue;
        let row = toCandidate(raw, pick, doc, term, f.unit, "catalog-" + n);
        if (pick.pin === null && raw.conflict) {
          notes.add("시간표 원문이 두 가지입니다. 분반을 직접 고르세요.");
          continue;
        }
        if (row.mode === "pending") {
          notes.add("시간 미정 과목은 시간을 지정하세요.");
          continue;
        }
        if (
          fixed.some((r) => same(r, row)) ||
          live.some((s) => norm(s.title) === norm(row.title))
        ) {
          notes.add("계획이나 시간표에 이미 있는 과목입니다.");
          continue;
        }
        if (!eligible(row, f) || hits(fixedSlots, row)) {
          notes.add("수업 시간이나 공강 조건을 확인하세요.");
          continue;
        }
        row = doc.courses.find((c) => exact(c, row)) ?? row;
        rows.push(row);
      }
      return { pick, rows, reason: [...notes][0] ?? "" };
    })
    .sort(
      (a, b) =>
        Number(b.pick.required) - Number(a.pick.required) || a.rows.length - b.rows.length,
    );
  const blocked = groups.find((g) => !g.rows.length && g.pick.required);
  if (blocked) return empty(blocked.reason || "다른 분반도 허용해 보세요.");
  // A bounded beam keeps a large timetable responsive. For each partial plan
  // retain both compact and low-load branches, then revalidate the final plans.
  let frontier: Option[] = [
    { slots: fixedSlots, points: old.load, additional: [], ...rate(fixedSlots, f.priority) },
  ];
  const score = (a: Option, b: Option) =>
    b.additional.length - a.additional.length ||
    (f.target === null ? 0 : quantity(b.points) - quantity(a.points)) ||
    a.penalty - b.penalty;
  let trimmed = false,
    tries = 0;
  for (const { pick, rows } of groups) {
    const next: Option[] = pick.required ? [] : frontier.slice();
    for (const state of frontier) {
      for (const row of rows) {
        if (++tries > 180000) return empty("후보가 많습니다. 원하는 분반을 지정하세요.", true);
        const points = rounded(state.points + row.credits);
        if (
          points > limit ||
          hits(state.slots, row) ||
          state.additional.some((s) => same(s, row))
        )
          continue;
        const slots = state.slots.concat(row.slots),
          additional = state.additional.concat(row);
        const view = rate(slots, f.priority);
        next.push({ points, additional, slots, ...view });
      }
    }
    if (!next.length)
      return empty(
        trimmed
          ? "다른 분반도 허용해 보세요."
          : "필수 과목의 수업 시간이 겹치거나 학점 상한을 초과합니다.",
        trimmed,
      );
    next.sort(score);
    if (next.length > 320) {
      trimmed = true;
      const best = next.slice(0, 256);
      const rest = next.slice(256).sort((a, b) => a.points - b.points || a.penalty - b.penalty);
      frontier = best.concat(rest.slice(0, 64));
    } else frontier = next;
  }
  const results: Proposal[] = [];
  for (const state of frontier.sort(score)) {
    if (!state.additional.length) continue;
    const selected = [...fixed, ...state.additional];
    if (schools) {
      const load = registeredLoad(selected, schools, term);
      if (load.problems.length || state.points > load.limit) continue;
    }
    if (
      doc.courses.length + state.additional.filter((c) => !doc.courses.includes(c)).length >
      120
    )
      continue;
    const result = evaluatePlan(
      { ...doc, courses: selected.map((c) => ({ ...c, plans: [f.unit] })) },
      f.unit,
      live,
      term,
    );
    if (!result.ready) continue;
    const missing = basket.filter((p) => !state.additional.some((r) => courseKey(r) === p.key));
    if (missing.some((p) => p.required)) continue;
    if (results.length && missing.length > results[0].missing.length) break;
    results.push({ ...state, missing });
    if (results.length === 3) break;
  }
  return results.length
    ? { reason: "", results, trimmed }
    : empty("조건에 맞는 조합을 찾지 못했습니다. 학점과 분반을 확인하세요.", trimmed);
}
