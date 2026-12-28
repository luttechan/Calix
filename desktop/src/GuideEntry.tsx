import { ArrowRight, Check, Compass, LoaderCircle, X } from "lucide-react";
import { Component, lazy, Suspense, useLayoutEffect, useRef, type ReactNode } from "react";
import { t, useLanguage } from "./i18n";
import { exitSurface, presentSurface } from "./glassScenes";
import type { LessonId } from "./guidePlan";
import "./guide-entry.css";

let load = () => import("./GuideBook");
let Book=lazy(load);

export function WelcomeChoice({login, start, account}:{
  login:()=>void; start:(guided:boolean)=>void; account:string;
}) {
  return <section className="guide-welcome">
    <div className="guide-showcase" aria-hidden>
      <div className="guide-desk">
        <svg viewBox="0 0 410 162" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="gw-sky" x1=".2" y1=".08" x2=".32" y2="1">
              <stop stopColor="#4a5596"/><stop offset=".47" stopColor="#d58daa"/><stop offset=".8" stopColor="#ffcc98"/>
            </linearGradient>
            <radialGradient id="gw-halo"><stop stopColor="#fff29b" stopOpacity=".95"/><stop offset="1" stopColor="#ffd181" stopOpacity="0"/></radialGradient>
          </defs>
          <path d="M0 0H410V162H0Z" fill="url(#gw-sky)"/>
          <circle cx="273" cy="87" r="77" fill="url(#gw-halo)"/>
          <circle cx="273" cy="87" r="20" fill="#fff3bf"/>
          <path d="M0 100L29 83L96 104L203 70L234 93L255 89L280 105L301 95L352 47L364 53L410 20V166H0" fill="#a87999"/>
          <path d="M0 72L110 97L186 89L236 105L265 108L322 102L374 74L410 77V165H0" fill="#635984"/>
          <path d="M123 118L340 113L277 150L190 146Z" fill="#eeb395"/>
          <path d="M0 104L126 107L237 130L287 135L337 117L390 85L410 80V165H0" fill="#353b66"/>
          <path d="M0 108L77 116L163 132L240 139L265 156L389 116L410 95V164H0" fill="#202745"/>
          <g fill="none" stroke="#fff6de" strokeLinecap="round" opacity=".84">
            <path d="M207 34q6 0 8 5q2-6 9-6m10-12q3 0 5 3q2-4 6-4m-47 30q3 0 5 3q1-4 5-4"/>
          </g>
        </svg>
        <b>07:30</b>
      </div>
      <div className="guide-swatch"><i/><i/><i/><i/><i/><i/><i/></div>
      <div className="guide-docket"><span><Check size={13}/></span><i/><em/></div>
    </div>
    <h1 id="calix-setup-title">{t("어떻게 시작할까요?")}</h1>
    <div className="guide-welcome-actions">
      <button type="button" className="primary" autoFocus onClick={()=>start(true)}>
        <Compass size={19}/>{t("안내와 함께 시작")}
      </button>
      <button type="button" onClick={()=>start(false)}>{t("안내 없이 시작")}<ArrowRight size={17}/></button>
    </div>
    <button type="button" className="quiet guide-existing" onClick={login}>{account}</button>
  </section>;
}

class Guard extends Component<{children:ReactNode},{error:boolean}>{
  state={error:false};
  static getDerivedStateFromError(){return {error:true}}
  render(){
    if(this.state.error)return <div className="guide-wait" role="alert">
      {t("화면을 불러오지 못했습니다.")}
      <button type="button" onClick={()=>{Book=lazy(load);this.setState({error:false})}}>{t("다시 시도")}</button>
    </div>;
    return this.props.children;
  }
}

export function GuideDialog({source, close, first=false}:{
  source:LessonId; close:(advance?:boolean)=>void; first?:boolean;
}) {
  useLanguage();
  const ref=useRef<HTMLDialogElement>(null);
  const leaving=useRef<Animation|null>(null);
  const exit=(advance=false,locate?:HTMLElement)=>{
    const el=ref.current;
    if(!el||leaving.current)return;
    const done=()=>{
      if(ref.current!==el)return;
      el.close();
      close(advance);
      if(locate)requestAnimationFrame(()=>markControl(locate));
    };
    const a=exitSurface(el);
    if(!a)return done();
    leaving.current=a;el.dataset.motionClosing="";
    void a.finished.then(done,done);
  };
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    presentSurface(el);
    return ()=>{leaving.current?.cancel();leaving.current=null;el.close()};
  },[]);
  return <dialog ref={ref} className="guide-dialog" aria-label={t("따라 해보기")} onCancel={e=>{
    e.preventDefault();e.stopPropagation();exit();
  }} onKeyDown={e=>{
    if(e.key==="F1")e.preventDefault();
    if(e.ctrlKey||e.metaKey){
      if(["s","k"].includes(e.key.toLowerCase()))e.preventDefault();
    }
  }}>
    <header className="guide-title">
      <Compass size={21}/><strong>{t("따라 해보기")}</strong>
      <span>{t("연습 내용은 저장되지 않습니다.")}</span>
      {first && <button className="quiet guide-skip" type="button" onClick={()=>exit(true)}>{t("바로 시작하기")}<ArrowRight size={15}/></button>}
      <button type="button" className="icon-button" aria-label={t("닫기")} onClick={()=>exit()}><X size={18}/></button>
    </header>
    <Guard><Suspense fallback={<div className="guide-wait" role="status"><LoaderCircle size={21} className="spin"/>{t("불러오는 중")}</div>}>
      <Book source={source} first={first} exit={exit}/>
    </Suspense></Guard>
  </dialog>;
}

// Re-find the real control after the guide closes. No synthetic click, no
// write access and no page remount. The original keyboard focus is restored
// by <dialog> when a landmark disappears, e.g. after the app locks.
function markControl(el:HTMLElement){
  if(!el.isConnected||el.closest("[hidden],[inert]")||document.querySelector("dialog[open]")||!el.offsetWidth)return;
  el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  const focus=el.matches("button,input,select,textarea,a[href],[tabindex]") ? el :
    el.querySelector<HTMLElement>("button:not(:disabled),input:not(:disabled),[tabindex='0']");
  focus?.focus({preventScroll:true});
  const end=new AbortController();
  el.classList.add("guide-here");
  const timer=window.setTimeout(clear,3800);
  function clear(){el.classList.remove("guide-here");clearTimeout(timer);end.abort()}
  for (const type of ["pointerdown","keydown","pagehide"])window.addEventListener(type,clear,{capture:true,signal:end.signal});
}
