import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, Check, ChevronRight, Clipboard, Gift, Layers, Link2, RefreshCw, Search, Timer } from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import { invalidateMenuReads, readMenu } from "./menuReads";
import { deckIndex } from "./deckIndex";
import { ChangedNumber } from "./ChangedNumber";
import { numberOf } from "./plannerData";
import "./anki-review.css";

export const ANKI_CODE="2055492159";
type Forecast={overdue:number;today:number;pending:number;tomorrow:number;ifSkipped:number};
const standard=[["new","새 카드"],["learning","학습 중"],["review","복습"]] as const;
const timing=[["overdue","기한 지남"],["today","오늘 예정"],["pending","오늘 남음"],["tomorrow","내일 예정"],["ifSkipped","오늘 미루면 내일"]] as const;
type Counts=Record<(typeof standard)[number][0],number>;
type Deck=Counts&{id:number;name:string;forecast?:Forecast;chests?:number};
type Review={decks:Deck[];totals:Counts;forecast?:Forecast;forecastError?:string};
type Handoff={file:string;opened:boolean};

export function AnkiSetup({retry,onOpen}:{retry?:()=>void;onOpen?:(visible:boolean)=>void}){
  const {data,mutate,notify}=useCalix();
  const [open,show]=useState(false);
  const setOpen=(visible:boolean)=>{show(visible);onOpen?.(visible)};
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const [error,setError]=useState("");
  const [file,setFile]=useState<Handoff>();
  const close=()=>{if(!busy)setOpen(false)};
  async function install(){
    if(busy)return;
    setError("");setBusy(true);
    try{
      const result=await rpc<Handoff>("anki.install",{confirm:ANKI_CODE});
      setFile(result);
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  async function check(){
    if(busy)return;
    setError("");setBusy(true);
    try{
      if(!data.preferences.anki_sync)await mutate("preferences.save",{anki_sync:true},{inlineError:true});
      invalidateMenuReads("anki.read","anki.forecast");
      const result=await readMenu<Review>("anki.forecast");
      setOpen(false);
      notify(t("Anki 연결됨 / 덱 {0}개",[numberOf(result.decks.length)]));
      retry?.();
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(ANKI_CODE);
      setCopied(true);setError("");
    }catch{
      setCopied(false);
      setError("자동 복사 실패. 설치 코드를 직접 복사하세요.")
    }
  }
  const link=(page:string)=>void rpc("app.open",{page}).catch(e=>setError(e.message));
  return <>
    <button type="button" className="anki-install" onClick={()=>{setOpen(true);setCopied(false);setError("")}}>
      <ArrowDownToLine size={15}/>{t("AnkiConnect 설치")}
    </button>
    {open&&<Modal title={t("AnkiConnect 설치")} onClose={close} beforeClose={()=>!busy} className="anki-install-modal">
      <div className="anki-setup-body">
        <p>{t("Anki 실행 후 ‘연결 확인’을 누르세요.")}</p>
        <button type="button" disabled={busy} className="primary" onClick={()=>void check()}><Link2 size={15}/>{t("연결 확인")}</button>
        <div className="anki-package">
          <strong>AnkiConnect</strong>
          <p>{t("다운로드 폴더에 저장한 파일을 Anki에서 설치한 뒤 Anki를 다시 시작하세요.")}</p>
          <div>{!file&&<button type="button" disabled={busy} onClick={()=>void install()}><ArrowDownToLine size={15}/>{t("설치 파일 받기")}</button>}
            <button className="quiet" type="button" onClick={()=>link("ankiConnect")}>AnkiWeb<ArrowUpRight size={14}/></button>
          </div>
          {file&&<div className="anki-file" role="status"><strong>{file.file}</strong>
            {t(file.opened?"Anki 재시작 후 연결을 확인하세요.":"Anki의 ‘도구 → 추가 기능 → 파일에서 설치’에서 내려받은 파일을 선택하세요.")}</div>}
        </div>
        <div className="anki-code">
          <div><strong>{t("코드로 설치")}</strong><small>{t("Anki에서 도구 → 추가 기능 → 추가 기능 다운로드")}</small></div>
          <button type="button" onClick={()=>void copy()} aria-label={t("설치 코드 복사")} title={t("설치 코드 복사")}>{copied?<Check size={14}/>:<Clipboard size={14}/>}<code>{ANKI_CODE}</code></button>
        </div>
        <button type="button" className="quiet" onClick={()=>link("ankiDesktop")}>{t("Anki 다운로드")}<ArrowUpRight size={14}/></button>
        {busy&&<small role="status">{t("처리 중")}</small>}
        {error&&<div role="alert" className="plan-alert">{t(error)}</div>}
      </div>
    </Modal>}
  </>
}
function useAnki(enabled:boolean){
  const [review,setReview]=useState<Review>();
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(enabled);
  const current=useRef(0);
  const fetching=useRef(false);
  const awarded=useRef(false);
  const refresh=useCallback(async(force=false):Promise<void>=>{
    if(!enabled||fetching.current)return;
    const seq=++current.current;
    fetching.current=true;
    if(force)invalidateMenuReads("anki.forecast");
    setLoading(true);
    try{
      const next=await readMenu<Review>("anki.forecast");
      if(seq===current.current){setReview(next);setError("")}
    }catch(e){
      if(seq===current.current){
        setReview(undefined);
        setError((e as Error).message||"Anki 데이터를 가져오지 못했습니다.");
      }
    }finally{
      if(seq===current.current){
        setLoading(false);fetching.current=false;
        if(awarded.current){awarded.current=false;void refresh()}
      }
    }
  },[enabled]);
  useEffect(()=>{
    if(!enabled){setReview(undefined);setError("");setLoading(false);return}
    const start=window.setTimeout(()=>void refresh(),0);
    const resync=()=>{if(!document.hidden&&!document.querySelector("dialog[open]"))void refresh()};
    const timer=window.setInterval(resync,90_000);
    const onAward=()=>{
      if(fetching.current)awarded.current=true;
      else void refresh();
    };
    window.addEventListener("calix:anki-chests",onAward);
    window.addEventListener("focus",resync);
    return ()=>{
      window.removeEventListener("calix:anki-chests",onAward);
      awarded.current=false;
      window.removeEventListener("focus",resync);
      clearTimeout(start);clearInterval(timer);
      fetching.current=false;current.current++;
    }
  },[refresh,enabled]);
  return {review,error,loading,refresh};
}

export function HomeAnki({open}:{open:()=>void}){
  const {review,error,loading,refresh}=useAnki(true);
  const forecast=review?.forecast;
  return <section className="glass plan-widget home-anki" data-tone="sky">
    <header><button type="button" className="plan-jump" onClick={open}><Layers size={16}/>Anki<ChevronRight size={14}/></button>
      <button type="button" className="icon-button" title={t("새로고침")} aria-label={t("새로고침")} disabled={loading} onClick={()=>void refresh(true)}>
        <RefreshCw size={14}/></button>
    </header>
    {forecast?<button className="anki-home-data" type="button" onClick={open}>
      <span>{t("오늘 남음")}<b>{t("{0}장",[numberOf(forecast.pending)])}</b></span>
      <span>{t("기한 지남")}<b>{numberOf(forecast.overdue)}</b></span>
      <span>{t("오늘 미루면 내일")}<b>{numberOf(forecast.ifSkipped)}</b></span>
    </button>:<button type="button" className="plan-new-widget" title={error?t(error):undefined} onClick={open}>
      <Link2 size={18}/>{t(loading?"불러오는 중":error?"Anki 연결 확인":"복습 현황")}</button>}
  </section>
}
const noDecks: Deck[] = [];
export function AnkiReview({expanded=false}:{expanded?:boolean}){
  useLanguage();
  const {data,mutate}=useCalix();
  const enabled=!!data.preferences.anki_sync;
  // Connecting can itself enable sync. Keep the install dialog mounted until
  // its own read succeeds; a background read would compete for the same client.
  const [connecting, setConnecting]=useState(false);
  const {review,error,loading,refresh}=useAnki(enabled && !connecting);
  const [tableOpen, setTableOpen] = useState(expanded);
  const [query,setQuery]=useState("");
  const [rootsOnly,setRootsOnly]=useState(false);
  const [busy,setBusy]=useState(false);
  const [kind,setKind]=useState<"forecast"|"scheduler">("forecast");
  const [deckId,pick]=useState<number>();
  const decks=review?.decks??noDecks;
  const index = useMemo(() => deckIndex(decks), [decks]);
  const current=deckId == null ? undefined : index.byId.get(deckId);
  const options = useMemo(() => decks.map(d =>
    <option key={d.id} value={d.id}>{d.name.replaceAll("::"," / ")}</option>), [decks]);
  const forecast=current?.forecast??review?.forecast;
  const rows=useMemo(() => tableOpen ? index.find(query, rootsOnly) : noDecks, [tableOpen,index,query,rootsOnly]);
  const counts=current??review?.totals;
  const showForecast=!!forecast&&kind==="forecast";
  return <section className="glass anki-review" data-page-loading={enabled && !review && !error && loading} aria-labelledby="anki-review-heading">
    <div className="anki-review-header">
      <h2 id="anki-review-heading"><Layers size={18}/> Anki</h2>
      {enabled?<button type="button" disabled={loading} onClick={()=>void refresh(true)}><RefreshCw size={15}/>{t(loading && !review && !error?"불러오는 중":"새로고침")}</button>:
        <button type="button" className="primary" disabled={busy} onClick={async()=>{
          setBusy(true);invalidateMenuReads("anki.forecast","anki.read");
          try{await mutate("preferences.save",{anki_sync:true})}catch{}finally{setBusy(false)}
        }}><Link2 size={15}/>{t("Anki 연결")}</button>}
    </div>
    {(!enabled||error||connecting)&&<div className="anki-offline">
      <p role="status">{error?t(error):t("이 PC의 Anki 덱별 복습 일정")}</p>
      <AnkiSetup onOpen={setConnecting}/>
    </div>}
    {enabled&&counts&&review&&<>
      <div className="anki-select">
        <select aria-label={t("덱 선택")} value={current?.id??""} onChange={e=>pick(Number(e.target.value)||undefined)}>
          <option value="">{t("전체 덱")}</option>
          {options}
        </select>
        <div className="anki-small-counts">
          {standard.map(([key,label])=><span key={key}>{t(label)} <b>{numberOf(counts[key])}</b></span>)}
        </div>
      </div>
      {forecast?<><dl className="anki-forecast">
        {timing.map(([key,label])=><div key={key} data-count={key}>
          <dt>{t(label)}</dt><dd><ChangedNumber value={numberOf(forecast[key])}/><span>{t("장")}</span></dd>
        </div>)}
      </dl>
      <div className="anki-carry">
        <span><Timer size={14}/>{t("내일 추가되는 복습 카드 {0}장",[numberOf(forecast.tomorrow)])}</span>
        <span>{numberOf(forecast.pending)} + {numberOf(forecast.tomorrow)} = <b>{t("{0}장",[numberOf(forecast.ifSkipped)])}</b></span>
      </div>
      <p className="anki-note">{t("Anki의 날짜 전환 시각 기준. 학습 중인 카드, 보류한 카드, 묻어 둔 카드는 제외합니다. 일일 한도는 적용하지 않습니다.")}</p></>:
        <p className="anki-note" role="status">{t("복습 일정 조회 실패. AnkiConnect를 업데이트하세요.")}</p>}
      {decks.length?<details className="anki-review-decks" open={tableOpen} onToggle={e => setTableOpen(e.currentTarget.open)}>
        <summary>{t("덱별 현황")} <small>{t("{0}개",[numberOf(decks.length)])}</small></summary>
        {tableOpen && <>
        <div className="anki-deck-filters">
          <label className="plan-search"><Search size={15}/><input type="search" placeholder={t("덱 검색")} aria-label={t("덱 검색")}
            value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <label><input type="checkbox" checked={rootsOnly} onChange={e=>setRootsOnly(e.target.checked)}/>{t("상위 덱만")}</label>
          {forecast&&<div className="plan-filters">
            <button type="button" aria-pressed={showForecast} onClick={()=>setKind("forecast")}>{t("복습 일정")}</button>
            <button type="button" aria-pressed={!showForecast} onClick={()=>setKind("scheduler")}>{t("카드 현황")}</button>
          </div>}
        </div>
        <div className="anki-table-scroll">
          <table aria-label={t("Anki 덱별 현황")}>
            <thead><tr><th scope="col">{t("덱")}</th>{(showForecast?timing:standard).map(([key,name])=><th key={key} scope="col">{t(name)}</th>)}</tr></thead>
            <tbody>
              {rows.map(d=><tr key={d.id} data-selected={d.id===current?.id}>
                <th scope="row"><button type="button" title={d.name} onClick={()=>pick(d.id===current?.id?undefined:d.id)}>
                  <span>{d.name.replaceAll("::"," / ")}</span>
                  {!!d.chests&&<span className="anki-deck-reward" role="img"
                    title={t("오늘 받은 달빛 상자 {0}개",[d.chests])} aria-label={t("오늘 받은 달빛 상자 {0}개",[d.chests])}>
                    <Gift size={13} aria-hidden="true"/>+{d.chests}
                  </span>}
                </button></th>
                {showForecast?timing.map(([key])=><td key={key}>{d.forecast?numberOf(d.forecast[key]):"—"}</td>):
                  standard.map(([key])=><td key={key}>{numberOf(d[key])}</td>)}
              </tr>)}
            </tbody>
          </table>
        </div>
        {!rows.length&&<p className="anki-note">{t("검색 결과 없음")}</p>}
        <p className="anki-note">{t("상위 덱 집계에 하위 덱 포함")}</p>
        </>}
      </details>:<p className="muted">{t("집계할 덱 없음")}</p>}
    </>}
  </section>;
}
