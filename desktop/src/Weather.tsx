import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useKoreanDay } from "./dayClock";
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Droplet, LocateFixed, MapPin, Moon, RefreshCw, Search, Snowflake, Sun, Thermometer, Wind } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { dateKey } from "./dates";
import { locale, t, useLanguage } from "./i18n";
import { skies, type Sky } from "./plannerData";
import { currentSky, findCities, getForecast, liveFor, locateOnce, nextForecastChange, retryAfter, type Forecast, type Place } from "./forecast";
import "./weather.css";

type Session = { sample?: Forecast; allowed: boolean };
type Channel = { value: Session; set: (value: Session) => void };
const ChannelContext = createContext<Channel>({value:{allowed:false},set:()=>{}});
const icons = {sun:Sun, partly:CloudSun, cloud:Cloud, fog:CloudFog, rain:CloudRain, snow:Snowflake, storm:CloudLightning, wind:Wind};
function Glyph({sky,night,size=17}:{sky: Sky; night?:boolean;size?: number}) {
  const Icon = night && sky==="sun" ? Moon : night && sky==="partly" ? CloudMoon : icons[sky];
  return <Icon size={size} aria-hidden/>;
}

// No coordinates in persistent preferences or cloud data. The actor is
// remounted on lock/profile changes. Nothing here requests permission on mount.
export function WeatherSession({children}:{children:ReactNode}) {
  const [value,set]=useState<Session>({allowed:false});
  const [version,tick]=useState(0);
  useEffect(()=>{
    if(!value.sample)return;
    const expire=() => tick(n=>n+1);
    const id=window.setTimeout(expire,Math.max(10, value.sample.received+liveFor-Date.now()+10));
    window.addEventListener("focus",expire);
    return ()=>{window.clearTimeout(id);window.removeEventListener("focus",expire)};
  },[value.sample]);
  const channel = useMemo(() => ({ value, set }), [value, version]);
  return <ChannelContext.Provider value={channel}>{children}</ChannelContext.Provider>;
}
export const useCurrentWeather=()=>currentSky(useContext(ChannelContext).value.sample);

type Result = Pick<Forecast,"sky"|"temperature">;
export function WeatherButton({apply}:{apply?:(v:Result)=>void}) {
  const [open,setOpen]=useState(false);
  const fresh=useCurrentWeather();
  const label=fresh ? t(skies[fresh.sky])+" "+fresh.temperature+"°C" : t("현재 날씨");
  return <>
    <button type="button" aria-haspopup="dialog" className={apply?"climate-planner":"climate-trigger"}
      aria-label={apply?t("현재 날씨 불러오기"):t("날씨")+" / "+label}
      title={label} onClick={()=>setOpen(true)}>
      {fresh ? <Glyph sky={fresh.sky} night={fresh.night}/> : <CloudSun size={17} aria-hidden/>}
      <span>{apply?t("현재 날씨 불러오기"):fresh?fresh.temperature+"°":t("날씨")}</span>
      {apply && fresh && <strong>{label}</strong>}
    </button>
    {open && createPortal(<WeatherPanel dismiss={()=>setOpen(false)} apply={apply}/>, document.body)}
  </>;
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
    </div>
    {failed && <span role="alert">{t("브라우저를 열지 못했습니다.")}</span>}
  </footer>;
}

function WeatherPanel({dismiss,apply}:{dismiss:()=>void;apply?:(v: Result)=>void}) {
  const {value,set}=useContext(ChannelContext);
  const [error,fail]=useState("");
  const [step,processing]=useState("");
  const [query,search]=useState("");
  const [locations,found]=useState<Place[]>();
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
    set({allowed:false});
    allow(false);
    search("");found(undefined);fail("");choose(true);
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
        const results=await findCities(name,locale(),signal);
        if(!signal.aborted)found(results);
      }else{
        const isDevice=request==="device";
        const place=isDevice?undefined:request;
        if(isDevice){
          processing("위치 확인 중");
          set({...value,allowed:true});
        }
        const pos=place ?? await locateOnce(navigator.geolocation,signal);
        if(signal.aborted)return;
        processing("날씨 확인 중");
        const next=await getForecast(pos,signal,place);
        if(signal.aborted)return;
        set({sample:next,allowed:isDevice});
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
        set(value.sample?.source==="device"?{allowed:false}:{...value,allowed:false});allow(false);choose(true);
      }
      fail(reason==="denied"?"위치 권한이 꺼져 있습니다. 지역을 검색하거나 Windows 위치 설정을 확인하세요."
        :reason==="location"||reason==="cancel"?"위치를 확인하지 못했습니다. 지역명을 검색하세요."
        :reason==="rate"?"요청이 많습니다. 잠시 후 다시 시도하세요.":"날씨 정보를 가져오지 못했습니다. 다시 시도하세요.");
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
  const city=sample?.place?.name||t("현재 위치");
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
          <p>{t("동의는 잠금 또는 종료 전까지 유효합니다. 위치는 요청할 때만 확인합니다.")}</p>
          <label className="climate-consent"><input type="checkbox" checked={consent} disabled={busy}
            onChange={e=>{if(!e.currentTarget.checked)revoke();else allow(true)}}/>
            <span>{t("위치 정보 이용 및 전송에 동의합니다.")}</span></label>
          <button type="button" disabled={!consent||busy} className="primary" onClick={()=>void lookup("device")}>
            <LocateFixed size={16}/>{t("내 위치로 조회")}</button>
        </section>
        <section className="climate-group">
          <h3><Search size={17}/>{t("지역 검색")}</h3>
          <p>{t("위치 권한 없이 도시명과 선택한 지역의 좌표만 Open-Meteo에 보냅니다.")}</p>
          <div className="climate-actions">
            <input type="search" maxLength={60} aria-label={t("도시 이름")} disabled={busy} placeholder={t("도시 이름")} value={query}
              onChange={e=>{search(e.target.value);found(undefined);fail("")}}
              onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault(); if(!e.repeat)void lookup("geocode")}}}/>
            <button type="button" onClick={()=>void lookup("geocode")} disabled={query.trim().length<2||busy}><Search size={15}/>{t("검색")}</button>
          </div>
          {locations && <div className="climate-cities">{locations.length?locations.map(p=>
            <button key={p.lat+","+p.lon} type="button" disabled={busy} onClick={()=>void lookup(p)}><MapPin size={14}/>{p.name}</button>):
            <p role="status">{t("검색 결과가 없습니다.")}</p>}</div>}
        </section>
        {sample&&<button type="button" disabled={busy} onClick={()=>{choose(false);fail("");allow(value.allowed)}}>{t("돌아가기")}</button>}
      </>}
      {busy&&<div className="climate-actions" role="status">{t(step)}<button type="button" onClick={stop}>{t("취소")}</button></div>}
      {error&&<div className="climate-error" role="alert">{t(error)}</div>}
      {(sample||value.allowed)&&<button type="button" className="text-button climate-forget" onClick={revoke}>
        {t(value.allowed?"위치 동의 철회 및 조회 결과 삭제":"조회 결과 삭제")}</button>}
      <WeatherSource/>
    </div>
  </Modal>;
}
