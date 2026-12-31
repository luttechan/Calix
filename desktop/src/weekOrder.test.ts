import { describe, expect, it } from "vitest";
import { agendaQuery } from "./agendaSearch";
import { layoutCalendarWeek } from "./calendarRanges";
import { monthGrid } from "./dates";
import { monthDays } from "./projectData";
import type { EventItem } from "./types";
import { weekOrders, weekOrigin, weekColumn } from "./weekOrder";

describe("calendar week origin",()=>{
  it("retains Monday for old profiles and invalid values",()=>{
    for(const val of [null,undefined,"saturdays","日",7])expect(weekOrigin(val)).toBe("monday");
    expect(weekOrigin("sunday")).toBe("sunday");
    expect(monthGrid("2026-11")[0]).toBe("2026-10-26");
    expect(monthGrid("2026-11","sunday")[0]).toBe("2026-11-01");
    expect(monthGrid("2026-02","sunday").slice(0,28).at(-1)).toBe("2026-02-28");
  });
  it("preserves recurring weekday IDs for every header, weekend, leap and year boundary",()=>{
    for(const start of ["monday","sunday"] as const) {
      const order = weekOrders[start];
      order.forEach((id,col)=>expect(weekColumn(id,start)).toBe(col));
      for(const year of [2024,2026,2027,2028])for(let month=1;month<=12;month++){
        const key=year + "-" + String(month).padStart(2,"0");
        const grid=monthGrid(key,start);
        expect(grid).toHaveLength(42);
        expect(grid.filter(x=>x.startsWith(key))).toHaveLength(new Date(Date.UTC(year,month,0)).getUTCDate());
        expect(grid.map(d=>(new Date(d).getUTCDay()+6)%7)).toEqual(Array(6).fill(order).flat());
        const board=monthDays(key+"-15",start);
        expect(board).toEqual(grid.slice(0,board.length));
        expect(board.length%7).toBe(0);
      }
    }
  });
  it("splits week-long events on the visible boundary while keeping the same endpoints",()=>{
    const event={key:"break"} as EventItem;
    const period={start:"2026-12-27",end:"2027-01-02",event};
    for(const start of ["sunday","monday"] as const){
      const grid=monthGrid("2026-12",start);
      const result=Array.from({length:6},(_,i)=>layoutCalendarWeek(grid.slice(7*i,7*i+7),[period]).segments).flat();
      expect(result.map(p=>[p.from,p.to])).toEqual(start==="sunday"?[[0,6]]:[[6,6],[0,5]]);
      expect(result.every(p=>p.event===event)).toBe(true);
    }
  });
  it("aligns agenda search with the visible week in Korea",()=>{
    const sunday="2026-12-27";
    expect(agendaQuery("이번 주",sunday,"sunday").scope).toBe("2026-12-27 – 2027-01-02");
    expect(agendaQuery("다음 주",sunday,"sunday").scope).toBe("2027-01-03 – 2027-01-09");
    expect(agendaQuery("이번 주",sunday,"monday").scope).toBe("2026-12-21 – 2026-12-27");
  });
});
