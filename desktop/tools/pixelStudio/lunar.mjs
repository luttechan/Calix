import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  "lacus-astrorum":[
    ()=>{for(let i=0;i<7;i++){const x=8+5*i,y=35-[1,4,9,12,7,4,0][i];
      oval(x,y,4,3,[sky,mint,iris][i%3][4]);dot(x+1,y-1,snow);blink(x-1,y+2)}
      blossomStar(25,16,brass,7);spark(12,13);diamond(36,18,2,4,iris[4])},
    ()=>{roundel(23,24,15,19,silver,sky[3]);oval(23,24,12,14,sky[4]);poly(lake[2],11,23,16,19,19,21,24,16,28,20,33,19,35,24);
      bar(12,23,23,sky[6],2);bar(18,28,13,mint[5]);bar(21,31,8,snow[4]);l(white,22,14,17,22);glint(14,30);spark(34,12)},
    ()=>{l(lake[4],8,26,19,11,34,17,27,35,8,26,34,17);
      for(const [x,y,r] of [[9,26,6],[19,11,5],[34,17,8],[27,35,6]]){puff(x,y,r,r,sky);star(x,y,r-1,mint[6],4)}spark(32,13);blink(11,37)},
    ()=>{pair(24,()=>{blade(24,37,-19,-10,jade,6);blade(24,35,-12,-18,iris,6);blade(24,37,-17,-13,pink,5);
      for(let i=0;i<2;i++){l(tea[4],22,32,15+i*5,14-i*5);knob(15+i*5,14-i*5,brass)}});
      star(24,21,7,brass);spark(24,20);bloom(24,32,linen)},
    ()=>{oval(24,30,19,10,lake[1]);arc(24,30,18,8,sky[5]);arc(24,30,14,5,mint[3]);arc(24,30,10,3,sky[4]);
      l(bone,9,12,18,22,26,11,35,18,29,26);
      for(const [a,b] of [[9,12],[18,22],[26,11],[35,18],[29,26]])spark(a,b,bone,3);
      for(const i of [14,19,24,29])bar(i,30+i%4,3,mint[5])}
  ],
  "bibliotheca-umbrarum":[
    ()=>{for(let j=2;j>=0;j--){const x=9+j*3,y=5+j*3;button(x,y,25,32,coalM);box(x+2,y+2,21,27,coalM[1]);bar(x+2,y+2,1,silver[4],27)}
      moon(24,16,8,iris);stitch(14,26,14,brass[4]);stitch(14,29,8,iris[4])},
    ()=>{poly(ink,7,12,31,8,41,17,41,36,15,40,7,33);poly(silver[3],8,13,31,9,39,17,15,21);poly(silver[2],16,22,40,17,40,35,16,39);
      l(white,18,22,27,20,25,35,34,34);l(silver[5],21,36,28,20,34,31);bar(24,29,6,brass[4],2);blink(15,15)},
    ()=>{button(10,29,28,10,grape);button(7,24,34,9,iris);bar(10,31,28,brass[4]);roundel(24,15,10,11,brass,coalM[0]);moon(22,14,7,ruby,.27);
      star(27,17,4,linen[6]);l(pink[5],12,35,16,36,18,35,25,36);spark(33,9)},
    ()=>{moon(17,19,13,iris,.14);poly(wood[1],7,42,15,16,35,5,43,11,30,32);
      poly(iris[4],8,41,16,17,34,6,24,23);poly(brass[4],10,41,26,24,42,11,29,30);
      l(white,7,42,32,13);oval(23,25,3,3,ink);rod(31,9,39,17,silver);blink(14,8)},
    ()=>{arc(24,18,11,12,wood[1],.45,1.1,6);arc(24,18,11,11,brass[5],.48,1,3);
      button(8,19,32,22,iris);button(10,22,28,16,coalM);
      pair(24,()=>{bar(12,19,3,brass[3],19);dot(13,32);dot(13,23)});
      diamond(24,29,8,10,brass[4]);oval(24,26,3,3,ink);poly(ink,24,26,27,34,21,34);spark(32,10)}
  ],
  "rosarium-lunae":[
    ()=>{rod(13,40,32,7,silver);for(let j=0;j<3;j++){const x=14+j*6,y=35-j*10;poly(silver[5],x-2,y,x-8,y-11,x+2,y-6);poly(snow[4],x+2,y,x+14,y-1,x+3,y-6)}
      rose(32,9,pink);blink(13,18);glint(18,25)},
    ()=>{moon(23,21,17,silver,.08);for(let j=0;j<4;j++){
        const x=17+j*7,y=15+5*(j%2);l(pink[3],28,35,x,y);knob(x,y,j%2?brass:pink);blink(x-1,y-4)}
      bloom(27,33,grape,5);glint(9,12)},
    ()=>{for(let j=0;j<5;j++)arc(25,24,17-j*2,14-j,grape[j+1],j*.16,j*.16+.54,2);
      for(const [x,y] of [[16,18],[20,30],[29,27],[29,16]])rose(x,y,pink);
      rose(24,22,ruby);twinkle(37,12);spark(10,30);blink(37,34)},
    ()=>{dropper(24,24,pink,grape);roundel(24,10,7,6,brass,pink[2]);moon(26,28,7,linen);rose(17,19,ruby);blade(14,20,-6,6,jade,2);glint(14,31);spark(37,20)},
    ()=>{pair(24,()=>{blade(24,27,-18,9,jade,5);blade(24,28,-10,14,fern,5)});
      ovalDots(24,22,10,10,7,(x,y,j)=>puff(x,y,6,6,j%2?grape:ruby));
      coil(24,21,10,pink,grape,2.3);rose(24,21,ruby);twinkle(38,10)}
  ],
  "iris-tacita":[
    ()=>{const skein=[ruby,tea,brass,jade,sky,iris];puff(23,24,16,16,iris);
      skein.forEach((m,i)=>{arc(22,24,14-i,15,m[3],.22,.83,2);l(m[4],7+i*3,20-i*2,19+i*3,39-i*2);l(m[6],8+i*3,20-i*2,20+i*3,39-i*2)});
      l(pink[4],35,19,38,31,32,40,44,38);spark(20,17)},
    ()=>{poly(iris[2],5,34,22,7,41,28,41,34,22,40);poly(snow[5],6,33,22,8,29,30);poly(sky[5],23,9,40,28,29,31);
      for(let i=0;i<6;i++)l([pink,tea,brass,jade,sky,iris][i][4],16+i,17+i,42,12+i*3);
      l(white,6,33,30,32,22,9);blink(11,17)},
    ()=>{for(let i=0;i<7;i++){
        const x=9+i*5,y=27-abs(sin(i*.57))*5;facet(x,y,6,i===3?18:11,[ruby,tea,brass,fern,mint,sky,iris][i])}
      twinkle(34,11,sky);glint(12,26)},
    ()=>{pair(24,()=>{poly(iris[2],7,11,24,21,16,43,13,37,6,37,14,24);for(let j=0;j<5;j++){
          const m=[pink,tea,butter,jade,sky][j];l(m[4],6,9+3*j,20,17+j,11,37);l(m[5],7,10+3*j,21,17+j,12,37)}
        bloom(11,16,linen,3)});facet(24,22,6,7,iris);spark(21,19)},
    ()=>{shard(23,25,14,iris,sky);
      for(let j=0;j<4;j++)l([jade,brass,pink,grape][j][5],5,26+j,22,24,42,6+j*4);
      l(bone,6,27,22,24,32,39);star(23,23,8,white,4);blink(27,11)}
  ],
  "mare-sidereum":[
    ()=>{for(let j=0;j<9;j++){
        const x=10+j%3*12+(j%2)*3,y=31-floor(j/3)*8+3*cos(j*3);diamond(x,y,6,7,silver[3]);diamond(x,y-1,5,6,mint[6]);poly(sky[5],x,y+4,x+5,y-1,x,y-3)}
      bar(9,36,5,bone);blink(39,10)},
    ()=>{puff(23,25,16,16,lake);poly(sky[4],7,22,10,14,23,7,38,19,35,27,20,35);for(let i=0;i<3;i++)arc(23,12,14-i*2,11-i,mint[6],.05,.41);
      poly(iris[2],21,30,15,24,24,25,34,19,30,29);spark(14,23);blink(30,35)},
    ()=>{coil(24,24,17,lake,iris,2.4,.1);arc(24,24,17,17,sky[5],.42,.72);star(23,23,9,butter[5],4);
      ovalDots(24,24,18,18,7,(x,y,i)=>i%2?dot(x,y,iris):blink(x,y));spark(23,23)},
    ()=>{poly(pink[2],5,33,13,19,24,7,38,13,42,28,27,39,12,39);
      puff(28,22,14,14,iris);coil(28,22,11,snow,pink);for(let i=0;i<4;i++)arc(13+i*3,29,5,9,iris[i+2],.6,1.3,3);
      oval(10,33,6,6,grape[4]);oval(10,33,4,4,iris[1]);blink(30,16);spark(17,34)},
    ()=>{puff(18,25,13,9,lake);oval(17,28,10,4,snow[5]);p(11,24,ink);
      poly(lake[3],26,24,35,26,34,20,28,17,41,14,38,20,39,29,25,32);
      for(const [x,y] of [[13,12],[29,10]]){bar(x,y-4,2,brass[5],8);oval(x-2,y+3,3,2,brass[4]);l(lemon,x,y-4,x+5,y-2)}
      arc(21,28,17,10,sky[4],.12,.36);spark(36,34)}
  ],
  "porta-somnii":[
    ()=>{for(const [x,y,r] of [[14,27,9],[27,28,11],[33,21,8],[23,16,10]])puff(x,y,r,r,snow);
      coil(22,23,10,snow,pink);star(13,31,5,butter);blink(9,10);spark(36,28)},
    ()=>{wings(24,25,iris,grape);moon(15,17,6,butter);moon(33,17,6,linen);puff(24,23,3,7,grape);l(ink,22,22,24,23,26,22);spark(37,10)},
    ()=>{rod(8,39,30,15,brass);rod(12,37,18,42,brass);rod(16,32,20,36,brass);
      roundel(31,16,12,12,brass,pink[3]);star(31,16,9,brass[5]);star(31,16,4,white);ribbon(22,24,iris,0);blink(10,23)},
    ()=>{button(5,30,20,11,iris);roundel(15,29,10,5,brass,iris[0]);blade(15,30,24,-24,pink,7);
      feather(20,27,snow);l(white,14,33,34,13);star(12,37,3,brass);spark(34,21)},
    ()=>{button(10,26,29,14,grape);button(8,24,33,6,brass);button(11,7,26,18,pink);box(13,9,22,12,iris[1]);moon(22,14,6,butter,.22);spark(29,12);
      for(let i=0;i<6;i++)bar(14+i*4,22,2,snow[6],4);knob(24,34);arc(40,33,3,3,brass[5],.67,1.37)}
  ],
};
