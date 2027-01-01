import type { Writing } from "../companion/TypedLine";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Pause, Play, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { useAutoSave, useCalix } from "../App";
import { rpc } from "../bridge";
import { t } from "../i18n";
import type { Graduation } from "../types";
import { type Binding, bookmarkQueue } from "./bookmark";
import { type Album } from "./credits";
import { type Drama, type Playhead, step } from "./script";
import { CreditRoll } from "./CreditRoll";
import { ReviewScene } from "./ReviewScene";
import { Memories } from "./Memories";
import { Scene } from "./Scene";
import { useFoley } from "./foley";
import { useHost } from "../companion/host";
import { saveProgress } from "./ganaReturn";

type Props = {
  story: Drama;
  album: Album;
  binding: Binding;
  ending: Exclude<Graduation,{state:"available"}>;
  start: Playhead;
  exit: (value: Playhead|null)=>void;
  preview:boolean;
};

const message = (e:unknown)=>t(e instanceof Error && e.message||"저장하지 못했습니다.");

export function Theatre({story,album,binding,ending,start,exit,preview}:Props) {
  const {mutate,draft,data,finishGana}=useCalix();
  const firstEnding=binding.resident==="gana"&&!preview&&!data.ganaReturn;
  const [head,paint]=useState(start);
  const [paused,freeze]=useState(false);
  const [auto,run]=useState(false);
  const [busy,wait]=useState(false);
  const [error,warn]=useState("");
  const playhead=useRef(start);
  const elapsed=useRef(start.elapsed);
  const ticket=useRef(false);
  const retryExit=useRef<boolean | undefined>(undefined);
  const pane=useRef<HTMLDialogElement>(null);
  const actions=useRef<HTMLDivElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const lastFocus=useRef<HTMLElement|null>(null);
  const working=useRef(true);
  const beat=useMemo(()=>story.beats.find(b=>b.line===head.line)!,[story,head.line]);
  const {cast}=story, snap=ending.snapshot;
  const roll=beat.type==="roll", archive=beat.type==="archive", review=beat.type==="review";
  const endingCard=beat.type==="end";
  const toBlack=cast==="lisette" && head.line===2147;
  const {prefs, automatic,back}=useHost();
  const {audible, toggle, action, player}=useFoley(cast,head,paused || busy,roll || archive, prefs.publicMode || automatic);
  const writing=useRef<Writing>(null);
  const [instantAt,setInstantAt]=useState<number>();
  const typing={player, writing, paused:paused||busy, instant:preview||instantAt===head.line,
    volume:audible&&!prefs.publicMode&&!automatic?1:0};
  const soundLabel=t(audible?"소리 끄기":"소리 켜기");
  const volumeIcon=audible?<Volume2 size={17}/>:<VolumeX size={17}/>;
  const choice=beat.type==="choice";
  const queue=useMemo(()=>bookmarkQueue(binding,record=>rpc("graduation.bookmark",record),album.head),[binding,album.head]);
  const flush=useMemo(()=>()=>queue.flush(),[queue]);
  const record=useMemo(()=>()=>{
    if(!preview && !ticket.current)queue.mark({...playhead.current,elapsed:elapsed.current});
    return flush();
  },[preview,queue,flush]);
  useAutoSave(record,!preview);
  useLayoutEffect(()=>{
    const node=pane.current!;
    working.current=true;
    node.showModal();
    return ()=>{
      working.current=false;
      node.close();
      void flush().catch(()=>{ /* an expired profile cannot accept this bookmark */ });
    };
  },[flush]);
  useEffect(()=>{
    if(preview)return;
    const previous=draft.current;
    const save=async()=>{ await record();await previous?.() };
    draft.current=save;
    return ()=>{if(draft.current===save)draft.current=previous};
  },[draft,preview,record]);
  const problem=(e:unknown)=>{
    if(working.current){warn(message(e));freeze(true)}
  };
  const mark=(value:Playhead)=>{
    if(!preview)queue.mark(value);
    elapsed.current=value.elapsed;
    playhead.current=value;
    paint(value);
  };
  const stamp=(ms:number)=>{elapsed.current=ms};
  useEffect(()=>{
    // Commit a choice before moving far into its branch. Bursts of clicks share one write.
    if(preview||paused)return;
    if(!queue.dirty() && !ticket.current)queue.mark({...head,elapsed:elapsed.current});
    const timer=window.setTimeout(()=>void record().catch(problem),250);
    const check=(roll||archive) ? window.setInterval(()=>{void record().catch(problem)},4000) : undefined;
    return ()=>{window.clearTimeout(timer);window.clearInterval(check)};
  },[head,record,roll,archive,preview,queue,paused]);
  useEffect(()=>{
    const hidden=()=>{
      if(!document.hidden || paused || ticket.current)return;
      freeze(true);
      if(!preview)void record().catch(problem);
    };
    document.addEventListener("visibilitychange",hidden);
    return ()=>document.removeEventListener("visibilitychange",hidden);
  },[record,preview,paused]);
  const pause=()=>{
    if(ticket.current)return;
    freeze(true);
    if(!preview)void record().catch(problem);
  };
  const play=()=>{
    if(ticket.current)return;
    if(!error){freeze(false);return}
    if(retryExit.current!==undefined){void leave(retryExit.current);return}
    ticket.current=true;
    wait(true);
    void flush().then(()=>{warn("");freeze(false)},problem).finally(()=>{ticket.current=false;wait(false)});
  };
  const leave=async (complete=false)=>{
    if(ticket.current)return;
    if(preview){exit(null);return}
    ticket.current=true;
    wait(true);
    try{
      const saved={...playhead.current,elapsed:elapsed.current};
      queue.mark(saved);
      await flush();
      if(complete && head.answers.length===story.questions) {
        if(firstEnding){
          const next=await saveProgress(binding.context,binding.day,"finish");
          queue.discard();
          back();
          finishGana(binding.context,next);
          return;
        }
        if(ending.state!=="completed"){
          await mutate("graduation.progress",{context:binding.context,scene:6,complete:true},{quiet:true,inlineError:true});
        }
        queue.mark(null);
        await flush();
        exit(null);
      } else exit(saved);
    }catch(reason){retryExit.current=complete;problem(reason)}
    finally{ticket.current=false;wait(false)}
  };
  const discard=()=>{
    if(ticket.current)return;
    ticket.current=true;
    exit(queue.discard());
  };
  const move=(delta:1|-1,reply?:number)=>{
    if(ticket.current)return;
    if(preview){exit(null);return}
    if(delta===1 && reply===undefined && writing.current?.finish())return;
    if(delta===1 && endingCard){void leave(true);return}
    const current=playhead.current;
    const next=step(current,story.beats,delta,reply);
    if(next===current)return;
    if(delta<0)run(false);
    setInstantAt(delta<0?next.line:undefined);
    mark(next);
    freeze(false);
  };
  const advance=()=>move(1);
  const controls=useRef({pause,play,move,advance,leave});
  controls.current={pause,play,move,advance,leave};
  useEffect(()=>{
    if(!firstEnding||!endingCard||busy||paused||error)return;
    const done=window.setTimeout(()=>void controls.current.leave(true),1800);
    return ()=>window.clearTimeout(done);
  },[firstEnding,endingCard,paused,busy,error]);

  useLayoutEffect(()=>{
    if(paused) {
      lastFocus.current=document.activeElement as HTMLElement;
      actions.current?.querySelector("button")?.focus({preventScroll:true});
    } else {
      if(lastFocus.current?.isConnected && lastFocus.current.closest(".film-body"))
        lastFocus.current.focus({preventScroll:true});
      else pane.current?.querySelector<HTMLElement>(".gana-review,.film-body")?.focus({preventScroll:true});
      lastFocus.current=null;
    }
  },[paused]);
  useLayoutEffect(()=>{
    if(paused||review)return;
    const node=panel.current;
    if(!node)return;
    node.focus({preventScroll:true});
    node.querySelectorAll("[data-speech]").forEach(e=>{e.scrollTop=0});
  },[head.line,review,paused]);
  useEffect(()=>{
    if(paused||(!auto&&!toBlack)||choice||review||roll||archive||endingCard)return;
    const duration=toBlack?1400:beat.type==="card"?2100:Math.max(2100,1500+125*Array.from(beat.text).length);
    const timer=window.setTimeout(()=>{writing.current?.finish();controls.current.advance()},duration);
    return ()=>window.clearTimeout(timer);
  },[auto,paused,choice,roll,archive,review,beat,endingCard,toBlack]);
  useEffect(()=>{
    if(review&&!paused)return;
    const onKey=(ev:KeyboardEvent)=>{
      if(ev.defaultPrevented||ev.isComposing||ev.ctrlKey||ev.metaKey||ev.altKey)return;
      const {key}=ev;
      if(key==="Tab" || ![" ","Enter","ArrowLeft","ArrowRight","Escape","1","2","3","a","A"].includes(key))return;
      if((key==="Enter"||key===" ") && ev.target instanceof Element && ev.target.closest("button"))return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if(ev.repeat||ticket.current)return;
      const actions=controls.current;
      if(key==="Escape"){paused?actions.play():actions.pause();return}
      if(paused)return;
      if(key==="a"||key==="A"){if(!archive&&!roll)run(value=>!value);return}
      if(roll){if(key===" "||key==="Enter")actions.pause();return}
      if(key==="ArrowLeft"){actions.move(-1);return}
      if(choice) {
        if(/^[1-3]$/.test(key))actions.move(1,Number(key)-1);
      }else if(key===" "||key==="Enter"||key==="ArrowRight")actions.advance();
    };
    window.addEventListener("keydown",onKey,true);
    return ()=>window.removeEventListener("keydown",onKey,true);
  },[paused,review,choice,archive,roll]);
  const atStart=head.line===story.beats[0].line;
  const blackout=cast==="lisette"&&head.line>=2119&&!endingCard;
  return <dialog ref={pane} className="graduation-screen" aria-label={story.title}
    onCancel={ev=>{ev.preventDefault();paused?play():pause()}} data-actor={cast}
    data-scene={beat.type} data-line={head.line}>
    <div ref={panel} className="film-body" tabIndex={-1} inert={paused||busy}
      onClick={ev=>{
        if((ev.target as Element).closest("button")||paused||busy||choice||review)return;
        if(roll)pause();else advance();
      }}>
      {roll ? <CreditRoll {...{cast,album,snap,paused,audible}} elapsed={head.elapsed} saveTime={stamp} next={advance}/>
       : archive ? <Memories {...{story,album,snap,paused}} elapsed={head.elapsed} saveTime={stamp} next={advance}/>
       : review ? <ReviewScene typing={typing} story={story.review!} head={head} update={mark} finish={advance}
          {...{auto,paused,action}} onPause={pause}/>
       : toBlack ? null : <Scene {...{story,beat,head,paused,blackout,typing}} next={advance} reply={v=>move(1,v)} />}
      {!roll && !review && !blackout &&
        <nav className="film-nav" aria-label={t("재생 제어")}>
          <button type="button" disabled={atStart} aria-label={t("이전")} title={t("이전")} onClick={()=>move(-1)}>
            <ArrowLeft size={17}/>
          </button>
          {!archive && !endingCard && <button type="button" aria-pressed={auto} aria-keyshortcuts="A"
            title={t("자동 재생")+" (A)"} onClick={()=>run(value=>!value)}>{t("자동 재생")}</button>}
          {!endingCard && <button type="button" title={soundLabel} aria-label={soundLabel} onClick={toggle}>
            {volumeIcon}
          </button>}
          <button type="button" aria-label={t("일시정지")} title={t("일시정지")+" (Esc)"} onClick={pause}><Pause size={17}/></button>
        </nav>}
    </div>
    {paused&&<div className="film-shade">
      <div ref={actions} role="dialog" aria-modal="true" aria-label={t("일시정지")} className="film-pause">
        <small>{t("일시정지")}</small>
        <h2 lang="ko">{story.title}</h2>
        {error&&<p role="alert">{error}</p>}
        <button type="button" disabled={busy} onClick={play}>
          <Play size={16}/>{t(error?"다시 시도":"계속")}<kbd>Esc</kbd>
        </button>
        {!error && !endingCard && <button type="button" onClick={toggle}>
          {volumeIcon}{soundLabel}
        </button>}
        {!error && !preview && !endingCard && <>
          {!roll && !archive && <button type="button" onClick={()=>run(v=>!v)} aria-pressed={auto}>
            <ChevronRight size={16}/>{t("자동 재생")}{auto&&<Check size={16}/>}
          </button>}
          {(roll||archive||review)&&<button type="button" onClick={()=>move(-1)}>
            <ArrowLeft size={16}/>{t("이전")}
          </button>}
          {(roll||archive)&&<button type="button" onClick={advance}>
            <SkipForward size={16}/>{t(roll?"후일담":"엔딩 크레딧")}
          </button>}
        </>}
        {error && <button type="button" disabled={busy} onClick={discard}><X size={16}/>{t("저장하지 않고 닫기")}</button>}
        <button type="button" disabled={busy} onClick={()=>void leave()}>
          <X size={16}/>{t(preview?"닫기":"저장 후 나가기")}
        </button>
      </div>
    </div>}
  </dialog>;
}
