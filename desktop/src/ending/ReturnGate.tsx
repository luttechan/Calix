import type { Writing } from "../companion/TypedLine";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { X } from "lucide-react";
import type { ReminderSettings } from "../types";
import { useHost } from "../companion/host";
import { dismissed, saveProgress, watchClose, type Decision, type ReturnView } from "./ganaReturn";
import "./return.css";

const Reunion=lazy(()=>import("./Reunion"));
type Action=Decision|"quit";
type Attempt={name:Action;reply?:number};
export type Guard={intercept:()=>boolean; playing:boolean};
type Props={context:string;initial:ReturnView;guard:RefObject<Guard>;alarm:ReminderSettings;
  quit:()=>Promise<void>;transition:(value:ReturnView)=>void};

function ring(alarm:ReminderSettings){
  if(alarm.enabled===false||alarm.sound===false||alarm.volume<=0)return;
  const track=/^[a-z0-9_-]+$/i.test(alarm.track)?alarm.track:"1";
  const audio=new Audio("/assets/alarm/"+track+".mp3");
  audio.volume=Math.max(0,Math.min(1,alarm.volume??.6));
  void audio.play().catch(()=>{});
  return audio;
}

// The backend serialises the ledger. This latch also closes the window between
// a native close + tray event in the same tick and the first React commit.
export function ReturnGate({context,initial,alarm,guard,quit,transition}:Props) {
  const id=context+":"+initial.day;
  const host=useHost();
  const [view,show]=useState(initial);
  const [opened,open]=useState(initial.phase==="reunion");
  const [details,read]=useState(false);
  const [working,busy]=useState(false);
  const [failed,fail]=useState<Attempt>();
  const [bypass,allow]=useState(()=>dismissed.has(id));
  const node=useRef<HTMLDialogElement>(null);
  const alive=useRef(false);
  const active=useRef(false);
  const writing=useRef<Writing>(null);
  const bell=useRef<HTMLAudioElement|undefined>(undefined);
  const scene=view.phase==="reunion" || view.phase==="complete";
  const request=view.phase==="requested";
  const quiet=host.automatic||host.prefs.publicMode;
  const stopBell=()=>{bell.current?.pause();bell.current=undefined};
  useLayoutEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;stopBell()};
  },[]);
  useEffect(()=>{
    if(quiet||alarm.enabled===false||alarm.sound===false||!alarm.volume)stopBell();
  },[quiet,alarm.enabled,alarm.sound,alarm.volume]);
  useLayoutEffect(()=>{
    if(initial.phase==="reunion" && view.phase!=="complete" &&
      (view.phase!=="reunion" || initial.step>view.step)){
      show(initial);open(true);fail(undefined);
    }
  },[initial,view]);
  const run=async(attempt:Attempt)=>{
    if(active.current)return;
    if(attempt.name==="advance" && attempt.reply===undefined && writing.current?.finish())return;
    active.current=true;
    busy(true);fail(undefined);
    const {name,reply}=attempt;
    try{
      if(name==="quit"){await quit();return}
      const value=await saveProgress(context,view.day,name,name==="advance"?view.step:undefined,reply);
      if(!alive.current)return;
      if(value.phase==="reunion" || value.phase==="complete")stopBell();
      show(value);
      if(view.phase!==value.phase)transition(value);
    }catch{if(alive.current)fail(attempt)}
    finally{active.current=false;if(alive.current)busy(false)}
  };
  const close=()=>{
    if(active.current||scene)return;
    dismissed.add(id);allow(true);open(false);stopBell();watchClose(false);
  };
  useLayoutEffect(()=>{
    const reg:Guard={playing:scene,intercept(){
      if(bypass||dismissed.has(id)||view.phase==="complete")return false;
      if(opened||active.current||scene)return true;
      open(true);
      if(!quiet)bell.current=ring(alarm);
      void run({name:"request"});
      return true;
    }};
    guard.current=reg;
    return ()=>{if(guard.current===reg)guard.current={intercept:()=>false,playing:false}};
  });
  useLayoutEffect(()=>{
    if(bypass||view.phase==="complete")return;
    watchClose(true);
    return ()=>watchClose(false);
  },[bypass,view.phase==="complete"]);
  useLayoutEffect(()=>{
    if(!opened)return;
    const el=node.current!;
    el.showModal();
    el.focus({preventScroll:true});
    const hold=(e:KeyboardEvent)=>{
      if(e.repeat && [" ","Enter","Escape"].includes(e.key)){
        e.preventDefault();e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown",hold,true);
    return ()=>{window.removeEventListener("keydown",hold,true);el.close()};
  },[opened]);
  useLayoutEffect(()=>{if(opened)node.current?.focus({preventScroll:true})},[details,opened,scene,failed]);
  if(!opened)return null;
  return <dialog ref={node} tabIndex={-1} lang="ko" dir="ltr" aria-busy={working}
      className={scene?"graduation-screen reunion-screen":"support-request"} data-actor="gana"
      aria-label={scene?"가나":details?"신청 사유":"개인 학습 지원 요청"}
      onCancel={e=>{e.preventDefault();if(details)read(false);else close()}}
      onKeyDown={e=>{
        e.stopPropagation();
        if(scene && !failed && view.phase==="reunion" && !view.beat.options &&
          (e.key==="Enter"||e.key===" "||e.key==="ArrowRight")&&!(e.target instanceof HTMLButtonElement)){
          e.preventDefault();void run({name:"advance"});
        }
      }}>
    {scene?<Suspense fallback={<div className="reunion-fade"/>}>
      <Reunion writing={writing} view={view} disabled={working||!!failed} volume={quiet||!alarm.sound||!alarm.enabled?0:alarm.volume}
        advance={reply=>void run({name:"advance",reply})} quit={()=>void run({name:"quit"})}/>
    </Suspense>:<>
      <header className="reminder-brand"><span className="calix-wordmark">Calix</span>
        <button type="button" className="icon-button" aria-label="닫기" disabled={working} onClick={close}><X size={17}/></button></header>
      <h2>{details?"신청 사유":"새로운 개인 학습 지원 요청이 접수되었습니다."}</h2>
      {details&&request?<article>{view.letter.map((line,i)=><p key={i}>{line}</p>)}</article>:
        <dl><dt>신청인</dt><dd>가나</dd><dt>신청 사유</dt><dd>기존 담당 학습자에 대한 계속 지원 희망</dd></dl>}
      {!failed&&<footer>
        <button type="button" className="btn primary" disabled={!request||working} onClick={()=>void run({name:"approve"})}>승인</button>
        <button type="button" className="btn" disabled={!request||working} onClick={()=>read(!details)}>{details?"뒤로":"상세 보기"}</button>
      </footer>}
    </>}
    {failed&&<div className="return-retry" role="alert">
      <span>{failed.name==="quit"?"종료하지 못했습니다.":"저장하지 못했습니다."}</span>
      <button type="button" className="btn" onClick={()=>void run(failed)}>다시 시도</button>
    </div>}
  </dialog>;
}
