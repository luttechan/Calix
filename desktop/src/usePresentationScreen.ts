import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";

// The user may already be in full screen. Don't restore a window we didn't
// enlarge. Serialise native calls when the user toggles twice before IPC
// completes. The in-app screen still fits the window if the OS declines.
type Owner = "app" | "browser" | undefined;
let nativeQueue:Promise<unknown>=Promise.resolve();

function native<T>(run:()=>Promise<T>):Promise<T>{
  const result=nativeQueue.then(run,run);
  nativeQueue=result.then(()=>{},()=>{});
  return result;
}

export function usePresentationScreen() {
  const [expanded,setExpanded]=useState(false);
  const claim=useRef<{pending: Promise<Owner>; browser:boolean} | null>(null);
  const leave=useCallback(()=>{
    const active=claim.current;
    if(!active)return;
    claim.current=null;
    setExpanded(false);
    if(!active.browser) {
      void native(async()=>{
        if(await active.pending==="app")await getCurrentWindow().setFullscreen(false);
      }).catch(()=>{});
    } else {
      void active.pending.then(async owner=>{
        if(owner==="browser"&&document.fullscreenElement===document.documentElement)
          await document.exitFullscreen();
      }).catch(()=>{});
    }
  },[]);
  function enter(){
    if(claim.current)return;
    const ticket:{pending:Promise<Owner>; browser:boolean}={
      pending:Promise.resolve(undefined), browser:!isTauri(),
    };
    claim.current=ticket;
    setExpanded(true);
    if(!ticket.browser){
      ticket.pending=native(async():Promise<Owner>=>{
        const app=getCurrentWindow();
        if(await app.isFullscreen() || claim.current!==ticket)return;
        await app.setFullscreen(true);
        return "app";
      }).catch(()=>undefined);
    }else if(!document.fullscreenElement && document.fullscreenEnabled){
      // Browser entry must run here, in the original user gesture.
      ticket.pending=(async():Promise<Owner>=>{
        await document.documentElement.requestFullscreen();
        return "browser";
      })().catch(()=>undefined);
    }
  }
  useEffect(()=>{
    const onExit=()=>{
      if(!document.fullscreenElement && claim.current?.browser)leave();
    };
    document.addEventListener("fullscreenchange",onExit);
    return ()=>{
      document.removeEventListener("fullscreenchange",onExit);
      leave();
    };
  },[leave]);
  return {expanded,enter,leave};
}
