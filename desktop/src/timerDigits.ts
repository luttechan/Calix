import {useSyncExternalStore} from "react";
import { useGlassSettings } from "./glassTheme";

export const timerFaces = [
  {id:"grotesk",label:"고딕"},
  {id:"hairline",label:"가는 고딕"},
  {id:"classic",label:"명조"},
  {id:"rounded",label:"라운드"},
  {id:"dots",label:"도트 매트릭스"},
  {id:"airport",label:"플립 보드"},
  {id:"segment",label:"디지털 LCD"},
  {id:"wire",label:"네온 튜브"},
  {id:"pixel",label:"픽셀 블록"},
] as const;

export type TimerFace = typeof timerFaces[number]["id"];
const key="calix:focus-digits:v1";

function parsed(value:unknown) {
  return timerFaces.find(face=>face.id===value)?.id;
}
export function resolveFace(raw:unknown,beta:boolean):TimerFace {
  return parsed(raw) ?? (beta ? "dots" : "grotesk");
}
function read() {
  try { return parsed(localStorage.getItem(key)); } catch { return; }
}

let active=read();
const observers=new Set<()=>void>();
const changed=()=>{for(const listener of observers)listener()};
function storageChange(e:StorageEvent){
  if(e.key===key||e.key===null){active=read();changed()}
}
function subscribe(update:()=>void) {
  if(!observers.size)window.addEventListener("storage",storageChange);
  observers.add(update);
  return ()=>{
    observers.delete(update);
    if(!observers.size)window.removeEventListener("storage",storageChange);
  };
}

export function useTimerFace() {
  const {enabled}=useGlassSettings();
  const face=useSyncExternalStore(subscribe,()=>active);
  return resolveFace(face,enabled);
}
export function chooseTimerFace(next:TimerFace) {
  active=next;
  try { localStorage.setItem(key,next); } catch { /* Keep the choice for this session. */ }
  changed();
}

// Segment order: top, upper right, lower right, bottom, lower left, upper left, middle.
const segments=["abcdef","bc","abdeg","abcdg","bcfg","acdfg","acdefg","abc","abcdefg","abcdfg"];
export const segmentPath=[
  "M2 0 H10 L11 1 10 2H2L1 1Z","M11 1.3 12 2.3V8L11 9 10 8V2.3Z",
  "M11 9.4 12 10.4V16L11 17 10 16V10.4Z","M2 16.5 H10L11 17.5 10 18.5H2L1 17.5Z",
  "M1 9.4 2 10.4V16L1 17 0 16V10.4Z","M1 1.3 2 2.3V8L1 9 0 8V2.3Z",
  "M2 8.2H10L11 9.2 10 10.2H2L1 9.2Z",
];
export function segmentCode(decimal:string) {
  if(!/^\d$/.test(decimal))return "";
  return segments[Number(decimal)];
}
export const displayTime=(text:string)=>/^\d+(?::\d\d){1,2}$/.test(text);
