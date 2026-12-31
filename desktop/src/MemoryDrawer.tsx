import { StoryButton } from "./companion/episodes/StoryButton";
import { dayStamp } from "./dateEra";
import { OrchardIcon } from "./OrchardIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Check, ChevronRight, CircleHelp, Camera, LockKeyhole, Mail, Pin, PinOff, RotateCcw, Star } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import { PocketArt, type Souvenir } from "./PocketArt";
import { conditions, letters, objectName, objects, pages, titles, type Page } from "./memoryStories";
import { isUnlocked, unseenPages, type Action, type Drawer, type Unopened } from "./memoryTypes";
import { usePlate, type Cast } from "./usePlate";
import { MemoryTheatre, usePageImage } from "./MemoryTheatre";
import "./memory-drawer.css";

function hint(item:Unopened) {
  const goal=t(conditions[item.goal]);
  const count=["days","review","care"].includes(item.goal)
    ? t("{0}일 중 {1}일", [item.target,item.count]) : item.count+" / "+item.target;
  return goal+"  "+count;
}

function PostcardBack({data,cast}:{data:Drawer;cast:Cast}) {
  const [flipped,setFlipped]=useState(false);
  const portrait=usePlate(cast,"spring");
  const pressed=data.pressed || data.pin || "pencil";
  return <button data-co-cue="flip" type="button" className="memo-photo" data-back={flipped}
    onClick={()=>setFlipped(v=>!v)} aria-label={t("사진 뒤집기")} aria-pressed={flipped}>
    {flipped ? <span className="memo-back">
      <span>{dayStamp(data.firstDay, ". ")}<i/>{dayStamp(data.spring?.photo, ". ")}</span>
      <PocketArt id={pressed}/><b>{objectName(pressed)}</b>
      <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M49 51C5 0 62 0 55 44C96 6 103 65 58 51C108 74 62 110 53 57C47 109 1 87 42 55C-10 65 7 14 49 51ZM9 48L28 46L17 36M49 51l4-4 4 4-3 5-5-5Z"/>
      </svg>
    </span> : portrait.url ? <img src={portrait.url} alt={t("두 번째 봄")}/> : <PocketArt id="frame"/>}
    <span className="memo-print-date">{dayStamp(data.spring?.photo, ". ")} <RotateCcw size={14}/></span>
  </button>;
}

function Episode({page,index,data,cast,open}:{page:Page; index:number;data:Drawer;cast:Cast;open:()=>void}) {
  const entry=data.tray.find(slot=>slot.id===page);
  const unlocked=!!entry?.id;
  const art=usePageImage(cast,page,unlocked);
  const locked=data.tray[page==="cup"?1:2];
  const hintText=locked && !locked.id ? hint(locked):"";
  return <button className="memo-episode" type="button" disabled={!unlocked} onClick={open}
    aria-label={unlocked?t(titles[page]):hintText}>
    {unlocked && art.url ? <img src={art.url} alt=""/> : unlocked ? <PocketArt id={page}/> : <LockKeyhole size={17}/>}
    <span><small>0{index+1}</small>
      <strong>{unlocked?t(titles[page]):hintText}</strong></span>
    {unlocked && !data.seen.includes(page) && <i/>}
  </button>;
}

function Afterword({cast,data,read}:{cast:Cast; data:Drawer;read:(p:Page)=>void}) {
  const spring=data.spring!;
  const i=Math.min(2,spring.done);
  const ready=spring.done===3 || spring.days>=spring.targets[i];
  const unread=spring.done<3;
  const shown=letters[i];
  const art=usePageImage(cast,shown,ready);
  return <section className="memo-after" aria-label={t("후일담")}>
    <header><h3><Mail size={16}/>{t("후일담")}</h3><span>{spring.done} / 3</span></header>
    <div className="memo-after-list">
      {letters.slice(0,i).map((p,n)=><button data-co-cue="notebook" type="button" key={p} onClick={()=>read(p)}>
        <PocketArt id={p}/><b>0{n+1}</b>{t(titles[p])}<Check size={15}/></button>)}
    </div>
    <button className="memo-feature" type="button" disabled={!ready} onClick={()=>read(shown)}>
      {art.url && <img src={art.url} alt=""/>}
      <span><small>{t("제{0}화",[i+1])}</small>
        <strong>{ready?t(titles[shown]):t("다음 이야기")}</strong>
        {!ready && <span>{t("엽서를 보낸 날부터 하루 10분 이상 집중")}<b>{t("{0}일 중 {1}일",[spring.targets[i],spring.days])}</b></span>}
      </span>
      <i>{ready ? <>{t(unread?"읽기":"다시 보기")}<ChevronRight size={15}/></> : <LockKeyhole size={17}/>}</i>
      {!ready && <progress max={spring.targets[i]} value={spring.days} aria-label={t("다음 이야기")}/>}
    </button>
  </section>;
}

type DrawerProps = { data:Drawer;cast:Cast;busy:boolean;write:Action };
export function MemoryDrawer({ data,cast,busy,write }:DrawerProps) {
  useLanguage();
  const [pick,setPick]=useState<number>(()=>{
    const slot=data.tray.findIndex(s=>s.id===data.pin);
    return slot>=0 ? slot : 0;
  });
  const [reading,setReading]=useState<Page>();
  const [error,setError]=useState(false);
  const chosen=data.tray[pick] || data.tray[0];
  const id=chosen?.id;
  const isPinned=id && data.pin===id;
  const page=[...letters,...pages].find(p=>p===id);
  const earned=data.tray.filter(s=>s.id).length;
  const onPin=async()=>{
    if(!id)return;
    setError(false);setError(!await write("pin",isPinned?null:id));
  };
  return <div className="memo-drawer" data-cast={cast.id}>
    <section className="memo-tray">
      <header>
        <h3><Star size={16}/>{t("기념품")}</h3>
        <span>{t("{0}개 발견",[earned])}</span>
      </header>
      <div className="memo-items">
        {data.tray.map((slot,i)=><button type="button" key={i} aria-pressed={pick===i}
          onClick={()=>{setPick(i);setError(false);}} aria-label={slot.id? objectName(slot.id):hint(slot)}>
          {slot.id ? <><PocketArt id={slot.id}/>
            {data.pin===slot.id && <Pin size={12}/>}</> : <CircleHelp size={18}/>}</button>)}
      </div>
      <div className="memo-note" aria-live="polite">
        {id ? <>
          {id==="frame" && data.spring?.photo ? <PostcardBack data={data} cast={cast}/> : <PocketArt id={id}/>}
          <div className="memo-text"><strong>{objectName(id)}</strong>
            {id==="pencil" && data.firstDay && <time>{dayStamp(data.firstDay, ". ")}</time>}
            <p>{t(objects[id][1])}</p>
            {data.pressed===id && <small><Check size={12}/>{t("노트에 남긴 기념품")}</small>}
          </div>
          <div className="memo-pin-actions">
            {page && <button data-co-cue="notebook" type="button" onClick={()=>setReading(page)}><BookOpen size={14}/>{t("읽기")}</button>}
            <button data-co-cue={isPinned ? "off" : "pin"} type="button" disabled={busy} onClick={()=>void onPin()} aria-pressed={!!isPinned}>
              {isPinned?<PinOff size={14}/>:<Pin size={14}/>}{t(isPinned?"전시 해제":"방에 전시")}</button>
          </div>
          {error && <span role="alert">{t("기록을 저장하지 못했습니다.")}</span>}
        </> : <><LockKeyhole size={22}/><div className="memo-text">
          <strong>{t("획득 조건")}</strong><p>{hint(chosen)}</p>
          <progress value={chosen.count} max={chosen.target} aria-label={t("획득 조건")}/>
        </div></>}
      </div>
    </section>
    <section className="memo-episodes">
      <header><h3><BookOpen size={16}/>{t("한 장의 추억")}</h3><span>{pages.filter(p=>data.seen.includes(p)).length} / {pages.length}</span></header>
      <div className="memo-prints">{pages.map((episode,index)=><Episode key={episode} page={episode}
        index={index} data={data} cast={cast} open={()=>setReading(episode)}/>)}
        <StoryButton assistant={cast.id}/>
      </div>
    </section>
    {data.spring && <Afterword data={data} cast={cast} read={setReading}/>}
    {reading && <MemoryTheatre data={data} cast={cast} busy={busy} write={write} page={reading} close={()=>setReading(undefined)}/>}
  </div>;
}

export function OrchardMemories({cast,minute,points,care}:{cast:Cast;minute:number;points?:number;care?:string}) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [data,setData]=useState<Drawer>();
  const [failed,setFailed]=useState(false);
  const saving=useRef(false);
  const seq=useRef(0);
  const actor=cast.id;
  const refresh=useCallback(()=>{
    if(saving.current)return;
    const ticket=++seq.current;
    void rpc<Drawer>("focus.home.memories",{assistant:actor}).then(d=>{
      if(ticket===seq.current){setData(d);setFailed(false);}
    }).catch(()=>{if(ticket===seq.current)setFailed(true);});
  },[actor]);
  useEffect(()=>{
    refresh();
    window.addEventListener("calix:focus-rewards-changed",refresh);
    return ()=>{++seq.current;window.removeEventListener("calix:focus-rewards-changed",refresh);};
  },[refresh,minute,points,care]);
  const write:Action=async(action,item)=>{
    if(saving.current)return false;
    saving.current=true;
    setBusy(true);
    ++seq.current;
    try{
      const next=await rpc<{memories:Drawer}>("focus.home.interact",{assistant:actor,action,item});
      setData(next.memories);
      setFailed(false);
      return true;
    }catch{return false;}
    finally{saving.current=false;setBusy(false);}
  };
  return <>
    <button type="button" className="icon-button focus-tooltip memo-launch" onClick={()=>{setOpen(true);refresh();}}
      aria-label={t("추억 서랍")} data-tooltip={t("추억 서랍")}>
      {data?.pin?<PocketArt id={data.pin}/>:<OrchardIcon name="mail" size={26} />}
      {data && unseenPages(data) && <i className="memo-unread"/>}
    </button>
    {open && <Modal title={t("추억 서랍")} className="memo-panel" onClose={()=>setOpen(false)}>
      {data?<MemoryDrawer data={data} cast={cast} busy={busy} write={write}/>:
        failed?<button data-co-cue="sync" type="button" onClick={refresh}>{t("다시 시도")}</button>:<p role="status">{t("불러오는 중")}</p>}
    </Modal>}
  </>;
}

export function Shelf({id,cast,open}:{id:Souvenir;cast:Cast;open:()=>void}) {
  const art=usePlate(cast,id==="frame"?"spring":undefined);
  return <button type="button" data-frame={id==="frame" || undefined} className="memo-shelf"
    aria-label={t("전시 중인 기념품 {0}",[objectName(id)])} onClick={open}>
    {art.url?<img src={art.url} alt=""/>:<PocketArt id={id}/>}
  </button>;
}
