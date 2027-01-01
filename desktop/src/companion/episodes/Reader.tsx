import { TypedLine, type Writing } from "../TypedLine";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, EyeOff, History, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { DialoguePlayer, rememberSound, soundEnabled } from "../dialogueAudio";
import { advance, catalog, pathFor, previous, type Beat, type Bookmark, type Script } from "./book";
import { effect, prompt, scene } from "./scenes";
import { picture } from "./artwork";
import { Plates } from "./Plates";
import { Insert } from "./Inserts";

function Log({path,at,go,close}:{path:Beat[];at:Bookmark;go:(line:number)=>void;close:()=>void}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(list.current){
      list.current.scrollTop=list.current.scrollHeight;
      list.current.focus({preventScroll:true});
    }
  },[]);
  return <section className="ep-log" role="region" aria-label="대화 기록">
    <div className="ep-head"><History/><h3>대화 기록</h3><button type="button" aria-label="기록 닫기" onClick={close}><X/></button></div>
    <div tabIndex={0} ref={list}>
      {path.map(beat=><button type="button" key={beat.line} data-kind={beat.kind}
        onClick={()=>go(beat.line)}>
        <small>{beat.kind==="choice"?"내 선택":beat.speaker || (beat.kind==="insert"?"화면":"")}</small>
        <span>{beat.kind==="choice" ? beat.options?.[at.picks[beat.question!]] : beat.text}</span><ChevronLeft/>
      </button>)}
    </div>
  </section>;
}

export function Reader({book,at,unlocked,update,leave,unsaved}:{
  book:Script;at:Bookmark;unlocked:boolean;update:(mark:Bookmark)=>void;leave:()=>void;unsaved:boolean;
}) {
  const {route}=book;
  const path = useMemo(()=>pathFor(book,at.picks),[book,at.picks]);
  const pos=path.findIndex(v=>v.line===at.line);
  const step = path[pos];
  const {date,time,art} = scene(route,step.line);
  const [log,setLog] = useState(false);
  const [clean,setClean] = useState(false);
  const [automatic,auto] = useState(false);
  const [sound,enable] = useState(soundEnabled);
  const [audio] = useState(()=>new DialoguePlayer());
  const writing = useRef<Writing>(null);
  const [instantAt,setInstantAt] = useState<number>();
  const root = useRef<HTMLDivElement>(null);
  const end = step.kind==="end";
  const choice = step.kind==="choice";
  const pause = choice || end || prompt(route,step.line);
  const prior = path[pos-1];
  const focus = ()=>root.current?.focus({preventScroll:true});
  const next=(pick?:number,interactive=false)=>{
    if(!interactive && !choice && writing.current?.finish())return;
    setInstantAt(undefined);
    const mark=advance(book,path,at,pick);
    if(mark!==at) { update(mark); focus(); }
  };
  const back=(line?:number)=>{
    const mark = previous(path,at,line);
    auto(false);
    setLog(false);
    if(mark!==at){setInstantAt(mark.line);update(mark);}
    focus();
  };
  const clear=()=>{setClean(false);setLog(false);focus();};
  useLayoutEffect(()=>{
    focus();
    const stop=()=>{ if(document.hidden){ auto(false); audio.silence(); } };
    document.addEventListener("visibilitychange",stop);
    return ()=>{document.removeEventListener("visibilitychange",stop);audio.close();};
  },[audio]);
  const previousStep=useRef<number | undefined>(undefined);
  useLayoutEffect(()=>{
    const before=previousStep.current;
    previousStep.current=step.line;
    if(pause)auto(false);
    if(!sound || before!==undefined && step.line<before)audio.silence();
    else if(before!==step.line)audio.next(effect(route,step.line));
  },[audio,sound,route,step.line,pause]);
  const upcoming = useMemo(()=>{
    // Only preload the next different frame along this player's path.
    for(let i=pos+1;i<path.length;i++){
      if(path[i].kind==="choice")break;
      const up=scene(route,path[i].line).art;
      if(up===art)continue;
      return picture(up);
    }
  },[art,route,pos,path]);
  useEffect(()=>{
    if (upcoming) { const img=new Image(); img.src=upcoming; }
  },[upcoming]);
  useEffect(()=>{
    if(!automatic||pause||log||clean)return;
    const id=window.setTimeout(()=>{
      if(!document.hidden){
        setInstantAt(undefined);
        update(advance(book,path,at));
      }
    },Math.max(1500,900+step.text.length*82));
    return ()=>window.clearTimeout(id);
  },[automatic,pause,log,clean,step,path,at,update,book]);
  const key=(e:KeyboardEvent<HTMLDivElement>)=>{
    if(e.defaultPrevented||e.nativeEvent.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==="Escape") {
      e.preventDefault();
      e.stopPropagation();
      if(!e.repeat) {if(log||clean)clear(); else leave();}
      return;
    }
    if(log)return;
    if(!["Enter"," ","ArrowRight","ArrowLeft","Backspace","1","2","3"].includes(e.key))return;
    if((e.key===" " || e.key==="Enter") && (e.target as HTMLElement).closest("button")) {
      if(e.repeat)e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if(e.repeat)return;
    if(clean){clear();return;}
    if(e.key==="ArrowLeft" || e.key==="Backspace")back();
    else if(choice) { if(/^[123]$/.test(e.key))next(Number(e.key)-1); }
    else if(!/^[123]$/.test(e.key)) { if(end)leave();else next(); }
  };
  const hideUI=()=>{auto(false);setInstantAt(step.line);setClean(true);focus();};
  const transcript=()=>{auto(false);setLog(true);audio.silence();};
  const say=choice ? prior : step;
  const toast=step.kind==="insert";
  return <div className="ep-reading" tabIndex={-1} ref={root} data-line={step.line}
    data-kind={step.kind} onKeyDown={key}>
    <Plates art={clean && route==="gana" && step.line>=76 && step.line<114 ? "g-letter" : art} line={step.line}/>
    {clean ? <button type="button" className="ep-restore" aria-label="대화 표시" onClick={clear}/> :
      <div className="ep-hud" inert={log}>
        <div className="ep-top">
          <button type="button" className="ep-back" aria-label="회차 목록" onClick={leave}><ArrowLeft/>EP.01 <span>{catalog[route].title}</span></button>
          <div className="ep-tools">
            {time&&<time>{date}　{time}</time>}
            <button type="button" title="대화 기록" aria-label="대화 기록" onClick={transcript} disabled={pos===0}><History/></button>
            <button type="button" title="효과음" aria-label="효과음" aria-pressed={sound}
              onClick={()=>{rememberSound(!sound);enable(!sound);}}>{sound?<Volume2/>:<VolumeX/>}</button>
            {!end&&<>
              <button type="button" title="화면만 보기" aria-label="화면만 보기" onClick={hideUI}><EyeOff/></button>
              <button type="button" title="자동 진행" aria-label="자동 진행" aria-pressed={automatic} disabled={pause}
                onClick={()=>{auto(!automatic);focus();}}>{automatic?<Pause/>:<Play/>}<span>자동</span></button>
            </>}
          </div>
        </div>
        {unsaved && <button type="button" className="ep-retry" onClick={()=>update(at)}>저장 다시 시도</button>}
        {end?<div className="ep-finale">
          <small>EP.01 END</small><h2>{catalog[route].title}</h2>
          <button type="button" className="ep-highlight" onClick={leave}>회차 목록<ChevronRight/></button>
        </div>:<>
          {!choice&&<button type="button" className="ep-hit" onClick={()=>next()} aria-label="다음 대사" tabIndex={-1}/>}
          <div className="ep-action">
            <Insert route={route} step={step} next={()=>next(undefined,true)} back={()=>back()} unlocked={unlocked}/>
            {choice&&<div className="ep-answers" role="group" aria-label="대답 선택">
              {step.options!.map((label,i)=><button type="button" key={label} onClick={()=>next(i)}>
                <b>{i+1}</b>{label}<ChevronRight/>
              </button>)}
            </div>}
          </div>
          <div className="ep-bottom">
            <button type="button" className="ep-prev" onClick={()=>back()} aria-label="이전 대사" disabled={!pos}><ChevronLeft/></button>
            {!toast && <div className="ep-words" data-mine={say.speaker==="나"} aria-live="polite" aria-atomic="true">
              {say.speaker&&<strong>{say.speaker}</strong>}<p key={say.line}>
                <TypedLine text={say.text} speaker={say.speaker??""} player={audio} writing={writing}
                  instant={choice || instantAt===step.line || say.kind==="caption"} paused={log} volume={sound?1:0}/>
              </p>
            </div>}
            {!choice && <button type="button" className="ep-next" onClick={()=>next()} aria-label="다음"><ChevronRight/></button>}
          </div>
          <progress value={step.line} max={book.last} aria-label="진행도"/>
        </>}
      </div>}
    {log && <Log path={path.slice(0,pos)} at={at} go={back} close={clear}/>}
  </div>;
}
