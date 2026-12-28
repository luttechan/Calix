// In-memory only. The owner is the current unlocked workspace, never a
// shared browser profile or sessionStorage. Each date has its own draft.
function dayEntries() {
  let values: Readonly<Record<string, string>> = {};
  const listeners = new Set<() => void>();
  return {
    read: () => values,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    edit(day: string, value: string, previous: string | undefined) {
      // A completed save may arrive after returning to the same input.
      if ((!value && values[day] !== previous) || value === values[day]) return;
      const next = { ...values };
      if (value) next[day] = value;
      else delete next[day];
      values = next;
      for (const listener of listeners) listener();
    },
  };
}

export function quickEntries() {
  return { task: dayEntries(), plan: dayEntries() };
}
