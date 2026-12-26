// Each picture occupies 32px. One dark pixel keeps silhouettes readable on both themes.
import {begin,finish,crop,blit,png,p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,stamp,
  ink,white,bone,lemon,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,blade,sprig,plum,diamond,facet,moon,heart,book} from "./ornaments.mjs";
import {write} from "./building.mjs";
const {round}=Math;
function seal(x,y,m=pink){
  knob(x,y,m);
  bar(x-2,y-2,5,m[2],4);bar(x-2,y-2,4,m[4],3);bar(x-1,y-2,2,m[6]);
  pts(white,x-1,y-1,x+1,y-1,x,y);
}
function pages(m=jade){
  pair(15.5,()=>{
    poly(m[2],3,7,11,7,16,11,16,27,10,25,3,26);
    poly(m[4],4,8,11,8,16,11,15,25,12,23,4,24);
    poly(linen[3],5,6,11,6,16,10,16,25,11,22,5,23);
    poly(linen[5],5,6,12,6,15,9,15,23,12,21,5,21);
    poly(white,6,5,10,5,14,7,14,21,11,19,6,19);
    l(linen[1],4,21,4,6,6,5,11,5,15,8);
    for(let j=0;j<3;j++)l(linen[3],7,10+3*j,10,10+3*j,12,11+3*j);
  });
  bar(15,9,1,linen[2],16);bar(21,6,3,pink[3],10);bar(21,6,1,pink[5],11);p(23,16,pink[3]);
}
function pot(x,y,w,m=tea){
  box(x-w+1,y,2*w-1,8,m[1],2);
  box(x-w+2,y,2*w-3,7,m[3],2);bar(x-w+2,y+1,3,m[4],5);
  button(x-w,y-2,w*2+1,5,m,1);
}
function blossom(y=16){
  bar(15,y-6,2,fern[3],8);
  blade(15,y-1,-11,-6,fern,4);blade(16,y-3,10,-10,fern,5);
}
function apple(x=16,y=18,m=ruby){
  l(oak[1],x,y-3,x-1,y-10,x-4,y-13);
  l(wood[5],x+1,y-6,x,y-10,x-3,y-13);
  blade(x+1,y-9,8,-5,fern,3);
  pair(x,n=>{
    oval(x-4,y,7,8,m[1]);oval(x-4,y-1,7,7,m[2]);oval(x-4,y-2,6,6,m[3]);
    if(!n){oval(x-5,y-3,5,5,m[4]);glint(x-9,y-6);p(x-8,y-2,pink[6])}
    l(m[5],x-6,y-7,x-3,y-7,x-1,y-6);
  });
  oval(x,y+1,4,5,m[3]);l(m[1],x-3,y-7,x,y-6,x+3,y-7);
}
function glove(){
  // The palm and thumb overlap the cuff. Count the four fingers from left to right.
  box(12,22,11,6,mint[2],1);bar(13,24,9,mint[4],2);
  box(10,12,16,12,linen[3],4);bar(11,13,13,snow[5],9);
  for(const [x,y] of [[10,8],[14,5],[18,6],[22,9]]){
    box(x,y,5,10,linen[1],1);box(x+1,y,3,10,white,1);bar(x+1,y+9,3,white,3)
  }
  poly(linen[3],15,20,11,14,7,12,5,14,6,16,12,23,21,23,22,20);
  poly(white,6,14,7,13,12,16,15,18,21,16,22,20,19,22,13,22);
  l(linen[3],12,16,15,17,16,19);
}
function peak(x,y,r,m=lake){
  poly(m[1],x-r,y,x+1,y-1.6*r,x+r,y);
  poly(m[3],x-r,y,x,y-1.6*r,x+2,y);
  poly(snow[3],x-r*.6,y-r*.74,x+1,y-r*1.68,x+r*.56,y-r*.68,x+2,y-r*.86,x,y-r*.56,x-2,y-r*.83);
  poly(white,x-r*.6,y-r*.74,x+1,y-r*1.68,x,y-r*.64,x-2,y-r*.83);
}
const artwork={
  studio(){
    button(7,4,18,17,pink,4);
    box(9,6,14,11,pink[2],3);box(10,7,12,9,pink[4],2);
    layer(()=>{diamond(16,13,6,5,linen[6]);star(16,13,3,brass)});
    button(6,17,20,8,wood,2);button(8,16,16,6,pink);
    pair(16,()=>{bar(7,23,3,wood[1],5);p(7,27,brass[5]);button(4,13,6,11,pink);bar(5,15,4,pink[5],2)});
  },
  book(){pages();},
  box(){
    button(5,10,22,17,iris,2);bar(7,15,18,iris[1],7);bar(8,16,16,iris[3],6);
    button(4,6,24,9,iris,3);
    pair(16,()=>{bar(8,8,3,brass[3],17);bar(8,7,2,brass[5],17);p(8,8,white);dot(9,23)});
    bar(5,13,22,brass[3],2);bar(5,13,22,butter[6]);
    roundel(16,16,6,6,brass,iris[1]);moon(16,16,4,butter,.26);spark(25,5);
  },
  fusion(){
    puff(15,18,11,9,iris);box(8,24,4,4,iris[1]);box(20,24,4,4,iris[1]);
    roundel(15,12,12,4,silver,jade[5]);bar(9,12,9,jade[3]);heart(15,20,brass);
    layer(()=>{poly(wood[3],18,12,24,3,27,5,21,13);l(brass[6],19,12,25,4)});
    for(const [x,y] of [[13,5],[7,10],[17,9]])knob(x,y,jade);
    blink(6,5);spark(26,19);
  },
  journal(){
    button(6,5,20,22,tea);box(8,4,17,20,tea[1]);box(8,4,15,19,tea[4]);bar(8,25,15,bone);
    bar(10,5,2,tea[2],18);bar(22,5,1,tea[5],18);button(13,7,9,6,linen);bar(15,9,5,tea[2]);
    for(let i=0;i<3;i++){bar(5,9+i*5,5,ink,3);bar(5,9+i*5,4,brass[5])}
    layer(()=>{bar(17,21,3,fern[3],7);roundel(21,19,6,6,brass,lake[3]);facet(21,19,2,4,snow)});
  },
  drawer(){
    button(4,8,24,19,wood);button(3,6,26,5,wood);button(6,17,20,8,wood);knob(16,21);
    layer(()=>{bar(8,8,16,bone,6);bar(11,4,10,linen[2],9);bar(12,5,8,snow[5],7);bar(12,6,8,sky[4],5);p(18,7,lemon);l(jade[2],12,10,15,8,17,10,19,10)});
    button(4,11,24,7,wood);seal(16,14)
  },
  stars(){
    l(silver[3],6,14,17,3,24,9);arc(15,15,10,10,brass[4],.12,.87,2);
    layer(()=>{poly(wood[1],6,24,8,27,25,10,22,7);l(wood[5],7,24,23,8)});
    layer(()=>{poly(silver[2],12,5,15,3,27,15,23,19,11,7);poly(silver[5],12,6,15,3,25,14,22,16);l(white,15,4,24,13);l(silver[3],18,12,22,8);l(iris[2],15,10,19,6);l(iris[3],16,11,20,7)});
    sparkle(21,22,brass,5);spark(5,10)
  },
  map(){
    poly(linen[3],3,8,11,5,20,9,28,6,28,23,20,26,11,23,3,26);
    poly(linen[6],3,8,11,5,11,22,3,25);poly(linen[5],20,9,28,6,28,22,20,25);
    poly(fern[4],4,9,11,6,17,10,13,16,9,14,6,16,4,16);
    poly(jade[3],19,21,23,16,27,14,27,20,20,24);
    l(sky[4],7,7,10,11,10,13,16,19,16,24);l(bone,11,5,11,22);l(linen[1],19,9,19,24);
    pts(ruby[2],7,21,8,18,11,17,14,16,17,17,19,16,22,14);
    layer(()=>{puff(22,9,5,5,ruby);poly(ruby[3],18,11,22,16,26,11);oval(22,9,2,2,bone)});
  },
  mail(){
    poly(linen[2],4,11,16,4,27,11,27,24,4,24);
    layer(()=>{button(7,5,18,17,linen,1);bar(8,6,16,white,12);for(let i=0;i<2;i++)bar(11,9+3*i,11-i*3,linen[3])});
    poly(brass[5],4,11,16,18,27,11,27,25,4,25);
    pair(15.5,()=>{l(wood[2],4,11,15,18,4,24);l(bone,4,12,14,18);l(linen[6],5,24,15,18)});
    layer(()=>heart(16,18,ruby));spark(25,6)
  },
  log(){pages(wood);layer(()=>{l(jade[1],16,23,18,15,27,5);poly(jade[2],16,20,17,13,22,7,28,4,27,11,24,13,26,13,22,17,18,18);l(jade[4],18,15,22,9,27,6);l(bone,16,22,21,14,27,6)})},
  bag(){
    arc(16,7,4,4,wood[4],.5,1,2);button(4,15,24,11,tea);button(6,6,20,22,wood,4);
    button(6,6,20,12,tea,4);l(tea[6],9,12,13,14,19,14,23,12);
    button(9,18,14,8,tea);pair(16,()=>{bar(10,7,3,wood[1],12);bar(11,7,1,wood[5],11);dot(11,16);p(10,15,white)});
    layer(()=>star(16,11,4,butter[6]),wood[2]);bar(11,22,10,brass[6]);
  },
  share(){
    button(5,7,6,4,pink);button(13,5,10,7,linen);button(3,9,26,17,sky,3);
    bar(4,12,24,snow[4],10);bar(4,12,24,white,3);
    button(6,12,3,3,tea,0);roundel(17,18,8,7,snow,ink);puff(17,18,5,5,lake);glint(14,15);
    spark(26,6,lemon,3)
  },
  help(){
    puff(15,14,12,11,mint);
    poly(mint[1],8,22,6,28,15,24);poly(mint[4],9,21,8,26,15,22);
    layer(()=>{stamp(10,7,"..111111../.11111111./111....111/111....111/......1111/.....1111./....1111../...1111.../...111..../...111..../........../...111..../...111..../....1.....",[bone,bone]);},mint[1]);
    spark(26,6)
  },
  expand(){
    for(let i=0;i<2;i++)at(0,i?31:0,()=>pair(15.5,()=>{
      poly(sky[3],4,4,13,4,10,7,14,11,11,14,7,10,4,13);
      poly(snow[6],4,4,12,4,8,7,13,11,11,12,7,8,4,11);
      bar(4,4,7,sky[5])
    }),false,!!i)
  },
  walk(){
    button(8,10,10,7,grape);
    layer(()=>{button(4,13,12,6,iris);button(4,6,9,9,iris);bar(4,6,8,iris[6],2);bar(6,10,6,iris[2])});
    layer(()=>{button(7,18,21,9,tea);box(7,10,12,14,tea[2],2);bar(8,12,9,tea[3],10);bar(9,14,2,tea[5],7);
      button(6,9,14,5,linen,1);box(18,17,8,6,tea[4]);bar(8,24,19,brass[5]);for(let i=0;i<3;i++)l(white,14+i,15+2*i,19+i,14+2*i)});
    blink(23,9);blink(26,14)
  },
  greet(){glove();l(lemon,5,9,3,6);l(bone,7,6,5,4);bar(27,15,2,lemon);l(lemon,27,12,29,10)},
  care(){
    blossom(19);pot(16,19,9,tea);heart(16,20,pink);blink(7,6);spark(26,14)
  },
  bond(){
    pair(15.5,()=>{oval(10,13,7,7,pink[2]);oval(10,12,7,6,pink[3]);oval(10,11,6,5,pink[4])});
    poly(pink[2],3,15,15,27,28,15);poly(pink[3],4,15,15,25,27,15);poly(pink[4],6,13,15,22,25,13);
    glint(6,8);p(6,12,white);star(22,19,5,brass,4,0);spark(22,19);
  },
  levels(){
    [mint,sky,iris].forEach((m,i)=>button(4+8*i,20-5*i,7,7+5*i,m,1));
    l(ink,4,14,10,8,13,10,21,3);l(bone,4,15,10,9,13,11,21,4);
    poly(brass[5],16,3,22,3,21,8);blink(26,6);
  },
  feed(){
    plum(11,15,ruby,6);blade(17,14,4,-9,fern);blade(20,14,6,-6,jade);oval(20,16,5,4,tea[4]);
    layer(()=>{poly(mint[2],3,16,7,23,12,26,19,26,24,23,28,16);poly(mint[4],4,16,8,23,14,24,21,23,26,16);bar(4,16,24,white,2);dot(15,21);l(mint[6],8,19,10,22)})
  },
  batch(){
    arc(16,15,9,10,wood[2],.5,1,3);arc(16,15,8,9,wood[5],.5,1);
    puff(10,13,5,5,ruby);puff(17,13,5,4,iris);puff(23,15,4,5,tea);
    blade(14,13,-3,-8,fern);blade(19,13,7,-7,fern);
    layer(()=>{button(6,15,20,11,wood);for(let i=9;i<25;i+=4)bar(i,17,2,brass[2],8);
      button(4,14,24,5,brass,1);bar(7,21,18,brass[5]);seal(16,18)});
  },
  pet(){
    at(-2,1,glove);
    layer(()=>heart(23,8,pink));blink(7,6);blink(27,19)
  },
  water(){
    arc(23,15,5,6,jade[4],.59,1.34,2);arc(16,13,6,7,mint[4],.44,.96,2);
    poly(mint[3],4,11,14,18,13,23,4,13);l(mint[6],5,12,13,18);
    l(sky[6],3,13,6,10);l(silver[3],3,12,6,9);
    button(10,11,14,15,mint);button(10,10,14,4,mint,1);bloom(17,19,linen,3);
    diamond(5,20,2,3,sky[5]);p(4,20,white);p(7,24,sky[6])
  },
  coin(){
    roundel(16,16,11,12,brass,brass[4]);arc(16,16,8,9,brass[2]);arc(16,16,8,9,brass[6],0,.43);
    star(16,16,7,brass[2]);star(15,15,6,brass[6]);glint(8,7);spark(25,8)
  },
  berry(){
    puff(16,16,10,9,ruby);poly(ruby[2],6,16,11,24,16,28,20,25,26,16);
    poly(ruby[3],6,16,11,22,16,26,20,23,25,16);oval(12,15,5,5,ruby[4]);
    for(const [i,j] of [[9,16],[13,14],[18,14],[23,15],[20,19],[15,18],[12,21],[17,23]]){
      bar(i,j,1,ruby[1],2);p(i-1,j,butter[6])
    }
    blade(16,9,-10,-4,fern);blade(16,9,-7,2,fern,2);blade(16,9,9,-5,fern);blade(16,9,6,1,fern,2);blade(16,9,1,-6,jade,2);
    glint(7,12)
  },
  chocolate(){
    for(const [x,y] of [[13,3],[21,7],[8,10],[16,14],[6,16],[12,18]]){
      poly(chocolate[1],x,y,x+7,y+4,x+3,y+10,x-4,y+6);poly(chocolate[3],x,y+1,x+5,y+4,x+2,y+8,x-3,y+6);
      l(chocolate[5],x-3,y+6,x,y+1,x+5,y+4);
      p(x+1,y+3,chocolate[4]);
    }
    layer(()=>{
      poly(snow[4],7,12,13,17,22,21,15,28,3,21);poly(ruby[2],5,15,19,22,15,28,3,21);
      l(ruby[4],5,16,18,23);l(white,8,13,10,16,14,17,17,20,20,20);
      star(11,21,3,butter)
    })
  },
  carrot(){
    blade(21,10,2,-7,fern);blade(20,10,7,-6,jade);blade(20,12,8,-1,fern);
    puff(17,15,7,7,tea);
    poly(tea[3],11,10,3,28,10,26,22,21);poly(tea[4],12,10,4,27,14,21,20,12);
    l(tea[6],7,22,11,13,15,10);l(tea[1],10,14,13,16);l(tea[1],18,18,21,20);l(tea[2],7,20,10,21);
    blink(13,12)
  },
  apple(){apple()},
  day(){
    ovalDots(16,16,11,11,8,(x,y)=>diamond(x,y,2,2,brass[5]));
    roundel(16,16,8,8,brass,butter[4]);oval(15,15,5,5,butter[5]);glint(11,11);p(11,15,bone)
  },
  dusk(){
    puff(16,18,10,11,tea);oval(16,17,8,8,tea[5]);
    bar(4,17,23,pink[4],2);bar(2,20,27,grape[3],2);bar(7,23,19,iris[4],2);bar(13,26,6,iris[3]);
    bar(12,17,7,bone);bar(14,20,7,lemon);bar(12,23,5,pink[5]);spark(6,7)
  },
  night(){moon(15,16,12,brass,.12);spark(21,11,lemon,4);blink(26,16);blink(17,18);blink(26,6)},
  house(){
    button(6,13,20,14,linen);bar(21,6,5,wood[1],8);bar(21,6,5,wood[3],5);
    poly(pink[1],2,14,15,3,17,3,29,14,29,16,3,16);
    poly(pink[3],3,14,16,3,28,14,20,14,16,10,12,14);
    l(pink[6],4,13,16,3,22,8);bar(7,16,18,wood[2],2);box(12,17,8,10,wood[1],3);
    box(13,18,6,9,wood[3],2);p(17,23,lemon);heart(16,12,pink);
    for(const x of [7,22]){button(x,20,4,5,mint,1);bloom(x+1,25,ruby,2)}
  },
  wall(){
    button(4,8,24,19,wood);l(brass[4],9,8,16,3,23,8);dot(16,4);bar(7,11,18,bone,13);bar(8,12,16,sky[4],11);oval(19,14,2,2,lemon);
    poly(jade[2],8,21,14,15,19,20,23,17,23,22,8,22);poly(fern[4],8,22,15,18,23,22)
  },
  desk(){
    button(4,20,24,6,wood,1);pair(16,()=>{bar(7,24,3,wood[1],4);bar(7,24,1,wood[5],4)});
    button(7,16,8,5,brass);bar(10,10,2,wood[1],7);
    poly(ruby[2],4,12,8,4,14,4,18,12);poly(pink[4],6,11,9,4,13,4,15,11);bar(5,11,12,butter[6],2);
    book(16,16,10,5,jade);book(17,12,8,4,iris);
  },
  rug(){
    diamond(16,15,13,9,grape[1]);diamond(16,15,13,8,grape[3]);diamond(16,15,11,7,peach[5]);diamond(16,15,9,6,grape[2]);diamond(16,15,6,4,pink[4]);
    for(let i=0;i<6;i++)pair(16,()=>l(brass[5],5+i*2,17+i*1.4,4+i*2,19+i*1.4));
    star(16,15,3,linen[6],4)
  },
  floor(){
    button(5,5,22,21,wood);button(4,5,24,4,brass,1);
    for(let i=0;i<2;i++){button(7,9+i*8,18,8,wood);bar(13,12+i*8,6,wood[0],2);bar(14,12+i*8,4,lemon)}
    pair(16,()=>bar(7,25,3,wood[2],3))
  },
  weapon(){
    poly(lake[3],8,18,21,5,28,3,26,10,13,23);poly(white,8,18,21,5,28,3,11,20);
    l(sky[5],13,21,26,7);l(white,12,19,26,5);
    layer(()=>{poly(wood[2],4,25,12,17,15,20,7,28);l(ruby[4],5,26,12,19);button(3,23,6,5,brass);l(wood[1],5,14,18,27);l(brass[5],5,13,19,27);knob(6,14);knob(18,26);facet(12,20,3,4,jade)});
    blink(11,8)
  },
  trinket(){
    arc(16,8,9,8,brass[4],-.09,.6,2);arc(16,8,9,8,brass[6],-.09,.6);
    diamond(16,18,9,10,brass[4]);facet(16,18,7,9,iris);spark(15,17);knob(16,8);blink(27,19)
  },
  finish(){
    button(5,5,18,22,jade);bar(5,7,17,mint[4],16);bar(7,7,2,mint[5],16);
    for(const x of [8,16])for(const y of [10,19])bloom(x,y,pink,3);
    layer(()=>{button(19,6,9,21,linen);oval(23,7,4,2,bone);p(23,7,wood[2]);bar(21,11,3,linen[6],14)});
  },
  build(){
    button(5,5,21,23,lake);bar(6,6,17,sky[3],18);l(sky[6],8,14,15,8,21,14,20,14,20,20,10,20,10,14,8,14);
    bar(13,15,4,sky[6],5);bar(6,24,19,white,2);
    layer(()=>{poly(tea[4],13,23,15,17,25,6,28,9,18,20);l(lemon,16,18,26,7);poly(bone,14,22,15,17,18,20);l(ink,13,23,15,21);l(ruby[2],24,8,27,11)})
  },
  sprout(){oval(16,24,11,3,oak[3]);bar(11,23,6,wood[5]);blossom(22);bar(15,21,2,fern[3],4);blink(7,8);spark(24,20)},
  city(){
    l(brass[3],16,3,16,10);
    for(const [x,y,m] of [[11,7,iris],[4,15,lake],[18,11,sky]]){
      button(x,y,10,27-y,m,1);bar(x+6,y+1,3,m[2],25-y);
      for(let j=y+2;j<25;j+=4){bar(x+2,j,2,lemon,2);bar(x+6,j,2,j%3?m[5]:bone,2)}
    }
    spark(24,5)
  },
  rain(){
    l(brass[6],16,5,16,25,14,27,11,25,11,23);l(brass[3],17,4,17,25,14,28,10,25,10,23);
    poly(sky[3],3,16,5,11,10,7,16,6,22,7,26,11,29,16);
    pair(16,()=>{l(sky[5],4,15,7,10,12,7,16,6);oval(7,15,4,1,sky[5])});
    poly(mint[4],10,15,12,10,16,6,20,10,22,15);oval(16,15,6,1,jade[5]);knob(16,6,brass);
    for(const x of [6,23,27])diamond(x,19+x%3*2,1,2,sky[5])
  },
  river(){
    moon(17,12,9,butter,.3);blink(24,8);
    for(let i=0;i<3;i++) {
      for(let j=0;j<3;j++)at(3+j*8,16+i*4,()=>{poly([mint,sky,lake][i][3],0,2,4,0,8,2,8,5,0,5);l([mint,sky,lake][i][5],0,2,4,0,8,2)});
      bar(11+i,18+i*4,9-2*i,butter[5]);
    }
  },
  library(){
    book(4,19,23,8,tea);book(7,12,21,7,mint);book(4,5,20,7,ruby);bar(17,9,4,pink[4],9);l(brass[4],18,9,18,16);
    l(wood[2],7,22,22,22);blink(26,6)
  },
  hill(){
    oval(20,9,5,5,butter[5]);peak(19,24,10,iris);peak(11,24,9,mint);
    for(let x=4;x<26;x+=4)poly(jade[1],x-2,26,x,22-x%3,x+2,26);
    blink(5,6)
  },
  orbit(){
    puff(16,16,10,10,iris);l(iris[6],11,10,15,10,18,9);
    arc(16,15,10,7,grape[5],.01,.28,2);
    for(let n=0;n<15;n++){const x=n-7;bar(3+n*1.8,21-x*.95-6,2,brass[3],3);bar(3+n*1.8,20-x*.95-6,2,brass[6])}
    l(bone,3,21,4,17,6,16);l(brass[5],28,8,25,8);spark(24,24);blink(7,5)
  },
  cup(){
    pair(16,()=>arc(9,12,6,5,brass[4],.15,.8,2));button(14,13,5,12,brass);
    puff(16,12,8,7,brass);button(6,4,21,5,brass);star(16,12,5,brass[6]);button(8,23,17,5,wood,1);
    button(11,21,11,4,brass,1);bar(13,24,7,bone,2);spark(24,6)
  },
  ribbon(){
    pair(16,()=>{
      poly(ruby[1],13,15,17,16,13,28,9,25,5,25);
      poly(pink[4],14,16,16,16,12,26,10,23,7,24);
      poly(pink[5],14,15,16,16,7,15,6,9,10,8);
      poly(ruby[1],16,14,8,5,4,6,3,14,5,19,9,19,16,17);
      poly(pink[4],15,14,8,6,5,7,4,14,6,17,10,17,16,16);
      poly(pink[5],11,11,7,7,6,8,5,12);
      poly(ruby[3],14,14,8,12,6,14,7,16,14,16);
      l(pink[6],6,9,8,8,10,10)
    });
    puff(16,15,4,4,ruby);dot(16,15,brass);blink(23,6)
  },
  bookmark(){
    poly(grape[1],9,4,23,4,23,28,16,23,9,28);
    poly(grape[4],10,5,22,5,22,25,16,21,10,25);
    bar(12,5,1,grape[6],17);bar(20,5,1,grape[2],17);
    button(7,4,19,5,brass);star(16,14,7,brass[2]);star(16,14,6,brass[5]);
    spark(16,13);blink(24,20)
  },
  gift(){
    ribbon(16,8,ruby);
    button(5,13,22,14,grape);button(3,10,26,6,pink);bar(13,12,6,ruby[2],15);
    bar(14,11,4,brass[4],15);bar(14,11,2,brass[6],14);spark(8,19);blink(21,8)
  },
  stopwatch(){
    button(13,5,6,5,oak);button(11,3,10,4,brass);dot(25,9,ruby);
    roundel(16,18,11,10,ruby,snow[5]);arc(16,18,8,8,pink[3],.5,1);
    ovalDots(16,18,7,7,4,(x,y)=>p(x,y,ink));
    l(ink,16,12,16,18,20,21);puff(16,18,2,2,brass);glint(9,10)
  },
  lock(){
    arc(16,14,7,9,silver[2],.44,1.04,5);arc(16,14,7,9,silver[5],.47,1.02,3);
    button(5,12,22,16,brass);button(7,14,18,11,wood);
    oval(16,18,3,3,ink);bar(15,18,3,ink,6);p(15,17,white);blink(8,13)
  },
  check(){
    roundel(16,16,12,12,jade,jade[3]);arc(16,16,10,10,mint[5],.53,.83);
    for(let i=0;i<4;i++)l(i===3?fern[0]:white,9,14+i,14,19+i,23,10+i);
    blink(23,6)
  },
  badge(){
    pair(16,()=>{poly(sky[2],10,14,16,18,12,29,9,25,5,26);l(sky[5],11,17,7,24)});
    roundel(16,13,10,10,brass,brass[3]);arc(16,13,8,8,brass[5]);star(16,13,7,lemon);star(16,13,4,white);blink(8,9)
  },
  notes(){
    button(5,5,19,23,oak);button(4,4,18,22,linen);
    for(let i=0;i<3;i++){bar(8,10+i*4,10,wood[2]);knob(7+i*5,5,silver)}
    poly(tea[4],14,23,25,9,28,11,16,25,12,27);l(ink,14,23,12,27,16,25);
    l(tea[6],16,22,26,10);l(ink,24,11,27,14);blink(21,23)
  }
};

const names=Object.keys(artwork), size=32,cols=8;
const pictures=names.map(key=>{
  begin(size,size,0,true);layer(artwork[key]);
  const bounds=crop();
  if(bounds.count<100||bounds.x===0||bounds.y===0||bounds.x+bounds.width>=32||bounds.y+bounds.height>=32)
    throw Error(key+" "+JSON.stringify(bounds));
  return finish();
});
const rows=Math.ceil(names.length/cols);
begin(cols*size,rows*size,0,true);
pictures.forEach((src,index)=>blit(src,(index%cols)*size,Math.floor(index/cols)*size));
write("assets/orchard-home-items-keys.png",png());
write("orchardKeys.json",JSON.stringify({cols,rows,icons:Object.fromEntries(names.map((key,i)=>[key,i]))},null,2)+"\n");
console.log(names.length+" pictograms",png().length+" bytes");
