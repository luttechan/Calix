import { invoke, isTauri } from "@tauri-apps/api/core";
import { rpc } from "../bridge";

export type Expression="voice"|"found"|"look"|"shy"|"moved"|"wipe"|"wish"|"relief"|"usual";
export type ReturnView = { day:string; step:number } & (
  {phase:"absent"}|
  {phase:"requested"; letter:string[]}|
  {phase:"reunion"; beat:{face:Expression; text?:string; options?:string[]}}|
  {phase:"complete"; together?:number}
);
export type Decision="request"|"approve"|"advance";
export function saveProgress(context:string,day:string,action:Decision|"finish",step?:number,reply?:number) {
  return rpc<ReturnView>("graduation.gana."+action,{context,day,step,reply});
}

// A stale teardown from a lock or a quick profile switch must not disarm
// the next profile. Keep the WebView close command in order.
let delivery=Promise.resolve();
let target=false;
export function watchClose(enabled:boolean) {
  if(!isTauri() || target===enabled)return;
  target=enabled;
  delivery=delivery.then(async()=>{
    if(target!==enabled)return;
    try{await invoke("companion_exit_guard",{enabled})}
    catch{
      if(target===enabled)await invoke("companion_exit_guard",{enabled}).catch(()=>{});
    }
  });
}
export const dismissed=new Set<string>();
export function closingKey(e:KeyboardEvent){
  return (e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="q" && !e.altKey && !e.shiftKey;
}
