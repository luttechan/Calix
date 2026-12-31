import { afterEach, describe, expect, it, vi } from "vitest";
import { cell, condition, currentSky, findCities, forecastUrl, getForecast, liveFor, locateOnce, nextForecastChange, readForecast, retryAfter } from "./forecast";

const instant=Date.UTC(2026,11,27,9,30);
const now=instant/1000;
const weather={
  utc_offset_seconds:32400,
  latitude:35.23459,longitude:129.015625, extra:"unused",
  current:{time:now,is_day:0,weather_code:3,temperature_2m:2.44,apparent_temperature:-3,
    relative_humidity_2m:54,wind_speed_10m:9.5},
  daily:{time:[Date.UTC(2026,11,26,15)/1000, Date.UTC(2026,11,27,15)/1000],
    temperature_2m_min:[-7,-6],temperature_2m_max:[4,6],weather_code:[80,99],precipitation_probability_max:[0,90]}
};
const signal=()=>new AbortController().signal;
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()});

describe("weather cells and session boundaries",()=>{
  it("discards invalid coordinates and rounds both inputs before assembling a request",()=>{
    expect(cell(0,0)).toEqual({lat:0,lon:0});
    expect(cell(-35.18223,-129.09372)).toEqual({lat:-35.2,lon:-129.1});
    for(const bad of [NaN,Infinity,undefined,null,"35",91,-91])expect(cell(bad,129)).toBeUndefined();
    expect(cell(1,-181)).toBeUndefined();
    expect(()=>forecastUrl({lat:1,lon:-181})).toThrow();
    const u=forecastUrl({lat:35.182546,lon:129.085612});
    expect(u.origin+u.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(u.searchParams.get("latitude")).toBe("35.2");
    expect(u.searchParams.get("longitude")).toBe("129.1");
    expect(u.href).not.toContain("35.182");
  });
  it("never asks for position on abort, and ignores callbacks after closing the panel",async()=>{
    const request=vi.fn();
    const g={getCurrentPosition:request} as unknown as Geolocation;
    const closed=new AbortController();
    closed.abort();
    await expect(locateOnce(g,closed.signal)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    const open=new AbortController();
    const result=locateOnce(g,open.signal);
    expect(request.mock.calls[0][2]).toMatchObject({enableHighAccuracy:false,timeout:12000});
    open.abort();
    request.mock.calls[0][0]({coords:{latitude:0,longitude:0}});
    await expect(result).rejects.toThrow("cancel");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("does not infer the city from an IP address on refusal or when the OS is unavailable",async()=>{
    const net=vi.fn();vi.stubGlobal("fetch",net);
    const fake={getCurrentPosition:vi.fn((_,fail)=>fail({code:1,message:"raw error"}))} as unknown as Geolocation;
    await expect(locateOnce(fake,signal())).rejects.toThrow("denied");
    await expect(locateOnce(undefined,signal())).rejects.toThrow("location");
    expect(net).not.toHaveBeenCalled();
  });
  it("keeps the city lookup manual and handles malformed or duplicate geocoder results",async()=>{
    const net=vi.fn().mockResolvedValue({ok:true,json:async()=>({results:[
      {latitude:35.18,longitude:129.07,name:"부산",admin1:"부산",country:"대한민국"},
      {latitude:35.19,longitude:129.08,name:"부산",admin1:"부산",country:"대한민국"},
      {latitude:901,longitude:-121,name:"invalid"},{latitude:1,longitude:2},null,
    ]})});
    vi.stubGlobal("fetch",net);
    for(const input of ["", "a","a\nb","x".repeat(62)])expect(await findCities(input,"ko-KR",signal())).toEqual([]);
    expect(net).not.toHaveBeenCalled();
    expect(await findCities(" 부산 ","ko-KR",signal())).toEqual([{lat:35.2,lon:129.1,name:"부산, 대한민국"}]);
    const [url,options]=net.mock.calls[0];
    expect(url.origin+url.pathname).toBe("https://geocoding-api.open-meteo.com/v1/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({name:"부산",count:"8",language:"ko",format:"json"});
    expect(options).toMatchObject({cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  });
  it("uses the returned time zone at midnight and stores no device location in results",()=>{
    const data=readForecast(weather,undefined,instant);
    expect(data).toMatchObject({source:"device",sky:"cloud",temperature:2.4,night:true,wind:9.5,humidity:54});
    expect(JSON.stringify(data)).not.toContain("35.234");
    expect(data.outlook).toEqual([{day:"2026-12-27",min:-7,max:4,sky:"rain",rain:0},
      {day:"2026-12-28",min:-6,max:6,sky:"storm",rain:90}]);
    expect(currentSky(data,instant-1)).toBeUndefined();
    expect(currentSky(data,instant+liveFor-1)).toBe(data);
    expect(currentSky(data,instant+liveFor)).toBeUndefined();
  });
  it("schedules only retry readiness and expiry when reopening an observation", () => {
    expect(nextForecastChange(instant, instant - 1)).toBe(instant);
    expect(nextForecastChange(instant, instant + 29000)).toBe(instant + retryAfter);
    expect(nextForecastChange(instant, instant + retryAfter)).toBe(instant + liveFor);
    expect(nextForecastChange(instant, instant + liveFor)).toBeUndefined();
  });
  it("ignores missing optional measures and rejects stale or unusable readings",()=>{
    for(const code of [45,48])expect(condition(code)).toBe("fog");
    for(const code of [71,73,75,77,85,86])expect(condition(code)).toBe("snow");
    for(const code of [51,53,55,56,57,61,63,65,66,67,80,81,82])expect(condition(code)).toBe("rain");
    for(const code of [0,1])expect(condition(code)).toBe("sun");
    expect(condition(2)).toBe("partly");
    expect(condition("0")).toBeUndefined();
    expect(()=>readForecast(weather,undefined,instant+4*3600_000)).toThrow("forecast");
    for(const value of [null,{}, [], {current:{time:now,temperature_2m:-999,weather_code:0}}])
      expect(()=>readForecast(value,undefined,instant)).toThrow("forecast");
    expect(readForecast({current:{time:now,temperature_2m:0,weather_code:0}},undefined,instant))
      .toMatchObject({humidity:null,wind:null,feels:null,outlook:[],temperature:0});
  });
  it("selects six future hours, ignores duplicate observations and validates the display zone",()=>{
    const time=Array.from({length:10},(_,i)=>now+(i-1)*3600);
    time[3]=time[2];
    const hourly={time,temperature_2m:time.map(()=>-0.4),weather_code:time.map(()=>61),
      precipitation_probability:time.map((_,i)=>i===4?120:36),is_day:time.map(()=>0)};
    const r=readForecast({...weather,hourly,timezone:"Asia/Tokyo"},undefined,instant);
    expect(r.zone).toBe("Asia/Tokyo");
    expect(r.hours.map(h=>h.at)).toEqual([1,3,4,5,6,7].map(n=>instant+3_600_000*n));
    expect(r.hours[0]).toMatchObject({temperature:-.4,night:true,sky:"rain",rain:36});
    expect(r.hours[1].rain).toBeNull();
    expect(readForecast({...weather,timezone:"Imaginary/City"},undefined,instant).zone).toBeUndefined();
    expect(readForecast(weather,undefined,instant).hours).toEqual([]);
  });
  it("sends only the defined forecast request and does not retry a rate limit",async()=>{
    vi.useFakeTimers();vi.setSystemTime(instant);
    const task=signal();
    const net=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>weather}).mockResolvedValueOnce({ok:false,status:429});
    vi.stubGlobal("fetch",net);
    const place={lat:35.2,lon:129.1,name:"Busan"};
    const result=await getForecast(place,task,place);
    expect(result.source).toBe("city");
    const [address,options]=net.mock.calls[0];
    expect(address.href).not.toContain("Busan");
    expect(options).toEqual({cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:task});
    await expect(getForecast(place,task)).rejects.toThrow("rate");
    expect(net).toHaveBeenCalledTimes(2);
  });
});
