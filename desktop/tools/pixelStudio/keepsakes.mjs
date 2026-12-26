import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import { begin, finish, crop, blit, png } from "./loom.mjs";
import {dial} from "./hearth.mjs";
import {compass,jar,mug,rod} from "./rewards.mjs";
import {write} from "./building.mjs";

// Objects from the drawer. A small scene from the text lives on every prop.
function photograph(x,y,night=false) {
  at(x,y,()=>{
    bar(0,0,35,sky[night?1:5],26);
    oval(26,6,4,4,night?sky[5]:lemon);
    poly(night?grape[2]:iris[4],0,10,11,6,20,13,25,10,34,14,34,21,0,21);
    bar(0,15,35,night?lake[2]:jade[3],11);
    l(oak[1],6,19,7,10,3,6);l(wood[3],7,19,8,11,12,7);
    for(const [a,b,r] of [[5,8,5],[8,5,5],[13,7,3]]){
      oval(a,b,r,r-1,pink[2]);oval(a,b-1,r,r-2,pink[4]);bloom(a-2,b-2,snow,2);
    }
    for(let i=0;i<7;i++)p(i*5,18+(i%3*2),bone);
    pair(17,()=>{puff(13,19,4,4,ruby);l(ink,11,19,12,18,13,19);p(15,18,ink)});
    p(13,14,jade[4]);p(21,14,jade[5]);
  })
}

function lid(){
  // Both halves are aligned at row 29. The hinge opens onto a bed of velvet.
  button(6,9,52,27,iris,10);
  box(8,8,48,24,brass[2],9);box(9,9,46,23,brass[5],8);
  box(10,10,44,22,iris[1],7);box(11,11,42,20,iris[2],6);
  box(12,11,39,17,iris[3],5);bar(13,18,39,iris[2],8);
  bar(14,22,34,iris[1],5);bar(15,12,30,iris[5],2);stitch(15,16,32,iris[6],3);
  pair(32,()=>{
    poly(brass[1],6,27,6,18,9,13,14,9,20,9,15,15,14,27);
    poly(brass[4],7,26,7,18,10,13,14,10,18,10,13,15,12,27);
    l(brass[6],8,24,8,19,10,14,14,11,17,11);
    l(brass[2],10,25,10,20,11,17,12,17);
    diamond(14,18,3,4,brass[5]);dot(14,18,pink);spark(20,20,grape[5],2)
  });
  button(4,26,56,6,brass,1);bar(7,28,50,butter[6]);
  for(const i of [9,16,22,42,48,55])dot(i,29,wood);
  layer(()=>{roundel(32,18,11,11,brass,iris[1]);arc(32,18,7,7,iris[5],.09,.41);
    moon(31,17,7,brass,.15);spark(35,16,bone,2);p(32,19,white)
  },brass[1]);
  layer(()=>{diamond(32,34,7,7,brass[4]);facet(32,33,5,6,jade);spark(31,32)},brass[1]);
}
function bottom(){
  pair(32,()=>button(7,50,9,7,wood));
  button(6,28,52,26,iris,3);box(7,31,50,21,iris[0],2);box(9,32,46,19,iris[2],2);
  bar(14,34,36,iris[1],14);box(15,35,34,11,iris[3]);bar(16,42,31,grape[2],5);
  pair(32,()=>{
    button(7,31,7,21,brass,1);bar(8,32,2,butter[6],17);dot(10,36,wood);dot(10,47,wood);
    l(grape[5],14,38,20,44,24,44,29,39);diamond(20,41,3,4,brass[4]);dot(20,41,iris);
    poly(brass[2],14,49,14,44,19,49);l(brass[5],14,44,19,49);
    p(24,38,bone);
  });
  button(5,49,54,5,brass,1);bar(9,51,45,brass[6]);diamond(32,50,4,3,wood[3]);dot(32,50,pink);
  oval(32,29,26,6,brass[1]);oval(32,28,26,5,brass[5]);oval(32,28,24,4,grape[2]);
  oval(32,28,21,3,ruby[1]);arc(32,28,19,3,ruby[4],0,.5);bar(19,29,27,pink[3]);
}

export const pocket = {
  pencil(){
    // Stubby yellow school pencil with an untouched strawberry eraser.
    poly(wood[2],6,57,11,38,45,5,58,18,25,51);
    poly(wood[6],8,55,11,38,19,43,25,50);
    poly(ink,6,57,8,48,14,54);l(silver[4],8,54,9,51);
    poly(brass[2],11,38,37,13,50,26,25,50,22,45,19,44,18,40,15,40);
    poly(brass[4],12,38,38,13,46,21,22,45,19,44,18,40,15,40);
    l(white,14,38,38,14);l(brass[6],19,41,42,18);l(brass[3],25,48,47,24);
    layer(()=>{poly(pink[3],36,15,46,5,51,6,58,13,58,18,49,28);l(pink[6],39,14,46,7,50,7,53,10);
      poly(silver[3],34,16,40,10,53,23,47,29);for(let i=0;i<5;i++)l([silver[5],white,silver[3],silver[5],silver[4]][i],36+i,16-i,47+i,27-i)});
    star(31,31,4,butter[6]);spark(12,24);blink(37,50)
  },
  cup(){
    oval(32,51,25,6,pink[1]);oval(32,50,25,5,pink[4]);oval(32,49,22,4,linen[6]);
    layer(()=>{mug(29,38,linen,snow);oval(29,24,12,3,linen[4]);oval(29,25,10,2,linen[5]);star(29,24,3,brass);
      pair(29,()=>{bloom(21,39,pink);l(fern[2],22,43,25,45)});
      heart(29,39,pink)
    });
    l(snow[3],23,17,21,14,25,10,24,7);l(white,33,16,35,13,31,10,33,6);blink(45,16)
  },
  umbrella(){
    bar(31,5,3,coalM[2],49);bar(32,5,1,snow[5],49);knob(32,5);
    arc(38,51,6,7,ruby[1],0,.5,3);arc(38,51,5,6,pink[4],0,.5);button(42,49,4,5,ruby);
    poly(snow[4],4,32,7,23,15,14,32,8,44,11,54,20,60,32);
    for(let i=0;i<4;i++){
      let x=4+i*14;
      poly(i%2?linen[6]:snow[5],x,32,32,8,x+14,32);
      arc(x+7,34,7,4,ruby[2],.5,1,2);arc(x+7,34,7,6,pink[4],.5,1);
      dot(x,34,ruby)
    }
    pair(32,()=>{l(ruby[2],4,32,7,23,15,14,25,9,32,8,22,18,18,32);
      l(white,7,26,13,17,20,13);blink(12,22)});
    dot(60,34,ruby);bar(32,7,1,pink[3],27);bloom(32,31,pink,3);
    for(const i of [7,14,23,53,58])diamond(i,38+i%7,1,3,sky[5])
  },
  jar(){
    jar(32,37,snow,ruby);bar(20,9,24,linen[2],9);
    box(15,12,35,10,ruby[3]);for(let k=0;k<6;k++)bar(17+k*6,12,3,pink[6],9);
    bar(16,16,32,snow[5],2);button(17,8,31,7,brass);
    for(let k=0;k<2;k++)oval(33+k*3,11,1,1,oak[1]);
    button(20,30,25,16,linen);plum(32,40,ruby,5);spark(17,30);p(42,46,pink[5]);glint(19,47);blink(51,19)
  },
  ticket(){
    button(4,14,56,37,linen,3);bar(6,17,52,tea[3],7);
    for(let k=0;k<7;k++)bar(44,16+5*k,1,wood[3],3);
    for(let k=0;k<4;k++)bar(48+2*k,28,1,oak[1],15-k%3);
    poly(jade[3],9,42,17,29,21,32,29,25,40,42);
    poly(fern[5],9,42,17,29,17,39,29,25,26,42);
    oval(36,29,3,3,tea[4]);bar(8,44,32,wood[1]);bar(8,46,23,wood[4]);
    star(12,20,3,white);bar(17,19,21,bone,2);
    for(const x of [4,60])oval(x,32,3,3,0);spark(52,18)
  },
  tape(){
    button(5,13,54,39,coalM,3);
    box(8,16,48,26,linen[4]);bar(9,17,46,peach[6],24);bar(9,25,46,pink[4],12);
    stamp(11,18,"11110/10001/10001/11110/10001/10001/11110",[white,pink[1]]);
    bar(19,20,33,linen[2]);bar(19,23,26,linen[3]);button(13,26,38,13,coalM);
    for(const x of [21,43]){roundel(x,32,5,5,linen,coal);ovalDots(x,32,3,3,6,(i,j)=>p(i,j,bone))}
    button(28,29,8,6,lake);poly(ink,12,50,15,43,49,43,52,50);
    for(const x of [18,24,40,46])oval(x,47,1,1,linen[5]);
    pair(32,()=>{p(7,15,white);p(7,48,silver[5])})
  },
  lamp(){
    button(14,50,35,8,wood);button(20,47,23,7,brass);bar(29,26,6,wood[1],24);bar(30,26,3,wood[5],24);
    knob(32,42);l(brass[4],44,25,44,40);knob(44,40);puff(32,30,8,6,brass);
    poly(tea[2],8,29,15,24,14,19,21,8,43,8,55,29);
    poly(butter[4],10,27,17,22,16,19,21,9,37,9,44,27);
    poly(butter[6],21,27,27,9,33,9,35,27);
    l(brass[2],15,23,22,19,24,15,21,18,15,19);
    button(20,7,24,5,brass);button(8,27,48,5,brass);knob(32,6,wood);spark(27,35)
  },
  parcel(){
    button(12,22,41,32,tea);button(9,17,46,11,wood);
    for(const x of [15,43]){bar(x,29,3,brass[5],22);bar(x+1,30,1,white,21)}
    bar(28,18,8,ruby[2],34);bar(30,18,3,pink[5],34);bar(13,35,39,pink[4],4);
    ribbon(32,14,ruby,4);ribbon(32,34,pink);knob(32,33);bloom(17,23,linen,2);spark(48,15)
  },
  blossom(){
    button(22,12,21,43,wood,1);bar(24,13,17,bone,39);bar(28,14,1,linen[3],36);
    l(fern[1],32,48,32,35,29,26);blade(32,44,16,-9,fern);blade(32,40,-13,-7,jade);
    bloom(28,24,pink,9);bloom(39,17,snow,5);bloom(18,14,pink,3);bar(33,7,2,ruby[3],9);dot(33,12);blink(43,31)
  },
  fish(){
    roundel(32,34,23,20,snow,sky[4]);oval(31,32,19,16,mint[5]);oval(34,37,16,10,mint[4]);
    arc(32,31,20,16,white,.49,.76);arc(32,31,17,16,snow[6],.09,.27);
    poly(ruby[2],27,34,16,26,19,34,15,40,23,39);poly(pink[5],27,34,18,29,21,34,17,39);
    puff(33,33,11,7,tea);l(white,30,28,33,28,35,31,34,35);oval(39,31,2,2,ink);p(40,30,white);p(43,34,white);
    for(const [x,y] of [[44,25],[40,20],[25,21]])arc(x,y,2,2,white);
    glint(13,25);spark(20,17);blink(53,29)
  },
  watch(){
    arc(33,11,7,6,brass[3],0,1,3);arc(33,11,6,5,brass[5]);
    for(let i=0;i<7;i++)arc(39+i*2.7,9+i*i*.36,3,2,i%2?brass[5]:brass[3]);
    button(27,13,11,7,brass);
    dial(32,37,20);arc(32,37,15,15,wood[4],0,.51);arc(32,37,15,15,brass[5],.52,1);star(31,46,3,brass);spark(15,24)
  },
  letter(){
    poly(wood[1],8,26,31,6,55,26,55,54,8,54);
    poly(linen[3],9,27,31,7,54,26,54,53,9,53);
    for(let j=0;j<3;j++){const x=13+2*j,y=14-2*j;box(x,y,33,34,linen[1]);bar(x+1,y+1,31,j===2?white:bone,32)}
    for(let j=0;j<6;j++)bar(21,16+j*4,j%3===1?15:23,linen[3]);
    bar(21,16,7,pink[3]);
    poly(linen[5],9,26,32,42,54,26,54,52,9,52);poly(linen[6],10,52,32,35,53,52);
    l(wood[4],10,51,32,35,53,51);l(linen[3],10,27,28,38,37,38,54,27);
    roundel(32,40,6,6,ruby,ruby[2]);star(32,40,4,butter);blink(51,18)
  },
  camera(){
    button(11,10,13,9,silver);button(25,9,15,11,silver);button(46,13,7,6,wood);
    button(6,16,52,35,silver);bar(7,22,50,coalM[2],23);bar(8,45,48,snow[4],3);button(11,18,6,4,ruby);
    for(let x=9;x<55;x+=3)bar(x,25,1,coalM[3],17);
    button(45,19,9,6,coalM,1);bar(47,20,4,sky[5],3);
    roundel(30,33,16,16,silver,ink);arc(30,33,12,12,snow[4]);puff(30,33,10,10,lake);
    oval(31,33,7,7,sky[0]);oval(29,30,4,3,jade[3]);glint(25,28);dot(34,37,iris);
    blink(13,12);spark(39,21)
  },
  telescope(){
    for(const x of [11,31,50])rod(30,32,x,56,wood);
    button(25,27,12,9,brass);
    poly(iris[1],5,32,47,7,55,23,9,39);poly(iris[4],6,33,47,8,51,17,9,37);l(bone,8,33,47,10);
    for(const [x,y,d] of [[7,34,3],[17,29,3],[29,23,5],[44,15,8]])rod(x-d*.5,y-d,x+d*.5,y+d,brass);
    roundel(50,15,7,11,brass,sky[1]);oval(51,15,4,7,lake[3]);glint(48,10);arc(50,15,4,7,sky[5],.05,.28);
    spark(29,7);blink(53,32)
  },
  radio(){
    rod(16,23,49,6,silver);dot(49,6);button(13,18,12,6,oak);button(43,19,8,5,ruby);
    button(6,22,53,32,jade,4);button(9,25,46,9,linen);bar(11,27,42,coalM[1],5);
    for(let i=0;i<14;i++)bar(12+i*3,27,1,i===4||i===6||i===11?pink[4]:bone,i%2===0?4:2);
    for(let i=0;i<5;i++)bar(12,37+3*i,22,jade[1],2);
    roundel(46,42,8,8,snow,lake[2]);l(white,46,42,49,39);blink(52,16)
  },
  journal(){
    button(11,9,41,47,wood,4);button(11,48,41,9,linen,3);
    bar(14,52,36,white);button(11,6,41,44,jade,3);bar(14,7,5,jade[1],42);bar(15,7,1,jade[5],42);
    button(23,12,21,13,linen);bar(26,16,14,wood[3]);bar(26,20,9,wood[4]);
    bar(11,33,41,ruby[2],4);bar(11,33,41,pink[4]);ribbon(42,35,ruby,3);
    bar(22,51,6,ruby[3],9);p(25,59,0);star(27,42,4,brass)
  },
  seed(){
    l(fern[1],32,32,31,16,32,10);l(fern[4],33,33,32,16,33,10);
    blade(31,25,-20,-10,jade,6);blade(32,18,18,-11,fern,7);
    puff(31,40,13,15,wood);oval(33,41,9,12,oak[3]);l(brass[4],32,27,28,42,32,53);
    blade(28,43,9,-11,brass);dot(26,34);spark(17,31);blink(48,44);spark(11,41,lemon)
  },
  chalice(){
    button(16,50,33,7,brass);button(23,46,19,6,brass);button(28,27,9,22,brass);
    pair(32,()=>{arc(16,23,11,10,brass[2],.23,.94,4);arc(16,22,10,10,brass[6],.23,.93);knob(14,32,brass)});
    puff(32,22,18,13,brass);roundel(32,13,20,6,brass,iris[2]);
    bar(19,12,25,lake[3]);moon(28,11,4);spark(39,13);
    diamond(32,26,9,10,brass[5]);facet(32,26,6,8,jade);knob(32,41,iris);
    pair(32,()=>{blink(11,37);spark(15,11);dot(23,52,iris)});spark(34,23)
  },
  stamp(){
    for(let j=12;j<=51;j+=6)for(const i of [11,53])oval(i,j,3,3,linen[6]);
    for(let i=11;i<=53;i+=6)for(const j of [12,49])oval(i,j,3,3,linen[6]);
    bar(11,12,43,linen[6],38);button(14,15,37,32,iris,1);
    bar(17,18,31,lake[1],25);star(32,31,12,brass);star(32,30,8,butter[5]);
    arc(22,35,11,11,ink);arc(22,35,8,8,ink);l(ink,31,36,44,32,52,32);spark(43,21)
  },
  negative(){
    box(10,6,44,52,coalM[1],1);bar(12,8,40,iris[1],48);
    for(let j=9;j<=54;j+=6)pair(32,()=>bar(11,j,3,bone,3));
    photograph(15,13,true);bar(15,42,35,peach[3],11);arc(26,50,9,5,ruby[2]);bar(42,13,2,tea[5],26);bar(47,13,3,tea[4],26);blink(16,12)
  },
  frame(){
    button(7,11,50,42,wood);carpetFrame();
    photograph(15,18);bloom(47,43,pink,4);bloom(13,15,pink,5);bloom(21,12,linen,3);spark(49,16)
  },
  casket:bottom,lid,
};

function carpetFrame(){
  box(10,14,44,35,brass[1],3);box(11,15,42,33,brass[5],2);
  box(13,17,38,29,wood[2]);pair(32,()=>{dot(11,14);dot(11,48)})
}
const cols=6,icons={},size=64,rows=4;
const items=Object.entries(pocket).map(([id,paint],index)=>{
  begin(size,size,0,true);layer(paint);
  const b=crop();
  if(b.count<120||!b.x||!b.y||b.x+b.width>=size||b.y+b.height>=size)throw Error(id+" "+JSON.stringify(b));
  icons[id]=index;
  return finish()
});
begin(cols*size,rows*size,0,true);
items.forEach((src,i)=>blit(src,i%cols*size,Math.floor(i/cols)*size));
write("assets/orchard-home-items-drawer.png",png());
write("pocketIndex.json",JSON.stringify({cols,rows,icons},null,2)+"\n");
console.log(items.length+" keepsakes and chest layers",png().length+" bytes");
