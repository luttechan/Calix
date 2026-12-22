import { useRealmLabel } from "./OmniumRealm";
import { ArrowRight, Check, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { destinationName, spacePictureUrl, type Destination } from "./AssistantSpaceMap";
import { Prologue, type Folio } from "./RoutePrologue";
import { CreationDay } from "./CreationDay";
import { ExpandingSky } from "./ExpandingSky";
import { t, useLanguage } from "./i18n";
import { PixelFruit } from "./PixelFruit";
import { archivePortrait, OmniumAchievement, RouteReunion, type RouteCompanion, useReunionPortrait } from "./RouteReunion";
import { RouteMemories } from "./RouteMemories";
import { usePlate } from "./usePlate";
import { PocketArt, type Souvenir } from "./PocketArt";
import { objectName } from "./memoryStories";
import "./memory-route.css";
import { cue, type RouteCue } from "./routeScore";
import lastTransmission from "./assets/orchard-route-silence.png";
import seedlight from "./assets/orchard-route-seedlight.png";
import farewell from "./assets/orchard-route-farewell.webp";
import lastOrchard from "./assets/orchard-route-orchard-twilight.webp";
import seedNotebook from "./assets/orchard-route-orchard-notebook.webp";
import shatteredOrchard from "./assets/orchard-route-orchard-shattered.webp";
import fallingObservatory from "./assets/orchard-route-falling-observatory.webp";
import brokenOrbits from "./assets/orchard-route-broken-orbits.webp";
import creation from "./assets/orchard-route-creation-hands.webp";
import brokenGate from "./assets/orchard-route-broken-gate.webp";
import fallingWeight from "./assets/orchard-route-falling-weight.webp";
import brokenMeasure from "./assets/orchard-route-broken-measure.webp";
import failingLamp from "./assets/orchard-route-failing-lamp.webp";
import fallingRoots from "./assets/orchard-route-falling-roots.webp";
import atmosphere from "./assets/orchard-route-torn-atmosphere.webp";
import breakingGalaxy from "./assets/orchard-route-breaking-galaxy.webp";
import redshift from "./assets/orchard-route-redshift.webp";
import extinction from "./assets/orchard-route-extinction.webp";
import horizon from "./assets/orchard-route-fading-horizon.webp";
import nothingness from "./assets/orchard-route-nothingness.webp";
import zero from "./assets/orchard-route-zero.webp";
import singularity from "./assets/orchard-route-bang.webp";
import deep from "./assets/orchard-route-deep.webp";
import lamps from "./assets/orchard-route-lamps.webp";
import waters from "./assets/orchard-route-waters.webp";
import earth from "./assets/orchard-route-earth.webp";
import shoals from "./assets/orchard-route-shoals.webp";
import likeness from "./assets/orchard-route-likeness.webp";
import sovereign from "./assets/orchard-route-sovereign.png";
import fateSeed from "./assets/orchard-route-fate-seed.png";
import { FateSeal } from "./FateSeal";
import firstStars from "./assets/orchard-route-creation-stars.webp";
import firstGarden from "./assets/orchard-route-creation-garden.webp";
import signal from "./assets/orchard-route-receiver.png";
import { RouteNotebook } from "./RouteNotebook";
import openNotebook from "./assets/orchard-route-notebook-open.png";
import { SeedEcho, type Relic } from "./GenesisRelics";
import homeward from "./assets/orchard-route-reentry.png";
import landing from "./assets/orchard-route-welcome.png";
import clearing from "./assets/orchard-route-clearing.png";

export { clearing as landingArt };
type Goal = { key: string; value: number; target: number };
export type FinalRoute = {
  bookmark?:Souvenir|null;
  done: number;
  recorded?: number;
  stops: string[];
  notebook?: {day:string;seconds:number}[];
  relics: Relic[];
  legs: { required: number; ready: boolean; goals: Goal[] }[];
  destinations?: Destination[];
  firstDay?: string | null;
  totalMinutes?: number;
  totalHours?: number;
};
export type RouteFinish = (stage: number, stops?: string[]) => Promise<void>;
export const stages = [
  ["최후의 적색편이", "RED LIMIT", redshift],
  ["무의 지평선", "THE FADING HORIZON", horizon],
  ["Nothingness", "Nothingness", nothingness],
  ["시공의 영점", "THE BIG BANG", zero],
  ["첫 별의 점화", "FIRST LIGHT", firstStars],
  ["태초의 정원", "THE FIRST GARDEN", firstGarden],
  ["지구의 반송파", "CARRIER ACQUIRED", signal],
  ["첫 나무 아래", "TOUCHDOWN", clearing],
] as const;
export const worlds = [
  { id:"world-end", name:"적색종말", color:"danger", title:"RISKY SECTOR", first:0, count:4 },
  { id:"genesis", name:"창세", color:"genesis", title:"GENESIS", first:4, count:2 },
  { id:"return-route", name:"귀환", color:"homebound", title:"HOMEWARD BOUND", first:6, count:2 },
] as const;
export type RouteWorld = (typeof worlds)[number];
const returnStart = worlds[2].first;
export function RouteChapterMark({stage, world}: {stage: number; world: RouteWorld}) {
  const current = stage - world.first;
  return <span className="route-chapter-mark">
    <span>{String(current + 1).padStart(2, "0")} / {String(world.count).padStart(2, "0")}</span>
    <span className="route-chapter-ticks" aria-hidden="true">
      {Array.from({length:world.count}, (_, i) => <i key={i} data-selected={i === current || undefined} />)}
    </span>
  </span>;
}
export const labels: Record<string, string> = {
  balanced:"집중 10분과 휴식 1분을 채운 날",
  terms:"시간표를 작성한 학기", rest:"1분 이상 휴식한 날", study:"10분 이상 집중한 날", care:"먹이 또는 쓰다듬기 일수",
  tasks:"학사 일정 및 체크리스트 완료", review:"10분 이상 복습한 날", bond:"어시스턴트 호감도 등급",
  finds:"수집품을 발견한 항로 지역", collection:"보유 아이템 종류", subjects:"집중한 학습 항목 종류",
  steady:"2시간 이상 집중한 날", checklist:"완료한 체크리스트", decor:"한 방에 배치한 가구 종류",
};

type Scene = {
  id: string;
  art?: string;
  duration?: number;
  sound?: RouteCue;
  text?: string;
  waypoint?: number;
  montage?: boolean;
  folio?: Folio;
  day?: 1|2|3|4|5|6|7;
};
const titles: Scene = { id:"title", duration:3200, sound:"warning" };
const opening = (folio:Folio):Scene => ({id:"prologue",folio,duration:6600,sound:folio==="light"?"incipit":"finis"});
const result: Scene = { id:"result" };
const destruction: Scene[] = [
  {id:"gate-collapse", art:brokenGate, duration:880, sound:"fracture"},
  {id:"falling-weight", art:fallingWeight, duration:760},
  {id:"observatory-collapse", art:fallingObservatory, duration:1200, sound:"fracture"},
  {id:"broken-measure", art:brokenMeasure, duration:2450, sound:"redshift"},
  {id:"failing-lamp", art:failingLamp, duration:830},
  {id:"orchard-collapse", art:shatteredOrchard, duration:2400, sound:"fracture"},
  {id:"falling-roots", art:fallingRoots, duration:900},
  {id:"broken-orbits", art:brokenOrbits, duration:1300, sound:"fracture"},
  {id:"torn-atmosphere", art:atmosphere, duration:1050},
  {id:"breaking-galaxy", art:breakingGalaxy, duration:1750, sound:"redshift"},
];
const timeline: Scene[][] = [
  [opening("ashes"),titles,
    {id:"record", art:redshift, duration:4600, sound:"archive"},
    {id:"redshift", art:redshift, duration:5400, sound:"redshift", text:"마지막 별빛이 멀어집니다."}, result],
  [titles, {id:"fading-horizon", art:horizon, duration:5200, sound:"redshift"},
    {id:"last-transmission", art:lastTransmission, duration:3900, sound:"lost", text:"마지막 교신이 끊겼습니다."},
    {id:"last-orchard", art:lastOrchard, duration:4500, sound:"knock", text:"평소처럼 노트를 꺼내자, 과일이 책상 위를 두 번 두드렸습니다."},
    {id:"memory-plea", art:seedNotebook, sound:"farewell"},
    {id:"seed", art:seedNotebook, duration:5800, sound:"seed", text:"과일은 노트 안쪽에 씨앗 하나를 밀어 넣었습니다."},
    {id:"imprint", art:seedNotebook, duration:4000, sound:"archive", text:"함께한 날들의 기억이 씨앗 속에 잠겼습니다."},
    {id:"farewell", art:farewell, duration:7000, sound:"farewell"},
    {id:"last-page", art:seedNotebook, duration:2400},
    ...destruction.map(shot => ({...shot, montage:true})),
    {id:"extinction", art:extinction, duration:7900, sound:"extinction", text:"마지막 별이 꺼졌습니다."}, result],
  [{id:"title", duration:3200},
    {id:"void-trace", art:nothingness, duration:3200}, {id:"nothing", duration:3500}, result],
  [opening("void"),titles, {id:"seal", art:seedlight, sound:"archive"},
    {id:"gather", art:seedlight, duration:2200, sound:"gather"},
    {id:"collapse", art:zero, duration:2600, sound:"collapse"}, {id:"singularity", duration:1850},
    {id:"creation", art:creation, duration:6200, sound:"creation"},
    {id:"expansion", art:singularity, duration:5100, sound:"expansion"},
    {id:"glow", art:singularity, duration:3500, sound:"stars"}, result],
  [opening("light"),{...titles,sound:"decree"},
    {id:"defy", art:sovereign, sound:"witness"},
    {id:"cut", art:sovereign, duration:2350, sound:"sever"},
    {id:"deep", day:1, art:deep, duration:6600, sound:"light"},
    {id:"vault", day:2, art:waters, duration:6100, sound:"waters"},
    {id:"landfall", day:3, art:earth, duration:8200, sound:"earth"},
    {id:"lamps", day:4, art:lamps, duration:6900, sound:"lights"},
    {id:"first-stars", art:firstStars, duration:6900, sound:"ignition",
      text:"어둠 속에서 첫 별이 빛납니다."}, result],
  [{...titles,sound:"decree"},
    {id:"shoals", day:5, art:shoals, duration:7600, sound:"life"},
    {id:"likeness", day:6, art:likeness, duration:9800, sound:"human"},
    {id:"rest", day:7, art:likeness, duration:6700},
    {id:"guard", art:fateSeed, sound:"witness"},
    {id:"release", art:fateSeed, duration:2650, sound:"shelter"},
    {id:"sowing", art:firstGarden, duration:3200, sound:"sowing"},
    {id:"new-world", art:firstGarden, duration:5200, sound:"valley", text:"새 정원의 흙에, 노트에 남은 씨앗을 심었습니다."},
    {id:"dawn", art:firstGarden, duration:6800, sound:"orchard", text:"처음 키웠던 토마토가 새 세계에서도 고개를 내밀었습니다."}, result],
  [{...titles,sound:"carrier"},
    {id:"echo", art:lastOrchard, duration:5300, sound:"knock", text:"여기서 같이 보낸 날들 있잖아. 다음 세상에도 가져가 줄래?"},
    {id:"align", art:seedNotebook, sound:"witness"},
    {id:"unseal", art:seedNotebook, duration:3050, sound:"deliver"},
    {id:"notebook", art:openNotebook, sound:"archive"},
    {id:"signal", art:signal, duration:4900, text:"지구에서 답이 왔습니다.", sound:"answer"},
    {id:"stops", art:signal}, result],
  [{...titles,sound:"carrier"},
    ...[0,1,2].map(waypoint=>({id:"waypoint",waypoint,duration:3350,sound:"crossing" as const})),
    {id:"returning", art:homeward, duration:4700, sound:"crossing"},
    {id:"hatch", art:clearing, duration:4200, sound:"touchdown"},
    {id:"land", art:landing, duration:6300, sound:"knock"},
    {id:"archive", art:archivePortrait, duration:6200, sound:"archive"},
    {id:"reunion", art:archivePortrait, sound:"orchard"}, {id:"achievement", art:archivePortrait, sound:"dawn"}],
];

function Reading({route}: {route: FinalRoute}) {
  const language = useLanguage();
  const minutes = route.totalMinutes ?? (route.totalHours ?? 0) * 60;
  const parts = [
    {label:"첫 학습일", value: route.firstDay ? new Intl.DateTimeFormat(language, {
      dateStyle: "medium", timeZone: "UTC",
    }).format(new Date(route.firstDay+"T00:00:00Z")) : undefined},
    {label:"누적 집중", value: minutes ? [
      minutes >= 60 ? t("{0}시간", [Math.floor(minutes / 60)]) : "",
      minutes % 60 ? t("{0}분", [minutes % 60]) : "",
    ].filter(Boolean).join(" ") : undefined},
  ];
  return <dl className="route-memory">
    {route.bookmark && <div className="memo-relic">
      <dt>{t("노트에 남긴 기념품")}</dt>
      <dd><PocketArt id={route.bookmark}/>{objectName(route.bookmark)}</dd>
    </div>}
    {parts.filter(part=>part.value).map(part=><div key={part.label}><dt>{t(part.label)}</dt><dd>{part.value}</dd></div>)}
  </dl>;
}

function RouteRecord({goals, required}: {goals: Goal[]; required: number}) {
  // Show the records that actually opened this gate; other goals remain on the map.
  const records=goals.filter(goal=>goal.value>=goal.target).slice(0, required);
  if(!records.length) return null;
  return <dl className="route-record">
    {records.map((goal,index)=><div key={goal.key} style={{"--record-delay": index*125+"ms"} as CSSProperties}>
      <dt><Check size={14} aria-hidden/>{t(labels[goal.key])}</dt><dd>{goal.value.toLocaleString()}</dd>
    </div>)}
  </dl>;
}

export function RouteCinematic({stage, world, route, destinations, cast, cryingFruit, companion, finish, close, audio, onOpenOrchard}: {
  stage: number; world: RouteWorld; route: FinalRoute; destinations: Destination[]; companion: RouteCompanion; cast?: ReactNode; cryingFruit?: ReactNode;
  finish: RouteFinish; close: () => void; audio?: AudioContext; onOpenOrchard: () => void;
}) {
  const realmLabel = useRealmLabel();
  const lang = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const seal = useRef<HTMLButtonElement>(null);
  const [index,setIndex] = useState(0);
  const [stops,setStops] = useState<string[]>(route.stops);
  const [muted,setMuted] = useState(false);
  const [saving,setSaving] = useState(false);
  const [failed,setFailed] = useState(false);
  const [outside,setOutside] = useState(document.hidden);
  const [held,setHeld]=useState(false);
  const paused=held || outside;
  const frozen=useRef(paused);
  const promise=usePlate(companion,stage===1?"promise":undefined);
  const recall=usePlate(companion,stage===returnStart+1?"recall":undefined);
  const replay = useRef(stage < route.done).current;
  const portrait = useReunionPortrait(companion,stage===returnStart+1);
  const scenes = timeline[stage];
  const scene = scenes[index];
  const duration = scene.id==="stops" && replay ? 500 : scene.duration;
  const advance = () => {
    setHeld(false);
    setIndex(previous=>previous === index ? Math.min(previous+1,scenes.length-1) : previous);
  };
  const closeFilm=()=>{
    if(!saving)close();
  };
  const waypoint = scene.waypoint == null ? undefined : destinations.find(item=>item.id===route.stops[scene.waypoint!]);
  const waypointArt = waypoint && spacePictureUrl(waypoint.id);
  const farewellPlate=scene.id==="farewell" && promise.url;
  const currentArt = (farewellPlate || scene.art) ?? waypointArt ?? (scene.id==="title" ? stages[stage][2] : scene.id==="waypoint" ? signal : undefined);
  const arrival = scene.id==="land";

  useEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{
    for (const {art} of scenes) {
      if (!art) continue;
      const image = new Image();
      image.src = art;
      void image.decode().catch(() => {});
    }
  },[scenes]);
  useEffect(()=>{
    const handleVisibility = () => setOutside(document.hidden);
    handleVisibility();
    document.addEventListener("visibilitychange",handleVisibility);
    return ()=>document.removeEventListener("visibilitychange",handleVisibility);
  },[]);
  useEffect(()=>{
    frozen.current=paused;
    if(audio && audio.state!=="closed") void (paused ? audio.suspend() : audio.resume()).catch(()=>{});
  },[audio,paused]);
  useEffect(()=>{
    if (scene.folio) seal.current?.focus({preventScroll:true});
    if (!duration) {
      seal.current?.focus({preventScroll:true});
      return;
    }
    let frame=0,elapsed=0,last=performance.now();
    const tick=(now:number)=>{
      if(!document.hidden && !frozen.current) elapsed+=Math.max(0,now-last);
      last=now;
      if(elapsed>=duration) advance();
      else frame=requestAnimationFrame(tick);
    };
    const resetTime = () => {last=performance.now();};
    document.addEventListener("visibilitychange",resetTime);
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",resetTime);};
  },[index, scene, replay]);
  useEffect(()=>{
    if(!audio || !scene.sound || muted || audio.state==="closed")return;
    return cue(audio,scene.sound);
  },[audio,scene,muted]);

  function toggleStop(id: string) {
    setStops(previous=>previous.includes(id) ? previous.filter(stop=>stop!==id) :
      previous.length<3 ? [...previous,id] : previous);
  }

  async function revealAchievement() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      if (!replay) await finish(stage);
      advance();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function collect() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      if(!replay) await finish(stage,stage===returnStart?stops:undefined);
      close();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  const knock = <span className="studio-knock" aria-hidden="true"><i/><i/></span>;
  return createPortal(<dialog ref={dialog} className={`route-film ${world.color}`}
    aria-label={t(stages[stage][0])} onCancel={event=>{event.preventDefault();event.stopPropagation();closeFilm();}}
    onKeyDown={event=>{
      if (!duration || event.key!==" " || event.altKey || event.ctrlKey || event.metaKey) return;
      if(event.target instanceof HTMLButtonElement && !event.target.classList.contains("route-pause"))return;
      event.preventDefault();event.stopPropagation();
      if(!event.repeat)setHeld(value=>!value);
    }}
    data-stage={stage} data-plate={!!farewellPlate || undefined} data-day={scene.day} data-scene={scene.id} data-montage={scene.montage} data-paused={paused || undefined}>
    <div className="route-frame" key={index} style={{"--scene-length":`${scene.duration ?? 0}ms`} as CSSProperties}>
      {scene.id==="gather" && <div className="gather-zero" style={{backgroundImage:`url("${zero}")`}}/>}
      {currentArt && <div className="route-shot" style={{backgroundImage:`url("${currentArt}")`}} />}
      {scene.day && <CreationDay day={scene.day}/>}
      {scene.folio && <Prologue id={scene.folio} buttonRef={seal} advance={advance}/>}
      {(scene.id==="defy" || scene.id==="guard" || scene.id==="cut" || scene.id==="release") &&
        <FateSeal seed={scene.id==="guard" || scene.id==="release"} broken={scene.id==="cut" || scene.id==="release"}
          seal={seal} advance={advance} />}
      {scene.id==="last-transmission" && <div className="gate-dead-air" aria-hidden="true"/>}
      {scene.id==="extinction" && <div className="route-dying-star" aria-hidden/>}
      <ExpandingSky scene={scene.id}/>
      {scene.id==="dawn" && <div className="route-dawn"><PixelFruit tier={0} grape={false} name={t("토마토")} fire={false}/></div>}
      {["imprint","align","unseal"].includes(scene.id) && <SeedEcho phase={scene.id}/>}
      {scene.id==="last-page" && <span className="memo-pressed" role="img" aria-label={objectName(route.bookmark||"pencil")}>
        <PocketArt id={route.bookmark||"pencil"}/>
      </span>}
      {scene.id==="align" && <button ref={seal} type="button" className="route-confirm echo-join"
        onClick={advance}>{t("맨 뒷장 펼치기")}</button>}
      {scene.id==="notebook" && <RouteNotebook days={route.notebook} buttonRef={seal} onNext={advance}/>}
      {scene.id==="echo" && <div className="route-cast route-fruit-farewell" inert>{cast}{knock}</div>}
      {scene.id==="signal" && <div className="homeward-pulses" aria-hidden="true"><i/><i/></div>}
      {scene.id==="hatch" && <div className="homeward-hatch" aria-hidden="true" />}
      {arrival && knock}
      {(scene.id==="last-orchard" || scene.id==="seed" || scene.id==="memory-plea") && <>
        <div className="route-cast route-fruit-farewell" inert>{scene.id==="last-orchard" ? <>{cast}{knock}</> : cryingFruit}</div>
        {scene.id==="seed" && <i className="route-seed" aria-hidden/>}
        {scene.id==="memory-plea" && <>
          <RouteMemories firstLight={route.done >= worlds[1].first} />
          <div className="route-memory-plea">
            <p>{t("여기서 같이 보낸 날들 있잖아. 다음 세상에도 가져가 줄래?")}</p>
            <button type="button" ref={seal} onClick={advance}>{t("계속")}<ArrowRight size={16} aria-hidden /></button>
          </div>
        </>}
      </>}
      {scene.id==="farewell" && <>
        {!farewellPlate && <div className="route-cast route-farewell-cast" inert>{cast}</div>}
        <div className="route-farewell-line">
          <strong>{t(companion.id==="gana"?"가나":"클로네 로랑")}</strong>
          <p>{t(companion.id==="gana"
            ? "그 씨앗은 가져가요. 우리가 돌아갈 곳을 하나는 남겨둬야죠."
            : "씨앗은 꼭 챙겨요. 다시 만나면, 다 키워 놓았는지 보러 갈 거예요.")}</p>
        </div>
      </>}
      {scene.id==="title" && (world.color==="genesis"
        ? <div className="fate-title">
          <span>{world.title}　{stage===world.first ? "I" : "II"}</span>
          <h2>{t(stages[stage][0])}</h2>
          <small>{stages[stage][1]}</small>
        </div>
        : world.color==="danger"
        ? <div className="route-threshold" style={{backgroundImage:`url("${stages[stage][2]}")`}}>
          <div className="route-threshold-type">
            <RouteChapterMark stage={stage} world={world} />
            <h2>{t(stages[stage][0])}</h2>
            {stages[stage][0]!==stages[stage][1] && <small>{stages[stage][1]}</small>}
          </div>
        </div>
        : <div className="route-alert"><small>{world.title}</small><strong>{stages[stage][1]}</strong></div>)}
      {(scene.id==="seal" || scene.id==="gather" || scene.id==="record") && <div className="route-seal" inert={scene.id==="gather"}>
        {scene.id==="record" && <div className="route-seal-ring" aria-hidden/>}
        <h2>{t("여기까지 가져온 기록")}</h2>
        <RouteRecord {...route.legs[stage]} />
        {scene.id!=="record" && <button className="route-confirm" ref={seal} onClick={advance}>{t("빛을 놓아주기")}<ArrowRight size={17}/></button>}
      </div>}
      {scene.id==="archive" && <Reading route={route}/>}
      {scene.id==="reunion" && <RouteReunion companion={companion} portrait={portrait} recollection={recall.url} cast={cast}
        pending={saving} failed={failed} onFinish={()=>void revealAchievement()}/>}
      {scene.id==="achievement" && <>
        {recall.url || portrait ? <img className="reunion-portrait" src={recall.url ?? portrait} alt=""/> : <div className="route-cast" inert>{cast}</div>}
        <div className="reunion-award"><OmniumAchievement reveal/><button type="button" onClick={()=>{close();onOpenOrchard();}}>{realmLabel("과수원으로")}</button></div>
      </>}
      {(scene.text || waypoint) && <div className="route-caption">
        {waypoint && <small>{String(scene.waypoint!+1).padStart(2,"0")} / 03</small>}
        <span>{waypoint ? destinationName(waypoint,lang) : t(scene.text!)}</span>
      </div>}
      {scene.id==="stops" && !replay && <section className="route-stops">
        <header><h2>{t("돌아가는 길에 들를 세 곳")}</h2><span>{stops.length} / 3</span></header>
        {stops.length>0 && <ol>{stops.map(id=>{
          const place=destinations.find(item=>item.id===id);
          return place && <li key={id}><button type="button" onClick={()=>toggleStop(id)}>
            {destinationName(place,lang)} <X size={13} aria-label={t("제거")}/></button></li>;
        })}</ol>}
        <div className="route-stop-options">{destinations.map(place=>{
          const order=stops.indexOf(place.id);
          return <button key={place.id} ref={place === destinations[0] ? seal : undefined} type="button" aria-pressed={order>=0}
            disabled={order<0 && stops.length===3} onClick={()=>toggleStop(place.id)}>
            {order>=0 && <span aria-hidden>{order+1} </span>}{destinationName(place,lang)}
          </button>;
        })}</div>
        <button className="route-confirm" disabled={stops.length!==3} onClick={advance}>{t("항로 확정")}<ArrowRight size={17}/></button>
      </section>}
      {scene.id==="result" && <div className="route-roll">
        <small>{stages[stage][1]}</small><h2>{t(stages[stage][0])}</h2>
        {stage===worlds[1].first-1 && <p>{t("첫 빛을 본 자")}　/　{t("태초의 하늘")}</p>}
        <button ref={seal} disabled={saving} onClick={()=>void collect()}>{t(failed?"다시 시도":replay?"닫기":"항해 기록 저장")}</button>
        {failed && <span role="alert">{t("기록을 저장하지 못했습니다.")}</span>}
      </div>}
    </div>
    {!!duration && <button type="button" className="route-pause" aria-pressed={held}
      aria-label={t(held?"연출 계속":"연출 일시정지")} title={t(held?"연출 계속":"연출 일시정지")}
      onClick={()=>setHeld(v=>!v)}>{held?<Play size={18}/>:<Pause size={18}/>}</button>}
    {audio && <button type="button" className="route-audio" aria-pressed={muted} aria-label={t("연출 음소거")}
      onClick={()=>setMuted(value=>!value)}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>}
    <button type="button" className="route-exit" disabled={saving} aria-label={t("닫기")} onClick={close}><X size={18}/></button>
  </dialog>,document.body);
}
