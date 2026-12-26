import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {dial} from "./hearth.mjs";
import {rod,compass,lotus,bell,jar} from "./rewards.mjs";
import {bird,lantern,tassel,beam} from "./joinery.mjs";
import {tear,shard,coil,wings,links,comet,bud,sunburst,dropper,twinkle,eyestone,sunsash,blossomStar} from "./mineralBrushes.mjs";
export default {
  "hortus-aeternus":[
    ()=>{for(let j=0;j<4;j++){const x=12+8*j;blade(24,35,x-24,-20,fern,5);bloom(x,22-(j%2)*5,butter,j%2?4:3)}
      oval(24,32,11,5,brass[4]);for(let j=0;j<18;j++)dot(13+j*7%23,31-j%5,brass);blink(14,8);spark(35,28)},
    ()=>{blade(8,37,29,-32,jade,12);l(fern[5],8,40,24,23,34,9);for(let i=0;i<3;i++){const x=15+5*i,y=31-6*i;
      l(fern[6],x-3,y-11,x,y,x+11,y+1)}puff(26,30,5,5,sky);blink(12,15);twinkle(35,10,jade)},
    ()=>{pair(24,()=>{blade(24,39,-15,-15,fern,7);blade(24,38,-19,-5,jade,4)});bud(24,21,ruby);
      l(pink[5],19,16,22,12,28,8);dot(23,36);spark(33,14);blink(10,22)},
    ()=>{pair(24,()=>{blade(24,38,-18,-12,jade,5);oval(17,19,10,10,pink[2]);oval(17,18,9,9,pink[4]);bloom(12,15,linen,4)});
      poly(ruby[3],10,24,24,39,38,24);poly(pink[4],13,22,24,34,35,22);
      heart(24,24,brass);bloom(36,25,pink,4);twinkle(32,12)},
    ()=>{for(let j=0;j<5;j++){let dx=(j-2)*4;l(wood[2],23,19,23+dx,28,20+dx*2,34,21+dx*2,41);l(brass[4],22,19,22+dx,27,19+dx*2,34,20+dx*2,41)}
      sprig(23,14);blade(24,22,-15,-11,jade,4);blade(24,22,15,-9,fern,4);bloom(23,16,ruby,6);spark(30,28)},
    ()=>{plum(24,27,ruby,14);poly(ruby[2],17,16,15,6,22,11,24,5,28,12,33,7,30,15);
      oval(28,28,10,10,peach[6]);for(let i=0;i<7;i++)puff(23+i%3*5,23+floor(i/3)*5,2,3,i%2?ruby:pink);glint(13,22);blink(36,14)}
  ],
  "echo-primordii":[
    ()=>{for(let i=0;i<6;i++){const x=7+6*i;const r=4+round(12*abs(sin(i*3.9)));
      button(x,24-r,4,2*r,i%2?jade:mint,2);bar(x+1,24-r,1,mint[6],r)}
      bar(6,24,36,mint[5]);blink(10,12);spark(32,13)},
    ()=>{pair(24,()=>{button(11,6,6,21,silver,1);arc(24,21,10,10,silver[4],.25,.51,5);l(white,13,7,13,22);button(9,5,10,6,mint)});
      rod(24,29,24,40,silver);facet(24,28,5,7,jade);blink(7,16);spark(28,16)},
    ()=>{for(let n=0;n<3;n++){
       arc(16+n*7,24,12,16,[lake,sky,mint][n][1],0,1,4);
       arc(16+n*7,24,11,15,[lake,sky,mint][n][4],0,1,2);
       arc(16+n*7,24,10,14,white,.53,.81)}
       dot(18,34);dot(30,16);spark(12,10)},
    ()=>{layer(()=>{puff(14,34,8,6,brass);puff(34,29,8,6,brass);bar(18,12,5,brass[3],22);});
      bar(18,12,5,brass[5],21);bar(38,6,4,brass[4],22);
      poly(brass[3],18,9,41,4,41,12,18,18);l(white,19,10,40,5);l(lemon,21,15,38,11);
      blink(11,19);star(31,27,4,mint[6],4);spark(16,33)},
    ()=>{arc(22,26,13,12,brass[1],0,1,7);arc(22,26,12,11,brass[4],0,1,4);arc(22,26,11,10,butter[6],.04,.38);
      poly(brass[3],18,26,34,15,34,6,42,21,33,20,24,31);l(white,19,26,36,12);roundel(37,13,5,10,brass,oak[2]);
      rod(7,15,20,23,brass);spark(12,31)},
    ()=>{for(let i=0;i<5;i++){const x=12+6*i;bar(x,12+abs(i-2),1,lemon,21);knob(x,32-abs(2-i),jade)}
      pair(24,()=>{arc(24,24,17,18,brass[3],.2,.61,3);arc(24,23,15,18,brass[6],.2,.61);knob(10,9,brass)});
      l(brass[4],10,11,24,16,38,11);l(bone,10,12,24,17,38,12);spark(23,16)}
  ],
  "speculum-mundi":[
    ()=>{for(let j=0;j<3;j++){let x=6+j*5;poly(silver[4],x,12,x+23,6,x+25,35,x+2,40);l(white,x,12,x+23,6);l(lake[2],x+2,39,x,12)}
      poly(snow[6],17,30,31,10,37,9,21,32);glint(29,25);spark(36,10)},
    ()=>{for(let i=0;i<3;i++){const x=14+i*10;roundel(x,24,10,15+i*2,silver,sky[4]);l(snow[6],x-7,29,x+5,12);l(sky[6],x-2,31,x+6,20);dot(x,39)}
      blink(27,17);spark(18,11)},
    ()=>{star(24,24,20,lake[2],6,0,.55);star(24,24,18,sky[5],6,0,.5);star(25,24,11,iris[2],6,.24,.44);
      poly(iris[4],25,7,38,16,39,29,24,41);l(white,24,8,24,40);star(24,24,5,snow[6]);spark(14,19)},
    ()=>{roundel(24,24,17,18,brass,iris[1]);ovalDots(24,24,15,16,12,(x,y)=>dot(x,y,silver));
      eyestone(iris,sky);star(25,24,5,white,4);spark(36,15)},
    ()=>{poly(sky[3],6,24,18,7,35,9,42,20,40,38,20,42,8,38);poly(snow[5],6,24,18,7,35,9,14,30);
      coil(25,22,15,snow,iris,2.6,.06);arc(17,33,8,6,lake[2],0,1,4);oval(17,33,5,4,sky[1]);glint(9,18);spark(31,12)},
    ()=>{pair(24,()=>{rod(12,29,18,40,brass);roundel(14,19,10,14,silver,sky[4]);l(white,8,23,17,11);l(mint[6],10,27,21,17)});
      ribbon(24,32,iris,0);spark(30,9)}
  ],
  "nova-imperia":[
    ()=>{for(let i=0;i<5;i++){const m=[tea,brass,butter,linen,grape][i];l(m[3],4+i,36-i*2,38-i*2,7+i);l(m[5],4+i,37-i*2,39-i*2,8+i)}
      star(25,21,16,brass[4],4,0,.26);star(25,21,13,white,4,0);spark(12,11);blink(37,32)},
    ()=>{pair(24,()=>{poly(iris[2],9,40,16,23,24,30,18,43,16,38);wing(18,20,linen)});
      roundel(24,21,14,15,brass,iris[1]);coil(24,21,10,grape,iris);star(24,21,7,butter);blink(36,12)},
    ()=>{for(let i=0;i<2;i++)arc(24,24,18-i*4,18-i*4,brass[i+3],-.06,.86,2);
      facet(24,24,10,17,pink);facet(24,24,6,12,butter);spark(22,18);twinkle(12,35);blink(35,10)},
    ()=>{oval(24,35,15,6,brass[3]);for(let i=0;i<3;i++){const x=11+i*13,y=26-8*(i%2);rod(x,y,x,35,brass);
      flame(x,y,i===1?butter:tea);diamond(x,29,3,5,ruby[3])}
      arc(24,29,16,6,brass[6],0,.5,3);spark(20,20);blink(34,10)},
    ()=>{pair(24,()=>{arc(24,22,16,17,brass[4],.24,.67,2);
      for(let i=0;i<5;i++){const a=.29+i*.082;let x=24+16*cos(a*PI*2),y=22+17*sin(a*PI*2);
        blade(x,y,i<2?-9:-4,i<2?-5:-9,i%2?snow:brass,3);blade(x,y,6,-8,silver,2)}
      });ribbon(24,36,brass,0);star(24,16,6,linen[6])},
    ()=>{star(24,24,18,ruby[1],8,.0625,.66);roundel(24,24,15,15,brass,ruby[1]);pair(24,()=>{facet(18,20,6,8,ruby);blade(24,38,-12,-17,ruby,6)});
      poly(pink[4],14,22,24,20,34,22,24,36);heart(24,24,ruby);arc(24,24,19,18,brass[6],.17,.61);glint(17,16)}
  ],
  "ultima-fenestra":[
    ()=>{button(7,5,32,38,iris);bar(11,8,24,lake[0],30);bar(12,19,20,snow[4],1);bar(20,9,1,snow[5],29);
      for(let i=0;i<6;i++){arc(26,23,15-i,8+i,silver[i],.09,.61);p(i*4+13,12+i%3,white)}spark(35,33)},
    ()=>{roundel(24,23,19,14,iris,sky[4]);oval(23,20,7,6,lemon);arc(24,26,15,7,grape[3],.5,1,4);bar(10,22,28,peach[4],3);bar(13,26,21,iris[1],4);bar(15,25,18,white);glint(12,13)},
    ()=>{shard(15,29,10,grape,iris);poly(silver[3],14,12,42,5,28,37,26,20);
      poly(snow[6],15,12,41,6,25,16);poly(iris[4],26,16,41,6,29,32);diamond(34,35,3,6,sky[5]);twinkle(10,12)},
    ()=>{button(9,5,30,37,grape);bar(12,9,24,pink[3],29);oval(24,25,9,9,lemon);bar(12,25,24,iris[1],12);
      for(let i=0;i<4;i++)bar(15+i*2,25+i*3,17-i*4,tea[5]);
      l(brass[5],14,7,14,34,34,34,34,7);spark(33,14)},
    ()=>{button(4,11,40,25,coalM);bar(8,16,32,iris[4],15);oval(18,24,6,6,tea[5]);bar(7,23,34,sky[2],8);bar(9,23,29,brass[5],2);bar(25,15,3,black,18);
      for(let i=0;i<7;i++)for(const y of [13,32])bar(7+5*i,y,3,snow[5],2);blink(34,21)},
    ()=>{roundel(24,24,18,18,silver,iris[1]);ovalDots(24,24,19,19,8,(x,y)=>diamond(x,y,2,2,brass[4]));
      for(let j=0;j<10;j++){let a=j*PI/5;poly([grape,pink,tea,iris,sky][j%5][4],24,24,24+14*cos(a),24+14*sin(a),24+15*cos(a+.46),24+15*sin(a+.46))}
      roundel(24,24,9,9,brass,tea[4]);bar(15,25,19,ruby[2],3);bar(17,29,15,pink[5]);spark(33,10)}
  ],
  "atrium-omnium":[
    ()=>{for(let j=0;j<2;j++){let x=6+12*j,y=12-j*4;poly(silver[3],x,y,x+18,y+4,x+18,y+26,x,y+23);poly(linen[5],x,y,x+14,y+4,x+12,y+23,x,y+19);l(brass[3],x+4,y+3,x+4,y+19)}
      l(silver[1],13,28,25,21,29,24,32,18);bloom(27,31,jade,4)},
    ()=>{for(let i=0;i<7;i++){const a=i*PI*2/7;blade(24,24,18*sin(a),18*cos(a),[fern,mint,sky,iris,grape,tea,brass][i],5)}
      l(white,24,23,32,35);roundel(24,24,6,6,brass,fern[2]);star(24,24,4,lemon)},
    ()=>{button(15,8,17,32,wood);button(11,6,25,6,brass);button(10,36,26,6,brass);
      for(let i=0;i<9;i++){l(brass[4+i%3],13,13+i*2,34,19+i*2);l(brass[3],13,14+i*2,34,20+i*2)}
      l(brass[5],32,20,40,30,40,37,35,43,26,44);spark(23,20)},
    ()=>{arc(24,9,7,5,brass[4],0,1,3);tear(24,29,mint,13);moon(25,29,8,snow,.35);diamond(27,26,3,5,brass[5]);spark(21,31);blink(39,24)},
    ()=>{arc(19,22,15,16,brass[1],.59,1.32,7);arc(19,22,14,15,brass[4],.59,1.32,4);arc(19,22,14,15,brass[6],.61,1.09);
      coil(14,12,7,brass,wood);coil(15,34,6,brass,wood);facet(33,23,5,9,jade);spark(27,10)},
    ()=>{pair(24,()=>{arc(16,19,8,10,mint[4],.5,1,2);arc(16,19,8,10,snow[6],.52,.83);tear(8,22,sky,3);rod(24,23,24,37,brass)});
      roundel(24,34,17,6,brass,sky[4]);roundel(24,23,12,5,brass,jade[4]);star(24,11,7,brass);spark(24,11)}
  ],
};
