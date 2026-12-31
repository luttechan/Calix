import { dayStamp } from "../dateEra";
import type { PlayerForm } from "./library";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Line } from "./script";
import { t } from "../i18n";
import { SpacePicture, destinationName, type Destination } from "../AssistantSpaceMap";
import { useLanguage } from "../i18n";
import { Check, Ticket } from "lucide-react";

export type Passport = {
  route?:"original"|"lisette"; context:string; player:string; form?:PlayerForm|null; departure?:string | null; firstUse?:string|null; today:string;
  position?:{chapter:number;line:number} | null; days?:{day:string;seconds:number}[];
};
const dateText=(s:string) => dayStamp(s, ". ");
const stamp=(s:string) => Date.parse(s+"T00:00:00Z");
function realDay(s?:string | null) {
  return s && Number.isFinite(stamp(s)) ? s : undefined;
}
export function memoryCalendar(data:Passport) {
  const birth=realDay(data.firstUse);
  const today=realDay(data.today)!;
  const days=(data.days??[]).filter(d=>realDay(d.day)&&d.day<=today&&d.seconds>0);
  const first=birth&&birth<=today ? birth : days[0]?.day||today;
  const start=stamp(first);
  const span=Math.max(0, Math.round((stamp(today)-start)/86400000));
  const daysByName=new Map(days.map(r=>[r.day,r.seconds]));
  // Real diary contents never appear. Empty dates don't get placeholder minutes.
  function calendar(p:number) {
    const offset=Math.round(Math.min(1,Math.max(0,(p-.19)/.63))*span);
    const day=new Date(start+offset*86400000).toISOString().slice(0,10);
    const selected=Math.floor(Math.min(1,Math.max(0,(p-.06)/.84))*Math.max(0,days.length-1));
    return {day,time:daysByName.get(day),visible:days.slice(Math.max(0,selected-3),selected+4)};
  }
  return calendar;
}
function timeText(n:number) {
  const hours=Math.floor(n/3600), mins=Math.floor((n%3600)/60);
  return [hours,mins,n%60].map(k=>String(k).padStart(2,"0")).join("∶");
}
function Days({data,fraction}:{data:Passport;fraction:number}) {
  const calendar=useMemo(()=>memoryCalendar(data),[data]);
  const {day,time,visible}=calendar(fraction);
  return <div className="gn-chronicle">
    <div className="gn-day-list" aria-hidden>{visible.map(r=><div key={r.day}><span>{dateText(r.day)}</span><span>{timeText(r.seconds)}</span></div>)}</div>
    <small>創世</small>
    <h1>GENESIS</h1>
    <strong>{dateText(day)}</strong>
    <span>{time ? timeText(time):""}</span>
  </div>;
}
export function Choice({options,elapsed,paused,onReach}:{options:string[];elapsed:number;paused:boolean;onReach:()=>void}) {
  const available=elapsed>=3200;
  const button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(available && !paused) button.current?.focus({preventScroll:true});
  },[available,paused]);
  return <div className="gn-choice" lang="ko">
    {available ? <button type="button" ref={button} data-reach onClick={onReach}>
      <Ticket size={22} aria-hidden/>{options[2]}</button>
      : <div className="gn-mirage" aria-hidden style={{opacity:Math.min(1,Math.max(0,(3100-elapsed)/1100))}}>
        {options.slice(0,2).map(s=><span key={s}>{s}</span>)}
      </div>}
  </div>;
}

export function Ports({places,selection,onChange,confirm}:{places:Destination[];selection:string[];onChange:(places:string[])=>void;confirm:()=>void}){
  const lang=useLanguage();
  return <section className="gn-ports">
    <header><Ticket size={24}/><h2>{t("기억에 남은 기항지")}</h2><strong>{selection.length} / 3</strong></header>
    <div>{places.map(place=>{
      const n=selection.indexOf(place.id);
      return <button type="button" key={place.id} aria-pressed={n>=0}
        disabled={n<0&&selection.length===3}
        onClick={()=>onChange(n<0?[...selection,place.id]:selection.filter(id=>id!==place.id))}>
        <SpacePicture item={place}/><span>{destinationName(place,lang)}</span>
        {n>=0 && <b>{n+1}</b>}
      </button>;
    })}</div>
    <footer><button type="button" disabled={selection.length!==3} onClick={confirm}><Check size={16}/>{t("항로 확정")}</button></footer>
  </section>;
}

const titles = [
  ["제작", "Lutein Studio"],
  ["기획", "Lutté"],
  ["총감독", "Lutein Studio"],
  ["총감수", "Lutté (오진영)"],
  ["품질 검수", "채예린"],
  ["Calix Vesper", "황준우    김민재"],
  ["칩튠 편곡", "Calix Project"],
  ["월광 1악장", "L. van Beethoven"],
  ["후원", "Harrison Noh"],
];
export function Cut({line,data,elapsed}:{line:Line;data:Passport;elapsed:number}) {
  const fraction=line.duration ? Math.min(1,elapsed/line.duration) : 1;
  switch (line.card) {
    case "opening": return <div className="gn-title intro">
      <small>最終章</small><b>창세</b><span>{line.text}</span>
      {line.caption&&<em lang="ja">{line.caption}</em>}
    </div>;
    case "ident": return <div className="gn-title opponent">
      <small>FINAL BATTLE</small><span>舊世界의 군주</span>
      <b><bdi>{data.player||"나"}</bdi></b>
      <em>{line.text || [realDay(data.firstUse),realDay(data.departure)].filter((s):s is string=>!!s).map(dateText).join("  —  ")}</em>
      <i className="gn-cursor" aria-hidden/>
    </div>;
    case "dispatch": return <section className="gn-transmission" lang="ko">
      {line.text.split("\n").map((row,i)=><div key={i} data-digit={/^00:/.test(row)||undefined}>{row}</div>)}
      <i className="gn-cursor" aria-hidden/>
    </section>;
    case "subtitle": return <div className="gn-title date-card" lang="ko">
      <small>{line.caption}</small>{line.text&&<strong>{line.text}</strong>}
    </div>;
    case "genesis": return <div className="gn-title intro"><b>創世</b><small>GENESIS</small></div>;
    case "fin": return <div className="gn-title credits"><b>CALIX</b><small>LISETTE ROCHER ROUTE</small><small>― FIN ―</small></div>;
    case "still": {
      const start=Number(line.caption)*2;
      return <div className="gn-credit-photo" key={line.caption}>
        {titles.slice(start,start+2).map(([role,who])=><div key={role}><small>{role}</small><strong>{who}</strong></div>)}
      </div>;
    }
    case "true-end":return <div className="gn-title true-end">
      <small>LISETTE ROCHER</small><strong>TRUE END</strong>
      <span lang="ko">{line.text}</span><em lang="ja">{line.caption}</em><i className="gn-cursor" aria-hidden/>
    </div>;
    case "roll": return <Days data={data} fraction={fraction}/>;
    case "credits": {
      const part=Math.min(3, Math.floor(fraction*4));
      return <div className="gn-title credits" key={part} lang="ko">
        {part===0 ? <><b>CALIX</b><small>― FIN ―</small></> :
          titles.slice((part-1)*3,part*3).map(([role,name])=><div key={role}><small>{role}</small><strong>{name}</strong></div>)}
      </div>;
    }
    default: return null;
  }
}
