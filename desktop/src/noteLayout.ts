import type { Network } from "./noteNetwork";

type Dot = { id: string; x:number; y:number; weight:number; depth:number; r:number };
export const graphWidth=740, graphHeight=434;
const halfX=graphWidth/2, halfY=graphHeight/2;
const clamp=(val:number,min:number,max:number)=>Math.max(min,Math.min(max,val));

// Limit simulation to visible nodes. Scores are stable across refresh, even
// if the note dates or RPC row order change. No interval/paint loop is kept.
export function noteLayout(data:Network,root:string,local:boolean,filtered?:Set<string>){
  const depth=new Map<string,number>();
  const weight=(id:string)=>(data.outgoing.get(id)?.length||0)+(data.incoming.get(id)?.length||0);
  const neighbors=(id:string)=>[
    ...(data.outgoing.get(id)||[]).map(v=>v.to),...(data.incoming.get(id)||[]).map(v=>v.from)];
  depth.set(root,0);
  for(const id of neighbors(root))depth.set(id,1);
  if(!local) for(const [id,level] of depth){
    if(level!==1)continue;
    for(const other of neighbors(id))if(!depth.has(other))depth.set(other,2);
  }
  const ids = [...(local?depth.keys():data.rows.keys())].filter(id=>data.rows.has(id)&&
    (id===root||!filtered||filtered.has(id))).sort((a,b)=>
      (depth.get(a)??3)-(depth.get(b)??3)||weight(b)-weight(a)||a.localeCompare(b));
  const visible=ids.slice(0,80), dots=new Map<string,Dot>();
  const direct=visible.filter(id=>depth.get(id)===1);
  const far=visible.length-direct.length-1;
  const sparse=visible.length<=14;
  let i=0,j=0;
  for(const id of visible) {
    const layer=depth.get(id)??3, central=id===root;
    const angle=central?0:layer===1?(Math.PI*2*i++/direct.length-.74):(Math.PI*2*j++/Math.max(far,1)+.44);
    const d=central ? 0 : layer>1 ? .98 : far ? .68 : .84;
    const w=weight(id);
    dots.set(id,{id,x:halfX+d*284*Math.cos(angle),y:halfY+d*169*Math.sin(angle),
      depth:layer,weight:w,r:central?14:6+Math.min(7,Math.sqrt(w)*1.7)});
  }
  const pins=[...dots.values()];
  const pairs=new Set<string>();
  const edges=visible.flatMap(id=>(data.outgoing.get(id)||[]).flatMap(e=>{
    const a=dots.get(e.from),b=dots.get(e.to);
    if(!a||!b||a===b)return [];
    const id=[a.id,b.id].sort().join("/");
    if(pairs.has(id))return [];
    pairs.add(id);
    return [{id,a,b,kind:e.type,focus:a.id===root||b.id===root}];
  }));
  const anchors=new Map(pins.map(p=>[p.id,{x:p.x,y:p.y}]));
  for(let pass=0;pass<48;pass++){
    const cooling=1-pass/55;
    for(let a=0;a<pins.length-1;a++){
      const A=pins[a];
      for(let b=a+1;b<pins.length;b++){
        const B=pins[b],dx=A.x-B.x,dy=A.y-B.y;
        if(Math.abs(dx)>184||Math.abs(dy)>103)continue;
        const distance=Math.sqrt(dx*dx+dy*dy*2.9)||.01;
        const repel=Math.max(0,(sparse?158:visible.length<=20?120:82)-distance)*.15*cooling;
        const x=(dx||.25)*repel/distance,y=(dy||.25)*repel/distance;
        A.x+=x;A.y+=y;B.x-=x;B.y-=y;
      }
    }
    for(const edge of edges){
      const {a,b}=edge;
      const dx=a.x-b.x,dy=a.y-b.y;
      const d=Math.sqrt(dx*dx+dy*dy)||.01;
      const ideal=sparse?(edge.focus?204:174):(edge.focus?175:127);
      const force=Math.max(0,d-ideal)*(sparse ? .017 : .041)*cooling;
      const x=dx/d*force,y=dy/d*force;
      a.x-=x;a.y-=y;b.x+=x;b.y+=y;
    }
    for(const p of pins){
      if(sparse){
        const origin=anchors.get(p.id)!;
        p.x+=(origin.x-p.x)*.06*cooling;
        p.y+=(origin.y-p.y)*.065*cooling;
      }
      p.x=p.id===root?halfX:clamp(p.x,74,graphWidth-74);
      p.y=p.id===root?halfY:clamp(p.y,24,graphHeight-42);
    }
  }
  const labels=new Set<string>();
  const rects:[number,number][]=[];
  for(const p of pins){
    if(!rects.some(([x,y])=>Math.abs(p.x-x)<(sparse?147:133)&&Math.abs(p.y-y)<37)){
      rects.push([p.x,p.y]);labels.add(p.id);
    }
  }
  return {pins,edges,labels,total:ids.length};
}

export const basis={x:0,y:0,k:1};
export function zoomAround(view:typeof basis, scale:number, x=halfX,y=halfY) {
  const k=clamp(scale,.6,4),f=k/view.k;
  return {x:x-(x-view.x)*f,y:y-(y-view.y)*f,k};
}
