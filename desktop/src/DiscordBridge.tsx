import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useFocus, useRewards, useFocusOrigin } from "./Study";
import { useHost } from "./companion/host";
import { useLanguage } from "./i18n";
import { cardFor, parsePreference, type Preference, type Card } from "./discordPrefs";

type Status = "off" | "connecting" | "waiting" | "standby" | "active" | "unavailable";
const watchers = new Set<() => void>();
function subscribe(fn: () => void) { watchers.add(fn); return () => {watchers.delete(fn);}; }
function refresh() { for (const fn of watchers) fn(); }
let status: Status = "off";
function report(next: Status) {
  if (next !== status) { status = next; refresh(); }
}

export function usePresenceStatus() {
  return useSyncExternalStore(subscribe, () => status);
}

// guideScope is an opaque, stable profile id. plannerContext rotates at launch.
// This setting is local to the profile on this PC, never part of an export.
const volatile = new Map<string, string>();
function read(key: string) {
  try { return volatile.get(key) ?? localStorage.getItem(key); }
  catch { return null; }
}
export function useDiscord(scope: string) {
  const key = "calix:discord:v1:" + scope;
  const raw = useSyncExternalStore(subscribe, () => read(key));
  const pref = useMemo(() => parsePreference(raw), [raw]);
  function update(patch: Partial<Preference>) {
    const value = JSON.stringify({...parsePreference(read(key)), ...patch});
    let saved = false;
    try {
      localStorage.setItem(key, value);
      volatile.delete(key);
      saved = true;
    } catch {
      // Keep an unsaved caption in the local editor, never in the publisher.
      if (patch.message === "custom") return false;
      // Always allow immediate opt-out, even if this profile is out of space.
      try { localStorage.removeItem(key); } catch { /* Session-only preference */ }
      volatile.set(key, value);
    }
    refresh();
    return saved;
  }
  return {pref, update};
}

let version = 0;
function publish(card: Card | null) {
  const ticket = ++version;
  void invoke("discord_presence", {card}).catch(() => {
    if (ticket === version) report(card ? "unavailable" : "off");
  });
}

// The preview and IPC always use the same projection of the live timer.
export function useDiscordCard(pref: Preference) {
  const {ganaUnlocked, hidden} = useHost();
  const timer = useFocus();
  const growth = useRewards();
  const language = useLanguage();
  const since = useFocusOrigin();
  return cardFor(pref, ganaUnlocked, timer, language, growth, since, hidden);
}

// Mounted beside the global timer. Navigation and hiding to the tray keep
// the same session. A privacy lock or profile change unmounts it.
export function DiscordBridge({scope}: {scope: string}) {
  const {pref} = useDiscord(scope);
  const {ready} = useHost();
  const enabled = pref.enabled && ready;
  const {picture,message,custom,session,language,kind,subject,since,level} = useDiscordCard(pref);
  const latest = useRef<Card | null>(null);
  const connected = useRef(false);
  useEffect(() => {
    if (!enabled || !isTauri()) return;
    latest.current = {picture,message,custom,session,language,kind,subject,since,level};
    if (connected.current) publish(latest.current);
  }, [enabled,scope,picture,message,custom,session,language,kind,subject,since,level]);

  useEffect(() => {
    if (!enabled) return;
    if (!isTauri()) { report("unavailable"); return; }
    let alive = true;
    report("connecting");
    const listening = listen<Status>("discord:status", e => {
      if (alive && e.payload !== "off") report(e.payload);
    }).then(off => {
      if (alive) {
        connected.current = true;
        publish(latest.current);
      }
      return off;
    }).catch(() => {
      if (alive) report("unavailable");
    });
    return () => {
      alive = false;
      latest.current = null;
      if (connected.current) publish(null);
      connected.current = false;
      report("off");
      void listening.then(off => off?.());
    };
  }, [enabled, scope]);
  return null;
}
