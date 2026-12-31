import { useLayoutEffect,useMemo,useRef,useState } from "react";
import { ARCHIVE_LIMIT_MS, type Drama } from "./script";
import { Artwork } from "./Artwork";
import type { Album,Shot } from "./credits";
import { dayStamp } from "../dateEra";
import { t,semesterName } from "../i18n";
import type { GraduationSnapshot } from "../types";
import "./album.css";

type Props = {
  album:Album; story:Drama; snap:GraduationSnapshot;
  elapsed:number; paused:boolean; saveTime:(ms:number)=>void; next:()=>void;
};

type Slide = {picture:Shot; label?:string; rows?:string[]; seconds:number};

// The character's memory sequence finishes before the shared, dialogue-free roll.
// No demo schedule, exam dates or fake Anki reviews when the record is sparse.
function slides(story:Drama,album:Album,day:string) : Slide[] {
  if(story.cast==="lisette")return story.album.map((label,cell)=>({
    picture:{sheet:"pov-lisette-memories",cell,size:3},label,seconds:cell===8?5:3.4,
  }));
  const series:Slide[]=[];
  const picture=(cell:number)=>({sheet:"pov-gana-study",size:2,cell});
  const terms=Array.from(new Set(album.timetable.map(item=>item.term)));
  if(!album.protected) for(const term of terms){
    const classes=album.timetable.filter(row=>row.term===term);
    const unique=Array.from(new Set(classes.map(row=>row.name)));
    for(let n=0;n<unique.length;n+=6){
      series.push({picture:picture(1),label:term?semesterName(term):t("시간표"),rows:unique.slice(n,n+6),seconds:4.5});
    }
  }
  if(album.exams.length)series.push({picture:picture(3),label:t("시험 일정"),
    rows:album.exams.slice(-6).map(iso=>dayStamp(iso,". ")),seconds:4.5});
  if(album.ankiSessions>0)series.push({picture:picture(0),label:"Anki",
    rows:[t("{0}회",[album.ankiSessions])],seconds:4});
  series.push({picture:picture(2),seconds:3.4});
  series.push({picture:{sheet:"pov-gana-ceremony",size:2,cell:3},label:dayStamp(day,". "),seconds:5.5});
  return series;
}
export function Memories({story,album,snap,paused,elapsed,saveTime,next}:Props) {
  const frames=useMemo(()=>slides(story,album,snap.graduated_on),[story,album,snap.graduated_on]);
  const timeline=useMemo(()=>{
    let time=0;
    return frames.map(frame=>(time+=Math.round(frame.seconds*1000)));
  },[frames]);
  const length=timeline.at(-1)!;
  const factor=Math.max(1,length/ARCHIVE_LIMIT_MS);
  const at=Math.min(length-1,Math.round(elapsed*factor));
  const [index,setIndex]=useState(()=>Math.max(0,timeline.findIndex(end=>end>at)));
  const local=useRef(at);
  const cb=useRef({next,saveTime});
  cb.current={next,saveTime};
  useLayoutEffect(()=>{
    if(paused)return;
    const start=performance.now(), initial=local.current;
    let job=0, current=index;
    function loop(now:number) {
      const ms=Math.round(initial+Math.max(0,now-start));
      local.current=ms;
      cb.current.saveTime(Math.min(ARCHIVE_LIMIT_MS,Math.round(ms/factor)));
      if(ms>=timeline.at(-1)!){cb.current.next();return}
      while(ms>=timeline[current])current++;
      if(current!==index){setIndex(current);return}
      job=requestAnimationFrame(loop);
    }
    job=requestAnimationFrame(loop);
    return ()=>cancelAnimationFrame(job);
  },[paused,index,timeline,factor]);
  const frame=frames[index];
  return <div className="film-memories" key={index} dir="ltr" lang="ko">
    <Artwork picture={frame.picture} label={frame.label}/>
    {story.cast==="gana" && frame.label && <div className="memories-slip">
      <b dir="auto">{frame.label}</b>
      {frame.rows?.map((row,i)=><span dir="auto" key={i}>{row}</span>)}
    </div>}
  </div>;
}
