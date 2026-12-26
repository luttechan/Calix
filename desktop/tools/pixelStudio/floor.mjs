import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

export function panel(i){
  const m=[oak,wood,chocolate,oak,lake,peach,coalM,oak,peach,fern,mint,iris][i],n=[wood,brass,lake,brass,snow,snow,silver,wood,pink,butter,sky,brass][i];
  bar(0,1,252,m[1],42);
  for(let j=0;j<7;j++){
    const x=j*36;
    switch(i) {
      case 0:
        for(let k=0;k<4;k++){stile(x+9*k,4,9,34,m);bar(x+9*k+3,8,2,m[4],24)}
        break;
      case 1: swing(x+1,3,34,37,m);if(j%3===0)bloom(x+18,21,linen,4);else {diamond(x+18,20,8,12,n[4]);diamond(x+18,20,6,10,m[1]);knob(x+18,20,n)}break;
      case 2:
        for(let k=0;k<3;k++){
          let a=x+12*k;
          bar(a,4,11,n[1],36);diamond(a+5,22,6,14,m[4]);diamond(a+5,22,4,11,m[1]);p(a+5,21,m[6])
        }break;
      case 3:
        drawer(x+1,5,35,15,m);drawer(x+1,21,35,16,m);
        if(j%2===1){bar(x+7,10,8,n[3]);bar(x+6,11,8,n[6],3)}break;
      case 4:case 5:
        for(let a=0;a<2;a++)for(let b=0;b<2;b++){
          const u=x+18*a,v=4+17*b,light=(a+b)%2,ma=light?m:n;
          button(u,v,17,17,ma,i===4?1:4);
          if(i===4){diamond(u+8,v+7,6,6,light?n[6]:m[4]);diamond(u+8,v+7,4,4,ma[5]);p(u+8,v+7,n[5])}
          else {stitch(u+2,v+3,12,linen[6],2);if(j%3===0)bloom(u+8,v+8,ruby,2);else {p(u+8,v+8,ma[1]);l(ma[3],u+6,v+8,u+10,v+8)}}
        }break;
      case 6:
        plank(x,4,36,12,silver,j);
        for(let k=0;k<2;k++)plank(x+18*k,15,18,12,silver,k+j);
        plank(x,27,36,12,silver,j+2);break;
      case 7:
        if(j!==3){spines(x+1,34,7,(j*3)%7);spines(x+2,17,6,(j*2)%7)}
        else {drawer(x,5,36,31,wood);letter(x+18,20)}
        beam(x,16,36,4,m);break;
      case 8: swing(x,4,36,33,m);arc(x+18,7,18,18,pink[2],0,.5,3);arc(x+18,7,18,17,pink[5],0,.5);
        ribbon(x+18,14,j%2?pink:peach,0);dot(x+18,30,m);break;
      case 9:
        bar(x,3,36,fern[2],37);bar(x,17,36,fern[3],20);
        for(let u=0;u<3;u++){let a=x+6+12*u;
          blade(a,38,-5,-14,fern);blade(a,38,6,-10,fern);
          stem(a,35,0,18+u*2);bloom(a,17-u*2,[snow,pink,butter][(u+j)%3],3)
        }break;
      case 10:
        bar(x,3,36,mint[2],37);for(let k of [14,22,30]){
          rib(x+18,k+7,18,12,.5,1,mint,6);arc(x+18,k+7,18,12,mint[5],.5,1)
        }
        if(j%2===1)fish(x+20,16,linen);break;
      case 11:
        bar(x,3,36,iris[1],37);spark(x+7,12);spark(x+28,30);p(x+5,33,n[6]);
        if(j%2){moon(x+17,19,10,n);sparkle(x+24,16,n,2)}
        else {star(x+18,21,12,brass[1]);star(x+18,20,10,n[4]);star(x+18,20,6,iris[3]);spark(x+18,20)}
        break
    }
  }
  beam(0,0,252,6,[4,5,6,9,10,11].includes(i)?n:m);beam(0,35,252,8,m);
  return [0,0,252,43]
}
function step(x,y,w,d,h,m=wood) {
  poly(m[0],x,y+d,x+7,y,x+w-7,y,x+w,y+d);
  poly(m[3],x+2,y+d,x+8,y+1,x+w-8,y+1,x+w-2,y+d);
  bar(x+8,y+2,w-16,m[4]);
  for(let j=20;j<w-15;j+=44)l(m[2],x+j,y+1,x+j-3,y+d);
  beam(x,y+d,w+1,h,m);
  bar(x+3,y+d+1,w-5,m[5])
}
export function platform(i){
  const w=244,x=w/2;
  switch(i){
    case 0: for(let j=0;j<3;j++)step(24-11*j,5+j*11,196+j*22,6,7,wood);
      for(let u of [8,235]){button(u-6,27,13,14,oak);star(u,33,5,brass)} break;
    case 1: step(4,6,236,10,16,oak);
      for(let u=23;u<240;u+=40){swing(u-18,17,38,15,oak);knob(u,24)}
      step(59,31,126,6,7,wood);pair(x,()=>{blade(40,16,18,-9,jade,4);bloom(40,16,pink,4)});break;
    case 2:
      step(4,6,236,18,9,fern);
      for(let j=0;j<3;j++){let a=14+j*72;bar(a,8,70,wood[6],16);for(let k=1;k<16;k+=2)bar(a,8+k,70,wood[5]);bar(a,8,3,fern[3],16)}
      pillow(43,14,mint);pillow(194,14,peach);break;
    case 3:case 11:{
      const n=i===3?wood:lake;
      step(4,11,236,14,7,oak);
      for(let j=0;j<11;j++)plank(12+j*20,12,20,13,n,j);
      pair(x,()=>{for(let u of [10,45,100]){stile(u-5,22,11,18,oak);beam(u-6,30,13,5,wood)}
        if(i===11){stile(12,1,9,30,wood);beam(10,8,13,6,brass);arc(39,4,21,15,linen[3],0,.5,3);
          stile(57,2,9,22,wood);puff(33,25,11,11,ruby);oval(33,25,6,6,wood[1]);bar(30,15,6,linen[5],4);bar(30,32,6,linen[5],4)}
        else {leafy(21,24);blade(22,23,7,-20,fern);bloom(28,7,pink,4);sprig(33,24,fern)}
      });
      if(i===11)fish(120,36,tea);
      break}
    case 4: oval(x,27,119,16,wood[0]);oval(x,24,119,16,wood[2]);oval(x,20,119,16,wood[4]);oval(x,19,117,14,wood[1]);
      oval(x,20,114,12,tea[3]);oval(x,19,112,11,wood[4]);
      for(let j=0;j<21;j++)dot(x-109+j*11,32+round(sin(PI*j/20)*7),brass);break;
    case 5: step(12,21,220,8,11,wood);step(58,35,128,6,7,oak);
      pair(x,()=>{for(let j=0;j<4;j++){const a=15+j*14;leafy(a,28);stem(a,28,2,16+j*2);bloom(a+2,12-j*2,j%2?linen:pink,4)}});
      break;
    case 6: step(8,11,228,8,20,wood);
      for(let j=0;j<6;j++){
        let a=14+36*j;box(a,20,35,17,oak[0],2);spines(a+3,36,6,j)
      }pillow(50,11,pink);pillow(185,8,sky);tinyCup(213,12,linen);break;
    case 7:step(6,1,232,13,15,oak);
      for(let j=0;j<4;j++){let u=7+j*58;arc(u+29,15,29,19,ruby[1],0,.5,15);arc(u+29,15,28,16,ruby[3],0,.5,12);
        arc(u+29,13,29,15,ruby[5],0,.5,2);arc(u+29,15,29,20,brass[5],0,.5,2);tassel(u,22,brass)}
      tassel(239,22,brass);break;
    case 8:step(0,2,244,20,7,coalM);
      for(let j=0;j<21;j++){let a=17+j*10;bar(a,4,9,linen[4],17);bar(a,4,9,linen[6],15);if(![2,6].includes(j%7)){bar(a+7,4,5,black,10);bar(a+7,5,3,coalM[3],6)}}
      pair(x,()=>{knob(10,12);knob(10,19)});break;
    case 9: step(6,3,232,10,22,iris);
      for(let j=0;j<9;j++){let u=18+j*26;
        if(j%2){sparkle(u,24,sky,6);spark(u-10,28);spark(u+9,19)}else{button(u-10,16,21,17,iris);star(u,24,8,brass);spark(u,22,white)}
      }break;
    case 10:step(5,1,234,19,11,lake);
      for(let u=14;u<228;u+=28){bar(u,3,27,sky[4],16);poly(mint[5],u+3,18,u+13,3,u+20,3,u+10,18);l(mint[6],u+13,18,u+23,3);beam(u,20,28,8,mint);knob(u+14,23,silver)}
      break;
  }
}
