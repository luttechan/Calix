import { useEffect, useRef, useState, type RefObject } from "react";
import { rpc } from "../bridge";
import { ProjectionAudio } from "./score";
import type { Line } from "./script";
import type { Passport } from "./Cards";

const settingsKey="calix:genesis:controls:1";
export type Preferences={ muted:boolean; volume:number; instant:boolean; speed:number };
export function readControls(): Preferences {
  try {
    const p=JSON.parse(localStorage.getItem(settingsKey)||"{}");
    if(p && [0.7,1,1.5,2].includes(p.speed) && typeof p.volume==="number" &&
       p.volume>0 && p.volume<=1 && Number.isFinite(p.volume)) {
      return {muted:!!p.muted,volume:p.volume,instant:!!p.instant,speed:p.speed};
    }
  } catch { /* optional offline preferences */ }
  return {muted:false,volume:.62,instant:false,speed:1};
}
export function useControls(){
  const [controls,change]=useState(readControls);
  function update(patch:Partial<Preferences>) {
    const next={...controls,...patch};
    change(next);
    try{localStorage.setItem(settingsKey,JSON.stringify(next));}catch{ /* keep in memory */ }
  }
  return {controls,update};
}

export function useProjectionAudio(context:AudioContext|undefined, line:Line|undefined, volume:number, paused:boolean) {
  const [bus,setBus]=useState<ProjectionAudio>();
  const [silent,warn]=useState(false);
  const startLevel=useRef(volume);
  useEffect(()=>{
    let alive=true;
    let sound:ProjectionAudio|undefined;
    // StrictMode rehearses effect cleanup. Only claim the caller's gesture-
    // opened audio context if this view will actually remain mounted.
    queueMicrotask(()=>{
      if(!alive) return;
      sound=ProjectionAudio.begin(startLevel.current,context);
      if(!sound) warn(true);
      sound?.onMissing(()=>{ if(alive) warn(true); });
      setBus(sound);
    });
    return ()=>{alive=false;sound?.stop()};
  },[context]);
  useEffect(()=>{bus?.volume(volume)},[volume,bus]);
  useEffect(()=>{bus?.pause(paused)},[bus,paused]);
  useEffect(()=>{ if(line)bus?.apply(line); },[line,bus]);
  return {bus,silent};
}

export function useVisible(dialog:RefObject<HTMLDialogElement|null>){
  const [hidden,set]=useState(document.hidden);
  useEffect(()=>{
    const node=dialog.current!;
    if(!node.open)node.showModal();
    const refresh=()=>set(document.hidden);
    refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      document.removeEventListener("visibilitychange",refresh);
      if(node.open)node.close();
    };
  },[dialog]);
  return hidden;
}

// The clock belongs to a single cue. It doesn't drift forward while hidden,
// paused, suspended, reading the log or choosing a port.
export function useClock(line:Line, paused:boolean, full:boolean, auto:boolean, next:()=>void) {
  const timer=useRef({line,elapsed:0});
  const [frame,set]=useState({line,elapsed:0});
  const action=useRef(next);
  action.current=next;
  const choosing=line.card==="reach";
  const moving=choosing || line.card==="credits" || line.card==="roll";
  const length=line.duration ?? (choosing ? 3200 : auto && full && !line.card ?
    Math.min(4950,Math.max(1500,920+Array.from(line.text).length*64)) : 0);
  useEffect(()=>{
    if(timer.current.line!==line || !length) timer.current={line,elapsed:0};
    if(paused||!length) return;
    const state=timer.current;
    let raf=0,last=performance.now(),painted=-200;
    function step(now:number) {
      if(!document.hidden)state.elapsed+=Math.min(100,Math.max(0,now-last));
      last=now;
      if(state.elapsed>=length){
        if(choosing) set({line,elapsed:length});
        else action.current();
        return;
      }
      if(moving && state.elapsed-painted>=50){
        painted=state.elapsed;set({line,elapsed:painted});
      }
      raf=requestAnimationFrame(step);
    }
    raf=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(raf);
  },[paused,line,length,choosing,moving]);
  return frame.line===line ? frame.elapsed : 0;
}

export class Bookmark {
  private chain:Promise<unknown> = Promise.resolve();
  private last:Line|undefined;
  private job=0;
  constructor(private stage:number, private passport:Passport) {}
  private args(){return {stage:this.stage,context:this.passport.context,route:this.passport.route};}
  stop(){window.clearTimeout(this.job)}
  save(line:Line){
    this.stop();
    this.chain=this.chain.catch(()=>{}).then(async()=>{
      if(this.last===line) return;
      await rpc("focus.genesis.save",{...this.args(),position:{chapter:line.chapter,line:line.ordinal}});
      this.last=line;
    });
    return this.chain;
  }
  defer(line:Line,callback:(ok:boolean)=>void) {
    this.stop();
    this.job=window.setTimeout(()=>{void this.save(line).then(()=>callback(true),()=>callback(false))},650);
  }
  async clear(){
    this.stop();
    await this.chain.catch(()=>{});
    await rpc("focus.genesis.clear",this.args());
    this.last=undefined;
  }
}
