import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

// Cutwork over each of the twelve floor plans. Mirror into the opposite
// corner; never stretch the joinery when the back wall moves.
export function plan(i) {
  switch(i){
    case 0:
      l(wood[0],0,53,51,1);l(wood[5],0,51,50,1);l(wood[4],0,49,49,0);
      beam(0,4,36,8,oak);stile(3,0,8,36,oak);stile(14,9,5,18,wood);
      bloom(13,14,peach,4);blade(11,15,-4,11,fern);blade(14,13,13,-5,fern);break;
    case 1:case 11: {
      const m=i===1?lake:mint;
      rib(51,53,50,50,.5,.75,m,7);
      rib(45,47,42,42,.5,.75,brass,3);
      if(i===1){
        for(let j=0;j<3;j++)facet(11+9*j,9,5,8,j%2?sky:brass);
        hang(9,29,14,brass,sky)
      }else {vine(7,1,40,fern);bloom(10,23,pink);bloom(7,40,linen);bird(29,11,sky)}
      break
    }
    case 2:
      beam(1,0,55,10,oak);for(let x=5;x<52;x+=9)stile(x,5,5,17,chocolate);beam(1,18,55,5,oak);
      chain(12,14,15);puff(12,36,8,10,tea);bar(10,27,4,tea[5],18);beam(6,43,13,5,brass);tassel(12,48,ruby);break;
    case 3:
      for(let y=0;y<48;y+=14){diamond(7,y+8,7,8,wood[1]);diamond(7,y+8,5,6,peach[3]);dot(7,y+7,brass)}
      beam(0,4,43,7,wood);hang(27,9,13,brass,peach);break;
    case 4:
      rib(41,41,41,41,.5,.75,oak,5);arc(9,9,15,15,brass[3],0,.25,3);ribbon(11,11,ruby,0);
      pair(20,()=>knob(6,5));break;
    case 5:
      for(let j=0;j<3;j++){blade(22,20,9-6*j,-13+4*j,j%2?mint:fern,5);blade(20,20,-11+j*5,6+j*5,fern,4)}
      cone(18,24,wood);cone(26,19,wood);l(linen[5],0,53,51,2);break;
    case 6:
      rib(57,57,56,56,.5,.75,brass,5);
      for(let j=0;j<4;j++)facet(7+11*j,32-7*j,4,7,j%2?sky:iris);break;
    case 7:
      vine(6,3,50,fern);vine(17,6,27,mint,1);sprig(17,16,fern);bloom(21,21,peach,4);bloom(11,34,snow);break;
    case 8: beam(1,2,55,10,wood);stile(4,7,7,45,oak);swing(15,9,32,26,oak);dial(31,21,10,brass);break;
    case 9: rib(48,44,46,42,.5,.75,wood,5);ribbon(16,16,pink,4);hang(7,29,15,brass,ruby);sparkle(34,9);break;
    case 10: moon(16,15,12,butter);sparkle(26,6,iris);for(let u of [11,22,33]){chain(u,1,43-u);star(u,44-u,6,u===22?sky:brass)}break
  }
  return [0,0,58,61]
}
function fence(x,y,m,n){
  for(let j=0;j<6;j++)stile(x+j*7,y,5,25,n);
  beam(x-2,y,44,6,m);beam(x-2,y+20,44,6,m)
}
function fruitBanner(x,y,m,r=0) {
  at(x,y,()=>{
    poly(m[0],0,0,22,0,22,45,11,38,0,45);poly(m[3],1,1,21,1,21,43,11,36,1,43);
    l(m[5],3,2,3,39,11,34,19,39,19,2);
    if(r===0)plum(11,21,ruby,6);else if(r===1)moon(11,20,7,butter);else bloom(11,20,linen,5);
  })
}
function dressing(x,y,m,n) {
  at(x,y,()=>{
    poly(m[1],0,0,58,0,48,38,22,116,45,227,38,238,0,238);
    poly(m[2],3,0,52,0,21,92,15,125,34,219,23,236,1,231);
    for(let j=1;j<=4;j++){
      const a=10*j;
      poly(m[j===2?3:4],a,0,a+5,0,j*3+6,119,j*3+2,126,a,220,a-3,225,j*3,131,j*3,108)
    }
    l(m[5],45,0,21,80,14,115,27,176,31,201);
    beam(0,112,24,10,n);ribbon(13,118,n,3);chain(20,119,22);tassel(20,143,n);
    for(let a=0;a<5;a++)puff(4+9*a,227+round(sin(a)*4),6,5,n)
  })
}

export function structure(i){
  const m=[oak,mint,wood,oak,ruby,lake,wood,coalM,grape,lake,peach,sky,wood,fern][i];
  const n=[brass,fern,peach,fern,pink,sky,ruby,brass,ruby,wood,ruby,snow,peach,wood][i];
  pair(199.5,k=>{
    stile(0,0,13,226,m);beam(0,214,21,14,m);beam(0,0,200,12,m);
    if([0,1,4,5,6,8,9,12,13].includes(i)){beam(0,8,200,9,n);stile(5,8,15,219,m);beam(-2,213,30,17,m);beam(0,208,26,9,n)}
    switch(i){
      case 0:
        poly(m[1],3,11,103,0,3,89);poly(m[2],5,14,83,5,5,87);
        for(let u=2;u<10;u++)bar(u*9,10,1,m[1],73-7*u);
        for(let j=0;j<11;j++)l(m[j===0||j===10?0:j===2?5:3],0,90+j,105,-1+j);
        puff(16,21,10,10,n);knob(16,21,m);hang(23,77,32,n,sky);hang(46,61,18,n,iris);
        for(let u=0;u<4;u++){let x=90+26*u;chain(x,9,12+(u%2)*9);star(x,24+u%2*9,7,brass)}
        fence(0,204,wood,oak);break;
      case 1:
        rib(142,94,130,89,.5,.75,m,9);rib(141,95,118,80,.5,.75,n,5);
        for(let u=0;u<5;u++){let x=10+24*u;blade(x,24,13,12,fern,5);bloom(x,22,linen)}
        vine(17,10,94,n);vine(53,16,27,n);
        planter(33,223,oak,fern,pink);leafy(12,202,fern);vine(18,178,28,mint,1);
        hang(78,30,21,brass,jade);break;
      case 2:
        stile(34,0,6,229,oak);bar(1,11,34,oak[1],204);
        for(let a=0;a<6;a++){
          const y=43+31*a;beam(0,y,42,7,wood);
          if((a+k)%3===1){book(2,y-6,27,6,ruby);book(4,y-11,28,5,fern);tinyCup(12,y-18,linen)}
          else if(a===3){dial(17,y-12,11,brass)}
          else spines(2,y,6,a+k)
        }
        beam(0,204,43,21,oak);drawer(3,205,37,17,wood);
        beam(27,8,173,9,wood);for(let u=0;u<3;u++)knob(72+48*u,12,brass);vine(36,12,53,fern);
        break;
      case 3:
        for(let u=0;u<7;u++){beam(0,4+u*30,22,24,m);knob(11,16+u*30,n)}
        for(let j=0;j<3;j++){let x=12+66*j;beam(x,0,18,22,m);sprig(x+8,22,n);cone(x+8,23,wood)}
        chain(34,4,35);lantern(34,48,wood);fence(2,202,oak,wood);leafy(17,207,n);
        break;
      case 4:
        rib(133,101,127,93,.5,.75,m,9);rib(133,98,120,83,.5,.75,n,6);
        for(let u=0;u<5;u++){let x=13+22*u,y=79-29*sqrt(u);blade(x+1,y,11,-2,fern);blade(x,y,-6,13,fern);rose(x,y,n)}
        vine(10,87,62);vine(17,124,78);bloom(12,113,pink,5);bloom(16,171,peach,5);
        swing(3,192,30,35,m);ribbon(18,209,n);break;
      case 5:
        rib(192,169,176,163,.5,.75,m,12);rib(196,168,171,155,.5,.75,n,4);
        for(let j=0;j<5;j++){let t=PI*(1+j/10);knob(193+170*cos(t),170+157*sin(t),brass)}
        for(let u=0;u<6;u++){const x=15+(u%3)*11;arc(x,130-17*u,4+u%3,5+u%3,mint[5]);p(x-2,127-17*u,white)}
        fish(27,96,k?peach:butter);fish(42,64,snow);leafy(25,223,mint);blade(15,222,16,-34,jade,5);break;
      case 6:
        beam(0,5,200,24,wood);for(let a=0;a<12;a++)stile(18+15*a,3,9,22,oak);
        beam(0,0,200,6,wood);beam(0,20,200,6,wood);fruitBanner(17,24,ruby,2);
        reed(6,32,10,172,oak);blade(6,156,13,-33,fern);blade(16,158,13,-13,fern);rose(15,131,ruby);bloom(28,148,pink);
        beam(0,213,57,13,m);teaPot(17,206,tea);tinyCup(41,206,linen);break;
      case 7:
        rib(200,108,202,108,.5,.75,n,5);rib(200,112,205,100,.5,.75,n,3);
        for(let u=0;u<11;u++){const t=PI*(1+.045*u),x=200+196*cos(t),y=114+105*sin(t);
          l(brass[2],x,y,200+185*cos(t),114+94*sin(t));if(!(u%2))puff(x,y,4,4,n)}
        compass(26,45,21,brass,sky);chain(26,64,44);
        moon(26,118,14,brass);stile(3,98,8,127,brass);plan(10);
        break;
      case 8:
        dressing(0,6,ruby,brass);
        for(let j=0;j<2;j++){rib(50+100*j,4,52,31,0,.5,ruby,24);arc(50+100*j,4,53,33,brass[4],0,.5,3)}
        ribbon(102,10,peach,3);hang(57,38,9,n,butter);break;
      case 9:
        for(let j=0;j<3;j++){
          let a=j*71;
          l(n[1],8,a+7,22,a+60);l(linen[4],9,a+7,23,a+60);l(n[1],19,a+7,4,a+60);
          beam(0,a+32,23,10,wood);knob(12,a+37,brass)
        }
        for(let j=0;j<2;j++){rib(50+100*j,0,50,30,0,.5,linen,3);cloud(49+100*j,27,snow,4)}
        fence(0,205,m,n);bird(28,201,k?pink:sky);break;
      case 10:
        for(let j=0;j<10;j++){let x=j*20,a=j%2?m:linen;
          bar(x,4,20,a[5],23);puff(x+10,25,10,7,a)}
        stile(3,31,5,181,peach);stile(20,31,5,181,peach);
        for(let y=48;y<208;y+=36)plum(13,y,ruby,7);
        beam(0,211,44,16,peach);pillow(11,206,ruby);puff(32,204,8,7,wood);puff(32,199,7,5,linen);plum(32,194,ruby,3);break;
      case 11:
        rib(170,116,167,114,.5,.75,m,9);for(let j=0;j<10;j++){
          let x=8+j*20,h=round(16+16*abs(cos(j*.93)));
          poly(m[3],x-6,5,x+6,5,x,h);l(m[6],x-4,8,x,h-5);puff(x,7,7,6,snow)
        }
        for(let a of [0,1,2]){const x=14+9*a,y=223-21*sin(a);
          facet(x,y-22,7,26,sky);sparkle(x,y-30,snow)}
        cloud(18,221,snow,5);break;
      case 12:
        for(let j=0;j<3;j++){let x=59+j*45;
          rib(x-2,8,24,15,0,.5,wood,3);
          if(j===0)letter(x,25,linen,ruby);else {facet(x,22,9,12,j===1?pink:sky);knob(x,13)}}
        fruitBanner(13,20,peach,k===0?0:1);swing(-3,182,39,42,wood);book(3,177,30,5,ruby);book(4,171,24,6,lake);
        teaPot(18,163,mint);knob(19,206);break;
      case 13:
        for(let j=0;j<3;j++)reed(-4+j*10,-j*5,10,215,j===1?wood:fern);
        for(let j=0;j<5;j++){let y=23+36*j;blade(20,y,19,-8,fern,4);blade(19,y,11,14,mint,4)}
        for(let j=0;j<17;j++)bar(29+10*j,3,6,wood[2],20+j%3*5);
        beam(20,14,180,5,fern);bird(21,72,linen);fence(-3,194,wood,oak);break;
    }
  });
  if(i===7){puff(200,16,14,14,coalM);star(200,15,10,brass);spark(200,14,bone,3)}
  if(i===8){ribbon(200,19,brass,4);hang(200,28,15,brass,pink)}
  if(i===4)rose(200,16,pink);
  return [0,0,400,300]
}
