import { Check, LockKeyhole, Play, Ticket } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t, useLanguage } from "./i18n";
import { useOriginalStory } from "./companion/host";
import { labels, landscapes, type FinalRoute, type RouteFinish, type RouteWorld } from "./RouteCinematic";
import type { RouteCompanion } from "./RouteReunion";
import { RelicPair } from "./GenesisRelics";
import { startRouteAudio } from "./routeScore";
import type { Destination } from "./AssistantSpaceMap";
import { StoryEntry } from "./genesis/storyEntry";
import { chapterCode, chapterTitle, gateFor, sectionsFor, chapterSubtitle } from "./genesis/chapters";
import { cover } from "./genesis/library";
import "./genesis/platform.css";

export { worlds } from "./RouteCinematic";
export type { FinalRoute, RouteFinish } from "./RouteCinematic";
type Props = {initialStage?:number;initialChapter?:number;world:RouteWorld;route:FinalRoute;destinations:Destination[];companion:RouteCompanion;cast?:ReactNode;cryingFruit?:ReactNode;finish:RouteFinish;onOpenOrchard:()=>void};

export function clearance(route:FinalRoute,stage:number) {
  const leg=route.legs[stage], complete=stage<route.done;
  const achieved = leg.goals.filter(goal => goal.value >= goal.target).length;
  const needsPair = stage===6;
  const waitingForPair = needsPair && !complete && (!route.relics.some(r=>r.id==="key"&&r.owned) || !route.relics.some(r=>r.id==="lock"&&r.owned));
  const required = leg.goals.length;
  const ready = stage===route.done && leg.ready && !waitingForPair && required>0 && achieved===required;
  return {leg,complete,achieved,needsPair,waitingForPair,required,ready};
}

export function FinalRouteMap(props:Props) {
  const {world,route}=props;
  const ganaUnlocked=useOriginalStory();
  const sections = sectionsFor(ganaUnlocked);
  const lang=useLanguage();
  const {first,count}=world;
  const initial=Math.min(first+count-1,Math.max(first,Math.min(props.initialStage??route.done,route.done)));
  const [chosen,setChapter]=useState<number>(()=>{
    const saved=props.initialChapter;
    return initial<route.done && saved!==undefined && sections[initial].includes(saved) ? saved : sections[initial][0];
  });
  const chapter=sections.slice(first,first+count).some(group=>group.includes(chosen))?chosen:sections[initial][0];
  const stage=gateFor(chapter,ganaUnlocked);
  const list=sections.slice(first,first+count).flat();
  const [playback,setPlayback] = useState<{audio?: AudioContext}>();
  const audio = useRef<AudioContext|undefined>(undefined);
  function release(){
    const sound=audio.current;
    audio.current=undefined;
    if(sound && sound.state!=="closed") window.setTimeout(()=>{
      if(sound.state!=="closed")void sound.close().catch(()=>{});
    },140);
  }
  useEffect(()=>release,[]);
  const {leg,complete,achieved,needsPair,waitingForPair,required,ready}=clearance(route,stage);
  const skipFirst=!complete&&chapter!==sections[stage][0];
  const status = complete ? "완료" : ready ? "진입 가능" : "잠김";
  const launchText=complete?"연출 다시 보기":stage>route.done||skipFirst?"이전 스테이지 완료 필요":ready?"진입":waitingForPair?"자물쇠와 열쇠 필요":"진입 조건 미달";
  function start(){
    if(playback || skipFirst || (!complete&&!ready))return;
    audio.current=startRouteAudio();
    setPlayback({audio:audio.current});
  }
  const title=(n:number)=>lang==="ko" ? chapterTitle(n,ganaUnlocked):t(chapterTitle(n,ganaUnlocked));
  return <section className={"gn-platform "+world.color} data-stage={stage} data-ready={ready||undefined}>
    <div className="gn-schedule">
      <div className="gn-departures">
        <header><span>{world.title}</span><b>{chapterCode(list[0])} — {chapterCode(list.at(-1)!)}</b></header>
        <nav className="gn-stations" aria-label={t("항로 선택")}>
          {list.map(n=>{
            const id=gateFor(n,ganaUnlocked);
            const access=clearance(route,id);
            const ok=access.complete || access.ready && n===sections[id][0];
            return <button type="button" key={n} onClick={()=>setChapter(n)} data-terminal={n}
              aria-pressed={chapter===n} data-finished={access.complete||undefined} data-pending={!ok||undefined}>
              <span>{chapterCode(n)}</span><i aria-hidden/><strong>{title(n)}</strong>
              {access.complete?<Check size={15} aria-label={t("완료")}/>:ok?<Play aria-label={t("진입 가능")} size={14}/>:<LockKeyhole aria-label={t("잠김")} size={14}/>}
            </button>;
          })}
        </nav>
        <footer><Ticket size={16} aria-hidden/> CALIX <span aria-hidden/> {t("최종장")}</footer>
      </div>
      <div className="gn-ticket" aria-live="polite" data-locked={!complete&&(!ready||skipFirst)||undefined}>
        <img key={chapter} className="gn-cover-art" alt="" src={cover(chapter,ganaUnlocked)||landscapes[stage]} draggable={false}/>
        <div className="gn-ticket-heading">
          <span>{chapterCode(chapter)}　{chapterSubtitle(chapter,ganaUnlocked)}</span>
          <h3>{title(chapter)}</h3>
        </div>
        <button type="button" className="route-launch" disabled={skipFirst||(!complete&&!ready)} onClick={start}>
          {complete||ready&&!skipFirst ? <Play size={16} aria-hidden/> : <LockKeyhole size={16} aria-hidden/>}
          {t(launchText)}
        </button>
      </div>
    </div>
    {needsPair&&<RelicPair items={route.relics}/>}
    <details className="gn-require" open={!complete} key={stage+"-"+complete}>
      <summary><span>{t("진입 조건")}<small>{t("전 항목 필수")}</small></span>
        <strong>{t(skipFirst?"잠김":status)}{!complete && <small>{achieved} / {required}</small>}</strong>
      </summary>
      <div className="gn-goals">{leg.goals.map(g=><div key={g.key} data-met={g.value>=g.target||undefined}>
        <span>{g.value>=g.target && <Check size={14} aria-hidden/>}{t(labels[g.key])}</span>
        <b>{g.value.toLocaleString()} / {g.target}</b>
        <progress aria-label={t(labels[g.key])} max={g.target} value={Math.min(g.value,g.target)}/>
      </div>)}</div>
    </details>
    {playback&&<StoryEntry audio={playback.audio} stage={stage} startChapter={chapter}
      route={route} destinations={route.destinations??props.destinations}
      close={()=>{release();setPlayback(undefined)}} finish={props.finish}/>}
  </section>;
}
