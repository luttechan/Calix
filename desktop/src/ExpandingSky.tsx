import { useEffect, useRef } from "react";
import { cutAnchor, seedAnchor } from "./fateArtwork";

type Pen = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const {cos,sin,exp,pow} = Math;
const sat = (x:number) => Math.max(0, Math.min(1, x));
const ease = (x:number) => 1-pow(1-sat(x),3);
const smooth = (x:number) => sat(x)**2*(3-2*sat(x));
const band = (x:number, at:number, duration:number) => smooth((x-at)/duration);
const shots = new Set(["deep","lamps","gather","sowing","collapse","singularity","creation","expansion","glow","defy","cut","first-stars","guard","release","new-world","dawn"]);

// Stable trajectories across cuts. Each star has a direction, depth and time offset.
const stars = Array.from({length:540},(_,i)=>{
  const a=i*2.39996323;
  return {x:cos(a),y:sin(a),z:((i*229)%541)/541,s:((i*67)%337)/337};
});

function bloom(c:Pen,x:number,y:number,r:number,tint:string,power=1,aspect=1) {
  if (r<.1 || power<=0) return;
  c.save(); c.translate(x,y); c.scale(1,aspect);
  const fill=c.createRadialGradient(0,0,0,0,0,r);
  fill.addColorStop(0,"#fffbe8"); fill.addColorStop(.085,tint+"f0");
  fill.addColorStop(.38,tint+"53"); fill.addColorStop(1,tint+"00");
  c.fillStyle=fill; c.globalAlpha=sat(power);
  c.fillRect(-r,-r,2*r,2*r); c.restore();
}

function line(c:Pen,x:number,y:number,u:number,v:number,color:string,width:number){
  c.strokeStyle=color;c.lineWidth=width;
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}

function nova(c:Pen,x:number,y:number,r:number,alpha=1) {
  if(r<=0)return;
  bloom(c,x,y,r,"#ff9950",alpha);
  bloom(c,x,y,r*3,"#ffdf8c",alpha,.024);
  bloom(c,x,y,r*.045,"#fff6ce",alpha,16);
  c.fillStyle="#fffdf4";c.globalAlpha=sat(alpha);
  c.beginPath();c.arc(x,y,.055*r,0,tau);c.fill();c.globalAlpha=1;
}

function ring(c:Pen,x:number,y:number,r:number,ratio:number,angle:number,width:number,color:string,alpha:number){
  if(alpha<=0 || r<=0)return;
  c.lineWidth=width;c.strokeStyle=color;c.globalAlpha=sat(alpha);
  c.beginPath();c.ellipse(x,y,r,r*ratio,angle,0,tau);c.stroke();c.globalAlpha=1;
}

// A bright shell overtakes the free particles. Nearby debris crosses the
// camera faster, leaving a narrow lens flare at the vanishing point.
function blast(c:Pen,t:number) {
  if(t<0)return;
  const pulse=exp(-t*2.8);
  c.save();c.translate(480,270);c.globalCompositeOperation="lighter";
  for(const {x,y,z,s} of stars) {
    const age=t-s*.42;
    if(age<0)continue;
    const radius=18+(1.04-pow(.18,age))*(92+z*z*970);
    const tail=(2+z*175)*exp(-age*3.6);
    c.globalAlpha=sat(.98-age*.23)*(.38+z*.62);
    line(c,x*radius,y*radius,x*(radius-tail),y*(radius-tail),s>.48?"#ff995f":"#fff3dc",.55+s*1.45);
  }
  c.globalAlpha=1;
  for(let i=0;i<3;i++){
    const age=t-i*.16;
    if(age<0)continue;
    const r=650*(1-exp(-age*1.8));
    ring(c,0,0,r,i===1?.24:.9,i===1?-.17:0,10*exp(-age*4)+.7,"#ffd289",exp(-age*2));
    ring(c,0,0,r*.98,i===1?.24:.9,i===1?-.17:0,1,"#fff4ea",exp(-age*2));
  }
  nova(c,0,0,80+310*pulse,exp(-t*.72));
  bloom(c,0,0,980,"#ffecd2",pulse*.85);
  c.restore();
}

function infall(c:Pen,t:number) {
  c.save(); c.translate(480,270-8*(1-band(t,0,1.4)));
  const q=1-band(t,.22,2.27);
  c.globalAlpha=band(t,0,1.75);
  c.fillStyle="#06030b";c.fillRect(-480,-270,960,600);
  c.globalCompositeOperation="lighter";
  for(const {x,y,z,s} of stars) {
    const a=t*(.6+z)+4*(1-q), u=x*cos(a)-y*sin(a), v=x*sin(a)+y*cos(a);
    const radius=(50+s*560)*pow(q,.62+z);
    c.globalAlpha=band(t,0,.53)*sat(q*10)*(.3+.7*z);
    line(c,radius*u,radius*v*(.18+.82*s),radius*u+v*radius*.115,radius*v*(.18+.82*s)-u*radius*.04,
      z<.51?"#fa6448":"#ffe2a6",.6+s);
  }
  c.globalAlpha=1;
  for(let i=0;i<6;i++)ring(c,0,0,(84+i*44)*q,.18+.054*i,-.2+t*.12+i*.27,1,"#f08049",.42*(1-q));
  nova(c,0,0,7+74*sin(Math.PI*q),1);
  c.restore();
}

function fingertips(c:Pen,t:number){
  // The negative space between the two fingertips is the last surviving light.
  const f=band(t,1.4,3.4);
  const x=480-11*band(t,0,2),y=270-27*band(t,0,2);
  c.save();c.globalCompositeOperation="lighter";
  for(const star of stars.slice(0,105)){
    const a=(star.s+t*.25)%1, span=(1-a)**2;
    c.globalAlpha=f*sin(a*Math.PI);
    c.fillStyle=star.z>.5?"#f5c08e":"#ffefd1";
    c.fillRect(x+star.x*span*330,y+star.y*span*260,1.6,1.6);
  }
  c.globalAlpha=1;
  for(const side of [-1,1]){
    const gap=(1-band(t,2.6,2.55))*16;
    c.beginPath();c.moveTo(x+side*16,y-3*side);
    for(let i=1;i<=16;i++){
      const u=i/16;
      c.lineTo(x+side*(16*(1-u)+gap*u),y-3*side*(1-u)+sin(i*7+t*19)*sin(u*Math.PI)*2);
    }
    c.lineWidth=1.4;c.strokeStyle="#ffe49e";c.stroke();
  }
  nova(c,x,y,4+f*23+band(t,5.07,.94)*72);
  bloom(c,x,y,520,"#ffe2be",band(t,5.65,.55)*.95);
  c.restore();
}

// A brass orrery is intact above the figure. The player's cut sends its
// engraved segments outward; guarding the seed draws the same matter inward.
function orrery(c:Pen,t:number,seed:boolean,breaking:boolean){
  const p=breaking?band(t,.12,1.52):0;
  const center=seed?seedAnchor:cutAnchor;
  c.save();c.translate(center.x,center.y);
  const pulse=(1+sin(t*2.6))*.5;
  if(!breaking){
    const a=band(t,0,1.1);
    c.globalAlpha=a;
    bloom(c,0,0,seed?56+18*pulse:32+9*pulse,seed?"#ffd164":"#ff4054",a*.47);
    // Slow strands of light lead from the figure's hands to the point of agency.
    for(let i=0;i<64;i++){
      const {x,y,z,s}=stars[i];
      const d=(s+t*.12)%1;
      c.globalAlpha=a*sin(d*Math.PI)*.75;
      c.fillStyle=seed?"#ac7628":"#a10b22";
      const r=45+145*d*d;
      c.fillRect(x*r,y*r-36*d,1+z*2,1+z*2);
    }
    c.restore();return;
  }

  if(!seed){
    // Brief hold on the cut, then the instrument of fate fractures.
    const night=band(t,0,.13)*(1-band(t,.48,1.27));
    c.fillStyle="#0a0311"; c.globalAlpha=.88*night; c.fillRect(-center.x,-center.y,960,540);
    for(let k=0;k<3;k++){
      const count=24+k*12;
      for(let j=0;j<count;j++){
        const {z,s}=stars[j+21*k];
        const r=(78+58*k)*(1+p*(1+z*2));
        c.save();c.rotate(j*tau/count+(.5-k)*.17+p*(z-.5)*.48);
        c.translate(0,-r);c.rotate((s-.5)*p*4);
        c.globalAlpha=(1-p)*night;
        c.strokeStyle=k===1?"#d13a36":"#f9d8a9"; c.lineWidth=k===2?1.4:.85;
        const w=r*Math.PI/count*(1-p);
        c.beginPath();c.moveTo(-w,0);c.lineTo(w,0);c.moveTo(0,-4);
        c.lineTo(0,j%3?8:26);c.lineTo(5,12);c.stroke();
        c.restore();
      }
    }
    c.globalAlpha=1;
    c.save(); c.rotate(-.297);
    const dist=640*ease(t/.32);
    bloom(c,0,0,dist,"#ec1549",night,.055);
    line(c,-dist,0,dist,0,"#fff4df",1.2+night*2);
    c.restore();
    for(const {x,y,z,s} of stars.slice(0,220)){
      const a=sat((t-.16-.29*s)*.79);
      const d=45+(100+540*z)*ease(a);
      c.globalAlpha=sin(Math.PI*pow(a,.54))*.88;
      c.fillStyle=z>.7?"#8f1122":s>.48?"#e3ae55":"#fff4cf";
      const u=x*d,v=y*d+65*a*a;
      c.beginPath();c.moveTo(u,v);c.lineTo(u+x*z*34,v+y*z*34);
      c.lineTo(u-y*4+x*8,v+x*4+y*8);c.fill();
    }
    c.globalAlpha=1;
    nova(c,0,0,52+235*band(t,.52,1.5),night);
  }else{
    // Petal-shaped caustics close over the seed, then rise like a pair of wings.
    const a=band(t,0,.33)*(1-band(t,1.54,1.03));
    c.globalAlpha=a*.5;c.fillStyle="#251327";c.fillRect(-center.x,-center.y,960,540);
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);
      for(let k=0;k<19;k++){
        const open=ease((t-k*.024)/1.64), angle=-.29-.078*k;
        const w=open*(465-k*11),u=w*cos(angle),v=w*sin(angle);
        c.globalAlpha=a*(.26+.35*open);
        c.fillStyle=k%2?"#ffdb90":"#fffbea";c.strokeStyle="#ffffee";
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(72,v*.82,u,v);
        c.quadraticCurveTo(u*.3,v*.35+25,0,0);c.fill();c.stroke();
      }
      c.restore();
    }
    c.globalAlpha=1;
    for(const {x,y,z,s} of stars.slice(0,240)){
      const life=sat((t-s*.7)/1.32),d=530*z*(1-life)**2;
      c.globalAlpha=sin(Math.PI*life);
      c.fillStyle="#ffefae";c.fillRect(x*d,y*d,2+s*2,2+s*2);
    }
    c.globalAlpha=1;
    ring(c,0,0,54+186*(1-p),1,0,2,"#ffe8a6",a);
    nova(c,0,0,84+138*p,a);
  }
  c.restore();
  if(!seed && breaking) nova(c,center.x,center.y,20,band(t,1.28,.88));
  if(seed && breaking) bloom(c,center.x,center.y,43,"#ffb842",band(t,1.82,.72));
}

function afterlight(c:Pen,t:number,garden:boolean){
  c.save();c.globalCompositeOperation="lighter";
  if(garden){
    // The sun lights a narrow strip of the lake; motes drift over the grass.
    bloom(c,517,220,115+8*sin(t),"#ffb666",.28*band(t,-2.32,2));
    for(const {x,y,z,s} of stars.slice(0,145)){
      c.globalAlpha=(.5+.5*sin(t*(1+s)+z*60))*.7*band(t,-2.32,2);
      c.fillStyle="#ffdd83";
      if(z<.48)c.fillRect(517+x*(12+s*59),300+y*18,2+s*9,.9);
      else c.fillRect(480+480*x+9*sin(t+s),505-((s*160+t*8)%160),1+z,1+z);
    }
  }else{
    const cx=795+27*ease(t/7),cy=132-12*ease(t/7);
    for(const {x,y,z,s} of stars){
      const q=band(t,s*2.3,.9), d=420*z;
      c.globalAlpha=q*(.5+.48*sin(4*t+s*41));
      c.fillStyle="#ffeac8";
      const u=480+x*d,v=260+y*d*.19-x*d*.37;
      c.fillRect(u,v,.7+s*1.7,.7+s*1.7);
    }
    nova(c,cx,cy,120*band(t,.8,1.1)+25,.37+.37*exp(-((t-2)**2)));
  }
  c.restore();
}

// The first day has no sun. The fourth day picks up the star in the next shot.
function horizon(c:Pen,t:number,luminaries:boolean) {
  if(luminaries){
    const dusk=band(t,1.25,4.2);
    const shade=c.createLinearGradient(0,0,910,0);
    shade.addColorStop(0,`rgba(7,5,29,${dusk*.74})`);
    shade.addColorStop(.72,"#09082700");
    shade.addColorStop(1,`rgba(5,6,26,${(1-dusk)*.74})`);
    c.fillStyle=shade;c.fillRect(0,0,960,540);
    bloom(c,113,292,168,"#ffc456",(1-dusk)*.49);
    for(const {x,y,z,s} of stars.slice(0,180)){
      c.globalAlpha=dusk*(.5+.46*sin(s*75+t*3));
      c.fillStyle="#fff5cf";
      c.fillRect(678+x*z*279,112+y*s*115,.55+s,.55+s);
    }
    c.globalAlpha=1;
    nova(c,795,132,29*band(t,4.45,1.25),.68);
  }else{
    const open=band(t,.12,2.55);
    const y=cutAnchor.y-(cutAnchor.y-300)*band(t,.12,1.65);
    c.fillStyle="#06030b";c.globalAlpha=1-open;
    c.fillRect(0,0,960,540);c.globalAlpha=1;
    bloom(c,480,y,15+700*open,"#ffe6ac",1-band(t,2,2.72),.026);
    bloom(c,480,y,520,"#ffedbe",open*(1-band(t,2.77,2.9))*.49,.23);
  }
}

function gather(c:Pen,t:number){
  const travel=band(t,.63,1.43);
  for(let i=0;i<4;i++){
    const a=band(t,.09+i*.13,.86);
    const x=298+182*a,y=213+(i*38)*(1-a)-sin(a*Math.PI)*47;
    nova(c,x,y,19,sin(a*Math.PI));
  }
  nova(c,480,214+48*travel,7+30*sin(travel*Math.PI),band(t,.4,.56));
}

function sow(c:Pen,t:number){
  const fall=band(t,.53,1.91);
  const x=seedAnchor.x+17*sin(fall*tau),y=seedAnchor.y+(469-seedAnchor.y)*fall;
  const hit=band(t,2.37,.95);
  const growth=band(t,3.82,2.25);
  const fade=1-band(t,8.5,1.25);
  if(t<3.4){
    bloom(c,x,y,43,"#ffb842",.86*(1-hit));
    c.save();c.translate(x,y);c.rotate(.24+fall*6);c.globalAlpha=1-hit;
    c.fillStyle="#fff2be";c.beginPath();c.ellipse(0,0,3.8,6.6,0,0,tau);c.fill();c.restore();
  }
  ring(c,480,470,hit*66,.17,0,1.1,"#ffe9a6",sin(Math.PI*hit));
  if(growth<=0||fade<=0)return;
  c.save();c.translate(480,470);c.scale(growth,growth);c.globalAlpha=fade;
  c.strokeStyle="#334217";c.lineWidth=2.3;c.beginPath();c.moveTo(0,2);c.quadraticCurveTo(-4,-10,0,-19);c.stroke();
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.rotate(.38*(1-growth)+side*.13);
    c.fillStyle=side<0?"#9cbb37":"#d2e971"; c.lineWidth=1.4;c.beginPath();
    c.moveTo(0,-16);c.quadraticCurveTo(0,-30,17,-27);c.quadraticCurveTo(14,-14,0,-16);c.fill();c.stroke();c.restore();
  }
  c.restore();
}

function paint(c:Pen,scene:string,t:number) {
  c.clearRect(0,0,960,540);
  switch(scene) {
    case "deep": case "lamps": horizon(c,t,scene==="lamps");break;
    case "gather": gather(c,t);break;
    case "sowing": afterlight(c,t-3.2,true);sow(c,t);break;
    case "collapse": infall(c,t); break;
    case "singularity": nova(c,480,270,5,.95); break;
    case "creation": fingertips(c,t); break;
    case "expansion": blast(c,t); break;
    case "glow": blast(c,t+5.1); break;
    case "defy": case "guard": case "cut": case "release":
      orrery(c,t,scene==="guard"||scene==="release",scene==="cut"||scene==="release"); break;
    case "first-stars": afterlight(c,t,false); break;
    case "new-world": afterlight(c,t,true);sow(c,t+3.2); break;
    case "dawn": afterlight(c,t+5.2,true);sow(c,t+8.4); break;
  }
}

export function ExpandingSky({scene}: {scene:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const c=ref.current?.getContext("2d");
    if(!c)return;
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    let handle=0,elapsed=0,last=performance.now();
    const draw=(now:number)=>{
      if(!document.hidden)elapsed+=Math.max(0,now-last);
      last=now;
      const quiet=media.matches||document.documentElement.hasAttribute("data-reduce-motion");
      if (quiet) {
        c.clearRect(0,0,960,540);
        if(scene==="singularity")paint(c,scene,0);
        if(scene==="deep")paint(c,scene,3.9);
        if(scene==="lamps")paint(c,scene,6.2);
        if(scene==="sowing")sow(c,1.5);
        if(scene==="new-world")sow(c,6);
        return;
      }
      paint(c,scene,elapsed/1000);
      handle=requestAnimationFrame(draw);
    };
    const player=c.canvas.closest(".route-film");
    const restart=()=>{
      cancelAnimationFrame(handle);
      if(document.hidden || player?.hasAttribute("data-paused"))return;
      // Never add time spent inspecting a plate to the active particle simulation.
      last=performance.now();
      draw(last);
    };
    const observer=new MutationObserver(restart);
    if(player) observer.observe(player,{attributes:true,attributeFilter:["data-paused"]});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-reduce-motion"]});
    media.addEventListener("change",restart);
    document.addEventListener("visibilitychange",restart);
    restart();
    return()=>{
      cancelAnimationFrame(handle);observer.disconnect();
      media.removeEventListener("change",restart);
      document.removeEventListener("visibilitychange",restart);
    };
  },[scene]);
  return shots.has(scene) ? <canvas className="route-spacetime" ref={ref} width={960} height={540} aria-hidden/> : null;
}
