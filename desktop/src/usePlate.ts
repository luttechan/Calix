import { useEffect, useState } from "react";
import type { AssistantId } from "./AssistantBond";

export type Cast = { id: AssistantId; atlasBytes?: number };
type Plate = "lamp" | "rain" | "blossom" | "promise" | "recall" | "spring" | "hello";
const art = import.meta.glob<string>(["./assets/orchard-companion-memo-*.png","./assets/orchard-companion-lisette-{lamp,rain,blossom,spring,hello}.webp"], { eager:true, query:"?url", import:"default" });

export function usePlate({id}: Cast, key?: Plate) {
  const path = key && art[id==="lisette" ? `./assets/orchard-companion-lisette-${key}.webp` : `./assets/orchard-companion-memo-${key}-${id}.png`];
  const [frame,setFrame] = useState<{path:string;url?:string}>();
  useEffect(()=>{
    if(!path) return;
    let alive = true;
    const image = new Image();
    image.src = path;
    void image.decode().then(()=>{
      if(alive) setFrame({path,url:path});
    }).catch(()=>{if(alive) setFrame({path});});
    return ()=>{alive=false;};
  },[path]);
  const ready = !!path && frame?.path === path;
  return {url: ready ? frame.url : undefined, loading:!!path && !ready};
}
