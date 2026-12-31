export const DEFAULT_FOCUS_COMMENTS = { heading: "집중 타이머", focus_end: "집중 종료", break_end: "휴식 종료", widget: "기본 메시지를 바꿔주세요" };
export type FocusComments = typeof DEFAULT_FOCUS_COMMENTS;
export const focusSources = {
  checklist: "체크리스트", calendar: "달력", timetable: "시간표", planner: "플래너",
  library: "서재", research: "연구실", assignment: "과제", home: "홈",
} as const;
export type FocusSource = keyof typeof focusSources;

export function plannedActivity(block: Pick<import("./plannerData").StudyLink, "category" | "id">, from: "planner" | "research" = "planner") {
  const source: FocusSource = from === "research" ? "research" :
    block.category === "reading" ? "library" : block.category === "assignment" ? "assignment" : "planner";
  // A planner and the bookshelf can each have an item with the same id.
  const id = (source === from ? "" : "plan:") + (block.id ?? "");
  return {source, source_id: id.slice(0, 512)};
}
export type FocusState = {
  source?: FocusSource | "";
  source_id?: string;
  activity?: string;
  study_subject?: string;
  study_kind?: "" | "review" | "exam" | "reading" | "research" | "lecture" | "assignment" | "anki";
  anki?: boolean;
  comments?: FocusComments;
  session_id?: string;
  running: boolean;
  napping?: boolean;
  nap_elapsed_ms?: number;
  rest_alert_minutes?: number;
  count_sleep?: boolean;
  clock_revision?: number;
  mode: "pomodoro" | "free";
  preset?: "pomodoro" | "personal" | "task";
  phase: "focus" | "break";
  round: number;
  elapsed: number;
  elapsed_ms?: number;
  duration: number;
  work: number;
  short: number;
  long: number;
  finished: boolean;
};
// Anchor Discord's running clock at the engine sample, not at app launch,
// panel mount, a status change, or the most recent Discord connection.
export function focusOrigin(timer: Pick<FocusState,"running" | "finished" | "phase" | "napping" | "elapsed" | "elapsed_ms">, now: number) {
  const ms = timer.elapsed_ms ?? timer.elapsed * 1000;
  if (!timer.running || timer.finished || timer.phase !== "focus" || timer.napping || !Number.isFinite(ms) || ms < 0) return undefined;
  return Math.floor((now - ms) / 1000);
}

function elapsedMilliseconds(state: FocusState, elapsedSinceRead: number) {
  return (state.elapsed_ms ?? state.elapsed * 1000) + (state.running ? Math.max(0, elapsedSinceRead) : 0);
}

export function focusSeconds(state: FocusState, elapsedSinceRead: number) {
  const elapsed = Math.floor(elapsedMilliseconds(state, elapsedSinceRead) / 1000);
  return state.mode === "free" ? elapsed : Math.max(0, state.duration - elapsed);
}

export function hasFocusSession(state: FocusState | null) {
  return Boolean(state && (state.napping || (!state.finished &&
    (state.running || state.session_id || (state.elapsed_ms ?? state.elapsed * 1000) > 0))));
}

export type WidgetDismissal = "anki" | "minimized" | `linked:${string}` | null;

export function widgetOrigin(state: FocusState | null): Exclude<WidgetDismissal, null> {
  if (state?.anki) return "anki";
  if (state?.source && state.session_id) return `linked:${state.session_id}`;
  return "minimized";
}

export function focusWidgetVisible(
  state: FocusState | null,
  pinned: boolean,
  minimized: boolean,
  dismissed: WidgetDismissal,
) {
  if (!hasFocusSession(state)) return false;
  if (pinned) return true;
  const origin = widgetOrigin(state);
  return dismissed !== origin && (origin !== "minimized" || minimized);
}

export function nextFocusTick(state: FocusState, elapsedSinceRead: number) {
  return Math.ceil(1000 - elapsedMilliseconds(state, elapsedSinceRead) % 1000);
}

export function sameRunningFocus(before: FocusState | null, after: FocusState) {
  return Boolean(before?.running && after.running && before.session_id === after.session_id
    && before.phase === after.phase && before.round === after.round && before.mode === after.mode
    && before.duration === after.duration && before.clock_revision === after.clock_revision);
}

export function timerText(seconds: number, withHours = false) {
  const value = Math.max(0, Math.floor(seconds));
  const pad = (amount: number) => amount.toString().padStart(2, "0");
  const hours = withHours ? Math.floor(value / 3600) : 0;
  const minutes = Math.floor(value / 60) - hours * 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(value % 60)}` : `${pad(minutes)}:${pad(value % 60)}`;
}

export const focusAlarmThresholds = [300, 180, 60, 30, 10] as const;

export function crossedFocusAlarm(previous: number, remaining: number, selected: readonly number[], fired: ReadonlySet<number>) {
  if (remaining <= 0 || remaining > previous) return undefined;
  // Do not announce stale marks if the display was briefly suspended.
  return focusAlarmThresholds.find(seconds => selected.includes(seconds) && !fired.has(seconds)
    && seconds < previous && seconds >= remaining && seconds - remaining <= 2);
}

export function napSeconds(state: FocusState | null, sinceSample: number) {
  if (!state) return 0;
  return Math.floor(((state.nap_elapsed_ms ?? 0) + (state.napping ? Math.max(0, sinceSample) : 0)) / 1000);
}
