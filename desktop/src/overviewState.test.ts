import {expect,test} from 'vitest';
import {deadlineGroup,orderByDeadline,groupDeadlines,indexCourses} from './overviewState';
import type {EventItem} from './types';
const event=(due_at:string|null,completed=false)=>({title:'과제',due_at,completed}) as EventItem;
test('deadline groups handle completed, missing, invalid and day boundaries',()=>{
 const now=new Date('2026-11-20T12:00:00+09:00');
 expect(deadlineGroup(event('2026-11-20T11:59:00+09:00'),now)).toBe('overdue');
 expect(deadlineGroup(event('2026-11-20T23:59:59+09:00'),now)).toBe('today');
 expect(deadlineGroup(event('2026-11-21T00:00:00+09:00'),now)).toBe('week');
 expect(deadlineGroup(event('2026-11-27T12:00:00+09:00'),now)).toBe('week');
 expect(deadlineGroup(event('2026-11-27T12:00:01+09:00'),now)).toBe('later');
 expect(deadlineGroup(event('2026-11-28T00:00:00+09:00'),now)).toBe('later');
 expect(deadlineGroup(event(now.toISOString()),now)).toBe('overdue');
 expect(deadlineGroup(event('2026-11-20T15:00:00Z'),now)).toBe('week');
 expect(deadlineGroup(event(null),now)).toBe('undated');
 expect(deadlineGroup(event('invalid'),now)).toBe('undated');
 expect(deadlineGroup(event(null,true),now)).toBe('completed');
});
test('sort keeps missing dates last without changing original order',()=>{
 const input=[event(null),event('2026-11-21'),event('2026-11-20')];
 expect(orderByDeadline(input)).toEqual([input[2],input[1],input[0]]);
 expect(input[0].due_at).toBeNull();
});
test("keeps imported courses without work and indexes orphan tasks by their own ID", () => {
 const pending={...event(null),course_id:2,course_name:""};
 const done={...pending,completed:true};
 const extra={...pending,course_id:3,course_name:"Seminar"};
 const rows=indexCourses([{id:1,name:"Empty"},{id:2,name:"A"}],[pending,done,extra],"Personal");
 expect(rows.find(c=>c.id===1)?.items).toEqual([]);
 expect(rows.find(c=>c.id===2)).toEqual({id:2,name:"A",items:[pending,done],pending:[pending]});
 expect(rows.find(c=>c.id===3)?.name).toBe("Seminar");
 expect(indexCourses([], [pending], "Personal")[0].name).toBe("Personal");
});
test("one grouping pass retains the complete order behind the visible batch", () => {
 const rows=Array.from({length:1450},(_,i)=>({...event(null),key:String(i)}));
 const groups=groupDeadlines(rows, new Date());
 expect(groups.size).toBe(1);
 expect(groups.get("undated")).toEqual(rows);
});
