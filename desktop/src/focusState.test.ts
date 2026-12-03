import { expect, test } from "vitest";
import { crossedFocusAlarm, focusSeconds, nextFocusTick, sameRunningFocus, timerText, type FocusState } from "./focusState";
const state: FocusState = {
  running: true,
  mode: "pomodoro",
  phase: "focus",
  round: 0,
  elapsed: 30,
  duration: 1500,
  work: 25,
  short: 5,
  long: 15,
  finished: false,
};
test("timer uses elapsed time instead of number of ticks", () => {
  expect(focusSeconds(state, 120000)).toBe(1350);
  expect(focusSeconds(state, 2000000)).toBe(0);
  expect(focusSeconds({ ...state, running: false }, 120000)).toBe(1470);
  expect(focusSeconds({ ...state, mode: "free" }, 120000)).toBe(150);
  expect(timerText(1350)).toBe("22:30");
});

test("free timer keeps the 6 and 7 second boundary across a fractional sample", () => {
  const sampled: FocusState = { ...state, mode: "free", elapsed: 6, elapsed_ms: 6500, session_id: "sample" };
  expect(focusSeconds(sampled, 499)).toBe(6);
  expect(nextFocusTick(sampled, 0)).toBe(500);
  expect(focusSeconds(sampled, 500)).toBe(7);
  expect(nextFocusTick(sampled, 500)).toBe(1000);
  expect(focusSeconds(sampled, 1499)).toBe(7);
  expect(focusSeconds(sampled, 1500)).toBe(8);
  expect(sameRunningFocus(sampled, { ...sampled, elapsed_ms: 7125 })).toBe(true);
  expect(sameRunningFocus(sampled, { ...sampled, running: false })).toBe(false);
  expect(sameRunningFocus(sampled, { ...sampled, session_id: "new" })).toBe(false);
});

test("Pomodoro alerts use selected thresholds once and ignore stale marks", () => {
  const selected = [300, 180, 60, 30, 10];
  for (const seconds of selected) {
    expect(crossedFocusAlarm(seconds + 1, seconds, selected, new Set())).toBe(seconds);
    expect(crossedFocusAlarm(seconds + 1, seconds, selected, new Set([seconds]))).toBeUndefined();
    expect(crossedFocusAlarm(seconds + 1, seconds, [], new Set())).toBeUndefined();
  }
  expect(crossedFocusAlarm(35, 29, selected, new Set())).toBe(30);
  expect(crossedFocusAlarm(35, 26, selected, new Set())).toBeUndefined();
  expect(crossedFocusAlarm(12, 0, selected, new Set())).toBeUndefined();
});

test("free focus adds hours at 60 minutes without changing the Pomodoro countdown", () => {
  expect(timerText(3599, true)).toBe("59:59");
  expect(timerText(3600, true)).toBe("1:00:00");
  expect(timerText(7325, true)).toBe("2:02:05");
  expect(timerText(3600)).toBe("60:00");
});
