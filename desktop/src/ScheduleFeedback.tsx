import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Check, RefreshCw, Undo2, X } from "lucide-react";
import { t } from "./i18n";
import { listNotice } from "./scheduleRules";
import { whenSlow, enqueueNotice, noticeClock, type Notice } from "./scheduleFeedbackState";

export function ScheduleLoading({failed,loading,retry}:{failed:boolean;loading:boolean;retry:()=>void}) {
  const [visible,setVisible]=useState(false);
  const state=listNotice(failed,false,loading);
  useEffect(()=>{
    setVisible(false);
    if(state==="loading")return whenSlow(()=>setVisible(true));
  },[state]);
  return <div className="schedule-loading" aria-busy={loading}>
    {state==="loading" && visible && <div className="glass schedule-placeholders" aria-hidden>
      {Array.from({length:5},(_,i)=><div key={i}><i/><i/><i/><i/></div>)}
    </div>}
    {state==="failed" && <div className="glass event-no-matches">
      <p role="alert">{t("일정을 불러오지 못했습니다.")}</p>
      <button type="button" onClick={retry}><RefreshCw size={15}/>{t("다시 시도")}</button>
    </div>}
  </div>;
}

export function ScheduleRefresh({loading,retry}:{loading:boolean;retry:()=>void}){
  return <div className="schedule-last-copy" role="status">
    <AlertCircle size={16} aria-hidden/><span>{t("이전에 불러온 일정을 표시하고 있습니다.")}</span>
    <button type="button" onClick={retry} disabled={loading}><RefreshCw size={15} aria-hidden/>{t("다시 시도")}</button>
  </div>;
}

export function useNoticeQueue() {
  const id=useRef(0);
  const [queue,update]=useState<Notice[]>([]);
  const clear=useCallback(()=>update([]),[]);
  const put=useCallback((value:Omit<Notice,"id">)=>{
    const notice={...value,id:++id.current};
    update(entries=>enqueueNotice(entries,notice));
  },[]);
  const drop=useCallback((id:number)=>update(entries=>entries.filter(item=>item.id!==id)),[]);
  const mark=useCallback((id:number,props:Partial<Pick<Notice,"restoring"|"retry">>)=>{
    update(entries=>entries.map(item=>item.id===id?{...item,...props}:item));
  },[]);
  return {toast:queue[0],clear,put,drop,mark};
}

export function NoticeCard({toast,drop,mark,undo,logo,canUndo}:{
  toast:Notice;
  drop:(id:number)=>void;
  mark:ReturnType<typeof useNoticeQueue>["mark"];
  undo:(key:string)=>Promise<unknown>;
  logo:string;
  canUndo:boolean;
}) {
  const box=useRef<HTMLDivElement>(null);
  const clock=useRef<ReturnType<typeof noticeClock>|null>(null);
  const attempting=useRef(false);
  const {id,hiddenKey,retry,restoring}=toast;

  useLayoutEffect(()=>{
    if(restoring || retry)return;
    const time=noticeClock(hiddenKey?8000:4500,()=>drop(id));
    clock.current=time;
    const visibility=()=>time.hold("tab",document.hidden);
    visibility();
    if(box.current?.matches(":hover"))time.hold("hover",true);
    if(box.current?.contains(document.activeElement))time.hold("focus",true);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      document.removeEventListener("visibilitychange",visibility);
      clock.current=null;
      time.cancel();
    };
  },[drop,hiddenKey,id,restoring,retry]);
  useEffect(()=>{
    if(hiddenKey && !canUndo && !restoring)drop(id);
  },[id,drop,hiddenKey,canUndo,restoring]);
  const restore=async()=>{
    if(!hiddenKey || attempting.current || !canUndo)return;
    attempting.current=true;
    mark(id,{restoring:true,retry:false});
    try{
      await undo(hiddenKey);
      drop(id);
    }catch{
      mark(id,{restoring:false,retry:true});
    }finally{attempting.current=false;}
  };
  return <div ref={box} className={["toast",toast.error||retry?"toast-error":"",toast.qa?"toast-qa":""].join(" ")}
    role={toast.error||retry?"alert":"status"}
    onMouseEnter={()=>clock.current?.hold("hover",true)}
    onMouseLeave={()=>clock.current?.hold("hover",false)}
    onFocus={()=>clock.current?.hold("focus",true)}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))clock.current?.hold("focus",false);}}>
    {toast.qa ? <div className="toast-qa-copy">
      <img className="qa-wordmark" src={logo} alt="Calix QA Tester" />
      <span>{toast.message}</span>
    </div> : <>
      {toast.error||retry ? <AlertCircle size={17} aria-hidden/> : <Check size={17} aria-hidden/>}
      <span>{retry ? t("일정을 복원하지 못했습니다.") : toast.message}</span>
    </>}
    {hiddenKey && canUndo && <button type="button" className="undo-hide" disabled={restoring} onClick={restore}>
      <Undo2 size={15} aria-hidden/>{t(retry ? "다시 시도" : "실행 취소")}
    </button>}
    <button type="button" aria-label={t("알림 닫기")} disabled={restoring} onClick={()=>drop(id)}><X size={15} /></button>
  </div>;
}
