import { datePrinter } from "./dateEra";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, CircleAlert, Clock3, Ellipsis, Info, LoaderCircle, RefreshCw } from "lucide-react";
import { t } from "./i18n";
import type { SyncNoticeState } from "./syncNoticeState";

/* A native popover provides light dismissal, top-layer stacking and a
   single Escape target even when a non-modal detail is already open. */
export function ActionPopup({label, trigger, kind, state, inline=false, children}:{
  label:string; trigger:ReactNode; kind:string; state?:string; inline?:boolean; children:ReactNode;
}) {
  const id=useId();
  const button=useRef<HTMLButtonElement>(null);
  const content=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=content.current, target=button.current;
    if(!el || !target || inline)return;
    if(el.contains(document.activeElement))target.focus({preventScroll:true});
    target.setAttribute("aria-expanded","false");
    const place=()=>{
      if(!el.matches(":popover-open"))return;
      const rect=target.getBoundingClientRect();
      const left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8, rect.right-el.offsetWidth));
      Object.assign(el.style,{left:left+"px",top:(rect.bottom+8)+"px"});
    };
    const observer=new ResizeObserver(place);
    const changed=()=>{
      const visible=el.matches(":popover-open");
      target.setAttribute("aria-expanded",String(visible));
      observer.disconnect();
      if(visible){
        place();
        observer.observe(el);
        observer.observe(target.closest("header") ?? target);
        const initial=kind==="header-extras" ? el.querySelector<HTMLElement>("button:not(:disabled)") : null;
        (initial??el).focus({preventScroll:true});
      }
    };
    el.addEventListener("toggle",changed);
    window.addEventListener("resize",place);
    return ()=>{
      observer.disconnect();
      el.removeEventListener("toggle",changed);
      window.removeEventListener("resize",place);
    };
  },[inline,kind]);
  return <span className={"workspace-action-hint action-popup "+kind} data-label={label}
    data-inline={inline||undefined} data-state={state}>
    <button type="button" ref={button} hidden={inline} disabled={inline} className="icon-button" popoverTarget={id} aria-label={label}
      aria-expanded="false" aria-controls={id} aria-haspopup="dialog">{trigger}</button>
    <div ref={content} id={id} popover={inline ? undefined : "auto"} className="action-popover" role={inline?"group":"dialog"} tabIndex={inline?undefined:-1}
      aria-label={label} onMouseDown={event=>event.stopPropagation()}
      onBlur={event=>{
        if(!inline && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)
            && event.relatedTarget!==button.current && event.currentTarget.matches(":popover-open"))
          event.currentTarget.hidePopover();
      }}
      onKeyDown={event=>{
        if(inline)return;
        if(kind==="header-extras" && ["ArrowDown","ArrowUp","Home","End"].includes(event.key)){
          event.preventDefault();
          const list=[...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
          const index=list.findIndex(b=>b===event.target);
          const next=event.key==="End"?list.length-1:event.key==="Home"?0:
            (index+(event.key==="ArrowDown"?1:-1)+list.length)%list.length;
          list[next]?.focus();
          return;
        }
        if(event.key==="Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing){
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.hidePopover();
          button.current?.focus({preventScroll:true});
        }
      }}
      onClickCapture={event=>{
        if(!inline && event.currentTarget.matches(":popover-open") && (event.target as Element).closest("button:not(:disabled)")){
          event.currentTarget.hidePopover();
          button.current?.focus({preventScroll:true});
        }
      }}>{children}</div>
  </span>;
}

const statusLabels={
  running:"동기화 중",success:"동기화 완료",error:"동기화 실패",warning:"일부 확인 필요",cancelled:"동기화 중단 완료",
  idle:"동기화 기록 없음"
} as const;

export function SchoolStatus({stamp,result,busy,loggedIn,retry}:{
  stamp:string|null;result:SyncNoticeState|null;busy:boolean;loggedIn:boolean;retry:()=>void;
}){
  const valid=stamp && Number.isFinite(Date.parse(stamp));
  const phase=busy ? "running" : result?.phase ?? (valid ? "success" : "idle");
  const title=t(statusLabels[phase]);
  const issue=phase==="error" || phase==="warning";
  const Action=issue?CircleAlert:phase==="running"?LoaderCircle:phase==="success"?Check:Info;
  const time=valid ? datePrinter({timeZone:"Asia/Seoul",year:"numeric",month:"short",day:"numeric",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(stamp)) : "";
  return <ActionPopup kind="school-indicator" label={"e-Class "+t("동기화 상세")+"  "+title} state={phase}
    trigger={<Action size={15} aria-hidden/>}>
    <header><strong>e-Class</strong><span data-state={phase}><Action size={15} aria-hidden/>{title}</span></header>
    {result && result.phase===phase && t(result.message)!==title && <p>{t(result.message)}</p>}
    {phase==="warning" && !!result?.warnings.length && <ul>{result.warnings.map((message,i)=><li key={i}>{t(message)}</li>)}</ul>}
    {!!time && <div className="school-when"><Clock3 size={14} aria-hidden/>{t("마지막 성공")}<time dateTime={stamp||undefined}>{time}</time></div>}
    {loggedIn && !busy && issue && <button type="button" onClick={retry}><RefreshCw size={15} aria-hidden/>{t("다시 시도")}</button>}
  </ActionPopup>;
}

/** Keep the controls in the same React subtree across resizes. The window
 * actions, search, e-Class sync and live clock always stay on the rail. */
export function HeaderExtras({children}:{children:ReactNode}){
  const mount=useRef<HTMLSpanElement>(null);
  const [compact,setCompact]=useState(false);
  useLayoutEffect(()=>{
    const group=mount.current?.closest(".top-actions");
    const bar=group?.closest("header");
    if(!bar||!group)return;
    const timer=bar.querySelector(".header-timer-host");
    const check=()=>{
      const tools=group.querySelectorAll<HTMLElement>(":scope > .focus-sound-transport, :scope > .master-kit-connected");
      const media=[...tools].reduce((n,el)=>n+el.offsetWidth+6,0);
      const available=bar.clientWidth-(timer?.clientWidth??0)-media;
      setCompact(available<870);
    };
    const observer=new ResizeObserver(check);
    observer.observe(bar);
    if(timer)observer.observe(timer);
    // The observer's first delivery also covers mount. Observing the group
    // accounts for loaded player controls and font changes without a forced
    // layout from each child mutation.
    observer.observe(group);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(() => {
    const bar = mount.current?.closest(".topbar");
    if (!bar || !compact) return;
    bar.setAttribute("data-compact-tools", "");
    return () => bar.removeAttribute("data-compact-tools");
  }, [compact]);
  return <span className="header-extras-slot" ref={mount}>
    <ActionPopup label={t("더보기")} trigger={<Ellipsis size={18} aria-hidden/>} kind="header-extras" inline={!compact}>
      {children}
    </ActionPopup>
  </span>;
}
