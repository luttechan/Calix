import { useEffect, useState } from "react";
import { assistantArtwork, unlockAssistantAsset } from "./OrchardAssistant";
import type { AssistantId } from "./AssistantBond";

export type Cast = { id: AssistantId; atlasBytes?: number };
type Plate = "lamp" | "rain" | "blossom" | "promise" | "recall" | "spring";
const art = import.meta.glob<string>("./assets/orchard-memo-*.{webp,bin}", { eager:true, query:"?url", import:"default" });

// Read a private plate only while the corresponding installed companion is on stage.
export function usePlate({id,atlasBytes}: Cast, key?: Plate) {
  const path = key && art[`./assets/orchard-memo-${key}-${id}.${id === "gana" ? "bin" : "webp"}`];
  const [frame,setFrame] = useState<{path:string;url?:string;size?:number}>();
  useEffect(()=>{
    if(!path) return;
    let alive=true;
    let temporary: string | undefined;
    async function prepare(src:string) {
      let url=src;
      if(id==="gana"){
        if(!atlasBytes) throw Error("assistant");
        const atlas=await assistantArtwork(atlasBytes, "orchard", ()=>alive);
        if(!alive) return;
        if(!atlas) throw Error("assistant");
        const data=await unlockAssistantAsset(atlas,src);
        if(!alive) return;
        url=temporary=URL.createObjectURL(data);
      }
      const image=new Image();
      image.src=url;
      await image.decode();
      if(alive) setFrame({path:src,url,size:atlasBytes});
    }
    void prepare(path).catch(()=>{if(alive)setFrame({path,size:atlasBytes});});
    return ()=>{
      alive=false;
      if(temporary) URL.revokeObjectURL(temporary);
    };
  },[path,atlasBytes,id]);
  const ready=!!path && frame?.path===path && frame.size===atlasBytes;
  return {url: ready ? frame?.url : undefined, loading:!!path && !ready};
}
