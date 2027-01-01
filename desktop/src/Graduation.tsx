import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Film, Images, Play, RotateCcw } from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { dayStamp } from "./dateEra";
import { t, useLanguage } from "./i18n";
import { useHost } from "./companion/host";
import type { Graduation } from "./types";
import { LegacyGraduation } from "./LegacyGraduation";
import { type Binding } from "./ending/bookmark";
import { type Album, studioNames } from "./ending/credits";
import { dramaFor, initialHead, restore, type Playhead } from "./ending/script";
import { Theatre } from "./ending/Theatre";
import { Scrapbook } from "./ending/Scrapbook";
import { Artwork } from "./ending/Artwork";
import "./ending/cinema.css";

function ConfirmDate({close}:{close:()=>void}) {
  const {data,mutate}=useCalix();
  const [date, setDate]=useState("");
  const [confirmed, setConfirmed]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const gate=useRef(false);
  const today=new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul", year:"numeric", month:"2-digit", day:"2-digit",
  }).format(new Date());
  return <Modal title={t("졸업 여부 확인")} onClose={close} beforeClose={()=>!gate.current} className="graduation-prompt">
    <form onSubmit={async event=>{
      event.preventDefault();
      if (!confirmed || !date || gate.current) return;
      gate.current=true;
      setBusy(true);
      setError("");
      try {
        await mutate("graduation.confirm",{date,confirmed,context:data.plannerContext},{quiet:true,inlineError:true});
      } catch(reason) {
        setError(t((reason as Error).message||"저장하지 못했습니다."));
      } finally { gate.current=false;setBusy(false); }
    }}>
      <label>{t("졸업일")}
        <input type="date" required min="1900-01-01" max={today}
          value={date} onChange={event=>setDate(event.target.value)}/>
      </label>
      <label className="graduation-confirm">
        <input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
        {t("졸업했습니다.")}
      </label>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>{t("나중에")}</button>
        <button className="primary" disabled={busy || !confirmed || !date}>{t("졸업 기록 보기")}</button>
      </footer>
    </form>
  </Modal>;
}

type RecordState = Exclude<Graduation,{state:"available"}>;
type Screening = {head: Playhead; preview: boolean};

function Lobby({ending,binding,close}:{ending:RecordState; binding:Binding; close:()=>void}) {
  const {resident:cast} = binding;
  const story=dramaFor(cast);
  const [album, setAlbum]=useState<Album>();
  const [retry,reload]=useState(0);
  const [error, setError]=useState("");
  const [play, setPlay]=useState<Screening>();
  const [legacy, setLegacy]=useState(false);
  const [photos, setPhotos]=useState(false);
  const [restart, setRestart]=useState(false);
  const {ganaUnlocked,vacant}=useHost();
  useEffect(()=>{
    let live=true;
    setError("");
    rpc<Album>("graduation.album",binding).then(data=>{
      if(!live)return;
      if(cast==="gana" && !data.ganaUnlocked) throw new Error("어시스턴트를 확인하세요.");
      setAlbum({...data,ganaUnlocked:data.ganaUnlocked&&(ganaUnlocked||vacant)});
    }).catch(e=>{if(live)setError(t(e.message||"기록을 불러오지 못했습니다."))});
    return ()=>{live=false};
  },[binding,cast,retry,ganaUnlocked,vacant]);
  const lobby=()=>{
    setPlay(undefined);
    setPhotos(false);
    setLegacy(false);
    setRestart(false);
  };
  if(vacant)return album?<Scrapbook {...{album,cast}} snap={ending.snapshot} exit={close}/>:<Modal title={t("졸업 앨범")} onClose={close}>
    {error?<><span role="alert">{error}</span>{" "}<button type="button" onClick={()=>reload(n=>n+1)}>{t("다시 시도")}</button></>:t("불러오는 중")}
  </Modal>;
  if(legacy) return <LegacyGraduation close={lobby} resident={cast}/>;
  if(album && photos) return <Scrapbook {...{album,cast}} snap={ending.snapshot} exit={lobby}/>;
  if(album && play) return <Theatre {...{story,album,binding}} ending={ending}
    start={play.head} preview={play.preview} exit={saved=>{
      if(!play.preview) setAlbum({...album,head:saved});
      lobby();
    }}/>;
  const saved=album?.head;
  const resume=restore(story,saved||null);
  const start=()=>setPlay({head:initialHead(story.beats[0].line),preview:false});
  return <Modal title={t("졸업식")} onClose={close} className="graduation-lobby">
    <div className="film-jacket" dir="ltr" data-actor={cast}>
      <Artwork picture={{sheet:cast==="lisette"?"pov-lisette-gate":"pov-"+cast+"-key",
        size:1,cell:0}}/>
      <div><small>{cast==="gana"?"Gana":studioNames[cast]}</small><h2 lang="ko">{story.title}</h2>
        <time dateTime={binding.day}>{dayStamp(binding.day,". ")}</time>
      </div>
    </div>
    {error ? <div className="film-fault"><span role="alert">{error}</span>
      <button onClick={()=>reload(n=>n+1)}>{t("다시 시도")}</button></div>
      : !album ? <div className="film-wait" role="status">{t("불러오는 중")}</div>
      : restart ? <div className="film-restart">
        <p>{t("읽던 위치를 지우고 처음부터 볼까요?")}</p>
        <footer>
          <button type="button" onClick={()=>setRestart(false)}>{t("취소")}</button>
          <button className="primary" type="button" onClick={start}>{t("처음부터")}</button>
        </footer>
      </div> : <>
        <div className="film-pilot"><strong dir="auto">{ending.snapshot.nickname}</strong>
          <span>{t("우리들의 대학 생활")}</span></div>
        <div className="film-open">
          <button type="button" className="primary"
            onClick={()=>setPlay({head:resume,preview:false})}>
            <Play size={16} fill="currentColor"/>{t(saved?"이어 보기":"감상하기")}
          </button>
          {saved && <button type="button" onClick={()=>setRestart(true)}>
            <RotateCcw size={16}/>{t("처음부터")}
          </button>}
        </div>
        <div className="film-options">
          <button type="button" onClick={()=>setPhotos(true)}>
            <Images size={17}/>{t("졸업 앨범")}
          </button>
          <button type="button" onClick={()=>setPlay({head:initialHead(story.roll),preview:true})}>
            <Film size={17}/>{t("엔딩 크레딧")}
          </button>
        </div>
        <button type="button" className="film-legacy" onClick={()=>setLegacy(true)}>
          <span lang="en">Finis et Initium</span>
          <span>{t("이전 졸업 영상")}<ChevronRight size={13}/></span>
        </button>
      </>}
  </Modal>;
}

export function GraduationExperience() {
  useLanguage();
  const {data}=useCalix();
  const {open,prefs,ganaUnlocked,vacant}=useHost();
  const ending=data.graduation;
  const context=data.plannerContext||"";
  const day=ending && ending.state!=="available"?ending.snapshot.graduated_on:"";
  const resident=vacant?"gana":prefs.resident==="gana" && !ganaUnlocked ? "lisette" : prefs.resident;
  const close=()=>open("archive");
  const binding=useMemo(()=>({resident,day,context}),[resident,day,context]);
  if(!ending || data.security?.locked || (vacant && ending.state==="available"))return null;
  if(ending.state==="available") return <ConfirmDate key={context} close={close}/>;
  const locked=data.security?.policy.timetable && !data.security.unlocked.includes("timetable");
  return <Lobby key={JSON.stringify([context,day,resident,ganaUnlocked,!!locked])} {...{binding,ending,close}}/>;
}
