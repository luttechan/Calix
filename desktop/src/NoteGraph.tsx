import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { t } from "./i18n";
import { basis,graphHeight,graphWidth,noteLayout,zoomAround } from "./noteLayout";
import type { Network } from "./noteNetwork";

export default function NoteGraph({data,center,go,filter,local,setLocal}:{
  data: Network; center:string; go:(id:string)=>void;filter?:Set<string>;
  local:boolean; setLocal:(v:boolean)=>void;
}){
  const model=useMemo(()=>noteLayout(data,center,local,filter),[data,center,local,filter]);
  const [view,set]=useState(basis);
  const [hover,point]=useState("");
  const frame=useRef<SVGSVGElement>(null);
  const drag=useRef<{n:number;x:number;y:number;view:typeof basis;didMove:boolean;id?:string}|undefined>(undefined);
  const [moved,shift]=useState(new Map<string,{x:number;y:number}>());
  useEffect(()=>{set(basis);point("");shift(new Map());drag.current=undefined},[model]);
  const home=()=>{shift(new Map());set(basis)};
  function localPoint(x:number,y:number) {
    const matrix=frame.current?.getScreenCTM();
    return matrix ? new DOMPoint(x,y).matrixTransform(matrix.inverse()) : {x,y};
  }
  useEffect(()=>{
    const el=frame.current;
    if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(e.ctrlKey||e.metaKey||e.deltaY===0)return;
      e.preventDefault();
      const {x,y}=localPoint(e.clientX,e.clientY);
      set(old=>zoomAround(old,old.k*Math.exp(-Math.sign(e.deltaY)*.15),x,y));
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[]);
  const active=hover||center;
  const linked=new Set([active]);
  for(const {a,b} of model.edges){
    if(a.id===active)linked.add(b.id);
    if(b.id===active)linked.add(a.id);
  }
  const hoverRow=data.rows.get(active)?.row;
  const token=(value:string)=>Array.from(value).length>10?Array.from(value).slice(0,9).join("")+"…":value;
  return <section className="kn-graph" aria-label={t("연결 그래프")}>
    <div className="kn-graph-tools">
      <div className="segmented">
        <button type="button" aria-pressed={!local} onClick={()=>setLocal(false)}>{t("전체")}</button>
        <button type="button" aria-pressed={local} onClick={()=>setLocal(true)}>{t("주변 연결")}</button>
      </div>
      <span title={t("표시한 문서")}>{model.pins.length} / {model.total}</span>
      <button type="button" className="icon-button" aria-label={t("축소")} title={t("축소")}
        disabled={view.k<=.6} onClick={()=>set(v=>zoomAround(v,v.k/1.25))}><Minus size={15}/></button>
      <button type="button" className="icon-button" aria-label={t("원래 크기")} title={t("원래 크기")}
        onClick={home}><LocateFixed size={16}/></button>
      <button type="button" className="icon-button" aria-label={t("확대")} title={t("확대")}
        disabled={view.k>=4} onClick={()=>set(v=>zoomAround(v,v.k*1.25))}><Plus size={15}/></button>
    </div>
    <svg viewBox={`0 0 ${graphWidth} ${graphHeight}`} ref={frame}
      role="group" aria-label={t("연결 그래프")} className="kn-map"
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return;
        const id=(e.target as Element).closest("[data-dot]")?.getAttribute("data-dot")||undefined;
        const pos=localPoint(e.clientX,e.clientY);
        drag.current={n:e.pointerId,x:pos.x,y:pos.y,view,didMove:false,id};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        const start=drag.current;
        if(!start||e.pointerId!==start.n)return;
        const p=localPoint(e.clientX,e.clientY);
        const x=p.x-start.x,y=p.y-start.y;
        if(!start.didMove&&Math.hypot(x,y)<4)return;
        start.didMove=true;
        if(start.id){
          const {view:v,id}=start;
          shift(old=>new Map(old).set(id,{x:(p.x-v.x)/v.k,y:(p.y-v.y)/v.k}));
        }else set({...start.view,x:start.view.x+x,y:start.view.y+y});
      }}
      onPointerCancel={()=>{drag.current=undefined}}
      onLostPointerCapture={()=>{drag.current=undefined}}
      onPointerUp={e=>{
        const start=drag.current;
        if(!start||start.n!==e.pointerId)return;
        drag.current=undefined;
        if(!start.didMove&&start.id)go(start.id);
      }}
      onKeyDown={e=>{
        if(e.ctrlKey||e.altKey||e.metaKey)return;
        if(e.key==="+"||e.key==="=")set(v=>zoomAround(v,v.k*1.25));
        else if(e.key==="-")set(v=>zoomAround(v,v.k/1.25));
        else if(e.key==="0")home();
        else return;
        e.preventDefault();
      }}>
      <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
        <g className="kn-edges" aria-hidden>
          {model.edges.map(({id,a,b,kind})=>{
            const p=moved.get(a.id)||a,q=moved.get(b.id)||b;
            const mx=(p.x+q.x)/2+(p.y-q.y)*.053,my=(p.y+q.y)/2+(q.x-p.x)*.053;
            return <path key={id} d={`M${p.x} ${p.y} Q${mx} ${my} ${q.x} ${q.y}`}
              data-related={active===a.id||active===b.id?true:undefined} data-kind={kind} pathLength="1"/>;
          })}
        </g>
        {model.pins.map(({id,x,y,r},n)=>{
          const {row}=data.rows.get(id)!;
          const p=moved.get(id)||{x,y};
          const show=model.labels.has(id)||id===hover||view.k>1.8;
          return <g key={id} data-dot={id} role="button" tabIndex={0} data-kind={row.kind} aria-label={row.title}
            transform={`translate(${p.x} ${p.y})`} className="kn-vertex"
            data-center={id===center||undefined} data-dim={hover&&!linked.has(id)?true:undefined}
            onFocus={()=>point(id)} onBlur={()=>point("")} onPointerEnter={()=>point(id)} onPointerLeave={()=>point("")}
            onClick={e=>{if(e.detail===0)go(id)}}
            onKeyDown={e=>{
              if(!e.repeat&&(e.key==="Enter"||e.key===" ")){e.preventDefault();go(id)}
            }}>
            <title>{row.title}</title>
            <circle className="kn-hit" r={Math.max(16,r+7)} fill="transparent"/>
            <g aria-hidden style={{"--sequence":Math.min(n,14)} as CSSProperties}>
              <circle r={r+4} className="kn-rim"/>
              <circle r={r} className="kn-core"/>
              {id===center&&<path d="M-5 0Q0 0 0-6Q0 0 5 0Q0 0 0 6Q0 0-5 0" className="kn-star"/>}
              {show&&<text x="0" y={r+21} textAnchor="middle">{token(row.title)}</text>}
            </g>
          </g>;
        })}
      </g>
    </svg>
    <div className="kn-graph-info">
      <span>{hoverRow?.title}</span>
      <span>{t("역링크")} {data.incoming.get(active)?.length||0}</span>
      <span>{t("보내는 링크")} {data.outgoing.get(active)?.length||0}</span>
    </div>
  </section>;
}
