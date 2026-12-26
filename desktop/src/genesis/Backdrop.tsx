import { memo, useEffect, useRef, useState } from "react";
import { picture, type PlayerForm } from "./library";
import type { Setting, Plate } from "./stageDirections";
import type { Line } from "./script";

const snowy=["winter","bench","train","tunnel","headlight","snow","hands","pair","departed","offer","relief"];
const Weather = memo(function Weather({type, art, frozen, simple}: {
  type: Setting["weather"];art:Plate;frozen:boolean;simple:boolean;
}){
  const ref=useRef<HTMLCanvasElement>(null);
  const elapsed=useRef(0);
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas) return;
    const ctx=canvas.getContext("2d");
    if(!ctx || frozen) return;
    ctx.clearRect(0,0,448,252);
    if(type==="none"||type==="dark") return;
    let last=performance.now(),frame=0;
    function draw(now:number) {
      if(!ctx) return;
      const delta=now-last;
      if((!simple && delta<49)) {frame=requestAnimationFrame(draw);return;}
      elapsed.current+=Math.min(delta,120)/1000;
      const t=elapsed.current;
      last=now;
      ctx.clearRect(0,0,448,252);
      // Stable independent paths. No random texture strobing, no full-screen
      // camera loop. Use one scene-pixel units on a small fixed surface.
      if(snowy.includes(art)){
        const gust=type==="squall" || type==="rift";
        const count=art==="hands" ? 26 : gust?139:67;
        for (let i=0;i<count;i++) {
          const close=i%7===0;
          const velocity=close?24:i%5+10;
          const y=(i*151.845+velocity*t*(gust?1.56:1))%254;
          const x=(4500+i*83.621 - t*(gust ? velocity*1.78 : velocity*.32) % 458 + 5*Math.sin(t*1.2+i*33)+y*.021)%458;
          ctx.fillStyle=close?"#e7f2ffb0":i%3?"#cfebff88":"#d1e9ff48";
          ctx.fillRect(Math.floor(x),Math.floor(y),close?2:1,close?2:1);
          if(gust && i%3===0) ctx.fillRect(Math.floor(x)+1,Math.floor(y)-1,1,1);
        }
      }
      if(type==="orbit"){
        for(let n=0;n<23;n++){
          const a=.14+Math.sin(t*1.35+n*11)*.12;
          ctx.fillStyle="rgba(210,229,250,"+a+")";
          ctx.fillRect((n*97+17)%439,(n*151+37)%240,1,1);
        }
      }
      if(type==="static"){
        for(let n=0;n<42;n++){
          ctx.fillStyle=n%3?"#d4e9ff22":"#bcbaba13";
          ctx.fillRect(Math.floor((t*1977+n*65)%464)-15,(n*137+Math.floor(t*30))%250,n%6+2,1);
        }
      }
      if(type==="rift"){
        // Pieces of the platform sky separate, first along the horizon.
        for(let n=0;n<35;n++) {
          const y=170-(t*(n%13+7)+n*71)%184;
          const x=(n*137+Math.sin(t*.7+n)*7+13)%448;
          const s=n%5+1;
          ctx.fillStyle=n%4?"#0a1438bf":"#f8ddbb99";
          ctx.fillRect(Math.floor(x),Math.floor(y),s,Math.ceil(s/2));
          ctx.fillStyle="#b7dbff88";
          ctx.fillRect(Math.floor(x)-1,Math.floor(y)-1,s,1);
        }
      }
      if(type==="alarm"||type==="motor"){
        const c=type==="alarm"?"225,46,17,":"60,136,230,";
        const v=type==="motor"?2.2:1.62;
        for (let k=0;k<12;k++) {
          ctx.fillStyle="rgba("+c+(.016+(1+Math.sin(t*v))*.016)+")";
          ctx.fillRect(0,0,107-k*9,252);
          ctx.fillRect(340+k*9,0,108-k*9,252);
        }
      }
      if(["leaves","sun","dawn","gold"].includes(type)) {
        const gold=type==="gold";
        const leaves=type==="leaves";
        const count=gold?49:leaves?17:25;
        for(let i=0;i<count;i++){
          const x=~~((i*81+t*(gold?30:7)+Math.cos(i+t*.53)*8+460)%454);
          const y=~~((i*53+2520+(t*(leaves?1:-1)*(i%7+4))%257)%256);
          ctx.fillStyle=leaves?(i%2?"#e8ad37ce":"#a15a2182"):"#f5e38dab";
          ctx.fillRect(x,y,leaves||gold?2:1,1);
          if(leaves) ctx.fillRect(x+~~(Math.sin(t*2+i)*2),y+1,2,1);
          if(gold && i%4===0) ctx.fillRect(x-4,y,3,1);
        }
      }
      if(!simple)frame=requestAnimationFrame(draw);
    }
    if (simple) draw(last);
    else frame=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(frame);
  },[type,art,frozen,simple]);
  return <canvas ref={ref} width={448} height={252} aria-hidden/>;
});

function printed(art:Plate) {
  return art!=="black" && art!=="white" && art!=="home";
}

export const Backdrop=memo(function Backdrop({line,next,paused,still,form}: {
  form?:PlayerForm;line:Line;next?:Plate;paused:boolean;still:boolean;
}) {
  const {art,weather}=line;
  // Keep the last decoded plate behind the next one through a dissolve.
  // A cut to a solid colour (or a cast change) must drop both plates.
  const [frames,show]=useState<{front?:string;back?:string}>({});
  const src=picture(art,form);
  useEffect(()=>{
    if(!printed(art)||!src) {show({}); return;}
    let active=true;
    const img=new Image();
    img.decoding="async";
    img.src=src;
    const display=()=>{if(active)show(old=>old.front===src ? old : {front:src,back:old.front})};
    void img.decode().then(display,()=>{if(active)show({})});
    return ()=>{active=false};
  },[src,art]);
  useEffect(()=>{
    if(!next||!picture(next,form)) return;
    const img=new Image();
    img.decoding="async";img.fetchPriority="low";img.src=picture(next,form);
    // Leave prefetch in the HTTP cache and drop references on the next cue.
    return ()=>{img.onload=null;img.onerror=null};
  },[next,form]);
  const active=printed(art)&&src && frames.front;
  const fx=line.cue.map(c=>c.motion).find(m=>!!m&&m!=="silence");
  const id=line.chapter+"-"+line.ordinal;
  const hit=fx==="hit" || fx==="quake";
  const bg=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!bg.current || still || !hit) return;
    const shift=fx==="quake"?5:3;
    const a=bg.current.animate([[-1,-1],[0,.5],[1,0],[0,-.5],[-.5,-.2],[.2,.1],[0,0]].map(([x,y])=>({
      transform:"translate("+x*shift+"px,"+y*shift+"px)"
    })),{duration:fx==="quake"?410:220,easing:"steps(9,end)"});
    return ()=>a.cancel();
  },[id,fx,hit,still]);
  return <div className="gn-frame" ref={bg} data-bg={art} data-weather={weather} aria-hidden>
    {active && !still && frames.back && <span className="gn-negative" style={{backgroundImage:"url("+JSON.stringify(frames.back)+")"}}/>}
    {active?<img key={active} src={active} alt="" draggable={false}
      onAnimationEnd={()=>show(old=>old.front===active && old.back ? {front:active}:old)}/>:null}
    <Weather type={weather} art={art} frozen={paused} simple={still}/>
    {!still&&fx&&<i key={id} className="gn-fx" data-fx={fx}/>}
  </div>;
});
