import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import { dial } from "./hearth.mjs";
import { rod, compass, lotus, bell, jar } from "./rewards.mjs";
import { bird, lantern, tassel, beam } from "./joinery.mjs";

export function tear(x,y,m=sky,r=12) {
  puff(x,y,r,r,m);
  poly(m[2],x-r,y-2,x+1,y-r*1.9,x+r,y-2);
  poly(m[4],x-r+1,y-1,x+1,y-r*1.9,x+4,y+4);
  poly(m[5],x-r+2,y-5,x,y-r*1.7,x-3,y-1);
  l(m[6],x-r+3,y-4,x-3,y-r,x,y-r*1.45);
  arc(x,y,r-3,r-3,m[5],.12,.39);blink(x-floor(r/2),y);
}
export function shard(x,y,r,m,n=m){
  at(x,y,()=>{
    poly(n[1],-r,r,-r,-r*.4,-.6*r,-r*.9,.2*r,-1.3*r,r,-r/3,.6*r,.68*r,0,r*1.1);
    poly(m[4],-r,-r*.4,-r*.6,-r*.9,.2*r,-r*1.3,.3*r,-r/4,-.3*r,r*.2);
    poly(m[3],-r,r,-r,-.4*r,-r*.3,r*.2,0,r);
    poly(m[5],-r*.61,-r*.9,.2*r,-1.3*r,.3*r,-r/4);
    poly(n[3],.2*r,-r*1.3,r,-r/3,.3*r,-r/4);
    poly(n[4],.3*r,-r/4,r,-r/3,.6*r,.68*r);
    poly(n[2],.3*r,-r/4,.6*r,.68*r,0,r,-.3*r,r*.2);
    l(m[6],-r,-r*.35,-.3*r,r*.2,.3*r,-r/4,.2*r,-1.3*r);
    l(n[5],r,-r/3,.6*r,.68*r,0,r);
    blink(-round(r*.3),-round(.52*r));
  })
}
export function coil(x,y,r,m=brass,n=grape,turns=2.3,offset=0){
  for(let k=0;k<3;k++){
    for(let i=0;i<240;i++){
      let t=i/240,a=2*PI*(turns*t+offset),d=r*(.1+t*.9);
      oval(x+cos(a)*d,y+sin(a)*d-k*.4,2-k,2-k,[n[0],m[3],t>.55?m[6]:n[5]][k])
    }
  }
}
export function wings(x,y,m,n=m){
  at(x,y,()=>pair(0,()=>{
    poly(n[1],0,-2,-7,-12,-18,-14,-20,-9,-17,-4,-11,1,-3,3,0,3);
    poly(m[4],-1,0,-8,-11,-17,-12,-18,-9,-15,-4,-8,0);
    poly(n[5],-5,-3,-8,-8,-15,-11,-16,-8,-10,-4);
    oval(-8,6,7,6,n[2]);oval(-7,6,5,5,n[4]);diamond(-9,6,2,3,n[6]);
    l(n[1],-5,1,-17,-5);dot(-13,-8);
    l(ink,0,-4,-4,-9);puff(0,1,2,7,brass)
  }));
}
export function links(x,y,dx,dy,n,m=brass){
  for(let i=0;i<n;i++){
    const a=x+i*dx,b=y+i*dy;
    arc(a,b,5,7,m[1],0,1,3);arc(a,b,4,6,m[4]);arc(a,b,4,6,m[6],.51,.83);
    if(i)l(m[3],a-dx+1,b-dy+2,a,b-2)
  }
}
export function comet(x,y,m=iris,n=sky){
  for(let j=0;j<4;j++){
    const i=j*3;
    l([n[2],n[5],m[3],m[5]][j],x-5+i,y-4,x+4+i,y-17,x+20+i*.33,y-22+i*.7);
    l([n[2],n[5],m[3],m[5]][j],x-4+i,y-3,x+5+i,y-16,x+20+i*.33,y-21+i*.7);
  }
  puff(x,y,8,8,m);star(x,y,6,n[6]);spark(x-3,y-4);blink(x+12,y-7)
}
export function bud(x,y,m=pink,n=fern){
  blade(x,y+7,-10,-5,n,4);blade(x,y+7,11,-4,n,4);
  puff(x,y,8,8,m);poly(m[4],x-7,y-2,x-4,y-10,x+5,y-14,x+6,y-4);
  l(m[2],x-6,y-5,x+2,y+1,x+3,y+5);l(m[6],x-3,y-8,x+3,y-12);
  blade(x-2,y+5,-5,-7,m,2);blade(x,y+6,7,-11,m,3)
}
export function sunburst(x,y,r,m=brass,n=m){
  ovalDots(x,y,r-1,r-1,12,(i,j,k)=>{if(k%3===0)blade(x,y,(i-x)*1.2,(j-y)*1.2,n,3);else diamond(i,j,2,2,n[4])});
  puff(x,y,r-6,r-6,m);arc(x,y,r-9,r-9,n[5]);star(x,y,r-10,m[6],4,0)
}
export function dropper(x,y,m,n=snow){
  at(x,y,()=>{
    button(-6,-14,13,12,n);puff(0,5,14,13,n);puff(0,7,11,9,m);oval(0,3,10,3,m[5]);arc(0,6,10,10,m[6],0,.23);
    button(-8,-13,17,5,brass);button(-5,-18,11,5,wood);glint(-11,1)
  })
}
export function twinkle(x=38,y=8,m=brass){sparkle(x,y,m,4);blink(x-7,y-3,m[5])}
export function eyestone(m,n){
  poly(n[2],4,24,14,14,24,11,35,14,44,24,32,35,21,36,12,32);
  poly(n[6],6,24,17,15,25,15,34,17,42,24,31,33,22,33,14,30);
  puff(24,24,9,10,m);oval(24,24,4,6,m[0]);glint(19,18);p(27,27,white)
}
export function sunsash(x,y,r,m=brass){
  const x0=x;
  for(let j=-r;j<=r;j++){
    let dy=Math.round(-j*.41);
    if(Math.abs(j)>r*.72)dy+=1;
    bar(x0+j,y+dy,1,m[1],4);
    p(x+j,y+dy,m[5]);p(x+j,y+dy+1,m[6]);p(x+j,y+dy+2,m[3])
  }
}
export function blossomStar(x,y,m=iris,r=10){
  star(x,y,r+1,m[1]);star(x,y,r,m[4]);star(x-1,y-1,r*.7,m[5]);
  star(x,y,r*.48,m[6]);blink(x-r*.2,y-r*.2)
}
