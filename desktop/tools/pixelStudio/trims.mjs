import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

// Each recurring furniture design has a different sewn edge, hanging or finial.
// Finish these after the upholstery so the embroidery always sits on top.
export function trim(i){
  switch(i){
    case 349: pair(31.5,()=>{ribbon(9,12,grape,0);ribbon(9,53,grape,0)}); break;
    case 117: // the curled-up cat has dragged a ball of yarn over the edge
      l(silver[2],27,44,21,53,15,55,8,52,7,46,10,42);
      puff(10,43,7,7,sky); for(let k=-4;k<4;k+=3)l(sky[2],6+k/2,46+k,13+k/2,40+k); break;
    case 163: book(4,43,21,6,oak);book(7,38,17,6,fern);bar(19,40,3,tea[3],6);break;
    case 141: pair(32,()=>{blade(17,43,-15,-3,jade,4);blade(19,42,-9,9,mint,4)});break;
    case 142: pair(32,()=>{l(lake[1],16,39,4,54);facet(6,52,4,6,sky)});break;
    case 130: pair(32,()=>{cloud(14,47,mint,-1)});break;
    case 164: pair(32,()=>{poly(wood[1],11,31,18,30,17,59,12,55,7,57);l(brass[5],12,34,10,53,13,52,16,55,17,34)});break;
    case 165: pair(32,()=>{l(brass[1],32,15,28,7,19,3,12,4);facet(12,5,4,4,brass)});break;
    case 153: moon(27,12,12,snow);sparkle(33,8,butter,3);break;
    case 184: pair(31.5,k=>{vine(6,22,k?9:18,fern,k);bloom(6,24,snow)});break;
    case 187: sprig(34,9);pair(32,()=>{blade(12,31,-8,-12,fern,5);blade(15,32,-12,5,fern,5)});break;
    case 188: pair(32,()=>{blade(23,38,-15,14,fern,5);bloom(14,51,snow,4)});break;
    case 280: vine(8,21,24);plum(7,43,ruby,5);plum(16,48,tea,4);vine(55,19,13);break;
    case 267: // arched cherry headboard
      pair(32,()=>{bar(3,16,4,wood[1],17);bar(4,17,2,wood[5],15);arc(31,19,27,17,wood[1],.48,.75,3);arc(31,19,27,17,wood[5],.5,.75);bloom(5,14,butter);blade(9,13,-8,-8,fern)});break;
    case 293: bar(0,18,5,wood[2],30);bar(0,18,4,wood[4],27);
      pair(32,()=>{bar(2,14,3,wood[3],28);bar(3,16,1,wood[6],23);blade(6,17,-4,-10,fern);plum(5,18,ruby,4)});break;
    case 493: pair(32,()=>{puff(7,26,9,7,mint);arc(7,26,6,4,white,.4,.77);button(-1,24,14,17,snow,5)});break;
    case 693: pair(32,()=>{blade(28,6,-10,-9,mint,4);blade(32,7,-5,-10,pink,4)});blade(32,9,0,-14,snow,4);break;
    case 743: // prisms woven into the valance
      for(let j=0;j<5;j++){let x=10+j*11;facet(x,6,6,j%2?8:5,[iris,mint,sky,mint,iris][j])}
      pair(32,()=>{chain(2,7,16,silver);facet(2,22,4,6,jade)});break;
    case 768: pair(32,()=>{bar(3,0,4,brass[2],38);bar(4,1,2,brass[5],29);star(5,2,7,butter[1]);star(5,1,6,brass[5]);spark(5,0,white,2)});
      arc(32,7,11,8,brass[4],.5,1,2);break;
    case 597: pair(32,()=>{facet(11,40,5,8,mint);l(mint[2],11,32,11,28)});break;
    case 400: pair(31.5,()=>{for(let y=17;y<50;y+=7){puff(4,y,4,4,butter);p(6,y,wood[3])}});break;
    case 703: pair(31.5,()=>{l(jade[1],10,9,5,9,5,51);ribbon(6,16,pink,0);facet(5,53,4,8,butter)});break;
    case 476: pair(32,()=>{poly(wood[0],9,24,8,5,23,17);poly(tea[3],10,21,9,7,20,17);poly(bone,12,19,11,12,18,17)});break;
    case 726: arc(32,32,25,31,sky[2],0,1,2);arc(32,32,25,31,silver[4]);star(32,2,7,butter);star(33,61,5,butter);break;
    case 359: // side lock and crank, walnut base
      l(wood[1],46,20,55,19,58,22,58,33,54,37,47,37);l(brass[4],46,21,55,20,57,22,57,33,54,36,47,36);
      bean(57,29,chocolate);button(10,53,44,6,oak,2);break;
    case 708: pair(32,()=>{star(6,13,6,brass);spark(6,12,white);facet(6,51,4,7,iris)});break;
    case 709: l(coalM[1],12,10,31,-1,54,11);knob(31,0,silver);button(1,53,63,6,oak);break;
    case 776: pair(32,()=>{facet(13,31,6,16,iris);facet(13,31,4,11,brass)});break;
    case 600: pair(32,()=>{arc(21,47,16,5,sky[2],.06,.47,2);arc(21,47,12,6,sky[4],.03,.5);facet(9,13,3,5,sky)});break;
    case 624: cloud(12,18,snow,-1);cloud(50,45,snow,-3);break;
    case 646: button(2,47,14,9,oak);book(1,43,16,6,fern);book(3,38,13,6,tea);
      at(55,25,()=>{puff(0,0,3,4,brass);l(brass[3],0,0,6,-12);blade(3,-5,-1,-13,snow,3)});break;
    case 789: // summer stall parasol
      l(wood[1],44,16,54,1);poly(iris[2],41,-1,55,-4,63,8);poly(pink[4],42,-1,55,-4,47,2);
      poly(bone,48,3,55,-4,55,5);poly(ruby[4],55,5,55,-4,62,8);knob(55,-4,ruby);break;
    case 753: facet(32,5,5,8,jade);pair(32,()=>{facet(17,10,4,7,iris);chain(7,25,9,silver);facet(7,34,4,6,jade)});break;
    case 827: pair(32,()=>{blade(19,39,-17,4,mint,6);blade(18,41,-5,14,mint,5);bloom(11,46,pink)});break;
    case 775: pair(31.5,()=>{facet(9,32,6,18,sky);star(9,32,8,butter[1]);star(9,31,7,brass[5]);spark(9,30,white)});break;
  }
}
