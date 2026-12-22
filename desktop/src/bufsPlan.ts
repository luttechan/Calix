import type { Area, Candidate } from "./enrollment";
import {
  catalogue,
  fields,
  fieldName,
  type AreaKey,
  type Policy,
  type SchoolCourse,
  type Report,
  type Check,
  requirements,
} from "./bufsModel";

const credit = (n: number) => Math.round(n * 100) / 100;
const compact = (s: string) => s.toLowerCase().replace(/[\s/()·]+/g, "");
const sum = (rows: Candidate[]) =>
  credit(rows.reduce((s, c) => s + c.credits, 0));
const ancestry: Partial<Record<AreaKey, AreaKey>> = {
  chapel: "experience",
  growth: "experience",
  psc: "experience",
  civic: "experience",
  leader: "experience",
  service: "experience",
  experience: "general",
  writing: "basic",
  reading: "basic",
  digital: "basic",
  basic: "general",
  balance: "general",
  elective: "major",
  teaching: "major",
  core: "major",
  advanced: "major",
  minor: "second",
  minor2: "second",
  double: "second",
  double2: "second",
  micro: "second",
  design: "second",
};
export function classify(name: string): AreaKey | undefined {
  const normalized = compact(name);
  if (!normalized) return;
  const aliases: Record<string, AreaKey> = {
    교양: "general",
    교양선택: "general",
    교양필수: "general",
    전공: "major",
    주전공: "major",
    주전공계: "major",
    전공필수: "major",
    제1전공: "major",
    제2전공: "second",
    다전공: "second",
    다전공계: "second",
    복전: "double",
    부전: "minor",
    융합전공: "double",
    연계전공: "double",
    전선: "elective",
    전본: "core",
    전심: "advanced",
    균형교양: "balance",
    아르케교양: "balance",
    프라그마교양: "balance",
    아르케기초: "basic",
    일반선택: "free",
    일반: "free",
    자선: "free",
  };
  if (Object.hasOwn(aliases, normalized)) return aliases[normalized];
  return (Object.keys(fields) as AreaKey[]).find(
    (k) => compact(fields[k]) === normalized,
  );
}
export function creditGroups(area: AreaKey, basis = 2026) {
  const result: AreaKey[] = [];
  let key: AreaKey | undefined = area;
  while (key && key !== "total") {
    result.push(key);
    key = key === "global" && basis <= 2022 ? "basic" : ancestry[key];
  }
  result.push("total");
  return result;
}
export function fromGrades(
  src: Record<string, number>,
  total: number,
  basis = 2026,
) {
  const scores: Policy["scores"] = { total };
  const unknown: string[] = [];
  for (const [name, n] of Object.entries(src)) {
    const area = classify(name);
    if (!area || area === "total") {
      unknown.push(name);
      continue;
    }
    for (const k of creditGroups(area, basis))
      if (k !== "total") scores[k] = credit((scores[k] ?? 0) + n);
  }
  return { scores, unknown };
}
export function courseInfo(row: Candidate, areas: Area[]): SchoolCourse {
  if (row.school) return row.school;
  const area = classify(areas.find((a) => a.id === row.area)?.name ?? "");
  return {
    area: !area || area === "total" || area === "transfer" ? "free" : area,
    bonus: "normal",
    prior: "",
    included: false,
  };
}
export const reportFor = (p: Policy) =>
  p.mode === "pdf" ? p.reports[p.basis] : undefined;
export const sameNumber = (code: string, report?: Report) =>
  !!code.trim() && !!report?.pending.includes(code.trim().toUpperCase());
export function included(row: Candidate, p: Policy) {
  const report = reportFor(p);
  return !!report && (!!row.school?.included || sameNumber(row.code, report));
}
export const failedBefore = (row: Candidate) =>
  ["F", "NP"].includes(row.school?.prior ?? "");
export function gainFor(row: Candidate, p: Policy) {
  return included(row, p) || (row.retake && !failedBefore(row))
    ? 0
    : row.credits;
}
export function registeredLoad(rows: Candidate[], p: Policy, term: string) {
  const legacy = p.cohort <= 2022;
  const ceiling = p.kind === "adult" ? 21 : legacy ? 19 : 18;
  const seasonal = term.includes("계절학기");
  const take = (kind: SchoolCourse["bonus"]) =>
    rows.filter((c) => c.school?.bonus === kind);
  const ocu = take("ocu"),
    retries = rows.filter((c) => c.retake);
  const carry =
    !seasonal && legacy && p.carry && p.previous !== null && !p.caution
      ? Math.floor(Math.min(3, Math.max(0, 19 - p.previous)) * 2) / 2
      : 0;
  const honors =
    (p.gpa ?? 0) >= 4 || p.quota === "linked" || p.quota === "teaching";
  const add = Math.max(honors ? 3 : p.quota === "rotc" ? 2 : 0, carry);
  const restored =
    p.caution &&
    rows.some((c) =>
      ["GS1401", "GS1402"].includes(c.code.toUpperCase().trim()),
    );
  const general = p.caution ? ceiling - (restored ? 0 : 2) : ceiling + add;
  const counsel = legacy
    ? 0
    : Math.min(0.5, Math.max(0, ...take("counsel").map((c) => c.credits)));
  const extras = credit(
    Math.min(3, sum(ocu)) +
      Math.min(1, sum(take("service"))) +
      Math.min(3, sum(take("intern"))) +
      counsel,
  );
  const regular =
    p.quota === "dual"
      ? 27
      : p.quota === "gle" && legacy
        ? 24
        : general + extras;
  const available = seasonal
    ? Math.max(0, Math.min(6, 24 - p.seasonal))
    : credit(regular);
  const limit = seasonal ? available : (p.special ?? available);
  const problems: { label: string; row: string }[] = [];
  const warnings: string[] = [];
  const over = (label: string, value: number, cap: number) => {
    if (value > cap) problems.push({ label, row: credit(value) + " / " + cap });
  };
  if (p.cohort >= 2019) {
    over("학기 재수강 학점", sum(retries), 6);
    over("누적 재수강 학점", credit(p.repeated + sum(retries)), 24);
  }
  over("OCU 과목 수", ocu.length, 2);
  over("누적 OCU 학점", credit(p.ocu + sum(ocu)), 24);
  for (const row of retries) {
    if (["A+", "A", "B+", "B", "P"].includes(row.school?.prior ?? ""))
      problems.push({ label: "재수강 성적 기준 초과", row: row.title });
    else if (!row.school?.prior)
      warnings.push("이전 성적 미입력. 재수강 C+ 이하 / 취득 상한 A");
  }
  if (carry > 0 && (honors || p.quota === "rotc"))
    warnings.push("이월 및 추가 한도 중 최댓값 적용 / 포털 확인 필요");
  if (restored) warnings.push("자기경영학습법 신청 / 기본 한도 적용");
  if (rows.some((r) => r.retake && r.credits === 0))
    warnings.push("재수강 학점 미입력");
  return {
    limit,
    carry,
    available,
    extras,
    seasonal,
    ceiling,
    problems,
    warnings,
  };
}
export function project(
  p: Policy,
  term: string,
  rows: Candidate[],
  areas: Area[],
) {
  const load = registeredLoad(rows, p, term);
  const report = reportFor(p);
  const added: Partial<Record<AreaKey, number>> = {};
  const warnings = load.warnings.slice();
  let counted = 0;
  for (const row of rows) {
    const area = courseInfo(row, areas).area;
    const gain = gainFor(row, p);
    if (included(row, p)) counted += row.credits;
    for (const k of creditGroups(area, p.basis))
      added[k] = credit((added[k] ?? 0) + gain);
  }
  if (report?.unclassified)
    warnings.push("수강 중 교과목번호 인식 누락 / 중복 반영 확인");
  if (
    report?.pendingCredits &&
    rows.some((r) => !r.code.trim() && !r.school?.included)
  )
    warnings.push("교과목번호 누락 / 사정표 반영 여부 확인");
  const semester = term.match(/(\d{4})학년도 (1학기|2학기|여름|겨울)/);
  if (
    report &&
    semester &&
    semester[1] + "-" + (["여름", "1학기"].includes(semester[2]) ? "1" : "2") <
      report.term
  )
    warnings.push("사정표 조회 학기가 계획 학기 이후");
  const reference = catalogue(p, term);
  const credits = report
    ? (Object.keys(report.cells) as AreaKey[])
        .filter((key) => {
          const m = report.cells[key]!;
          return (
            key === "total" ||
            key === "major" ||
            key === "general" ||
            !!m[0] ||
            !!m[2] ||
            !!added[key] ||
            (key === "second" && m[1] > 0)
          );
        })
        .map((key) => ({ key, target: report.cells[key]![0] }))
    : reference;
  const results = credits.map(({ key, target }) => {
    const cell = report?.cells[key];
    const earned = report ? (cell?.[1] ?? null) : (p.scores[key] ?? null);
    const delta = added[key] ?? 0;
    const short =
      cell?.[2] ??
      (target !== null && earned !== null
        ? Math.max(0, credit(target - earned))
        : null);
    const remaining =
      short === null ? null : credit(Math.max(0, short - delta));
    return {
      key,
      name: fieldName(key, p.basis),
      target,
      earned,
      delta,
      short,
      remaining,
    };
  });
  const items = Array.from(
    new Set([
      ...requirements(p),
      ...(Object.keys(report?.flags ?? {}) as Check[]),
    ]),
  ).map((key) => {
    const flag = report?.flags[key];
    const value =
      p.status[key] ?? (flag === undefined ? "" : flag ? "yes" : "no");
    return { key, flag, value };
  });
  const missing = results.filter(
    (m) => m.remaining !== null && m.remaining > 0,
  );
  const unknown = results.filter(
    (m) => m.earned === null || (m.target === null && m.short === null),
  );
  return {
    load,
    results,
    items,
    missing,
    unknown,
    report,
    counted: credit(counted),
    warnings: [...new Set(warnings)],
  };
}
