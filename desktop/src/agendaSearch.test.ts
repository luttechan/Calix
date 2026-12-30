import { setLanguage } from "./i18n";
import { afterEach, describe, expect, it } from "vitest";
import type { EventItem } from "./types";
import { agendaQuery, latestMenus } from "./agendaSearch";
const current="2026-12-27"; // Sunday
function due(due_at:string|null,kind="assignment",title="보고서",completed=false):EventItem{
  return {due_at,kind,title,completed,course_name:"일본어",type_name:""} as EventItem;
}
afterEach(() => setLanguage("ko"));
describe("search scopes",()=>{
  const searches = [
    ["de","Morgen Aufgaben offen","übermorgen","nächste Woche","Videos erledigt","überfällig"],
    ["fr","demain devoirs à terminer","après-demain","semaine prochaine","vidéos terminées","en retard"],
    ["es","mañana tareas pendientes","pasado mañana","próxima semana","vídeos completados","vencidas"],
    ["pt-BR","amanhã tarefas pendentes","depois de amanhã","semana que vem","vídeos concluídos","em atraso"],
    ["vi","ngay mai bai tap chua xong","ngày kia","tuần sau","video đã hoàn thành","quá hạn"],
    ["ru","завтра задания не завершены","послезавтра","следующая неделя","видео готово","просрочено"],
    ["ar","غدًا واجبات غير مكتملة","بعد غد","الأسبوع القادم","الفيديو مكتمل","متأخرة"],
  ] as const;
  it.each(searches)("resolves %s date phrases, types, literal titles and status", (lang,next,two,week,video,late) => {
    setLanguage(lang);
    const q=agendaQuery(next,current);
    expect(q.scope).toBe("2026-12-28");
    expect(q.select(due(current))).toBe(false);
    expect(q.select(due("2026-12-28"))).toBe(true);
    expect(q.select(due("2026-12-28","movie"))).toBe(false);
    expect(q.select(due("2026-12-28","assignment","z",true))).toBe(false);
    expect(agendaQuery(two,current).scope).toBe("2026-12-29");
    expect(agendaQuery(week,current).scope).toBe("2026-12-28 – 2027-01-03");
    expect(agendaQuery(week,current,"sunday").scope).toBe("2027-01-03 – 2027-01-09");
    expect(agendaQuery(video,current).select(due(current,"movie","Lecture",true))).toBe(true);
    expect(agendaQuery(video,current).select(due(current,"movie"))).toBe(false);
    expect(agendaQuery(late,current).select(due("2026-12-26"))).toBe(true);
    expect(agendaQuery(late,current).select(due(current))).toBe(false);
    expect(agendaQuery('"'+two+'"',current).select(due(null,"assignment",two))).toBe(true);
    setLanguage("ko");
    expect(agendaQuery(two,current).scope).toBe("");
  });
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
