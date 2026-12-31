import { weekColumn, type WeekStart } from "./weekOrder";
import type { EventItem } from "./types";
import { findDated, quickFind, searchText } from "./quickFind";
import { currentLanguage, t, type Language } from "./i18n";
import { deadlineDay, deadlineTime, eventResolved } from "./dates";

const dayMs = 86_400_000;
const dates = [
  ["today", "오늘|금일|today|今日|今天"],
  ["next", "내일|익일|tomorrow|明日|明天"],
  ["two", "모레|明後日|后天|後天"],
  ["before", "어제|yesterday|昨日|昨天"],
  ["week", "이번\\s?주|금주|this\\s+week|今週|本周|本週|这周|這週"],
  ["later", "다음\\s?주|차주|next\\s+week|来週|下周|下週"],
  ["earlier", "지난\\s?주|last\\s+week|先週|上周|上週"],
  ["month", "이번\\s?달|이달|this\\s+month|今月|本月"],
  ["after", "다음\\s?달|next\\s+month|来月|下月"],
  ["late", "기한\\s?지남|지난\\s?마감|연체|overdue|期限切れ|已逾期|逾期"],
] as const;
type Period = typeof dates[number][0];
// Order matches the ten date scopes, then assignment/video/open/done/event.
// Keep existing aliases in every language. Extra words such as "morgen"
// are reserved only in their own locale, so they can still be literal titles.
type Filters = readonly [string,string,string,string,string,string,string,string,string,string,
  string,string,string,string,string];
const localized: Partial<Record<Language, Filters>> = {
  "de": [
    "heute", "morgen", "übermorgen", "gestern", "diese Woche",
    "nächste Woche", "letzte Woche|vorige Woche", "dieser Monat|diesen Monat", "nächsten Monat|nächster Monat", "überfällig",
    "Aufgabe|Aufgaben", "Video|Videos", "offen|offene", "erledigt|erledigte", "Frist|Fristen|Termin|Termine",
  ],
  "es": [
    "hoy", "mañana", "pasado mañana", "ayer", "esta semana",
    "semana siguiente|próxima semana|semana que viene", "semana pasada", "este mes", "mes siguiente|próximo mes", "vencida|vencido|vencidas|vencidos",
    "tarea|tareas", "vídeo|vídeos", "pendiente|pendientes", "completado|completados|completada|completadas", "evento|eventos|fecha límite",
  ],
  "fr": [
    "aujourd’hui", "demain", "après-demain", "hier", "cette semaine",
    "semaine suivante|semaine prochaine", "semaine dernière", "ce mois-ci|ce mois", "mois suivant|mois prochain", "en retard",
    "devoir|devoirs", "vidéo|vidéos", "à terminer|en attente", "terminé|terminés|terminée|terminées", "événement|événements|échéance|échéances",
  ],
  "pt-BR": [
    "hoje", "amanhã", "depois de amanhã", "ontem", "esta semana",
    "próxima semana|semana que vem", "semana passada", "este mês", "próximo mês|mês que vem", "em atraso|atrasado|atrasados|atrasada|atrasadas",
    "tarefa|tarefas", "vídeo|vídeos", "pendente|pendentes", "concluído|concluída|concluídas|concluídos", "evento|eventos|prazo|prazos",
  ],
  "vi": [
    "hôm nay", "ngày mai|mai", "ngày kia|ngày mốt", "hôm qua", "tuần này",
    "tuần sau|tuần tới", "tuần trước", "tháng này", "tháng sau|tháng tới", "quá hạn",
    "bài tập", "video", "chưa xong|chưa hoàn thành", "hoàn thành|đã xong|đã hoàn thành", "lịch|hạn chót",
  ],
  "ru": [
    "сегодня", "завтра", "послезавтра", "вчера", "эта неделя|на этой неделе",
    "следующая неделя|на следующей неделе", "прошлая неделя|на прошлой неделе", "этот месяц|в этом месяце", "следующий месяц|в следующем месяце", "просрочено|просроченные|просрочена",
    "задание|задания", "видео", "не завершено|не завершены|незавершённые", "готово|готовые|выполнено|завершено", "срок|сроки|события|событие",
  ],
  "ar": [
    "اليوم", "غدًا|غد", "بعد غد|بعد غدا", "أمس", "هذا الأسبوع",
    "الأسبوع القادم|الأسبوع المقبل", "الأسبوع الماضي", "هذا الشهر", "الشهر القادم|الشهر المقبل", "متأخرة|متأخر|متأخرات",
    "واجب|واجبات|الواجبات|الواجب", "الفيديو|فيديو|فيديوهات|الفيديوهات", "غير مكتمل|غير مكتملة|لم يكتمل", "مكتمل|مكتملة|تم", "موعد نهائي|أحداث|حدث|المواعيد",
  ],
};
function compileFilters(lang: Language) {
  const vocabulary = localized[lang];
  const make = (source:string,index:number) => {
    const words = vocabulary?.[index];
    const extra = words ? "|" + searchText(words).replaceAll(" ", "\\s+") : "";
    return new RegExp("(^|\\s)(?:" + source + extra + ")(?=\\s|$)", "iu");
  };
  const scopes = dates.map(([id,source],i)=> [id,make(source,i)] as const);
  // "pasado mañana", "depois de amanhã" and "بعد غد" contain tomorrow.
  [scopes[1],scopes[2]] = [scopes[2],scopes[1]];
  return {
    lang, scopes, assignment:make("과제|assignments?|課題|作业|作業",10),
    video:make("영상|동영상|videos?|動画|视频|影片",11),
    pending:make("미완료|남은|unfinished|pending|未完了|未完成",12),
    done:make("완료|완료한|done|completed|完了|已完成",13),
    deadline:make("마감|일정|deadlines?|締切|截止",14)
  };
}
let filters: ReturnType<typeof compileFilters> | undefined;
const stamp=(time:number)=>new Date(time).toISOString().slice(0,10);

// Normalize to a Korean calendar key before comparing. Constructing midnight
// in the system time zone moves some deadlines by one day when abroad.
function range(period:Period,today:string,origin:WeekStart):[string,string] {
  const day=Date.parse(today+"T00:00:00Z");
  if(period==="late")return ["",today];
  if(period==="week"||period==="later"||period==="earlier"){
    const first=day-weekColumn((new Date(day).getUTCDay()+6)%7,origin)*dayMs;
    const start=first+(period==="week"?0:period==="later"?7:-7)*dayMs;
    return [stamp(start),stamp(start+6*dayMs)];
  }
  if(period==="month"||period==="after"){
    const base=new Date(day), y=base.getUTCFullYear(), m=base.getUTCMonth()+(period==="after"?1:0);
    return [stamp(Date.UTC(y,m,1)),stamp(Date.UTC(y,m+1,0))];
  }
  const result=stamp(day+({before:-1,today:0,next:1,two:2}[period])*dayMs);
  return [result,result];
}
export function agendaQuery(query:string,today:string,origin:WeekStart="monday"){
  const lang=currentLanguage();
  if(filters?.lang!==lang) filters=compileFilters(lang);
  const {scopes,assignment,video,pending,done,deadline}=filters;
  const text=searchText(query.trim());
  if(text.length>2&&text.startsWith('"')&&text.endsWith('"')){
    const words=quickFind(text.slice(1,-1));
    return {select:(row:EventItem)=>words(row.title,row.course_name??""),scope:"",literal:true};
  }
  const literal=findDated(text);
  const period=scopes.find(([,rule])=>rule.test(text));
  const late=period?.[0]==="late";
  const now=late?Date.now():0;
  const bounds=period?range(period[0],today,origin):undefined;
  const type=assignment.test(text)?"assignment":video.test(text)?"movie":undefined;
  const status=pending.test(text)||late?false:done.test(text)?true:undefined;
  const rest=(period?text.replace(period[1]," "):text)
    .replace(type==="movie"?video:assignment," ")
    .replace(status===true?done:pending," ")
    .replace(deadline," ").trim();
  const match=findDated(rest);
  function select(row:EventItem){
    const date=deadlineDay(row);
    const fields=[row.title,row.course_name??"",row.type_name??""];
    if(!period && !type && status===undefined)return literal(date,...fields);
    if(status!==undefined && eventResolved(row)!==status)return false;
    if(bounds&&(!date||date<bounds[0]||date>bounds[1]))return false;
    if(late&&date===today&&(!row.due_at||row.due_at.length<=10||(deadlineTime(row)??Infinity)>now))return false;
    // A bare category may also be a title. Explicit status and date filters always apply.
    return ((!type||row.kind===type)&&match(date,...fields)) || (!period&&status===undefined&&literal(date,...fields));
  }
  return {select,scope:late?t("기한 지남"):bounds?(bounds[0]===bounds[1]?bounds[0]:bounds.join(" – ")):"",literal:false};
}

// The caller stores only menu identifiers, in memory for this session.
// Entries become ineligible immediately when no longer in the visible menu.
export function latestMenus<T extends string>(items:T[], recent:T[], fallback:T[], limit=8) {
  const valid=new Set(items);
  return [...new Set([...recent,...fallback])].filter(item=>valid.has(item)).slice(0,limit);
}
