import { TypedLine, type Typing } from "../companion/TypedLine";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, ChevronDown, ChevronRight, CircleCheck, Phone, RefreshCw } from "lucide-react";
import { t } from "../i18n";
import { motionReduced } from "../motion";
import type { Actor, Beat, Drama, Playhead } from "./script";
import { shotForLine, sceneMood } from "./storyboard";
import { Artwork, imageUrl } from "./Artwork";
import type { Shot } from "./credits";
import { firstParagraph, LETTER_PAGE_SIZE, soundAt } from "./effectScore";

type Props = {
  typing:Typing;
  story:Drama; beat:Beat; head:Playhead; paused:boolean; blackout:boolean;
  next:()=>void; reply:(index:number)=>void;
};
const speaker: Record<Actor,string> = {clone:"클로네", gana:"가나", lisette:"리제트", player:"나"};
const frameID=(p?:Shot)=>p?p.sheet+"."+p.cell:"";

// A two-layer dissolve, limited to the previous and incoming shots. Never let an
// earlier decode win when the reader moves through lines quickly or rewinds.
function Plates({frame,ahead,slow}:{frame?:Shot; ahead?:Shot; slow:boolean}) {
  const [pair,setPair]=useState<{front?:Shot;back?:Shot}>(()=>({front:frame}));
  const token=frameID(frame);
  const previous=useRef<string|undefined>(undefined);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const url=ahead && imageUrl(ahead.sheet);
    if(!url)return;
    const img=new Image();
    img.decoding="async";
    img.fetchPriority="low";
    img.src=url;
    void img.decode().catch(()=>{ /* The visible layer also handles missing art. */ });
    return ()=>{img.removeAttribute("src")};
  },[ahead?.sheet]);
  useLayoutEffect(()=>{
    if(token===previous.current){
      // A rapid rewind can cancel a pending dissolve before its cleanup timer.
      setPair(old=>old.back?{front:old.front}:old);
      return;
    }
    let live=true;
    let cleanup=0;
    const show=(failed:boolean)=>{
      if(!live)return;
      previous.current=token;
      setError(failed);
      const plain=motionReduced();
      setPair(old=>frameID(old.front)===token?old:{front:frame,back:plain?undefined:old.front});
      if(!plain)cleanup=window.setTimeout(()=>setPair({front:frame}),slow?1550:385);
    };
    const url=frame && imageUrl(frame.sheet);
    if(!url)show(!!frame);
    else {
      const img=new Image();
      img.src=url;
      if(img.complete && img.naturalWidth>0)show(false);
      else void img.decode().then(()=>show(false),()=>show(true));
    }
    return ()=>{live=false;window.clearTimeout(cleanup)};
  },[token]);
  return <div className="film-plates" aria-hidden="true" data-long={slow || undefined}>
    {pair.back && <Artwork picture={pair.back} className="film-out" key={frameID(pair.back)}/>}
    {pair.front && !error && <Artwork picture={pair.front} className="film-in" key={frameID(pair.front)}/>}
  </div>;
}

function Note({story,beat}:{story:Drama;beat:Beat}) {
  const paragraphs=useMemo(()=>story.beats.filter(b=>b.type==="letter"),[story]);
  const active=paragraphs.findIndex(b=>b.line===beat.line);
  const size=LETTER_PAGE_SIZE;
  const start=firstParagraph(active);
  const paper=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const p=paper.current;
    if(p)p.scrollTop=p.scrollHeight;
  },[active]);
  return <article className="film-note" key={start} ref={paper}>
    <div aria-hidden="true" className="film-fold"/>
    <div aria-live="polite" aria-relevant="additions">
      {paragraphs.slice(start,active+1).map(b=>
        <p className={beat===b?"ink-now":""} key={b.line}>{b.text}</p>)}
    </div>
    <small aria-hidden="true">{Math.floor(start/size)+1} / {Math.ceil(paragraphs.length/size)}</small>
  </article>;
}

// The note composer and the review are story props. They cannot submit an Anki note.
function Composer({story,beat,head}:Pick<Props,"story"|"beat"|"head">) {
  const index=head.answers[story.questions-1];
  const choice=story.beats.find(b=>b.question===story.questions);
  const answer=index===2 ? beat.line>=1217?story.review!.back.join("\n"):"" : choice?.options?.[index]||"";
  return <article className="film-composer" aria-label="Anki">
    <header><strong>추가</strong><span>Anki</span></header>
    <div className="composer-type"><span>유형</span><b>기본형 <ChevronDown size={12}/></b>
      <span>덱</span><b>기본 <ChevronDown size={12}/></b></div>
    <section>
      <div>앞면</div>
      <div data-focused={beat.line>=1159 && beat.line<1169}>{beat.line>=1163?story.review!.front:""}</div>
      <div>뒷면</div>
      <div data-focused={beat.line>=1169}>{answer}</div>
    </section>
    <footer><span>태그</span><span>추가</span></footer>
  </article>;
}

function Display({beat}:{beat:Beat}){
  if(beat.line===729 || beat.line===1295) {
    const ended=beat.line===1295;
    const lines=beat.text.split("\n");
    return <div className="film-message" data-ended={ended}>
      <div className="film-notice">
        <strong>{ended?"Calix":lines[0]}</strong>
        <p>{lines[ended?0:1]}</p>
        {ended?<p>{lines[1]}</p>:lines.slice(2).map(row=>{
          const [label,value]=row.split("　");
          return <div key={label}><span>{label}</span><b>{value}</b></div>;
        })}
      </div>
    </div>;
  }
  return <div className="film-message">
    <article className="film-desk" aria-label="Anki">
      <header>덱　 추가　 탐색　 통계　 동기화 <RefreshCw size={13}/></header>
      {beat.line===695 && <CircleCheck size={32}/>}
      <div>{beat.text}</div>
    </article>
  </div>;
}

function Speech({beat,typing}:{beat:Beat;typing:Typing}) {
  const tag=beat.speaker;
  return <div className="film-speech" data-speaker={tag} data-kind={beat.type}>
    <div key={beat.line} className="film-said" data-speech="">
      {tag && <div className="film-who"><b>{speaker[tag]}</b>{beat.detail && <small>{beat.detail}</small>}</div>}
      <p>{beat.type==="line"||beat.type==="question"||beat.type==="prose"
        ? <TypedLine {...typing} text={beat.text} speaker={tag??""}/>
        : beat.text}</p>
    </div>
    <ArrowDown aria-hidden="true" size={16}/>
  </div>;
}

export function Scene({story,beat,head,paused,blackout,next,reply,typing}:Props) {
  const {cast}=story;
  const {type,line}=beat;
  const end=type==="end";
  const composer=cast==="gana" && line>=1155 && line<1229 && type!=="choice";
  const phone=cast==="lisette" && beat.text.includes("통화 —");
  const effect=soundAt(cast,head);
  const cut=effect==="camera";
  const {current,ahead}=useMemo(()=>{
    const {current,next}=shotForLine(cast,line);
    return {current,ahead:next};
  },[cast,line]);
  if(end)return <section className="film-end" lang="ko" dir="ltr">
    <small lang="en">{story.titleCard}</small>
    <h1>{story.title}</h1>
    <button type="button" onClick={next}><Check size={16}/>{t("마치기")}</button>
  </section>;
  return <div className="film-scene" lang="ko" dir="ltr" data-mood={sceneMood(cast,line)}
    data-format={type} data-quiet={blackout||undefined} data-writing={composer||undefined}
    data-rest={paused||undefined} data-sound={effect==="alarm"?"alarm":undefined}>
    <Plates frame={current} ahead={ahead} slow={blackout||cast==="clone"&&line===805}/>
    {!blackout && <div className="film-light" aria-hidden="true"/>}
    {cut && <div key={line} className="film-shutter" aria-hidden="true"/>}
    {composer && <Composer {...{story,beat,head}}/>}
    {type==="choice"?<div className="film-answers">
      <div className="film-buttons" key={line} role="group" aria-label={t("선택지")}>
        {beat.options?.map((text,i)=><button type="button" key={i} onClick={()=>reply(i)}
          aria-keyshortcuts={String(i+1)}><kbd>{i+1}</kbd><span>{text}</span><ChevronRight size={18}/></button>)}
      </div>
    </div>:type==="card"?<div className="film-interlude" key={line} aria-live="polite">
      {phone && <Phone size={20}/>}<h2>{beat.text}</h2>
    </div>:type==="display"&&!composer?<Display beat={beat}/>
    :type==="letter"?<Note {...{story,beat}}/>
    :type==="display" ? <span className="film-more" aria-hidden="true"><ChevronRight/></span>
    :<div aria-live="polite" aria-atomic="true" className="film-dialogue">
      <Speech beat={beat} typing={typing}/>
    </div>}
  </div>;
}
