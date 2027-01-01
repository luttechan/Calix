import lisetteFaces from "../assets/orchard-companion-lisette-facesalpha.webp";
import lisetteDrama from "../assets/orchard-companion-lisette-acting.webp";
import {characterSheet,type PlayerForm} from "./library";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { closingCaption, speakerName, type Line } from "./script";
import { chapterCode, chapterTitle, chapterSubtitle } from "./chapters";
import { useOriginalStory } from "../companion/host";

import type { ProjectionAudio } from "./score";
import cloneA from "../assets/orchard-genesis-clone-a.png";
import cloneB from "../assets/orchard-genesis-clone-b.png";
import ganaA from "../assets/orchard-genesis-gana-a.png";
import ganaB from "../assets/orchard-genesis-gana-b.png";
import wave from "../assets/orchard-genesis-wave.png";
import voice from "../assets/orchard-genesis-voices.png";

import { glyphs, spoken } from "../companion/typewriter";
import { expression } from "./performance";
import "./dialogue.css";

export function Portrait({line, speaking, still=false, form}:{line:Line; form?:PlayerForm; speaking:boolean; still?:boolean}) {
  const face=expression(line);
  const who=line.speaker==="클로네"?0:line.speaker==="가나"?1:line.speaker==="나"?2:
    line.speaker==="???"&&line.chapter===1?4:3;
  if(!line.speaker || line.speaker==="섭정" || line.speaker==="직원")return null;
  if(line.speaker==="리제트"){
    return <span aria-hidden className="gn-face portrait lisette" data-mood={face} style={{
      backgroundImage:"url("+(face<9?lisetteFaces:lisetteDrama)+")",
      backgroundPosition:(face%3)*50+"% "+Math.floor((face%9)/3)*50+"%",
    }}/>;
  }
  if (who===0 && line.cue.some(c=>c.motion==="wave")) {
    return <span aria-hidden className="gn-face portrait waving" data-row={who} data-mood="wave" style={{backgroundImage:"url("+wave+")"}}/>;
  }
  if(who < 2) {
    const plate=(who===0?[cloneA,cloneB]:[ganaA,ganaB])[face>=4?1:0];
    return <span aria-hidden className="gn-face portrait" data-row={who} data-mood={face} style={{
      backgroundImage: "url("+plate+")",
      backgroundPosition:(face%2?"100%":"0%")+" "+(face%4>=2?"100%":"0%"),
    }}/>;
  }
  if(who===2 || who===3) {
    if(!form) return null;
    const past=who===3;
    const crying=past ? ["snow","pair","hands","relief"].includes(line.art) || (line.chapter===8&&line.art==="white")
      : line.art==="relief" || line.chapter===10 && line.text.includes("내일이 좀 기다려져");
    return <span aria-hidden className="gn-face portrait traveller" data-row={who} data-model={form}
      data-mood={crying?5:0} style={{
        backgroundImage: "url("+characterSheet(form)+")",
        backgroundPosition: form==="female" ? (crying?"94.5%":"3.6%")+" "+(past?"94%":"6.5%")
          : (crying?"100%":"0%")+" "+(past?"100%":"0%"),
      }}/>;
  }
  return <span className="gn-face" aria-hidden data-row={who} data-talk={!still && speaking || undefined} data-still={still||undefined}
    style={{backgroundImage:"url("+voice+")"}}/>;
}

type Options = {
  form?:PlayerForm;line:Line; name:string; complete:boolean; instant:boolean; paused:boolean;
  volume?: ProjectionAudio; speed:number; onComplete:()=>void;
};
const delay=(char:string, index:number, text:string)=> {
  if(char==="…")return index>0 && text[index-1]==="…"?82:150;
  if(/[,，?!.]/.test(char))return 108;
  if(char===" ")return 15;
  return 31;
};

export function Dialogue({form,line,name,complete,instant,paused,volume,speed,onComplete}:Options) {

  const {text,speaker}=line;
  const cursor=useRef(0);
  const elapsed=useRef(0);
  const [visible,reveal]=useState(0);
  const finish=useRef(onComplete);
  finish.current=onComplete;
  const letters=useMemo(()=>glyphs(text),[text]);
  useLayoutEffect(()=>{
    if(paused || ((complete || instant) && cursor.current<letters.length)) volume?.stopLetters();
    if(paused || complete) return;
    if(instant || !letters.length) {finish.current();return;}
    let id=0, last=performance.now();
    const quiet=line.cue.some(c=>c.motion==="silence") || !spoken(text);
    let ready=quiet || !volume || volume.lettersReady();
    function type(now:number) {
      if(!document.hidden && (ready ||= !volume || volume.lettersReady()))
        elapsed.current+=Math.min(90,Math.max(0,now-last))*speed;
      last=now;
      const before=cursor.current;
      while(cursor.current<letters.length) {
        const i=cursor.current;
        const wait=delay(letters[i],i,text);
        if(elapsed.current<wait) break;
        cursor.current++;elapsed.current-=wait;
      }
      if(cursor.current!==before) {
        if (!quiet) {
          for (let i=before;i<cursor.current;i++) if (spoken(letters[i])) volume?.tick(speaker,i);
        }
        reveal(cursor.current);
      }
      if(cursor.current>=letters.length){finish.current();return;}
      id=requestAnimationFrame(type);
    }
    id=requestAnimationFrame(type);
    return ()=>cancelAnimationFrame(id);
  },[paused,complete,instant,letters,volume,speaker,text,speed,line]);
  const count=complete||instant ? letters.length:visible;
  const words=letters.slice(0,count).join("");
  const gasp=!paused&&!complete&&/[\p{L}\p{N}][^。!!.…]*$/u.test(words);
  const goodbye=!line.route&&line.chapter===13 && line.text==="내일 또 만나자.";
  return <div className="gn-talk" data-speaking={(speaker&&speaker!=="섭정"&&speaker!=="직원"&&(speaker!=="나" || form))?true:undefined} data-identity={speaker} data-close={goodbye||undefined}
      lang="ko" data-long={letters.length>74||undefined}>
    <Portrait form={form} line={line} speaking={gasp} still={paused||instant}/>
    <div className="gn-words">
      {speaker && <strong className="gn-name"><bdi>{speakerName(speaker,name)}</bdi></strong>}
      <p aria-hidden>{words}<span style={{visibility:"hidden"}}>{letters.slice(count).join("")}</span></p>
      <span className="gn-read" role="status" aria-live="polite">{speakerName(speaker,name)} {text}</span>
      {goodbye && closingCaption  && <small lang="ja">{closingCaption}</small>}
    </div>
    {complete && <i className="gn-cursor" aria-hidden/>}
  </div>;
}

export function ChapterCard({chapter}:{chapter:number}) {
  const ganaUnlocked=useOriginalStory();
  return <div className="gn-chapter-card" lang="ko"><small>{chapterCode(chapter)}　 {chapterSubtitle(chapter,ganaUnlocked)}</small><b>{chapterTitle(chapter,ganaUnlocked)}</b></div>;
}
