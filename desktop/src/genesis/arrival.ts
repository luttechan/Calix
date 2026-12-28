import { useEffect, useRef, useState } from "react";
import { rpc } from "../bridge";

export type SceneVisit={scene:"home"|"goodnight";context:string;encore?:boolean};
export const relay="calix:genesis:home";
function pending() {
  return rpc<SceneVisit|null>("focus.genesis.pending",{route:"original"},1800);
}

export function useEpilogue(context:string|undefined, home:boolean, toHome:()=>void, original=true) {
  const [screen,setScreen]=useState<SceneVisit>();
  const [ticket,arrive]=useState<SceneVisit>();
  const navigate=useRef(toHome);
  navigate.current=toHome;
  useEffect(()=>{
    const listener=(event:Event)=>{
      const info=(event as CustomEvent<SceneVisit>).detail;
      if(!context||info?.context!==context)return;
      if(original)arrive({scene:"home",context,encore:!!info.encore});
      navigate.current();
    };
    window.addEventListener(relay,listener);
    return ()=>window.removeEventListener(relay,listener);
  },[context,original]);
  useEffect(()=>{
    setScreen(undefined);arrive(undefined);
  },[context,original]);
  useEffect(()=>{
    if(!original||!home||!context||!ticket) return;
    let mounted=true;
    let watcher:MutationObserver|undefined;
    async function display(){
      let intent:SceneVisit|null=null;
      try {intent=await pending()} catch {return}
      if(!mounted)return;
      const message=intent?.scene==="home" ? intent : ticket?.encore?ticket:null;
      if(!message||message.context!==context)return;
      function show() {
        if(!mounted||document.querySelector("dialog[open]"))return;
        watcher?.disconnect();
        setScreen(message!);
      }
      if(document.querySelector("dialog[open]")){
        watcher=new MutationObserver(show);
        watcher.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
      }else show();
    }
    void display();
    return ()=>{mounted=false;watcher?.disconnect()};
  },[home,context,ticket,original]);
  return {
    scene:original&&screen?.context===context?screen:undefined,
    leave(){setScreen(undefined);arrive(undefined)},
    async goodnight(){
      if(!original || !context || screen) return false;
      // A missing optional pack or an old local engine must not prevent exit.
      const note=await pending().catch(()=>null);
      if(note?.scene!=="goodnight"||note.context!==context)return false;
      setScreen(note);
      return true;
    },
  };
}
