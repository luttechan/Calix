import { useEffect,useRef } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

// All markup is built by the renderer. A pasted formula cannot load an
// external asset or use a trusted macro, or share definitions across notes.
export default function NoteMath({text,block}:{text:string;block?:boolean}) {
  const ref=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const el=ref.current;
    if(!el)return;
    try{
      if(text.length>1200)throw new Error();
      katex.render(text,el,{displayMode:!!block,trust:false,strict:"error",throwOnError:true,maxSize:20,maxExpand:180});
    }catch{
      el.textContent=text;
    }
  },[text,block]);
  return <span ref={ref} className={block?"kn-math-block":"kn-inline-math"} aria-label={text}/>;
}
