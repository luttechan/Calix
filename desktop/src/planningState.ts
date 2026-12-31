import type { EventItem, Session } from "./types";
import { orderByDeadline, deadlineGroup } from "./overviewState";
import { deadlineDay, deadlineTime, eventResolved } from "./dates";
export function studyPlan(
  events: EventItem[],
  now: Date,
  budget: number,
  minutes: number,
) {
  return orderByDeadline(
    events.filter((e) => !eventResolved(e) && deadlineGroup(e, now) !== "overdue"),
  ).slice(0, Math.floor(Math.max(0, budget) / Math.max(5, minutes)));
}
export function busyDates(events: EventItem[], now: Date) {
  const dates = new Map<string, EventItem[]>();
  for (const e of events) {
    if (eventResolved(e)) continue;
    const time = deadlineTime(e);
    if (time === undefined || time <= now.getTime()) continue;
    const key = deadlineDay(e);
    const group = dates.get(key);
    if (group) group.push(e);
    else dates.set(key, [e]);
  }
  return [...dates]
    .filter(([, items]) => items.length >= 3)
    .sort((a, b) => a[0].localeCompare(b[0]));
}
export function sessionLanes(sessions: Session[], minimumMinutes = 0) {
  const minutes = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute;
  };
  const visibleEnd = (session: Session) =>
    Math.max(
      minutes(session.end_time),
      minutes(session.start_time) + minimumMinutes,
    );
  const output = new Map<number, { lane: number; count: number }>();
  for (let day = 0; day < 7; day++) {
    const rows = sessions
      .filter((s) => !s.is_online && s.day === day)
      .sort(
        (a, b) =>
          a.start_time.localeCompare(b.start_time) ||
          a.end_time.localeCompare(b.end_time) ||
          a.id - b.id,
      );
    let group: Session[] = [],
      end = 0;
    const flush = () => {
      const ends: number[] = [];
      for (const row of group) {
        let lane = ends.findIndex((e) => e <= minutes(row.start_time));
        if (lane < 0) lane = ends.length;
        ends[lane] = visibleEnd(row);
        output.set(row.id, { lane, count: 0 });
      }
      for (const row of group) output.get(row.id)!.count = ends.length;
      group = [];
    };
    for (const row of rows) {
      if (group.length && minutes(row.start_time) >= end) flush();
      group.push(row);
      end = Math.max(end, visibleEnd(row));
    }
    flush();
  }
  return output;
}
