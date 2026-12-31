import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyPlannerChange, finishCheckIns, readPlanner, sameDailyHistory, samePlan, updatePlanner, writeCheckIn } from "./plannerRequests";
import { checkIn, type Alcohol, type Planner } from "./plannerData";

const send = vi.hoisted(() => vi.fn());
vi.mock("./bridge", () => ({ rpc: send }));

const context = "a".repeat(32);
const day = "2026-12-27";
function data(): Planner {
  return {
    day, today: day, rev: context + "0", journal: {}, days: {}, daySubjects: [], subjects: [],
    goals: [], habits: [], medicines: [], books: [], favorite: null, blocks: [],
    recentSubjects: [], backlog: [], upcomingExams: [],
  };
}
function reply(rev: number, water: number, checks: string[] = []) {
  return {
    day, today: day, partial: "planner-v1", fields: {}, changed: day, rev: context + rev,
    journalRows: { [day]: water || checks.length ? { id: day, water, checks, note: "수업" } : null },
  };
}
function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => { send.mockReset(); });

describe("planner refresh", () => {
  it("shares only simultaneous reads for the same account and date", async () => {
    const a = data();
    send.mockResolvedValue(a);
    await Promise.all([readPlanner(context, day), readPlanner(context, day), readPlanner(context, "2026-12-26"), readPlanner("b", day)]);
    expect(send).toHaveBeenCalledTimes(3);
    expect(await readPlanner(context, day)).toBe(a);
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("does not reuse an earlier read after a save or drop a newer in-flight read", async () => {
    const a = pending<Planner>(), b = pending<Planner>();
    const saved = { ...data(), rev: context+"1" };
    send.mockReturnValueOnce(a.promise).mockResolvedValueOnce(saved).mockReturnValueOnce(b.promise);
    const stale = readPlanner(context, day);
    await updatePlanner(data(), "planner.save", { kind: "book" });
    const current = readPlanner(context, day);
    a.resolve(data());
    await stale;
    const concurrent = readPlanner(context, day);
    b.resolve(saved);
    expect(await current).toBe(saved);
    expect(await concurrent).toBe(saved);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("only skips equal replies and checks focus changes even with unchanged planner revision", () => {
    const before = data(), next = data();
    expect(samePlan({ ...before, created: ["a"], changed: "a" }, next)).toBe(true);
    expect(samePlan(before, { ...next, rev: context + "1" })).toBe(false);
    expect(samePlan(before, { ...next, day: "2026-12-26" })).toBe(false);
    next.days[day] = { seconds: 60 } as Planner["days"][string];
    expect(samePlan(before, next)).toBe(false);
    expect(samePlan(structuredClone(next), next)).toBe(true);
  });
});

describe("daily dashboard invalidation", () => {
  it("ignores water and drink changes only, including the first and last row", () => {
    const a = data();
    const row = { ...checkIn(a), water: 1, alcohol: "yes" as const };
    const b = { ...a, rev: context + "1", journal: { [day]: row } };
    expect(sameDailyHistory(a, b)).toBe(true);
    expect(sameDailyHistory(b, a)).toBe(true);
    for (const change of [{ bed: "22:30" }, { checks: ["a"] }, { meals: [1, 0, 0] },
                          { doses: [{ at: "17:30" }] }, { readings: [{ value: 100 }] }]) {
      const c = { ...b, journal: { [day]: { ...row, ...change } } } as Planner;
      expect(sameDailyHistory(b, c)).toBe(false);
    }
    const d = { ...b, journal: { ...b.journal, "2026-12-26": checkIn(b, "2026-12-26") } };
    expect(sameDailyHistory(b, d)).toBe(false);
    expect(sameDailyHistory(d, b)).toBe(false);
    expect(sameDailyHistory(b, { ...b, habits: [] })).toBe(false);
    expect(sameDailyHistory(b, { ...b, day: "2026-12-25" })).toBe(false);
  });
});

describe("quick journal writes", () => {
  function saved(rev: number, alcohol: Alcohol, water = 0, checks: string[] = []) {
    const row = { ...checkIn(data()), alcohol, water, checks, note: "수업" };
    return { ...reply(rev, water, checks), journalRows: { [day]: row } };
  }
  it("coalesces alcohol, habits and water without replacing journal notes", async () => {
    const done = vi.fn();
    send.mockResolvedValueOnce(saved(1, "yes")).mockResolvedValueOnce(saved(2, "no", 2, ["a"]));
    const q = writeCheckIn(data(), { value: 0, checks: [], alcohol: "yes" }, done);
    q.alcohol = "";
    q.value = 2;
    q.alcohol = "no";
    q.checks = ["a"];
    await q.done;
    expect(q.failed).toBeUndefined();
    expect(done).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].item).toEqual({ id: day, alcohol: "yes" });
    expect(send.mock.calls[1][1].item).toEqual({ id: day, alcohol: "no", checks: ["a"], water: 2 });
    expect(done.mock.calls[0][0].journal[day]).toMatchObject({ alcohol: "no", water: 2, note: "수업" });
  });
  it("keeps a selected empty string when the previous tap is still pending", async () => {
    const done = vi.fn();
    send.mockResolvedValueOnce(saved(1, "no")).mockResolvedValueOnce(reply(2, 0));
    const q = writeCheckIn(data(), { value: 0, checks: [], alcohol: "no" }, done);
    q.alcohol = "";
    await q.done;
    expect(send.mock.calls[1][1].item).toEqual({ id: day, alcohol: "" });
    expect(q.failed).toBeUndefined();
    expect(done.mock.calls[0][0].journal[day]).toBeUndefined();
  });
  it("restores the acknowledged drink on a failed tail or mismatched reply", async () => {
    const done = vi.fn();
    send.mockResolvedValueOnce(saved(1, "yes")).mockResolvedValueOnce(saved(2, "yes"));
    const q = writeCheckIn(data(), { value: 0, checks: [], alcohol: "yes" }, done);
    q.alcohol = "no";
    await q.done;
    expect(q.failed).toBeInstanceOf(Error);
    expect(done.mock.calls[0][0].rev).toBe(context + "1");
    expect(done.mock.calls[0][0].journal[day].alcohol).toBe("yes");
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("writes the final water and habit targets using the first acknowledgement, then allows reads", async () => {
    const a = pending<unknown>(), b = pending<unknown>();
    const done = vi.fn();
    const base = data();
    send.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise).mockResolvedValueOnce(data());
    const q = writeCheckIn(base, { value: 1, checks: [] }, done);
    q.value = 6;
    q.checks = ["a","b"];
    const reading = readPlanner(context, day);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].item).toEqual({ id: day, water: 1 });
    a.resolve(reply(1, 1));
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send.mock.calls[1][1]).toMatchObject({ rev: context + "1", item: { id: day, water: 6, checks: ["a","b"] } });
    b.resolve(reply(2, 6, ["a","b"]));
    await finishCheckIns();
    await reading;
    expect(send.mock.calls[2][0]).toBe("planner.read");
    expect(done).toHaveBeenCalledTimes(1);
    const result: Planner = done.mock.calls[0][0];
    expect(result.journal[day]).toMatchObject({ water: 6, checks: ["a","b"], note: "수업" });
    expect(result.subjects).toBe(base.subjects);
    expect(result.books).toBe(base.books);
    expect(base.journal[day]).toBeUndefined();
  });

  it("a reversed tap clears the last entry, even when the second reply omits an empty record", async () => {
    const done = vi.fn();
    send.mockResolvedValueOnce(reply(1, 1)).mockResolvedValueOnce(reply(2, 0));
    const q = writeCheckIn(data(), { value: 1, checks: [] }, done);
    q.value = 0;
    await q.done;
    expect(send).toHaveBeenCalledTimes(2);
    expect(done.mock.calls[0][0].journal[day]).toBeUndefined();
    expect(q.failed).toBeUndefined();
  });

  it("keeps the last successful write after a failed tail, without retrying against a different profile", async () => {
    const done = vi.fn();
    send.mockResolvedValueOnce(reply(1, 1)).mockRejectedValueOnce(new Error("storage error"));
    const q = writeCheckIn(data(), { value: 1, checks: [] }, done);
    q.value = 2;
    await q.done;
    expect(q.failed?.message).toBe("storage error");
    expect(done.mock.calls[0][0].journal[day].water).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([ { rev: "b".repeat(32) }, { day: "2026-12-28" }, { today: "2026-12-28" } ])("rejects a partial reply with a mismatched scope %o", changed => {
    expect(() => applyPlannerChange(data(), { ...reply(1, 1), ...changed } as Parameters<typeof applyPlannerChange>[1])).toThrow();
  });

  it("never loops on an unacknowledged counter", async () => {
    send.mockResolvedValue(reply(0, 0));
    const q = writeCheckIn(data(), { value: 1, checks: [] }, vi.fn());
    await q.done;
    expect(q.failed).toBeInstanceOf(Error);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
