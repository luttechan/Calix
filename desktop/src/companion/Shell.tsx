import { Suspense, lazy, Component, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Archive, EyeOff, Image, PanelsTopLeft, Settings2, Users, BookOpen, Laugh, Play } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { dragWindow } from "../windowDrag";
import { WindowControls } from "../WindowControls";
import { entrance } from "../glassScenes";
import { LinkControl, PublicButton } from "./Buddy";
import { useHost } from "./host";
import { Theatre } from "./StageContext";
import { MenuContext, MenuMute, useMenuSounds } from "./MenuSound";
import type { Destination } from "./policy";
import badge from "../../../asset/icons/companion.svg";
import "./shell.css";

const Stage=lazy(()=>import("./CompanionStage"));
const tabs=[
  ["home","동료",Users],["story","스토리",BookOpen],["comedy","리제트의 업무일지",Laugh],["gallery","갤러리",Image],
  ["archive","기록 보관소",Archive],["settings","설정",Settings2],
] as const;
class Boundary extends Component<{children:ReactNode; dismiss:()=>void}, {failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    return this.state.failed
      ? <div className="co-gate" role="alert"><p>{t("설치 파일 확인 필요")}</p>
          <button onClick={this.props.dismiss}>{t("Calix로 돌아가기")}</button></div>
      : this.props.children;
  }
}
function Gate({route}:{route:Destination}){
  const host=useHost();
  return <section className="co-gate">
    {host.hidden?<><EyeOff size={30}/><h2>{t("공공장소 모드")}</h2>
        {host.automatic&&<small>{t("자동 숨김 적용 중")}</small>}</>
      :host.link!=="verified"?<LinkControl/>
      :<button className="primary" onClick={()=>host.open(route)}><Play size={15}/>{t("이어 보기")}</button>}
    <button onClick={host.back}><ArrowLeft size={16}/>{t("Calix로 돌아가기")}</button>
  </section>;
}

export function CompanionShell({message}:{message?:string}){
  useLanguage();
  const host=useHost();
  const {surface,hidden,back,link,prefs,staging,open}=host;
  const live=!!surface&&!hidden&&!staging&&link==="verified";
  const { audio, events } = useMenuSounds(live);
  const frame=useRef<HTMLDivElement>(null);
  const main=useRef<HTMLElement>(null);
  const inside=!!surface;
  useLayoutEffect(()=>{
    if(!inside)return;
    const app=document.querySelector<HTMLElement>(".app-shell");
    const prior=document.activeElement;
    const wasInert=app?.inert;
    if(app)app.inert=true;
    frame.current?.focus({preventScroll:true});
    const leave=(event:KeyboardEvent)=>{
      if(event.key!=="Escape"||event.defaultPrevented||document.querySelector("dialog[open]"))return;
      event.preventDefault();
      audio.play("back");
      back();
    };
    window.addEventListener("keydown",leave);
    return ()=>{
      window.removeEventListener("keydown",leave);
      if(app)app.inert=!!wasInert;
      if(prior instanceof HTMLElement&&prior.isConnected)prior.focus({preventScroll:true});
    };
  },[inside,back,audio]);
  useLayoutEffect(()=>{
    main.current?.scrollTo(0,0);
    if(surface && live) return entrance(main.current,surface);
  },[surface,live]);
  if(!surface)return null;
  // Keep the lounge mounted during a cast change. Profiles and access changes still reset it.
  const stageKey=JSON.stringify([surface,host.scope,host.ganaUnlocked,host.vacant,
    surface==="home"||surface==="bond" ? null : prefs.resident]);
  const tab=["bond","room","orchard","map"].includes(surface)?"home":surface==="graduation"?"archive":
    ["world-end","genesis","return-route"].includes(surface)?"story":surface;
  return createPortal(<MenuContext.Provider value={audio}><div {...events} className="co-frame" ref={frame} tabIndex={-1}
    role="region" aria-label="Calix Companion" data-place={prefs.companionTheme||prefs.theme}>
    <header className="co-bar" onMouseDown={dragWindow}>
      <button type="button" className="co-return" data-co-cue="back" onClick={back} title={t("Calix로 돌아가기")} aria-label={t("Calix로 돌아가기")}>
        <ArrowLeft size={16}/><span>Calix</span>
      </button>
      <div className="co-brand"><img alt="" src={badge}/><b>Companion</b></div>
      {live&&<nav aria-label="Calix Companion">
        {tabs.map(([key,label,Icon])=><button key={key} type="button" aria-current={key===tab?"page":undefined}
          data-co-cue={surface===key?"silent":key==="comedy"?"diary":key}
          title={t(label)} aria-label={t(label)} onClick={()=>open(key)}><Icon size={16}/><span>{t(label)}</span></button>)}
      </nav>}
      <div className="co-gap" aria-hidden/>
      {live&&<MenuMute/>}
      <PublicButton/>
      <WindowControls/>
    </header>
    <main className="co-viewport" ref={main} data-screen={surface}>
      {live?<Theatre.Provider value={true}><Boundary dismiss={back}>
        <Suspense fallback={<span className="co-busy" role="status"><PanelsTopLeft size={24}/>{t("불러오는 중")}</span>}>
          <Stage key={stageKey} route={surface}/>
        </Suspense></Boundary></Theatre.Provider>
        :<Gate route={surface}/>}
    </main>
    {message&&live&&<div className="toast" role="status">{message}</div>}
  </div></MenuContext.Provider>,document.body);
}
