import { useDayInk } from "./calendarInk";
import { memo, useContext, useId } from "react";
import { AuroraView } from "./AuroraLine";
import { locale, t } from "./i18n";
import { focusRatio, fraction, type weekLoad } from "./deskData";
import { weekdays } from "./dates";

type Load=ReturnType<typeof weekLoad>;

export function DeadlineStrip({load,today,chosen,change}:{
  load:Load;today:string;chosen:string;change:(key:string)=>void;
}) {
  const dateInk=useDayInk(today);
  if(!useContext(AuroraView) || (!load.total && !chosen))return null;
  const format=new Intl.DateTimeFormat(locale(),{month:"numeric",day:"numeric",weekday:"short",timeZone:"UTC"});
  return <div role="group" aria-label={t("오늘부터 7일간 미완료 일정")} className="af-load">
    <button type="button" aria-pressed={!chosen} onClick={()=>change("")} className="af-load-all">{t("전체")}</button>
    {load.week.map(({key,weekDay,day,count})=>{
      const label=format.format(new Date(key))+" / "+t("미완료")+" "+count;
      return <button type="button" aria-pressed={key===chosen} aria-label={label} title={label}
        key={key} disabled={!count && key!==chosen} data-today={key===today||undefined}
        onClick={()=>change(chosen===key?"":key)}>
        <span data-calendar-ink={dateInk(key)}>{key===today?t("오늘"):t(weekdays[weekDay])} <b>{day}</b></span>
        <strong>{count||"–"}</strong>
        <i aria-hidden><i style={{width:100*count/load.peak+"%"}}/></i>
      </button>;
    })}
  </div>;
}

// The text beside each instrument is authoritative. A missing/zero
// denominator gets no tick or dot, not a fictitious minimum score.
export function Arc({value,total}:{value:number|null;total:number}){
  if(!useContext(AuroraView))return null;
  const p=fraction(value,total);
  return <svg className="af-arc" aria-hidden="true" viewBox="0 0 44 44" focusable="false" fill="none">
    <circle cx="22" cy="22" r="16" stroke="var(--af-edge)" strokeWidth="3.25"/>
    {p>0 && <>
      <circle cx="22" cy="22" r="16" stroke="currentColor" strokeWidth="3.25"
        pathLength="1" transform="rotate(-90 22 22)" strokeDasharray="1 1" strokeDashoffset={1-p} strokeLinecap="round" />
      <circle cx="22" cy="6" r="2.6" fill="currentColor" transform={`rotate(${360*p} 22 22)`}/>
    </>}
  </svg>;
}

export function Completion({done,total}:{done:number;total:number}){
  if(!useContext(AuroraView)||!total)return null;
  return <span className="af-complete">
    <Arc value={done} total={total}/>
    <span>{t("완료")}</span><strong>{done} / {total}</strong>
  </span>;
}

const ticks=Array.from({length:61},(_,n)=>"M"+(n*6+6)+" 15v-"+(n%5===0?11:4)).join("");
export function FocusScale({seconds,total}:{seconds:number;total:number}){
  const id="scale"+useId().replace(/[^a-zA-Z0-9_]/g,"");
  if(!useContext(AuroraView))return null;
  const left=focusRatio(seconds,total)*360;
  return <svg viewBox="0 0 372 22" aria-hidden="true" className="af-scale" focusable="false">
    <defs><clipPath id={id}><rect width={left?left+6.8:0} height={22}/></clipPath></defs>
    <g strokeWidth={1.45} strokeLinecap="round" fill="none">
      <path d={ticks} stroke="currentColor" opacity=".29"/>
      <path d={ticks} stroke="var(--accent)" clipPath={"url(#"+id+")"}/>
    </g>
    <circle cx={6+left} cy={11} r={4.15} fill="var(--accent)"/>
  </svg>;
}

const symbols={
  deadlines: [
    "M36 52L49 29L61 40L72 22L89 52ZM71 45L93 39L113 48L105 57H61L54 51Z",
    "M48 29L57 28L59 33M71 22V8L88 13L71 18M37 56L26 58M91 59L111 55M65 54L81 50L70 44M102 25A7 7 0 1 0 102 11A7 7 0 1 0 102 25"
  ],
  checklist: [
    "M43 19L79 12Q85 12 86 17L93 52L51 58Z M84 43L102 19L109 24L91 47L81 52Z",
    "M57 16Q55 9 62 9L69 8Q73 8 74 17L58 20ZM53 31L56 34L62 25M68 29L79 27M55 43L58 46L64 37M70 42L81 40M99 23L106 28"
  ],
  assignments: [
    "M39 25L74 12L102 25L68 40ZM47 31L48 43Q66 56 92 43V30M48 54L87 57L105 49L93 46",
    "M70 26L98 30V43M98 45L96 52H100ZM65 26A5 2 0 1 0 75 26A5 2 0 1 0 65 26M42 47L45 50M58 42L58 37"
  ],
  videos: [
    "M43 25H100V54Q100 57 96 57H47Q43 57 43 54ZM42 25L40 18L92 5L94 12Z",
    "M67 33V49L81 41Z M43 30H99M50 16L56 21M65 12L72 17M80 8L86 14M52 26L55 30M69 26L72 30M86 26L89 30"
  ],
  courses:[
    "M41 55V17H53V55ZM55 55V10H68V55ZM70 19L82 14L96 52L84 56Z M35 57H108",
    "M42 23H52M42 48H52M56 18H68M56 21H68M59 46H64M73 25L84 21M82 50L94 46M102 41V18M102 18Q93 23 102 32Q115 23 102 18M102 36L111 30"
  ],
  grades:[
    "M41 54L51 12L90 20L83 60Z M84 41L99 13L106 17L90 45L81 51Z",
    "M55 21L78 25M53 28L66 31M51 47L58 43L63 46L76 37M71 36L78 36L77 43M96 19L103 23"
  ],
  ledger:[
    "M40 50V22L84 9L87 20H99Q104 20 104 25V51Q104 56 99 56H46Q40 56 40 50Z",
    "M40 22L87 20M104 31H86A7 7 0 0 0 86 45H104M87 38H90M50 29H66"
  ],
  diary:[
    "M70 56Q57 47 36 51V17Q57 14 70 23Q84 13 106 17V51Q83 47 70 56Z",
    "M70 23V56M43 26Q57 25 64 31M43 34L57 35M78 32L94 28 M88 15V36L92 31L96 35V16"
  ],
  attendance:[
    "M45 18H95Q99 18 99 22V52Q99 56 95 56H45Q41 56 41 52V22Q41 18 45 18Z",
    "M41 29H99M54 12V23M85 12V23M62 42L68 48L80 35"
  ],
};
export const EmptyDesk=memo(function EmptyDesk(){
  const page=useContext(AuroraView);
  if(!page||!(page in symbols))return null;
  const [outline,detail]=symbols[page as keyof typeof symbols];
  return <svg viewBox="0 0 140 68" aria-hidden="true" className="af-empty" fill="none" focusable="false">
    <ellipse cx="71" cy="56" rx="56" ry="6" fill="currentColor" opacity=".08" />
    <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={outline} fill="currentColor" fillOpacity=".1" stroke="currentColor"/>
      <path d={detail} stroke="var(--af-ink)" strokeWidth="1.8" pathLength="1"/>
      <path d="M24 28V39M19 33H29M117 18V25M113 21.5H121M112 41H113M32 15H33" stroke="var(--accent)" strokeWidth="1.8"/>
    </g>
  </svg>;
});
