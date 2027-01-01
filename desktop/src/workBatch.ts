import { addDays, dayDiff, weekday } from "./plannerData";
import {
  firstDay,
  lastDay,
  maxRepeatDays,
  minute,
  clock,
  paid,
  periods,
  shiftError,
  midpoint,
  shiftParts,
  termsOn,
  validWorkDay,
  workedDates,
  reasonLabels,
  shiftTags,
  shiftTag,
  type Range,
  type Shift,
  type WorkData,
  type Job,
  type Span,
  type Overtime,
  type Reason,
} from "./workPay";

export const totalTime = (rows: readonly Shift[]) =>
  rows.reduce((n, row) => n + paid(row) + (row.overtime ? paid(row.overtime) : 0), 0);

export function workDays(a: string, b: string) {
  if (!validWorkDay(a) || !validWorkDay(b)) return [];
  const start = a < b ? a : b,
    count = Math.abs(dayDiff(a, b)) + 1;
  return count <= maxRepeatDays ? Array.from({ length: count }, (_, i) => addDays(start, i)) : [];
}

export function selectKeys(before: ReadonlySet<string>, keys: readonly string[], checked?: boolean) {
  const next = new Set(before);
  const select = checked ?? keys.some((k) => !before.has(k));
  for (const key of keys) {
    if (select) next.add(key);
    else next.delete(key);
  }
  return next;
}

export function selectRows(before: ReadonlySet<string>, ids: string[], id: string, anchor?: string) {
  const a = anchor ? ids.indexOf(anchor) : -1,
    b = ids.indexOf(id);
  if (b < 0) return new Set(before);
  const keys = a < 0 ? [id] : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  return selectKeys(before, keys, a < 0 ? !before.has(id) : before.has(ids[a]));
}

export function onDay(shifts: readonly Shift[]) {
  const table = new Map<string, Shift[]>();
  for (const s of shifts) {
    const rows = table.get(s.day);
    if (rows) rows.push(s);
    else table.set(s.day, [s]);
  }
  for (const rows of table.values()) if (rows.length > 1) rows.sort(byTime);
  return table;
}
export const workModes = { all: "전체", planned: "예정", done: "완료", removed: "제외 내역" };
export type WorkMode = keyof typeof workModes;
export const workFilters = {
  any: "모든 근무",
  ...shiftTags,
  overtime: "연장근무",
  overnight: "다음 날 퇴근",
  note: "메모 있음",
  adjusted: "조정액 있음",
  late: "미완료",
  deleted: "삭제",
  sick: "병가",
  cancelled: "근무 취소",
};
export const workOrders = {
  regular: "오늘 우선",
  recent: "최근순",
  earliest: "날짜순",
  longest: "근무 시간순",
  site: "근무지순",
};
export type WorkQuery = {
  mode: WorkMode;
  search: string;
  filter: keyof typeof workFilters;
  sort: keyof typeof workOrders;
};
export const defaultWorkQuery: WorkQuery = { mode: "all", search: "", filter: "any", sort: "regular" };
export const containsDay = (s: string, r?: Range) => !r || (s >= r.from && s <= r.to);
function byTime(a: Shift, b: Shift) {
  return a.day.localeCompare(b.day) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id);
}
export function matchWork(s: Shift, filter: WorkQuery["filter"], today: string, owner?: Job) {
  switch (filter) {
    case "part":
    case "work":
      return shiftTag(s, owner) === filter;
    case "cover":
      return s.cover;
    case "overtime":
      return !!s.overtime;
    case "overnight":
      return periods(s).at(-1)!.to >= 1440;
    case "note":
      return !!s.note.trim();
    case "adjusted":
      return !!s.adjustment;
    case "late":
      return !s.done && !s.reason && s.day < today;
    case "deleted":
    case "sick":
    case "cancelled":
      return s.reason === filter;
    default:
      return true;
  }
}

export function filterWork(rows: Shift[], owners: Map<string, Job>, today: string, query: WorkQuery) {
  const words = query.search.trim().normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
  return rows
    .filter((s) => {
      if (
        query.mode === "removed"
          ? !s.reason
          : !!s.reason || (query.mode !== "all" && (query.mode === "done") !== s.done)
      )
        return false;
      if (!matchWork(s, query.filter, today, owners.get(s.job))) return false;
      if (!words.length) return true;
      const haystack = [
        owners.get(s.job)?.name,
        s.note,
        s.day,
        s.day.replaceAll("-", "."),
        s.day.replaceAll("-", "/"),
        "월화수목금토일"[weekday(s.day)] + "요일",
        s.start,
        s.end,
        s.overtime?.start,
        s.overtime?.end,
        s.reason ? reasonLabels[s.reason] : s.done ? "완료" : "예정",
        shiftTags[shiftTag(s, owners.get(s.job))],
        s.overtime ? "연장" : "",
      ]
        .join(" ")
        .normalize("NFKC")
        .toLowerCase();
      return words.every((w) => haystack.includes(w));
    })
    .sort((a, b) => {
      if (query.sort === "recent") return byTime(b, a);
      if (query.sort === "longest") return totalTime([b]) - totalTime([a]) || byTime(a, b);
      if (query.sort === "site")
        return (
          (owners.get(a.job)?.name ?? "").localeCompare(owners.get(b.job)?.name ?? "", "ko") || byTime(a, b)
        );
      if (query.sort === "regular")
        return Number(b.day === today && !b.done) - Number(a.day === today && !a.done) || byTime(a, b);
      return byTime(a, b);
    });
}
export function workScope(data: WorkData, site: string, range?: Range) {
  return data.shifts.filter(
    (s) => (!site || s.job === site) && (!range || containsDay(s.day, range) || !!workedDates(s, range)),
  );
}

export type WorkDraft = {
  reason?: Reason;
  done?: boolean;
  job?: string;
  cover?: boolean;
  offset?: number;
  note?: string;
  append?: string;
  adjustment?: number;
  time?: Span;
  overtime?: Overtime | null;
};
export function applyChanges(row: Shift, draft: WorkDraft, newId?: string): Shift {
  const { offset, time, append, ...patch } = draft;
  const next = { ...row, ...patch };
  if (newId) {
    next.id = newId;
    next.done = false;
    next.reason = "";
  }
  if (offset)
    next.day = Number.isSafeInteger(offset) && Math.abs(offset) <= 110000 ? addDays(row.day, offset) : "";
  if (time) {
    next.start = time.start;
    next.end = time.end;
    next.pause = time.pause;
    next.pauseAt =
      time.start === row.start && time.end === row.end && time.pause === row.pause
        ? row.pauseAt
        : midpoint(time);
    if (row.overtime && draft.overtime === undefined)
      next.overtime = moveExtra(row.overtime, minute(time.end) - minute(row.end));
  }
  if (append?.trim()) next.note = [row.note, append.trim()].filter(Boolean).join("\n");
  return next;
}
export function moveExtra(extra: Overtime, minutes: number): Overtime {
  return {
    ...extra,
    start: clock(minute(extra.start) + minutes + 1440),
    end: clock(minute(extra.end) + minutes + 1440),
  };
}
export function baseTimes(job: Job, day: string): Span {
  const { start, end, pause } = termsOn(job, day);
  return { start, end, pause };
}
export function different(a: Shift, b: Shift) {
  return (Object.keys(a) as (keyof Shift)[]).some((key) =>
    key === "overtime"
      ? a.overtime && b.overtime
        ? (Object.keys(a.overtime) as (keyof Overtime)[]).some((k) => a.overtime![k] !== b.overtime![k])
        : a.overtime !== b.overtime
      : a[key] !== b[key],
  );
}

export function resetCandidates(
  rows: readonly Shift[],
  month: string,
  days: ReadonlySet<string>,
  range?: Range,
) {
  return rows.filter(
    (row) =>
      !row.reason &&
      row.day.startsWith(month + "-") &&
      containsDay(row.day, range) &&
      (!days.size || days.has(row.day)),
  );
}

export function differentHours(a: Span, b: Span) {
  return a.start !== b.start || a.end !== b.end || a.pause !== b.pause;
}

// Apply the contract in effect on each workday unless the user chose a single schedule.
export function datedShifts(
  template: Shift,
  dates: string[],
  job: Job,
  followContract: boolean,
  completeThrough?: string,
) {
  return dates.map((day, i) => {
    const row = {
      ...template,
      day,
      id: i ? template.id + "-" + i : template.id,
      done: completeThrough ? day <= completeThrough : template.done,
      note: template.note.trim(),
    };
    if (!followContract) return row;
    const time = baseTimes(job, day);
    return differentHours(time, template) ? applyChanges(row, { time }) : row;
  });
}
type Occupied = { start: number; end: number; row: Shift };
function occupied(row: Shift) {
  if (row.reason) return [];
  const base = Date.parse(row.day) / 60000;
  return periods(row).map(({ from, to }) => ({ start: base + from, end: base + to, row }));
}
function eachDay(window: Occupied, fn: (day: number) => void) {
  const first = Math.floor(window.start / 1440);
  fn(first);
  if (window.end > (first + 1) * 1440) fn(first + 1);
}

// Build once per ledger revision. Typing a memo should not re-sort every past shift.
export function workIndex(data: WorkData) {
  const saved = new Map(data.shifts.map((row) => [row.id, row]));
  const owners = new Map(data.jobs.map((j) => [j.id, j]));
  const buckets = new Map<number, Occupied[]>();
  for (const row of data.shifts) {
    for (const window of occupied(row))
      eachDay(window, (day) => {
        const list = buckets.get(day);
        if (list) list.push(window);
        else buckets.set(day, [window]);
      });
  }
  return { saved, owners, buckets };
}
export function workIssues(data: WorkData, rows: Shift[], adding: boolean, index = workIndex(data)) {
  const { saved, owners, buckets } = index;
  const ids = new Set<string>();
  const conflicts = new Map<string, Shift>();
  const issues = new Map<string, string>();
  let general = "";
  if (!rows.length) general = "근무를 선택하세요.";
  else if (adding && (rows.length > maxRepeatDays || data.shifts.length + rows.length > 20000))
    general =
      rows.length > maxRepeatDays
        ? "한 번에 3,660건까지 추가할 수 있습니다."
        : "저장 가능한 근무 건수를 초과했습니다.";
  const windows: Occupied[] = [];
  for (const row of rows) {
    const owner = owners.get(row.job);
    const issue = shiftError(row);
    if (!row.id || ids.has(row.id) || saved.has(row.id) === adding)
      general = "근무 목록이 바뀌었습니다. 새로고침 후 다시 선택하세요.";
    else if (issue) issues.set(row.id, issue);
    else if (!owner || (owner.archived && saved.get(row.id)?.job !== owner.id))
      issues.set(row.id, "근무지를 선택하세요.");
    else windows.push(...occupied(row));
    ids.add(row.id);
  }
  windows.sort((a, b) => a.start - b.start || b.end - a.end);
  let active: Occupied | undefined;
  for (const win of windows) {
    eachDay(win, (day) => {
      for (const old of buckets.get(day) ?? []) {
        if (!ids.has(old.row.id) && old.start < win.end && old.end > win.start) {
          conflicts.set(win.row.id, old.row);
          break;
        }
      }
    });
    if (active && active.end > win.start) {
      conflicts.set(win.row.id, active.row);
      conflicts.set(active.row.id, win.row);
    }
    if (!active || active.end < win.end) active = win;
  }
  return { general, conflicts, issues, ok: !general && !issues.size && !conflicts.size };
}
export function grossPreview(data: WorkData, rows: Shift[]) {
  const owners = new Map(data.jobs.map((j) => [j.id, j]));
  const unknown = new Set<string>();
  let sum = 0,
    minutes = 0,
    extra = 0,
    fixed = false;
  for (const row of rows) {
    if (row.reason || shiftError(row)) continue;
    const job = owners.get(row.job);
    if (!job) continue;
    sum += row.adjustment;
    for (const part of shiftParts(job, row, data.rates)) {
      minutes += part.minutes;
      if (part.extra) extra += part.minutes;
      const term = termsOn(job, part.day);
      if (term.basis !== "hour") fixed = true;
      if (part.amount === undefined) unknown.add(part.day.slice(0, 4));
      else sum += part.amount;
    }
  }
  return {
    minutes,
    extra,
    fixed,
    gross: fixed || unknown.size ? undefined : Math.round(sum),
    unknown: [...unknown].sort(),
  };
}
export const firstWorkMonth = firstDay.slice(0, 7);
export const lastWorkMonth = lastDay.slice(0, 7);
