import { weekColumn, type WeekStart } from "./weekOrder";
import type { EventItem } from "./types";
import { findDated } from "./quickFind";
import { dateKey } from "./dates";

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
const scopes = dates.map(([id, source])=>[id,new RegExp("(^|\\s)(?:"+source+")(?=\\s|$)","iu")] as const);
const assignment=/(^|\s)(?:과제|assignments?|課題|作业|作業)(?=\s|$)/iu;
const video=/(^|\s)(?:영상|동영상|videos?|動画|视频|影片)(?=\s|$)/iu;
const pending=/(^|\s)(?:미완료|남은|unfinished|pending|未完了|未完成)(?=\s|$)/iu;
const done=/(^|\s)(?:완료|완료한|done|completed|完了|已完成)(?=\s|$)/iu;
const stamp=(time:number)=>new Date(time).toISOString().slice(0,10);

// Normalize to a Korean calendar key before comparing. Constructing midnight
// in the system time zone moves some deadlines by one day when abroad.
function range(period:Period,today:string,origin:WeekStart):[string,string] {
  const day=Date.parse(today+"T00:00:00Z");
  if(period==="late")return ["",stamp(day-dayMs)];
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
  const text=query.trim().normalize("NFKC");
  const literal=findDated(text);
  const period=scopes.find(([,rule])=>rule.test(text));
  const bounds=period?range(period[0],today,origin):undefined;
  const type=assignment.test(text)?"assignment":video.test(text)?"movie":undefined;
  const status=pending.test(text)||period?.[0]==="late"?false:done.test(text)?true:undefined;
  const rest=(period?text.replace(period[1]," "):text)
    .replace(type==="movie"?video:assignment," ")
    .replace(status===true?done:pending," ")
    .replace(/(^|\s)(?:마감|일정|deadlines?|締切|截止)(?=\s|$)/iu," ").trim();
  const match=findDated(rest);
  function select(row:EventItem){
    const date=row.due_at?dateKey(row.due_at):"";
    const fields=[row.title,row.course_name??"",row.type_name??""];
    // Preserve literal names such as "오늘" or "과제". A phrase in quotes
    // always searches the words in document titles rather than a date.
    if(!period && !type && status===undefined)return literal(date,...fields);
    const compatible=(!type||row.kind===type) && (status===undefined||row.completed===status) &&
      (!bounds||!!date && date>=bounds[0] && date<=bounds[1]);
    return (compatible&&match(date,...fields)) || !period&&literal(date,...fields);
  }
  const quoted=text.length>2&&text.startsWith('"')&&text.endsWith('"');
  if(quoted){
    const words=findDated(text.slice(1,-1));
    return {select:(row:EventItem)=>words(row.due_at?dateKey(row.due_at):"",row.title,row.course_name??""),scope:"",literal:true};
  }
  return {select,scope:bounds?(bounds[0]===bounds[1]?bounds[0]:bounds.filter(Boolean).join(" – ")):"",literal:false};
}

// The caller stores only menu identifiers, in memory for this session.
// Entries become ineligible immediately when no longer in the visible menu.
export function latestMenus<T extends string>(items:T[], recent:T[], fallback:T[], limit=8) {
  const valid=new Set(items);
  return [...new Set([...recent,...fallback])].filter(item=>valid.has(item)).slice(0,limit);
}
