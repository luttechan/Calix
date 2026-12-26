import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  "nox-inversa":[
    ()=>{for(const j of [2,1,0]){
      const a=j*4,b=j*3;
      poly(iris[1],6+a,6+b,29+a,10+b,35+a,31+b,12+a,35+b);poly(coalM[2],7+a,8+b,28+a,11+b,33+a,30+b,13+a,33+b);
      l(iris[4],9+a,9+b,13+a,32+b,35+a,31+b)}
      moon(20,20,8,iris,.3);stitch(17,29,12,pink[5]);spark(25,16)},
    ()=>{at(0,44,()=>moon(24,20,17,iris,.22),false,true);
      arc(24,25,18,17,sky[6],.55,.81);diamond(24,35,4,7,snow[5]);l(silver[4],11,26,36,26);star(28,20,6,brass);blink(33,33)},
    ()=>{sunburst(22,23,16,brass,ruby);shard(25,25,13,coalM,iris);poly(ink,13,23,27,9,29,18,19,35);l(white,16,23,27,10,30,17);spark(30,29)},
    ()=>{pair(24,()=>{bar(9,10,3,brass[3],28);bar(10,10,1,brass[6],28)});
      for(let i=0;i<2;i++)at(0,i?47:0,()=>{button(7,5,34,6,iris);poly(silver[3],13,11,35,11,25,24,23,24);poly(sky[6],15,11,32,11,24,23)},false,!!i);
      poly(grape[4],16,14,30,14,24,22);bar(23,22,2,iris[4],11);poly(iris[3],16,36,23,31,32,36);spark(33,13)},
    ()=>{star(24,24,21,grape[4],10,.1,.7);oval(24,24,16,16,brass[5]);oval(22,22,15,14,coalM[0]);arc(21,22,15,15,grape[4],.52,.94);
      for(let i=0;i<4;i++)p(13+i*4,21+i%2*5,sky[5]);star(32,31,6,white,4)}
  ],
  "exuviae-mundi":[
    ()=>{poly(oak[2],7,13,31,7,41,31,23,42,11,35);
      for(let j=0;j<5;j++){const x=10+j*5,y=13-j;l(wood[4],x,y,x+6,y+11,x+4,y+16,x+8,y+21);
        l(wood[1],x+1,y,x+8,y+11,x+6,y+16,x+9,y+22)}
      sprig(21,16);dot(32,25,fern);bloom(18,30,jade,3)},
    ()=>{comet(14,32,pink,iris);for(let j=0;j<3;j++)diamond(22+j*8,25+j*4,2,4,[pink,iris,sky][j][4]);blink(10,25);spark(24,12)},
    ()=>{shard(23,26,15,wood,brass);coil(23,26,11,brass,wood,2.3);l(bone,15,20,13,24,13,30);arc(25,24,18,15,brass[6],-.13,.12);blink(30,10)},
    ()=>{poly(iris[2],5,27,14,13,28,5,40,16,40,31,33,42,12,36);oval(23,23,14,16,lake[3]);
      poly(coalM[1],4,28,15,22,18,26,27,21,30,29,40,20,41,33,33,42,11,36);
      l(tea[4],4,27,15,21,18,25,27,20,30,28,40,19);sunsash(23,20,20,brass);spark(25,10)},
    ()=>{oval(24,24,16,19,wood[1]);oval(24,23,15,16,brass[4]);oval(23,22,13,14,jade[2]);oval(23,22,11,12,jade[5]);
      for(const [a,b] of [[16,31],[29,30],[22,35]]){bar(a-1,b-9,3,wood[2],10);poly(fern[2],a-6,b-5,a,b-20,a+6,b-5);l(fern[4],a-3,b-8,a,b-17,a,b-7)}
      arc(24,24,14,16,brass[6],.1,.46);glint(13,16)}
  ],
  "axis-nullus":[
    ()=>{for(let k=0;k<12;k++){let x=10+(k*11%27),y=37-2.4*k;diamond(x,y,k%3+1,k%4+1,k%2?iris[5]:brass[5])}
      for(let i=0;i<3;i++)arc(24,34+i*3,16-i*4,4,iris[4+i],.02,.44);spark(20,10);puff(23,22,6,5,iris)},
    ()=>{rod(7,40,39,8,silver);poly(lake[1],5,34,16,16,23,23,31,26,19,34);poly(silver[4],7,31,16,17,22,24,15,24);
      facet(32,15,7,11,iris);l(mint[5],16,16,23,23,31,26);blink(30,29)},
    ()=>{for(let k=0;k<3;k++)arc(24,27,16-k,13-k,silver[2+k],0,.5,4);
      pair(24,i=>{button(8,10,8,21,i?sky:ruby);button(7,7,10,9,silver)});
      poly(iris[5],27,5,19,21,24,20,21,32,30,16,25,17);spark(32,32)},
    ()=>{arc(23,24,17,17,silver[3],.18,.77,3);arc(23,24,17,17,brass[5],-.07,.14,2);
      poly(ruby[4],9,36,17,18,23,23,28,20,33,11,37,9,30,26,25,31,20,26);
      poly(white,10,35,17,18,22,22);knob(20,24,silver);diamond(33,10,4,6,tea[5]);blink(29,32)},
    ()=>{for(const j of [0,1])arc(24,23,16-10*j,16,brass[3],0,1,2);
      arc(24,23,17,7,iris[4],0,1,2);puff(24,23,8,8,lake);sunsash(24,21,20);
      for(const [x,y] of [[11,34],[27,7],[39,29]])knob(x,y,brass);glint(18,19);star(26,28,4,bone)}
  ],
  "vela-abyssi":[
    ()=>{poly(sky[2],8,39,10,19,27,5,40,13,31,21,20,25);
      l(white,8,39,22,22,27,5);for(let j=0;j<4;j++)l(j%2?sky[4]:mint[5],11+j*3,33+j,23+j*4,24,37+j,9+j);
      blade(19,34,14,-8,lake,4);knob(12,37,brass)},
    ()=>{arc(24,8,6,5,brass[4],0,1,2);compass(24,25,17,lake,sky);arc(24,25,14,14,brass[4],.53,.97);blink(16,21);spark(31,34)},
    ()=>{eyestone(lake,mint);arc(24,22,14,17,jade[4],.04,.47,2);for(let j=0;j<3;j++)diamond(13+j*11,13-4*(j%2),2,5,sky[4]);twinkle(29,23,sky)},
    ()=>{for(let j=0;j<4;j++){const a=j*PI/2+.72;let x=24+cos(a)*10,y=24+sin(a)*10;arc(x,y,9,9,sky[2],0,1,4);arc(x,y,8,8,mint[5]);}
      l(mint[4],9,11,39,37);l(sky[4],11,38,38,10);roundel(24,24,8,8,brass,lake[1]);star(24,24,6,mint[5]);blink(15,8)},
    ()=>{for(let i=0;i<5;i++){let x=11+i*6;l([mint,sky,iris][i%3][4],x,23,x-2,31,x+1,37,x-2,41);p(x-2,39,white)}
      puff(24,21,17,15,lake);bar(7,22,35,mint[5],3);compass(24,17,12,brass,sky);spark(32,10);blink(10,14)}
  ],
  "sepulcrum-lucis":[
    ()=>{for(let i=0;i<4;i++){
      const x=12+i*8,y=30+(i%2)*6;oval(x,y,7,4,silver[2]);oval(x,y-1,6,3,silver[4]);bar(x-3,y-1,4,coalM[5])}
      comet(17,23,silver,sky);blink(31,19);diamond(33,27,3,3,silver[5])},
    ()=>{button(7,34,34,5,silver);button(13,31,22,5,lake);
      oval(24,24,14,17,sky[1]);oval(24,23,11,15,sky[3]);arc(23,23,11,15,sky[6],.53,.78);
      flame(24,34,sky);flame(26,32,butter);button(12,33,25,4,silver);blink(20,13)},
    ()=>{button(8,36,32,6,silver);box(11,7,26,31,silver[2],6);box(12,6,23,30,silver[4],5);
      box(15,9,17,25,lake[2],4);star(24,16,7,snow[6],4,0);bar(18,26,11,snow[4]);bar(18,29,7,snow[4]);
      bloom(33,34,linen);spark(12,13)},
    ()=>{for(let i=0;i<3;i++){const x=13+10*i;l(jade[2],23,41,x,17-i*3);blade(23,37,x-24,-11,fern);bloom(x,18-i*3,i%2?iris:sky,7)}
      ribbon(23,31,snow);blink(36,22)},
    ()=>{button(9,36,30,6,lake);button(15,20,18,19,snow);bar(18,23,4,linen[4],10);
      for(const i of [14,21,29])box(i,19,5,i%4+6,bone);
      flame(23,21,iris);flame(25,18,sky);star(24,30,5,sky[2],4);twinkle(34,10)}
  ],
  "atra-corona":[
    ()=>{links(10,10,7,7,5,brass);for(const x of [10,24,38])diamond(x,x,3,5,coalM[3]);twinkle(31,13)},
    ()=>{poly(brass[1],4,12,14,20,24,6,34,20,43,12,38,36,9,36);
      poly(brass[4],5,15,17,24,24,11,31,24,42,15,36,33,11,33);button(9,33,30,6,brass);
      facet(24,24,10,15,grape);glint(21,15);star(25,23,4,iris[5])},
    ()=>{oval(24,24,18,18,iris[5]);oval(24,24,17,17,ink);oval(24,24,16,16,coal);
      arc(24,24,17,17,grape[3],-.1,.3,2);arc(24,24,18,18,brass[5],.56,.8);sparkle(12,11,brass,5);
      l(pink[5],4,26,20,26);l(iris[4],34,26,43,26);star(38,33,4,pink[5],4)},
    ()=>{blade(15,37,19,-32,coalM,9);blade(13,39,29,-23,iris,7);
      feather(16,31,coalM);feather(7,35,iris);ribbon(17,32,coalM,1);facet(17,31,5,7,brass);spark(26,17)},
    ()=>{pair(24,()=>{poly(iris[2],5,9,16,25,24,11,24,38,11,38);l(brass[5],5,10,13,30,24,33);diamond(9,16,3,6,brass[4]);
      l(grape[5],5,9,16,25,24,11)});button(10,34,29,6,coalM);roundel(24,22,12,12,brass,coal);moon(24,23,7,pink);blink(28,20);spark(33,12)}
  ],
};
