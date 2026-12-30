import { useSyncExternalStore } from "react";
import { dateKey } from "./dates";
import { invalidateMenuReads } from "./menuReads";

// One school-day rollover per window. A focus or visibility change also
// catches up after sleep without polling the calendar in each open card.
const watchers = new Set<() => void>();
let day = dateKey();
let timer: number | undefined;
function check() {
  window.clearTimeout(timer);
  const now = Date.now();
  const next = dateKey(new Date(now));
  timer = window.setTimeout(check, 86400000 - ((now + 9 * 3600000) % 86400000) + 20);
  if (next === day) return;
  day = next;
  // Cancel reuse of yesterday’s pending reads before notifying subscribers.
  invalidateMenuReads("focus.totals", "focus.achievements", "anki.read", "anki.forecast");
  for (const update of watchers) update();
}
function subscribe(update: () => void) {
  watchers.add(update);
  if (watchers.size === 1) {
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    check();
  }
  return () => {
    watchers.delete(update);
    if (watchers.size) return;
    window.clearTimeout(timer);
    window.removeEventListener("focus",check);
    document.removeEventListener("visibilitychange",check);
  };
}
const current = () => watchers.size ? day : dateKey();
export const useKoreanDay = () => useSyncExternalStore(subscribe, current, current);
