import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, Laugh, BookOpen, ChevronLeft, ChevronRight, Check, GalleryHorizontal, Heart,
  Home as RoomIcon, Archive, LockKeyhole, Play, Radio, Star, Telescope, Expand, Sprout, GraduationCap } from "lucide-react";
import { Modal, useCalix } from "../App";
import { useLanguage, t } from "../i18n";
import { rpc } from "../bridge";
import { invalidateMenuReads } from "../menuReads";
import type { Home } from "../AssistantHome";
import type { Action } from "../memoryTypes";
import { unseenPages } from "../memoryTypes";
import { MemoryDrawer } from "../MemoryDrawer";
import { AssistantDeparture } from "../AssistantDeparture";
import { AssistantBond, useAssistantBond, rankNames } from "../AssistantBond";
import { useFocus, OrchardHomePage, OrchardPage } from "../Study";
import { OrchardContentGate } from "../OrchardContent";
import { FinalRouteMap, worlds, type RouteFinish } from "../FinalRoute";
import { chapterTitle, chapterNames, chapterCode, sectionsFor, gateFor } from "../genesis/chapters";
import { picture, lisetteArtwork, lisetteAlbums, type PlayerForm } from "../genesis/library";
import { StoryEntry, storyClosed } from "../genesis/storyEntry";
import type { Plate } from "../genesis/stageDirections";
import { residents, type Destination, type Resident } from "./policy";
import { StoryButton } from "./episodes/StoryButton";
import { useHost, useOriginalStory } from "./host";
import { Face, nick, SceneChoice, PublicButton } from "./Buddy";
import cloneStars from "../assets/orchard-companion-clone-stars.png";
import cloneLamp from "../assets/orchard-companion-clone-lamp.png";
import lisetteStars from "../assets/orchard-companion-lisette-stars.webp";
import lisetteLamp from "../assets/orchard-companion-lisette-lamp.webp";
import ganaStars from "../assets/orchard-companion-gana-stars.png";
import ganaLamp from "../assets/orchard-companion-gana-lamp.png";
import cockpit from "../assets/orchard-companion-sky.png";
import { artwork, mountComedy } from "./comedyBook";
import { diaryEffects } from "./diaryEffects";
import { MenuVolume } from "./MenuSound";
import "./stage.css";
import "./comedy.css";

type Reading = {
  context:string;
  form:PlayerForm|null;
  after:"home"|"goodnight"|"done"|null;
  marks:{stage:number;chapter:number;line:number}[];
};
type View = {data:Home;record:Reading};
type Session = View & {write:(action:string,item?:unknown)=>Promise<void>};
const portraits={
  clone:{orchard:cloneStars,cottage:cloneLamp},
  lisette:{orchard:lisetteStars,cottage:lisetteLamp},
  gana:{orchard:ganaStars,cottage:ganaLamp},
} as const;
const albums:readonly Plate[][]=[
  ["orbit","bridge","lip"],["winter","bench","noNight"],["crown","memory","lord"],
  ["palm","roar","recover","outage"],["confession","tear","engine"],["call","hands","rupture"],
  ["tunnel","headlight","window"],["train","snow","pair","offer"],["dive","field","wind","water","valley"],
  ["hug","daybreak","city","together"],["ticket","running","meet","departed","morning","thanks"],
];
function portraitsFor(form:PlayerForm|null,done:number,unlocked:boolean){
  const plates=unlocked?albums:lisetteAlbums;
  return plates.flatMap((keys,i)=>gateFor(i+1,unlocked)>=done ? [] : keys.map(plate=>({
    url:picture(plate,form??undefined),title:chapterCode(i+1)+"   "+t(chapterTitle(i+1,unlocked))
  })).filter(img=>img.url));
}
function Title({label,children}:{label:string;children?:React.ReactNode}){
  return <header className="co-title"><h1>{t(label)}</h1>{children}</header>;
}
function Switch(){
  const {prefs,change,ganaUnlocked,vacant}=useHost();
  return <div className="co-choice" role="group" aria-label={t("동료")}>
    {residents(ganaUnlocked).map(id=><button key={id} type="button" aria-label={nick(id)} aria-pressed={!vacant&&prefs.resident===id}
      data-co-cue={!vacant&&prefs.resident===id?"silent":id} onClick={()=>change({resident:id})}><Face actor={id}/>{nick(id)}</button>)}
  </div>;
}
function Portrait({id,backdrop=false}:{id:Resident;backdrop?:boolean}){
  const {prefs,fault}=useHost();
  const scene=prefs.companionTheme||prefs.theme;
  const src=portraits[id][scene];
  const [shown,show]=useState({id,src});
  const pending=backdrop&&shown.src!==src;
  // Keep the decoded image (including its crop) until the next one is ready.
  return <>
    {pending&&<img className="co-portrait" key={shown.src} src={shown.src} data-who={shown.id} alt="" draggable="false"/>}
    <img className="co-portrait" key={src} src={src} data-who={id} alt="" draggable="false"
      style={pending?{visibility:"hidden"}:undefined}
      onLoad={pending?e=>{if(e.currentTarget.isConnected)show({id,src})}:undefined} onError={fault}/>
  </>;
}
function ChapterLink({state}:{state?:View}){
  const {open}=useHost();
  const ganaUnlocked=useOriginalStory();
  const sections=sectionsFor(ganaUnlocked);
  const route=state?.data.space.finalRoute;
  const record=state?.record;
  const next=route?.done??0;
  const mark=record?.marks.find(m=>m.stage===next)||record?.marks.at(-1);
  const [tail,setTail]=useState<"home"|"goodnight">();
  const after=ganaUnlocked&&record&&next===sections.length&&(record.after==="home"||record.after==="goodnight")?record.after:null;
  const chapter=after?(after==="home"?12:13):mark?.chapter??sections[Math.min(next,sections.length-1)][0];
  const label=after||mark?"이어 보기":next===sections.length?"다시 보기":"스토리";
  return <><button type="button" className="co-ticket" disabled={!state} aria-busy={!state||undefined}
    data-co-cue={after?"launch":"story"} onClick={()=>after?setTail(after):open("story")}>
    <img src={ganaUnlocked?cockpit:picture("lr-radio")} alt=""/>
    <div><small><BookOpen size={15}/>{t(label)}</small>
      <strong>{!state?"\u00a0":route?chapterCode(chapter)+"  "+t(chapterTitle(chapter,ganaUnlocked)):t("첫 출항")}</strong>
    </div><ArrowRight size={22}/>
  </button>
  {tail&&record&&<StoryEntry stage={sections.length-1} after={{scene:tail,context:record.context}}
    close={()=>setTail(undefined)} pass={()=>setTail(undefined)}/>}</>;
}
function Lounge({state,bondOnly,unseen}:{state?:View;bondOnly:boolean;unseen?:boolean}){
  const {prefs,open}=useHost();
  const id=prefs.resident;
  const {notify}=useCalix();
  const focus=useFocus();
  const bond=useAssistantBond(id,focus?.phase==="focus"?Math.floor(focus.elapsed/60):-1,notify);
  const record=bond.state;
  return <div className="co-lounge">
    <section className="co-landing" data-who={id}>
      <Portrait id={id} backdrop/>
      <div className="co-shade"/>
      <div className="co-hello">
        <Switch/>
        <div className="co-titlecard">
          <small>{id==="clone"?"CLONÉ LAURENT":id==="lisette"?"LISETTE ROCHER":"GANA"}</small>
          <h1>{t(id==="clone"?"클로네 로랑":id==="lisette"?"리제트 로셰":"가나")}</h1>
          <span className="co-callname">
            {id==="clone"&&t("캘릭스 호 조종 및 항법")}
            {id==="gana"&&t("개인 학습 지원")}
            {id==="lisette"&&<>{t("리제")} <i aria-hidden="true"/> {t("항법 보조 및 통신")}</>}
          </span>
          <div className="co-bondline" aria-busy={!record&&!bond.failed||undefined}>
            {record&&<><Heart size={16} fill="currentColor"/>{t(rankNames[record.rank-1])}</>}
          </div>
        </div>
        <div className="co-mode">
          <StoryButton assistant={id}/>
          <button type="button" data-co-cue={bondOnly?"home":"bond"} onClick={()=>open(bondOnly?"home":"bond")}><Heart size={16}/>{t(bondOnly?"동료":"호감도")}</button>
          <button type="button" data-co-cue="orchard" onClick={()=>open("orchard")}><Sprout size={16}/>{t("별빛 과수원")}</button>
          <button type="button" data-co-cue="room" onClick={()=>open("room")}><RoomIcon size={16}/>{t("소꿉집")}</button>
        </div>
      </div>
    </section>
    {bondOnly?<div className="co-bondcard"><AssistantBond key={id} assistant={id} name={nick(id)} bond={bond}/></div>:
    <div className="co-lounge-foot">
      <ChapterLink state={state}/>
      <button className="co-special" type="button" data-co-cue="diary" onClick={()=>open("comedy")}>
        <Laugh/><div><small>EP. 01</small><strong>{t("리제트의 업무일지")}</strong></div><ChevronRight size={18}/>
      </button>
      <button data-co-cue="archive" onClick={()=>open("archive")}><Archive/><div><small>{t("기록 보관소")}</small>
        <strong>{t("추억 서랍")}{unseen&&<em aria-label={t("새 소식")}/>}</strong></div><ChevronRight size={18}/></button>
      <button data-co-cue="gallery" onClick={()=>open("gallery")}><GalleryHorizontal/><div><small>{t("갤러리")}</small>
        <strong>{t("일러스트")}</strong></div><ChevronRight size={18}/></button>
    </div>}
  </div>;
}
function Gallery({data,record}:View){
  const [index,set]=useState<number>();
  const {ganaUnlocked}=useHost();
  const cast=residents(ganaUnlocked);
  const original=useOriginalStory();
  const photos=[
    ...cast.map(id=>({title:nick(id)+" / "+t("별빛 과수원"),url:portraits[id].orchard})),
    ...cast.map(id=>({title:nick(id)+" / "+t("소꿉집"),url:portraits[id].cottage})),
    ...portraitsFor(record.form,data.space.finalRoute?.done??0,original),
  ];
  const current=index!==undefined&&photos[index];
  const shift=(step:number)=>set(i=>((i??0)+step+photos.length)%photos.length);
  return <section className="co-section">
    <Title label="갤러리"><small>{String(photos.length).padStart(2,"0")}</small></Title>
    <div className="co-thumbs">
      {photos.map(({url,title},i)=><button type="button" key={url} data-co-cue="photo" onClick={()=>set(i)}>
        <img src={url} loading="lazy" decoding="async" alt=""/><span>{title}<Expand size={13}/></span>
      </button>)}
    </div>
    {current&&<Modal title={current.title} className="co-lightbox" wide onClose={()=>set(undefined)}>
      <div className="co-photo" onKeyDown={e=>{
        if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();shift(e.key==="ArrowLeft"?-1:1)}
      }}>
        <img src={current.url} alt={current.title} draggable="false"/>
        <footer><button type="button" aria-label={t("이전")} data-co-cue="prevPhoto" onClick={()=>shift(-1)}><ChevronLeft size={18}/></button>
          <span>{(index??0)+1} / {photos.length}</span>
          <button autoFocus type="button" aria-label={t("다음")} data-co-cue="nextPhoto" onClick={()=>shift(1)}><ChevronRight size={18}/></button>
        </footer>
      </div>
    </Modal>}
  </section>;
}
function TheatreSchedule({data,record,write}:Session){
  const {prefs,open}=useHost();
  const {notify}=useCalix();
  const route=data.space.finalRoute;
  const [launch,setLaunch]=useState(false);
  const [tail,replay]=useState<"home"|"goodnight">();
  const [saving,setSaving]=useState(false);
  const [ended,passed]=useState(false);
  const access=worlds.filter(w=>!!route&&route.done>=w.first);
  const mark=record.marks.find(m=>m.stage===route?.done)||record.marks.at(-1);
  const {surface}=useHost();
  const ganaUnlocked=useOriginalStory();
  const target=access.find(w=>w.id===surface);
  const [active,show]=useState(target?Math.min(route?.done??0,target.first+target.count-1):mark?.stage??Math.min(route?.done??0,7));
  const world=access.find(w=>w.first<=active&&active<w.first+w.count)??access.at(-1);
  const destinations=data.space.chapters.flatMap(c=>c.destinations);
  const departure=data.space.departureWatched||data.space.departurePending;
  const finish:RouteFinish=async(stage,stops)=>{
    await write("world_end",{stage,stops});
    invalidateMenuReads("focus.achievements");
    window.dispatchEvent(new Event("calix:focus-rewards-changed"));
  };
  const closeLaunch=async()=>{
    if(saving)return;
    setSaving(true);
    try{
      if(!data.space.departureWatched)await write("space_departure");
      setLaunch(false);
    }catch{notify(t("다시 시도"),true)}
    finally{setSaving(false)}
  };
  return <section className="co-section co-stories">
    <Title label="스토리"><Switch/></Title>
    <nav className="co-sectors" aria-label={t("항로 선택")}>
      <StoryButton assistant={prefs.resident}/>
      <button type="button" data-co-cue="diary" onClick={()=>open("comedy")}><Laugh size={16}/>{t("리제트의 업무일지")}</button>
      {departure&&<button type="button" data-co-cue="launch" onClick={()=>setLaunch(true)}><Radio size={16}/>
        {t(data.space.departureWatched?"첫 출항 다시 보기":"첫 출항")}</button>}
      {access.map(w=><button key={w.id} className={"route-tab "+w.color} aria-pressed={world?.id===w.id}
        type="button" onClick={()=>show(Math.min(w.first+w.count-1,route?.done??w.first))}>{t(w.name)}</button>)}
      {ganaUnlocked&&route?.done===8&&record.after&&<>
        <button data-co-cue="launch" onClick={()=>replay("home")}><Play size={14}/>{t(chapterNames[12])}</button>
        {(record.after!=="home"||ended)&&<button data-co-cue="launch" onClick={()=>replay("goodnight")}><Play size={14}/>{t(chapterNames[13])}</button>}
      </>}
    </nav>
    {route&&world?<FinalRouteMap key={world.id} world={world} route={route} initialStage={active}
      initialChapter={record.marks.find(m=>m.stage===active)?.chapter}
      companion={{id:prefs.resident}} finish={finish} destinations={destinations} onOpenOrchard={()=>open("orchard")}/>:
      <div className="co-prologue">
        <img src={ganaUnlocked?cockpit:picture("lr-radio")} alt=""/>
        <div><Telescope size={30}/><h2>{t("별의 항로")}</h2>
          <span><LockKeyhole size={14}/>{t("적색종말")}　Lv. 30</span>
          <button type="button" data-co-cue="archive" onClick={()=>open("archive")}>{t("추억 서랍")}<ArrowRight size={16}/></button>
        </div>
      </div>}
    {launch&&<Modal title={t("첫 출항")} wide className="home-departure-dialog" onClose={()=>{if(!saving)setLaunch(false)}}>
      <AssistantDeparture room={prefs.resident} pending={saving} replay={data.space.departureWatched}
        destination={destinations.find(d=>d.id===data.space.current)??destinations[0]??{id:"rima-caeli"}}
        onFinish={()=>void closeLaunch()}/>
    </Modal>}
    {tail&&<StoryEntry stage={7} after={{scene:tail,context:record.context,encore:record.after==="done"||tail==="home"&&record.after!=="home"}}
      close={()=>replay(undefined)} pass={()=>{if(tail==="home")passed(true);replay(undefined)}}/>}
  </section>;
}
function ArchiveView({data,write}:Session){
  const {prefs,open}=useHost();
  const {data:snapshot}=useCalix();
  const [busy,setBusy]=useState(false);
  const act:Action=async(action,item)=>{
    if(busy)return false;
    setBusy(true);
    try{await write(action,item);return true}
    catch{return false}finally{setBusy(false)}
  };
  return <section className="co-section co-archive">
    <Title label="기록 보관소"><Switch/></Title>
    {snapshot.graduation&&<div className="co-sectors co-events"><button type="button" data-co-cue="launch" onClick={()=>open("graduation")}><GraduationCap size={16}/>{t(snapshot.graduation.state==="completed"?"졸업 엔딩 다시 보기":"졸업 기록")}</button></div>}
    <div className="glass"><MemoryDrawer data={data.memories} cast={{id:prefs.resident}} busy={busy} write={act}/></div>
  </section>;
}
function Preferences(){
  const {link,change,error,retry,back,version}=useHost();
  return <section className="co-section co-settings">
    <Title label="설정"/>
    <div className="glass">
      <div><h2>{t("동료")}</h2><Switch/></div>
      <div><h2>{t("배경 테마")}</h2><SceneChoice companion/></div>
      <MenuVolume/>
      <div><h2>{t("공공장소 모드")}</h2><PublicButton long/></div>
      <div><h2>Calix</h2><div className="co-tools">
        {link==="verified"&&<small><Check size={14}/>{t("연결됨")}</small>}
        <button type="button" data-co-cue="back" onClick={back}><ArrowLeft size={15}/>{t("Calix로 돌아가기")}</button>
        <button type="button" data-co-cue="silent" onClick={()=>change({disconnected:true})}>{t("연동 해제")}</button></div>
      </div>
      {error&&<p role="alert">{t("이 기기의 어시스턴트 설정을 확인하세요.")}<button type="button" data-co-cue="sync" onClick={retry}>{t("다시 확인")}</button></p>}
      <small>Calix Companion{version && <>　<bdi>{version}</bdi></>}</small>
    </div>
  </section>;
}
function Library({route}:{route:Destination}){
  const {prefs,vacant}=useHost();
  const {data}=useCalix();
  const resident=vacant?"vacant":prefs.resident;
  const storyRoute=useOriginalStory()?"original":"lisette";
  const [view,read]=useState<View & {owner:string;branch:string}>();
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  const current=useRef(0);
  useEffect(()=>{
    // The home epilogue lives outside the library, so the route need not change.
    const reread=()=>retry(value=>value+1);
    window.addEventListener(storyClosed,reread);
    return ()=>window.removeEventListener(storyClosed,reread);
  },[]);
  useEffect(()=>{
    let live=true;
    const seq=++current.current;
    setFailed(false);
    void Promise.all([
      rpc<Home>("focus.home.read",{assistant:resident,context:data.plannerContext}),
      rpc<Reading>("focus.genesis.library",{route:storyRoute}),
    ]).then(([home,record])=>{
      if(!live||current.current!==seq)return;
      if(data.plannerContext!==record.context){setFailed(true);return}
      read({data:home,record,owner:resident,branch:storyRoute});
    },()=>{if(live)setFailed(true)});
    return ()=>{live=false;current.current++};
  },[resident,storyRoute,data.plannerContext,attempt]);
  const write=useCallback(async(action:string,item?:unknown)=>{
    const seq=++current.current;
    const next=await rpc<Home>("focus.home.interact",{assistant:resident,action,item,context:data.plannerContext});
    if(current.current===seq)read(v=>v&&({...v,data:next}));
  },[resident,data.plannerContext]);
  if(failed)return <div className="co-gate" role="alert">{t("기록을 불러오지 못했습니다.")}
    <button type="button" data-co-cue="sync" onClick={()=>retry(i=>i+1)}>{t("다시 시도")}</button></div>;
  const sameStory=view&&view.branch===storyRoute&&view.record.context===data.plannerContext;
  if(route==="home"&&view)return <Lounge state={sameStory?view:undefined} bondOnly={false}
    unseen={!!(sameStory&&view.owner===resident&&unseenPages(view.data.memories))}/>;
  if(!sameStory||view.owner!==resident)return <span className="co-busy" role="status"><Star size={19}/>{t("불러오는 중")}</span>;
  if(route==="story"||worlds.some(w=>w.id===route))return <TheatreSchedule {...view} write={write}/>;
  if(route==="archive"||route==="graduation")return <ArchiveView {...view} write={write}/>;
  if(route==="gallery")return <Gallery {...view}/>;
  return null;
}
const comicPlates=Object.fromEntries(artwork.map(id=>[id,lisetteArtwork(id)]));
function Comedy(){
  const ref=useRef<HTMLDivElement>(null);
  const language=useLanguage();
  const {data}=useCalix();
  useEffect(()=>{
    if(!ref.current)return;
    return mountComedy(ref.current,comicPlates,"calix.comedy.1."+data.plannerContext,t,diaryEffects(t));
  },[language,data.plannerContext]);
  return <section className="lr-library"><h1>{t("리제트의 업무일지")}</h1><div ref={ref}/></section>;
}
function Crew(){
  const {open,change}=useHost();
  const {data}=useCalix();
  return <section className="co-section">
    <Title label="동료"/>
    <div className="co-roster">
      {residents(false).map(id=><button key={id} type="button" className="glass" data-co-cue={id}
        onClick={()=>{change({resident:id});open("home")}}>
        <Portrait id={id}/><strong>{nick(id)}</strong>
      </button>)}
    </div>
    <div className="co-sectors co-events">
      <button type="button" onClick={()=>open("orchard")}>{t("별빛 과수원")}</button>
      <button type="button" onClick={()=>open("room")}>{t("소꿉집")}</button>
      {data.graduation && data.graduation.state!=="available" && <button type="button" data-co-cue="photo"
        onClick={()=>open("graduation")}>{t("졸업 앨범")}</button>}
    </div>
  </section>;
}
export default function CompanionStage({route}:{route:Destination}){
  useLanguage();
  const {open,vacant}=useHost();
  if(route==="settings")return <Preferences/>;
  if(route==="comedy")return <Comedy/>;
  if(route==="orchard")return <OrchardContentGate title={t("별빛 과수원")}><OrchardPage onOpenMap={()=>open("map")}/></OrchardContentGate>;
  if(route==="room"||route==="map")return <OrchardContentGate title={t("소꿉집")}>
     <OrchardHomePage initialView={route} onOpenOrchard={()=>open("orchard")}/>
  </OrchardContentGate>;
  if(vacant && route!=="gallery")return <Crew/>;
  if(route==="bond")return <Lounge bondOnly/>;
  return <Library route={route}/>;
}
