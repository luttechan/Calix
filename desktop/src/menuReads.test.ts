import { beforeEach, expect, it, vi } from "vitest";
import { rpc } from "./bridge";
import { invalidateMenuReads, liveRead, peekMenuRead, readMenu, rememberMenuRead } from "./menuReads";

vi.mock("./bridge", () => ({ rpc: vi.fn() }));
const call = vi.mocked(rpc);

it("updates the remaining subscribers once per reward change", async () => {
  const show = vi.fn();
  const load = vi.fn(async () => 2);
  const reader = liveRead(load, show);
  await Promise.all([reader.refresh(() => true), reader.refresh(() => true), reader.refresh(() => false)]);
  expect(load).toHaveBeenCalledTimes(1);
  expect(show).toHaveBeenCalledTimes(1);
  await reader.refresh(() => false);
  expect(show).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(2);
});

it("never reverts a new tier when an earlier response arrives late", async () => {
  const show = vi.fn();
  const resolve: ((value: number) => void)[] = [];
  const reader = liveRead(() => new Promise<number>(r => resolve.push(r)), show);
  const old = reader.refresh(() => true);
  await Promise.resolve();
  const next = reader.refresh(() => true);
  resolve[1](2);
  await next;
  resolve[0](1);
  await old;
  const beforeFeed = reader.refresh(() => true);
  reader.invalidate();
  resolve[2](2);
  await beforeFeed;
  expect(show.mock.calls).toEqual([[2]]);
});

beforeEach(() => {
  call.mockReset();
  invalidateMenuReads();
});

it("shares a request and reuses the stored rows on a later visit", async () => {
  const attendance = [{ key: "first" }];
  call.mockResolvedValueOnce(attendance);
  const first = readMenu("attendance.read");
  expect(readMenu("attendance.read")).toBe(first);
  await expect(first).resolves.toBe(attendance);
  expect(peekMenuRead("attendance.read")).toBe(attendance);
  await expect(readMenu("attendance.read")).resolves.toBe(attendance);
  expect(call).toHaveBeenCalledTimes(1);
});

it("isolates semester results and keeps saved changes available", async () => {
  const saved = { items: [{ grade: "A" }] };
  rememberMenuRead("grades.read", { semester: "2026-2" }, saved);
  expect(peekMenuRead("grades.read", { semester: "2027-1" })).toBeUndefined();
  await expect(readMenu("grades.read", { semester: "2026-2" })).resolves.toBe(saved);
  expect(call).not.toHaveBeenCalled();
  invalidateMenuReads("grades.read");
  expect(peekMenuRead("grades.read", { semester: "2026-2" })).toBeUndefined();
});

it("does not restore an invalidated result after an in-flight request completes", async () => {
  let complete!: (value: unknown) => void;
  call.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  const pending = readMenu("attendance.read");
  invalidateMenuReads();
  complete(["old"]);
  await pending;
  expect(peekMenuRead("attendance.read")).toBeUndefined();
  call.mockResolvedValueOnce(["new"]);
  await expect(readMenu("attendance.read")).resolves.toEqual(["new"]);
});

it("refreshes aging external reads without discarding their old value first", async () => {
  vi.useFakeTimers();
  try {
    call.mockResolvedValueOnce(["prior"]);
    await readMenu("focus.totals");
    vi.advanceTimersByTime(30000);
    expect(peekMenuRead("focus.totals")).toEqual(["prior"]);
    call.mockResolvedValueOnce(["latest"]);
    await expect(readMenu("focus.totals")).resolves.toEqual(["latest"]);
  } finally {
    vi.useRealTimers();
  }
});


it("refreshes cached menu data when the system clock moves backwards", async () => {
  vi.useFakeTimers();
  try {
    rememberMenuRead("focus.totals", {}, ["before"]);
    vi.setSystemTime(Date.now() - 3600000);
    call.mockResolvedValueOnce(["after"]);
    await expect(readMenu("focus.totals")).resolves.toEqual(["after"]);
  } finally {
    vi.useRealTimers();
  }
});
