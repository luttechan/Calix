import type { Paper, Run, Signal, Stage, Call } from "./practiceModel";
export const minute = 60000;
// The learning ledger carries fractions over a pause and credits whole seconds.
export function creditedSeconds(elapsedMs: number) {
  return Math.floor(elapsedMs / 1000);
}
export type Phase = {
  kind: "intro" | "exam" | "rest" | "prep";
  start: number;
  end: number;
  stage: number;
  name: string;
};
export type Clip = number | "maiden" | "west" | "english" | Signal;
export type Cue = { at: number; clip: Clip; label: string; stage: number };
export type Schedule = { phases: Phase[]; cues: Cue[]; end: number; work: number };
export const isCsat = (p: Paper) => p.code.startsWith("csat-");
export function clockText(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
export function hhmm(minutes: number) {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}
export const elapsedAt = (run: Run, now: number) =>
  run.offset + (run.since ? Math.max(0, now - run.since) : 0);
export const phaseAt = (schedule: Schedule, offset: number) =>
  schedule.phases.findIndex((p) => offset < p.end);
export function worked(schedule: Schedule, offset: number) {
  return schedule.phases.reduce(
    (n, p) => n + (p.kind === "exam" ? Math.max(0, Math.min(offset, p.end) - p.start) : 0),
    0,
  );
}
export const phaseTitle = (p: Phase) =>
  p.kind === "rest"
    ? p.name === "math"
      ? "점심시간"
      : "쉬는 시간"
    : p.kind === "prep"
      ? p.name === "history"
        ? "문제지 교체"
        : p.name === "first"
          ? "문제지 회수"
          : "준비 시간"
      : p.kind === "intro"
        ? "입실 및 준비"
        : p.name;
const firstBell: Record<Call, number> = {
  korean: 520,
  math: 630,
  english: 790,
  history: 890,
  first: 935,
  second: 967,
  language: 1025,
  social: 935,
  science: 990,
  career: 935,
  "": 0,
};
export function referenceStart(p: Paper) {
  const cue = p.stages[0].call;
  return (cue === "language" && p.code.startsWith("csat-2028") ? 1055 : firstBell[cue]) - p.intro;
}
export function periodNumber(p: Paper, index: number) {
  const call = p.stages[index]?.call;
  if (!call) return index + 1;
  return call === "korean" ? 1 : call === "math" ? 2 : call === "english" ? 3 : call === "language" ? 5 : 4;
}
type ClipSet = { before?: [number, Clip, string][]; start?: Clip; warning?: [number, Clip]; end: Clip };
// Relative to the matching subject, so skipping a break cannot fire an old broadcast.
const signals: Record<Exclude<Call, "">, ClipSet> = {
  korean: {
    before: [
      [35, 1, "입실 준비"],
      [30, 2, "입실 완료"],
      [15, 3, "예비령"],
      [5, 4, "준비령"],
    ],
    start: 5,
    warning: [10, 6],
    end: 7,
  },
  math: {
    before: [
      [15, 8, "입실 안내"],
      [10, 9, "예비령"],
      [5, 10, "준비령"],
    ],
    start: 11,
    warning: [10, 12],
    end: 13,
  },
  english: {
    before: [
      [15, 14, "입실 안내"],
      [10, 15, "예비령"],
      [5, 16, "준비령"],
    ],
    start: "english",
    warning: [10, 17],
    end: 18,
  },
  history: {
    before: [
      [15, 19, "입실 안내"],
      [10, 20, "예비령"],
      [5, 21, "준비령"],
    ],
    start: 22,
    warning: [5, 23],
    end: 24,
  },
  first: {
    before: [
      [10, "bell", "예비령"],
      [5, 25, "준비령"],
    ],
    start: 26,
    warning: [5, 27],
    end: 28,
  },
  second: { start: 29, warning: [5, 30], end: 31 },
  language: {
    before: [
      [10, "bell", "예비령"],
      [5, "bell", "준비령"],
    ],
    start: "bell",
    warning: [5, "bell"],
    end: "bell",
  },
  social: {
    before: [
      [10, "bell", "예비령"],
      [5, "bell", "준비령"],
    ],
    start: "bell",
    warning: [5, "bell"],
    end: "bell",
  },
  science: {
    before: [
      [10, "bell", "예비령"],
      [5, "bell", "준비령"],
    ],
    start: "bell",
    warning: [5, "bell"],
    end: "bell",
  },
  career: {
    before: [
      [10, "bell", "예비령"],
      [5, "bell", "준비령"],
    ],
    start: "bell",
    warning: [5, "bell"],
    end: "bell",
  },
};
export function schedule(p: Paper): Schedule {
  let elapsed = 0,
    work = 0,
    lastEnd = -1;
  const phases: Phase[] = [],
    cues: Cue[] = [];
  const add = (kind: Phase["kind"], stage: number, minutes: number, name: string) => {
    if (minutes <= 0) return;
    const start = elapsed;
    elapsed += minutes * minute;
    phases.push({ kind, start, end: elapsed, stage, name });
  };
  add("intro", 0, p.intro, "");
  p.stages.forEach((s: Stage, i) => {
    const start = elapsed;
    const signal = s.call ? signals[s.call] : null;
    const cue = (at: number, clip: Clip, label: string) => {
      if (at >= 0 && clip !== "silent") cues.push({ at, clip, label, stage: i });
    };
    for (const [lead, clip, name] of signal?.before ?? []) {
      const at = start - lead * minute;
      if (at > lastEnd) cue(at, clip, name);
    }
    if (signal?.start) cue(start, signal.start, s.call === "english" ? "영어 듣기" : "본령");
    else if (start > lastEnd) cue(start, isCsat(p) ? "bell" : "maiden", "시험 시작");
    add("exam", i, s.minutes, s.name);
    work += s.minutes * minute;
    if (signal?.warning) {
      const [lead, clip] = signal.warning;
      if (s.minutes > lead) cue(elapsed - lead * minute, clip, lead === 10 ? "종료 10분 전" : "종료 5분 전");
    }
    cue(elapsed, s.sound === "auto" ? (signal?.end ?? (isCsat(p) ? "bell" : "west")) : s.sound, "종료령");
    lastEnd = elapsed;
    if (i < p.stages.length - 1) {
      add("rest", i, s.rest, s.call);
      add("prep", i, s.prep, s.call);
    }
  });
  return { phases, cues, end: elapsed, work };
}
// Cues are chronological, with a new paper's start after the preceding
// end at the same timestamp. Upper bound preserves that ordering.
export function cueAfter(cues: readonly Cue[], at: number) {
  let low = 0, high = cues.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (cues[middle].at > at) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function nextExamTick(schedule: Schedule, elapsed: number) {
  const cue = schedule.cues[cueAfter(schedule.cues, elapsed)];
  const next = cue ? cue.at - elapsed : Infinity;
  const preload = next > 30000 ? next - 30000 : Infinity;
  const end = schedule.end > elapsed ? schedule.end - elapsed : Infinity;
  return Math.max(4, Math.ceil(Math.min(1000 - elapsed % 1000, next, preload, end)));
}

export function dueCue(s: Schedule, from: number, to: number) {
  // Resume after a suspended PC without replaying the whole morning. On coincident
  // bells use the start of the new paper, not the announcement for the old one.
  const cue = s.cues[cueAfter(s.cues, to) - 1];
  return cue && cue.at > from && to - cue.at < 4000 ? cue : undefined;
}
