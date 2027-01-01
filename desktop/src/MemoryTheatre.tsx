import { TypedLine, type Writing } from "./companion/TypedLine";
import { dayStamp } from "./dateEra";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Camera, Check, Eye, EyeOff, Mail, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { destinationName, spacePictureUrl } from "./AssistantSpaceMap";
import { t, useLanguage } from "./i18n";
import { PocketArt } from "./PocketArt";
import { isUnlocked, type Action, type Drawer } from "./memoryTypes";
import { letters, objectName, pages, story, titles, type Page } from "./memoryStories";
import { usePlate, type Cast } from "./usePlate";
import { startRouteAudio } from "./routeScore";
import { DialoguePlayer, rememberSound, soundEnabled } from "./companion/dialogueAudio";
import { memoryCue } from "./companion/memoryEffects";
import postbox from "./assets/orchard-memo-postbox.png";
import darkroom from "./assets/orchard-memo-darkroom.png";
import failedPhoto from "./assets/orchard-memo-empty-film.png";
import "./memory-theatre.css";

type Props = { cast:Cast; data:Drawer; page:Page; busy:boolean; write:Action; close:()=>void };
const short = { cup:"lamp", umbrella:"rain", frame:"spring" } as const;
const two = (n:number) => String(n).padStart(2,"0");
const places = { cup:"밤의 책상", umbrella:"정류장", stamp:"과수원 우편함", negative:"암실", frame:"사과나무 아래" } as const;

export function usePageImage(cast:Cast,page:Page,enabled=true) {
  const art = usePlate(cast,enabled && page in short ? short[page as keyof typeof short] : undefined);
  if(enabled && (page==="stamp" || page==="negative")) {
    return {url:page==="stamp" ? postbox : darkroom, loading:false};
  }
  return art;
}

function ContactPrint({cast,page,available}:{cast:Cast;page:Page;available:boolean}) {
  const { url } = usePageImage(cast,page,available);
  return <div>{url ? <img src={url} alt=""/> : <PocketArt id={page}/>}</div>;
}

// The two shutter curtains, then the opening notes of the voyage in a music-box register.
function expose(audio: AudioContext) {
  for (const [at, hz, length, volume] of [[0,620,.055,.044],[.074,380,.063,.049],
    [.25,784,1.02,.035],[.54,880,1.28,.023],[.92,987.77,1.45,.02],[1.29,1174.66,2.3,.018]]) {
    const start=audio.currentTime+at;
    const note=audio.createOscillator();
    const envelope=audio.createGain();
    note.type=length<.1?"triangle":"sine";
    note.frequency.setValueAtTime(hz,start);
    if (length<.1) note.frequency.exponentialRampToValueAtTime(75,start+length);
    envelope.gain.setValueAtTime(0,start);
    envelope.gain.linearRampToValueAtTime(volume,start+.004);
    envelope.gain.exponentialRampToValueAtTime(.00005,start+length);
    note.connect(envelope).connect(audio.destination);
    note.start(start);
    note.stop(start+length+.01);
  }
}

export function MemoryTheatre({cast,data,page,busy,write,close}:Props) {
  const language=useLanguage();
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const writing=useRef<Writing>(null);
  const [instant,setInstant]=useState(false);
  const [hidden,setHidden]=useState(false);
  const [failed,setFailed]=useState(false);
  const [kept,setKept]=useState(false);
  const [stop,setStop]=useState(data.spring?.stop ?? "");
  const audio=useRef<AudioContext | undefined>(undefined);
  const [sounds]=useState(()=>new DialoguePlayer());
  const [quiet,setQuiet]=useState(()=>!soundEnabled() || document.documentElement.hasAttribute("data-public"));
  const lines=story(page,cast.id);
  const shot=usePageImage(cast,page);
  const chapter=letters.findIndex(p=>p===page);
  const replay=chapter>=0 ? (data.spring?.done??0)>chapter : data.seen.includes(page);
  const placesShown=data.spring?.places ?? [];
  const selected=placesShown.find(s=>s.id===stop);
  const [collected,setCollected] = useState(false);
  const last=index===lines.length-1;
  const send=page==="stamp" && last;
  const reveal=page==="negative" && last;
  const shutter=page==="frame" && index===1;
  const showPhoto=page==="frame" && index>=2;
  const location=selected && (page==="negative" || send) ? destinationName(selected,language) : t(places[page]);
  const picture=page==="frame" && index<2 ? failedPhoto : shot.url;
  const bookmark=data.pressed || data.pin || "pencil";
  const disabled=busy || kept || (send && !selected) || (shutter && shot.loading);
  const advanceText=kept ? "닫기" : send && !replay ? "엽서 부치기" : shutter ? "셔터 누르기"
    : page==="negative" && index===1 ? "마지막 사진 현상하기"
    : last ? (replay ? "닫기" : chapter<0 ? "덮기" : page==="frame" ? "사진 간직하기" : "필름 챙기기") : "계속";
  const closeIfIdle=()=>{ if(!busy) close(); };
  const goBack=()=>{setInstant(true); stopSound(); setFailed(false); setIndex(n=>Math.max(n-1,0));};
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    node.focus({preventScroll:true});
    return ()=>node.close();
  },[]);
  function stopSound() {
    sounds.close();
    const old=audio.current;
    audio.current=undefined;
    if(old) void old.close().catch(()=>{});
  }
  useEffect(()=>{
    if (soundEnabled() && !document.documentElement.hasAttribute("data-public")) {
      sounds.next(memoryCue(cast.id,page,0));
    }
    const suspend=()=>{if(document.hidden)stopSound()};
    document.addEventListener("visibilitychange",suspend);
    return ()=>{document.removeEventListener("visibilitychange",suspend);stopSound()};
  },[cast.id,page,sounds]);
  async function next() {
    if(busy || writing.current?.finish()) return;
    if(kept){ close();return; }
    if(disabled)return;
    setFailed(false);
    if(!last){
      if(!quiet) sounds.next(memoryCue(cast.id,page,index+1));
      if(shutter && !quiet) {
        audio.current ??= startRouteAudio();
        if(audio.current) expose(audio.current);
      }
      setInstant(false);
      setIndex(index+1);
      return;
    }
    if(replay){close();return;}
    const ok=chapter>=0 ? await write("spring",chapter===0 ? {chapter,stop} : {chapter})
      : await write("read_page",page);
    if (!ok) { setFailed(true);return; }
    if (chapter<0) close();
    else setKept(true);
  }
  return createPortal(<dialog className="memo-cinema" ref={dialog} aria-label={t(titles[page])}
    data-page={page} data-quiet={hidden || undefined} data-kept={kept || undefined}
    onCancel={e=>{e.preventDefault();e.stopPropagation();if(hidden)setHidden(false);else closeIfIdle();}}
    onKeyDown={e=>{
      if(e.altKey || e.ctrlKey || e.metaKey) return;
      const key=e.key;
      if(key==="Tab" && hidden) {setHidden(false);return;}
      if(!["ArrowLeft","ArrowRight"," ","Enter","h","H"].includes(key))return;
      if((key===" "||key==="Enter") && e.target instanceof HTMLButtonElement)return;
      e.stopPropagation();e.preventDefault();
      if(e.repeat || busy)return;
      if(hidden || key.toLowerCase()==="h") {setInstant(true);setHidden(!hidden);}
      else if(key==="ArrowLeft"){if(!kept)goBack();}
      else void next();
    }}>
    <div className="memo-print" data-reveal={showPhoto || undefined} onClick={()=>{setInstant(true);setHidden(!hidden);}}>
      {picture ? <img key={picture} src={picture} alt={t(titles[page])} draggable={false}/>
        : <div className="memo-nopic"><PocketArt id={page}/><span>{t(shot.loading ? "불러오는 중":"일러스트를 불러오지 못했습니다.")}</span></div>}
      {showPhoto && <div className="memo-expose" aria-hidden/>}
      {!hidden && !kept && <span className="memo-weather" aria-hidden>{Array.from({length:18},(_,i)=>
        <i key={i} style={{"--n":i,"--x":(i*31+4)%100+"%","--s":(5+i%5)+"s"} as CSSProperties}/>)}</span>}
    </div>
    {!hidden && <>
      <header className="memo-hud">
        <div><small>{location}</small><strong>{t(titles[page])}</strong></div>
        <div>
          <button type="button" title={t("연출 음소거")} aria-label={t("연출 음소거")} aria-pressed={quiet}
            onClick={()=>{if(!quiet)stopSound();rememberSound(quiet);setQuiet(!quiet);}}>
            {quiet?<VolumeX/>:<Volume2/>}</button>
          <button type="button" title={t("그림만 보기")} aria-label={t("그림만 보기")} onClick={()=>setHidden(true)}><EyeOff/></button>
          <button type="button" aria-label={t("닫기")} onClick={closeIfIdle} disabled={busy}><X/></button>
        </div>
      </header>
      {page==="negative" && index===1 && <div className="memo-contacts" aria-hidden>
        {pages.map(p=><ContactPrint page={p} key={p} cast={cast} available={data.seen.includes(p) && isUnlocked(data,p)}/>)}
      </div>}
      {reveal && <figure className="memo-film"><img src={failedPhoto} alt={t("사과나무 아래")}/>
        <figcaption><span>36</span>{location}<span>◇</span></figcaption></figure>}
      {page==="stamp" && index>0 && !kept && <div className="memo-mail" data-choose={send || undefined}>
        <div className="memo-mail-head"><span><Mail size={16}/>{t(send ? "필름을 찾을 역" : "귀환의 소인")}</span>
          <span>{dayStamp(data.firstDay, " / ")}</span></div>
        <div className="memo-postmarks">{placesShown.map((place,i)=><button type="button" key={place.id}
          aria-pressed={stop===place.id} disabled={busy || replay || !send} onClick={()=>setStop(place.id)}>
          <img src={spacePictureUrl(place.id)} alt=""/><span>{two(i+1)}</span><strong>{destinationName(place,language)}</strong>
          {stop===place.id && <Check/>}
        </button>)}</div>
        <div className="memo-mail-foot"><PocketArt id={bookmark}/>{objectName(bookmark)}<i/><span>№ 036</span></div>
      </div>}
      {page==="frame" && index<2 && <div className="memo-viewfinder" aria-hidden><b/><b/><b/><b/><span>36 / 36</span><i/></div>}
      {kept && <aside className="memo-acquired" role="status">
        <PocketArt id={page}/><div><small>{t("추억 서랍")}</small><strong>{objectName(page)}</strong></div>
      </aside>}
      <footer className="memo-caption">
        <div className="memo-caption-inner">
          <div className="memo-ticks" aria-hidden>{lines.map((_,i)=><i key={i} data-on={i<=index}/>)}
            <span>{two(index+1)} / {two(lines.length)}</span></div>
          <p key={index} role="status">
            <TypedLine player={sounds} writing={writing} text={t(lines[index])} speaker="player"
              instant={instant || kept} volume={quiet?0:1}/>
          </p>
          {failed && <span role="alert">{t("기록을 저장하지 못했습니다.")}</span>}
          <div className="memo-steps">
            {!kept && <button type="button" aria-label={t("이전")} disabled={busy || index===0} onClick={goBack}><ArrowLeft/></button>}
            {kept && page==="frame" && <button type="button" disabled={busy || collected || data.pin==="frame"}
              onClick={async()=>{const ok=await write("pin","frame");setCollected(ok);setFailed(!ok);}}>
              {collected||data.pin==="frame"?<Check/>:<Camera/>}{t(collected||data.pin==="frame"?"전시 중":"방에 전시")}</button>}
            <button className="memo-advance" type="button" disabled={!kept && disabled || busy} onClick={()=>void next()}>
              {failed ? <RotateCcw/> : shutter ? <Camera/> : send&&!kept ? <Mail/> : null}
              {t(failed ? "다시 시도" : advanceText)}{!shutter && !failed && (!send||kept) && <ArrowRight/>}
            </button>
          </div>
        </div>
      </footer>
    </>}
    {hidden && <button className="memo-unhide" onClick={()=>setHidden(false)} type="button" aria-label={t("글 보기")}><Eye/></button>}
  </dialog>,document.body);
}
