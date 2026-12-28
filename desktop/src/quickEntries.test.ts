import { expect, it, vi } from "vitest";
import { quickEntries } from "./quickEntries";

it("keeps the desk, plan, days and users separate", () => {
  const { task, plan } = quickEntries();
  task.edit("day1", "a", undefined);
  task.edit("day2", "b", undefined);
  plan.edit("day1", "c", undefined);
  expect(task.read()).toEqual({ day1: "a", day2: "b" });
  expect(plan.read()).toEqual({ day1: "c" });
  expect(quickEntries().task.read()).toEqual({});
});

it("never clears the new draft when an older save finishes", () => {
  const { plan } = quickEntries();
  const listener = vi.fn();
  const stop = plan.subscribe(listener);
  plan.edit("today", "first", undefined);
  const saved = plan.read();
  plan.edit("today", "second", saved.today);
  plan.edit("today", "", saved.today);
  expect(plan.read().today).toBe("second");
  expect(saved.today).toBe("first");
  stop();
  plan.edit("today", "", "second");
  expect(plan.read()).toEqual({});
  expect(listener).toHaveBeenCalledTimes(2);
});
