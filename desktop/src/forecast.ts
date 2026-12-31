import type { Sky } from "./plannerData";

// The address of the user's device never enters Calix state. This module
// accepts only tenth-degree cells and never receives a profile or credentials.
export type Cell = Readonly<{ lat: number; lon: number }>;
export type Place = Cell & { name: string };
export type Outlook = { day: string; sky: Sky; min: number; max: number; rain: number | null };
export type Hour = { at: number; sky: Sky; temperature: number; rain: number | null; night: boolean };
export type Forecast = {
  district?: string;
  source: "device" | "city";
  place?: Place;
  received: number;
  at: number;
  sky: Sky;
  night: boolean;
  temperature: number;
  feels: number | null;
  humidity: number | null;
  wind: number | null;
  outlook: Outlook[];
  hours: Hour[];
  zone?: string;
};
export const liveFor = 30 * 60 * 1000;
export const retryAfter = 30_000;
// The two labels in the weather panel change only on these boundaries.
export function nextForecastChange(received: number, now: number) {
  if (now < received) return Math.min(received, now + liveFor);
  if (now < received + retryAfter) return received + retryAfter;
  if (now < received + liveFor) return received + liveFor;
  return undefined;
}
export const currentSky = (sample?: Forecast, at = Date.now()) =>
  sample && at >= sample.received && at - sample.received < liveFor ? sample : undefined;
const base = "https://api.open-meteo.com/v1/forecast";
const gazetteer = "https://geocoding-api.open-meteo.com/v1/search";
export function condition(code: unknown): Sky | undefined {
  if (typeof code !== "number") return;
  if (code === 0 || code === 1) return "sun";
  if (code === 2) return "partly";
  if (code === 3) return "cloud";
  if ([45,48].includes(code)) return "fog";
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return "rain";
  if ([71,73,75,77,85,86].includes(code)) return "snow";
  if ([95,96,99].includes(code)) return "storm";
}
function between(n: unknown, min: number, max: number) {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? Math.round(n*10)/10 : null;
}
export function cell(latitude: unknown, longitude: unknown): Cell | undefined {
  const lat=between(latitude,-90,90), lon=between(longitude,-180,180);
  if (lat!==null && lon!==null) return {lat,lon};
}
export function forecastUrl(input: Cell) {
  const point = cell(input.lat,input.lon);
  if (!point) throw new Error("location");
  const url = new URL(base);
  url.search = new URLSearchParams({
    latitude: point.lat.toFixed(1), longitude: point.lon.toFixed(1),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    hourly:"weather_code,temperature_2m,precipitation_probability,is_day", forecast_hours:"8",
    forecast_days: "5", timezone: "auto", timeformat: "unixtime", wind_speed_unit:"ms",
  }).toString();
  return url;
}
type Shape = Record<string, unknown>;
const object = (x: unknown): Shape =>
  x && typeof x === "object" && !Array.isArray(x) ? x as Shape : {};
export function readForecast(payload: unknown, place?: Place, now = Date.now()): Forecast {
  const raw=object(payload), instant=object(raw.current);
  const sky=condition(instant.weather_code), temp=between(instant.temperature_2m, -100,70);
  const at=between(instant.time,1,4_102_444_800);
  if (!sky || temp===null || !at || Math.abs(now - at*1000)> 3*3600_000) throw new Error("forecast");
  const daily=object(raw.daily), offset=between(raw.utc_offset_seconds,-43200,50400);
  const outlook: Outlook[]=[];
  const item=(key:string,i:number)=>Array.isArray(daily[key]) ? daily[key][i] : undefined;
  if (offset!==null) for(let i=0;i<5;i++) {
    const time=between(item("time",i),at-172800,at+518400);
    const min=between(item("temperature_2m_min",i),-100,70), max=between(item("temperature_2m_max",i),-100,70);
    const weather=condition(item("weather_code",i));
    if(!time || min===null || max===null || max<min || !weather) continue;
    const day=new Date((time+offset)*1000).toISOString().slice(0,10);
    if (outlook.length && day<=outlook[outlook.length-1].day) continue;
    outlook.push({sky:weather,day,min,max,
      rain:between(item("precipitation_probability_max",i),0,100)});
  }
  // Ignore server-supplied labels. Use only supported IANA time zones,
  // so DST changes and cities overseas are not shown as local Seoul time.
  let zone: string | undefined;
  if (typeof raw.timezone === "string" && /^[a-zA-Z0-9_+\-/]{1,64}$/.test(raw.timezone)) {
    try { zone=new Intl.DateTimeFormat("en",{timeZone:raw.timezone}).resolvedOptions().timeZone; }
    catch { /* Use the explicitly labelled KST fallback. */ }
  }
  const hourly=object(raw.hourly);
  const hours:Hour[]=[];
  if (Array.isArray(hourly.time)) {
    const value=(key:string,i:number)=>Array.isArray(hourly[key]) ? hourly[key][i] : undefined;
    for(let i=0;i<Math.min(48,hourly.time.length) && hours.length<6;i++) {
      const time=between(hourly.time[i],at,at+12*3600);
      const temperature=between(value("temperature_2m",i),-100,70);
      const weather=condition(value("weather_code",i));
      if (!weather || temperature===null || time===null || time*1000<=now ||
          (hours.length && time*1000<=hours[hours.length-1].at)) continue;
      hours.push({at:time*1000,sky:weather,temperature,night:value("is_day",i)===0,
        rain:between(value("precipitation_probability",i),0,100)});
    }
  }
  return {zone,hours,source:place?"city":"device", place, at:at*1000, received:now, sky, night:instant.is_day===0,
    temperature:temp, feels:between(instant.apparent_temperature,-140,110),
    humidity:between(instant.relative_humidity_2m,0,100), wind:between(instant.wind_speed_10m,0,170),outlook};
}

async function getData(url: URL, signal: AbortSignal) {
  const result = await fetch(url, {
    credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer", signal,
  });
  if(!result.ok) throw new Error(result.status===429 ? "rate":"offline");
  return result.json() as Promise<unknown>;
}
export async function getForecast(location:Cell, signal:AbortSignal, place?: Place) {
  return readForecast(await getData(forecastUrl(location),signal),place);
}

export async function findCities(term:string, lang:string, signal:AbortSignal): Promise<Place[]> {
  const text=term.trim().normalize("NFC");
  if(text.length<2 || text.length>60 || /[\p{Cc}\p{Cf}]/u.test(text))return [];
  const url = new URL(gazetteer);
  url.search=new URLSearchParams({name:text,language: lang.split("-")[0] || "ko",count:"8",format:"json"}).toString();
  const raw=object(await getData(url,signal));
  const cities=new Map<string,Place>();
  if(Array.isArray(raw.results)) for(const r of raw.results.slice(0,8)){
    const result=object(r), pos=cell(result.latitude,result.longitude);
    if (!pos || typeof result.name!=="string" || !result.name.trim())continue;
    const names=[result.name,result.admin1,result.country].filter((s):s is string=>typeof s==="string"&&!!s.trim());
    const name=Array.from(new Set(names.map(s=>s.replace(/[\p{Cc}\p{Cf}]/gu,"").slice(0,70)))).join(", ");
    if(name) cities.set(pos.lat+","+pos.lon,{...pos,name});
  }
  return [...cities.values()];
}

// getCurrentPosition is invoked solely from an explicit button press. It
// cannot be cancelled by WebView2, so ignore callbacks after revoke/close.
export function locateOnce(geolocation: Geolocation | undefined, signal:AbortSignal,
  resolveDistrict?:(latitude:number,longitude:number)=>string|undefined): Promise<Cell & {district?:string}> {
  return new Promise((resolve,reject)=>{
    if(signal.aborted || !geolocation){ reject(new Error("location")); return; }
    const cancel=()=>reject(new Error("cancel"));
    signal.addEventListener("abort",cancel,{once:true});
    geolocation.getCurrentPosition(({coords})=>{
      signal.removeEventListener("abort",cancel);
      if(signal.aborted)return;
      const pos=cell(coords.latitude,coords.longitude);
      if(!pos){reject(new Error("location"));return;}
      const district=resolveDistrict?.(coords.latitude,coords.longitude);
      resolve(district?{...pos,district}:pos);
    },err=>{
      signal.removeEventListener("abort",cancel);
      if(!signal.aborted) reject(new Error(err.code===1?"denied":"location"));
    },{enableHighAccuracy:false,timeout:12_000,maximumAge:300_000});
  });
}
