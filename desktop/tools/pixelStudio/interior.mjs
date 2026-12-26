import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

export function desk(i){
  const m=[peach,oak,mint,lake,wood,iris][i],n=[pink,brass,fern,snow,butter,grape][i];
  // The same physical surface (row 5) on all six desks.
  pair(43,()=>{
    if(i===0||i===5){
      poly(m[0],6,12,20,11,16,24,12,27,13,33,15,35,7,35,6,31,7,25,10,21);
      poly(m[3],8,12,18,13,14,23,10,26,12,33,8,33,8,29,9,23);
      l(m[5],10,17,12,22,9,26,9,31);beam(6,32,9,4,brass)
    }else{
      stile(7,7,10,27,m);beam(6,30,12,6,m);
      if(i===3||i===1){stile(19,15,6,16,m);beam(7,25,18,6,m);knob(12,24,brass)}
      else if(i===2)vine(20,16,7,fern,1);
      else {bar(5,26,12,brass[1],3);bar(5,27,12,brass[4])}
    }
  });
  if(i===1){
    beam(11,28,65,5,m);
    for(let j=0;j<9;j++)book(24+j*4,16+(j%3),4,12-j%3,[fern,pink,wood][j%3]);
    book(61,23,9,5,tea);book(59,18,12,5,sky);
  }
  beam(6,10,75,11,m);
  if(i===0){
    pair(43,()=>{
      swing(5,10,29,14,m);bloom(19,17,snow);blade(15,18,-6,-3,fern,2);
      blade(22,16,6,3,fern,2)
    });
    button(31,10,25,16,m,3);ribbon(43,17,n,0)
  }else if(i===2){
    for(let j=0;j<4;j++)drawer(7+j*18,10,18,11,m,wood);
    sprig(43,20,jade);bloom(42,18,snow)
  }else if(i===3){
    l(brass[2],6,9,19,27,36,12,50,12,67,27,80,9);l(brass[5],6,8,19,26,36,11,50,11,67,26,80,8);
    roundel(43,18,9,9,brass,sky[1]);star(43,18,6,linen);spark(43,17,white,2)
  }else if(i===5){
    pair(43,()=>{arc(25,10,18,14,brass[4],0,.5,2);facet(25,24,3,5,brass);spark(16,15,white);spark(33,16,lemon)});
    moon(43,17,8,butter)
  }else if(i===4){
    for(let j=0;j<6;j++) {const x=16+j*11;poly(m[1],x-6,9,x+6,9,x+6,18,x,25,x-6,18);
      poly(n[j%2?4:5],x-5,10,x+5,10,x+5,18,x,23,x-5,18);knob(x,16,n)}
  }else {
    drawer(7,8,31,11,oak);drawer(49,8,31,11,oak);
    knob(43,13,brass);
  }
  poly(m[0],0,6,5,0,81,0,86,6,86,9,0,9);
  poly(m[4],2,6,6,1,80,1,84,6);bar(6,1,74,m[5]);
  bar(2,6,83,m[6]);bar(1,7,85,m[3]);bar(1,8,85,m[2]);
  bar(9,4,12,m[5]);bar(12,3,17,m[5]);bar(70,2,10,m[5]);bar(58,5,9,m[3]);
  if(i===5||i===3){bar(2,7,83,brass[4]);stitch(6,8,77,brass[6],5)}
  return [0,0,87,37]
}
function tulip(x,y,r,m=pink){
  at(x,y,()=>{
    pair(0,()=>{
      poly(m[0],0,-r,-r,6,-r,10,-r+7,14,0,12);poly(m[3],0,-r+2,-r+2,6,-r+1,9,-r+7,13,0,10);
      poly(m[5],-1,-r+5,-r+4,6,-r+5,10,-r+7,10);
      l(m[6],-r+2,10,-r+7,12,-1,8)
    });
    facet(0,1,ceil(r*.6),r,m);facet(0,3,ceil(r*.35),r-5,peach);
    beam(-6,-r-1,13,5,brass)
  })
}
function gaslight(x,y,m=brass,n=butter,r=10){
  puff(x,y,r,r+3,m);puff(x,y,r-3,r+1,n);puff(x,y,r-5,r-3,linen);
  oval(x-2,y-2,2,r-7,white);spark(x-4,y-3,white)
}
export function lamp(i){
  at(38,1,()=>{
    if(i!==11){arc(0,5,4,5,brass[2],0,1,3);arc(0,4,3,4,brass[5],.42,.9);chain(0,7,8)}
    switch(i){
      case 0:
        gaslight(0,40,brass,butter,13);tulip(0,28,18);pair(0,()=>{blade(-1,13,-12,2,jade);hang(-14,40,5,brass,pink)});break;
      case 1:
        puff(0,33,16,22,tea);puff(0,32,14,19,butter);oval(0,34,8,15,bone);
        for(let y=17;y<52;y+=6)bar(-11,y,23,tea[4]);
        pair(0,()=>{arc(0,33,9,20,ruby[2],.25,.75,2);knob(-8,16,brass)});
        beam(-10,10,21,6,ruby);beam(-11,50,23,6,ruby);tassel(0,57,ruby);break;
      case 2:
        puff(0,35,23,22,sky);gaslight(0,35,mint,sky,18);
        at(0,35,()=>{for(let j=-27;j<=27;j++){let y=round(10*(1-(j/27)**2)-j*.36);bar(j,y,1,brass[2],4);p(j,y+1,brass[5])}});
        knob(-18,50,brass);knob(23,31,brass);sparkle(12,24,butter);button(-7,9,15,7,brass);break;
      case 3:
        rib(0,31,21,19,.5,1,brass,4);gaslight(0,38,brass,butter,14);bird(-6,44,mint);
        pair(0,()=>{stile(-21,29,4,24,brass);bar(-12,22,2,brass[1],30);bar(-12,24,1,brass[5],27)});
        beam(-23,29,47,4,brass);beam(-24,50,49,7,brass);
        facet(0,59,4,5,tea);vine(13,22,9);bloom(13,25,pink);knob(0,13);break;
      case 4:
        gaslight(0,37,brass,butter,13);
        poly(mint[0],-22,35,-7,12,7,12,22,35);
        poly(mint[3],-20,34,-6,13,6,13,20,34);
        poly(mint[5],-16,33,-4,14,0,14,-5,33);
        poly(mint[2],6,15,19,34,11,34);beam(-23,32,47,5,brass);button(-6,9,13,6,oak);spark(-12,29,white,2);break;
      case 5:
        pair(0,()=>{
          rib(-21,27,21,17,0,.5,brass,5);
          rib(-13,19,13,13,0,.5,brass,4);
          gaslight(-40,22,brass,butter,9);gaslight(-25,16,brass,butter,9);
          beam(-47,29,16,4,brass);beam(-32,21,15,4,brass);
          hang(-22,43,6,brass,pink);hang(-12,31,7,brass,pink)
        });stile(-3,10,7,36,brass);facet(0,43,8,13,brass);facet(0,45,5,10,pink);break;
      case 6:
        pair(0,()=>{l(wood[2],0,11,-16,25);hang(-16,36,9,sky,butter)});
        hang(0,36,17,silver,sky);
        puff(0,29,20,16,sky);pair(0,()=>{puff(-18,34,13,10,snow)});
        box(-19,27,38,17,sky[5],6);oval(0,27,17,12,snow[5]);box(-21,29,42,13,snow[5],4);
        spark(0,24,butter[4],3);spark(-12,37,mint[5]);spark(18,32,butter[4]);break;
      case 7:
        moon(-3,33,24,butter);beam(-9,11,14,5,brass);chain(9,18,9);
        star(9,36,12,brass[1]);star(9,35,10,butter[5]);spark(9,34,white);sparkle(-19,24);hang(-3,55,4,brass,sky);break;
      case 8:
        pair(0,()=>{
          poly(mint[0],0,9,-20,28,-17,51,0,59);
          poly(mint[4],0,12,-18,29,-15,49,0,57);
          l(mint[6],-2,17,-15,30,-13,41);l(wood[1],0,13,-8,31,-5,53)
        });
        oval(0,49,14,5,fern[1]);sprig(0,49,fern);blade(1,49,11,-5,fern);bloom(-3,40,pink);
        sparkle(6,28);beam(-5,8,11,7,brass);hang(0,58,3,brass,mint);break;
      case 9:
        pair(0,()=>{rib(-16,31,16,18,0,.5,coalM,5);stile(-34,22,5,14,coalM);puff(-32,39,6,5,brass);hang(-16,47,4,brass,butter)});
        for(let x=-32;x<=32;x+=16){
          const y=21+8*(abs(x/16)%2);
          beam(x-6,y+9,13,5,brass);box(x-3,y-4,7,15,linen[2]);bar(x-2,y-4,4,linen[6],13);puff(x,y-6,3,6,tea);oval(x,y-5,1,3,white)
        }stile(-2,34,5,20,brass);facet(0,55,6,9,iris);break;
      case 10:
        for(let j=-2;j<3;j++){
          const x=j*8,len=23+(2-abs(j))*7;
          for(let k=0;k<len;k++){
            const xx=x+round(sin(j+k*.37)*1.5);
            bar(xx,31+k,2,iris[2]);p(xx,31+k,iris[5])
          }
          puff(x,31+len,3,4,j%2?sky:pink);
        }
        puff(0,28,24,17,iris);oval(0,35,22,7,iris[1]);
        for(let j=-2;j<3;j++)puff(j*8,34,6,6,pink);
        spark(-9,23,white,3);spark(11,21,sky[5]);break;
      case 11:
        arc(-11,6,4,5,brass[2],0,1,3);chain(-11,8,14);
        for(let j=0;j<3;j++){const m=[iris,sky,butter][j];
          poly(m[2],-12,28+j*6,38,6+j*6,15,35+j*4);
          poly(m[4],-12,30+j*6,33,10+j*6,15,33+j*4)}
        star(-11,35,27,brass[0],5,-.21);star(-11,35,25,brass[4],5,-.21);
        star(-11,34,21,butter[5],5,-.21);spark(-11,33,white,8);sparkle(26,5);sparkle(20,48);break;
    }
  })
}
