import { useEffect, useState } from "react";
import { Sparkles, EyeOff, Eye, Link2, Download, RefreshCw, ExternalLink, Trees, LampDesk, Check } from "lucide-react";
import { useHost } from "./host";
import { residents, availableBuddy, followsPet, type Resident, type Assistant } from "./policy";
import { rpc } from "../bridge";
import { t, useLanguage, locale } from "../i18n";
import { useRewards } from "../Study";
import { equippedPet, produce } from "../orchardPets";
import { FruitStamp, StudyPixelSprite } from "../PixelFruit";
import logo from "../../../asset/icons/companion.svg";
import clone from "../assets/orchard-genesis-clone-a.png";
import gana from "../assets/orchard-genesis-gana-a.png";
import lisette from "../assets/orchard-companion-lisette-facesalpha.webp";
import legacyPortrait from "../assets/orchard-companion-lisette-faces.webp";
import "./common.css";

const names={clone:"클로네",lisette:"리제트",gana:"가나",fruit:"짝꿍 과일",off:"표시 안 함"} as const;
export const nick=(a:Assistant)=>t(names[a]);
export function useBuddy(){
  const {prefs,actor}=useHost();
  const rewards=useRewards();
  const buddy=availableBuddy(prefs,rewards?.earnedTier??0,!!rewards?.grape);
  const {tier,grape}=followsPet(prefs) ? equippedPet(rewards)
    : {tier:Number(buddy)||0,grape:buddy==="grape"};
  return {actor,tier,grape,label:actor==="off"?"":actor==="fruit"?t(grape?"포도":produce[tier]):nick(actor)};
}
export function Face({actor,sleeping=false}:{actor:Resident;sleeping?:boolean}){
  const {fault,link,hidden,ganaUnlocked}=useHost();
  if(hidden||link!=="verified"||(actor==="gana"&&!ganaUnlocked))return null;
  return <span className="co-face" role="img" aria-label={nick(actor)} data-owner={actor} data-resting={sleeping||undefined}>
    <img key={actor} decoding="async" src={actor==="clone"?clone:actor==="lisette"?lisette:gana} draggable="false" alt="" onError={event=>{
      const image=event.currentTarget;
      if(actor==="lisette" && image.getAttribute("src")!==legacyPortrait) image.src=legacyPortrait;
      else fault();
    }}/>
  </span>;
}
export function Buddy({sleeping=false,still=false}:{sleeping?:boolean;still?:boolean}){
  const {tier,grape,actor,label}=useBuddy();
  if(actor==="off")return null;
  if(actor!=="fruit")return <Face actor={actor} sleeping={sleeping}/>;
  return <span role="img" aria-label={label} className="co-sprout">
    {still?<FruitStamp tier={tier} grape={grape}/>:<StudyPixelSprite tier={tier} grape={grape} sleeping={sleeping}/>}
  </span>;
}
export function PublicButton({long=false}:{long?:boolean}){
  const {toggle,prefs,automatic,ready}=useHost();
  const label=t("공공장소 모드");
  const on=automatic||prefs.publicMode;
  return <button type="button" title={label+" (Ctrl+Shift+P)"} className={long?"co-public":"icon-button co-public"} aria-label={label}
    disabled={!ready} aria-keyshortcuts="Control+Shift+P Meta+Shift+P" aria-pressed={on} onClick={toggle}>
    {on?<EyeOff size={17}/>:<Eye size={17}/>}{long&&label}
  </button>;
}
export function SceneChoice({companion=false}:{companion?:boolean}){
  const {prefs,change}=useHost();
  const current=companion?(prefs.companionTheme||prefs.theme):prefs.theme;
  return <div role="group" aria-label={t("배경 테마")} className="co-scenes">
    {([["orchard","별빛 과수원",Trees],["cottage","소꿉집",LampDesk]] as const).map(([key,label,Symbol])=>
      <button type="button" key={key} aria-pressed={current===key} data-option={key}
        onClick={()=>change(companion?{companionTheme:key}:{theme:key})}>
        <Symbol size={18}/>{t(label)}{current===key&&<Check size={16}/>}
      </button>)}
  </div>;
}
export function LinkControl(){
  const {prefs,check,change,busy,link,open,failure,install,progress,version}=useHost();
  const [problem,setProblem]=useState(false);
  const verified=link==="verified";
  const label=link==="outdated"?"Companion 업데이트 필요":link==="unlinked"?"연동 해제":link==="missing"?"미설치":verified?"연결됨":link==="unknown"?(busy?"확인 중":"미확인"):"설치 파일 확인 필요";
  const state=progress?.phase;
  const downloading=state==="downloading";
  const active=downloading||state==="checking"||state==="installing";
  const failed=!!progress&&!active;
  const step=downloading?"다운로드 중":state==="checking"?"설치 파일 확인 중":state==="installing"?"설치 중":label;
  const download=()=>{setProblem(false);void rpc("app.open",{page:"companion"}).catch(()=>setProblem(true))};
  return <section className="co-link">
    <header><img src={logo} alt=""/><div><strong>Calix Companion</strong><small role="status">{t(step)}{version && !active && <> · <bdi>{version}</bdi></>}{downloading&&!!progress?.total&&" "+Math.floor(100*progress.received/progress.total)+"%"}</small></div></header>
    <div className="co-tools">
     {verified?<button className="primary" onClick={()=>open(prefs.destination||"home")}><ExternalLink size={15}/>{t("Companion 열기")}</button>:
       link==="unlinked"?<button type="button" className="primary" onClick={()=>check(true)} disabled={busy}><Link2 size={15}/>{t("Companion 연결")}</button>:
       <button className="primary" type="button" disabled={busy} onClick={install}><Download size={15}/>{t(active?step:failed?"다시 시도":link==="outdated"?"Companion 업데이트":"Companion 설치하기")}</button>}
     {verified?<button type="button" onClick={()=>change({disconnected:true})}>{t("연동 해제")}</button>:
       <button type="button" disabled={busy} onClick={()=>check(link==="unlinked")}><RefreshCw size={14}/>{t("다시 확인")}</button>}
     {link==="unlinked"&&<button type="button" disabled={busy} onClick={install}>{t("재설치")}</button>}
    </div>
    {active&&<progress aria-label={t(step)} max={progress?.total||1} value={downloading&&progress?.total?progress.received:undefined}/>}
    {(failed||problem||failure)&&<div className="co-problem"><small role="alert">{t(state==="network"?"다운로드 실패":state==="failed"?"설치 실패":"설치 파일 확인 필요")}</small>
      <button type="button" className="text-button" onClick={download}>{t("직접 다운로드")}<ExternalLink size={13}/></button>
    </div>}
  </section>;
}
function Setting({text,value,set}:{text:string;value:boolean;set:(next:boolean)=>void}){
  return <label className="co-line menu-option"><strong>{t(text)}</strong><input role="switch" type="checkbox" checked={value} onChange={e=>set(e.target.checked)}/></label>;
}
export function AssistantSettings(){
  useLanguage();
  const {prefs:p,change,hidden,ready,error,retry,link,actor,automatic,ganaUnlocked}=useHost();
  const {tier,grape}=useBuddy();
  const reward=useRewards();
  const [preview,setPreview]=useState(false);
  useEffect(()=>{if(hidden)setPreview(false)},[hidden]);
  if(error)return <div className="glass settings-panel" role="alert">{t("이 기기의 어시스턴트 설정을 확인하세요.")}<button onClick={retry}>{t("다시 확인")}</button></div>;
  if(!ready)return <span role="status">{t("불러오는 중")}</span>;
  const catalog=[...produce.slice(0,(reward?.earnedTier??0)+1).map((_,n)=>String(n)),...(reward?.grape?["grape"]:[])];
  const choices:Assistant[]=link==="verified"?["fruit",...residents(ganaUnlocked),"off"]:["fruit","off"];
  const fruitName=t(grape?"포도":produce[tier]);

  return <section className="glass settings-panel co-config" data-setting="assistant">
    <h2><Sparkles size={19}/>{t("어시스턴트")}</h2>
    {!hidden&&<>
      <div className="co-people" role="group" aria-label={t("어시스턴트")}>
        {choices.map(v=><button type="button" key={v} data-actor={v} aria-label={v==="fruit"?nick(v)+" "+fruitName:nick(v)} aria-pressed={actor===v} onClick={()=>{
          setPreview(v!=="off");
          change(v!=="fruit"&&v!=="off"?{assistant:v,resident:v}:{assistant:v})
        }}>
          {v==="off"?<EyeOff size={25}/>:v==="fruit"?<FruitStamp tier={tier} grape={grape}/>:<Face actor={v}/>}
          <span>{nick(v)}</span>{v==="fruit"&&<small>{fruitName}</small>}
        </button>)}
      </div>
      <div className="co-row"><strong>{t("짝꿍 과일")}</strong><select aria-label={t("짝꿍 과일")} value={followsPet(p)?"auto":grape?"grape":String(tier)}
        disabled={!reward} onChange={e=>change(e.target.value==="auto"?{followPet:true}:{buddy:e.target.value,followPet:false})}>
        <option value="auto">{t("과수원 펫과 동일하게")}</option>
        {catalog.map(id=><option value={id} key={id}>{id==="grape"?t("포도"):"Lv. "+(Number(id)+1)+"  "+t(produce[Number(id)])}</option>)}
      </select></div>
      {(preview||actor!=="fruit")&&actor!=="off"&&<div className="co-example"><Buddy still/><span>{t("집중을 시작할까요?")}</span></div>}
    </>}
    <SceneChoice/>
    <LinkControl/>
    <div className="co-options">
      <Setting text="공공장소 모드" value={p.publicMode} set={publicMode=>change({publicMode})}/>
      {automatic&&<small role="status">{t("자동 숨김 적용 중")}</small>}
      <Setting text="외부 화면 연결 시 숨김" value={p.external} set={external=>change({external})}/>
      <Setting text="시간대별 숨김" value={p.autoTime} set={autoTime=>change({autoTime})}/>
      {p.autoTime&&<div className="co-tools">
        <input type="time" aria-label={t("시작 시각")} value={p.start} onChange={e=>{if(e.target.value)change({start:e.target.value})}}/>
        <span>–</span>
        <input type="time" aria-label={t("종료 시각")} value={p.end} onChange={e=>{if(e.target.value)change({end:e.target.value})}}/>
        {p.start===p.end&&<small>{t("시작과 종료 시각이 같습니다.")}</small>}
      </div>}
    </div>
    <div className="co-options">
      <Setting text="간단한 알림" value={p.plain} set={plain=>change({plain})}/>
      <Setting text="기기 음성으로 집중 종료 안내" value={p.voice} set={voice=>change({voice})}/>
    </div>
  </section>;
}
export function readNotice(text:string,volume:number){
  if(!("speechSynthesis" in window))return;
  const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith(locale().split("-")[0]));
  if(!voice)return;
  const cue=new SpeechSynthesisUtterance(text);
  cue.voice=voice;cue.lang=voice.lang;cue.volume=Math.max(0,Math.min(1,volume));
  window.speechSynthesis.speak(cue);
}
