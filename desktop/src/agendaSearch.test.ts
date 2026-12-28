import { describe, expect, it } from "vitest";
import type { EventItem } from "./types";
import { agendaQuery, latestMenus } from "./agendaSearch";
const current="2026-12-27"; // Sunday
function due(due_at:string|null,kind="assignment",title="보고서",completed=false):EventItem{
  return {due_at,kind,title,completed,course_name:"일본어",type_name:""} as EventItem;
}
describe("search scopes",()=>{
  it("uses Korean midnight and supports narrowing by type, text and status",()=>{
    const {select}=agendaQuery("내일 과제 ㅇㅂㅇ",current);
    expect(select(due("2026-12-27T14:59:59Z"))).toBe(false);
    expect(select(due("2026-12-27T15:00:00Z"))).toBe(true);
    expect(select(due("2026-12-28T12:00:00Z","movie"))).toBe(false);
    expect(select(due(null))).toBe(false);
    expect(agendaQuery("오늘 영상 미완료",current).select(due(current,"movie","강의 1",true))).toBe(false);
    expect(agendaQuery("오늘 영상 완료",current).select(due(current,"movie","강의 1",true))).toBe(true);
  });
  it("uses Monday through Sunday even at the year boundary",()=>{
    for(const query of ["이번주","이번 주","This week","今週","本周","本週"]){
      const {scope,select}=agendaQuery(query,current);
      expect(scope).toBe("2026-12-21 – 2026-12-27");
      expect(select(due(current))).toBe(true);
      expect(select(due("2026-12-28"))).toBe(false);
    }
    expect(agendaQuery("다음 주 영상",current).scope).toBe("2026-12-28 – 2027-01-03");
    expect(agendaQuery("다음 달",current).scope).toBe("2027-01-01 – 2027-01-31");
    expect(agendaQuery("지난 주","2027-01-02").scope).toBe("2026-12-21 – 2026-12-27");
    expect(agendaQuery("연체",current).select(due("2026-12-25","movie","A",true))).toBe(false);
    expect(agendaQuery("연체",current).select(due("2026-12-25","movie","A"))).toBe(true);
  });
  it("preserves normal dates, Korean titles, and provides literal quotes",()=>{
    const {select}=agendaQuery("12/27 보고서",current);
    expect(select(due(current))).toBe(true);
    expect(agendaQuery("내일배움",current).select(due(null,"manual","내일배움카드"))).toBe(true);
    expect(agendaQuery('"오늘"',current).select(due(null,"manual","오늘 약속"))).toBe(true);
    expect(agendaQuery("과제",current).select(due(null,"manual","과제 등록"))).toBe(true);
    expect(agendaQuery("課題 明日",current).select(due("2026-12-28"))).toBe(true);
  });
  it("never inserts hidden menus or repeated items",()=>{
    expect(latestMenus(["a","c","m"],["c","b","m"],["c","a","d"])).toEqual(["c","m","a"]);
    expect(latestMenus(["a","b"],[],["b","a"],1)).toEqual(["b"]);
  });
});
