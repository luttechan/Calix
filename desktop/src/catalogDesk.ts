import {
  areaFor,
  exact,
  toCandidate,
  courseKey,
  courseText,
  type Catalog,
  type SourceCourse,
} from "./catalogPlan";
import {
  type Candidate,
  type Choice,
  type Registered,
  type Sheet,
  evaluatePlan,
  norm,
  options,
  uid,
} from "./enrollment";
import { fieldName, type AreaKey } from "./bufsModel";
import { programOf } from "./academicProgram";

export const topicLabel = {
  major: "전공",
  general: "교양",
  otherMajor: "제2전공",
  free: "일반선택",
  teaching: "교직",
  other: "기타",
} as const;
export type CourseTopic = keyof typeof topicLabel;
type Offering = SourceCourse["views"][number];

function topicOf(key: AreaKey, raw: string): CourseTopic {
  if (key === "teaching" || /교직/.test(raw)) return "teaching";
  if (["second", "minor", "minor2", "double", "double2", "micro"].includes(key))
    return "otherMajor";
  if (["major", "elective", "core", "advanced", "design", "job"].includes(key))
    return "major";
  if (key !== "free" && key !== "transfer" && key !== "total") return "general";
  if (/전공|전필/.test(raw)) return "major";
  if (/교양|교선|교필/.test(raw)) return "general";
  return /일반|자유|자선/.test(raw) ? "free" : "other";
}

export function offeringTopic(view: Offering): CourseTopic {
  return topicOf(areaFor(view.area), view.area);
}

export function courseArea(row: Candidate, doc: Sheet, term: string) {
  const area = doc.areas.find((a) => a.id === row.area);
  const name = area?.name ?? "";
  const school =
    doc.bufs?.enabled && programOf(term) !== "graduate" && row.school;
  if (school)
    return {
      name: fieldName(school.area, doc.bufs!.basis),
      topic: topicOf(school.area, name),
    };
  let topic = topicOf(areaFor(name), name);
  if (topic === "other" && /^default-[0-3]$/.test(row.area)) {
    // Translated default names may have been stored in a different app language.
    const groups: CourseTopic[] =
      programOf(term) === "graduate"
        ? ["other", "major", "major", "other"]
        : ["general", "major", "otherMajor", "free"];
    topic = groups[Number(row.area.slice(-1))];
  }
  return { name, topic };
}

const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[–—~〜～]/g, "-");
const dayName = ["월", "화", "수", "목", "금", "토", "일"];
export function courseSearchText(
  c: SourceCourse,
  weekdays: readonly string[] = dayName,
) {
  const words = [
    c.title,
    c.code,
    c.section,
    c.section && c.section + "분반",
    c.code + "-" + c.section,
    c.code + c.section,
    c.room,
    c.professor,
    c.time,
    ...c.areas,
    ...c.departments,
    ...c.notes,
    ...c.views.flatMap((v) => [
      v.area,
      v.department,
      v.note,
      v.method,
      topicLabel[offeringTopic(v)],
    ]),
    c.mode === "online"
      ? "온라인 비동기 online"
      : c.mode === "pending"
        ? "시간 미정"
        : "",
    ...c.slots.flatMap((s) => [
      weekdays[s.day],
      dayName[s.day] + "요일",
      dayName[s.day] + s.start,
      s.start + "-" + s.end,
      s.room,
    ]),
  ];
  const text = normalize(words.filter(Boolean).join(" ")).replace(/\s+/g, " ");
  return text + " " + text.replace(/\s+/g, "");
}
export const courseTokens = (query: string) =>
  normalize(query).trim().split(/\s+/).filter(Boolean).slice(0, 30);

export function savedCatalog(sheet: Sheet, term: string): Catalog {
  return {
    term: "",
    format: "TEXT",
    matched: sheet.courses.length,
    sections: sheet.courses.length,
    skipped: 0,
    candidates: sheet.courses.map((row) => {
      const { department, note } = courseText(row);
      const area = courseArea(row, sheet, term).name;
      return {
        ...row,
        grade: "",
        departments: department ? [department] : [],
        notes: [note],
        areas: [area],
        views: [{ area, department, note, method: "" }],
        time: "",
        room: row.slots[0]?.room ?? "",
        conflict: false,
      };
    }),
  };
}

// Each key already denotes one course. Count equal section numbers once
// within that key even when a course has several department listings.
export function visibleCatalog(index: ReadonlyMap<string, number[]>, rows: readonly SourceCourse[],
  accepts: (i:number) => boolean) {
  const shownGroups: {key:string; indices:number[]}[] = [];
  const matches: number[] = [];
  let sectionsFound = 0;
  for (const [key, indices] of index) {
    const visible = indices.filter(accepts);
    if (!visible.length) continue;
    shownGroups.push({ key, indices: visible });
    for (const i of visible) matches.push(i);
    sectionsFound += visible.length === 1 ? 1 : new Set(visible.map(i => rows[i].section)).size;
  }
  return { shownGroups, matches, sectionsFound };
}

export function matchingView(
  c: SourceCourse,
  dept: string,
  part: string,
  partial = false,
) {
  if (!part && !dept) return c.views.length ? 0 : -1;
  return c.views.findIndex(
    (v) =>
      (!dept ||
        (partial
          ? norm(v.department).includes(norm(dept))
          : v.department === dept)) &&
      (!part || v.area === part || "topic:" + offeringTopic(v) === part),
  );
}

export function fromOffering(
  c: SourceCourse,
  view: number,
  sheet: Sheet,
  term: string,
  unit: Choice,
) {
  const offer = c.views[view] ?? c.views[0];
  return toCandidate(
    { ...c, views: [offer] },
    {
      key: courseKey(c),
      pin: null,
      required: true,
      dept: offer.department,
    },
    sheet,
    term,
    unit,
    uid(),
  );
}

// Registration is local to one alternative. A duplicate reuses the user's
// annotated row, and withdrawing never removes a candidate from another plan.
export function proposeCourse(
  doc: Sheet,
  unit: Choice,
  candidate: Candidate,
  live: Registered[],
  term: string,
) {
  const prior = doc.courses.find((c) => exact(candidate, c));
  if (prior?.plans.includes(unit))
    return { existing: prior, row: prior, sheet: doc, problem: "", detail: "" };
  const row = prior
    ? {
        ...prior,
        plans: options.filter((a) => a === unit || prior.plans.includes(a)),
      }
    : { ...candidate, plans: [unit] };
  const sheet = {
    ...doc,
    courses: prior
      ? doc.courses.map((c) => (c === prior ? row : c))
      : [...doc.courses, row],
  };
  const after = evaluatePlan(sheet, unit, live, term);
  const issue: (typeof after.issues)[number] | undefined =
    after.issues.find((i) => i.row === row.title || i.second === row.title) ??
    after.review?.load.problems[0];
  const problem =
    sheet.courses.length > 120
      ? "수강 후보는 최대 120과목입니다."
      : row.mode === "pending"
        ? "시간 확인 필요"
        : (issue?.label ?? (after.excess ? "신청 한도를 초과했습니다." : ""));
  const detail = issue
    ? issue.row === row.title
      ? issue.second
      : issue.row
    : "";
  return { existing: undefined, row, sheet, problem, detail: detail || "" };
}

export function withdrawCourse(doc: Sheet, unit: Choice, id: string): Sheet {
  return {
    ...doc,
    courses: doc.courses.map((c) =>
      c.id !== id ? c : { ...c, plans: c.plans.filter((a) => a !== unit) },
    ),
  };
}

// A timetable entry can outlive the plan. Never infer its note from a title
// alone or silently attribute a different section to a saved class.
export function linkedCourse(sheet: Sheet, s: Registered) {
  const matches = sheet.courses.filter(
    (c) =>
      norm(c.title) === norm(s.title) &&
      norm(c.professor) === norm(s.professor) &&
      (s.is_online
        ? c.mode === "online"
        : c.slots.some(
            (t) =>
              t.day === s.day &&
              t.start === s.start_time &&
              t.end === s.end_time &&
              t.room === s.room,
          )),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
