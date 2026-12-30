import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { GraduationSnapshot } from "../types";
import type { Resident } from "../companion/policy";
import { t } from "../i18n";
import { dayStamp } from "../dateEra";
import { Artwork, imageUrl } from "./Artwork";
import { type Album, type Look, type Label, FINISH, LAST, STAFF_START, SCORE_END_MS, type PhotoCue, exposure, photoCues, photoTimes, schedule, shot } from "./credits";
import { ClosingTitle } from "./ClosingTitle";
import song from "../assets/orchard-companion-graduation-score-autumn.mp3?url";
import auroraMark from "../../../asset/icons/calix.svg";
import companionMark from "../../../asset/icons/companion.svg";
import vesperMark from "./marks/vesper-icon.webp";
import codexMark from "./marks/Codex.svg";
import gptMark from "./marks/ChatGPT.svg";
import "./roll.css";

type Props = {
  cast: Resident; album: Album; snap: GraduationSnapshot;
  elapsed: number; paused: boolean; audible: boolean; saveTime: (ms: number) => void; next: () => void;
};

// MP3 seeks in WebView2 can move the end of a VBR recording by hundreds
// of milliseconds. Decode the local track once per reel, not once per seek.
// Pauses retain the buffer. Leaving the reel releases it and the audio device.
function openScore() {
  const ctx = new AudioContext({sampleRate:48_000});
  const pending = new AbortController();
  const track = fetch(song, {signal:pending.signal})
    .then(response=>{
      if (!response.ok) throw Error("Missing local credit track");
      return response.arrayBuffer();
    })
    .then(bytes=>ctx.decodeAudioData(bytes));

  function from(initial:number, start:number) {
    let active = true;
    let node: AudioBufferSourceNode | undefined;
    let origin = 0;
    let checkpoint = initial;
    let changed = start;
    const detach = () => {
      if (!active) return;
      active = false;
      if (node) {
        node.stop();
        node.disconnect();
        node=undefined;
      }
      if(ctx.state!=="closed") void ctx.suspend().catch(()=>{});
    };
    // resume must run before the first await so the click can unlock the device.
    void Promise.all([track,ctx.resume()]).then(([buffer])=>{
      if(!active)return;
      const source = ctx.createBufferSource();
      source.buffer=buffer;
      source.connect(ctx.destination);
      origin=ctx.currentTime+.015;
      source.start(origin,initial/1000);
      node=source;
      changed=performance.now();
    }).catch(()=>{
      if(!active)return;
      changed=performance.now();
      detach();
    });

    return {
      detach,
      time(now:number) {
        if (active) {
          // The audio clock continues for the short silent tail after the last sample.
          const sample = node ? initial+(ctx.currentTime-origin)*1000 : initial;
          if (sample>checkpoint) {checkpoint=sample;changed=now;}
          if (now-changed<4500) return checkpoint;
          // A missing device or interrupted output must not strand the viewer.
          changed=now;
          detach();
        }
        return checkpoint+Math.max(0,now-changed);
      }
    };
  }
  return {from, close(){
    pending.abort();
    void ctx.close().catch(()=>{});
  }};
}

function ink(look?: Look) {
  if (!look) return;
  if (look.room?.lighting === "night") return "#404989";
  if (look.room?.lighting === "dusk") return "#e99163";
  if (look.clock?.start && /^#[a-f0-9]{6}$/i.test(look.clock.start)) return look.clock.start;
  return ["dark","midnight"].includes(look.theme) ? "#1b385a" : "#fff3ce";
}

function selectPhoto(id:number, album:Album, cast:Resident) {
  const look = album.looks[id];
  const assistant = (id === 1 || id === 2) && look && (album.ganaUnlocked || look.resident !== "gana") ? look.resident : cast;
  return shot(id,assistant,album.gap);
}

export function Print({id, album, cast}: Pick<Props,"album"|"cast"> & {id:number}) {
  const look = album.looks[id];
  const date = album.dates[id];
  const picture = selectPhoto(id,album,cast);
  const first = id === 2 || id === 0;
  const last = id === photoTimes.length - 1;
  const turn = first ? 0 : last ? -4.2 : [0,1.6,0,-2,0,2.8,-1.4,0][id%8];
  return <div className="roll-paper" data-fold={!last && id%9===4 || undefined}
      data-imperfect={last||undefined} style={{"--turn":turn+"deg","--album-ink":ink(look) ?? "transparent"} as CSSProperties}>
    <Artwork picture={picture}/>
    <time dateTime={date||undefined} dir="auto">{dayStamp(date, " . ")}</time>
  </div>;
}

function StaffLabel({role,value,license}: Label) {
  if (role==="studio") return <span aria-label={value}><i aria-hidden="true"/>Lutein Studio</span>;
  if (role==="title") return <span>
    <span className="roll-product-marks" aria-hidden="true">
      <img src={auroraMark} alt=""/><img src={companionMark} alt=""/>
    </span>
    {value}
  </span>;
  if (role==="tools") return <span aria-label={value}>
    <img src={codexMark} width="1638" height="611" alt="Codex"/>
    <img src={gptMark} width="1994" height="611" alt="ChatGPT"/>
  </span>;
  if (role==="vesper") return <span><img src={vesperMark} alt=""/>{value}</span>;
  if (role==="small") return <span>{license && <strong>{license} </strong>}{value}</span>;
  return <span dir="auto">{value}</span>;
}

function fitNames(element: HTMLDivElement) {
  const items = Array.from(element.children) as HTMLElement[];
  for (const item of items) item.style.removeProperty("--fit");
  const factors = items.map(item=>Math.min(1, item.clientWidth/Math.max(1,item.firstElementChild?.scrollWidth??1)));
  items.forEach((row,i)=>{ if (factors[i]<1) row.style.setProperty("--fit", String(factors[i])); });
}

export function CreditRoll(props:Props) {
  const [closing, setClosing] = useState(false);
  if (closing) return <ClosingTitle paused={props.paused} next={props.next}/>;
  return <CreditReel {...props} next={()=>setClosing(true)}/>;
}

function CreditReel({cast,album,snap,elapsed,paused,audible,saveTime,next}:Props) {
  const plan = useMemo(()=>schedule(album,snap,cast),[album,snap,cast]);
  const clock = useRef(elapsed);
  const journal = useRef({saveTime,next});
  journal.current = {saveTime,next};
  const prints = useRef<HTMLDivElement>(null);
  const type = useRef<HTMLDivElement>(null);
  const music = useRef<ReturnType<typeof openScore> | undefined>(undefined);
  const remainingBlack = useRef(1250);
  useLayoutEffect(()=>()=>{
    music.current?.close();
    music.current=undefined;
  },[]);
  useLayoutEffect(()=>{
    const el = type.current!;
    const ro = new ResizeObserver(()=>fitNames(el));
    ro.observe(el);
    // The logo has a reserved aspect ratio. Refit long titles once Galmuri loads.
    const settle=()=>fitNames(el);
    document.fonts.addEventListener("loadingdone",settle);
    return ()=>{
      ro.disconnect();
      document.fonts.removeEventListener("loadingdone",settle);
    };
  }, [plan]);
  useLayoutEffect(()=>{
    const frames = Array.from(prints.current!.children) as HTMLDivElement[];
    const credits = type.current!;
    let frame = 0, ended = false;
    const initial = clock.current;
    const start = performance.now();
    let blackStart = 0;
    let score: {time(now:number):number; detach():void} | undefined;
    if (audible && !paused && initial < SCORE_END_MS) {
      try {
        music.current ??= openScore();
        score = music.current.from(initial,start);
      } catch { /* A system without an audio device can still display the reel. */ }
    }
    // The playhead only moves forward during playback. Recompute this window
    // once on seek/resume, then touch only the current and incoming prints.
    let first = 0, stop = 0;
    let warm:HTMLImageElement|undefined;
    frames.forEach(el=>{ if(!el.hidden)el.hidden=true; });
    const preload=(index:number)=>{
      if(index>=frames.length || paused)return;
      const url=imageUrl(selectPhoto(index,album,cast).sheet);
      if(!url || warm?.getAttribute("src")===url)return;
      warm=new Image();
      warm.fetchPriority="low";
      warm.decoding="async";
      warm.src=url;
      void warm.decode().catch(()=>{ /* a missing sheet must not stall the roll */ });
    };
    // Only the staff strip translates. Prints remain centred, even on pause
    // and resize. The two layers in a dissolve share the same audio clock.
    const moves = new Map<HTMLElement, Animation>();
    let syncAt = 0;
    const position = (t:number)=>"translate3d(0,"+(-t*plan.speed)+"cqh,0)";
    const dissolve = "cubic-bezier(.3333333,0,.6666667,1)";
    function animate(el:HTMLElement, t:number, sync:boolean, cue?:PhotoCue) {
      let motion=moves.get(el);
      const offset=(t-(cue?.begin??0))*1000;
      if (!motion) {
        const seconds=cue ? cue.end-cue.begin : LAST;
        const keys:Keyframe[]=cue ? [
          {offset:0,opacity:0,easing:dissolve},
          {offset:(cue.full-cue.begin)/seconds,opacity:1},
          {offset:(cue.dim-cue.begin)/seconds,opacity:1,easing:dissolve},
          {offset:1,opacity:0},
        ] : [
          {transform:position(0),opacity:0},
          {offset:1.2/LAST,transform:position(1.2),opacity:1},
          {transform:position(LAST),opacity:1},
        ];
        motion=el.animate(keys,{duration:seconds*1000,fill:"both"});
        motion.currentTime=offset;
        moves.set(el,motion);
      } else if (sync && Math.abs(Number(motion.currentTime)-offset)>40) {
        motion.currentTime=offset;
      }
    }
    function hide(el:HTMLElement) {
      moves.get(el)?.cancel();
      moves.delete(el);
      el.hidden=true;
    }
    function draw(t:number, justOpened=false) {
      const sync=t>=syncAt;
      if(sync)syncAt=t+.5;
      const still=justOpened || typeof credits.animate!=="function";
      while(first<frames.length && t>=photoCues[first].end)hide(frames[first++]);
      if(stop<first)stop=first;
      if(stop<frames.length && t>=photoCues[stop].begin){
        while(stop<frames.length && t>=photoCues[stop].begin)frames[stop++].hidden=false;
        preload(stop);
      }
      for(let i=first;i<stop;i++){
        const el=frames[i], cue=photoCues[i];
        if(still) el.style.opacity=String(exposure(cue,t));
        else animate(el,t,sync,cue);
      }
      if(t>=LAST){
        if(!credits.hidden)hide(credits);
      } else {
        if(credits.hidden)credits.hidden=false;
        if(still){
          credits.style.opacity=String(Math.min(1,t/1.2));
          credits.style.transform=position(t);
        } else animate(credits,t,sync);
      }
    }
    function tick(now:number) {
      const current = score ? score.time(now) : Math.max(initial, initial + now - start);
      const ms = Math.min(FINISH * 1000, Math.round(current));
      if (ms!==clock.current) {
        clock.current = ms;
        draw(ms/1000);
        journal.current.saveTime(ms);
      }
      if (ms >= FINISH*1000) {
        ended = true;
        // The black interval and signature live outside the song clock.
        blackStart = performance.now();
        frame = window.setTimeout(()=>journal.current.next(), remainingBlack.current);
      } else frame = requestAnimationFrame(tick);
    }
    draw(initial/1000,true);
    if (!paused) frame=requestAnimationFrame(tick);
    return ()=>{
      if (ended) {
        window.clearTimeout(frame);
        remainingBlack.current=Math.max(0,remainingBlack.current-(performance.now()-blackStart));
      } else cancelAnimationFrame(frame);
      for (const motion of moves.values()) motion.cancel();
      warm?.removeAttribute("src");
      score?.detach();
    };
  },[paused,audible,plan,album,cast]);
  return <div className="roll-film" dir="ltr" role="region" aria-label={t("우리들의 대학 생활")}>
    <div className="roll-prints" ref={prints} aria-hidden="true">
      {photoTimes.map((time,i)=><div key={time} data-photo={i}>
        <Print id={i} {...{album,cast}}/>
      </div>)}
    </div>
    <div className="roll-column">
      <div className="roll-staff" ref={type}>
        {plan.lines.map((line,i)=><div key={i} data-kind={line.role}
          style={{top:(STAFF_START+line.time*plan.speed)+"cqh"}}>
          <StaffLabel {...line}/>
        </div>)}
      </div>
    </div>
  </div>;
}
