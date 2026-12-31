import { ArrowLeft, ArrowRight, LockKeyhole, Power } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { t } from "./i18n";
import { motionReduced } from "./motion";
import { fetchPortrait } from "./lockPortrait";
import "./startup-gate.css";

function GatePhoto({avatar,name}:{avatar:string;name:string}){
  const [photo,set]=useState<{key:string;url:string}>();
  const [bad,fail]=useState("");
  useEffect(()=>{
    if(!avatar)return;
    let url="",cancel=false;
    void fetchPortrait(avatar).then(async file=>{
      if(cancel||!file)return;
      url=URL.createObjectURL(file);
      const decoded=new Image();
      decoded.src=url;
      try{
        await decoded.decode();
        if(!cancel)set({key:avatar,url});
      }catch{/* Keep the decoded, compatible thumbnail. */}
    }).catch(()=>{});
    return ()=>{cancel=true;if(url)URL.revokeObjectURL(url)};
  },[avatar]);
  const full=photo?.key===avatar ? photo.url : "";
  const src=full&&full!==bad?full:avatar;
  return <div className="gate-avatar" data-empty={!src||bad===src} data-local={!!full&&full!==bad}>
    {!src||src===bad ?
      <span>{Array.from(name.trim())[0]?.toLocaleUpperCase()||"C"}</span>:
      <img src={src} alt="" draggable={false} onError={()=>fail(src)}/>}
  </div>;
}

function Horizon(){
  // A local illustration only. The locked workspace never loads a personal
  // background, diary, timetable, weather, cloud data or a saved photo path.
  return <div className="gate-view" aria-hidden>
    <svg viewBox="0 0 1600 940" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="gl-ridge" x1=".15" y1=".6" x2=".8" y2=".2">
          <stop stopColor="var(--gl-low)"/><stop offset="1" stopColor="var(--gl-high)"/>
        </linearGradient>
        <linearGradient id="gl-edge">
          <stop stopColor="var(--gl-line)" stopOpacity="0"/><stop offset=".68" stopColor="var(--gl-line)"/><stop offset="1" stopColor="var(--gl-line)" stopOpacity=".02"/>
        </linearGradient>
        <radialGradient id="gl-sky">
          <stop stopColor="var(--gl-sun)" stopOpacity=".76"/><stop offset=".36" stopColor="var(--gl-high)" stopOpacity=".45"/>
          <stop offset="1" stopColor="var(--gl-high)" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="1205" cy="636" rx="748" ry="564" fill="url(#gl-sky)"/>
      <path d="M-5 684C494 279 688 864 1189 517S1599 201 1788 233V972H-5Z" fill="url(#gl-ridge)" opacity=".36"/>
      <path d="M235 955C512 624 829 767 1169 534S1526 188 1774 262" fill="none" stroke="url(#gl-edge)" opacity=".58"/>
      <path d="M-88 946C206 760 398 667 827 649C1234 633 1395 454 1660 236V978H-88Z" fill="url(#gl-ridge)" opacity=".79"/>
      <path d="M-88 946C206 760 398 667 827 649C1234 633 1395 454 1660 236" fill="none" stroke="url(#gl-edge)" strokeWidth="2" opacity=".58"/>
      <path d="M-100 740C350 488 766 864 1212 658S1624 388 1853 486V969H-100Z" fill="var(--gl-low)" opacity=".58"/>
      <path d="M-22 676C541 457 743 962 1242 703S1693 488 1814 566V969H-22Z" fill="url(#gl-ridge)" opacity=".68"/>
      <path d="M-50 745C557 467 802 1010 1255 759S1646 538 1814 611V969H-50Z" fill="var(--gl-low)" opacity=".8"/>
      <path d="M191 665C498 666 775 924 1242 703S1693 488 1814 566" fill="none" stroke="url(#gl-edge)" opacity=".54"/>
    </svg>
  </div>;
}

export function StartupGate({name,avatar,pin,clock,children,pending,interrupted,onBack,onExit}:{
  name:string;avatar:string;pin:boolean;clock:ReactNode;children:ReactNode;
  pending:boolean;interrupted:boolean;onBack:()=>void;onExit?:()=>void;
}){
  const [entry,setEntry]=useState(interrupted);
  const identity=useRef<HTMLDivElement>(null);
  const saved=useRef<DOMRect[]>([]);
  function advance(next:boolean){
    saved.current=Array.from(identity.current?.querySelectorAll(".gate-avatar,h1")??[],el=>el.getBoundingClientRect());
    setEntry(next);
  }
  useLayoutEffect(()=>{
    const from=saved.current;
    saved.current=[];
    if(!identity.current||motionReduced()||document.documentElement.matches("[data-performance=low],[data-no-motion]"))return;
    const clips=Array.from(identity.current.querySelectorAll(".gate-avatar,h1"),(el,i)=>{
      const was=from[i],now=was ? el.getBoundingClientRect() : undefined;
      const pose=was&&now?.width&&now.height?{
        translate:(was.left-now.left)+"px "+(was.top-now.top)+"px",
        scale:String(i===0?was.width/now.width:Math.min(1.4,Math.max(.72,was.height/now.height))),
        opacity:1
      }:{scale:".865",opacity:0,translate:"0 29px"};
      return el.animate([pose,{opacity:1,translate:"0 0",scale:"1"}],
        {duration:was?340:505,delay:was?0:i*64,fill:"backwards",easing:"cubic-bezier(.2,.84,.19,1)"});
    });
    const play=()=>clips.forEach(clip=>clip.play());
    if(identity.current.closest("[inert]")&&document.getElementById("calix-startup")){
      clips.forEach(clip=>clip.pause());
      document.addEventListener("calix:startup-interactive",play,{once:true});
    }
    return ()=>{
      document.removeEventListener("calix:startup-interactive",play);
      clips.forEach(clip=>clip.cancel());
    };
  },[entry]);
  const button=useRef<HTMLButtonElement>(null);
  const back=useRef(onBack);
  back.current=onBack;
  const cancel=()=>{if(!pending){back.current();advance(false)}};
  useLayoutEffect(()=>{
    const focus=()=>{if(!entry&&!document.querySelector("dialog[open]"))button.current?.focus({preventScroll:true})};
    if(document.getElementById("calix-startup"))document.addEventListener("calix:startup-interactive",focus,{once:true});
    else focus();
    const keys=(e:KeyboardEvent)=>{
      if(e.isComposing||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||
          document.hidden||document.querySelector("dialog[open], #root[inert], [popover]:popover-open"))return;
      if(entry){
        if(e.key==="Escape"&&!pending){e.preventDefault();back.current();advance(false)}
      }else if((e.key==="Enter" || e.key===" ") && !(e.target instanceof Element && e.target.closest("button"))){
        e.preventDefault();
        if(!e.repeat)advance(true);
      }
    };
    window.addEventListener("keydown",keys);
    return ()=>{
      document.removeEventListener("calix:startup-interactive",focus);
      window.removeEventListener("keydown",keys);
    };
  },[entry,pending]);
  return <section className="gate" data-entry={entry} data-pin={pin} aria-labelledby="unlock-title"
    onClick={e=>{if(!entry && e.target instanceof Element && !e.target.closest("button") && !document.querySelector("dialog[open]"))advance(true)}}>
    <Horizon/>
    <div className="gate-top"><img src="/assets/icons/calix.svg" width={31} height={31} alt=""/>
      <strong className="calix-wordmark">Calix</strong>
    </div>
    <div className="gate-layout">
      <div className="gate-identity" ref={identity}>
        <GatePhoto avatar={avatar} name={name}/>
        <h1 id="unlock-title" dir="auto" data-long={Array.from(name).length>14}>{name}</h1>
        {!entry?<button ref={button} className="gate-continue" type="button" onClick={()=>advance(true)}>
          <LockKeyhole size={17}/>{t(pin?"PIN 입력":"비밀번호 입력")}<ArrowRight size={18}/>
        </button>:<button type="button" className="quiet gate-back" onClick={cancel} disabled={pending}>
          <ArrowLeft size={17}/>{t("이전")}
        </button>}
      </div>
      {entry?<div className="gate-card">
        <div className="gate-card-caption"><LockKeyhole size={17}/>{t("Calix 잠금")}</div>
        {children}
      </div>:clock}
    </div>
    {!entry && onExit && <button type="button" className="quiet gate-exit" onClick={onExit}><Power size={16}/>{t("종료")}</button>}
  </section>
}
