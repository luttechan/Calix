import { dateKey } from "./dates";

export const fraction=(value:number|null,total:number) =>
  value===null || !Number.isFinite(value) || !Number.isFinite(total) || total<=0 ? 0 :
    Math.min(1,Math.max(0,value/total));

export function weekLoad(items:readonly {due_at?:string|null}[],today:string) {
  const root=Date.parse(today+"T00:00:00Z");
  const week=Array.from({length:7},(_,i)=>{
    const date=new Date(root+i*86400000);
    return {key:date.toISOString().slice(0,10),weekDay:(date.getUTCDay()+6)%7,day:date.getUTCDate(),count:0};
  });
  const byDate=new Map(week.map(item=>[item.key,item]));
  let total=0;
  for(const item of items) {
    if(!item.due_at || !Number.isFinite(Date.parse(item.due_at)))continue;
    const slot=byDate.get(dateKey(item.due_at));
    if(slot){slot.count++;total++}
  }
  return {week,total,peak:Math.max(1,...week.map(s=>s.count))};
}

function asTime(minutes:number){
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}

// A 15-minute grid for the start. Don't cross midnight or silently change
// the clicked day at the bottom of a long timetable.
export function slotAt(day:number,y:number,unit:number,start:number,end:number) {
  if(day<0||day>6||!Number.isInteger(day)||unit<=0||start<0||start>=end||
     ![start,end,unit,y].every(Number.isFinite))return;
  const last=Math.min(1439,Math.floor(end));
  const from=Math.max(start,Math.min(Math.floor((last-1)/15)*15,start+15*Math.floor(Math.max(y,0)*4/unit)));
  if(from>=last)return;
  return {day,start_time:asTime(from),end_time:asTime(Math.min(1439,from+90))};
}
export type TimetableSeed=NonNullable<ReturnType<typeof slotAt>>;

export function focusRatio(seconds:number,total:number) {
  return total>0 ? fraction(total-seconds,total) : fraction(Math.max(seconds,0)%60,60);
}
