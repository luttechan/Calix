import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { availableMonitors } from "@tauri-apps/api/window";
import { rpc } from "../bridge";
import { visiblePreferences, type DevicePreferences, defaults, effective, inHours, installLink, migrate, reconcile, routeOf,
  type Assistant, type Link, type Patch, type Preferences, type Probe, type Destination } from "./policy";

export const supportUrl=import.meta.env.VITE_COMPANION_URL || "https://luttechan.github.io/calix-companion/";
const blankProbe:Probe={state:"unknown",generation:""};
export type InstallStatus = {
  phase:"idle"|"downloading"|"checking"|"installing"|"finished"|"invalid"|"network"|"failed";
  received:number;total:number;
};
export type Host = {
  install:()=>void; progress?:InstallStatus; version?:string;
  scope?:string; storyKey?:string; vacant:boolean; absent:boolean;
  prefs:Preferences; ganaUnlocked:boolean; grantCheck:number; ready:boolean; link:Link; actor:Assistant; hidden:boolean; automatic:boolean;
  error:boolean; failure:boolean; busy:boolean; surface?:Destination; staging:boolean;
  change:(patch:Patch)=>void; check:(connect?:boolean)=>void; retry:()=>void;
  open:(destination:Destination)=>void; back:()=>void; toggle:()=>void; fault:()=>void;
};
export const CompanionContext=createContext<Host|null>(null);
export function useHost(){
  const env=useContext(CompanionContext);
  if(!env)throw new Error("Companion context missing");
  return env;
}

export function useOriginalStory(){
  const {ganaUnlocked,prefs}=useHost();
  return ganaUnlocked && prefs.resident!=="lisette";
}

type Frame = {scope:string;progress?:InstallStatus; prefs:DevicePreferences;ganaUnlocked:boolean;grantCheck:number;probe:Probe;busy:boolean;error:boolean;failure:boolean;surface?:Destination;external:boolean};
const fresh=(scope:string):Frame=>({scope,prefs:defaults,ganaUnlocked:false,grantCheck:0,probe:blankProbe,busy:false,error:false,failure:false,external:false});
type Workspace={scope:string;current:Frame;queue:Promise<void>;attempt:number;installing?:boolean;screens?:()=>Promise<void>;disposed:boolean};
const idle = () => () => {};
function watchMinutes(onChange: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, 60_000 - Date.now() % 60_000 + 10);
  }
  function refresh() {
    schedule();
    onChange();
  }
  schedule();
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

function prior(){
  try{
    // Only the first active profile consumes legacy keys from the shared webview.
    if(localStorage.getItem("calix:buddy-imported"))return null;
    const actor=localStorage.getItem("calix-orchard-assistant");
    const buddy=localStorage.getItem("calix:buddy-fruit");
    const hidden=actor==="off"||localStorage.getItem("calix:hide-assistant")==="1";
    return {actor,buddy,hidden};
  }catch{return null}
}
export const assistantEvent="companion:request";
export function enterCompanion(target:Destination){
  window.dispatchEvent(new CustomEvent(assistantEvent,{detail:target}));
}
let initialLaunch:Promise<string|null>|undefined;
let pendingTarget:Destination|undefined;
// Start this local read alongside the first planner request. The caller
// discards the ticket after the first paint. Verification and the external
// display check still run here before a character can be shown.
export function prefetchCompanion(scope: string) {
  const read = rpc<DevicePreferences>("companion.read", {context:scope});
  const ticket: { scope: string; read: typeof read; result?: DevicePreferences } = { scope, read };
  void read.then(value => { ticket.result = value; }, () => {});
  return ticket;
}
export function useCompanionHost(scope?:string, first?:ReturnType<typeof prefetchCompanion>, absent=false):Host {
  const [view,render]=useState<Frame>(()=>fresh(""));
  const [retryToken,reboot]=useState(0);
  const resource=useRef<Workspace|null>(null);
  const ready=!!scope&&scope===view.scope;
  const data=ready?view:fresh("");
  const link=installLink(data.prefs,data.probe);
  const ganaUnlocked=ready && link==="verified" && data.ganaUnlocked && !absent;
  const vacant=absent && (data.prefs.resident==="gana" || !!data.prefs.vacant);
  const settings=useMemo(()=>{
    const p=visiblePreferences(data.prefs,ganaUnlocked);
    if(!absent)return p;
    return {...p,assistant:data.prefs.assistant==="gana"?"off" as const:p.assistant};
  },[data.prefs,ganaUnlocked,absent]);
  // Only re-render the desktop when the actual privacy flag changes.
  const timed = useSyncExternalStore(settings.autoTime ? watchMinutes : idle, () => {
    if (!settings.autoTime) return false;
    const now = new Date();
    return inHours(settings.start, settings.end, now.getHours() * 60 + now.getMinutes());
  }, () => false);
  const automatic=timed||(settings.external&&data.external);
  const hidden=!ready||settings.publicMode||automatic;
  const actor=effective(settings,link,hidden,ganaUnlocked);
  const patch=useCallback((ws:Workspace,f:Partial<Frame>)=>{
    if(ws.disposed||ws!==resource.current)return;
    ws.current={...ws.current,...f};
    render(ws.current);
  },[]);
  const save=useCallback((ws:Workspace,fields:Patch)=>{
    if(ws.disposed||!ws.current.scope||!Object.keys(fields).length)return;
    if(!ws.current.ganaUnlocked && (fields.resident==="gana"||fields.assistant==="gana"))return;
    const prefs=ws.current.prefs;
    if(!(prefs.vacant && fields.resident) && Object.entries(fields).every(([key,value])=>prefs[key as keyof Preferences]===value))return;
    const next={...prefs,...fields,revision:prefs.revision+1};
    if(fields.resident)delete next.vacant;
    patch(ws,{prefs:next});
    ws.queue=ws.queue.then(async()=>{
      // The engine validates the originating profile context even on a late flush.
      const written=await rpc<DevicePreferences>("companion.save",{context:ws.scope,revision:prefs.revision,patch:fields});
      if(written.revision!==next.revision)throw Error("stale");
      if(written.ganaUnlocked!==true && ws.current.ganaUnlocked)patch(ws,{ganaUnlocked:false});
    }).catch(()=>{patch(ws,{error:true,ganaUnlocked:false})});
  },[patch]);
  const change=useCallback((fields:Patch)=>{
    const ws=resource.current;
    if(!ws||ws.scope!==scope)return;
    if(fields.external===true)patch(ws,{external:true});
    if(fields.disconnected){
      ws.attempt++;
      fields={...fields,generation:"",assistant:ws.current.prefs.assistant==="off"?"off":"fruit",destination:""};
      patch(ws,{surface:undefined,busy:false});
    }
    save(ws,fields);
  },[scope,save,patch]);
  const verify=useCallback(async(ws:Workspace,connect=false,initial?:DevicePreferences)=>{
    if(ws.installing)return;
    const attempt=++ws.attempt;
    patch(ws,{busy:true});
    let check:Probe;
    let current:DevicePreferences|undefined;
    try{
      [check,current]=await Promise.all([
        isTauri()?invoke<Probe>("companion_probe"):Promise.resolve(blankProbe),
        initial??rpc<DevicePreferences>("companion.read",{context:ws.scope}),
      ]);
      if(!check||!["missing","verified","unknown","unavailable","outdated"].includes(check.state))throw Error("unknown");
    }catch{check={state:"unavailable",generation:""}}
    if(ws.disposed||ws.attempt!==attempt)return;
    const allowed=current?.ganaUnlocked===true;
    // Only restore a previously masked choice when the device grant changes.
    // Never replace a more recent choice queued while the probe was running.
    const restore=allowed && !ws.current.ganaUnlocked && current && current.revision===ws.current.prefs.revision
      ? {resident:current.resident,assistant:current.assistant,vacant:current.vacant} : undefined;
    const resume=connect&&check.state==="verified"?{disconnected:false}:{};
    const p={...ws.current.prefs,...resume};
    save(ws,{...resume,...reconcile(p,check)});
    patch(ws,{
      probe:check,ganaUnlocked:allowed,busy:false,failure:false,
      ...(check.state==="verified"?{progress:undefined}:{}),
      grantCheck:allowed?attempt:0,
      ...(restore?{prefs:{...ws.current.prefs,...restore}}:{}),
    });
  },[patch,save]);
  const install=useCallback(async()=>{
    const ws=resource.current;
    if(!ws || ws.disposed || ws.scope!==scope || ws.installing || ws.current.busy)return;
    const failed:InstallStatus={phase:"failed",received:0,total:0};
    ws.installing=true;
    ++ws.attempt;
    patch(ws,{busy:true,failure:false,progress:{...failed,phase:"downloading"}});
    try{
      let response=await rpc<InstallStatus>("companion.install",{context:ws.scope});
      while(!ws.disposed && ["checking","downloading","installing"].includes(response.phase)){
        patch(ws,{progress:response});
        await new Promise(resolve=>window.setTimeout(resolve,400));
        if(ws.disposed)return;
        response=await rpc<InstallStatus>("companion.install.status",{context:ws.scope});
      }
      if(ws.disposed)return;
      if(response.phase!=="finished"){
        patch(ws,{busy:false,progress:response.phase==="idle"?failed:response});
        return;
      }
      ws.installing=false;
      patch(ws,{progress:{...response,phase:"checking"}});
      // Updating an installed but disconnected pack must not relink it.
      await verify(ws, !ws.current.prefs.disconnected);
      if(ws.current.probe.state!=="verified")patch(ws,{progress:failed});
      else void rpc("update.companion.refresh").catch(()=>{});
    }catch{
      patch(ws,{busy:false,progress:failed});
    }finally{
      ws.installing=false;
    }
  },[scope,verify,patch]);
  const check=useCallback((connect=false)=>{
    const ws=resource.current;
    if(ws&&ws.scope===scope)void verify(ws,connect);
  },[verify,scope]);
  const open=useCallback((destination:Destination)=>{
    const ws=resource.current;
    if(!ws?.current.scope||ws.scope!==scope)return;
    patch(ws,{surface:destination});
    if(installLink(ws.current.prefs,ws.current.probe)!=="verified")save(ws,{destination});
    else if(ws.current.prefs.destination)save(ws,{destination:""});
  },[scope,patch,save]);
  const back=useCallback(()=>{
    const ws=resource.current;
    if(ws&&ws.scope===scope)patch(ws,{surface:undefined});
  },[scope,patch]);
  const toggle=useCallback(()=>{
    const ws=resource.current;
    if(!ws?.current.scope||ws.scope!==scope)return;
    change({publicMode:!ws.current.prefs.publicMode});
  },[scope,change]);
  const fault=useCallback(()=>{
    const ws=resource.current;
    if(ws&&ws.scope===scope)patch(ws,{failure:true,probe:{state:"unavailable",generation:""}});
  },[patch,scope]);
  useLayoutEffect(()=>{
    if(!scope){resource.current=null;render(fresh(""));return}
    const ws:Workspace={scope,current:fresh(""),queue:Promise.resolve(),attempt:0,disposed:false};
    resource.current=ws;
    render(ws.current);
    let monitor=0;
    const screens=async()=>{
      if(!isTauri()||!ws.current.prefs.external)return;
      const key=++monitor;
      const external=await availableMonitors().then(displays=>displays.length>1).catch(()=>true);
      if(monitor===key&&ws.current.prefs.external&&external!==ws.current.external)patch(ws,{external});
    };
    const boot=async()=>{
      try{
        const ticket = first?.scope === scope && !retryToken ? first : undefined;
        const initial = ticket?.result ?? await (ticket?.read ?? rpc<DevicePreferences>("companion.read",{context:scope}));
        if (ws.disposed) return;
        const {ganaUnlocked:flag,...prefs}=initial;
        const legacy=prefs.migrated?null:prior();
        const reward=legacy?.buddy?await rpc<{earnedTier:number;grape:boolean}>("focus.rewards"):null;
        if(ws.disposed)return;
        ws.current={...ws.current,prefs,ganaUnlocked:flag===true,external:prefs.external};
        if (prefs.external) await screens();
        if(ws.disposed)return;
        ws.current.scope=scope;
        const logical=prefs.vacant?{}:migrate(prefs,legacy??{actor:null,buddy:null,hidden:false},reward?.earnedTier??0,!!reward?.grape,flag===true);
        save(ws,logical);
        if(legacy)void ws.queue.then(()=>{if(!ws.disposed&&!ws.current.error)try{localStorage.setItem("calix:buddy-imported","1")}catch{/* storage disabled */}});
        void verify(ws,false,initial);
        if(isTauri()){
          initialLaunch??=invoke<string|null>("companion_launch").catch(()=>null);
          const target=routeOf((await initialLaunch)??undefined);
          if(ws.disposed)return;
          initialLaunch=Promise.resolve(null);
          const destination=pendingTarget||target;
          pendingTarget=undefined;
          if(destination)open(destination);
        }
      }catch{patch(ws,{error:true});}
    };
    void boot();
    let lastCheck=0;
    const active=()=>{
      if(ws.disposed||!ws.current.scope)return;
      void screens();
      if(Date.now()-lastCheck>1200&&!ws.current.busy){
        lastCheck=Date.now();
        void verify(ws);
      }
    };
    ws.screens = screens;
    const periodic=setInterval(()=>{if(!document.hidden&&(ws.current.surface||ws.current.ganaUnlocked))active()},60000);
    window.addEventListener("focus",active);
    return ()=>{
      ws.disposed=true;
      clearInterval(periodic);
      window.removeEventListener("focus",active);
    };
  },[scope,retryToken,patch,save,verify,open]);
  useEffect(() => {
    if (!ready || !settings.external || !isTauri()) return;
    const ws = resource.current;
    if (!ws?.screens || ws.scope !== scope) return;
    const inspect = ws.screens;
    // A newly enabled preference is conservatively hidden until detection.
    if (ws.current.external) void inspect();
    const timer = window.setInterval(inspect, 4000);
    return () => window.clearInterval(timer);
  }, [ready, scope, settings.external, retryToken]);
  useEffect(()=>{
    const receive=(key?:string)=>{
      const route=routeOf(key);
      if(!route)return;
      if(!ready)pendingTarget=route;
      else{open(route);check()}
    };
    const listener=(event:Event)=>receive((event as CustomEvent<string>).detail);
    window.addEventListener(assistantEvent,listener);
    const cleanup=isTauri()?listen<string>("companion:open",event=>receive(event.payload)):null;
    const keys=(e:KeyboardEvent)=>{
      if(ready&&(e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.code==="KeyP"){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)toggle();
      }
    };
    window.addEventListener("keydown",keys,true);
    return ()=>{
      window.removeEventListener(assistantEvent,listener);
      window.removeEventListener("keydown",keys,true);
      if(cleanup)void cleanup.then(f=>f()).catch(()=>{});
    };
  },[toggle,ready,check,open]);
  useLayoutEffect(()=>{
    document.documentElement.toggleAttribute("data-public",hidden);
    const d = document.documentElement.dataset;
    if (d.partner !== actor) d.partner = actor;
    if (d.place !== settings.theme) d.place = settings.theme;
    if(hidden){
      window.dispatchEvent(new Event("calix:privacy"));
      window.speechSynthesis?.cancel();
    }
  },[hidden,actor,settings.theme]);
  // Leave a neutral gate after hiding a story. A scene or sound may restart
  // only after another explicit press from the player.
  const [held,setHeld]=useState(false);
  useLayoutEffect(()=>{
    if(!ready||!data.surface)setHeld(false);
    else if(hidden)setHeld(true);
  },[ready,hidden,data.surface]);
  const show=useCallback((target:Destination)=>{setHeld(false);open(target)},[open]);
  return useMemo(()=>({
    scope,storyKey:data.prefs.storyKey,vacant,absent,prefs:settings, ganaUnlocked, grantCheck:data.grantCheck, ready, link, hidden, automatic, actor, error:view.error, failure:data.failure,
    install, version:data.probe.version, progress:data.progress, busy:data.busy, surface:data.surface,staging:held,
    change,check,open:show,back,toggle,retry:()=>reboot(n=>n+1),fault,
  }),[scope,data.prefs.storyKey,vacant,absent,settings,ganaUnlocked,data.grantCheck,ready,link,hidden,automatic,actor,view.error,data.failure,install,data.probe.version,data.progress,data.busy,data.surface,held,change,check,show,back,toggle,fault]);
}
