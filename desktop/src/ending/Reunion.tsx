import { TypedLine, type Typing } from "../companion/TypedLine";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { DialoguePlayer, soundEnabled } from "../companion/dialogueAudio";
import { Artwork } from "./Artwork";
import type { Expression, ReturnView } from "./ganaReturn";
import type { Shot } from "./credits";
import "./cinema.css";

const frame=(name:string,cell=0,size=2):Shot=>({sheet:"pov-gana-"+name,cell,size});
const shots:Record<Exclude<Expression,"voice">|"smile",Shot>={
  found:frame("reflect",1),look:frame("midnight",2),shy:frame("reflect",2),
  moved:frame("midnight",3),wipe:frame("campus",5,3),wish:frame("parting",0,1),
  relief:frame("key",0,1),usual:frame("game",0),smile:frame("reflect",3),
};

type Props={
  view:Extract<ReturnView,{phase:"reunion"|"complete"}>;disabled:boolean;
  writing:Typing["writing"];volume:number;advance:(reply?:number)=>void;quit:()=>void;
};

export default function Reunion({view,disabled,volume,advance,quit,writing}:Props){
  const area=useRef<HTMLDivElement>(null);
  const beat=view.phase==="reunion"?view.beat:undefined;
  const face=beat?.face??"smile";
  const canStep=!disabled&&!!beat?.text;
  const [audio]=useState(()=>new DialoguePlayer());
  useLayoutEffect(()=>()=>audio.close(),[audio]);
  useLayoutEffect(()=>{area.current?.focus({preventScroll:true})},[view.step,view.phase]);
  return <div className="film-body" tabIndex={-1} ref={area}>
    <section className="film-scene reunion" data-face={face} onClick={e=>{
      if(canStep&&e.detail<2&&!(e.target as HTMLElement).closest("button"))advance();
    }}>
      {face!=="voice"&&<div className="film-plates" key={face}>
        <Artwork picture={shots[face]} className="film-in"/>
      </div>}
      {view.phase==="complete"?<div className="reunion-last" aria-live="polite">
        <p>Companion 연결 완료</p>
        {view.together!==undefined&&<p>가나와 함께한 지 {view.together.toLocaleString("ko-KR")}일째입니다.</p>}
        <strong lang="en">TRUE END</strong>
        <button className="btn" type="button" onClick={quit} disabled={disabled}>Calix 종료하기</button>
      </div>:beat?.options?<div className="film-answers">
        <div className="film-buttons" key={view.step} role="group" aria-label="선택지">
          {beat.options.map((option,i)=><button key={i} type="button" disabled={disabled}
            onClick={e=>{e.stopPropagation();advance(i)}}>{option}</button>)}
        </div>
      </div>:<div className="film-speech" data-speaker="gana" data-kind="speech">
        <div className="film-said" data-speech="" key={view.step} aria-live="polite">
          {face!=="voice"&&<div className="film-who"><b>가나</b></div>}
          <p><TypedLine text={beat?.text??""} player={audio} speaker="gana" writing={writing}
            volume={soundEnabled()?volume:0} paused={disabled}/></p>
        </div>
        <button type="button" className="icon-button" disabled={!canStep} aria-label="다음"
          onClick={e=>{e.stopPropagation();if(e.detail<2)advance()}}><ArrowDown size={20}/></button>
      </div>}
    </section>
  </div>
}
