import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useKoreanDay } from "./dayClock";
import { ChevronRight, Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Droplet, LocateFixed, MapPin, Moon, RefreshCw, Search, Snowflake, Sun, Thermometer, Wind } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { dateKey } from "./dates";
import { locale, t, useLanguage } from "./i18n";
import { skies, type Sky } from "./plannerData";
import { currentSky, findCities, getForecast, liveFor, locateOnce, nextForecastChange, retryAfter, type Forecast, type Place } from "./forecast";
import { districtResolver, localDistricts } from "./districts";
import "./weather.css";

// Only a user-selected city or the device permission flag is persisted. Device
// coordinates and the forecast never cross the profile/lock boundary.
type Choice = {mode:"device"} | ({mode:"city"} & Place);
type Session = { sample?: Forecast; allowed: boolean };
type Channel = {
  value:Session; saved?:Choice|null; loading:boolean; issue:string;
  save:(value:Session)=>Promise<void>; pause:(on:boolean)=>void;
};
const ChannelContext=createContext<Channel>({value:{allowed:false},loading:false,issue:"",save:async()=>{},pause:()=>{}});
const icons = {sun:Sun, partly:CloudSun, cloud:Cloud, fog:CloudFog, rain:CloudRain, snow:Snowflake, storm:CloudLightning, wind:Wind};
function Glyph({sky,night,size=17}:{sky: Sky; night?:boolean;size?: number}) {
  const Icon = night && sky==="sun" ? Moon : night && sky==="partly" ? CloudMoon : icons[sky];
  return <Icon size={size} aria-hidden/>;
}

async function readSky(request:"device"|Place, signal:AbortSignal, manual=false):Promise<Forecast> {
  if(request!=="device")return getForecast(request,signal,request);
  if(!manual) {
    // A permission reset must never trigger a location prompt during startup.
    const status=await navigator.permissions?.query?.({name:"geolocation"}).catch(()=>undefined);
    if(status?.state!=="granted")throw new Error("denied");
  }
  const resolve=await districtResolver();
  const pos=await locateOnce(navigator.geolocation,signal,resolve);
  if(signal.aborted)throw new Error("cancel");
  const sample=await getForecast(pos,signal);
  return {...sample,district:pos.district};
}
function issueText(error: unknown) {
  const reason=error instanceof Error ? error.message : "";
  return reason==="denied"?"위치 권한이 꺼져 있습니다. 지역을 검색하거나 Windows 위치 설정을 확인하세요."
    :reason==="location"||reason==="cancel"?"위치를 확인하지 못했습니다. 지역명을 검색하세요."
    :reason==="rate"?"요청이 많습니다. 잠시 후 다시 시도하세요.":"날씨 정보를 가져오지 못했습니다. 다시 시도하세요.";
}

export function WeatherSession({children,scope,home}:{children:ReactNode;scope?:string;home:boolean}) {
  const [value,set]=useState<Session>({allowed:false});
  const [saved,remember]=useState<Choice|null>();
  const [loading,load]=useState(false);
  const [issue,fail]=useState("");
  const [paused,pause]=useState(false);
  const [revoking,blockRefresh]=useState(false);
  const [version,tick]=useState(0);
  const active=useRef<AbortController|null>(null);
  const revision=useRef(0);
  const retry=useRef(0);
  const save=useCallback(async (next:Session)=>{
    const choice:Choice|null=next.allowed ? {mode:"device"} :
      next.sample?.place ? {...next.sample.place,mode:"city"} : null;
    const action=++revision.current;
    active.current?.abort();
    load(false);
    if (!choice) { set({allowed:false});blockRefresh(true); }
    try {
      if(scope)await rpc("weather.save",{context:scope,setting:choice});
    } catch (error) {
      // Keep the revoke button available. Do not resume location updates on a failed write.
      if(!choice && action===revision.current)fail("날씨 설정을 저장하지 못했습니다.");
      throw error;
    }
    if(action!==revision.current)return;
    blockRefresh(false);
    retry.current=0;
    remember(choice);set(next);fail("");
  },[scope]);
  useEffect(()=>{
    if(!scope || !home || saved!==undefined)return;
    let alive=true;
    const rev=revision.current;
    void rpc<Choice|null>("weather.read",{context:scope}).then(result=>{
      if(!alive||rev!==revision.current)return;
      remember(result);
      if(result?.mode==="device")set({allowed:true});
    }).catch(()=>{if(alive && rev===revision.current)remember(null)});
    return ()=>{alive=false};
  },[scope,home,saved]);
  useEffect(()=>{
    if(!home || !saved || paused || revoking)return;
    let disposed=false;
    let timer:number|undefined;
    const schedule=(ms:number)=>{
      window.clearTimeout(timer);
      timer=window.setTimeout(()=>void update(),Math.max(ms,100));
    };
    async function update(){
      if(disposed || document.hidden || active.current)return;
      const now=Date.now();
      const current=currentSky(value.sample,now);
      if(current){schedule(Math.min(liveFor,current.received+liveFor-now+5));return}
      if(now<retry.current && retry.current-now<=300_000){schedule(retry.current-now);return}
      if(!saved)return;
      const controller=new AbortController();
      active.current=controller;
      const {signal}=controller;
      const timeout=window.setTimeout(()=>controller.abort(),24_000);
      load(true);
      try {
        const location=saved.mode==="device"?"device":{lat:saved.lat,lon:saved.lon,name:saved.name};
        const sample=await readSky(location,signal);
        if(disposed || signal.aborted || active.current!==controller)return;
        set({allowed:saved.mode==="device",sample});fail("");retry.current=0;
      } catch(error) {
        if(disposed || active.current!==controller)return;
        fail(signal.aborted?"응답 시간이 초과됐습니다.":issueText(error));
        retry.current=Date.now()+300_000;
        schedule(300_000);
      } finally {
        window.clearTimeout(timeout);
        if(active.current===controller){
          active.current=null;
          if(!disposed)load(false);
        }
      }
    }
    const refresh=()=>void update();
    const online=()=>{retry.current=0;refresh()};
    void update();
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);
    window.addEventListener("online",online);
    return ()=>{
      disposed=true;window.clearTimeout(timer);
      active.current?.abort();active.current=null;
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("focus",refresh);window.removeEventListener("online",online);
    };
  },[home,paused,saved,value.sample,revoking]);
  useEffect(()=>{
    if(!value.sample)return;
    const expire=() => tick(n=>n+1);
    const id=window.setTimeout(expire,Math.max(10, value.sample.received+liveFor-Date.now()+10));
    window.addEventListener("focus",expire);
    return ()=>{window.clearTimeout(id);window.removeEventListener("focus",expire)};
  },[value.sample]);
  const channel=useMemo(()=>({value,saved,loading:loading&&!paused,issue,save,pause}),
    [value,saved,loading,issue,paused,save,version]);
  return <ChannelContext.Provider value={channel}>{children}</ChannelContext.Provider>;
}
export const useCurrentWeather=()=>currentSky(useContext(ChannelContext).value.sample);

type Result = Pick<Forecast,"sky"|"temperature">;
export function WeatherButton({apply}:{apply?:(v:Result)=>void}) {
  const [open,setOpen]=useState(false);
  const {pause}=useContext(ChannelContext);
  const fresh=useCurrentWeather();
  const label=fresh ? t(skies[fresh.sky])+" "+fresh.temperature+"°C" : t("현재 날씨");
  useEffect(()=>{
    if(open){pause(true);return ()=>pause(false)}
  },[open,pause]);
  return <>
    {apply ? <button type="button" aria-haspopup="dialog" className="climate-planner"
      aria-label={t("현재 날씨 불러오기")} title={label} onClick={()=>setOpen(true)}>
      {fresh ? <Glyph sky={fresh.sky} night={fresh.night}/> : <CloudSun size={17} aria-hidden/>}
      <span>{t("현재 날씨 불러오기")}</span>
      {fresh && <strong>{label}</strong>}
    </button> : <HomeWeather onOpen={()=>setOpen(true)}/>}
    {open && createPortal(<WeatherPanel dismiss={()=>setOpen(false)} apply={apply}/>, document.body)}
  </>;
}

function HomeWeather({onOpen}:{onOpen:()=>void}) {
  useLanguage();
  const {value,saved,loading,issue}=useContext(ChannelContext);
  const s=currentSky(value.sample);
  const lang=locale();
  const clock=useMemo(()=>timeFormat(lang,s?.zone),[lang,s?.zone]);
  const today=s?.outlook[0];
  const hours=s?.hours.filter(h=>h.at>Date.now()).slice(0,5);
  const name=s?.place?.name || s?.district || (saved?.mode==="city"?saved.name:saved?t("현재 위치"):"");
  const waiting=loading || saved===undefined || (!!saved&&!issue&&!s);
  return <section className="weather-ribbon" aria-label={t("현재 날씨")} data-night={s?.night||undefined}
    data-sky={s?.sky} data-empty={!s||undefined} data-unset={saved===null&&!s&&!waiting&&!issue||undefined}>
    <button className="weather-open" type="button" aria-haspopup="dialog" onClick={onOpen} aria-busy={!s&&waiting}
      aria-label={s?[name,s.temperature+"°C",t(skies[s.sky]),t("일기 예보")].join(", "):t("지역 검색")}>
      <span className="weather-emblem" aria-hidden>{s?<Glyph sky={s.sky} night={s.night} size={38}/>:<CloudSun size={34}/>}</span>
      {s&&<strong className="weather-current" dir="ltr">{s.temperature}°</strong>}
      <span className="weather-place">
        <b>{name&&<MapPin size={14} aria-hidden/>}<bdi>{name||t("오늘의 날씨")}</bdi></b>
        {s?<span><span>{t(skies[s.sky])}</span>
          {today&&<span className="weather-extremes" dir="ltr"><span title={t("최고 기온")}>↑ {today.max}°</span><span title={t("최저 기온")}>↓ {today.min}°</span></span>}
        </span>:issue||waiting?<span>{t(issue || "날씨 확인 중")}</span>:null}
      </span>
      {s&&hours&&hours.length>0&&<span className="weather-hours" dir="ltr">
        {hours.map(h=><span key={h.at}><time>{clock.format(h.at)}</time>
          <span><Glyph sky={h.sky} night={h.night} size={16}/>{h.temperature}°</span></span>)}
      </span>}
      {!s&&!waiting&&<span className="weather-pick"><LocateFixed size={15}/>{t(saved?"지역 변경":"지역 선택")}</span>}
      {s&&<span className="weather-more"><span>Open-Meteo</span><ChevronRight size={17}/></span>}
    </button>
  </section>
}

function timeFormat(language: string, zone?: string) {
  return new Intl.DateTimeFormat(language, {
    timeZone: zone || "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
}

const OutlookStrip = memo(function OutlookStrip({sample}:{sample: Forecast}) {
  useLanguage();
  const language = locale();
  const clock = useMemo(() => timeFormat(language, sample.zone), [language, sample.zone]);
  const date = useMemo(() => new Intl.DateTimeFormat(language, {timeZone:"UTC",month:"numeric",day:"numeric"}), [language]);
  const [hourly,showHourly]=useState(false);
  const byHour=sample.hours.length>0 && (hourly||!sample.outlook.length);
  if (!sample.outlook.length && !sample.hours.length) return null;
  return <section className="climate-future" aria-label={t("일기 예보")}>
    {sample.hours.length>0 && sample.outlook.length>0 &&
      <div className="climate-options">
        <div role="group" className="segmented" aria-label={t("일기 예보")}>
          <button type="button" aria-pressed={!byHour} onClick={()=>showHourly(false)}>{t("일별")}</button>
          <button type="button" aria-pressed={byHour} onClick={()=>showHourly(true)}>{t("시간별")}</button>
        </div>
        <small>{!sample.zone||sample.zone==="Asia/Seoul"?"KST":t("현지 시각")}</small>
      </div>}
    <div className="climate-outlook" data-hourly={byHour||undefined}>
      {byHour ? sample.hours.map(h=><div key={h.at}>
        <time dateTime={new Date(h.at).toISOString()}>{clock.format(h.at)}</time>
        <Glyph sky={h.sky} night={h.night} size={22}/>
        <small>{t(skies[h.sky])}</small>
        <div>{h.temperature}°</div>
        {h.rain!==null&&<small aria-label={t("강수 확률")+" "+h.rain+"%"}><Droplet size={11}/>{h.rain}%</small>}
      </div>):sample.outlook.map(row=><div key={row.day}>
        <time dateTime={row.day}>{date.format(new Date(row.day+"T12:00:00Z"))}</time>
        <Glyph sky={row.sky} size={22}/>
        <small>{t(skies[row.sky])}</small>
        <div><span>{Math.round(row.min)}°</span> {Math.round(row.max)}°</div>
        {row.rain!==null&&<small aria-label={t("강수 확률")+" "+row.rain+"%"}><Droplet size={11}/>{row.rain}%</small>}
      </div>)}
    </div>
  </section>;
});

function WeatherSource(){
  const [failed,problem]=useState(false);
  const open=(page:"openMeteo"|"geoNames"|"ccBy40")=>{
    problem(false);
    void rpc("app.open",{page}).catch(()=>problem(true));
  };
  return <footer className="climate-source">
    <span>{t("Open-Meteo는 서비스 운영을 위해 IP 주소를 처리할 수 있습니다.")}</span>
    <div>
      <button type="button" onClick={()=>open("openMeteo")}>Open-Meteo</button>
      <button type="button" onClick={()=>open("geoNames")}>GeoNames</button>
      <button type="button" onClick={()=>open("ccBy40")}>CC BY 4.0</button>
      <span>{t("기온 반올림")}</span>
      <span>SGIS / vuski/admdongkor</span>
    </div>
    {failed && <span role="alert">{t("브라우저를 열지 못했습니다.")}</span>}
  </footer>;
}

function WeatherPanel({dismiss,apply}:{dismiss:()=>void;apply?:(v: Result)=>void}) {
  const {value:homeValue,saved,save}=useContext(ChannelContext);
  const [temporary,showTemporary]=useState<Session>();
  const value=temporary||homeValue;
  const [error,fail]=useState("");
  const [step,processing]=useState("");
  const [query,search]=useState("");
  const [locations,found]=useState<Place[]>();
  const matches=useMemo(()=>localDistricts(query),[query]);
  const results=locations??(matches.length?matches:undefined);
  const [consent,allow]=useState(value.allowed);
  const [choosing,choose]=useState(!value.sample);
  const op=useRef<AbortController | null>(null);
  const [time,at]=useState(Date.now);
  const sample=value.sample;
  const today = useKoreanDay();
  const language = locale();
  const clock = useMemo(() => timeFormat(language, sample?.zone), [language, sample?.zone]);
  const fresh = apply && sample && dateKey(new Date(sample.received)) !== today ? undefined : currentSky(sample, time);
  useEffect(() => {
    if (!sample) return;
    const update = () => at(Date.now());
    const next = nextForecastChange(sample.received, time);
    const id = next === undefined ? undefined : window.setTimeout(update, Math.max(1, next - Date.now() + 1));
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("focus", update);
    };
  }, [sample, time]);
  useEffect(()=>()=>op.current?.abort(),[]);
  function stop(){
    const old=op.current;
    op.current=null;
    old?.abort();
    processing("");
  }
  function revoke(){
    stop();
    allow(false);
    search("");found(undefined);fail("");choose(true);
    showTemporary({allowed:false});
    if(!apply)void save({allowed:false}).catch(()=>fail("날씨 설정을 저장하지 못했습니다."));
  }
  async function lookup(request:"geocode"|"device"|Place){
    if(op.current || (request==="device"&&!consent))return;
    fail("");
    const task=new AbortController();
    op.current=task;
    const {signal}=task;
    const timer=window.setTimeout(()=>task.abort(),request==="device"?23_000:11_000);
    try{
      if(request==="geocode"){
        const name=query.trim();
        if(name.length<2)return;
        processing("지역 검색 중");
        found(undefined);
        const candidates=matches.length?matches:await findCities(name,locale(),signal);
        if(!signal.aborted)found(candidates);
      }else{
        const isDevice=request==="device";
        processing(isDevice?"위치 확인 중":"날씨 확인 중");
        const next=await readSky(request,signal,true);
        if(signal.aborted)return;
        const selected={sample:next,allowed:isDevice};
        if(!apply)try{await save(selected)}catch{fail("날씨 설정을 저장하지 못했습니다.");return}
        if(signal.aborted)return;
        showTemporary(selected);
        allow(isDevice);
        at(Date.now());
        choose(false);
        found(undefined);
        search("");
      }
    }catch(err){
      if(op.current!==task)return;
      const reason=err instanceof Error ? err.message : "";
      if(request==="device" && (reason==="denied" || reason==="location")){
        allow(false);choose(true);
      }
      fail(issueText(err));
    }finally{
      window.clearTimeout(timer);
      if(op.current===task){
        op.current=null;
        if(signal.aborted)fail("응답 시간이 초과됐습니다.");
        processing("");
      }
    }
  }
  const busy=!!step;
  const city=sample?.place?.name||sample?.district||t("현재 위치");
  const ready=sample && time-sample.received>=retryAfter;
  return <Modal title={t("현재 날씨")} className="climate-dialog" beforeClose={()=>{stop();return true}} onClose={dismiss}>
    <div className="climate-body" aria-busy={busy}>
      {sample && !choosing && <>
        <section className="climate-observation" data-sky={sample.sky} data-night={sample.night||undefined}>
          <div className="climate-location"><MapPin size={15} aria-hidden/><strong>{city}</strong>
            <time dateTime={new Date(sample.at).toISOString()}>{clock.format(sample.at)} {sample.zone&&sample.zone!=="Asia/Seoul"?t("현지 시각"):"KST"}</time>
          </div>
          <div className="climate-data">
            <strong>{sample.temperature}°</strong>
            <span><Glyph sky={sample.sky} night={sample.night} size={32}/>{t(skies[sample.sky])}</span>
          </div>
          <div className="climate-measures">
            {sample.feels!==null&&<span><Thermometer size={15}/>{t("체감")} {sample.feels}°</span>}
            {sample.humidity!==null&&<span><Droplet size={15}/>{t("습도")} {sample.humidity}%</span>}
            {sample.wind!==null&&<span><Wind size={15}/>{sample.wind} m/s</span>}
          </div>
        </section>
        {!fresh && <span className="climate-note">{t("이전 날씨 정보입니다. 새로고침하세요.")}</span>}
        <OutlookStrip sample={sample}/>
        <div className="climate-actions">
          <button type="button" disabled={busy} onClick={()=>{choose(true);fail("")}}><MapPin size={15}/>{t("지역 변경")}</button>
          <button type="button" disabled={busy||!ready} title={ready?t("새로고침"):t("30초 후 갱신 가능")}
            onClick={()=>{if(!sample.place&&!value.allowed){choose(true);return;}void lookup(sample.place||"device")}}>
            <RefreshCw size={15}/>{t("새로고침")}</button>
          {apply && fresh && <button type="button" className="primary" disabled={busy}
            onClick={()=>{
              if(!currentSky(sample)||dateKey()!==dateKey(new Date(sample.received))){at(Date.now());fail("이전 날씨 정보입니다. 새로고침하세요.");return}
              apply({sky:fresh.sky,temperature:fresh.temperature});dismiss();
            }}>{t("기온과 날씨 적용")}</button>}
        </div>
      </>}
      {choosing && <>
        <section className="climate-group">
          <h3><LocateFixed size={18}/>{t("현재 위치")}</h3>
          <p>{t("날씨 조회 시 기기에서 위도와 경도를 소수점 한 자리로 반올림해 Open-Meteo에 보냅니다. 정확한 좌표는 저장하지 않습니다.")}</p>
          <p>{t(apply?"이번 조회에만 위치를 사용합니다.":"홈을 열면 현재 위치의 날씨를 자동으로 갱신합니다. 위치 동의는 이 PC에서 철회할 때까지 유지됩니다.")}</p>
          <label className="climate-consent"><input type="checkbox" checked={consent} disabled={busy}
            onChange={e=>{if(!e.currentTarget.checked)revoke();else allow(true)}}/>
            <span>{t("위치 정보 이용 및 전송에 동의합니다.")}</span></label>
          <button type="button" disabled={!consent||busy} className="primary" onClick={()=>void lookup("device")}>
            <LocateFixed size={16}/>{t("내 위치로 조회")}</button>
        </section>
        <section className="climate-group">
          <h3><Search size={17}/>{t("지역 검색")}</h3>
          <p>{t("예보용 좌표는 Open-Meteo에 보냅니다. 국내 시군구와 일치하지 않으면 검색어도 전송합니다.")}</p>
          {!apply&&<p>{t("이 PC에 선택한 지역을 저장하고 홈에서 날씨를 갱신합니다.")}</p>}
          <div className="climate-actions">
            <input type="search" maxLength={60} aria-label={t("도시 이름")} disabled={busy} placeholder={t("도시 이름")} value={query}
              onChange={e=>{search(e.target.value);found(undefined);fail("")}}
              onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault(); if(!e.repeat)void lookup("geocode")}}}/>
            <button type="button" onClick={()=>void lookup("geocode")} disabled={query.trim().length<2||busy}><Search size={15}/>{t("검색")}</button>
          </div>
          {results && <div className="climate-cities">{results.length?results.map(p=>
            <button key={p.name+p.lat+","+p.lon} type="button" disabled={busy} onClick={()=>void lookup(p)}><MapPin size={14}/>{p.name}</button>):
            <p role="status">{t("검색 결과가 없습니다.")}</p>}</div>}
        </section>
        {sample&&<button type="button" disabled={busy} onClick={()=>{choose(false);fail("");allow(value.allowed)}}>{t("돌아가기")}</button>}
      </>}
      {busy&&<div className="climate-actions" role="status">{t(step)}<button type="button" onClick={stop}>{t("취소")}</button></div>}
      {error&&<div className="climate-error" role="alert">{t(error)}</div>}
      {(sample||value.allowed||(!apply&&saved))&&<button type="button" className="text-button climate-forget" onClick={revoke}>
        {t(apply?"조회 결과 삭제":value.allowed||saved?.mode==="device"?"위치 동의 철회 및 조회 결과 삭제":"홈 날씨 해제")}</button>}
      <WeatherSource/>
    </div>
  </Modal>;
}
