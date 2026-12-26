import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Clock3, ExternalLink, Flag, ListChecks, Play, Plus, Timer } from "lucide-react";
import { useCalix } from "./App";
import { t, useLanguage } from "./i18n";
import { dateKey } from "./dates";
import { addDays, formatDate, weekday, duration, type Planner, type PlanActions } from "./plannerData";
import { Controls, useFocus, useFocusClock, beginActivity } from "./Study";
import { hasFocusSession, timerText } from "./focusState";
import type { Snapshot, Task } from "./types";
import { Buddy, useBuddy } from "./companion/Buddy";
import { useHost } from "./companion/host";
import { rpc } from "./bridge";
import "./today.css";

const cleanTime=(value:string)=>new Date(Date.parse(value)+9*3600000).toISOString().slice(11,16);
export const dueDay=(task:Task)=>task.due_at?dateKey(task.due_at):"";
export const activeDayTask=(task:Task,day:string,today:string)=>{
  const due=dueDay(task);
  if(task.status_kind==="cancel")return false;
  if(due===day)return true;
  return day===today&&task.status_kind==="open"&&(!due||due<day);
};

type Row={key:string;stamp:string;end?:string;title:string;tag:string;done?:boolean;visit?:()=>void;priority?:boolean;toggle?:(done:boolean)=>void;late?:boolean};
export function taskDayRow(task:Task,day:string,open:()=>void,toggle:(value:boolean)=>void):Row{
  const when=dueDay(task);
  const late=!!when&&when<day;
  return {key:"t"+task.id,title:task.title,tag:late?t("기한 지남"):task.category||t("체크리스트"),
    stamp:late?when.slice(5).replace("-","/"):task.due_at?cleanTime(task.due_at):"",
    late,done:task.status_kind==="done",visit:open,toggle};
}

export function FocusFrom({title,small=false,onActive}:{title:string;small?:boolean;onActive?:()=>void}){
  const {notify}=useCalix();
  const sample=useFocus();
  const ongoing=hasFocusSession(sample)||!!sample?.round||sample?.finished;
  const [loading,setLoading]=useState(false);
  const start=async()=>{
    if(ongoing){
      if(onActive)onActive();
      else notify(t("진행 중인 세션이 있습니다."));
      return;
    }
    if(loading||!sample)return;
    setLoading(true);
    try{await beginActivity(title)}
    catch(error){notify(String(error),true)}
    finally{setLoading(false)}
  };
  const label=ongoing?t("집중 타이머"):t("집중 시작");
  return <button type="button" className={small?"icon-button day-launch":"day-launch"}
    disabled={!sample||loading} title={label} aria-label={label+" "+title} onClick={()=>void start()}>
    {ongoing?<Timer size={15}/>:<Play size={15}/>} {!small&&label}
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
      {!r.done&&<FocusFrom small title={r.title} onActive={onTimer}/>}
    </div>):empty}</div>;
}

function CardTimer({target,next,today,todayCount,stats,study}:{target?:string;next?:Row;today:string;todayCount:number;stats:()=>void;study:()=>void}){
  const state=useFocus();
  const seconds=useFocusClock();
  const {actor,label}=useBuddy();
  const host=useHost();
  const {notify}=useCalix();
  const [snapshot,total]=useState<{day:string;seconds:number}>();
  const [launching,start]=useState(false);
  const [clock,sync]=useState(Date.now);
  useEffect(()=>{
    let live=true;
    let ticket=0;
    function update(){
      sync(Date.now());
      const id=++ticket;
      void rpc<{day:string;seconds:number}[]>("focus.totals").then(list=>{
        if(live&&ticket===id)total({day:today,seconds:list.find(e=>e.day===today)?.seconds??0});
      }).catch(()=>{});
    }
    update();
    const tick=setInterval(update,state?.running&&!state.napping?15000:60000);
    window.addEventListener("calix:focus-rewards-changed",update);
    return ()=>{live=false;clearInterval(tick);window.removeEventListener("calix:focus-rewards-changed",update)};
  },[today,state?.session_id,state?.running,state?.napping,state?.finished,todayCount]);
  const count=Math.max(todayCount,snapshot?.day===today?snapshot.seconds:0);
  const pending=hasFocusSession(state)||Boolean(state?.round||state?.finished);
  const head=pending?state?.activity||t("집중 타이머"):target||t("개인 학습");
  const resting=state?.napping||state?.phase==="break";
  const minutes=next?.stamp?Math.ceil((Date.parse(today+"T"+next.stamp+":00+09:00")-clock)/60000):0;
  const line=resting?t("휴식 중"):state?.finished?t("오늘 {0} 집중했어요.",[duration(count)]):
    pending?(state?.running?t("집중 중"):t("일시정지")):minutes>0?t("다음 일정까지 {0}분",[minutes]):
    count?t("오늘 {0} 집중했어요.",[duration(count)]):t("집중을 시작할까요?");
  const launch=async()=>{
    if(launching||pending||!state)return;
    start(true);
    try{await beginActivity(head)}
    catch(error){notify(String(error),true)}
    finally{start(false)}
  };
  return <aside className="glass desk-timer" aria-label={t("집중 타이머")} data-active={pending||undefined}>
    <header><button type="button" onClick={study}><Timer size={17}/>{t("집중 타이머")}<ExternalLink size={13}/></button>
      {state?.anki&&<span>Anki</span>}</header>
    <div className="desk-current">
      <b title={head}>{head}</b>
      <strong role="timer" data-long={pending&&seconds>=3600||undefined} aria-live="off">{!state?"--:--":timerText(pending?seconds:state.work*60,true)}</strong>
      {pending&&state?<Controls state={state}/>:<button className="primary desk-begin" disabled={!state||launching} type="button" onClick={()=>void launch()}>
        <Play size={16}/>{t(target?"집중 시작":"바로 집중하기")}
      </button>}
    </div>
    {actor!=="off"&&<div className="desk-person" data-pose={pending?"focus":"wait"} key={String(pending)+String(resting)}>
      <Buddy sleeping={!!resting} still={actor==="fruit"&&!resting}/>
      <div><b>{label}</b><span>{host.prefs.plain?t("집중 타이머"):line}</span></div>
    </div>}
    <button type="button" className="desk-counter" onClick={stats}>
      <span>{t("오늘 집중")}</span><b>{duration(count)}</b><ArrowRight size={14}/>
    </button>
  </aside>;
}

export type DeskProps={
  today:string;plan?:Planner;actions:PlanActions;study:()=>void;stats:()=>void;agenda:(day:string)=>void;
  add:(day:string)=>void;checklist:(task?:Task)=>void;timetable:()=>void;calendar:(day:string)=>void;onDate:(day:string)=>void;
};
export function timeRows(data:Snapshot,day:string,showEvent:(key:string)=>void,timetable:()=>void):Row[]{
  const rows:Row[]=[];
  for(const ev of data.events){
    const from=ev.start_at&&dateKey(ev.start_at);
    const end=ev.due_at&&dateKey(ev.due_at);
    if(from!==day && end!==day && !(from&&end&&day>from&&day<end))continue;
    const time=from===day?ev.start_at:end===day?ev.due_at:undefined;
    if(time&&!Number.isFinite(Date.parse(time)))continue;
    rows.push({key:"event"+ev.key,title:ev.title,stamp:time?cleanTime(time):"",done:ev.completed,
      tag:ev.course_name||ev.type_name||t("일정"),visit:()=>showEvent(ev.key)});
  }
  if(!data.security?.policy.timetable&&!data.offDays.includes(weekday(day))&&!data.holidays[day]){
    for(const s of data.sessions){
      if(s.day!==weekday(day)||s.semester!==data.mainTerm||!s.start_time)continue;
      rows.push({key:"class"+s.id,stamp:s.start_time,end:s.end_time,title:s.title,tag:s.room||t("수업"),visit:timetable});
    }
  }
  return rows.sort((a,b)=>a.stamp.localeCompare(b.stamp));
}
export function TodayDesk({today,plan,actions,study,stats,agenda,checklist,add,timetable,calendar,onDate}:DeskProps){
  useLanguage();
  const {data,mutate,openEvent}=useCalix();
  const date=plan?.day||today;
  const [draft,input]=useState("");
  const [waiting,setWaiting]=useState(false);
  const [more,all]=useState(false);
  const [now,at]=useState(Date.now);
  const lock=useRef(false);
  const box=useRef<HTMLInputElement>(null);
  const timer=useRef<HTMLDivElement>(null);
  useEffect(()=>{const id=setInterval(()=>at(Date.now()),30000);return()=>clearInterval(id)},[]);
  useEffect(()=>{all(false)},[date]);
  const send=async()=>{
    const title=draft.trim();
    if(!title||lock.current)return;
    lock.current=true;setWaiting(true);
    try{
      await mutate("checklist.add",{title,due_at:date+"T23:59:00+09:00",section_id:data.sections[0]?.id??1},{quiet:true});
      input("");
      requestAnimationFrame(()=>box.current?.focus());
    }catch{/* Keep the unsaved task visible. */}
    finally{lock.current=false;setWaiting(false)}
  };
  const items=timeRows(data,date,openEvent,timetable);
  const future=items.filter(r=>r.stamp&&!r.done&&Date.parse(date+"T"+r.stamp.slice(0,5)+":00+09:00")>=now);
  const next=future[0];
  const tasks:Row[]=data.tasks.filter(x=>activeDayTask(x,date,today)).map(x=>taskDayRow(x,date,()=>checklist(x),
    checked=>void mutate("checklist.toggle",{id:x.id,checked},{quiet:true}).catch(()=>{})));
  if(plan)for(const b of plan.blocks.filter(b=>b.day===date)){
    tasks.push({key:"p"+b.id,title:b.title,stamp:b.at,tag:b.subject||t("공부 계획"),done:b.done,priority:b.priority,
      visit:()=>agenda(date),toggle:done=>{if(!actions.busy)void actions.save("block",{id:b.id,done})}});
  }
  tasks.sort((a,b)=>Number(!!a.done)-Number(!!b.done)||Number(!!b.priority)-Number(!!a.priority)||
    Number(!!b.late)-Number(!!a.late)||(a.stamp||"99").localeCompare(b.stamp||"99"));
  const active=tasks.find(r=>!r.done);
  const jump=()=>{
    timer.current?.scrollIntoView({block:"nearest"});
    timer.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
  };
  const counts=tasks.filter(r=>r.done).length;
  const move=(value:string)=>{if(!actions.busy&&!waiting)onDate(value)};
  return <div className="day-desk">
    <div className="desk-head">
      <div className="desk-date">
        <button type="button" className="icon-button" aria-label={t("이전 날짜")} disabled={actions.busy||date<="1900-01-01"} onClick={()=>move(addDays(date,-1))}><ChevronLeft size={16}/></button>
        <time dateTime={date}>{formatDate(date,"long")}</time>
        <button type="button" className="icon-button" aria-label={t("다음 날짜")} disabled={actions.busy||date>="2199-12-31"} onClick={()=>move(addDays(date,1))}><ChevronRight size={16}/></button>
      </div>
      <button type="button" className="desk-now" aria-pressed={date===today} onClick={()=>move(today)} disabled={actions.busy}>{t("오늘")}</button>
      <button type="button" className="desk-add" onClick={()=>add(date)}><Plus size={15}/>{t("일정 추가")}</button>
    </div>
    <div className="desk-columns">
      <div className="desk-stack">
        <section aria-label={t("다음 일정")} className="glass desk-schedule">
          <header>
            <h2><CalendarDays size={17}/>{t(date===today?"다음 일정":"일정")}</h2>
            <button type="button" onClick={()=>calendar(date)}>{t("달력")}<ArrowRight size={14}/></button>
          </header>
          <DayRows rows={date!==today?items:[...future,...items.filter(r=>!future.includes(r))]} onTimer={jump} empty={<button type="button" className="desk-empty" onClick={()=>add(date)}><Plus size={15}/>{t("일정 추가")}</button>}/>
        </section>
        <section className="glass desk-tasks" aria-label={t("오늘 할 일")}>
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
          <DayRows rows={more?tasks:tasks.slice(0,5)} onTimer={jump} empty={null}/>
          <footer>
            <button type="button" onClick={()=>agenda(date)}><BookOpen size={14}/>{t("공부 계획")}</button>
            {tasks.length>5&&<button type="button" aria-expanded={more} onClick={()=>all(v=>!v)}>{more?t("접기"):t("전체 보기")+" "+tasks.length}</button>}
          </footer>
        </section>
      </div>
      <div ref={timer} className="desk-aside">
        <CardTimer today={today} target={date===today?active?.title:undefined} next={date===today?next:undefined}
          todayCount={plan?.days[today]?.seconds??0} stats={stats} study={study}/>
      </div>
    </div>
  </div>;
}
