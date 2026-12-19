import { Check, LockKeyhole, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "./i18n";
import { RouteChapterMark, RouteCinematic, labels, stages, type FinalRoute, type RouteFinish, type RouteWorld } from "./RouteCinematic";
import type { RouteCompanion } from "./RouteReunion";
import { RelicPair } from "./GenesisRelics";
import { FinalRouteChart } from "./FinalRouteChart";
import redChart from "./assets/orchard-route-red-chart.webp";
import sovereign from "./assets/orchard-route-sovereign.png";
import { startRouteAudio } from "./routeScore";
import type { Destination } from "./AssistantSpaceMap";
import "./final-route.css";
import "./route-gate.css";
import "./genesis-gate.css";
import "./return-flight.css";

export { landingArt, worlds } from "./RouteCinematic";
export type { FinalRoute, RouteFinish } from "./RouteCinematic";
type Props = {initialStage?:number;world:RouteWorld;route:FinalRoute;destinations:Destination[];companion:RouteCompanion;cast?:ReactNode;cryingFruit?:ReactNode;finish:RouteFinish;onOpenOrchard:()=>void};
// A broken halo, a falling seed and a pair of leaves share the same radial dial.
function Sigil({world}: {world: RouteWorld}) {
  return <svg className="gate-sigil" viewBox="-56 -56 112 112" fill="none" stroke="currentColor" aria-hidden="true">
    <g className="gate-orbit">
      <circle r="45" strokeDasharray="54 7 3 6.68" /><circle r="40" strokeDasharray="1 4.236"/>
      {[0,90,180,270].map(degree => <path key={degree} transform={`rotate(${degree})`} d="M0 -55L4 -45L0 -35L-4 -45Z" fill="currentColor"/>)}
    </g>
    <circle r="31" opacity=".5"/>
    {world.color==="danger" ? <>
      <path d="M-14 -24A27 27 0 1 0 14 -24A21 21 0 1 1 -14 -24" fill="currentColor" stroke="none"/>
      <path d="M0 -29L4 -8L20 -3L4 0L0 13L-4 0L-20 -3L-4 -8Z" fill="currentColor"/>
    </> : world.color==="genesis" ? <>
      <ellipse rx="12" ry="28" transform="rotate(52)"/><ellipse rx="12" ry="28" transform="rotate(-52)"/>
      <path d="M0 -22Q1 0 20 0Q1 0 0 22Q-1 0 -20 0Q-1 0 0 -22" fill="currentColor"/>
    </> : <path d="M0 22Q-4 -4 21 -19Q21 4 0 4Q-13 6 -20 -12Q-1 -11 0 4M-12 21H12" strokeWidth="3"/>}
  </svg>;
}

export function FinalRouteMap(props:Props) {
  const {world,route}=props;
  const {first,count}=world;
  const [stage,setStage]=useState(Math.min(first+count-1,Math.max(first,Math.min(props.initialStage ?? route.done,route.done))));
  const [playback, setPlayback] = useState<{audio?: AudioContext}>();
  const audio = useRef<AudioContext | undefined>(undefined);
  function close() {
    if (audio.current && audio.current.state !== "closed") void audio.current.close().catch(()=>{});
    audio.current = undefined;
    setPlayback(undefined);
  }
  useEffect(() => () => {
    if (audio.current && audio.current.state !== "closed") void audio.current.close().catch(()=>{});
  }, []);
  function start() {
    if (playback || (!complete && !ready)) return;
    audio.current = startRouteAudio();
    setPlayback({audio: audio.current});
  }
  const leg=route.legs[stage], complete=stage<route.done;
  const achieved = leg.goals.filter(goal => goal.value >= goal.target).length;
  const needsPair = world.color==="homebound" && stage===first;
  const waitingForPair = needsPair && !complete && route.relics.some(item=>!item.owned);
  const required = leg.goals.length;
  const ready = stage === route.done && leg.ready && !waitingForPair && required > 0 && achieved === required;
  const status = complete ? "완료" : ready ? "진입 가능" : "잠김";
  return <section className={`route-final gate ${world.color}`} data-stage={stage} data-ready={ready || undefined}>
    <header className="gate-crown">
      <Sigil world={world}/>
      <div><span>{world.title}</span><h2>{t(world.name)}</h2></div>
      <div className="gate-rule" aria-hidden="true"/>
      <RouteChapterMark stage={stage} world={world}/>
    </header>
    <div className="route-world-layout" data-chart={world.color!=="homebound" || undefined}>
      {world.color!=="homebound" && <FinalRouteChart color={world.color} art={world.color==="danger" ? redChart : sovereign}
        first={first} route={route} stage={stage} onSelect={setStage}/>}
    <div className="route-plate">
      <div key={stage} className="gate-art" style={{backgroundImage:`url("${stages[stage][2]}")`}}/>
      <div className="route-stage-heading" key={"stage"+stage} aria-live="polite">
        <span className="gate-number">{["I","II","III","IV"][stage-first]}</span>
        <h3 className="route-stage-name">{t(stages[stage][0])}</h3>
        {stages[stage][0]!==stages[stage][1] && <span className="route-stage-latin">{stages[stage][1]}</span>}
      </div>
      <div className="route-plate-controls">
        {world.color==="homebound" && <nav aria-label={t("항로 선택")}>{Array.from({length:count},(_, index)=>first+index).map(n => <button type="button" aria-pressed={n===stage}
          key={n} onClick={()=>setStage(n)}>
          {route.done>n ? <Check size={14} aria-hidden/> : route.done<n || !route.legs[n].ready
            ? <LockKeyhole size={14} aria-hidden/> : <span className="route-available-dot" aria-hidden/>}
          {t(stages[n][0])}
        </button>)}</nav>}
        <button type="button" className="route-launch" disabled={!complete&&!ready} onClick={start}>
          {ready||complete ? <Play size={16} aria-hidden/> : <LockKeyhole size={16} aria-hidden/>}
          {t(complete?"연출 다시 보기":stage>route.done?"이전 스테이지 완료 필요":ready?"진입":waitingForPair?"자물쇠와 열쇠 필요":"진입 조건 미달")}
        </button>
      </div>
    </div>
    </div>
    {needsPair && <RelicPair items={route.relics}/>}
    <details className="route-manifest" open>
      <summary><span>{t("진입 조건")}<small>{t("전 항목 필수")}</small></span><strong>{t(status)}{!complete && <small>{achieved} / {required}</small>}</strong>
        <span className="gate-gems" aria-hidden="true">
          {Array.from({length:required},(_, n) => <i key={n} data-lit={leg.goals[n].value >= leg.goals[n].target || undefined}/>)}
        </span>
      </summary>
      <div className="route-goals">{leg.goals.map(g=><div key={g.key} data-met={g.value>=g.target || undefined}>
        <span>{g.value>=g.target && <Check size={14} aria-hidden/>}{t(labels[g.key])}</span>
        <b>{g.value.toLocaleString()} / {g.target}</b>
        <progress aria-label={t(labels[g.key])} max={g.target} value={Math.min(g.value,g.target)}/>
      </div>)}</div>
    </details>
    {playback && <RouteCinematic {...props} destinations={route.destinations ?? props.destinations} stage={stage} audio={playback.audio} close={close}/>}
  </section>;
}
