import { useSyncExternalStore } from "react";
import { locale, t, useLanguage } from "./i18n";
import { weekdayInk } from "./calendarInk";
import { weekdays } from "./dates";
import {weekOrders,weekOrigin,type WeekStart} from "./weekOrder";

const key="calix:week-start:v1";
function read():WeekStart{
  try{return weekOrigin(localStorage.getItem(key))}catch{return "monday"}
}
let chosen=read();
const listeners=new Set<()=>void>();
const changed=()=>{for(const listener of listeners)listener()};
function onUpdate(event:StorageEvent) {
  if(event.key===key||event.key===null){chosen=read();changed()}
}
function subscribe(listener:()=>void){
  if(!listeners.size)window.addEventListener("storage",onUpdate);
  listeners.add(listener);
  return ()=>{
    listeners.delete(listener);
    if(!listeners.size)window.removeEventListener("storage",onUpdate);
  };
}
function choose(next:WeekStart) {
  if(chosen===next)return;
  try {localStorage.setItem(key,next)} catch { /* Keep it for this window. */ }
  chosen=next;
  changed();
}
export function syncWeekStart(before: WeekStart, after: WeekStart) {
  const current = read();
  if ((after !== "sunday" && after !== "monday") || (current !== before && current !== after)) return false;
  choose(after);
  return read() === after;
}
export function useWeekStart(){
  return useSyncExternalStore(subscribe,()=>chosen,()=>"monday" as const);
}

export function WeekBeginning(){
  const language=useLanguage();
  const start=useWeekStart();
  // The Arabic catalogue uses full weekday names. The preview is seven cells wide.
  const narrow = language === "ar" ? new Intl.DateTimeFormat(locale(), {weekday:"narrow", timeZone:"UTC"}) : null;
  const labels = weekdays.map((name, i) => narrow ? narrow.format(Date.UTC(2024, 0, 1+i)) : t(name));
  return <div className="setting-row cal-origin" data-setting="week-start">
    <strong>{t("주 시작 요일")}</strong>
    <div role="group" aria-label={t("주 시작 요일")} className="cal-week-options">
      {(["sunday","monday"] as const).map(id=>
        <button type="button" key={id} aria-pressed={id===start} onClick={()=>choose(id)}>
          <span>{t(id==="sunday"?"일요일 시작":"월요일 시작")}</span>
          <span className="cal-week-sample" aria-hidden="true">
            {weekOrders[id].map(i=><span key={i} data-calendar-ink={weekdayInk(i)}>{labels[i]}</span>)}
          </span>
        </button>)}
    </div>
  </div>;
}
