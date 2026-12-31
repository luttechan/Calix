import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Illustration } from "./scenes";
import { picture, substitute } from "./artwork";

export function InsetImage({art,alt=""}:{art:Illustration;alt?:string}) {
  const [missing,setMissing]=useState<string>();
  const [blank,hide]=useState<string>();
  const src=(missing!==art && picture(art)) || substitute(art);
  if(!src || blank===art)return null;
  return <img src={src} data-fallback={src!==picture(art)} draggable={false} alt={alt} onError={()=>{
    if(src===substitute(art)) hide(art);
    else setMissing(art);
  }}/>;
}

export function StudyTable() {
  return <div className="ep-wall-text" aria-hidden>
    <div>{["운동","외국어","전공","식사","동아리","자유 시간"].map(item=><span key={item}>{item}</span>)}</div>
    <div>{["월","화","수","목","금","토"].map((item,i)=><span key={item}>{item}　{["○ ○","○","—","○ ○ ○","○ ○","○ ○ ○"][i]}</span>)}</div>
  </div>;
}

type Frame = { art:Illustration; src:string; original:boolean };

// Decode before replacing the displayed frame. Keep at most two layers while
// crossfading and discard late completions after a rewind, exit or branch.
export function Plates({art,line}:{art:Illustration;line:number}) {
  const [frames,display]=useState<Frame[]>([]);
  const front=useRef<Frame | undefined>(undefined);
  useLayoutEffect(()=>{
    let cancelled=false;
    function commit(frame?:Frame) {
      if(cancelled)return;
      const prev=front.current;
      front.current=frame;
      if(!frame)display([]);
      else display(prev && prev.art!==frame.art ? [prev,frame] : [frame]);
    }
    if(art==="black")commit();
    else if(front.current?.art!==art) {
      async function load() {
        for(const url of [picture(art),substitute(art)]) {
          if(cancelled)return;
          if(!url)continue;
          const img=new Image();
          img.src=url;
          try {await img.decode();}
          catch {continue;}
          commit({art,src:url,original:url===picture(art)});
          return;
        }
        commit();
      }
      void load();
    }
    return ()=>{cancelled=true;};
  },[art]);
  useEffect(()=>{
    if(frames.length<2)return;
    const id=window.setTimeout(()=>display(now=>now===frames?[now[1]]:now),280);
    return ()=>clearTimeout(id);
  },[frames]);
  return <>{frames.map(frame=><div className="ep-still" data-scene={frame.art} key={frame.art}>
    <img src={frame.src} alt="" draggable={false}/>
    {frame.art==="c-wall" && frame.original && <StudyTable/>}
    {frame.art==="c-quiz" && art===frame.art && frame.original &&
      <span className="ep-written" lang={line>=2444?"ja":"ko"}>{line>=2444?"約束":line>=2434?"약속":"?"}</span>}
  </div>)}</>;
}
