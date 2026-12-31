import { rpc } from "./bridge";
import { checkIn, type Alcohol, type CheckIn, type Planner } from "./plannerData";

type Patch = Pick<Planner, "day" | "today" | "rev" | "changed" | "created"> & {
  partial: "planner-v1";
  fields: Partial<Pick<Planner, "habits" | "medicines" | "blocks" | "upcomingExams" | "backlog" | "recentSubjects">>;
  journalRows?: Record<string, CheckIn | null>;
};

export function applyPlannerChange(base: Planner, reply: Planner | Patch): Planner {
  if (!("partial" in reply)) return reply;
  if (reply.partial !== "planner-v1" || reply.day !== base.day || reply.today !== base.today ||
      reply.rev.slice(0, 32) !== base.rev.slice(0, 32)) throw new Error("플래너를 다시 불러오세요.");
  const next = { ...base, ...reply.fields, rev: reply.rev, changed: reply.changed };
  if (reply.created) next.created = reply.created;
  else delete next.created;
  if (reply.journalRows) {
    next.journal = { ...base.journal };
    for (const [id, row] of Object.entries(reply.journalRows)) {
      if (row) next.journal[id] = row;
      else delete next.journal[id];
    }
  }
  return next;
}

// Share work only while a request is in flight. Never keep a user's journal
// around after leaving the workspace, or serve an older read across a write.
const reads = new Map<string, Promise<Planner>>();
const checkIns = new Set<Promise<void>>();

export async function finishCheckIns() {
  while (checkIns.size) await Promise.all(checkIns);
}

export async function readPlanner(context: string | undefined, day: string) {
  if (checkIns.size) await finishCheckIns();
  const key = context + "/" + day;
  let pending = reads.get(key);
  if (!pending) {
    pending = rpc<Planner>("planner.read", { day }).finally(() => {
      if (reads.get(key) === pending) reads.delete(key);
    });
    reads.set(key, pending);
  }
  return pending;
}

export async function firstHomePlan(context: string, day: string) {
  let limit: number | undefined;
  try {
    // If the engine is still busy, let the home page adopt the in-flight
    // request and keep the title bar and error recovery accessible.
    return await Promise.race([
      readPlanner(context, day),
      new Promise<undefined>(resolve => { limit = window.setTimeout(resolve, 450); }),
    ]);
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(limit);
  }
}

export async function updatePlanner(base: Planner, method: string, body: object) {
  reads.clear();
  const reply = await rpc<Planner | Patch>(method, {
    rev: base.rev, day: base.day, today: base.today, partial: "planner-v1", ...body,
  });
  return applyPlannerChange(base, reply);
}

// Planner rows are JSON. An unchanged revision does not imply the same
// focus totals (the timer writes a different table). Also compare those
// fields before skipping a quiet refresh. Only save receipts are transient.
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.prototype.hasOwnProperty.call(b, key) &&
    sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

export function samePlan(previous: Planner, next: Planner) {
  if (previous.rev !== next.rev || previous.day !== next.day || previous.today !== next.today) return false;
  const { changed: _oldId, created: _oldItems, ...before } = previous;
  const { changed: _newId, created: _newItems, ...after } = next;
  return sameValue(before, after);
}

// Medicine, measurements, sleep charts and habits do not consume the two
// tap counters. A journal patch preserves all the other dates by identity.
export function sameDailyHistory(previous: Planner, next: Planner) {
  if (previous === next) return true;
  if (previous.day !== next.day || previous.today !== next.today ||
      previous.habits !== next.habits || previous.medicines !== next.medicines ||
      previous.rev.slice(0, 32) !== next.rev.slice(0, 32)) return false;
  if (previous.journal === next.journal) return true;
  const day = next.day;
  for (const key in previous.journal)
    if (key !== day && previous.journal[key] !== next.journal[key]) return false;
  for (const key in next.journal)
    if (key !== day && !(key in previous.journal)) return false;
  const { alcohol: _a, water: _w, ...before } = checkIn(previous);
  const { alcohol: _b, water: _v, ...after } = checkIn(next);
  return sameValue(before, after);
}

// One stream per visible day. Flush the first tap immediately, coalesce
// changes in flight, and send only the fields that still differ, with the
// last acknowledged revision. Never replay edits against another profile.
type Target = { value: number; checks: string[]; alcohol?: Alcohol };
export type CheckInBatch = Target & { done: Promise<void>; failed?: Error };

function matches(plan: Planner, { value, checks, alcohol }: Target) {
  const row = plan.journal[plan.day];
  return (row?.water ?? 0) === value && sameValue(row?.checks ?? [], checks) &&
    (alcohol === undefined || (row?.alcohol ?? "") === alcohol);
}

export function writeCheckIn(
  base: Planner, target: Target,
  complete: (confirmed: Planner, failure?: Error) => void,
): CheckInBatch {
  const batch: CheckInBatch = { ...target, done: Promise.resolve() };
  async function drain() {
    let confirmed = base;
    try {
      while (!matches(confirmed, batch)) {
        const { value, checks, alcohol } = batch;
        const row = confirmed.journal[base.day];
        const next = await updatePlanner(confirmed, "planner.save", {
          kind: "day",
          item: {
            id: base.day,
            ...((row?.water ?? 0) !== value ? { water: value } : {}),
            ...(!sameValue(row?.checks ?? [], checks) ? { checks } : {}),
            ...(alcohol !== undefined && (row?.alcohol ?? "") !== alcohol ? { alcohol } : {}),
          },
        });
        if (next.day !== base.day || next.rev === confirmed.rev ||
            next.rev.slice(0, 32) !== base.rev.slice(0, 32) || !matches(next, { value, checks, alcohol }))
          throw new Error("생활 기록을 확인하지 못했습니다.");
        confirmed = next;
      }
    } catch (error) {
      batch.failed = error instanceof Error ? error : new Error("저장하지 못했습니다.");
    }
    complete(confirmed, batch.failed);
  }
  batch.done = drain().finally(() => checkIns.delete(batch.done));
  checkIns.add(batch.done);
  return batch;
}
