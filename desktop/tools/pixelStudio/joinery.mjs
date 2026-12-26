import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";

// Highlight on the left, a carved shadow underneath, a tiny break in the
// reflection near a joint. Each member can be used as a lintel or a shelf.
export function beam(x,y,w,h,m=wood,grain=true){
  bar(x,y,w,m[0],h);bar(x,y+1,w,m[2],h-2);bar(x,y+1,w,m[3],h-3);
  bar(x,y+1,w,m[5]);if(h>5)bar(x,y+h-3,w,m[1]);
  if(grain)for(let j=4;j<w-2;j+=16){
    const n=min(w-j-1,4+(j*y+3)%7);
    bar(x+j,y+1,n,m[4]);
    if(h>8){bar(x+j,y+4,n,m[4]);bar(x+j+1,y+3,max(n-3,1),m[4]);p(x+j-1,y+5,m[2])}
  }
}
export function stile(x,y,w,h,m=wood){
  bar(x,y,w,m[0],h);bar(x+1,y+1,w-2,m[2],h-2);bar(x+1,y+1,w-4,m[3],h-2);
  if(w>4)bar(x+1,y+1,1,m[5],h-2);
  if(w>7)bar(x+w-3,y+1,1,m[4],h-2);
  if(w>11)bar(x+4,y+1,1,m[1],h-2)
}
export function swing(x,y,w,h,m=wood){
  box(x,y,w,h,m[0],1);box(x+1,y+1,w-2,h-2,m[2],2);
  box(x+2,y+2,w-4,h-4,m[3],1);
  l(m[5],x+2,y+h-3,x+2,y+2,x+w-3,y+2);
  box(x+4,y+4,w-8,h-8,m[1],2);
  box(x+5,y+5,w-10,h-10,m[2],1);
  bar(x+6,y+h-5,w-12,m[4])
}
export function reed(x,y,w,h,m=fern){
  stile(x,y,w,h,m);
  for(let j=y+3;j<y+h-1;j+=22){
    bar(x-1,j,w+2,m[1],3);bar(x-1,j,w+2,m[4]);bar(x+1,j,w-3,m[5])
  }
}
export function hang(x,y,h,m=brass,n=butter){
  chain(x,y,h,m);facet(x,y+h+3,4,6,n);p(x,y+h+10,n[4])
}
export function bird(x,y,m=sky){
  at(x,y,()=>{
    blade(-3,2,-10,-1,m,3);puff(0,0,7,5,m);puff(5,-5,5,5,m);
    oval(3,1,4,3,m[6]);p(7,-6,ink);poly(brass[4],10,-5,13,-4,10,-3);
    blade(0,-1,-6,4,m,2);bar(-2,5,2,oak[0]);bar(3,5,2,oak[0])
  })
}
export function lantern(x,y,m=brass,n=butter){
  at(x,y,()=>{
    arc(0,-10,3,5,m[1],.5,1,2);poly(m[0],0,-12,8,-6,-8,-6);
    poly(m[3],0,-11,6,-6,-6,-6);l(m[5],-4,-7,-1,-10);
    button(-7,-6,15,15,m,2);box(-5,-4,11,11,n[4],2);oval(0,2,4,5,n[5]);oval(-1,2,2,4,n[6]);
    bar(-3,-5,1,m[2],13);bar(3,-5,1,m[1],13);
    beam(-8,-7,17,4,m);beam(-7,7,15,4,m);knob(0,11,m)
  })
}
export function teaPot(x,y,m=sky){
  at(x,y,()=>{
    arc(-7,-2,7,6,m[2],.22,.78,3);poly(m[2],3,-3,8,-4,12,-10,16,-10,10,1,5,2);
    poly(m[5],8,-2,13,-9,15,-9,9,-1);
    puff(0,0,10,7,m);button(-7,-8,15,5,m,2);knob(0,-9,brass);bloom(0,1,linen,2)
  })
}
export function planter(x,y,m=wood,n=fern,o=pink) {
  at(x,y,()=>{
    terracotta(0,0,8,10,m);
    at(0,-10,()=>{blade(-1,1,-10,-8,n,4);blade(0,1,10,-5,n,4);blade(1,1,4,-13,n,4);blade(-2,1,-4,-13,n,3);
    bloom(-5,-11,o);bloom(5,-6,o,2);bloom(4,-15,o)})
  })
}
// Draw only the true, pixel-aligned curved contour of an arch.
export function rib(x,y,rx,ry,from=.5,to=1,m=wood,d=7){
  arc(x,y,rx,ry,m[0],from,to,d);
  arc(x,y,rx-1,ry-1,m[3],from,to,d-2);
  arc(x,y,rx-2,ry-2,m[5],from,to);
  arc(x,y,rx-d+2,ry-d+2,m[1],from,to)
}
export function plank(x,y,w,h,m=wood,k=0){
  bar(x,y,w,m[1+(k%2)],h);bar(x+1,y+1,w-2,m[3],h-2);bar(x+2,y+1,w-4,m[4]);
  if(w>13)for(let i=0;i<2;i++){
    const end=(i*19+k*3)%(w-10),j=2+(k+i*2)%(h-3);
    bar(x+3+end,y+j,min(w-end-5,5+i*3),m[i?4:2])
  }
}
export function tassel(x,y,m=tea){
  at(x,y,()=>{
    poly(m[1],0,1,-5,12,5,12);poly(m[3],0,1,-4,11,4,11);
    l(m[5],0,2,-2,11);l(m[4],1,4,2,11);puff(0,0,3,3,brass);bar(-2,3,5,butter[5])
  })
}
export function archCap(x,y,w,m=wood,n=brass){
  at(x,y,()=>{
    const half=(w-1)/2;
    pair(half,()=>{
      poly(m[0],0,13,0,9,6,7,10,6,half,0,half,13);
      poly(m[2],1,12,1,10,10,7,half,2,half,12);l(m[5],2,10,10,8,half,2);
      bar(4,11,half-4,m[4]);
    });
    beam(0,12,w,7,m);facet(half,9,5,7,n)
  })
}
