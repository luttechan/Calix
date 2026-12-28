import { Casting } from "./Casting";
import type { PlayerForm } from "./library";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, AudioLines, Check, ChevronRight, ChevronsRight, History, Pause, Play, RotateCcw, Settings2, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { rpc } from "../bridge";
import { t } from "../i18n";
import { usePerformanceMode } from "../performanceMode";
import type { Destination } from "../AssistantSpaceMap";
import type { FinalRoute, RouteFinish } from "../RouteCinematic";
import { OmniumAchievement } from "../RouteReunion";
import { Dialogue } from "./Dialogue";
import { Choice, Cut, Ports, type Passport } from "./Cards";
import { book, speakerName, type Line } from "./script";
import { lisetteBook } from "./lisette";
import { Backdrop } from "./Backdrop";
import { chapterCode, chapterTitle } from "./chapters";
import { scriptForCast, readAs, resumeIndex } from "./cast";
import { useOriginalStory } from "../companion/host";
import { Bookmark, useProjectionAudio, useClock, useControls, useVisible } from "./controller";
import { relay, type SceneVisit } from "./arrival";
import "./projection.css";

export type Visit = {
  stage:number;
  close:()=>void;
  audio?:AudioContext;
} & ({
  after?:never; route:FinalRoute; finish:RouteFinish; destinations:Destination[]; startChapter?:number;
}|{
  after:SceneVisit; route?:never; finish?:never; destinations?:never; startChapter?:never;
  pass:()=>void;
});

function useStill() {
  const performance=usePerformanceMode();
  const reduced=useMemo(()=>matchMedia("(prefers-reduced-motion: reduce)"),[]);
  const [motion,set]=useState(reduced.matches);
  useEffect(()=>{
    const update=()=>set(reduced.matches);
    reduced.addEventListener("change",update);
    return ()=>reduced.removeEventListener("change",update);
  },[reduced]);
  return motion || performance !== "standard" || document.documentElement.hasAttribute("data-reduce-motion");
}

type Panel="cast"|"story"|"pause"|"resume"|"log"|"controls"|"skip"|"ports"|"failed"|"complete"|"retrySave";
function BarButton({name,children,press,on,disabled}:{name:string;children:ReactNode;press:()=>void;on?:boolean;disabled?:boolean}){
  return <button type="button" aria-label={t(name)} title={t(name)} aria-pressed={on} onClick={press} disabled={disabled}>{children}</button>;
}

function Log({lines,range,player,seek}:{lines:Line[];range:number;player:string;seek:(n:number)=>void}){
  const list=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const node=list.current;if(node)node.scrollTop=node.scrollHeight},[]);
  return <div className="gn-pages" ref={list}>{lines.slice(0,range+1).map((l,i)=>
    l.card && l.card!=="dispatch"?null:<button key={i} type="button" lang="ko" onClick={()=>seek(i)}>
      <span>{speakerName(l.speaker,player) || chapterCode(l.chapter)}</span>
      <span>{l.text}</span><ChevronRight size={15} aria-hidden/>
    </button>)}</div>;
}

function Reader({visit,data,outside}:{visit:Visit;data:Passport;outside:boolean}){
  const {stage,after,close,audio}=visit;
  const replay=useRef(!after&&stage<visit.route.done).current;
  const ganaUnlocked=data.route!=="lisette";
  const source=scriptForCast(stage,ganaUnlocked,after?.scene);
  const script=useMemo(()=>readAs(source,data.player),[source,data.player]);
  const jump=!after&&replay&&visit.startChapter;
  const resumeAt=after ? -1 : resumeIndex(script,data.position);
  const from=jump?Math.max(0,script.findIndex(l=>l.chapter===jump)):0;
  const ask=resumeAt>from&&(!jump||script[resumeAt].chapter===jump);
  const choosePorts=!after&&!replay&&stage===6;
  const [index,setIndex]=useState(from);
  const [stops,places]=useState<string[]>(visit.route?.stops.slice(0,3)??[]);
  const [form,setForm]=useState<PlayerForm|undefined>(data.form??undefined);
  const welcome=choosePorts?"ports":ask?"resume":"story";
  const [panel,setPanel]=useState<Panel>(!form&&!after?"cast":welcome);
  const [full,setFull]=useState(false);
  const [auto,setAuto]=useState(false);
  const [clean,setClean]=useState(false);
  const [busy,setBusy]=useState(false);
  const [storeError,setStoreError]=useState(false);
  const [hasStarted,started]=useState(panel==="story");
  const lastAction=useRef<"skip"|"end"|"exit">("end");
  const awarded=useRef(false);
  const saving=useRef(false);
  const bookmark=useMemo(()=>new Bookmark(stage,data),[stage,data]);
  const still=useStill();
  const {controls,update}=useControls();
  const line=script[index];
  const previous=script[index-1];
  const intermission=panel!=="story";
  const paused=outside||intermission||busy||clean;
  const roll=hasStarted&&panel!=="complete";
  const {bus,silent}=useProjectionAudio(audio,roll?line:undefined,
    controls.muted ? 0:controls.volume,paused);
  const anchor=useRef<HTMLDivElement>(null);
  const restore=useRef<HTMLDivElement>(null);
  const open=useRef(true);

  const latest=useRef<Line | undefined>(undefined);
  useLayoutEffect(()=>{
    if (!after && roll && !awarded.current && !saving.current) latest.current=line;
  },[after,roll,line]);
  useLayoutEffect(()=>{
    return ()=>{
      if(latest.current && !awarded.current && !saving.current)
        void bookmark.save(latest.current).catch(()=>{});
    };
  },[bookmark]);
  useEffect(()=>{
    open.current=true;
    return ()=>{open.current=false;bookmark.stop()};
  },[bookmark]);
  useEffect(()=>{
    if(after||!roll||awarded.current||saving.current)return;
    let watching=true;
    if(outside) void bookmark.save(line).catch(()=>{if(watching)setStoreError(true)});
    else bookmark.defer(line,success=>{if(watching)setStoreError(!success)});
    return ()=>{watching=false;bookmark.stop()};
  },[line,after,bookmark,roll,outside]);
  useLayoutEffect(()=>{
    if(intermission) {
      const panelNode=restore.current;
      (panelNode?.querySelector<HTMLElement>("[data-primary]:not(:disabled)") || panelNode)?.focus({preventScroll:true});
    }else if(!busy && panel==="story")anchor.current?.focus({preventScroll:true});
  },[panel,line,busy,intermission]);
  function seek(i:number,instant=false) {
    if(saving.current||awarded.current||i<0||i>=script.length)return;
    started(true);
    setClean(false);setPanel("story");setFull(instant);setIndex(i);
  }
  function handOver(){
    if(!open.current)return;
    close();
    if(stage===7&&!after) window.dispatchEvent(new CustomEvent(relay,{detail:{context:data.context,encore:replay}}));
  }
  async function leave(action:"skip"|"end"|"exit"){
    if(saving.current)return;
    const closing=action==="exit";
    if(panel==="complete") {handOver();return;}
    if(closing&&(!hasStarted||after||awarded.current)){close();return;}
    saving.current=true;setBusy(true);bookmark.stop();lastAction.current=action;
    try {
      if(closing) {
        await bookmark.save(line);
        if(open.current) close();
      } else if(after){
        if(!after.encore) {
          await rpc("focus.genesis."+after.scene,{stage,context:data.context,route:data.route});
        }
        if(open.current) visit.pass();
      } else {
        if(!replay && !awarded.current){
          await visit.finish(stage,choosePorts?stops:undefined);
          awarded.current=true;
        }
        latest.current=undefined;
        await bookmark.clear();
        if(!open.current)return;
        if(!replay&&stage===7) setPanel("complete");
        else handOver();
      }
    } catch {
      if(open.current) setPanel(closing?"retrySave":"failed");
    } finally {
      saving.current=false;if(open.current)setBusy(false);
    }
  }
  function next() {
    if(index+1<script.length) seek(index+1);
    else void leave("end");
  }
  function advance() {
    if(clean){setClean(false);return;}
    if(paused||line.card==="reach")return;
    if(!line.card&&!full){setFull(true);return;}
    next();
  }
  function back(){
    if(index>0&&!busy) {
      let i=index-1;
      while(i>0 && script[i].card && script[i].card!=="ident") i--;
      seek(i,true);
    }
  }
  const elapsed=useClock(line,paused,full,auto,next);
  const nextScene=script.slice(index+1).find(l=>l.art!==line.art)?.art;
  const reading=!line.card;
  const dark=line.card==="blackout"||line.card==="relay";
  function cancel(){
    if(busy)return;
    if(clean){setClean(false);return;}
    if(panel==="complete"){handOver();return;}
    if(panel==="cast" && form){setPanel("controls");return;}
    if(panel==="story") {setPanel("pause");return;}
    if(panel==="pause"||panel==="skip"||panel==="log"||panel==="controls")setPanel("story");
    else if(panel==="failed"||panel==="retrySave") close();
    else void leave("exit");
  }
  function mute(){ update({muted:!controls.muted}) }
  function keyboard(e:KeyboardEvent<HTMLDivElement>){
    if(e.nativeEvent.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();if(!e.repeat)cancel();return;}
    if(intermission||busy)return;
    const k=e.key.toLowerCase();
    if(e.target instanceof HTMLElement && e.target.closest("button,input") && (k==="enter"||k===" "))return;
    if(![" ","enter","z","m","p","a","h","arrowleft","arrowright","backspace"].includes(k))return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    if(clean){setClean(false);return;}
    if(k==="m") mute();
    else if(k==="p")setPanel("pause");
    else if(k==="a")setAuto(x=>!x);
    else if(k==="h" && reading)setClean(true);
    else if(k==="arrowleft"||k==="backspace") back();
    else advance();
  }
  const label=after?.scene==="goodnight"?"종료":after?"홈으로":"저장하고 닫기";
  const pendingChoice=!replay&&!after?script.findIndex((l,i)=>i>=index&&l.card==="reach"):-1;
  function skip(){
    if(pendingChoice>=0) seek(pendingChoice);
    else void leave("skip");
  }
  return <div className="gn-stage" onKeyDown={keyboard} data-still={still||undefined} data-pause={paused||undefined}
    data-home={!!after||undefined} data-hidden={clean||undefined}
    data-route={data.route} data-form={form} data-chapter={line.chapter} data-ordinal={line.ordinal} data-card={line.card}
    data-muted={controls.muted||undefined} data-art={line.art}>
    {!after&&roll && <Backdrop key={form} form={form} line={line} next={nextScene} paused={paused} still={still}/>}
    <div ref={anchor} className="gn-scene" tabIndex={intermission?-1:0} inert={intermission||busy} aria-label={t("다음 대사")}
        role={line.card==="reach"?undefined:"button"} onClick={advance}>
      {roll && reading && !!line.caption && <time className="gn-deadline">{line.caption}</time>}
      {roll && reading && <div className="gn-bottom">
        <Dialogue form={form} key={index} line={line} name={data.player} complete={full}
          instant={controls.instant||still} paused={paused} volume={bus} speed={controls.speed} onComplete={()=>setFull(true)}/>
      </div>}
      {roll&&line.card==="reach"&&<Choice options={(ganaUnlocked?book:lisetteBook).options} elapsed={elapsed} paused={paused} onReach={next}/>}
      {roll&&line.card&&line.card!=="reach"&&<Cut line={line} elapsed={elapsed} data={data}/>}
    </div>
    <nav className="gn-bar" aria-label={t("연출 설정")} data-subtle={!!after||dark||line.art==="thanks"||line.card==="hold"||line.card==="opening"||line.card==="credits"||line.card==="roll"||line.card==="still"||line.card==="fin"||line.card==="true-end"||line.card==="subtitle"||undefined}
      inert={intermission||busy||clean}>
      {!after&&<span className="gn-chapter" lang="ko"><b>{chapterCode(line.chapter)}</b> {chapterTitle(line.chapter,ganaUnlocked)}</span>}
      {silent&&!controls.muted&&<span title={t("일부 소리를 재생할 수 없습니다.")}><AudioLines size={16}/></span>}
      {storeError&&<span className="gn-save-error" role="status">{t("위치 저장 실패")}</span>}
      <div>
        <BarButton name="이전 대사" press={back} disabled={!previous}><ArrowLeft/></BarButton>
        <BarButton name="대사 기록" press={()=>setPanel("log")} disabled={!previous}><History/></BarButton>
        <BarButton name="자동 재생" press={()=>setAuto(v=>!v)} on={auto}><ChevronsRight/></BarButton>
        <BarButton name={controls.muted?"음소거 해제":"음소거"} press={mute} on={controls.muted}>{controls.muted?<VolumeX/>:<Volume2/>}</BarButton>
        <BarButton name="연출 설정" press={()=>setPanel("controls")}><Settings2/></BarButton>
        <BarButton name="일시정지" press={()=>setPanel("pause")}><Pause/></BarButton>
        <BarButton name={label} press={()=>void leave(after?"skip":"exit")}><X/></BarButton>
      </div>
    </nav>
    {intermission && <div ref={restore} key={panel} className="gn-cover" data-mode={panel} role="group" tabIndex={-1}>
      {panel==="cast" ? <Casting data={data} previous={form} stage={stage} onBusy={setBusy}
        onAccept={value=>{
          setForm(value);
          if(form){setPanel("story");return;}
          if(welcome==="story") started(true);
          setPanel(welcome);
        }}/>:panel==="ports" ? <Ports places={visit.destinations!} selection={stops} onChange={places}
        confirm={()=>{if(ask) setPanel("resume");else seek(0)}}/> :
      <section className="gn-desk">
        {panel==="pause"&&<>
          <h2>{t("일시정지")}</h2>
          <button data-primary onClick={()=>setPanel("story")}><Play/>{t("계속")}</button>
          {reading && <button onClick={()=>{setClean(true);setPanel("story")}}>{t("대사창 숨기기")} <kbd>H</kbd></button>}
          <button onClick={()=>setPanel("controls")}><Settings2/>{t("연출 설정")}</button>
          <button onClick={()=>setPanel("skip")}><SkipForward/>{t(pendingChoice>=0?"선택지까지 건너뛰기":"건너뛰기")}</button>
          <button onClick={()=>void leave("exit")}><X/>{t(after?.scene==="goodnight"?"종료 취소":label)}</button>
        </>}
        {panel==="resume"&&<>
          <small>{chapterCode(script[resumeAt].chapter)}　 {chapterTitle(script[resumeAt].chapter,ganaUnlocked)}</small>
          <h2>{t("이어서 볼까요?")}</h2>
          <button data-primary onClick={()=>seek(resumeAt)}><Play/>{t("이어 보기")}</button>
          <button onClick={()=>seek(from)}><RotateCcw/>{t("처음부터")}</button>
        </>}
        {panel==="log"&&<>
          <h2>{t("대사 기록")}</h2>
          <Log lines={script} range={index} player={data.player} seek={i=>seek(i,true)}/>
          <button data-primary onClick={()=>setPanel("story")}><Play/>{t("계속")}</button>
        </>}
        {panel==="controls"&&<>
          <h2>{t("연출 설정")}</h2>
          <label><span>{t("음량")}</span>
            <input aria-label={t("음량")} type="range" min="0" max="100" value={controls.muted?0:Math.round(controls.volume*100)}
            onChange={e=>{const v=e.currentTarget.valueAsNumber;update(v===0?{muted:true}:{volume:v/100,muted:false})}}/>
            <output>{controls.muted?0:Math.round(controls.volume*100)}%</output>
          </label>
          <fieldset disabled={still}>
            <legend>{t("대사 속도")}</legend>
            {[.7,1,1.5,2].map(v=><button key={v} aria-pressed={!controls.instant&&v===controls.speed&&!still}
              onClick={()=>update({instant:false,speed:v})}>{v}×</button>)}
            <button aria-pressed={controls.instant||still} onClick={()=>update({instant:true})}>{t("즉시")}</button>
          </fieldset>
          {!after&&<button onClick={()=>setPanel("cast")}>{t("플레이어 성별")}<small>{t(form==="female"?"여성":"남성")}</small></button>}
          <div className="gn-keys">
            <span>{t("다음 대사")}</span><kbd>Z</kbd><span>{t("자동 재생")}</span><kbd>A</kbd>
            <span>{t("대사창 숨기기")}</span><kbd>H</kbd><span>{t("일시정지")}</span><kbd>P</kbd>
          </div>
          <button data-primary onClick={()=>setPanel("story")}><Play/>{t("계속")}</button>
        </>}
        {panel==="skip"&&<>
          <h2>{t(pendingChoice>=0?"선택지까지 건너뛸까요?":"남은 장면을 건너뛸까요?")}</h2>
          <button data-primary onClick={()=>setPanel("story")}>{t("계속")}</button>
          <button onClick={skip} disabled={busy}><SkipForward/>{t("건너뛰기")}</button>
        </>}
        {(panel==="failed"||panel==="retrySave")&&<>
          <h2 role="alert">{t("기록을 저장하지 못했습니다.")}</h2>
          <button data-primary disabled={busy} onClick={()=>void leave(lastAction.current)}>{t("다시 시도")}</button>
          <button disabled={busy} onClick={close}>{t("닫기")}</button>
          {visit.after && visit.after.scene==="goodnight"&&<button disabled={busy} onClick={visit.pass}>{t("종료")}</button>}
        </>}
        {panel==="complete" && <><OmniumAchievement reveal/><button data-primary onClick={handOver}>{t("홈으로")}<ArrowRight/></button></>}
      </section>}
      {panel!=="complete"&&<button className="gn-back" type="button" aria-label={t("닫기")} onClick={cancel} disabled={busy}><X/></button>}
    </div>}
    {busy&&<div className="gn-working" role="status">{t("저장 중")}</div>}
  </div>;
}

export default function Genesis(visit:Visit) {
  const ref=useRef<HTMLDialogElement>(null);
  const hidden=useVisible(ref);
  const [error,setError]=useState(false);
  const [request,retry]=useState(0);
  const [data,accept]=useState<Passport>();
  const {stage,after}=visit;
  const route=useOriginalStory()?"original":"lisette";
  const invalidEnding=route==="lisette"&&!!after;
  const close=useRef(visit.close);
  close.current=visit.close;
  useEffect(()=>{
    let active=true;
    if(invalidEnding){close.current();return;}
    setError(false);
    void rpc<Passport>("focus.genesis.open",{stage,route}).then(d=>{
      if(!active)return;
      if(!d?.context || after&&d.context!==after.context){close.current();return;}
      accept({...d,route});
    },()=>{if(active)setError(true)});
    return ()=>{active=false};
  },[stage,route,invalidEnding,after?.context,request]);

  return createPortal(<dialog ref={ref} className="gn" aria-label={t("창세")}
    data-home={!!after||undefined} onCancel={event=>{
      event.preventDefault();
      event.stopPropagation();
      if(!data){visit.close();return;}
      ref.current?.querySelector(".gn-stage")?.dispatchEvent(new globalThis.KeyboardEvent("keydown",{bubbles:true,key:"Escape",cancelable:true}));
    }}>
    {data ? <Reader data={data} visit={visit} outside={hidden}/>
      : <div className="gn-wait">
          <span role="status">{t(error?"기록을 불러오지 못했습니다.":"불러오는 중")}</span>
          {error&&<button onClick={()=>retry(k=>k+1)}>{t("다시 시도")}</button>}
          <button onClick={visit.close}>{t("닫기")}</button>
          {visit.after && visit.after.scene==="goodnight"&&<button onClick={visit.pass}>{t("종료")}</button>}
        </div>}
  </dialog>,document.body);
}
