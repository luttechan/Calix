import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";

// Built-in alcoves. Their crown and toe sit at the same heights even when
// adjacent bays have different furniture or the room is reflected.
export function bay(i){
  const m=[oak,wood,wood,fern,oak,chocolate,wood,grape,oak,lake,mint,chocolate][i],
    n=[peach,ruby,brass,wood,brass,mint,linen,pink,brass,sky,fern,brass][i];
  const shelf=(y,col=m)=>beam(4,y,59,6,col);
  const pot=(x,y,palette,c=peach)=>planter(x,y,palette,fern,c);
  const cupboards=y=>pair(33,k=>{swing(6,y,28,165-y,m);knob(28,y+floor((165-y)/2),brass);
    if([0,3,5].includes(i))diamond(19,y+11,4,6,brass[3])});
  const fruitJar=(x,y,b)=>{
    puff(x,y-7,7,8,b);bar(x-3,y-6,7,linen[6],4);p(x,y-4,b[2]);button(x-6,y-16,13,5,wood,1)
  };
  const jarShelf=y=>{shelf(y);for(let a=0;a<3;a++)fruitJar(17+16*a,y,[iris,ruby,butter][a])};
  const curtain=(x,y,h)=>at(x,y,()=>{
    pair(25,()=>{
      poly(n[1],0,0,15,0,14,25,6,54,11,h,0,h);
      poly(n[3],1,1,13,1,12,22,4,54,8,h-2,1,h-2);
      l(n[5],8,0,6,20,3,54,5,h-1);l(n[4],11,0,11,13,5,43);
      bar(0,54,8,brass[2],4);bar(0,55,8,brass[4]);bloom(6,55,linen,3)
    })
  });
  box(3,13,61,165,m[0],3);box(6,19,55,146,m[1],2);
  for(let x=9;x<55;x+=8){
    bar(x,20,7,m[2],143);bar(x+1,20,1,m[3],139);
    for(let y=31+x%7;y<149;y+=39){bar(x+4,y,1,m[1],9);bar(x+3,y+2,1,m[1],4)}
  }
  bar(7,20,52,m[1],7);pair(33,()=>{stile(1,15,7,153,m);beam(0,18,10,6,m);beam(0,161,11,7,m)});
  archCap(0,1,67,m,i===7?pink:n);
  switch(i){
    case 0:
      for(let j=0;j<4;j++){
        let y=48+j*25;shelf(y);
        if(j===0){spines(10,y,5,1);pot(46,y,linen,pink)}
        if(j===1){spines(28,y,6,4);book(11,y-6,16,6,ruby);book(11,y-11,14,5,fern)}
        if(j===2){spines(10,y,7,1);knob(51,y-3,brass);puff(51,y-10,7,7,sky);arc(51,y-10,8,6,brass[4],.43,.99)}
        if(j===3){spines(32,y,5,1);tinyCup(17,y-7,peach)}
      }
      cupboards(129);vine(52,37,27,fern);bloom(54,50,peach);vine(9,24,15);break;
    case 1:
      rib(33,46,27,27,.5,1,m,5);chain(33,21,17);lantern(33,49);
      bar(10,91,47,peach[1],30);button(10,89,47,34,peach,5);
      pillow(20,104,linen,pink);pillow(44,109,ruby,peach);bloom(44,109,peach);
      button(7,116,53,15,ruby,4);bar(11,126,45,ruby[2]);stitch(12,125,43,ruby[5],3);
      shelf(130);drawer(6,136,55,29,m,n);ribbon(33,148,peach,0);break;
    case 2:
      rib(33,54,28,33,.5,1,m,6);
      roundel(33,54,18,20,n,sky[2]);moon(39,48,10,butter);spark(25,53);spark(32,64);
      beam(6,75,55,6,m);swing(11,84,45,27,oak);swing(11,115,45,40,oak);
      bar(43,94,9,oak[0],22);bar(44,96,7,n[2],18);puff(47,100,6,6,brass);bar(47,109,1,ink,3);
      beam(15,127,36,5,wood);l(brass[3],14,149,23,140,30,146,38,139,49,150);ribbon(19,29,fern);hanging(15,46);break;
    case 3:
      for(let j=0;j<3;j++){
        const y=58+j*33;
        shelf(y,wood);pot(20,y,[tea,linen,peach][j],[pink,iris,brass][j]);pot(45,y,[chocolate,mint,linen][j],[snow,pink,ruby][j]);
      }
      vine(7,44,53,fern);vine(58,23,56,jade);vine(52,106,30,fern);cupboards(131);break;
    case 4:
      pair(33,()=>{
        swing(6,23,28,109,m);swing(9,31,22,51,m);
        diamond(20,58,6,13,n[1]);diamond(20,58,5,11,n[4]);diamond(20,58,3,8,m[2]);
        l(n[3],13,57,20,40,26,57,20,72,13,57);
        knob(27,89,brass);bar(10,93,2,wood[4],28);bar(28,95,1,wood[1],21);
      });
      shelf(129);drawer(6,134,55,15,m,n);drawer(6,149,55,15,m,n);
      hang(28,89,6,brass,ruby);break;
    case 5:
      shelf(50);shelf(78);shelf(103);shelf(127);
      for(let y of [49,77]){
        roundel(22,y-11,11,11,sky,snow[5]);bloom(22,y-11,pink);tinyCup(45,y-6,snow)
      }
      teaPot(22,95,mint);tinyCup(47,96,sky);spines(10,127,4);tinyCup(44,120,linen);
      pair(33,()=>{stile(8,19,5,110,wood);stile(31,19,3,110,wood);
        l(snow[5],16,73,28,61);l(snow[4],15,70,22,63);knob(28,82,brass)});
      cupboards(133);break;
    case 6:
      jarShelf(52);for(let j=0;j<2;j++){
        let y=83+j*26;shelf(y);
        for(let k=0;k<3;k++){let x=17+16*k;puff(x,y-7,7,7,j?wood:butter);
          if(!j){l(wood[3],x-4,y-7,x+2,y-12);l(wood[2],x,y-5,x+5,y-10)}
          else {arc(x,y-8,6,5,pink[4],.46,1,3);sparkle(x,y-9,butter,2)}}
      }
      for(let j=0;j<6;j++){let a=j%2?pink:linen;bar(6+j*9,19,9,a[4],10);puff(10+j*9,29,5,4,a)}
      drawer(6,117,55,19,m);cupboards(137); for(let a=0;a<3;a++){blade(33,125,6*a-6,-6,brass,1);}
      break;
    case 7:
      bar(7,22,53,iris[2],110);moon(36,54,15,brass);sparkle(43,34);sparkle(27,75);spark(34,84);
      curtain(8,22,98);pair(33,()=>{rib(20,20,14,16,0,.5,peach,6);bloom(19,35,ruby)});
      pillow(21,109,linen,peach);pillow(39,111,pink,peach);
      button(6,117,55,18,peach,5);arc(33,119,20,10,linen[6],0,.5,2);
      shelf(133);drawer(6,139,55,26,m,n);break;
    case 8:
      for(let j=0;j<8;j++)
        for(let k=0;k<4;k++){const x=7+k*14-j%2*6;plank(max(7,x),19+j*8,min(15,x+16-max(x,7),60-x),8,oak,j+k)}
      dial(33,49,18,wood);vine(7,19,21);shelf(82);shelf(87);pair(33,()=>{stile(6,90,10,70,wood);beam(5,149,13,12,wood)});
      box(16,96,35,66,coalM[0],8);rib(33,114,22,22,.5,1,wood,6);
      oval(33,144,16,16,ruby[1]);
      for(let [x,y] of [[26,146],[39,144],[34,137]])flame(x,y,tea);
      for(let j=0;j<5;j++)bar(18+j*7,144,3,oak[0],16);
      beam(15,147,37,5,oak);beam(4,159,59,7,wood);
      pot(49,82,tea,peach);break;
    case 9:
      box(8,20,51,114,lake[1]);for(let j=0;j<5;j++)bar(9,22+22*j,49,sky[5-j],22);
      for(let j=0;j<6;j++){
        const x=12+j*8;blade(x,129,5,-15-j%3*7,fern,3);blade(x,129,-4,-21+j%4*4,mint,3)
      }
      fish(37,46,tea);fish(24,66,peach);at(46,84,()=>fish(0,0,butter),true);
      for(let j=0;j<6;j++)arc(18+round(sin(j)*4),43+j*12,2,2,white);
      l(sky[6],14,37,25,26);l(sky[6],18,40,30,28);shelf(130);cupboards(136);break;
    case 10:
      box(9,25,49,138,mint[4]);rib(33,52,26,30,.5,1,m,5);
      for(let j=0;j<3;j++){beam(7,57+31*j,53,6,oak);pot(j%2?19:45,57+31*j,wood,[butter,pink,snow][j])}
      leafy(16,113);vine(54,66,58,fern);vine(17,23,57,fern);shelf(124);
      pot(20,163,oak,ruby);pot(46,163,peach,iris);stile(31,23,4,142,m);
      break;
    case 11:
      rib(33,51,27,30,.5,1,m,5);puff(33,55,6,11,wood);
      for(let j=-1;j<=1;j+=2){knob(33+6*j,50);knob(33+6*j,58)}
      stile(30,58,7,50,oak);puff(33,103,14,15,wood);puff(33,129,19,20,wood);
      box(24,104,19,23,wood[4],4);bar(30,75,7,oak[1],42);
      for(let j=0;j<3;j++)bar(31+j*2,60,1,linen[5],73);
      beam(27,124,13,4,oak);poly(ink,29,136,37,136,34,146,32,146);
      pair(33,()=>l(wood[0],22,118,23,117,24,119,22,126,22,128,24,128));
      bar(32,148,2,n[1],17);l(wood[1],53,49,55,157);l(bone,51,51,53,154);
      sparkle(49,31);sparkle(15,71);break
  }
  beam(1,164,65,7,m);beam(0,171,67,6,m);
  pair(33,()=>button(2,174,12,7,m));
  function hanging(x,y){chain(x,y-14,12);facet(x,y,4,6,brass)}
}

export function screen(i){
  const m=[wood,oak,fern,tea,wood,grape,oak,mint,wood,lake,ruby,brass][i];
  const n=[linen,wood,wood,fern,brass,linen,brass,fern,peach,sky,pink,oak][i];
  const rails=(y,h=6,c=m)=>beam(3,y,95,h,c);
  const legs=(h=44,w=6,k=m)=>pair(50,()=>{stile(7,82-h,w,h,k);beam(5,77,w+4,6,k)});
  switch(i){
    case 0:case 6:case 9:
      legs(48);
      for(let j=0;j<3;j++){
        const x=5+30*j,y=12-(j%2)*8;
        button(x,y,31,74-y,m);
        box(x+3,y+5,25,61-y,i===9?sky[3]:i===6?wood[6]:linen[6],1);
        if(i===6){
          for(let k=0;k<4;k++)stile(x+3+k*7,y+3,3,58-y,m);
          for(let k=0;k<5;k++)beam(x+3,y+6+k*9,25,3,m);
          diamond(x+15,36,9,13,m[0]);diamond(x+15,36,7,11,m[3]);diamond(x+15,36,3,7,n[5])
        }else if(i===0){
          stem(x+10,60,8,29+j*6,fern);bloom(x+18,31-j*6,pink,4);blade(x+12,48,9,-7,fern,3);
          sprig(x+16,58,mint);bloom(x+9,46+j*2,peach,3);
        }else{
          for(let k=0;k<3;k++)bar(x+4,y+4,23,sky[6-k],8+k*8);
          if(j===1)at(x+15,31,()=>fish(0,0,linen),true);
          else fish(x+17,31+j*6,tea);
          sprig(x+14,59,fern);arc(x+17,28-j*3,3,3,snow[6])
        }
        knob(x+15,68,n)
      } break;
    case 1:
      legs(67);rails(12);rails(40);rails(70);
      bar(15,18,70,m[1],22);bar(15,46,70,m[1],24);
      spines(15,40,6);spines(55,40,6,4);vase(49,40);drawer(14,47,37,23,oak);book(55,63,26,7,ruby);book(58,56,23,7,fern);
      tinyCup(27,6,linen);break;
    case 2:
      legs(71,7,wood);
      for(let j=0;j<10;j++)reed(15+7*j,10+(j%3)*2,6,62-j%3*2,m);
      rails(23,5,n);rails(60,5,n);vine(23,17,27);vine(26,20,10);bloom(20,31,pink);
      pair(50,()=>puff(10,9,5,6,n));break;
    case 3:
      legs(24);swing(6,55,89,22,wood);beam(2,52,97,8,oak);
      for(let j=0;j<4;j++){
        const x=18+j*21;sprig(x,53,n);blade(x,51,-11,-16,jade,4);blade(x,54,9,-14,fern,3);
        stem(x,51,2,26+7*(j%2));bloom(x+2,25-7*(j%2),[pink,linen,butter,ruby][j],4);knob(x,67)
      }
      vine(78,54,15,fern);break;
    case 4:
      legs(52,8);
      for(let j=0;j<7;j++){let x=21+9*j;stile(x,40,6,31,oak);facet(x+2,55,5,9,wood)}
      rails(37,7,wood);rails(69);pair(50,()=>lantern(11,22));break;
    case 5:
      legs(75);rails(6,6,brass);
      bar(15,13,71,pink[1],53);
      for(let j=0;j<7;j++){
        const x=16+10*j;bar(x,13,10,j%2?grape[4]:peach[5],50);puff(x+4,62,5,4,j%2?grape:peach);
        beam(x,3,6,15,grape);tassel(x+4,67,i%2?brass:wood)
      }
      roundel(50,39,20,19,brass,linen[6]);bun(50,40,snow);ribbon(50,53,ruby,0);break;
    case 7:
      legs(65);rails(12);rails(71);rib(50,32,44,25,.5,1,m,7);
      for(let j=0;j<7;j++){let x=19+j*10;vine(x,17,36+8*sin(j),j%2?mint:fern,j);bloom(x,j%2?35:48,j%2?pink:peach)}
      bird(64,7,sky);break;
    case 8:
      legs(54,10);rib(50,38,43,36,.5,1,m,10);rib(50,38,32,26,.5,1,n,5);rails(32);
      for(let x of [24,50,76]){hang(x,38,x===50?24:12,brass,x===50?ruby:mint);bloom(x,x===50?14:20,pink,4)}
      pair(50,()=>{vine(10,30,34);bloom(11,29,peach)});ribbon(50,10,ruby);break;
    case 10:
      legs(54);box(8,18,85,57,m[0],2);box(10,20,81,51,m[3],2);
      for(let j=0;j<3;j++)for(let k=0;k<2;k++){
        const x=13+j*26,y=22+k*24;
        swing(x,y,24,23,k?oak:wood);beam(x+6,y+8,12,4,coalM);bar(x+9,y+5,7,linen[4],2);knob(x+12,y+16)
      }beam(3,9,95,10,ruby);ribbon(51,11,ruby);
      break;
    case 11:
      beam(13,75,68,7,m);

      poly(n[0],13,3,42,15,66,7,80,4,71,70,80,75,12,79,20,72,20,23);
      poly(m[3],15,5,41,16,77,8,68,68,76,74,15,77,23,72,23,23);
      poly(0,27,22,42,27,68,18,63,70,29,70);
      for(let j=0;j<8;j++){let x=28+j*5,y=18+round(6*sin(j*.61));bar(x,y,1,brass[5],72-y);knob(x,y-2)}
      rib(42,6,25,18,0,.5,m,6);stile(19,16,10,61,m);ribbon(22,18,n);blade(70,7,-1,-9,fern,4);bloom(71,9,pink,4);
      break;
  }
  function vase(x,y){puff(x,y-7,6,7,mint);bar(x-2,y-16,5,sky[3],8);sprig(x,y-13)}
}
