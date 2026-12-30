import { deadlineDay } from "./dates";
import type { Task } from "./types";

// Groups may overlap (e.g. today and all), but a task has just one day.
// Keep filter counts independent from sorting and the current page.
export function groupTasks(category: Task[], today: string) {
  const groups = { all: category, today: [] as Task[], late: [] as Task[], later: [] as Task[], blank: [] as Task[] };
  const openCounts = { all:0, today:0, late:0, later:0, blank:0 };
  let done = 0;
  for (const task of category) {
    const isOpen = task.status_kind === "open";
    if (isOpen) openCounts.all++;
    if (task.status_kind === "done") done++;
    const day = deadlineDay(task);
    const key = !task.due_at ? "blank" : day === today ? "today" : day > today ? "later" : day && isOpen ? "late" : null;
    if (!key) continue;
    groups[key].push(task);
    if (isOpen) openCounts[key]++;
  }
  return { groups, done, openCounts };
}

export function taskCounts(tasks: readonly Task[]) {
  const counts = new Map<number,number>();
  for (const task of tasks)
    counts.set(task.section_id,(counts.get(task.section_id) ?? 0)+1);
  return counts;
}
