import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  orchard:[
    ()=>{puff(22,30,11,11,wood);poly(wood[4],13,25,25,15,31,24);l(brass[4],15,34,21,27,24,20);blade(25,20,14,-13,fern,6);bloom(16,15,pink,5);p(24,31,white)},
    ()=>{tear(22,28,butter);arc(22,28,7,7,brass[3],0,.45);spark(27,29);puff(36,14,4,5,butter);blink(12,9)},
    ()=>{blade(20,31,-14,-17,jade,6);blade(22,30,16,-17,fern,6);l(fern[1],21,30,27,40);bloom(24,21,pink,10);bloom(12,30,linen,5);blink(36,33)}
  ],
  city:[
    ()=>{shard(21,24,15,sky,iris);l(jade[4],12,21,20,12,26,19,29,17);l(snow[5],12,23,20,14,24,18);star(20,30,5,pink);blink(38,13)},
    ()=>{button(8,32,28,6,sky);bar(13,22,6,lake[2],11);bar(14,23,2,lemon,7);arc(26,23,12,12,sky[4]);blossomStar(27,17,butter,13);blink(9,13)},
    ()=>{button(5,10,38,28,iris);box(7,13,34,21,iris[1]);bar(9,15,20,sky[3],17);bar(11,23,16,sky[1],6);moon(19,21,6);for(let y=14;y<34;y+=4)p(31,y,bone);for(let x=34;x<40;x+=2)bar(x,17,1,linen[4],12);twinkle()}
  ],
  commute:[
    ()=>{for(let k=0;k<3;k++){const x=9+k*10,y=24+k%2*8;l(silver[6],x,y-5,x+7,y-21);l(sky[5],x,y-8,x+6,y-23);tear(x,y,silver,5)}blink(31,24)},
    ()=>{l(mint[1],22,12,22,39,28,42,30,38);l(fern[5],23,16,23,38,27,41,29,38);blade(23,35,13,-9,jade);puff(22,21,18,11,sky);bar(3,22,39,0,12);bar(21,20,3,mint[1],17);bar(22,21,1,butter[6],15);for(let i=0;i<4;i++)bloom(8+9*i,22,i%2?pink:linen,4);dot(22,9);glint(12,14)},
    ()=>{poly(sky[3],4,37,17,32,28,33,39,22,42,30,35,38,18,39);l(mint[6],9,36,26,36,38,30);puff(18,22,13,13,mint);dot(35,12);dot(42,16);coil(18,22,11,sky,snow);for(const [x,y] of [[35,12],[42,16]]){l(silver[5],x,y,39,24);knob(x,y,lake)}glint(10,15)}
  ],
  river:[
    ()=>{diamond(23,25,17,16,jade[2]);diamond(22,23,16,14,mint[4]);for(let i=0;i<3;i++){const y=18+i*5;l([white,brass[5],sky[5]][i],9+i,y+1,16,y-2,23,y+1,32,y-1,39-i,y+1)}twinkle(28,13);spark(18,31)},
    ()=>{for(let i=-3;i<=3;i++){const x=24+i*5,y=14+abs(i)*2;oval(x,y,4,8,iris[4+i%2]);l(snow[5],24,32,x,y-6)}puff(24,26,10,10,snow);moon(25,25,6,brass,.17);arc(24,27,18,10,pink[4],0,.5,3);spark(16,23)},
    ()=>{pair(24,()=>{blade(24,20,-20,-10,sky,5);blade(24,22,-16,11,jade,5);l(bone,22,20,8,12);blink(13,29)});rod(24,10,24,38,lake);puff(24,11,4,3,jade);twinkle(32,28)}
  ],
  library:[
    ()=>{dropper(24,23,tea,iris);box(16,25,16,9,linen[5]);moon(24,30,4,tea);feather(19,23,chocolate);blink(13,11)},
    ()=>{poly(ruby[1],14,9,34,9,33,41,24,34,14,41);bar(16,10,15,ruby[3],20);bar(18,12,1,brass[5],22);bar(29,12,1,brass[5],22);button(13,7,22,6,brass);blade(24,28,-4,-13,brass,3);blade(24,30,4,-7,butter);spark(32,12)},
    ()=>{button(9,6,29,36,linen);bar(12,9,23,snow[6],28);for(let i=0;i<3;i++)bar(15,14+i*4,18,linen[3]);l(fern[2],19,37,24,23);blade(23,31,10,-4,jade);bloom(25,21,pink,7);bloom(15,27,iris,4);p(14,14,brass[4])}
  ],
  overlook:[
    ()=>{shard(24,25,15,wood,tea);for(let i=0;i<5;i++)blade(24,28,round(14*sin((i-2)*.68)),round(-15*cos((i-2)*.68)),i%2?tea:ruby,4);l(brass[5],24,26,20,36);glint(18,13)},
    ()=>{facet(24,24,13,19,mint);poly(lake[2],13,27,23,15,26,23,30,20,34,27);poly(snow[5],19,20,23,15,24,21);for(let i=0;i<3;i++)bar(5+i*4,25+i*3,30-i*2,snow[5]);twinkle(37,15,sky)},
    ()=>{l(wood[2],17,5,26,14,35,9);for(let i=0;i<3;i++)blade(21,10,7-i*6,-7+i,fern,2);bell(24,25,lake);bar(22,30,4,wood[3],10);dot(24,41,ruby);blink(11,20)}
  ],
  "rima-caeli":[
    ()=>{for(let j=0;j<4;j++){let y=28-4*j;diamond(24,y,18-j,10,sky[1]);diamond(24,y-1,18-j,9,sky[3+j%3]);l(white,10+j,y-1,24,y-9,36-j,y-2)}glint(17,15)},
    ()=>{oval(23,24,14,17,lake[2]);oval(23,23,13,16,lake[3]);poly(white,27,5,17,25,24,23,19,42,31,19,23,21);l(sky[5],20,25,27,10);blink(14,15);spark(32,29)},
    ()=>{shard(21,24,14,mint,sky);l(sky[6],11,35,18,16,23,9);diamond(36,28,5,8,sky[5]);diamond(38,27,2,5,white);spark(26,20);blink(33,8)}
  ],
  "portus-noctis":[
    ()=>{coil(24,22,18,brass,jade,2.8,.46);l(jade[4],9,31,18,38,29,40,38,35);button(34,31,8,6,jade);glint(12,14);blink(36,11)},
    ()=>{poly(tea[4],9,13,17,9,10,7);poly(tea[5],38,13,31,9,38,7);lantern(24,24,wood,butter);flame(24,29,tea);star(24,10,4,brass);bar(15,35,19,sky[4],4);bar(12,36,7,sky[6]);blink(36,23)},
    ()=>{rod(24,10,24,32,silver);poly(tea[4],24,6,36,10,24,14);oval(24,35,15,4,lake[4]);button(11,23,27,12,ruby);bar(13,27,22,snow[5],4);knob(23,21,brass);spark(22,6);l(white,5,37,14,36,22,38,34,37)}
  ],
  "selene-fracta":[
    ()=>{blade(11,38,25,-33,iris,12);l(snow[5],7,41,35,7);for(let i=0;i<3;i++){const x=17+i*5,y=30-i*6;l(grape[5],x-2,y-9,x,y,x+10,y-2)}moon(25,17,8,snow);blink(33,30)},
    ()=>{roundel(24,24,16,17,silver,snow[4]);arc(27,17,10,9,snow[5],.5,.89);oval(23,24,11,12,silver[3]);moon(23,24,12,snow,.3);star(31,23,5,white);twinkle(12,11,snow)},
    ()=>{arc(24,22,16,14,brass[4],0,1,3);arc(24,22,16,14,jade[6],.12,.47);
      for(let i=0;i<5;i++)bloom(9+i*7,26+i%2*6,i%2?grape:iris,4);moon(24,19,9,brass);glint(30,12)}
  ],
  "vallis-nivis":[
    ()=>{blade(10,36,26,-32,sky,8);blade(20,28,17,-7,snow,4);feather(13,31,snow);l(sky[6],7,40,33,8);spark(31,15);blink(27,30)},
    ()=>{ovalDots(24,24,18,18,6,(x,y,i)=>{l(sky[3],24,24,x,y);l(sky[6],24,23,x,y-1);diamond(x,y,3,3,snow[5]);const t=i*PI/3;for(const k of [-1,1])l(mint[5],24+cos(t)*8,24+sin(t)*8,24+cos(t+k*.37)*14,24+sin(t+k*.37)*14)},-.25,.75);facet(24,24,5,7,snow)},
    ()=>{arc(24,10,6,5,silver[4],0,1,2);puff(24,26,15,15,silver);bar(12,29,24,ink,3);bar(23,30,2,ink,11);bloom(24,21,snow,5);twinkle(36,12)}
  ],
  "mare-vitreum":[
    ()=>{for(const [x,y,x1,y1] of [[18,40,25,10],[21,29,7,16],[23,18,16,11],[25,22,36,11],[22,33,37,24],[32,27,29,19]])rod(x,y,x1,y1,pink);oval(21,39,12,3,sky[4]);for(const x of [12,23,35])blink(x,16+x%6)},
    ()=>{poly(sky[2],4,37,10,31,15,15,24,8,38,9,43,19,35,15,28,22,36,33,43,36,25,41);coil(27,23,14,mint,sky,1.3,.5);
      l(white,10,29,18,15,25,11,37,12,40,15);l(sky[5],6,36,16,30,26,35,39,36);blink(20,8)},
    ()=>{button(18,6,12,15,lake);button(17,5,14,5,wood);button(12,16,24,26,mint,6);box(14,21,20,17,sky[4]);bar(17,26,13,sky[6],6);l(white,15,31,24,29,32,32);star(22,30,6,butter);glint(15,20);spark(29,12)}
  ],
  "corona-polaris":[
    ()=>{for(let j=0;j<10;j++){const x=7+j*3,y=13+sin(j*.7)*5;bar(x,y,3,[jade,mint,sky,iris][floor(j/3)][j%3+3],21-j%4);p(x,y,white)}l(white,7,28,15,33,22,29,31,25,37,28);twinkle(31,11)},
    ()=>{button(14,8,20,31,jade,4);oval(24,9,9,4,mint[6]);oval(24,9,5,2,mint[1]);bar(17,16,2,jade[6],16);star(24,27,10,brass[3],4,0);star(24,26,9,butter[5],4,0);spark(24,26);blink(38,14)},
    ()=>{for(let i=0;i<4;i++)blade(11,36,24+i,6-12*i,[iris,sky,jade,mint][i],4);
      feather(11,37,jade);l(snow[5],8,42,27,23,35,10);spark(20,19);blink(36,15)}
  ],
};
