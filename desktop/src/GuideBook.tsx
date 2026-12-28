import { ArrowLeft, ArrowRight, Check, CheckCircle2, Crosshair, RotateCcw } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { lessons, lessonOrder, sections, type LessonId } from "./guidePlan";
import { Example, type Answers } from "./GuideExamples";
import "./guide-book.css";

function landmark(id:LessonId){
  if (document.querySelector("dialog.scholar-frame:modal")) return;
  return Array.from(document.querySelectorAll<HTMLElement>(lessons[id].landmark)).find(el=>
    !el.closest("dialog,[hidden],[inert]") && el.offsetWidth && el.offsetHeight && getComputedStyle(el).visibility!=="hidden");
}

export default function GuideBook({source,first,exit}:{
  source:LessonId; first:boolean; exit:(advance?:boolean,target?:HTMLElement)=>void
}){
  const [current,select]=useState(source);
  const [finished,remember]=useState<Set<LessonId>>(()=>new Set());
  const [round,restart]=useState(0);
  const active=useRef<HTMLButtonElement>(null);
  const next=lessonOrder[(lessonOrder.indexOf(current)+1)%lessonOrder.length];
  const change=(id:LessonId)=>{select(id); restart(n=>n+1)};
  useLayoutEffect(()=>{
    active.current?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  },[current]);
  return <div className="guide-book">
    <nav className="guide-nav" aria-label={t("예제 목록")}>
      {sections.map(group=><div key={group.name} role="group" aria-label={t(group.name)}>
        <h3>{t(group.name)}</h3>
        {group.entries.map(id=>{
          const {icon:Icon,menu}=lessons[id];
          return <button type="button" key={id} aria-current={current===id?"step":undefined}
            data-lesson={id} ref={current===id?active:undefined} onClick={()=>{if(id!==current)change(id)}}>
            <Icon size={16} aria-hidden/><span>{t(menu)}</span>
            {finished.has(id)&&<Check size={14} aria-label={t("완료")}/>}
          </button>
        })}
      </div>)}
    </nav>
    <select className="guide-pick" value={current} aria-label={t("예제 목록")} onChange={e=>change(e.currentTarget.value as LessonId)}>
      {sections.map(group=><optgroup key={group.name} label={t(group.name)}>
        {group.entries.map(id=><option value={id} key={id}>{t(lessons[id].menu)}{finished.has(id)?"   ✓":""}</option>)}
      </optgroup>)}
    </select>
    <Exercise key={round} id={current} onFinish={()=>remember(set=>new Set(set).add(current))}
      first={first} real={!first && source===current} exit={exit} next={next} onNext={()=>change(next)} />
  </div>
}

function Exercise({id,first,real,onFinish,next,onNext,exit}:{
  id:LessonId; first:boolean; real:boolean; onFinish:()=>void;
  next:LessonId; onNext:()=>void; exit:(advance?:boolean,el?:HTMLElement)=>void;
}){
  const {icon:Icon,steps,result,title,menu}=lessons[id];
  const [history,setHistory]=useState<Answers[]>([{}]);
  const step=history.length-1;
  const complete=step===steps.length;
  const sample=useRef<HTMLDivElement>(null);
  const main=useRef<HTMLDivElement>(null);
  const action=useRef<HTMLButtonElement>(null);
  const progress=Math.round(step/steps.length*100);
  const [target]=useState(()=>real?landmark(id):undefined);
  const [cycle,reset]=useState(0);
  const move=(update:Answers={})=>{
    if(complete)return;
    if(step+1===steps.length)onFinish();
    setHistory([...history,{...history[step],...update}]);
  };
  useLayoutEffect(()=>{
    main.current?.scrollTo({top:0,left:0,behavior:"instant"});
    const focus=complete ? action.current :
      sample.current?.querySelector<HTMLElement>("[data-try]:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),button:not(:disabled)");
    if(focus){
      focus.focus({preventScroll:true});
      if(focus.getBoundingClientRect().bottom>(main.current?.getBoundingClientRect().bottom??Infinity))
        focus.scrollIntoView({block:"nearest",behavior:"instant"});
    }
  },[step,complete,cycle]);
  return <div className="guide-lesson" data-exercise={id} data-step={step} data-finished={complete}>
    <div className="guide-main" ref={main}>
      <div className="guide-tracker">
        <span><Icon size={16} aria-hidden/>{t(menu)}</span>
        <span className="guide-scale" role="progressbar" aria-label={t("단계")} aria-valuenow={step}
          aria-valuemin={0} aria-valuemax={steps.length}>
          <i><em style={{width:progress+"%"}}/></i>
          {complete?<CheckCircle2 size={19}/>:<small>{step+1} / {steps.length}</small>}
        </span>
      </div>
      <h2>{t(title)}</h2>
      <div role="status" aria-live="polite" aria-atomic="true" className="guide-task">
        {complete?<><CheckCircle2 size={20}/>{t(result)}</>:t(steps[step])}
      </div>
      <div className="guide-example" key={step+"-"+cycle} ref={sample}>
        <Example id={id} step={step} answers={history[step]} next={move}/>
      </div>
    </div>
    <div className="guide-actions">
      {step>0 && <button className="quiet" type="button" onClick={()=>setHistory(history.slice(0,-1))}>
        <ArrowLeft size={15}/>{t("이전")}
      </button>}
      {step>0 && <button type="button" className="icon-button" title={t("처음부터")} aria-label={t("처음부터")}
        onClick={()=>{setHistory([{}]);reset(n=>n+1)}}><RotateCcw size={16}/></button>}
      <span/>
      {target && <button type="button" className="guide-locate" onClick={()=>exit(false,landmark(id))}>
        <Crosshair size={16}/>{t("위치 보기")}
      </button>}
      {complete && <button ref={action} type="button" className="primary guide-next" onClick={onNext}>
        <small>{t("다음 예제")}</small>{t(lessons[next].menu)}<ArrowRight size={16}/>
      </button>}
      {!first && !complete && !target && <button type="button" className="quiet guide-end" onClick={()=>exit()}>{t("닫기")}</button>}
    </div>
  </div>
}
