import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, House, Image, X } from "lucide-react";
import { t } from "../i18n";
import { dayStamp } from "../dateEra";
import type { Resident } from "../companion/policy";
import type { GraduationSnapshot } from "../types";
import { Print } from "./CreditRoll";
import { type Album, shot, photoTimes } from "./credits";
import { Artwork } from "./Artwork";
import "./album.css";

const Room=lazy(()=>import("./RoomPrint").then(module=>({default:module.RoomPrint})));
const length=photoTimes.length;
const double=(v:number)=>String(v).padStart(2,"0");

export function Scrapbook({album, cast, snap, exit}:{
  album:Album; cast:Resident; snap:GraduationSnapshot; exit:()=>void
}) {
  const [id, turn]=useState(0);
  const [back, flip]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const sheet=useRef<HTMLDivElement>(null);
  const look=album.looks[id];
  const room=back && !!look;
  const range=Math.max(0,Math.min(id-3,length-7));
  const page=(value:number)=>{
    if(value<0||value>=length||value===id)return;
    flip(false);
    turn(value);
  };
  useLayoutEffect(()=>{
    const d=dialog.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  useLayoutEffect(()=>{
    sheet.current?.focus({preventScroll:true});
  },[id]);
  const stamp=album.dates[id];
  const time=Math.trunc(snap.focus_seconds/60);
  const note=([7,32].includes(id) && album.course) || (id===33 && album.timer&&
    (album.timer==="anki"?"Anki":t(album.timer==="pomodoro"?"뽀모도로":album.timer==="practice"?"실전 모의고사":"자유 집중"))) ||
    ([9,11].includes(id) && album.hour!==null && double(album.hour)+":00") ||
    (id===37 && time && t("누적 집중")+"   "+Math.trunc(time/60)+":"+double(time%60)) ||
    (id===34 && snap.completed_assignments>0 && t("완료한 과제")+"   "+snap.completed_assignments);
  return <dialog ref={dialog} className="graduation-screen film-album" data-actor={cast} aria-label={t("졸업 앨범")}
      onCancel={e=>{e.preventDefault();exit()}}
      onKeyDown={e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const to=({ArrowLeft:id-1,ArrowRight:id+1,Home:0,End:length-1} as Record<string,number>)[e.key];
        if(typeof to==="number"){e.preventDefault();e.stopPropagation();page(to)}
      }}>
    <div className="album-mast">
      <div><strong>{t("졸업 앨범")}</strong><span dir="auto">{snap.nickname}</span></div>
      <b dir="ltr">{double(id+1)}　/　{length}</b>
      <button aria-label={t("닫기")} onClick={exit}><X size={20}/></button>
    </div>
    <div ref={sheet} className="album-lightbox" dir="ltr" tabIndex={-1}>
      <button type="button" disabled={!id} onClick={()=>page(id-1)} aria-label={t("이전")}><ChevronLeft/></button>
      <div className="album-single" key={id} aria-live="polite">
        {room ? <div className="roll-paper"><Suspense fallback={<span/>}><Room look={look}/></Suspense>
          <time dir="auto">{dayStamp(stamp," . ")}</time></div>:
          <Print id={id} album={album} cast={cast}/>}
      </div>
      <button type="button" disabled={id===length-1} onClick={()=>page(id+1)} aria-label={t("다음")}><ChevronRight/></button>
    </div>
    <div className="album-bottom">
      {look && <button className="album-turn" type="button" aria-pressed={back} onClick={()=>flip(v=>!v)}>
        {room?<><Image size={16}/>{t("기념사진")}</>:<><House size={16}/>{t("그날의 소꿉집")}</>}
      </button>}
      {note?<span dir="auto">{note}</span>:null}
    </div>
    <div className="album-strip" dir="ltr">
      {Array.from({length:7},(_,i)=>{
        const photo=range+i;
        const role=(photo===1||photo===2)&&album.looks[photo]?.resident||cast;
        return <button key={photo} className="album-thumb" aria-current={id===photo} type="button"
          aria-label={t("기념사진")+" "+(photo+1)} onClick={()=>page(photo)}>
          <Artwork picture={shot(photo,role==="gana"&&!album.ganaUnlocked ? cast : role,album.gap)}/>
        </button>;
      })}
    </div>
  </dialog>;
}
