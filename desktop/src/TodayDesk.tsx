import { useDayInk } from "./calendarInk";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Clock3, Flag, ListChecks, Play, Plus, Timer } from "lucide-react";
import { useCalix } from "./App";
import { t, useLanguage } from "./i18n";
import { dateKey, deadlineDay, nextDeskRows } from "./dates";
import { addDays, formatDate, weekday, type Planner, type PlanActions } from "./plannerData";
import { ActivityBadge, useFocus, useFocusClock, beginActivity, type QuickStudy } from "./Study";
import { hasFocusSession, plannedActivity, timerText, type FocusSource } from "./focusState";
import type { Snapshot, Task } from "./types";
import { activeTitle, activityKind } from "./focusActivity";
import { useHost } from "./companion/host";
import { isTauri } from "@tauri-apps/api/core";
import "./today.css";

const cleanTime=(value:string)=>new Date(Date.parse(value)+9*3600000).toISOString().slice(11,16);
export const dueDay=(task:Task)=>deadlineDay(task);
export const activeDayTask=(task:Task,day:string,today:string)=>{
  const due=dueDay(task);
  if(task.status_kind==="cancel")return false;
  if(due===day)return true;
  return day===today&&task.status_kind==="open"&&(!due||due<day);
};

type Row={key:string;source:FocusSource;id:string;details?:QuickStudy;stamp:string;end?:string;title:string;tag:string;done?:boolean;visit?:()=>void;priority?:boolean;toggle?:(done:boolean)=>void;late?:boolean};
export function taskDayRow(task:Task,day:string,open:()=>void,toggle:(value:boolean)=>void):Row{
  const when=dueDay(task);
  const late=!!when&&when<day;
  return {key:"t"+task.id,source:"checklist",id:String(task.id),title:task.title,tag:late?t("기한 지남"):task.category||t("체크리스트"),
    stamp:late?when.slice(5).replace("-","/"):when&&task.due_at?cleanTime(task.due_at):"",
    late,done:task.status_kind==="done",visit:open,toggle};
}

export function FocusFrom({title,source,id,small=false,onActive,details}:{title:string;source:FocusSource;id:string;small?:boolean;onActive?:()=>void;details?:QuickStudy}){
  const {notify}=useCalix();
  const sample=useFocus();
  const ongoing=hasFocusSession(sample)||!!sample?.round||sample?.finished;
  const selected=!!ongoing&&sample?.source===source&&sample.source_id===id;
  const [loading,setLoading]=useState(false);
  const start=async()=>{
    if(ongoing){
      if(selected&&isTauri())window.dispatchEvent(new Event("calix:show-study-widget"));
      else if(onActive)onActive();
      else notify(t("진행 중인 세션이 있습니다."));
      return;
    }
    if(loading||!sample)return;
    setLoading(true);
    try{await beginActivity(title,source,id,details)}
    catch(error){notify(String(error),true)}
    finally{setLoading(false)}
  };
  const label=t(selected?"집중 타이머":ongoing?"진행 중인 세션이 있습니다.":"집중 시작");
  return <button type="button" className={small?"icon-button day-launch":"day-launch"}
    aria-pressed={selected} disabled={!sample||loading||!!ongoing&&!selected} title={label} aria-label={label+" "+title} onClick={()=>void start()}>
    {selected?<Timer size={15}/>:<Play size={15}/>} {!small&&t(selected?"집중 타이머":"집중 시작")}
  </button>;
}

function DayRows({rows,onTimer,empty}:{rows:Row[];onTimer:()=>void;empty:ReactNode}){
  return <div className="desk-lines">{rows.length?rows.map(r=>
    <div className="desk-line" key={r.key} data-state={r.done?"done":r.late?"late":"active"}>
      {r.toggle?<button type="button" className="desk-done" role="checkbox" aria-label={t("{0} 완료",[r.title])}
        aria-checked={!!r.done} onClick={()=>r.toggle?.(!r.done)}>
        {r.done?<Check size={15}/>:<Circle size={15}/>}
      </button>:<span className="desk-done">{r.done?<Check size={15}/>:<Clock3 size={14}/>}</span>}
      <button type="button" className="desk-main" title={r.title} onClick={r.visit}>
        <b>{r.priority&&<Flag size={12}/>} {r.title}</b>
        <small>{r.done?t("완료"):r.tag}</small>
      </button>
      {r.stamp&&<time>{r.stamp}{r.end&&<small>{r.end}</small>}</time>}
      {!r.done&&<FocusFrom small title={r.title} source={r.source} id={r.id} details={r.details} onActive={onTimer}/>}
    </div>):empty}</div>;
}

export function HomeTimer({study}:{study:()=>void}){
  const state=useFocus();
  const seconds=useFocusClock();
  const {hidden}=useHost();
  const pending=state&&(hasFocusSession(state)||state.round||state.finished);
  const kind=activityKind(state);
  const title=state?activeTitle(state,hidden):"";
  if(pending&&state)return <button type="button" className="home-running" onClick={study} title={title}>
    <span>{kind&&<ActivityBadge kind={kind}/>}<span>{!hidden||!kind?title:""}</span></span>
    <span><Timer size={15}/><b role="timer">{timerText(seconds,true)}</b>{!state.running&&<small>{t(state.napping?"휴식 중":state.finished?"완료":"일시정지")}</small>}</span>
  </button>;
  return <div className="home-launch">
    <button type="button" className="focus-shortcut" onClick={study} title={t("집중 타이머")} aria-label={t("집중 타이머")}>
      <Timer size={16}/><span>{t("집중 타이머")}</span>
    </button>
    <FocusFrom source="home" id="quick" title={t("개인 학습")} small/>
  </div>;
}

export type DeskProps={
  changing?:boolean;
  drafts:Readonly<Record<string,string>>;updateDraft:(day:string,text:string)=>void;
  today:string;plan?:Planner;actions:PlanActions;study:()=>void;agenda:(day:string)=>void;
  add:(day:string)=>void;checklist:(task?:Task)=>void;timetable:()=>void;calendar:(day:string)=>void;onDate:(day:string)=>void;
};
export function timeRows(data:Snapshot,day:string,showEvent:(key:string)=>void,timetable:()=>void):Row[]{
  const rows:Row[]=[];
  const courses = new Set(data.courses.map(c=>c.id));
  for(const ev of data.events){
    const from=ev.start_at&&dateKey(ev.start_at);
    const end=deadlineDay(ev);
    if(from!==day && end!==day && !(from&&end&&day>from&&day<end))continue;
    const time=from===day?ev.start_at:end===day?ev.due_at:undefined;
    if(time&&!Number.isFinite(Date.parse(time)))continue;
    rows.push({key:"event"+ev.key,source:ev.kind==="assignment"?"assignment":"calendar",id:ev.key,title:ev.title,stamp:time?cleanTime(time):"",done:ev.completed,
      details:ev.course_name||ev.kind==="assignment"?{subject:ev.course_name||"",courseId:courses.has(ev.course_id) ? ev.course_id : undefined}:undefined,
      tag:ev.course_name||ev.type_name||t("일정"),visit:()=>showEvent(ev.key)});
  }
  const dayOfWeek = weekday(day);
  if(!data.security?.policy.timetable&&!data.offDays.includes(dayOfWeek)&&!data.holidays[day]){
    for(const s of data.sessions){
      if(s.day!==dayOfWeek||s.semester!==data.mainTerm||!s.start_time)continue;
      rows.push({key:"class"+s.id,source:"timetable",id:String(s.id),stamp:s.start_time,end:s.end_time,title:s.title,details:{subject:s.title},tag:s.room||t("수업"),visit:timetable});
    }
  }
  return rows.sort((a,b)=>a.stamp.localeCompare(b.stamp));
}
export function TodayDesk({today,plan,actions,changing,drafts,updateDraft,study,agenda,checklist,add,timetable,calendar,onDate}:DeskProps){
  const language = useLanguage();
  const {data,mutate,openEvent}=useCalix();
  const date=plan?.day||today;
  const draft=drafts[date]??"";
  const input=(text:string)=>updateDraft(date,text);
  const [waiting,setWaiting]=useState(false);
  const [more,all]=useState(false);
  const [tick,advance]=useState(0);
  const lock=useRef(false);
  const box=useRef<HTMLInputElement>(null);
  useEffect(()=>{all(false)},[date]);
  const send=async()=>{
    const title=draft.trim();
    if(!title||lock.current)return;
    lock.current=true;setWaiting(true);
    try{
      await mutate("checklist.add",{title,due_at:date+"T23:59:00+09:00",section_id:data.sections[0]?.id??1});
      input("");
      requestAnimationFrame(()=>{
        if(document.activeElement===document.body && !document.querySelector("dialog[open]"))
          box.current?.focus({preventScroll:true});
      });
    }catch{/* Keep the unsaved task visible. */}
    finally{lock.current=false;setWaiting(false)}
  };
  const items = useMemo(() => timeRows(data,date,openEvent,timetable), [data,date,openEvent,timetable,language]);
  const { ordered, next } = useMemo(() => date === today
    ? nextDeskRows(items, date, Date.now())
    : { ordered: items, next: undefined }, [items, date, today, tick]);
  useEffect(() => {
    if (date !== today || !items.length) return;
    const update = () => { if (!document.hidden) advance(n => n + 1); };
    const id = next !== undefined ? window.setTimeout(update, Math.max(1, next - Date.now() + 1)) : undefined;
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [date, today, items, next, tick]);
  const { tasks, counts } = useMemo(() => {
    const tasks:Row[]=data.tasks.filter(x=>activeDayTask(x,date,today)).map(x=>taskDayRow(x,date,()=>checklist(x),
      checked=>void mutate("checklist.toggle",{id:x.id,checked}).catch(()=>{})));
    if(plan)for(const b of plan.blocks.filter(b=>b.day===date)){
      const {source,source_id}=plannedActivity(b);
      tasks.push({key:"p"+b.id,source,id:source_id,title:b.title,details:{subject:b.subject,category:b.category},stamp:b.at,tag:b.subject||t("공부 계획"),done:b.done,priority:b.priority,
        visit:()=>agenda(date),toggle:done=>{if(!actions.busy)void actions.save("block",{id:b.id,done})}});
    }
    tasks.sort((a,b)=>Number(!!a.done)-Number(!!b.done)||Number(!!b.priority)-Number(!!a.priority)||
      Number(!!b.late)-Number(!!a.late)||(a.stamp||"99").localeCompare(b.stamp||"99"));
    return { tasks, counts: tasks.reduce((n,r)=>n+Number(!!r.done),0) };
  }, [data.tasks,date,today,checklist,mutate,plan,actions,agenda,language]);
  const dateInk=useDayInk(date);
  const move=(value:string)=>{if(!actions.busy&&!changing&&!waiting)onDate(value)};
  return <div className="day-desk" aria-busy={changing}>
    <div className="desk-head">
      <div className="desk-date">
        <button type="button" className="icon-button" aria-label={t("이전 날짜")} aria-disabled={changing} disabled={waiting||(!changing&&actions.busy)||date<="1900-01-01"} onClick={()=>move(addDays(date,-1))}><ChevronLeft size={16}/></button>
        <time dateTime={date} data-calendar-ink={dateInk(date)}>{date===today?t("오늘"):formatDate(date,"long")}</time>
        <button type="button" className="icon-button" aria-label={t("다음 날짜")} aria-disabled={changing} disabled={waiting||(!changing&&actions.busy)||date>="2199-12-31"} onClick={()=>move(addDays(date,1))}><ChevronRight size={16}/></button>
      </div>
      {date!==today&&<button type="button" className="desk-now" onClick={()=>move(today)} aria-disabled={changing} disabled={(!changing&&actions.busy)||waiting}>{t("오늘")}</button>}
      {items.length>0&&<button type="button" className="desk-add" disabled={changing} onClick={()=>add(date)}><Plus size={15}/>{t("일정 추가")}</button>}
    </div>
      <div className="desk-stack" inert={changing}>
        <section aria-label={t("다음 일정")} className="glass desk-schedule">
          <header>
            <h2><CalendarDays size={17}/>{t(date===today?"다음 일정":"일정")}</h2>
            <button type="button" onClick={()=>calendar(date)}>{t("달력")}<ArrowRight size={14}/></button>
          </header>
          <DayRows rows={ordered} onTimer={study} empty={<button type="button" className="desk-empty" onClick={()=>add(date)}><Plus size={15}/>{t("일정 추가")}</button>}/>
        </section>
        <section className="glass desk-tasks" aria-label={t(date===today?"오늘 할 일":"할 일")}>
          <header>
            <h2><ListChecks size={18}/>{t(date===today?"오늘 할 일":"할 일")}<small>{counts} / {tasks.length}</small></h2>
            <button type="button" onClick={()=>checklist()}>{t("체크리스트")}<ArrowRight size={14}/></button>
          </header>
          <form onSubmit={e=>{e.preventDefault();void send()}}>
            <Plus size={15}/>
            <input ref={box} maxLength={200} value={draft} onChange={e=>input(e.target.value)} aria-label={t("할 일 추가")}
              disabled={waiting} placeholder={t(tasks.length?"할 일 추가":"첫 할 일 추가")}/>
            <button type="submit" disabled={!draft.trim()||waiting}>{t("추가")}</button>
          </form>
          <DayRows rows={more?tasks:tasks.slice(0,5)} onTimer={study} empty={null}/>
          {tasks.length>5&&<footer><button type="button" aria-expanded={more} onClick={()=>all(v=>!v)}>{more?t("접기"):t("전체 보기")+" "+tasks.length}</button></footer>}
        </section>
      </div>
  </div>;
}
