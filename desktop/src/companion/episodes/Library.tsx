import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Check, ChevronRight, LockKeyhole, Play, RotateCcw, X } from "lucide-react";
import { t } from "../../i18n";
import { useHost } from "../host";
import { Face } from "../Buddy";
import { catalog, episodes, loadEpisode, readBookmark, routes, type Bookmark, type Route, type Script } from "./book";
import { InsetImage } from "./Plates";
import { Reader } from "./Reader";
import "./episodes.css";
import "./inserts.css";

type Session = { book:Script; at:Bookmark; saveKey:string };
const volatile = new Map<string,string>();
function restore(key:string) {
  try { return volatile.get(key) ?? localStorage.getItem(key); }
  catch { return volatile.get(key) ?? null; }
}
function save(key:string, mark:Bookmark) {
  const json=JSON.stringify(mark);
  try { localStorage.setItem(key,json); volatile.delete(key); return true; }
  catch { volatile.set(key,json); return false; }
}

export default function Library({initial,close}:{initial:Route;close:()=>void}) {
  const {scope,storyKey,ganaUnlocked,hidden,link}=useHost();
  const [route,select] = useState(initial);
  const [session,setSession] = useState<Session>();
  const [reading,read] = useState(false);
  const [failed,setFailed] = useState(false);
  const [revision,retry] = useState(0);
  const [unsaved,warn] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cover = useRef<HTMLButtonElement>(null);
  const allowed = !!scope && !hidden && link==="verified" && routes(ganaUnlocked).includes(route);
  const saveKey="calix.companion.main.1."+route+"."+(storyKey || scope);
  const current = session?.saveKey===saveKey ? session : undefined;
  const info = catalog[route];
  const art = route==="clone"?"c-chair":"g-letter";
  useLayoutEffect(()=>{
    const el=dialog.current;
    if(!el)return;
    el.showModal();
    return ()=>{el.close();};
  },[allowed]);
  useEffect(()=>{
    let disposed=false;
    if(!allowed)return;
    setFailed(false);
    void loadEpisode(route,1,ganaUnlocked).then(book=>{
      if(disposed)return;
      warn(volatile.has(saveKey));
      setSession({book, at:readBookmark(book,restore(saveKey)),saveKey});
    }).catch(()=>{ if(!disposed)setFailed(true); });
    return ()=>{disposed=true};
  },[route,saveKey,allowed,ganaUnlocked,revision]);
  if (!allowed) return null;
  const at=current?.at;
  const continuing=!!current && current.at.line>7 && current.at.line<current.book.last;
  const finish=()=>{
    read(false);
    requestAnimationFrame(()=>cover.current?.focus({preventScroll:true}));
  };
  const update=(mark:Bookmark)=>{
    if (!current) return;
    warn(!save(current.saveKey,mark));
    setSession({...current,at:mark});
  };
  const start=(restart=false)=>{
    if(!current)return;
    if (restart || current.at.line===current.book.last)
      update({line:7,picks:[],read:current.at.read});
    read(true);
  };
  return createPortal(<dialog ref={dialog} aria-label={t("메인 스토리")} className="ep-library"
    data-route={route} data-reading={reading} lang="ko" dir="ltr"
    onCancel={e=>{e.preventDefault(); e.stopPropagation(); if(reading)finish();else close();}}>
    {reading && current ? <Reader {...current} unlocked={ganaUnlocked} update={update} leave={finish} unsaved={unsaved}/> :
    <div className="ep-books">
      <div className="ep-head">
        <h2><BookOpen/>{t("메인 스토리")}</h2>
        <div className="ep-routes">{routes(ganaUnlocked).map(id=>
          <button type="button" key={id} aria-pressed={id===route} onClick={()=>select(id)}>
            <Face actor={id}/>{catalog[id].name}
          </button>)}</div>
        <button type="button" className="ep-round" aria-label={t("닫기")} onClick={close}><X/></button>
      </div>
      <div className="ep-shelf">
        <section className="ep-cover" key={route}>
          <InsetImage art={art}/>
          <div className="ep-serial">EP.01 {at?.read && <b><Check/>감상 완료</b>}</div>
          <div className="ep-intro">
            <small>{info.latin}　 /　 {info.date}　{info.time}</small>
            <h1>{info.title}</h1>
            {continuing && <progress value={current.at.line} max={current.book.last}/>}
            <div className="ep-actions">
              {failed ? <button type="button" onClick={()=>retry(v=>v+1)}><RotateCcw/>{t("다시 시도")}</button> :
                <button type="button" ref={cover} className="ep-highlight" disabled={!current} onClick={()=>start()}>
                  <Play fill="currentColor"/>{!current?t("불러오는 중"):continuing?"이어보기":at?.read?"다시 보기":"첫 화 보기"}
                </button>}
              {continuing && <button type="button" onClick={()=>start(true)}><RotateCcw/>처음부터</button>}
            </div>
          </div>
        </section>
        <section className="ep-catalog">
          <div><h3>에피소드</h3><span>1 / 20</span></div>
          <ol>{episodes.map(({episode,label,published})=><li key={episode}>
            <button type="button" disabled={!published || !current} data-published={published}
              onClick={published?()=>start():undefined}>
              <small>{label}</small><span>{published?info.title:"공개 예정"}</span>
              {published?<ChevronRight/>:<LockKeyhole/>}
            </button>
          </li>)}</ol>
        </section>
      </div>
    </div>}
  </dialog>,document.body);
}
