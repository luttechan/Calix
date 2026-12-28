import { useCallback, useId, useLayoutEffect, useRef, useState,
  type FocusEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { CalendarClock } from "lucide-react";
import type { EventItem } from "./types";
import { dueText, status } from "./dates";

type Preview = { anchor:HTMLButtonElement; key:string };
export const peekDelay=400;
const closeEvent="calix:close-event-peek";

// Called by the app's existing Escape handler, before the pinned detail.
export function dismissCalendarPeek(){
  const card=document.querySelector(".calendar-quick-peek");
  if(!card)return false;
  card.dispatchEvent(new Event(closeEvent));
  return true;
}

export function useCalendarPeek(events:EventItem[], disabled:boolean, month:string, selected?:string|null){
  const [preview,setPreview]=useState<Preview>();
  const id=useId();
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const panel=useRef<HTMLDivElement>(null);
  const close=useCallback(()=>{
    clearTimeout(timer.current);
    setPreview(undefined);
  },[]);
  const item=preview ? events.find(event=>event.key===preview.key) : undefined;
  useLayoutEffect(()=>{
    close();
    return ()=>clearTimeout(timer.current);
  },[disabled,month,selected,close]);
  useLayoutEffect(()=>{
    if(!preview)return;
    const el=panel.current, anchor=preview.anchor;
    if(!item||!el||!anchor.isConnected){close();return;}
    const place=()=>{
      const rect=anchor.getBoundingClientRect();
      if(!rect.width || rect.bottom<0 || rect.top>innerHeight){close();return;}
      const {offsetWidth:w,offsetHeight:h}=el;
      const x=Math.min(innerWidth-w-10,Math.max(10,rect.x+rect.width/2-w/2));
      const above=rect.bottom+h+18>innerHeight && rect.top>h+18;
      const y=above?rect.top-h-6:Math.min(innerHeight-h-10,rect.bottom+6);
      Object.assign(el.style,{left:x+"px",top:Math.max(8,y)+"px"});
      el.dataset.side=above?"top":"bottom";
    };
    place();
    const scroll=(event:Event)=>{
      if(event.target instanceof Node && el.contains(event.target))return;
      if(document.activeElement===anchor)place();else close();
    };
    const cancel=(event:Event)=>{
      if(!el.contains(event.target as Node))close();
    };
    const observer=new ResizeObserver(place);
    observer.observe(el);
    observer.observe(anchor);
    el.addEventListener(closeEvent,close);
    document.addEventListener("pointerdown",cancel,true);
    window.addEventListener("scroll",scroll,true);
    window.addEventListener("resize",place);
    window.addEventListener("blur",close);
    return ()=>{
      observer.disconnect();
      el.removeEventListener(closeEvent,close);
      document.removeEventListener("pointerdown",cancel,true);
      window.removeEventListener("scroll",scroll,true);
      window.removeEventListener("resize",place);
      window.removeEventListener("blur",close);
    };
  },[preview,item,close]);
  function open(anchor:HTMLButtonElement,row:EventItem,delay:boolean){
    if(disabled || selected===row.key || !anchor.isConnected)return;
    clearTimeout(timer.current);
    if(preview?.anchor===anchor)return;
    const show=()=>{
      if(!anchor.isConnected || document.querySelector("dialog:modal, .calendar-event-menu, [popover]:popover-open"))return;
      if(anchor.closest("[data-dragging]"))return;
      setPreview({key:row.key,anchor});
    };
    if(delay){
      setPreview(undefined);
      timer.current=setTimeout(show,peekDelay);
    }else show();
  }
  function leave(){
    clearTimeout(timer.current);
    timer.current=setTimeout(close,180);
  }
  function bind(row:EventItem){
    return {
      "aria-describedby":preview?.key===row.key?id:undefined,
      onPointerEnter:(e:PointerEvent<HTMLButtonElement>)=>{
        if(e.pointerType==="mouse" && !e.buttons)open(e.currentTarget,row,true);
      },
      onPointerLeave:leave,
      onFocus:(e:FocusEvent<HTMLButtonElement>)=>{
        if(e.currentTarget.matches(":focus-visible") && !(e.relatedTarget instanceof Element && e.relatedTarget.closest('[role="menu"],dialog')))open(e.currentTarget,row,false);
      },
      onBlur:leave,
    };
  }
  const card=preview && item && !disabled && createPortal(
    <div ref={panel} className="calendar-quick-peek" id={id} role="tooltip"
      onPointerEnter={()=>clearTimeout(timer.current)} onPointerLeave={leave}>
      {item.course_name && <span>{item.course_name}</span>}
      <strong>{item.title}</strong>
      <small><CalendarClock size={14} aria-hidden/><span>
        {item.start_at && item.start_at!==item.due_at && dueText(item.start_at)+" – "}{dueText(item.due_at)}
      </span></small>
      <small>{status(item)}</small>
    </div>,document.body);
  return {bind,card,close};
}
