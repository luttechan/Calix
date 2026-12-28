import { expect, test } from "vitest";
import { plannedActivity, crossedFocusAlarm, focusSeconds, focusWidgetVisible, hasFocusSession, nextFocusTick, sameRunningFocus, timerText, type FocusState } from "./focusState";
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
test("the day desk and study page use the same activity for a plan", () => {
  expect(plannedActivity({category:"reading",id:"a"})).toEqual({source:"library",source_id:"plan:a"});
  expect(plannedActivity({category:"assignment",id:"a"})).toEqual({source:"assignment",source_id:"plan:a"});
  expect(plannedActivity({category:"reading",id:"a"}, "research")).toEqual({source:"research",source_id:"a"});
  for (const category of ["study", "exam", "review"] as const) {
    expect(plannedActivity({category,id:"a"})).toEqual({source:"planner", source_id:"a"});
  }
});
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


test("a session paused before the first tick remains resumable from the widget", () => {
  const initial = { ...state, running: false, elapsed: 0, elapsed_ms: 0 };
  expect(hasFocusSession(initial)).toBe(false);
  const paused = { ...initial, session_id: "just-started" };
  expect(hasFocusSession(paused)).toBe(true);
  expect(hasFocusSession({ ...paused, finished: true })).toBe(false);
  expect(hasFocusSession({ ...initial, napping: true })).toBe(true);
});

test("a five-minute timer does not announce five minutes left on start or resume", () => {
  const alarms = [300, 180];
  expect(crossedFocusAlarm(300, 300, alarms, new Set())).toBeUndefined();
  expect(crossedFocusAlarm(300, 299, alarms, new Set())).toBeUndefined();
  expect(crossedFocusAlarm(181, 179, alarms, new Set())).toBe(180);
});

test("Anki opens the mini timer on the first card with Calix visible, covered or minimized", () => {
  const card = { ...state, mode: "free" as const, anki: true, elapsed: 0, session_id: "a" };
  for (const minimized of [false, true]) {
    expect(focusWidgetVisible(card, false, minimized, null)).toBe(true);
    expect(focusWidgetVisible(card, false, minimized, "minimized")).toBe(true);
    expect(focusWidgetVisible({ ...card, running: false }, false, minimized, null)).toBe(true);
    expect(focusWidgetVisible(card, false, minimized, "anki")).toBe(false);
    expect(focusWidgetVisible({ ...card, session_id: "subdeck" }, false, minimized, "anki")).toBe(false);
    expect(focusWidgetVisible(card, true, minimized, "anki")).toBe(true);
    expect(focusWidgetVisible({ ...card, running: false, anki: false, session_id: "" }, false, minimized, null)).toBe(false);
  }
});
test("regular timers follow pin and minimize state independently of an Anki dismissal", () => {
  expect(focusWidgetVisible(state, false, false, null)).toBe(false);
  expect(focusWidgetVisible(state, false, true, "anki")).toBe(true);
  expect(focusWidgetVisible(state, false, true, "minimized")).toBe(false);
  expect(focusWidgetVisible(state, true, false, null)).toBe(true);
  expect(focusWidgetVisible(null, true, true, null)).toBe(false);
  expect(focusWidgetVisible({ ...state, finished: true }, true, true, null)).toBe(false);
});

test("menu launches follow one task, including pauses and manual window dismissal", () => {
  const task = {...state,mode:"free" as const,source:"library" as const,session_id:"r1",running:true};
  expect(focusWidgetVisible(task,false,false,null)).toBe(true);
  expect(focusWidgetVisible({...task,running:false},false,false,null)).toBe(true);
  expect(focusWidgetVisible(task,false,true,"linked:r1")).toBe(false);
  expect(focusWidgetVisible({...task,session_id:"r2"},false,false,"linked:r1")).toBe(true);
  expect(focusWidgetVisible(task,true,false,"linked:r1")).toBe(true);
});
