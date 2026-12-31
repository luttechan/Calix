export type Rule = "sum" | "mean" | "band" | "separate" | "rating" | "cambridge";
export type Method = "equal" | "points" | "scale" | "manual";
export type Call =
  | ""
  | "korean"
  | "math"
  | "english"
  | "history"
  | "first"
  | "second"
  | "language"
  | "social"
  | "science"
  | "career";
export type Signal = "auto" | "bell" | "silent" | `slot${number}`;
export type Stage = { name: string; minutes: number; rest: number; prep: number; call: Call; sound: Signal };
export type Field = { name: string; count: number; full: number; method: Method; cut: number };
export type Paper = {
  code: string;
  title: string;
  stages: Stage[];
  fields: Field[];
  intro: number;
  rule: Rule;
  target: number;
};
export type Category = "entrance" | "english" | "asia" | "europe" | "it" | "commerce" | "national";
export type Published = Paper & {
  category: Category;
  family: string;
  option: string;
  refs: string[];
  note: string;
  keywords: string;
};
export type Revision = { id: string; rev: string };
export type Plan = Revision & { stamp: number; paper: Paper };
export type Run = Plan & { label: string; since: number; offset: number; omitted: number };
export type Mark = {
  value: number | null;
  hits: number | null;
  answers: string;
  key: string;
  weights: string;
};
export type Assessment = {
  stars: number;
  note: string;
  overall: number | null;
  rating: string;
  marks: Mark[];
};
export type Attempt = Plan & { label: string; spent: number; assessment: Assessment };
export type AttemptPage<T> = { items: T[]; page: number; pages: number; count: number };
export type Action = "pause" | "resume" | "next" | "finish" | "complete";
export type RunResponse = { now: number; active: Run | null; finished?: Attempt };
export function stage(name: string, minutes: number, rest = 0, prep = 0, call: Call = ""): Stage {
  return { name, minutes, rest, prep, call, sound: "auto" };
}
export function field(
  name: string,
  count: number,
  full = 100,
  method: Method = count ? "scale" : "manual",
  cut = 0,
): Field {
  return { name, count, full, method, cut };
}
export const customPaper = (): Paper => ({
  code: "custom",
  title: "",
  intro: 0,
  rule: "sum",
  target: 0,
  stages: [stage("1교시", 60)],
  fields: [field("1교시", 20, 100, "equal")],
});
export const blankMark = (): Mark => ({ value: null, hits: null, answers: "", key: "", weights: "" });
export const blankGrade = (): Assessment => ({ stars: 0, note: "", overall: null, rating: "", marks: [] });
export const revision = ({ id, rev }: Revision) => ({ id, rev });
export function copyPaper({ code, title, intro, stages, fields, rule, target }: Paper): Paper {
  return {
    code,
    title,
    intro,
    stages: stages.map((s) => ({ ...s })),
    fields: fields.map((f) => ({ ...f })),
    rule,
    target,
  };
}
export function validatePaper(p: Paper) {
  if (!p.title.trim()) return "시험 이름을 입력하세요.";
  if (!p.stages.length || p.stages.some((s) => !s.name.trim())) return "교시 이름을 입력하세요.";
  if (p.stages.some((s) => !Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 720))
    return "시험 시간은 1~720분으로 설정하세요.";
  if (
    p.stages.some(
      (s) =>
        !Number.isInteger(s.rest) ||
        s.rest < 0 ||
        s.rest > 240 ||
        !Number.isInteger(s.prep) ||
        s.prep < 0 ||
        s.prep > 120,
    )
  )
    return "쉬는 시간은 0~240분, 준비 시간은 0~120분입니다.";
  if (
    p.stages.reduce((t, s, i, a) => t + s.minutes + (i === a.length - 1 ? 0 : s.rest + s.prep), p.intro) >
    1440
  )
    return "시험과 휴식 시간의 합은 최대 24시간입니다.";
  if (
    !p.fields.length ||
    p.fields.some(
      (f) =>
        !f.name.trim() ||
        !(f.full >= 0.1 && f.full <= 10000) ||
        !Number.isInteger(f.count) ||
        f.count < 0 ||
        f.count > 500 ||
        !(f.cut >= 0 && f.cut <= f.full),
    )
  )
    return "영역별 문항 수와 만점을 확인하세요.";
  const validNumber = (n: number) => Math.abs(n * 1000 - Math.round(n * 1000)) < 0.0000001;
  if (
    !validNumber(p.target) ||
    p.target < 0 ||
    p.target > 100000 ||
    p.fields.some((f) => !validNumber(f.full) || !validNumber(f.cut))
  )
    return "점수는 소수점 아래 셋째 자리까지 입력하세요.";
  if (p.fields.some((f) => !f.count && ["equal", "points"].includes(f.method)))
    return "자동 채점에 필요한 문항 수를 입력하세요.";
  if (p.fields.reduce((sum, f) => sum + f.count, 0) > 2000) return "문항 수는 최대 2,000개입니다.";
  return "";
}

export function paperSlice(p: Paper, from: number, one: boolean): Paper {
  const start = Math.min(p.stages.length - 1, Math.max(0, from));
  if (!start && (!one || p.stages.length === 1)) return p;
  const end = one ? start + 1 : undefined;
  const sync =
    p.fields.length === p.stages.length &&
    (p.fields.every((f, i) => f.name === p.stages[i].name) || p.code.startsWith("csat-"));
  return {
    ...p,
    intro: start ? 0 : p.intro,
    stages: p.stages.slice(start, end),
    ...(sync && p.fields.length > 1
      ? {
          fields: p.fields.slice(start, end),
          target: 0,
          rule: p.rule === "band" ? "band" : "separate",
        }
      : {}),
    title: Array.from(p.title + " / " + p.stages[start].name + (one ? "" : "…")).slice(0, 90).join(""),
  };
}
