import { blankMark, type Field, type Mark, type Paper, type Assessment } from "./practiceModel";
import { mathInput } from "./scholar/math/localNumber";

const round = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const displayPoint = (n: number) => String(round(n));
export function tokens(text: string, count: number) {
  const clean = mathInput(text.trim().normalize("NFKC")).toUpperCase();
  if (!clean) return [];
  const chunks = clean.split(/[\s,;|/]+/).filter(Boolean);
  // Compact answer strings are common for five-choice OMR. Split groups of
  // five too, but preserve multi-digit numeric responses separated by spaces.
  if (
    count > 1 &&
    chunks.length !== count &&
    chunks.join("").length === count &&
    chunks.every((s) => /^[0-9A-Z?.*-]+$/u.test(s))
  )
    return [...chunks.join("")];
  return chunks;
}
export function evaluate(f: Field, m: Mark, band = false, lower = 0) {
  const key = tokens(m.key, f.count),
    answers = tokens(m.answers, f.count);
  const points = tokens(m.weights, f.count).map(Number);
  const comparison = key.length > 0 || answers.length > 0;
  let error = "";
  const wrong: number[] = [],
    correct: number[] = [];
  if (comparison) {
    if (answers.length !== f.count || key.length !== f.count) error = "정답과 제출한 답의 개수가 다릅니다.";
    else if (key.some((x) => ["-", "?", "."].includes(x))) error = "정답은 빈칸 없이 입력하세요.";
    else key.forEach((item, i) => (item === "*" || item === answers[i] ? correct : wrong).push(i + 1));
  }
  if (points.length > 0 && f.method === "points") {
    if (
      points.length !== f.count ||
      points.some((n) => !(n > 0 && n <= f.full)) ||
      round(points.reduce((n, v) => n + v, 0)) !== f.full
    )
      error = "문항별 배점 수와 배점 합계를 확인하세요.";
    else if (!comparison) error = "배점별 채점에는 정답과 내 답을 모두 입력하세요.";
  }
  const hits = comparison ? (error ? null : correct.length) : m.hits;
  if (hits !== null && (!Number.isInteger(hits) || hits < 0 || hits > f.count))
    error = "맞힌 문항 수를 확인하세요.";
  const automatic =
    f.method === "equal" && hits !== null && f.count
      ? (f.full * hits) / f.count
      : f.method === "points" && comparison && points.length && !error
        ? correct.reduce((n, i) => n + points[i - 1], 0)
        : null;
  const value = automatic === null ? m.value : round(automatic);
  if (value !== null && !(value >= lower && value <= f.full && round(value) === value))
    error = "점수 범위를 확인하세요.";
  if (band && value !== null && !Number.isInteger(value * 2)) error = "0.5점 단위로 입력하세요.";
  const rate = hits !== null && f.count ? (100 * hits) / f.count : null;
  return {
    hits,
    wrong,
    correct,
    rate,
    value,
    error,
    automatic,
    fail: value !== null && value < f.cut,
    keyLength: key.length,
    answerLength: answers.length,
    weightSum: points.reduce((v, n) => v + (Number.isFinite(n) ? n : 0), 0),
  };
}

export function maximum(paper: Paper) {
  const full = paper.fields.map((x) => x.full);
  if (paper.rule === "sum" || paper.rule === "mean") {
    const total = full.reduce((n, v) => n + v, 0);
    return round(paper.rule === "mean" ? total / full.length : total);
  }
  return Math.max(...full);
}
export const ratings = ["NL", "NM", "NH", "IL", "IM1", "IM2", "IM3", "IH", "AL"];
export function report(p: Paper, a: Assessment) {
  const band = p.rule === "band";
  const floor = p.code === "toefl-26" ? 1 : 0;
  const rows = p.fields.map((f, i) => evaluate(f, a.marks[i] ?? blankMark(), band, floor));
  const values = rows.map((x) => x.value);
  const complete = values.every((x) => x !== null);
  const any = values.some((x) => x !== null);
  const byHand = a.overall !== null;
  const hasCuts = p.fields.some((f) => f.cut > 0);
  const target = p.rule === "separate" ? 0 : p.target;
  const max = maximum(p);
  let error = rows.find((x) => x.error)?.error ?? "";
  if (byHand && (!(a.overall! >= floor && a.overall! <= max) || round(a.overall!) !== a.overall!))
    error = "총점을 확인하세요.";
  if (byHand && band && !Number.isInteger(a.overall! * 2)) error = "0.5점 단위로 입력하세요.";
  const hasAverage = p.rule === "mean" || p.rule === "cambridge" || band;
  const total = values.reduce<number>((n, v) => n + (v ?? 0), 0);
  const raw = hasAverage ? total / rows.length : total;
  const computed = band ? Math.round(raw * 2) / 2 : p.rule === "cambridge" ? Math.round(raw) : round(raw);
  const score = p.rule === "rating" || p.rule === "separate" ? null : complete ? computed : a.overall;
  const unmet = rows.filter((x) => x.fail).length;
  const isDele = p.code.startsWith("dele-") && p.code !== "dele-c2" && values.length === 4;
  const groups = isDele && complete ? [values[0] + values[2], values[1] + values[3]] : null;
  let pass: boolean | null = null;
  if (groups) pass = groups.every((n) => n >= 30);
  else if ((target || hasCuts) && complete) pass = !unmet && (!target || computed >= target);
  else if (!hasCuts && target && score !== null) pass = score >= target;
  else if (unmet) pass = false;
  let level = "";
  if (score != null && p.code.startsWith("history-") && score >= 60)
    level = String((p.code === "history-1" ? 1 : 4) + (score >= 80 ? 0 : score >= 70 ? 1 : 2));
  const thresholds: Record<string, number[]> = {
    "topik-paper-0": [80, 140],
    "topik-paper-1": [120, 150, 190, 230],
    "topik-ibt-0": [121, 236],
    "topik-ibt-1": [191, 291, 361, 431],
    "topik-speak": [20, 50, 90, 110, 130, 160],
  };
  const boundaries = thresholds[p.code];
  if (boundaries && score != null && score >= boundaries[0])
    level = String(boundaries.filter((n) => score >= n).length + (boundaries.length === 4 ? 2 : 0));
  const hits = rows.reduce((n, r) => n + (r.hits ?? 0), 0);
  const checked = p.fields.reduce((n, f, i) => n + (rows[i].hits === null ? 0 : f.count), 0);
  return { rows, complete, score, any, max, error, pass, groups, level, hits, checked, unmet };
}
