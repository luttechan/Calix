import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  "end-1":[
    ()=>{for(let j=0;j<6;j++) {const x=5+6*j,y=13+round(5*sin(j*1.08));
        l(ruby[0],x,y,x+3,y-3,x+3,y+21,x,y+24,x,y);
        bar(x+1,y,2,[pink[6],peach[5],tea[4],ruby[4],ruby[3],ruby[2]][j],22);
        l(ruby[5],x+2,y-1,x+2,y+12)}
      l(lemon,3,17,16,15,34,30,44,27);twinkle(36,8,ruby)},
    ()=>{for(let j=0;j<4;j++){
        const r=6+j*4;
        arc(24,23,r,r*.75,ruby[2],.54,.89,3);
        arc(24,23,r,r*.75,ruby[j+3],.53,.89);
        arc(24,23,r,r*.78,tea[2],.04,.36,3);
        arc(24,23,r,r*.78,tea[6-j],.04,.36)}
      sunsash(23,23,20,ruby);diamond(21,23,4,10,brass[5]);blink(21,22);blink(33,12)},
    ()=>{roundel(24,21,16,15,ruby,coalM[1]);arc(24,21,12,11,tea[5],0,1);
      pair(24,()=>{blade(19,34,-6,8,ruby,2);blade(14,32,-10,4,ruby,2);sparkle(10,13,brass)});
      star(24,19,9,ruby[4],4);star(24,19,5,lemon,4);spark(24,19)},
    ()=>{poly(ruby[1],3,17,12,7,34,7,45,17,24,43);poly(ruby[3],4,17,13,8,34,8,44,17,24,41);
      poly(ruby[5],5,16,14,8,33,8,41,16);poly(pink[6],14,15,19,9,25,9,21,15);
      poly(ruby[2],30,17,43,17,24,39);poly(ruby[4],6,17,20,17,24,39);
      l(ruby[1],13,8,19,16,24,40,30,17,33,8);l(lemon,4,17,44,17);star(25,21,10,peach[5]);spark(24,21,white,4);twinkle(11,10)},
    ()=>{puff(24,24,17,17,ruby);arc(24,24,14,14,tea[3],.5,.82,3);arc(24,24,14,14,brass[5],.1,.33);
      poly(black,17,4,21,20,16,19,24,30,22,36,32,43,29,31,34,30,27,21,31,18,25,11,24,3);
      l(lemon,16,6,21,20,16,19,24,30,21,36,29,42);l(tea[4],28,10,32,18,28,21,34,29);
      diamond(25,22,2,4,tea[5]);diamond(37,8,3,4,ruby[4]);diamond(5,32,2,3,ruby[3]);blink(12,16)},
    ()=>{pair(24,()=>{blade(24,24,-16,-11,ruby,4);blade(24,24,-16,13,tea,3);dot(9,6,ruby);
        blade(24,24,-21,0,peach,4)});
      diamond(24,24,8,21,ruby[3]);diamond(24,24,4,18,lemon);star(24,24,12,brass[6]);star(24,24,8,white);twinkle(36,37,tea)}
  ],
  "end-2":[
    ()=>{arc(21,25,16,12,grape[3],.3,.77,3);arc(21,25,11,9,iris[4],.57,1.4,2);
      for(const [x,y,r,m] of [[9,13,4,iris],[34,8,2,iris],[36,33,5,grape],[12,37,3,lake],[22,23,6,silver]]){
        shard(x,y,r,m,coalM)}
      spark(27,38);blink(19,7);twinkle(38,18,grape)},
    ()=>{for(let i=0;i<4;i++){
        const x=11+i*9,y=20+2*i;
        arc(x,y,8,14,[grape[2],grape[3],grape[4],iris[6]][i],.28,.75,3);
        diamond(x+1,y,3,10,[grape[2],grape[4],iris[5],white][i])}
      l(iris[3],5,26,35,10,42,10);spark(34,12)},
    ()=>{shard(29,23,14,coalM,iris);shard(15,30,11,grape,coalM);
      l(jade[4],4,28,20,26,31,20,44,19);spark(24,24);diamond(9,11,3,5,sky[5]);blink(15,16)},
    ()=>{arc(21,29,17,17,grape[3],.48,1,4);sunburst(24,20,11,iris,sky);
      oval(24,34,18,7,black);arc(24,34,18,7,iris[4],.5,1,2);arc(25,34,15,6,grape[2],.03,.43);
      l(sky[6],3,28,21,25,43,27);spark(21,25,white,5);twinkle(41,17,sky)},
    ()=>{arc(24,24,15,15,iris[1],0,1,6);arc(24,24,15,15,iris[5],.34,1.14,3);
      arc(24,24,13,13,grape[4],.84,1.54);oval(24,24,11,11,black);
      arc(24,23,20,5,grape[3],.88,1.63,4);arc(24,23,21,5,iris[5],.88,1.63);
      sparkle(29,27,brass);l(white,24,2,24,11);l(iris[4],24,37,24,45);blink(11,14)},
    ()=>{comet(16,29,iris,grape);button(35,21,5,19,silver);button(27,21,5,19,silver);
      for(let i=0;i<3;i++)l(iris[5],9-i*2,15+i*5,14-i*2,15+i*5);spark(13,29);twinkle(9,10,iris)}
  ],
  "end-3":[
    ()=>{facet(24,21,9,12,silver);facet(13,31,5,8,snow);facet(35,32,4,5,snow);facet(37,9,2,4,silver);
      l(silver[5],12,31,23,20,34,32);spark(14,12);spark(22,38);blink(9,19)},
    ()=>{for(let i=0;i<3;i++){arc(23,28+i*5,19-i*4,6-i,silver[2+i],0,1,2);arc(23,28+i*5,19-i*4,6-i,snow[5],.04,.45)}
      pair(23,()=>{l(snow[5],4,16,12,16,15,8,19,23,22,16,23,16);dot(4,16,silver)});
      sparkle(23,28,snow,3)},
    ()=>{poly(silver[2],6,17,15,6,31,6,42,14,42,29,31,42,16,42,6,31);
      poly(snow[4],7,17,15,7,31,7,41,15,29,21,24,35,14,31);poly(silver[5],6,17,15,7,31,7,16,16);
      diamond(24,25,10,15,coalM[0]);l(white,14,25,24,10,34,25);arc(9,34,3,6,snow[5],0,.4);blink(32,11)},
    ()=>{oval(24,23,15,16,black);arc(24,23,15,16,snow[4],.37,.96,3);arc(24,23,15,16,silver[4],.02,.23,2);
      arc(24,23,10,11,coalM[3],0,1);diamond(24,23,2,4,snow[5]);spark(8,11);l(white,24,32,24,43);twinkle(37,34,silver)},
    ()=>{const nodes=[6,14,22,10,16,24,24,39,33,21,42,10,22,10];
      l(silver[4],...nodes);for(let j=0;j<12;j+=2)roundel(nodes[j],nodes[j+1],3,3,snow,coalM[1]);
      star(33,21,6,white);star(16,24,5,snow[4]);blink(12,36);blink(26,19)},
    ()=>{pair(24,()=>{poly(snow[3],24,43,17,38,11,29,9,6,15,11,24,15);
        poly(snow[5],24,42,19,33,13,21,10,8,17,13,24,17);
        poly(ink,12,20,18,20,22,25,15,25);l(silver[1],14,18,22,23);
        l(silver[4],16,25,18,32,18,35);blink(18,34)});
      diamond(24,27,1,4,silver[4]);l(ink,22,35,26,35);sparkle(24,12,silver,4)}
  ],
  "end-4":[
    ()=>{poly(brass[2],4,40,15,13,39,4,29,26);
      poly(brass[5],4,40,16,15,39,4,21,20);poly(snow[6],5,39,18,20,39,4,24,23);
      l(brass[4],6,41,30,28,38,12);facet(34,32,5,7,tea);star(11,9,6,peach[5]);blink(11,9)},
    ()=>{flame(25,31,ruby);flame(16,30,tea);flame(33,27,brass);
      oval(23,32,15,7,ruby[1]);oval(22,30,12,5,tea[3]);
      poly(tea[4],15,30,21,16,25,22,26,6,33,17,32,28);
      flame(24,34,brass);blink(14,12);spark(35,8);dot(8,22,tea);sparkle(34,36,peach)},
    ()=>{chain(30,6,11,silver);rod(30,5,32,16,brass);rod(32,17,15,23,brass);rod(15,23,21,30,brass);
      roundel(22,33,10,10,brass,linen[6]);l(ink,22,27,22,33,27,34);knob(22,33,ruby);
      arc(24,20,19,18,grape[4],.06,.23,2);arc(24,20,20,18,grape[5],.36,.53,2);blink(18,12)},
    ()=>{pair(24,()=>{blade(24,25,-12,-15,grape,4);blade(24,26,-11,15,iris,3)});
      facet(24,24,11,20,grape);oval(24,24,9,9,black);
      arc(24,24,19,6,grape[4],.91,1.6,3);arc(24,24,19,6,pink[5],.92,1.59);
      l(white,6,24,42,24);spark(24,24);twinkle(36,13,pink)},
    ()=>{arc(22,25,17,17,coalM[4],.22,.9,3);arc(22,25,17,17,snow[4],.24,.72);
      ovalDots(22,25,16,16,12,(x,y,i)=>{if(i>1)dot(x,y,brass)});
      rod(11,37,29,18,brass);poly(brass[5],23,18,41,4,30,23);
      rod(22,36,22,7,silver);diamond(22,10,4,7,snow[6]);roundel(22,25,5,5,brass,black);spark(22,25)},
    ()=>{for(let i=0;i<3;i++){
        const a=i*2*PI/3;
        const x=24+cos(a)*9, y=24+sin(a)*10;
        arc(x,y,10,10,coalM[1],0,1,6);arc(x,y,10,10,[ruby,iris,brass][i][4],0,1,4);
        arc(x,y,10,10,[ruby,iris,brass][i][6],.4,.89)}
      arc(33,24,10,10,coalM[1],.25,.55,6);arc(33,24,10,10,ruby[4],.25,.55,4);
      arc(33,24,10,10,pink[6],.42,.6);spark(13,9);blink(35,37)}
  ],
  "end-5":[
    ()=>{poly(sky[2],23,3,31,18,36,15,41,27,36,37,25,43,13,40,8,33,7,25,11,16,13,23,20,15);
      poly(sky[5],24,8,29,20,35,23,35,20,38,27,34,35,24,41,16,39,10,32,11,24,15,28,17,22,24,15);
      poly(mint[6],24,18,29,27,32,24,34,31,28,39,20,38,15,34,16,28,20,30);
      flame(25,38,snow);sparkle(33,10,snow,4);blink(12,10)},
    ()=>{arc(24,25,16,16,butter[1],0,1,5);arc(24,25,16,16,butter[4],0,1,3);arc(24,25,16,16,white,.57,.85);
      roundel(24,26,9,9,brass,lemon);l(white,24,8,24,16);l(white,9,15,16,21);l(white,39,15,32,21);
      cloud(15,32,snow);cloud(27,31,peach);sparkle(30,8,brass,5)},
    ()=>{sunburst(24,23,18,brass,peach);arc(24,23,15,16,white,.31,.9);arc(24,23,18,15,brass[4],.89,1.3);
      arc(24,23,20,9,tea[3],.89,1.59,2);arc(24,23,20,9,lemon,.9,1.6);spark(18,13);blink(40,16)},
    ()=>{pair(24,()=>{puff(15,18,11,11,ruby);poly(ruby[3],4,18,24,43,24,17);blade(19,33,-14,-4,brass,3)});
      poly(pink[4],7,15,15,9,24,15,34,13,28,26,16,29);star(24,23,15,brass[4]);star(24,23,12,lemon);star(24,23,7,white);blink(13,13);spark(36,10)},
    ()=>{rod(10,40,30,20,wood);rod(33,24,29,23,brass);puff(31,19,6,5,ruby);flame(30,19,tea);flame(36,17,brass);
      arc(17,22,13,10,brass[5],.28,.72);dot(13,22,tea);twinkle(16,13,brass);spark(33,32)},
    ()=>{pair(24,()=>{blade(23,33,-19,-21,brass,5);dot(5,13,brass);blade(23,34,-10,-28,brass,5);dot(13,7,brass)});
      poly(brass[3],6,15,15,25,24,7,33,25,42,15,36,36,11,36);roundel(24,35,13,5,brass,butter[4]);
      l(lemon,7,17,15,27,24,11,33,27,41,17);star(24,19,11,brass[5]);star(24,19,7,white);facet(24,32,5,6,sky);blink(12,33)}
  ],
  "end-6":[
    ()=>{blade(36,35,-12,6,fern,4);blade(36,35,-29,-3,mint,6);tear(23,23,mint,10);
      arc(23,25,8,6,white,.05,.36);tear(36,32,sky,5);spark(18,20);twinkle(11,13,jade)},
    ()=>{for(const [x,h,d] of [[8,39,3],[17,41,-4],[27,43,2],[36,39,-5]]){
        l(wood[2],23,23,x,30,x+d,h-4,x,h);l(wood[5],23,22,x+1,30,x+d+1,h-3);
        l(oak[4],x+1,31,x-d,35)}
      rod(23,25,25,11,oak);blade(23,14,-14,-9,jade,6);blade(24,16,15,-8,fern,6);bloom(26,24,brass,5);spark(38,19)},
    ()=>{arc(24,25,8,15,fern[3],.27,.81,3);blade(20,19,-16,-9,jade,6);blade(20,21,18,-15,fern,7);
      l(fern[5],22,22,35,9);puff(23,36,11,7,wood);l(lemon,13,34,20,35,22,40,25,33,32,32);tear(35,24,mint,4);blink(10,27)},
    ()=>{arc(24,25,15,16,brass[3],0,1,3);arc(24,25,17,16,brass[6],.51,.97);
      tear(24,27,wood,11);l(wood[2],25,8,19,23,22,32,26,36);blade(25,20,10,-15,jade,5);blade(24,18,-11,-11,fern,4);
      oval(24,27,6,6,brass[2]);heart(24,26,butter);spark(12,35);blink(39,25)},
    ()=>{roundel(24,39,9,4,brass,fern[3]);rod(24,37,24,25,jade);
      pair(24,()=>{blade(24,28,-19,-18,mint,6);blade(24,28,-9,-22,fern,5);blade(24,27,-18,-4,jade,4)});
      star(24,16,12,brass[5]);star(24,16,8,white);puff(24,23,6,6,brass);spark(21,21)},
    ()=>{blade(24,12,-14,-7,jade,4);blade(24,12,12,-7,fern,5);puff(24,26,17,16,sky);
      arc(24,26,14,14,white,.12,.45);cloud(17,29,snow);cloud(29,24,snow);
      arc(24,27,16,15,brass[5],.01,.48);star(20,19,5,lemon);spark(14,16);twinkle(39,14)}
  ],
  "end-7":[
    ()=>{for(let i=0;i<4;i++){
        const r=8+i*4;
        arc(12,33,r,r,[mint[5],sky[5],sky[4],sky[3]][i],.77,.99,2);
        arc(35,13,r-3,r-3,[sky[5],iris[5],iris[4],iris[3]][i],.27,.49,2)}
      puff(12,33,6,6,sky);puff(35,13,6,6,iris);blink(12,32);blink(34,11);spark(25,23)},
    ()=>{rod(24,28,24,39,silver);button(13,37,23,6,lake);puff(24,24,8,8,sky);
      for(let j=0;j<3;j++)arc(24,24,11+4*j,11+4*j,[sky[4],mint[4],mint[6]][j],.58,.92,2);
      glint(20,20);blink(9,27);spark(37,32,mint[5])},
    ()=>{roundel(24,25,16,16,sky,lake[2]);arc(24,25,12,12,sky[4]);
      for(let j=0;j<4;j++){let x=24+20*sin(j*PI/2),y=25+20*cos(j*PI/2);
        l(mint[6],24,25,x,y);dot(x,y,mint)}
      poly(snow[5],12,37,20,21,36,13,28,28);poly(tea[4],20,21,36,13,28,28);knob(24,25,brass);spark(34,13)},
    ()=>{rod(19,26,14,40,wood);poly(wood[3],6,19,16,19,34,9,34,37,16,28,6,28);
      poly(brass[5],8,20,16,20,31,13,31,26,15,24,8,24);button(5,17,8,13,sky);
      roundel(33,23,6,15,brass,wood[2]);oval(34,23,3,10,wood[0]);star(34,23,6,lemon,4);
      l(sky[6],40,18,43,15);l(sky[6],40,23,44,23);l(sky[6],40,28,43,31);blink(22,13)},
    ()=>{pair(24,()=>{rod(13,41,24,14,sky);arc(24,14,9,9,mint[5],.36,.64,2);arc(24,14,14,14,sky[4],.36,.64,2)});
      for(const [x,y,w] of [[18,24,13],[14,34,21]])button(x,y,w,4,sky);
      l(snow[6],19,27,29,33,16,41);l(snow[4],29,27,19,33,32,41);puff(24,14,5,5,tea);spark(24,13);blink(8,29)},
    ()=>{button(4,13,41,28,linen);box(6,15,37,24,snow[5]);
      l(tea[4],24,18,24,36);l(lake[2],27,31,40,31);l(lake[2],27,34,37,34);button(33,16,9,10,sky);
      puff(14,26,8,8,sky);blade(11,28,-3,-4,jade,3);blade(15,21,4,5,fern,3);blade(17,32,-4,-2,jade,2);
      arc(32,20,6,6,oak[2],.08,.64);bird(18,12,snow);blink(7,10)}
  ],
  "end-8":[
    ()=>{poly(oak[2],8,13,28,7,40,16,41,33,19,43,7,31);
      roundel(22,22,16,14,oak,wood[5]);coil(22,22,11,wood,oak,3);l(oak[1],24,27,33,34,35,38);
      blade(33,15,-3,-11,fern,3);blade(33,15,9,-7,jade,4);blink(14,13)},
    ()=>{oval(23,37,18,4,oak[2]);button(8,29,31,9,wood);roundel(23,29,15,5,wood,brass[5]);
      arc(21,22,5,8,fern[3],.8,1.29,3);blade(26,20,-16,-14,jade,6);blade(26,20,13,-7,fern,6);
      glint(12,13);twinkle(29,10,brass);dot(17,30,tea)},
    ()=>{rod(24,22,21,43,fern);blade(23,40,-14,-9,jade,5);blade(23,40,17,-12,fern,5);
      ovalDots(24,17,10,9,6,(x,y)=>puff(x,y,6,6,peach));plum(24,17,pink,7);
      puff(24,17,5,5,brass);glint(21,14);spark(39,9);blink(8,26)},
    ()=>{links(14,11,11,1,3,brass);puff(22,28,11,14,wood);
      blade(22,39,-17,-14,fern,5);blade(22,39,17,-14,mint,5);ribbon(23,20,ruby);
      heart(22,30,peach);spark(18,28,white);spark(34,35);blink(13,17)},
    ()=>{arc(24,16,9,13,ruby[3],.4,1.1,3);arc(24,16,9,13,peach[5],.55,.88);
      button(10,12,29,31,oak);button(12,11,25,30,wood);knob(24,15,ruby);
      l(wood[1],24,21,14,31,21,32,24,38,26,32,34,31,24,21);
      blade(24,32,-7,-4,jade,3);blade(24,32,7,-5,fern,3);l(wood[0],24,29,24,36);spark(32,20);blink(13,38)},
    ()=>{pair(24,()=>{puff(15,20,11,11,oak);blade(19,15,-11,-10,fern,4);blade(18,18,-14,-3,jade,5);
        poly(wood[2],4,19,24,44,24,20);l(oak[5],6,20,23,40);arc(19,24,10,9,wood[4],.3,.88,2)});
      rod(24,38,24,27,wood);blade(24,28,-8,-9,fern,4);blade(24,28,8,-9,jade,4);heart(24,27,ruby);spark(22,25);blink(39,13)}
  ],

};
