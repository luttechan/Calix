import { describe, it, expect } from "vitest";
import { nextGap, inWindow, monthDays, placement, canPlace } from "./projectData";
import type { Block } from "./plannerData";
const day = "2028-02-29",
  tomorrow = "2028-03-01";
const row: Block = {
  title: "a",
  id: "one",
  day,
  at: "09:00",
  category: "review",
  subject: "A",
  color: "iris",
  duration: 60,
  note: "",
  priority: true,
  done: false,
};
describe("views of one planner block", () => {
  it("aligns to Monday and keeps leap days, January and December on the right page", () => {
    const all = monthDays(day);
    expect(all[0]).toBe("2028-01-31");
    expect(all.at(-1)).toBe("2028-03-05");
    expect(inWindow([row], tomorrow, "week")).toHaveLength(1);
    expect(inWindow([row], tomorrow, "month")).toHaveLength(0);
    expect(monthDays("2026-12-27").at(-1)).toBe("2027-01-03");
  });
  it("never moves a completed task into the future or swaps an overlap for a later entry", () => {
    const a = { ...row, done: true };
    expect(canPlace([a], { ...a, day: tomorrow }, day)).not.toBe("");
    expect(canPlace([row], { ...row, id: "other" }, day)).not.toBe("");
    expect(canPlace([row], { ...row, at: "23:45" }, day)).not.toBe("");
    expect(canPlace([row], row, day)).toBe("");
    expect(nextGap([a], day, 60)).toBe("10:00");
    expect(nextGap([a], tomorrow, 60)).toBe("09:00");
  });
  it("changes quadrant without creating a new task", () => {
    expect([
      placement({ ...row, urgent: true }),
      placement(row),
      placement({ urgent: true }),
      placement({}),
    ]).toEqual([0, 1, 2, 3]);
  });
});
