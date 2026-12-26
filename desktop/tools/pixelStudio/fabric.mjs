import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

// Small tile looms. Repeat over the seam and fold the ink back into one
// sample. Lower the contrast of woven motifs to keep the actors legible.
function mix(a,b,amount) {
  let t=255;
  for(const n of [8,16,24])t+=round(((a>>>n)&255)*(1-amount)+((b>>>n)&255)*amount)*2**n;
  return t>>>0
}
const cols=s=>s.split(' ').map(k=>(parseInt(k,16)*256+255)>>>0);
function swatch(hex,contrast,stitch) {
  const size=64;
  const base=cols(hex)[0];
  const light=mix(base,linen[6],.51),deep=mix(base,ink,.48);
  for(let row=-1;row<=1;row++)for(let j=-1;j<=1;j++)at(j*64,row*64,()=>stitch(light,deep));
  const tile=finish(),pad=52;
  for(let x=0;x<size;x++)for(let y=0;y<size;y++){
    const a=tile.grid[(pad+y)*tile.width+pad+x];
    const v=(x%2===y%2?.014:0)+(x%3===2?.02:0);
    p(x,y,mix(a?mix(base,a,contrast):base,(x+y)%2?ink:bone,v))
  }
  return [0,0,size,size]
}
function flake(x,y,r,m){
  for(let j=0;j<6;j++){
    const theta=PI*j/3+.5*PI,dx=cos(theta)*r,dy=sin(theta)*r;
    l(m,x,y,x+dx,y+dy);
    for(let a of [-1,1])l(m,x+dx*.5,y+dy*.5,x+dx*.8+a*dy*.23,y+dy*.8-a*dx*.23)
  }
  diamond(x,y,3,3,m)
}
function lozenge(a){
  l(a,0,32,32,0,64,32,32,64,0,32)
}
function print(i,a,b) {
  const stars=()=>{spark(15,32,a,2);spark(49,54,a,2);p(36,9,a);p(47,11,a);p(19,60,a)};
  const offset=(f)=>{f(16,16);f(48,48)};
  const checks=()=>{bar(0,0,64,a,8);bar(0,0,7,a,64);bar(4,0,1,b,64);bar(0,4,64,b);bar(32,0,1,b,64);bar(0,32,64,b)};
  switch(i){
    case 0:
      for(let x of [16,48]){let t=x===16?16:48;
        at(x,t,()=>{
          l(a,0,-36,0,36);
          for(let j=-3;j<=3;j++)blade(0,j*9,j%2?-9:9,-8,fern,2);
          bloom(1,3,linen,2)
        })
      }break;
    case 1:lozenge(a);bloom(32,32,peach,7);bloom(32,32,pink,4);blade(27,28,-9,-4,fern);
      blade(37,34,8,6,fern);spark(0,32,a);spark(32,0,a);break;
    case 2:for(let j=0;j<=3;j++)for(let x=16*(j%2);x<=64;x+=32)
      for(let d=0;d<3;d++)arc(x,16*j+18,15-4*d,15-4*d,a,.5,1);
      break;
    case 3:for(let x=0;x<64;x+=16){bar(x,0,3,a,64);bar(x+6,0,1,b,64)}
      for(let y of [16,48])stitch(0,y,64,a,2);break;
    case 4:stars();sparkle(48,24,brass,4);star(11,48,5,butter[4]);p(35,13,a);spark(20,9,a);break;
    case 5:blade(34,25,10,-7,fern,4);blade(32,26,-7,-10,fern,4);puff(32,33,9,8,butter);
      glint(29,30);bloom(44,38,linen);bloom(0,0,linen);break;
    case 6: flake(35,34,13,white);flake(0,0,6,a);stars();break;
    case 7:for(let j=0;j<64;j++){let x=round(12*sin(j*PI/32));p(12+x,j,a);p(44+x,j,a)}
      offset((x,y)=>{bloom(x+6,y,ruby,4);blade(x+7,y+5,7,5,fern);blade(x+6,y-2,-6,-7,fern);bloom(x,y+8,peach,2)});break;
    case 8:
      for(let [x,y,r] of [[10,12,8],[45,41,13],[25,24,4],[21,57,6],[56,12,3]]){
        arc(x,y,r,r,a);arc(x,y,r-3,r-3,snow[6],.52,.72);p(x+2,y+r-2,a)
      }break;
    case 9: checks();blade(33,29,12,-9,fern,5);blade(33,38,-13,6,fern,5);rose(32,30,ruby);break;
    case 10: stars();arc(32,32,20,20,brass[4]);moon(33,31,13,butter);sparkle(40,27);spark(0,0,butter[6]);break;
    case 11: lozenge(brass[3]);pair(32,()=>{arc(25,23,6,10,brass[4]);arc(24,40,7,5,a);l(a,32,26,22,36,29,48)});facet(32,31,4,8,brass);bloom(0,32,tea,2);break;
    case 12:cloud(17,14);cloud(53,55,snow,-3);
      at(38,34,()=>{poly(lake[1],-10,-8,-4,-6,1,-1,10,-4,4,2,1,3,0,8,-1,5,-5,6,0,2,-4,1);l(white,-2,0,2,2)});
      break;
    case 13:checks();at(26,35,()=>{plum(0,0,pink,6);plum(11,-5,ruby,7);blade(6,-10,-11,-6,fern,4)});break;
    case 14:lozenge(a);flake(32,32,17,a);flake(32,32,10,snow[6]);facet(0,32,4,5,snow);facet(32,0,3,6,sky);break;
    case 15:letter(32,30,linen,ruby);spark(11,41,a);spark(48,16,a);p(0,0,b);break;
    case 16:offset((x,y)=>{blade(x-7,y+6,14,-13,fern,5);blade(x-3,y+3,8,2,mint,2);l(a,x-9,y+8,x-1,y+2,x+5,y-4)});
      spark(21,50,a);spark(50,10,a);break;
    // The existing five papers each belong to one room. Each print uses
    // motifs specific to its tenant rather than a hue shift.
    case 17:lozenge(a);lozenge2(a);at(32,32,()=>{heart(0,0,pink);p(0,0,white)});break;
    case 18:for(let x of [0,32]){bar(x,0,1,a,64);bar(x+4,0,1,b,64)}
      offset((x,y)=>{plum(x,y,pink,5);bloom(x+5,y+3,linen,2)});break;
    case 19:checks();ribbon(31,32,ruby,2);bloom(0,0,snow);break;
    case 20:offset((x,y)=>{bloom(x,y,snow,4);blade(x+2,y+2,7,5,fern)});l(a,0,48,18,64);l(a,36,0,64,28);break;
    case 21:stars();moon(34,33,10,brass);puff(16,19,5,5,sky);sprig(16,15,fern);break;
    case 22:checks();diamond(16,16,6,6,brass[4]);diamond(48,48,6,6,brass[4]);break;
    case 23: for(let x=0;x<64;x+=16){bar(x,0,4,a,64);bar(x-3,0,1,b,64)}
      bean(23,20);bean(42,43);break;
    case 24:checks();bar(13,0,4,a,64);bar(0,13,64,a,4);bloom(48,48,tea);break;
    case 25:pair(32,()=>{arc(32,32,12,15,a,.25,.75);for(let j=0;j<4;j++)blade(20,24+j*4,4*(j%2?1:-1),-6,fern,2)});
      facet(32,32,4,6,linen);break;
    case 26: stars();lozenge(a);star(32,32,10,brass[4],4,0);diamond(32,32,3,6,linen[5]);break;
  }
  function lozenge2(c){
    for(let j=0;j<4;j++)arc(j%2?46:18,j>1?46:18,8,8,c,j/4,(j+1)/4)
  }
}
const wallpaper="406158 b36579 446885 c9967a 302e56 a58054 6575a0 854758 325572 792f43 2d2750 6d364c 70a7b1 bb6674 526d99 b69878 637657 c7838f f0bab1 9e5966 a99a78 39365b 88553d 965840 935031 6d5741 3d2a3b".split(" ");
export function paper(i) {
  return swatch(wallpaper[i],i<17?.46:.35,(a,b)=>print(i,a,b))
}
export function personal(i){ return paper(i+17) }
const floors="bb754c 70433f d7a585 49796c 414263 bca08a c58184 b47146 428695 d0ae66 6b4139 7c374a 965c43 79a68e 83a6bb 986844 415560".split(" ");
export function surface(i){
  return swatch(floors[i],[5,7,9,12].includes(i)?.86:.67,(a,b)=>{
    if(i<3||i===12){
      for(let j=0;j<4;j++){
        const x=j*16,y=(j*29)%64;
        bar(x,0,16,j%2?b:a,64);
        bar(x+1,0,14,0,64);bar(x,0,1,b,64);bar(x+1,0,1,a,64);
        bar(x,y,16,b);bar(x+2,y+1,14,a);
        for(let k=0;k<6;k++){
          const t=(k*13+j*21)%64;
          bar(x+3+(k*7)%11,t,1,k%2?a:b,3+(k%3)*2)
        }
        if(i===12){knob(x+6,y+4,brass);bar(x+13,0,2,b,64)}
      }
    }else if(i===7){
      // 2:1 herringbone parquet.
      for(let j=0;j<4;j++)for(let k=0;k<2;k++){
        const x=j*16,y=k*32;
        for(let t=0;t<16;t++){
          const v=y+(j%2?15-t:t);
          bar(x+t,v,1,j%2?b:a,31);bar(x+t,v+1,1,0,28);
          bar(x+t,v,1,b);bar(x+t,v+1,1,a);
          if(t%5===3)bar(x+t,v+5,1,b,9)
        }
        bar(x,y,1,b,32)
      }
    }else if(i===8){
      for(let j=0;j<4;j++)for(let k=0;k<4;k++){
        const x=8+16*j+(k%2)*8,y=8+16*k;
        puff(x,y,8,8,[sky,mint,lake,jade][(j*3+k)%4]);glint(x-3,y-3)
      }
    }else if(i===9){
      for(let y=0;y<64;y+=3)bar(0,y,64,y%2?b:a);bar(0,0,64,fern[2],6);bar(0,3,64,fern[4]);
      bar(0,0,6,fern[2],64);bar(2,0,1,fern[4],64)
    }else if(i===11){
      lozenge(a);pair(32,()=>{l(b,8,40,24,39,21,22,32,9);arc(22,38,8,8,a)});
      bloom(32,32,brass,3);spark(0,32,a);spark(32,0,a)
    }else if(i===15||i===16){
      let m=i===15?wood:silver;
      for(let j=0;j<3;j++){
        const y=[0,19,47][j],h=[19,28,17][j];
        for(let k=0;k<2;k++){
          let x=[0,17,-9][j]+k*32;plank(x,y,32,h,m,j+k);
          if(i===15)for(let u=0;u<14;u++)bar(x+4+u*11%24,y+1+(u*13)%(h-5),1+u%2,u%2?m[2]:m[5])
        }
      }
    }else{
      for(let j=0;j<4;j++){
        const x=j%2*32,y=floor(j/2)*32,odd=j===1||j===2;
        bar(x,y,32,b,32);bar(x+1,y+1,31,odd?a:0,31);
        bar(x+2,y+1,28,a);bar(x+1,y+2,1,a,28);
        if(i===3){diamond(x,y,4,4,brass[4]);diamond(x+16,y+16,6,6,mint[4]);diamond(x+16,y+16,4,4,mint[2])}
        if(i===4||i===14){l(a,x+2,y+16,x+6,y+12,x+14,y+11,x+24,y+5);l(b,x+8,y+27,x+15,y+19,x+28,y+14);if(i===14)spark(x+24,y+24,snow[6])}
        if(i===5)bar(x+2,y+2,30,odd?chocolate[1]:linen[5],30);
        if(i===6){bloom(x+16,y+16,peach,4);p(x+7,y+6,snow[6])}
        if(i===10){diamond(x+16,y+16,14,14,wood[2]);star(x+16,y+16,13,brass[4],8);diamond(x+16,y+16,7,7,oak[2]);dot(x+16,y+16)}
        if(i===13){diamond(x,y,6,6,chocolate[2]);diamond(x+16,y+16,3,3,linen[5])}
      }
    }
  })
}
