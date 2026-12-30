import { describe, expect, it } from "vitest";
import { deadlineDay, deadlineTime, orderByDeadline } from "./dates";
import { courseProgress, groupDeadlines } from "./overviewState";
import { filterSchedule, searchSchedule } from "./scheduleRules";
import { fitHourSize } from "./useTimetableScale";
import { placeGuide } from "./guidePlacement";
import { papers } from "./practiceCatalogue";
import { cueAfter, dueCue, nextExamTick, schedule } from "./practiceTime";
import type { EventItem, Task } from "./types";
import { groupTasks, taskCounts } from "./checklistIndex";

const event = (title: string, due_at: string | null, completed = false, kind = "assignment") =>
  ({ title, kind, course_id: 8, course_name: "기초 수학", due_at, completed } as EventItem);
const now = new Date("2026-12-29T15:00:00Z");

describe("deadline index and stable filters", () => {
  it("invalidates both the instant and day after an edit or clear", () => {
    const row = event("자료", "2026-12-29T14:59:59Z");
    expect(deadlineDay(row)).toBe("2026-12-29");
    row.due_at = "2026-12-29T15:00:00Z";
    expect(deadlineDay(row)).toBe("2026-12-30");
    expect(deadlineTime(row)).toBe(now.getTime());
    for (const value of ["bad", "", null]) {
      row.due_at = value;
      expect(deadlineTime(row)).toBeUndefined();
      expect(deadlineDay(row)).toBe("");
    }
  });
  it("keeps input order for ties and leaves imported data unmodified", () => {
    const a = event("z", now.toISOString()), b = event("a", now.toISOString());
    const c = event("undated", null), d = event("invalid", "not-a-time");
    const rows = Object.freeze([c, a, d, b]);
    expect(orderByDeadline(rows)).toEqual([a,b,c,d]);
    expect(rows).toEqual([c,a,d,b]);
  });
  it("respects the school day, exact deadline and overdue boundary", () => {
    const rows = [event("a", "2026-12-29T15:00:01Z"), event("b", now.toISOString()), event("c", null)];
    const groups = groupDeadlines(rows, now);
    expect(groups.get("today")).toEqual([rows[0]]);
    expect(groups.get("overdue")).toEqual([rows[1]]);
    expect(groups.get("undated")).toEqual([rows[2]]);
  });
  it("filters without mutating the shared result or formatting dates on text queries", () => {
    const rows = [event("한글", "2026-12-28T16:00:00Z"), event("한글 문서", null, true), event("발표", null)];
    const search = searchSchedule(rows, "8", "ㅎㄱ ㄱㅊ", () => { throw Error("unexpected date lookup"); });
    expect(filterSchedule(search, "pending", +now).filtered).toEqual([rows[0]]);
    expect(filterSchedule(search, "done", +now).filtered).toEqual([rows[1]]);
    expect(filterSchedule(search, "all", +now).totals).toEqual({all:2, done:1, pending:1, overdue:1});
    expect(search.rows).toEqual(rows.slice(0,2));
    expect(rows).toHaveLength(3);
  });
  it("counts separate completed and total course work, ignoring unrelated events", () => {
    expect(courseProgress([event("a", null), event("b", null,true), event("v",null,true,"movie"),
      event("other",null,true,"personal")])).toEqual({assignments:"1/2",videos:"1/1"});
    expect(courseProgress([])).toEqual({assignments:"0/0",videos:"0/0"});
  });
});

describe("checklist grouping", () => {
  it("keeps completed, open and dismissed counts separate while filtering by day", () => {
    const make = (date: string|null, state: string, section=1) =>
      ({due_at:date, status_kind:state, section_id:section} as Task);
    const tasks = [
      make("2026-12-30","done"), make("2026-12-30","open"), make("2026-12-29","open"),
      make("2026-12-29","done"), make("2026-12-31","other",2), make(null,"open",2), make("bad","open",3),
    ];
    const {groups,done,openCounts} = groupTasks(tasks,"2026-12-30");
    expect(done).toBe(2);
    expect(groups.today).toEqual(tasks.slice(0,2));
    expect(groups.late).toEqual([tasks[2]]);
    expect(groups.later).toEqual([tasks[4]]);
    expect(groups.blank).toEqual([tasks[5]]);
    expect(openCounts).toEqual({all:4,today:1,late:1,later:0,blank:1});
    expect([...taskCounts(tasks)]).toEqual([[1,4],[2,2],[3,1]]);
  });
});

describe("retaining menu access", () => {
  it("leaves the rail clickable at compact and full widths", () => {
    for (const [width,rail] of [[820,60],[1366,220]]) {
      const p = placeGuide({left:rail+32,top:200,width:180,height:40}, {width:315,height:157},
        {width,height:640}, false, rail);
      expect(p.left).toBeGreaterThanOrEqual(rail+12);
      expect(p.left+315).toBeLessThanOrEqual(width-12);
    }
  });
  it("uses the visible span for evening classes and keeps scale limits", () => {
    expect(fitHourSize(660, 480, 1140)).toBe(60);
    expect(fitHourSize(660, 420, 1320)).toBe(44);
    expect(fitHourSize(160, 0, 1440)).toBe(38);
    expect(fitHourSize(920, 480, 600)).toBe(64);
  });
});

describe("exam tick scheduling", () => {
  it("preserves chronology and the last eligible cue for every built-in paper", () => {
    for (const p of papers) {
      const s = schedule(p);
      const times = s.cues.map(a=>a.at);
      expect(times).toEqual([...times].sort((a,b)=>a-b));
      for (const at of times) {
        expect(cueAfter(s.cues,at)).toBe(times.lastIndexOf(at)+1);
        expect(dueCue(s,at-1,at)).toEqual(s.cues[times.lastIndexOf(at)]);
        expect(dueCue(s,at,at)).toBeUndefined();
      }
    }
  });
  it("wakes at a preload, second, cue or final boundary without polling", () => {
    const s = {phases:[],end:50005,work:0,cues:[{stage:0,clip:1,at:30405,label:"bell"}]};
    expect(nextExamTick(s,0)).toBe(405);
    expect(nextExamTick(s,405)).toBe(595);
    expect(nextExamTick(s,30000)).toBe(405);
    expect(nextExamTick(s,30405)).toBe(595);
    expect(nextExamTick(s,50000)).toBe(5);
    expect(dueCue(s,0,34405)).toBeUndefined();
  });
});
