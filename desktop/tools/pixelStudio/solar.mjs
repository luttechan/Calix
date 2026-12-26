import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  "via-cineris":[
    ()=>{poly(silver[1],5,21,23,11,42,16,42,26,24,37,5,31);poly(silver[4],6,21,23,12,41,16,24,27);
      poly(silver[3],6,22,24,28,24,36,6,30);l(silver[5],6,21,24,27,41,16);l(ink,13,16,16,22,18,22,16,29);
      poly(silver[2],19,16,23,14,32,17,27,20);l(tea[4],31,24,32,28,37,25)},
    ()=>{poly(tea[1],5,39,12,30,21,26,25,21,39,32,43,39);poly(tea[4],6,36,21,26,25,21,30,25,34,34);for(let i=0;i<24;i++)p(12+i,30+round(sin(i*4)*5)+i%4,i%3?lemon:bone);
      blossomStar(23,13,butter,8);blink(13,18);spark(35,12);knob(9,37,pink)},
    ()=>{poly(ruby[1],10,32,13,43,25,37,35,44,39,31);bar(20,8,7,ruby[4],33);roundel(24,21,17,17,brass,tea[1]);
      arc(24,21,12,12,tea[4]);arc(24,23,7,10,brass[5],.5,1,3);bar(17,22,3,brass[5],7);bar(29,22,3,brass[5],7);star(24,22,5,butter);blink(33,10)},
    ()=>{for(let j=0;j<3;j++)for(let i=0;i<3;i++){
      const x=13+i*11,y=13+j*11;diamond(x,y,7,7,wood[1]);diamond(x,y,6,6,[grape,ruby,tea,brass,iris][i+j][3]);l(bone,x-5,y,x,y-5)}
      layer(()=>{oval(24,23,8,8,butter[5]);bar(14,24,21,ruby[2],2);bar(16,28,17,tea[2],2)});spark(37,11)}
  ],
  "nebula-ferri":[
    ()=>{shard(20,25,14,silver,coalM);shard(33,28,10,ruby,silver);facet(24,22,5,9,silver);blink(17,29);twinkle(32,10,ruby)},
    ()=>{for(const [x,y,r] of [[11,29,7],[32,23,10],[21,23,13]]){facet(x,y,r,r+5,chocolate);l(tea[4],x,y-r-1,x+2,y+3,x,y+r);l(bone,x-r+3,y-1,x,y-r-2)}twinkle(11,11)},
    ()=>{oval(23,31,16,9,iris[2]);for(let j=0;j<3;j++)arc(23,30-j*4,15,7,j%2?pink[3]:iris[4],.05,.94,2);
      bar(22,12,3,wood[1],19);flame(23,20,ruby);flame(26,17,tea);spark(18,11);blink(12,20)},
    ()=>{coil(23,24,18,silver,ruby,2.5,.63);for(const i of [8,24,40])diamond(i,27+(i%5),3,5,ruby[3]);facet(22,19,5,7,ruby);spark(23,17);twinkle(33,9,iris)}
  ],
  "urbs-meridiana":[
    ()=>{for(let i=0;i<3;i++){const x=6+i*8,y=24-i*6;poly(brass[1],x,y,x+7,y-2,x+20,y+10,x+20,y+16,x+13,y+18,x,y+6);poly(brass[4],x,y,x+7,y-2,x+19,y+10,x+12,y+12);l(brass[6],x,y,x+13,y+12,x+19,y+11);bar(x+15,y+13,2,brass[5],2)}},
    ()=>{arc(22,25,13,13,brass[3],0,.75,2);rod(12,37,33,11,brass);poly(brass[5],23,11,39,5,34,21,32,14);
      roundel(15,34,7,7,brass,ruby[1]);dot(15,34,tea);spark(33,12);blink(8,16)},
    ()=>{roundel(24,24,18,18,brass,tea[4]);oval(25,24,13,12,butter[5]);arc(24,25,12,11,butter[6],.6,1);sunburst(25,23,12,tea,brass);glint(12,14);spark(35,28);p(27,8,white)},
    ()=>{roundel(24,29,20,11,wood,brass[4]);ovalDots(24,29,16,8,16,(x,y,k)=>bar(x,y,k%4?1:2,oak[2],2));
      poly(ink,23,5,23,31,36,24);poly(brass[3],24,7,24,29,34,24);l(bone,23,5,23,30);l(wood[2],23,29,10,26);blink(33,10)}
  ],
  "fulgur-silentii":[
    ()=>{for(let j=0;j<6;j++){let x=12+j*4;
      l(j%2?sky[5]:iris[4],x,7,x-7,18,x,16,x-7,26,x+2,25,x-1,37);p(x,6,white)}
      bar(9,28,24,brass[4],3);bar(9,28,24,brass[6]);blink(37,14);spark(7,35)},
    ()=>{poly(iris[1],9,9,26,4,39,14,36,29,23,43,11,36,6,20);poly(iris[3],9,10,26,6,38,15,34,27,23,40,12,35);
      poly(iris[5],9,10,26,6,19,18,17,32);poly(white,30,8,14,26,24,24,17,39,33,19,23,20);l(sky[5],13,30,23,40,34,28)},
    ()=>{button(17,9,14,30,silver);
      for(const y of [8,16,24,32]){button(9,y,30,7,iris);bar(11,y+1,25,snow[5]);}
      button(21,4,6,5,silver);bar(23,38,3,brass[4],6);spark(12,10);blink(35,28)},
    ()=>{puff(23,23,17,17,iris);oval(23,24,13,13,iris[1]);for(const [x,y,r] of [[15,20,5],[23,16,6],[29,20,6]])puff(x,y,r,r,silver);
      poly(lemon,23,18,15,28,21,28,18,37,29,25,23,26,30,18);glint(10,12);blink(32,30)}
  ],
  "vesper-solis":[
    ()=>{poly(ruby[1],4,32,13,17,36,4,42,24,26,39,9,41);poly(ruby[3],5,31,14,17,36,5,22,29,10,40);
      poly(pink[5],14,17,36,5,22,24);poly(tea[4],36,6,41,24,25,35);l(white,9,39,24,26,36,5);l(ruby[5],12,39,22,36,35,25);blink(32,19)},
    ()=>{for(let k=0;k<3;k++)rod(7+12*k,38,23+k,25,chocolate);
      flame(24,27,ruby);flame(18,32,tea);flame(32,34,ruby);diamond(23,9,2,4,butter[5]);blink(12,17);spark(35,20,brass[4])},
    ()=>{for(const [x,y,r] of [[13,27,6],[24,34,8],[34,24,7],[20,20,7]]){
      puff(x,y,r,r,ruby);flame(x,y-3,tea);bloom(x,y,tea,3)}blink(10,11);spark(33,32)},
    ()=>{wings(24,28,ruby,tea);sunburst(24,13,10,brass,tea);blink(10,12);blink(40,28)}
  ],
  "helion-regia":[
    ()=>{for(const [x,y,r] of [[14,27,9],[23,16,7],[34,27,6],[27,37,5]]){
      poly(brass[3],x-r,y-r,x+r,y-r+3,x+r-4,y+r,x-r-1,y+r-4);poly(brass[5],x-r,y-r,x+r,y-r+3,x-r+1,y+r-5);glint(x-r+2,y-r+1)}
      blink(36,10)},
    ()=>{button(8,27,32,14,brass);bar(10,35,28,ruby[3],4);button(10,24,28,6,brass);
      arc(24,15,9,10,brass[3],0,1,4);arc(24,15,9,10,brass[5],.41,.91);
      facet(24,15,5,7,tea);star(24,32,4,bone);blink(10,12)},
    ()=>{sunburst(24,24,18,brass,butter);facet(24,24,8,11,tea);spark(19,19);l(white,24,16,24,21);blink(36,31)},
    ()=>{star(24,24,20,wood[1],12,0,.76);star(24,24,19,brass[3],12,0,.72);
      pair(24,()=>{puff(14,14,5,6,brass);oval(14,14,3,3,wood[2])});
      puff(24,23,12,12,brass);pair(24,()=>{l(wood[1],16,19,20,22,17,22);puff(20,27,5,4,linen)});
      poly(ink,21,24,27,24,24,27);dot(24,14,ruby);spark(36,10)}
  ],
};
