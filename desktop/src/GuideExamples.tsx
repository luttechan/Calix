import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight, BookOpen, CalendarDays, Check, ChevronRight,
  ClipboardList, Cloud, Droplets, FileText, Highlighter, Laptop, Link2,
  Moon, NotebookPen, Pause, Play, Plus, Star,
  Sun, Sunset, UserRound, Video,
} from "lucide-react";
import { t } from "./i18n";
import type { LessonId } from "./guidePlan";
import { weekOrders } from "./weekOrder";
import { StudyPixelSprite } from "./PixelFruit";

// All examples live inside the guide. No data context, real study sessions, native commands,
// navigation, saved forms, credentials, point grants or remote services.
export type Answers=Readonly<Record<string,string>>;
type Next=(snapshot?:Answers)=>void;
type Props={id:LessonId;step:number;answers:Answers;next:Next};
const days=["월","화","수","목","금","토","일"];
const titles=["발표 준비","논문 초록","통사론"];
const sampleName=()=>t("발표 준비");
const course=()=>t("통사론");

function Draft({label,initial="",hint="",commit="저장",action,children,extra,number,multi=false}:{
  label:string;initial?:string;hint?:string;commit?:string;action:(s:string)=>void;children?:ReactNode;extra?:ReactNode;
  number?:number;multi?:boolean;
}){
  const [text,set]=useState(initial);
  const valid=number?Number.isInteger(Number(text)) && Number(text)>0 && Number(text)<=number:!!text.trim();
  const props={"aria-label":t(label),placeholder:hint?t(hint):"",value:text,maxLength:multi?100:42,
    onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>set(e.target.value)};
  return <form className="gx-form" autoComplete="off" onSubmit={e=>{e.preventDefault();e.stopPropagation();if(valid)action(text.trim())}}>
    {children}
    <label>{t(label)}
      {multi?<textarea rows={2} data-try {...props}/>:number?
        <input data-try type="number" min={1} max={number} step={1} {...props}/>:
        <input data-try {...props}/>}
    </label>
    {extra}
    <button type="submit" className="primary" disabled={!valid}>{t(commit)}</button>
  </form>;
}

function Entry({title,tag,open,icon,sub,accent=false}:{
  title:string;tag?:string;open?:()=>void;icon?:ReactNode;sub?:string;accent?:boolean;
}){
  const body=<>{icon||<FileText size={18}/>}<span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span>
    {tag&&<b>{tag}</b>}{open&&<ChevronRight size={17}/>}</>;
  return open ? <button type="button" className="gx-entry" data-try data-accent={accent} onClick={open}>{body}</button>:
    <div className="gx-entry" data-accent={accent}>{body}</div>;
}

function Options({items,pick,selected="",name}:{
  items:readonly string[];pick:(s:string)=>void;selected?:string;name:string;
}){
  return <div className="gx-choices" role="group" aria-label={t(name)}>
    {items.map(item=><button type="button" key={item} aria-pressed={selected===item} onClick={()=>pick(item)}>{t(item)}</button>)}
  </div>
}

function FormButton({caption,action}:{caption:string;action:()=>void}){
  return <button data-try type="button" className="primary" onClick={action}><Plus size={16}/>{t(caption)}</button>
}

export function Example({id,step,answers:a,next}:Props){
  const go=()=>next();
  switch(id){
  case "home":return <>
    <div className="gx-line"><strong><CalendarDays size={17}/>{t("오늘")}</strong>
      {step===0 && <FormButton caption="일정 추가" action={go}/>}</div>
    {step===1?<Draft label="일정 이름" initial={sampleName()} commit="추가" action={text=>next({text})}/>:
      <><Entry title={course()} tag="10:00" icon={<BookOpen size={18}/>}/>
        {step===2&&<Entry title={a.text} tag="18:00" accent icon={<Check size={18}/>}/>}</>}
  </>;
  case "calendar":return <>
    <div className="gx-week">
      {days.map((d,i)=><div key={d} data-wday={i}><small>{t(d)}</small>
        {i===2 && !step?<button type="button" className="gx-mark" aria-label={t("일정 있는 날")} data-try onClick={go}>{i+8}</button>:
          <span data-selected={i===2}>{i+8}</span>}
      </div>)}
    </div>
    {step>0&&<Entry title={sampleName()} icon={<CalendarDays size={18}/>} open={step===1?go:undefined}
      sub={step===2?course():undefined} tag={step===2?"18:00":undefined} accent/>}
  </>;
  case "deadlines":case "videos":case "courses":case "attendance":return <FilterExample id={id} step={step} next={next}/>;
  case "timetable":case "enroll":return <Slots {...{id,step,answers:a,next}}/>;
  case "checklist":return <>
    <div className="gx-line"><strong>{t("할 일")}   {step===3?"1 / 1":step===2?"0 / 1":"0 / 0"}</strong>
      {step===0&&<FormButton caption="할 일 추가" action={go}/>}</div>
    {step===0&&<div className="gx-tray"><ClipboardList size={41}/></div>}
    {step===1&&<Draft label="할 일" initial={t("자료 정리")} commit="추가" action={text=>next({text})}/>}
    {step>1&&<label className="gx-entry gx-check"><input type="checkbox" aria-label={t("완료")} disabled={step===3}
      checked={step===3} onChange={go}/><span>{step===3?<s>{a.text}</s>:a.text}</span>{step===3&&<Check size={18}/>}</label>}
  </>;
  case "assignments":return <>
    {step===0?<label className="gx-select">{t("강의 선택")}<select data-try value="" onChange={e=>{if(e.currentTarget.value)go()}}>
      <option value="">{t("전체 강의")}</option><option value="syntax">{course()}</option></select></label>:
      <strong className="gx-course">{course()}</strong>}
    {step!==2&&<Entry title={sampleName()} open={step===1?go:undefined} tag={t("내일")} sub={a.text} accent={step===3}/>}
    {step===0&&<Entry title={t("자료 정리")} tag={t("오늘")}/>}
    {step===2&&<Draft label="메모" initial={t("도표 추가")} action={text=>next({text})} multi/>}
  </>;
  case "study":return <TinyStudy {...{step,next,answers:a}}/>;
  case "planner":return <NewPlan step={step} answers={a} next={next}/>;
  case "practice":return <Exam {...{step,next,answers:a}}/>;
  case "research":return <>
    <strong className="gx-course">{t("논문 서재")}</strong>
    {step===0?titles.slice(1).map(name=><Entry key={name} title={t(name)+".pdf"} icon={<FileText size={18}/>}
      open={()=>next({name})}/>):<div className="gx-line">
      <Entry title={t(a.name)+".pdf"} sub={t("논문 서재")}/>
      {step===1?<button type="button" data-try aria-label={t("즐겨찾기")} onClick={go}><Star size={22}/></button>:
        <Star size={23} fill="currentColor" className="gx-star"/>}
    </div>}
  </>;

  case "orchard":return <>
    <div className="gx-garden" data-water={step===2}>
      <StudyPixelSprite tier={0} grape={false}/><div><strong>Lv. 1   {t("토마토")}</strong>
      <span className="gx-meter"><i style={{width:step===2?"100%":"42%"}}/></span></div>
      {step===2?<Check size={21}/>:<button type="button" className="primary" data-try onClick={go}>
        {step===1?<><Droplets size={16}/>{t("물 주기")}</>:t("돌보기")}</button>}
    </div>
    {step===2&&<small>{t("물 주기")}   1 / 1</small>}
  </>;
  case "orchard-home":return <LittleRoom step={step} next={next}/>;
  case "grades":return <Grades step={step} answers={a} next={next}/>;
  case "ledger":return <>
    <div className="gx-line"><strong>{t("가계부")}</strong>
      {!step&&<FormButton caption="아르바이트 도우미" action={go}/>}</div>
    {step>0&&<div className="gx-line"><strong>{t("카페")}  14:00–18:00</strong>
      {step===1&&<FormButton caption="근무 완료" action={go}/>}</div>}
    {step===2&&<><span>{t("오늘 연장근무 했나요?")} 18:00–19:00</span>
      <Options name="연장근무" items={["아니요","예"]} selected="" pick={s=>{if(s==="예")go()}}/></>}
    {step===3&&<Entry title={t("연장근무 수당")} tag="+18,000원" icon={<Check size={19}/>} accent/>}
  </>;
  case "diary":return <>
    <div className="gx-line"><strong><NotebookPen size={17}/>{t("일반 일기")}</strong>
      {!step&&<FormButton caption="새 일기" action={go}/>}</div>
    {step===1?<Draft label="오늘의 한 줄" initial={t("발표 끝!")} action={text=>next({text})} multi/>:
      step===2?<Entry title={a.text} icon={<NotebookPen size={19}/>} tag={t("오늘")} accent/>:<div className="gx-tray"><NotebookPen size={39}/></div>}
  </>;
  case "settings":return <>
    {step===0 && <Entry title={t("일정")} open={go} icon={<CalendarDays size={19}/>}/>}
    {step===1 && <Options name="한 주의 시작" items={["월요일","일요일"]} selected="월요일" pick={s=>{if(s==="일요일")go()}}/>}
    <div className="gx-week">
      {weekOrders[step===2?"sunday":"monday"].map(i=><div key={i} data-wday={i}><small>{t(days[i])}</small>
        <span data-selected={step===2&&i===6}>{i===6?(step===2?7:14):8+i}</span></div>)}
    </div>
  </>;
  case "my-page":return step===1?
    <Draft label="닉네임" initial={t("여름")} action={text=>next({text})}/>:
    <div className="gx-user"><UserRound size={38}/><strong>{a.text||t("서하")}</strong>
      {step===0?<button data-try type="button" onClick={go}>{t("프로필 편집")}</button>:<span>{t("{0}님, 오셨군요!",[a.text])}</span>}
    </div>;
  case "notes":return <>
    {step===0?<Options name="연결 노트" items={["발표 준비","논문 초록"]} pick={value=>next({value})}/>:
      <><div className="gx-line"><strong><Link2 size={18}/>{t("자료 정리")}</strong>
        <ArrowRight size={19}/><strong>{t(a.value)}</strong></div>
        {step===1?<button type="button" className="gx-link" data-try onClick={go}>[[{t(a.value)}]]</button>:
          <Entry title={t(a.value)} icon={<NotebookPen size={20}/>} sub={t("자료 정리")} accent/>}</>}
  </>;
  case "books":return step===1?
    <Draft label="읽은 쪽 (1–240)" initial="84" number={240} action={text=>next({text})}/>:
    <><Entry title={t("소나기")} sub={t("읽고 있는 책")} open={step===0?go:undefined} tag={(a.text||"72")+" / 240"}
      icon={<BookOpen size={25}/>}/><span className="gx-meter"><i style={{width:Number(a.text||72)/2.4+"%"}}/></span></>;
  case "meal":return step===0?<Options name="식단" items={["아침","점심","저녁"]} pick={value=>next({value})}/>:
    step===1?<Draft label="양 (g)" initial="150" number={3000} commit="추가" action={text=>next({text})}>
      <Entry title={t("사과")} tag={t(a.value)}/>
    </Draft>:<Entry title={t("사과")} tag={a.text+" g"} sub={t(a.value)} accent/>;
  case "anki":return <>
    {!step?<><Entry title={t("영어 단어")} tag="24" open={()=>next({name:"영어 단어",count:"24"})}/>
      <Entry title={t("통사론")} tag="12" open={()=>next({name:"통사론",count:"12"})}/></>:
      <><strong>{t(a.name)}</strong><Entry title={t("오늘")} tag={a.count} icon={<BookOpen size={18}/>}/>
        <Entry title={t("내일")} open={step===1?go:undefined} accent={step===2} tag={step===2?"16":"—"} icon={<BookOpen size={18}/>}/></>}
  </>;
  case "scholar":return <TinyGraph {...{step,answers:a,next}}/>;
  case "reader":return <>
    <div className="gx-line"><strong><Highlighter size={17}/>{t("형광펜")}</strong><small>01 / 12</small></div>
    {!step?<Options name="본문" items={["The sky is clear.","The rain has stopped."]} pick={text=>next({text})}/>:
      <div className="gx-quote"><mark style={{background:a.color||"#abd5fa"}}>{a.text}</mark></div>}
    {step===1&&<div className="gx-colors">
      {["#ffe08b","#a6e6b8","#ffc8d1"].map((color,i)=><button key={color} type="button"
        style={{backgroundColor:color}} aria-label={t(["노란색","초록색","분홍색"][i])} onClick={()=>next({color})}/>)}
    </div>}
    {step===2&&<Entry title={t("주석")} tag="1" sub={a.text}/>}
  </>;
  case "cloud":return step===2?<><Entry title={course()} tag="10:00" accent/><Entry title={sampleName()} tag="18:00" accent/>
    <Entry title={t("자료 정리")} tag="20:00" accent/></>:
    <><Entry title="PC A" sub={course()+" / "+sampleName()} icon={<Laptop size={18}/>}/>
      <Entry title="PC B" sub={course()+" / "+t("자료 정리")} icon={<Cloud size={18}/>}/>
      <button className="primary" type="button" data-try onClick={go}>{step?t("결과 보기"):t("비교")}</button>
      {step===1&&<small>{t("양쪽에 있는 일정")}   {course()}</small>}</>;
  default:{const exhaustive:never=id;return exhaustive}
  }
}

type StepProps={step:number;next:Next;answers:Answers};

function FilterExample({id,step,next}:Omit<Props,"answers">){
  const [selected,pick]=useState("");
  const [mistake,mark]=useState(false);
  const videos=id==="videos", courses=id==="courses", due=id==="deadlines";
  const filter=due?"과제":videos?"미완료":courses?"미완료 있는 과목":"결석";
  const extra=due?"영상":videos?"완료":courses?"전체":"출석";
  const ok=step===1?()=>next():undefined;
  return <>
    {step===0?<Options name="필터" items={courses?[extra,filter]:["전체",filter,extra]}
      selected={selected||"전체"} pick={s=>{if(s===filter)next();else pick(s)}}/>:<strong className="gx-course">{t(filter)}</strong>}
    {selected!==extra&&<Entry title={due?sampleName():videos?t("3주차 강의"):course()}
      sub={step===2?(due?"18:00":videos?"12:00 / 30:00":courses?t("과제")+" 1 / "+t("영상")+" 1":"12. 10.   10:00"):undefined}
      icon={videos?<Video size={18}/>:courses?<BookOpen size={18}/>:<CalendarDays size={18}/>}
      open={ok} accent={step===2}
      tag={due?t("오늘"):videos?"40%":courses?"2":t("결석")}/>}
    {due&&selected!==extra&&step<2&&<Entry title={t("자료 정리")} tag={t("내일")} open={step?()=>mark(true):undefined}/>}
    {!step&&<Entry title={videos?t("2주차 강의"):due?t("3주차 강의"):t("영어 회화")}
      tag={videos?"100%":due?t("영상"):courses?"0":t("출석")}/>}
    {mistake&&<small role="status">{t("오늘 마감하는 과제가 있습니다.")}</small>}
  </>;
}

function Slots({id,step,answers:a,next}:Props){
  const plan=id==="enroll";
  const [conflict,mark]=useState(false);
  return <>
    <div className="gx-line"><strong><CalendarDays size={17}/>{step===1?t("영어 회화"):t("시간표")}</strong>
      {!step && <FormButton caption={plan?"희망 과목 추가":"수업 추가"} action={()=>next()}/>}
    </div>
    <div className="gx-slots">
      <i/>{days.slice(0,3).map(d=><small key={d}>{t(d)}</small>)}
      {[0,1].map(n=><div className="gx-period" key={n}>
        <small>{n+9}:00</small>
        {[0,1,2].map((d)=>{
          const k=String(n*3+d);
          if(k==="0")return <span key={k} className="gx-busy">{course()}</span>;
          if(k===a.pick)return <span key={k} className="gx-ready">{t("영어 회화")}</span>;
          if(step!==1||plan)return <span key={k}/>;
          return <button type="button" data-try key={k} onClick={()=>next({pick:k})} aria-label={t(days[d])+" "+(n+9)+":00"}><Plus size={14}/></button>;
        })}
      </div>)}
    </div>
    {plan&&step===1&&<div className="gx-choices">
      <button type="button" onClick={()=>mark(true)}>{t("월")} 09:00</button>
      <button type="button" onClick={()=>next({pick:"1"})}>{t("화")} 09:00</button>
    </div>}
    {conflict&&<small role="status">{t("통사론과 시간이 겹칩니다.")}</small>}
  </>;
}

function TinyStudy({step,next,answers}:StepProps){
  const [seconds,tick]=useState(Number(answers.seconds||0));
  const [again,run]=useState(false);
  useEffect(()=>{
    if(step!==2&&!again)return;
    const timer=window.setInterval(()=>tick(n=>n+1),1000);
    return ()=>window.clearInterval(timer);
  },[step,again]);
  return <div className="gx-practice">
    {step===0?<Options name="학습" items={["뽀모도로","개인 학습"]} selected="뽀모도로" pick={s=>{if(s==="개인 학습")next()}}/>:
      <strong>{t("개인 학습")}</strong>}
    <b className="gx-time">{step===0?"25:00":
      String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0")}</b>
    {step===1&&<button type="button" className="primary" onClick={()=>next()}><Play size={15}/>{t("집중 시작")}</button>}
    {step===2&&<button type="button" className="primary" onClick={()=>next({seconds:String(seconds)})}><Pause size={15}/>{t("일시정지")}</button>}
    {step===3&&<button type="button" onClick={()=>run(r=>!r)}>
      {again?<><Pause size={15}/>{t("일시정지")}</>:<><Play size={15}/>{t("계속")}</>}
    </button>}
    {step>0&&<StudyPixelSprite tier={0} grape={false} sleeping={step===3&&!again}/>}
  </div>;
}

function NewPlan({step,answers:a,next}:StepProps){
  const [time,set]=useState("17:00");
  if(!step)return <Entry title={t("공부 계획")} icon={<NotebookPen size={20}/>} open={()=>next()}/>;
  if(step===2)return <Entry title={a.value} tag={a.time} accent/>;
  return <Draft label="할 일" initial={t("자료 정리")} commit="추가" action={value=>{if(time)next({time,value})}}
    extra={<label>{t("시작 시각")}<input required type="time" value={time} onChange={e=>set(e.target.value)}/></label>}/>;
}

function Exam({step,answers:a,next}:StepProps){
  const [pause,set]=useState("10");
  if(!step)return <Options name="실전 모의고사" items={["영어 듣기","기출 문제"]} pick={exam=>next({exam})}/>;
  return <>
    <strong>{t(a.exam)}</strong>
    <div className="gx-routine"><span>{t("1교시")}</span>
      {step===1?<label>{t("쉬는 시간")}<select value={pause} onChange={e=>set(e.target.value)}>
        {["5","10","15","20"].map(k=><option key={k} value={k}>{t("{0}분",[k])}</option>)}
      </select></label>:<b>{t("쉬는 시간")}   {t("{0}분",[a.pause])}</b>}
      <span>{t("2교시")}</span></div>
    {step===1&&<button type="button" className="primary" onClick={()=>next({pause})}>{t("저장")}</button>}
  </>;
}

function Grades({step,answers:a,next}:StepProps){
  const [value,set]=useState("4.5");
  const values:Record<string,string>={"4.5":"A+","4":"A0","3.5":"B+","3":"B0","2.5":"C+"};
  return <>
    <div className="gx-line"><strong>{t("평점평균")}   {step===2?((3+Number(a.grade))/2).toFixed(2):"3.00"} / 4.50</strong>
      {!step&&<FormButton caption="과목 추가" action={()=>next()}/>}</div>
    <Entry title={course()} tag={t("{0}학점",[3])+"   B0"}/>
    {step===1?<div className="gx-line">
      <strong>{t("영어 회화")}</strong>
      <select aria-label={t("성적")} value={value} onChange={e=>set(e.target.value)}>
        {["4.5","4","3.5","3","2.5"].map(v=><option key={v} value={v}>{values[v]}</option>)}
      </select>
      <button type="button" className="primary" onClick={()=>next({grade:value})}>{t("저장")}</button>
    </div>:step===2?<Entry title={t("영어 회화")} tag={t("{0}학점",[3])+"   "+values[a.grade]} accent/>:null}
  </>;
}

function TinyGraph({step,answers:a,next}:StepProps){
  const curve=a.fn==="y = ax²";
  const [v,set]=useState(Number(a.value||1));
  // Keep the same slider under the pointer for the entire drag.
  const done=(control:HTMLInputElement)=>{
    if(step===1&&control.valueAsNumber!==1)next({value:control.value});
  };
  const points=Array.from({length:121},(_,i)=>{
    const x=(i-60)/14;
    return [146+x*35,66-v*(curve?x*x:x)*17].join(",");
  }).join(" ");
  return <>
    <div className="gx-graph">
      <svg viewBox="0 0 292 132" aria-hidden>
        <path d="M0 66H292M146 0V132" stroke="currentColor" opacity=".36"/>
        <polyline points={points} fill="none" stroke="var(--g-type)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      {step>0&&<b>{a.fn}</b>}
    </div>
    {step===0?<Options name="함수" items={["y = ax","y = ax²"]} pick={fn=>next({fn})}/>:
      <label className="gx-range">a = {v.toFixed(1)}
        <input type="range" aria-label={t("계수")} min="-2" max="2" step=".1" value={v}
          onChange={e=>set(e.currentTarget.valueAsNumber)}
          onPointerUp={e=>done(e.currentTarget)}
          onKeyUp={e=>{if(/^(Arrow|Page|End|Home)/.test(e.key))done(e.currentTarget)}}/>
      </label>}
  </>;
}
function LittleRoom({step,next}:Pick<StepProps,"step"|"next">){
  const [chosen,select]=useState(step);
  const options=[["낮",Sun],["노을",Sunset],["밤",Moon]] as const;
  return <>
    <div className="gx-tiny-room" data-time={chosen}>
      <span><i/><b/></span>
      <div className="gx-bench"/>
      <StudyPixelSprite tier={1} grape={false} sleeping={chosen===2}/>
    </div>
    <div className="gx-choices" role="group" aria-label={t("방 조명")}>
      {options.map(([key,Icon],i)=><button type="button" key={key} aria-pressed={i===chosen}
        onClick={()=>{if(i===step+1)next();else select(i)}}><Icon size={15}/>{t(key)}</button>)}
    </div>
  </>;
}
