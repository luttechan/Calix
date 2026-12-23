import { colors, type Color, clockTime, minutes, type Block, type FocusInterval } from "./plannerData";

export const hour = 3600;
const dayEnd = 24 * hour;

export function planIntervals(blocks: Block[]): FocusInterval[] {
  return blocks
    .filter((b) => b.at)
    .map((b) => {
      const start = minutes(b.at) * 60;
      return { start, end: start + b.duration * 60, title: b.title };
    });
}

export function timeRange({ start, end }: FocusInterval) {
  const precise = end - start < 60 && end > start;
  const at = (s: number) =>
    clockTime(Math.floor(s / 60)) + (precise ? ":" + String(s % 60).padStart(2, "0") : "");
  return start === end ? at(start) : at(start) + " – " + at(end);
}

// The rail is a wall clock. It neither estimates start times from totals nor
// changes the duration credited by the timer when two devices overlap.
export function dailyRail(spans: FocusInterval[], total: number) {
  const entries = [...spans].sort((a, b) => a.start - b.start || a.end - b.end);
  const first = Math.min(5, Math.floor((entries[0]?.start ?? dayEnd) / hour));
  const hours = Array.from({ length: 25 - first }, (_, i) => ({
    at: (first + i) * hour,
    entries: [] as FocusInterval[],
    active: false,
  }));
  const bands: { start: number; end: number; title: string | null }[] = [];
  let known = 0;
  for (const entry of entries) {
    const { start, end } = entry;
    known += end - start;
    hours[Math.floor(start / hour) - first].entries.push(entry);
    const prev = bands.at(-1);
    if (
      prev &&
      (prev.start === start || start < prev.end || (start === prev.end && entry.title === prev.title))
    ) {
      prev.end = Math.max(end, prev.end);
      if (prev.title !== entry.title) prev.title = null;
    } else {
      bands.push({ start, end, title: entry.title });
    }
  }
  for (const row of hours)
    row.active = bands.some(({ start, end }) => start < row.at + hour && row.at < end && start < end);
  const position = (seconds: number) => ((seconds - first * hour) / (dayEnd - first * hour)) * 100;
  return { entries, hours, bands, position, untimed: Math.max(0, total - known) };
}

// Match the day's actual sessions to the user's plan by subject or task.
// Unplanned subjects get distinct inks in order of first appearance.
export function subjectTones(blocks: Block[], entries: FocusInterval[]) {
  const tones = new Map<string, Color>();
  const subjects = new Map<string, Color>();
  for (const block of blocks) {
    if (block.subject && !subjects.has(block.subject)) subjects.set(block.subject, block.color);
    if (!subjects.has(block.title)) subjects.set(block.title, block.color);
  }
  for (const { title } of entries) {
    const tone = subjects.get(title);
    if (tone) tones.set(title, tone);
  }
  const used = new Set(tones.values());
  const available = colors.filter((ink) => !used.has(ink));
  let next = 0;
  for (const { title } of entries) {
    if (!tones.has(title)) tones.set(title, available.shift() ?? colors[next++ % colors.length]);
  }
  return tones;
}
