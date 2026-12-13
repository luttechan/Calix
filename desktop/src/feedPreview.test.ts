import { expect, it } from "vitest";
import { feedPreview } from "./stageProgress";

const state = { tier: 0, earnedTier: 0, balance: 101, free: 1, growth: 2.75, growth_penalty: .25,
  next: 24, foodGrowth: 2.1 };

it("spends free food first and counts exact hundredths to the next unlock", () => {
  expect(feedPreview(state, 1)).toEqual({ free: 1, cost: 0, gain: 2.1, left: 100, toNext: 10 });
  expect(feedPreview(state, 10)).toEqual({ free: 1, cost: 9, gain: 21, left: 91, toNext: 10 });
  expect(feedPreview({ ...state, growth: 2.74 }, 101)).toMatchObject({ cost: 100, left: 0, toNext: 11 });
});

it("omits the shortcut for max level and tester previews", () => {
  expect(feedPreview({ ...state, next: null }, 5).toNext).toBe(0);
  expect(feedPreview({ ...state, tier: 8 }, 5).toNext).toBe(0);
  expect(feedPreview({ ...state, stageGrowth: 23 }, 5).toNext).toBe(0);
});
