// The guide stores only page IDs. The web view and the local profile scope are
// separate from the sync payload and the short-lived planner session ID.
export type GuideProgress = { enabled: boolean; seen: string[] };
const memory = new Map<string, GuideProgress>();
const key = (scope: string) => "calix-menu-guide-v1:" + scope;

export function parseProgress(value: string | null): GuideProgress {
  try {
    const raw = JSON.parse(value || "{}");
    const ids: unknown[] = Array.isArray(raw?.seen) ? raw.seen : [];
    return {
      enabled: raw?.enabled !== false,
      seen: [...new Set(ids.filter((id): id is string =>
        typeof id === "string" && /^[a-z][a-z0-9-]{0,40}$/.test(id)))].slice(0, 150),
    };
  } catch {
    return { enabled: true, seen: [] };
  }
}

export function progress(scope: string): GuideProgress {
  const previous = memory.get(scope);
  if (previous) return previous;
  let data: string | null = null;
  try { data = localStorage.getItem(key(scope)); } catch { /* session only */ }
  const value = parseProgress(data);
  memory.set(scope, value);
  return value;
}

function write(scope: string, value: GuideProgress) {
  memory.set(scope, value);
  try { localStorage.setItem(key(scope), JSON.stringify(value)); } catch { /* session only */ }
}

export function markSeen(scope: string, id: string) {
  const current = progress(scope);
  if (!current.seen.includes(id)) write(scope, { ...current, seen: [...current.seen, id] });
}

export function setGuideEnabled(scope: string, enabled: boolean, reset = false) {
  write(scope, { enabled, seen: reset ? [] : progress(scope).seen });
  window.dispatchEvent(new Event("calix-guide-setting"));
}

export function observeGuide(fn: () => void) {
  window.addEventListener("calix-guide-setting", fn);
  return () => window.removeEventListener("calix-guide-setting", fn);
}

export function available(scope: string, id: string) {
  const { enabled, seen } = progress(scope);
  return enabled && !seen.includes(id);
}
