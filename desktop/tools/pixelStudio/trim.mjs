import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

export function ceiling(i){
  const m=[oak,oak,fern,lake,pink,grape,iris,chocolate,mint,ruby,fern,oak][i], n=[brass,brass,wood,snow,snow,pink,butter,pink,linen,tea,jade,butter][i];
  const w=240;
  switch(i){
    case 0:
      beam(0,0,w,19,m);beam(0,10,w,10,m);
      for(let x=18;x<w;x+=40){stile(x-8,0,16,26,m);beam(x-9,21,18,7,oak);knob(x,15,n);bar(x-3,0,2,m[4],12)}
      break;
    case 1:
      for(let j=0;j<4;j++){let x=j*60;swing(x,0,60,26,m);diamond(x+30,13,16,7,n[3]);diamond(x+30,13,13,5,m[1]);
        bloom(x+30,13,n);pair(x+30,()=>{l(wood[4],x+13,13,x+9,8,x+24,8);knob(x+11,16)})}
      beam(0,24,240,6,m);break;
    case 2:
      beam(0,0,240,12,m);
      for(let x=0;x<235;x+=8){reed(x,0,8,22+round(4*sin(x*.16)),x%3?fern:wood)}
      beam(0,10,240,6,n);
      for(let x=19;x<240;x+=60){vine(x,12,17,fern);bloom(x,19,snow,3);bloom(x+6,16,pink,3)}
      break;
    case 3:
      for(let x=0;x<w;x+=60){
        box(x,1,60,26,m[0]);bar(x+1,2,58,m[2],24);bar(x+2,3,56,m[4],19);
        poly(m[5],x+4,22,x+17,3,x+37,3,x+24,22);poly(m[6],x+26,21,x+39,3,x+45,3,x+32,21);
        bar(x+29,1,3,m[1],21);l(n[4],x,19,x+16,8,x+29,18,x+44,8,x+59,17);spark(x+11,9);
      }beam(0,21,240,9,m);beam(0,29,240,4,n);break;
    case 4:case 5:case 8:
      beam(0,0,w,10,oak);
      for(let k=0;k<3;k++){
        let x=k*80;
        for(let t=0;t<80;t++){
          const s=sin(t*PI/80);
          const end=round(s*(i===8?18:14))+14;
          const fold=round(cos(t*PI/8+1.4*s));
          const start=round(5+s*6);
          bar(x+t,start,1,m[1],end-start+2);bar(x+t,start,1,m[4+fold],end-start-1);
          bar(x+t,start+1,1,m[6]);p(x+t,end,n[4]);
          if(i===4&&t%10===5)puff(x+t,end+1,4,4,linen)
        }
        if(i===5){ribbon(x+41,17,n,3);hang(x+41,25,3,brass,pink)}
        if(i===8) {diamond(x+41,20,6,8,linen[6]);star(x+41,19,5,brass);spark(x+41,18,white)}
        beam(x,5,6,13,n);beam(x+75,5,5,13,n)
      }break;
    case 6:
      beam(0,0,240,9,coalM);
      for(let j=0;j<15;j++){
        const x=j*16+8,h=round(11+5*sin(j*2));
        chain(x,8,h);if(j%4===1)moon(x,8+h,7,brass);
        else if(j%2)facet(x,11+h,5,8,sky);else {star(x,10+h,7,m[1]);star(x,10+h,7,butter[4]);spark(x-1,8+h,white)}
      }break;
    case 7:
      beam(0,0,240,10,m);
      for(let x=14;x<230;x+=20){
        let y=9+round(5*sin(x*.04));
        l(oak[0],x-10,5,x,y+4,x+12,7);blade(x,y+3,-12,3,fern);blade(x,y+3,13,8,fern);
        bloom(x,y+3,x%3?pink:peach,5);bloom(x+9,y,pink,3);
        if(x%3===0){l(oak[2],x,y+6,x,y+14);bloom(x,y+12,linen,3)}
      }break;
    case 9:
      beam(0,0,w,10,oak);
      for(let j=0;j<7;j++){
        const x=17+j*34,y=18+4*(j%2);
        chain(x,6,5);puff(x,y,10,10,ruby);button(x-5,y-11,11,4,brass);
        oval(x,y,6,9,tea[4]);oval(x,y,4,7,butter[5]);beam(x-6,y+8,13,4,brass);knob(x,y+13)
      }break;
    case 10:
      beam(0,0,w,11,wood);
      for(let x=7;x<w-7;x+=13){
        blade(x,5,-6,12,jade);blade(x,6,7,13,fern);
        if(x%2){vine(x,8,13+round(sin(x)*7),fern);bloom(x,13,linen,2)}
      }break;
    case 11:
      beam(0,0,w,12,wood);for(let x=24;x<230;x+=48){
        l(brass[2],x-24,5,x,14,x+24,5);chain(x,6,8);bell(x,23,n);
        ribbon(x,11,ruby,0);sprig(x-14,12,fern)
      }break;
  }
  const h=crop(finish());return [0,0,w,h.y+h.height-52]
}
export function column(i){
  const m=[oak,brass,fern,tea,snow,ruby,oak,oak,wood,brass,wood,oak][i], n=[wood,wood,wood,wood,brass,linen,brass,fern,brass,wood,pink,brass][i];
  const x=16;
  if(i===2){
    reed(5,1,11,238,m);reed(16,1,10,238,wood);
    for(let y=38;y<222;y+=59){blade(13,y,-10,-11,m,4);blade(17,y-4,11,-6,m,4);blade(15,y,10,7,m,3)}
  }else if(i===3){
    for(let y=2,j=0;y<232;y+=14,j++){plank(2,y,29,14,j%3===1?tea:wood,j);let u=j%2===0?10:22;bar(u,y,1,m[0],14);bar(u+1,y+1,1,m[4],11)}
  }else if(i===5){
    stile(7,1,19,239,m);
    for(let y=6;y<218;y+=20){
      poly(n[4],8,y+8,24,y,24,y+9,8,y+17);
      l(n[6],10,y+10,23,y+3);l(m[5],8,y+4,19,y)
    }
    for(let y=36;y<220;y+=75){puff(x,y,8,9,fern);ribbon(x,y,ruby,2);bloom(x-8,y+11,pink)}
  }else if(i===9){
    for(let j=0;j<4;j++)bar(7+j*6,11,1,n[5],220);
    for(let j=0;j<4;j++){
      const y=16+j*53;
      pair(x,()=>{rib(17,y+25,15,25,.25,.75,m,5);knob(11,y+7)});
      diamond(x,y+25,7,12,n[1]);facet(x,y+25,6,10,brass);facet(x,y+25,3,5,ruby)
    }
  }else{
    stile(6,4,21,236,m);
    for(let j=0;j<4;j++)bar(10+j*4,13,2,m[j%2?2:4],211);
    if(i===0||i===6){
      for(let j=0;j<3;j++){
        let y=22+j*65;
        swing(7,y,19,61,m);
        if(i===0){l(m[4],13,y+54,14,y+37,18,y+22,16,y+8);arc(16,y+31,4,11,m[3],.6,1.5)}
        else {l(n[4],11,y+33,16,y+9,22,y+33,16,y+51,11,y+33);bloom(16,y+31,n);facet(16,y+9,4,7,n)}
      }
    }
    if(i===1||i===4){
      for(let x of [8,14,20]){bar(x,22,3,m[5],198);bar(x,22,1,m[3],198);bar(x+1,22,1,m[6],160)}
      for(let y of [25,206]){beam(2,y,29,11,n);beam(4,y-3,25,5,m);facet(16,y+6,7,10,m)}
      if(i===1)for(let y of [72,158]){beam(6,y-7,21,16,m);puff(16,y,8,8,n);facet(16,y,6,8,sky)}
    }
    if(i===7||i===10){
      for(let y=15;y<=220;y++){
        let a=x+round(10*sin(y*.12));
        bar(a-1,y,3,n[1]);p(a,y,n[4]);
        if((y-15)%8===0){const dx=a>x?-1:1;blade(a,y,dx*10,5,fern,3);
          blade(a,y,-dx*3,9,fern,2)}
        if(i===10&&y%21===0)bloom(a,y,y%2?pink:peach,y%2?4:3)
      }
    }
    if(i===8){
      for(let y=20;y<217;y+=14){l(oak[0],6,y,26,y+9);l(linen[4],6,y+1,26,y+10);l(linen[5],6,y+2,26,y+11);l(oak[1],6,y+3,26,y+12)}
      for(let y of [53,173]){beam(4,y,25,13,oak);knob(x,y+6,n)}
    }
    if(i===11)for(let y of [51,124,197]){
      swing(4,y-24,25,46,oak);stile(13,y-20,7,16,oak);lantern(x,y);
      beam(1,y+13,31,8,oak);beam(5,y+20,23,5,wood)
    }
  }
  for(let k of [0,1])at(0,k*239,()=>{
    beam(1,0,31,8,m);beam(3,8,27,12,m);beam(4,18,25,6,n);knob(x,13,i===4?brass:n)
  },false,!!k)
  return [0,0,33,240]
}
