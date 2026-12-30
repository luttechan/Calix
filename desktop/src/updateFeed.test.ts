import { afterEach, expect, it, vi } from "vitest";
import { rpc, subscribe } from "./bridge";
import { watchUpdates, type UpdateState } from "./updateFeed";

vi.mock("./bridge", () => ({ rpc: vi.fn(), subscribe: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false }));

const state = (phase: UpdateState["phase"]) => ({ phase, current:"2", message:phase });
const call = vi.mocked(rpc);
const done: (() => void)[] = [];
afterEach(() => {
  for (const f of done.splice(0)) f();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("ignores an old initial snapshot after receiving new progress", async () => {
  vi.useFakeTimers();
  let finish!: (x: UpdateState) => void;
  call.mockReturnValueOnce(new Promise<UpdateState>(r => { finish = r; }));
  const status = vi.fn(), modal = vi.fn(), failed = vi.fn();
  done.push(watchUpdates(status), watchUpdates(modal, failed));
  const publish = vi.mocked(subscribe).mock.calls[0][0];
  publish({ event:"update-state", ...state("downloading"), progress:25 });
  finish(state("idle"));
  await vi.advanceTimersByTimeAsync(1);
  expect(status).toHaveBeenCalledTimes(1);
  expect(modal).toHaveBeenCalledTimes(1);
  expect(modal).toHaveBeenCalledWith(expect.objectContaining({progress:25}));
  expect(call).toHaveBeenCalledTimes(1);
  expect(failed).not.toHaveBeenCalled();
});

it("polls once for both consumers and never stacks pending reads", async () => {
  vi.useFakeTimers();
  const next = state("ready");
  let finish!: (x: UpdateState) => void;
  call.mockReturnValueOnce(new Promise<UpdateState>(r => { finish = r; })).mockResolvedValue(next);
  const status = vi.fn(), modal = vi.fn();
  done.push(watchUpdates(status), watchUpdates(modal, vi.fn()));
  await vi.advanceTimersByTimeAsync(1501);
  expect(call).toHaveBeenCalledTimes(1);
  finish(next);
  await vi.advanceTimersByTimeAsync(600);
  expect(call).toHaveBeenCalledTimes(3);
  expect(status).toHaveBeenCalledTimes(1);
  expect(modal).toHaveBeenCalledTimes(1);
  done.pop()!();
  await vi.advanceTimersByTimeAsync(499);
  expect(call).toHaveBeenCalledTimes(3);
  done.pop()!();
  expect(vi.getTimerCount()).toEqual(0);
});

it("does not start a check for a dialog closed while loading", async () => {
  vi.useFakeTimers();
  call.mockResolvedValue(state("current"));
  done.push(watchUpdates(vi.fn()));
  const close = watchUpdates(vi.fn(),vi.fn());
  close();
  await vi.advanceTimersByTimeAsync(2);
  expect(call).toHaveBeenCalledTimes(1);
  done.push(watchUpdates(vi.fn(),vi.fn()));
  await vi.advanceTimersByTimeAsync(2);
  expect(call).toHaveBeenLastCalledWith("update.check");
});

it("delivers an independent Companion update when the Aurora state does not change", async () => {
  vi.useFakeTimers();
  call.mockResolvedValue(state("current"));
  const status = vi.fn();
  done.push(watchUpdates(status));
  await vi.advanceTimersByTimeAsync(1);
  const publish = vi.mocked(subscribe).mock.calls[0][0];
  const companion = { current:"1.0.2", latest:"1.0.3", phase:"available" };
  const event = { event:"update-state", ...state("current"), companion };
  publish(event);
  publish({...event, companion:{ ...companion }});
  publish({...event, companion:{ current:"1.0.3", phase:"current" }});
  publish({ event:"update-state", ...state("current") });
  expect(status).toHaveBeenCalledTimes(4);
  expect(status.mock.calls[1][0].companion).toEqual(companion);
  expect(status.mock.calls[2][0].companion.current).toBe("1.0.3");
  expect(status.mock.calls[3][0].companion).toBeUndefined();
});

it("keeps a downloaded Aurora installer when rechecking Companion", async () => {
  vi.useFakeTimers();
  call.mockResolvedValue({ ...state("ready"), companion:{ current:"1.0.3", phase:"current" } });
  done.push(watchUpdates(vi.fn(), vi.fn()));
  await vi.advanceTimersByTimeAsync(5);
  expect(call).toHaveBeenLastCalledWith("update.companion.check");
});

it("opens the cached Companion result while the Aurora recheck is pending", async () => {
  vi.useFakeTimers();
  const snapshot = { ...state("current"), companion: { current: "1.0.2", latest: "1.0.3", phase: "available" } };
  call.mockResolvedValue(snapshot);
  const status = vi.fn(), modal = vi.fn();
  done.push(watchUpdates(status));
  await vi.advanceTimersByTimeAsync(2);
  done.push(watchUpdates(modal, vi.fn()));
  expect(modal).toHaveBeenCalledWith(snapshot);
  await vi.advanceTimersByTimeAsync(2);
  expect(call).toHaveBeenLastCalledWith("update.check");
  expect(modal).toHaveBeenCalledTimes(1);
  expect(status).toHaveBeenCalledTimes(1);
});
