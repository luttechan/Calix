import { isTauri } from "@tauri-apps/api/core";
import { rpc, subscribe } from "./bridge";

export type CompanionUpdate = {
  current: string;
  phase: "checking" | "available" | "current" | "error";
  latest?: string;
};

export type UpdateState = {
  companion?: CompanionUpdate;
  phase:
    | "idle"
    | "checking"
    | "current"
    | "available"
    | "downloading"
    | "ready"
    | "error"
    | "manual";
  current: string;
  latest?: string;
  message?: string;
  progress?: number;
};

type Observer = {
  show: (state: UpdateState) => void;
  check?: (error: Error) => void;
};

// There is only one updater. The status strip and dialog share the same
// read. A progress event supersedes any snapshot that was already in flight.
const observers = new Set<Observer>();
let generation = 0;
let last: UpdateState | undefined;
let pending: Promise<UpdateState | undefined> | undefined;
let detach: (() => void) | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

function deliver(state: UpdateState) {
  if (!state?.phase || !observers.size) return;
  if (last && state.phase === last.phase && state.current === last.current &&
      state.message === last.message && state.latest === last.latest &&
      state.progress === last.progress &&
      state.companion?.phase === last.companion?.phase &&
      state.companion?.current === last.companion?.current &&
      state.companion?.latest === last.companion?.latest) return;
  last = state;
  for (const observer of observers) observer.show(state);
}

function read() {
  if (pending) return pending;
  const ticket = generation;
  const snapshot = rpc<UpdateState>("update.state")
    .then(state => {
      if (ticket !== generation) return;
      deliver(state);
      return state;
    }, error => {
      if (ticket === generation) throw error;
      return undefined;
    })
    .finally(() => { if (pending === snapshot) pending = undefined; });
  pending = snapshot;
  return snapshot;
}

function schedule() {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  // The installed app sends events. Only the standalone preview needs polling.
  if (isTauri() || !observers.size) return;
  const interval = [...observers].some(listener => listener.check) ? 300 : 500;
  timer = setInterval(() => {
    if (typeof document !== "undefined" && document.hidden) return;
    void read().catch(() => {});
  }, interval);
}

export function watchUpdates(show: Observer["show"], check?: Observer["check"]) {
  const listener = { show, check };
  observers.add(listener);
  if (!detach) detach = subscribe(event => {
    if (event.event !== "update-state") return;
    generation++;
    pending = undefined;
    deliver(event as unknown as UpdateState);
  });
  // A new dialog needs a first snapshot even when the shared feed deduplicates
  // the next identical read, or the follow-up request is slow.
  if (last && (!check || last.companion || !["idle", "current", "error"].includes(last.phase))) show(last);
  schedule();
  void read().then(state => {
    if (!check || !state || !observers.has(listener)) return;
    if (["idle", "current", "error"].includes(state.phase)) return rpc("update.check");
    // Preserve a prepared Aurora installer while refreshing the optional pack.
    if (state.phase !== "checking" && state.companion && state.companion.phase !== "checking") {
      return rpc("update.companion.check");
    }
  }).catch(error => {
    if (observers.has(listener)) check?.(error);
  });
  return () => {
    observers.delete(listener);
    if (!observers.size) {
      generation++;
      pending = last = undefined;
      detach?.();
      detach = undefined;
    }
    schedule();
  };
}
