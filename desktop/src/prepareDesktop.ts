import { isTauri } from "@tauri-apps/api/core";
import { rpc } from "./bridge";
import { restoreMotionPreference } from "./motion";
import type { Snapshot } from "./types";

// This entry runs only in the main WebView. Start the engine and issue its
// first local read while React, styles and the rest of the app are loading.
let initial: Promise<Snapshot> | undefined;
export function prepareDesktop() {
  restoreMotionPreference();
  if (!isTauri()) return;
  initial = rpc<Snapshot>("bootstrap");
  // The engine can fail before React has registered its error boundary.
  void initial.catch(() => {});
}

export function workspaceSnapshot() {
  const pending = initial;
  initial = undefined;
  return pending ?? rpc<Snapshot>("bootstrap");
}
