import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial,horn} from "./hearth.mjs";
import {rod,sword,lotus,compass,jar,mug,letter,basket,bell,waveCup,parasol,boots,canopy,watering} from "./rewards.mjs";
import {theme,daisy,miniature,crest,pillow,table,chair,stool,seats,casement,spines,drawer,tinyCup} from "./furniture.mjs";

// The oddities on the workshop shelves have their own profiles.
// wall, wall, desk, desk, floor, floor, floor, wall, desk
const keys=[3,4,9,11,15,16,22,23,24];
export function wheel(x,y,r=6){
  roundel(x,y,r,r,coalM,oak[2]);arc(x,y,r-2,r-2,brass[4]);knob(x,y,brass)
}
export function tray(x=32,y=48,w=21,b=wood) {
  button(x-w,y-2,w*2+1,8,b);
  oval(x,y-2,w,4,b[4]);arc(x,y-2,w-2,3,b[6]);
}
export function tin(x,y,m,c=brass){
  at(x,y,()=>{
    button(-15,-8,31,22,m,4);button(-16,-10,33,8,c,3);button(-4,-5,9,8,c);dot(0,-2);stitch(-11,9,23,m[5])
  })
}
export function mortar(x,y,m){
  at(x,y,()=>{
    button(-10,12,21,6,m);puff(0,0,21,16,m);bar(-21,-12,43,m[4],13);
    oval(0,-9,22,7,m[6]);oval(0,-9,19,5,m[1]);arc(0,0,19,12,m[5],.08,.43)
  })
}
export function cake(x,y,m){
  bar(x-8,y-5,16,m[1],10);bar(x-7,y-3,14,m[4],7);bar(x-8,y-1,16,bone,2);
  oval(x,y-5,8,3,linen[6]);plum(x,y-8,ruby,3)
}
function chartFrame(m,b){
  button(5,11,55,43,b,3);button(8,14,49,36,linen);box(11,17,43,31,m[1]);
  for(let x of [8,55])for(let y of [14,50])dot(x,y)
}
function doubleDoor(b,m,h=12,glass=false){
  pair(32,()=>button(12,49,7,11,b));
  button(9,h,47,56-h,b);button(6,h-3,53,6,b);button(7,52,51,6,b);
  pair(32,()=>{
    button(12,h+3,20,47-h,m);box(14,h+6,15,22,b[0],2);
    bar(15,h+7,13,m[1],20);
    if(glass){bar(15,h+7,13,sky[3],20);l(white,16,h+22,27,h+11);l(sky[5],17,h+24,26,h+15)}
    knob(28,h+29,brass);bar(15,46,13,m[5])
  })
}
export function canopyShop(m,c=linen){
  pair(32,()=>button(8,16,4,34,wood));
  poly(m[0],3,21,12,8,52,8,61,21);
  for(let j=0;j<7;j++){
    const n=j%2?c:m;
    poly(n[4],4+j*8,21,12+j*6,9,18+j*6,9,11+j*8,21);
    button(4+j*8,20,8,6,n,2)
  }
  button(10,7,45,4,wood)
}
function ladder(roll=false){
  pair(32,()=>rod(13,53,21,8,roll?oak:wood));
  for(let j=0;j<5;j++)button(20-j,11+9*j,25+j*2,4,roll?wood:brass,1);
  if(roll){for(let x of [13,51])wheel(x,55,5);book(22,22,19,7,fern);feather(38,23,brass)}
  else{button(34,42,24,12,wood);button(32,39,28,6,brass);for(let x of [38,46,54])plum(x,38-(x%3)*3,ruby,4);bloom(46,11,linen,5)}
}
function wagon(v){
  const {b,m,a}=theme(v);
  button(8,27,48,22,b);button(6,31,53,6,m);button(8,40,49,6,b);
  if(v===11)canopyShop(ruby);
  else rod(12,28,3,18,b);
  if(v===1||v===6){
    button(12,12,42,20,b);bar(15,14,36,b[0],16);button(8,9,48,6,a);
    if(v===1){tinyCup(22,22);tinyCup(42,22,linen);daisy(32,39,1);terracotta(31,11,5,5,butter)}
    else{spines(15,30,7,4);book(19,36,26,7,fern);daisy(39,12,6)}
  }else{
    for(let x of [15,25,35,45])daisy(x,26+x%3,v,4);
    if(v===0){for(let x of [21,31,41])plum(x,19,ruby,5);blade(35,13,12,-5,fern)}
  }
  wheel(16,50,v===6?5:8);wheel(49,50,v===1?5:8)
}
function scales(v){
  const {m,b}=theme(v);
  button(18,52,29,6,b);button(13,45,39,9,m);button(28,22,9,28,b);
  dial(32,40,12,brass);tray(32,27,21,m);
  if(v===0){puff(32,21,16,6,wood);for(let x of [22,33,42])plum(x,16+(x%2)*4,ruby,6);sprig(31,13)}
  else {letter(35,16);letter(28,21,linen,sky);feather(38,22,iris)}
}
function jars(n=3,y=36,v=2) {
  const {m,a}=theme(v);
  for(let j=0;j<n;j++){
    const x=32+17*j-8*(n-1);
    button(x-6,y-16,13,18,m);button(x-7,y-18,15,6,a,1);
    bar(x-4,y-9,9,bone,6);diamond(x,y-6,3,3,m[4])
  }
}
function mill(m,b){
  button(17,30,31,22,b);button(13,49,39,7,b);drawer(20,34,25,14,m);
  button(13,27,39,7,b);puff(32,22,14,9,m);bar(18,19,29,brass[6],3);
  button(29,9,7,10,brass);button(28,9,22,4,brass);knob(50,9,wood)
}
function bakery(v,k){
  const {m,a,b,c}=theme(v);
  switch(v*9+k){
    case 0:button(16,8,33,46,wood,6);button(18,10,29,42,linen,6);puff(32,41,13,12,m);
      for(let j=-1;j<=1;j++){stem(32,36,16*j,24-8*abs(j));bloom(32+16*j,12+8*abs(j),pink,6)}ribbon(32,36,linen);break;
    case 1:button(11,26,43,23,ruby,5);button(8,45,49,9,oak);dialPhone();break;
    case 2:jar(32,36,pink,linen);sprig(33,14);for(let [x,y]of [[19,21],[45,16],[34,32]])bloom(x,y,pink,5);ribbon(32,47,ruby,0);break;
    case 3:book(8,30,48,23,fern);button(10,11,43,34,fern);box(14,15,34,24,linen[6]);plum(25,27,m,7);for(let y=20;y<=37;y+=4)bar(36,y,8,wood[1]);bar(39,41,4,ruby[3],15);break;
    case 4:wagon(0);break;
    case 5:ladder();break;
    case 6:
      for(let x of [8,32])button(x,32,24,22,oak);button(18,11,29,22,wood);
      for(let x of [20,45,33]){const y=x===33?12:33;bar(x-9,y+2,18,oak[0],11);daisy(x,y+5,0);button(x-11,y+11,22,5,wood)}
      break;
    case 7:scales(0);break;
    case 8:for(let i=0;i<4;i++){const x=10+i*14;rod(25+i*4,41,x,13+i%2*5,b);facet(x,12+i%2*5,3,7,[sky,pink,mint,tea][i])}
      terracotta(32,56,18,25,ruby);bloom(31,44,snow,7);break;
    case 9:dial(31,33,23,butter);for(let i=0;i<6;i++)l(tea[4],31,33,31+round(cos(i*PI/3)*16),33+round(sin(i*PI/3)*16));l(ink,22,29,31,33,33,19);knob(31,33);blade(34,11,14,-8,fern,4);break;
    case 10:pair(32,()=>l(wood[2],32,5,14,34));knob(32,5);basket(32,36);for(let x of [18,31,44])daisy(x,29,v,6);sprig(33,25);break;
    case 11:arc(44,33,13,13,m[3],.68,1.34,4);button(12,13,35,41,sky,6);bar(14,23,30,m[5],24);l(white,9,12,16,22,16,45);oval(29,14,18,4,sky[5]);daisy(22,28,1,5);daisy(34,39,1);rod(36,22,43,6,jade);break;
    case 12:arc(32,21,11,10,b[3],.5,1,4);tin(32,32,m,fern);daisy(32,34,v);bar(11,49,42,b[0],7);bar(11,50,42,b[4],2);bar(11,53,42,b[4],2);bar(17,49,6,wood[4],7);break;
    case 13:table(1,3);daisy(31,27,1);break;
    case 14:puff(32,30,21,26,brass);oval(32,31,17,21,m[1]);oval(32,30,15,18,butter[5]);pillow(33,40,linen);daisy(31,26,v);button(23,54,19,6,fern);break;
    case 15:wagon(1);break;
    case 16:button(10,13,10,40,b);button(11,37,38,6,b);button(16,23,32,7,brass);rod(18,23,53,9,b);rod(34,21,34,33,brass);puff(33,33,9,5,butter);tinyCup(32,50,jade);break;
    case 17:tray();for(let [x,y,n]of [[17,40,butter],[32,40,fern],[47,40,linen],[25,28,jade],[40,28,butter],[32,16,linen]])tinyCup(x,y,n);daisy(32,10,1);break;
    case 18:button(6,12,53,41,b);jars(3,30);jars(3,49);button(5,28,55,5,wood);button(5,47,55,6,wood);vine(9,11,21);break;
    case 19:banner(v);daisy(30,22,v);for(let y=31;y<48;y+=4)bar(20,y,19-(y%3)*3,grape[2]);break;
    case 20:mortar(32,37,grape);oval(32,28,16,4,pink[3]);rod(37,29,53,8,wood);plum(20,26,grape,6);break;
    case 21:tray(32,48,24,linen);puff(32,34,17,12,pink);button(18,15,29,24,grape,6);oval(32,16,14,5,pink[4]);bar(21,21,3,pink[6],10);plum(33,12,grape,4);break;
    case 22:puff(32,38,27,17,grape);puff(33,25,18,14,grape);oval(32,32,17,7,pink[4]);pillow(32,29,pink);arc(32,37,20,11,pink[6],.03,.46);daisy(31,41,v);break;
    case 23:doubleDoor(b,m,11,true);ribbon(32,12,pink,0);jars(2,41);break;
    case 24:oven(v);break;
    case 25:button(9,15,46,38,b);bar(13,19,38,linen[6],22);jars(3,42);button(6,41,52,6,wood);ribbon(32,14,ruby);break;
    case 26:mill(m,b);plum(34,25,grape,6);break;
    case 27:chartFrame(fern,b);for(let y=20;y<46;y+=6){bar(16,y,10+y%4*4,linen[6]);bar(43,y,4,brass[4])}daisy(36,25,4);bean(43,43);break;
    case 28:mill(b,m);bean(26,24);break;
    case 29:tray(32,49,16);flame(32,47);mortar(32,20,chocolate);oval(32,12,17,5,wood[1]);rod(38,21,54,4,wood);plum(29,15,ruby,6);break;
    case 30:tray(32,51,18);rod(32,49,32,11,b);button(9,13,47,6,brass);
      pair(32,()=>{l(brass[5],4,35,13,16,23,35);puff(13,36,10,4,brass)});bean(13,31);plum(50,31,tea,5);knob(32,10);break;
    case 31:cask(32,33);bean(32,34);break;
    case 32:oven(v);break;
    case 33:case 42:
      button(29,18,7,37,b);
      for(let j=0;j<3;j++){
        const y=21+j*16,w=13+j*7;
        button(32-w,y,w*2+1,6,b);
        for(let i=0;i<=j;i++){const x=32-j*8+i*16;if(v===4){puff(x,y-6,7,6,wood);pts(chocolate[2],x-3,y-8,x+3,y-6,x-1,y-4);bar(x-3,y-10,4,brass[5])}else cake(x,y-4,tea)}
      }
      break;
    case 34:dial(32,30,23,wood,true);arc(32,30,15,15,ruby[4],.77,.98,3);bar(21,39,23,ink,6);for(let x=22;x<43;x+=3)bar(x,40,2,x<37?butter[4]:oak[3],4);bean(32,52);break;
    case 35:button(30,12,5,43,brass);for(let j=0;j<3;j++){
        const y=21+16*j;tray(32,y,11+j*6,linen);
        if(j===0)cake(32,14,grape);
        if(j===1)for(let x of [21,32,43]){puff(x,29,5,5,pink);bar(x-5,28,11,bone,2)}
        if(j===2)for(let x of [14,26,38,50]){button(x-5,43,10,8,chocolate);knob(x,43,tea)}
      }break;
    case 36:button(11,17,43,37,wood);puff(32,20,23,14,wood);box(15,16,35,33,linen[5]);letter(24,25);daisy(40,37,4);dot(25,18,ruby);break;
    case 37:button(4,13,57,7,b);pair(32,k=>{button(9,17,22,34,k?linen:tea);stitch(11,44,18,b[1]);daisy(20,30,v)});break;
    case 38:button(8,45,48,9,oak);button(10,25,44,23,tea,5);bar(13,27,36,ink,4);button(16,12,30,19,wood);puff(31,13,17,7,wood);bar(18,15,26,bone,14);knob(47,39);blink(10,12);break;
    case 39:tray(32,45,24,linen);button(13,25,38,18,butter);poly(bone,14,25,22,18,55,18,50,25);bar(19,31,18,butter[5],3);rod(29,18,48,10,silver);break;
    case 40:pair(32,()=>button(14,20,7,35,b));button(9,16,46,10,m);button(6,32,52,9,wood);daisy(31,19,v);break;
    case 41:seats(4,31,56,17,wood);pair(32,()=>button(10,44,7,12,b));pillow(17,28,linen);pillow(45,28,butter);tinyCup(31,37);break;
    case 43:button(5,13,55,6,wood);
      for(let x of [16,33,49]){button(x-7,18,14,27,linen);for(let j=0;j<4;j++)bar(x-5,27+4*j,9-j,oak[3]);button(x-2,10,4,13,wood)}
      break;
    case 44:button(8,17,48,33,wood,6);box(11,21,42,25,butter[5]);dial(42,32,8,b);grille(15,25,15,17);rod(42,17,51,6,silver);daisy(27,18,4);break
  }
}
function dialPhone(){
  roundel(32,36,12,12,brass,bone);ovalDots(32,36,9,9,10,(x,y)=>oval(x,y,2,2,ruby[1]));knob(32,36);
  arc(32,24,20,12,ruby[2],.48,1.02,6);arc(32,24,19,11,ruby[5],.5,1);
  pair(32,()=>button(6,19,16,10,ruby));for(let y=31;y<=46;y+=4)arc(9,y,4,3,ink)
}
export function grille(x,y,w,h){box(x,y,w,h,coalM[0],2);for(let k=0;k<w-3;k+=3)bar(x+2+k,y+2,1,silver[3],h-4)}
export function oven(v){
  const {m,b}=theme(v);button(13,30,38,25,b);button(36,5,12,22,coalM);button(33,6,18,6,b);
  button(11,19,42,34,m,6);button(8,23,48,6,brass);
  box(16,31,32,19,oak[0],3);box(18,33,28,15,ruby[1],2);flame(27,47);flame(37,47);
  for(let x=20;x<=45;x+=5)bar(x,33,2,coalM[1],15);button(8,52,48,6,b);
  if(v===2)jars(1,22);else bean(23,15);
}
function cask(x,y){
  puff(x,y,20,24,wood);for(let j=-1;j<=1;j++)bar(x-1+10*j,y-20,2,oak[2],40);
  oval(x,y-20,16,5,oak[1]);oval(x,y-21,15,4,wood[4]);
  for(let j of [-14,11])button(x-19,y+j,39,6,coalM)
}
function banner(v){
  let {m,a,b}=theme(v);
  button(11,11,42,43,m);box(15,14,34,37,linen[6]);
  l(b[1],14,12,32,2,50,12);button(7,9,50,6,b);button(8,51,48,6,b)
}

function greenhouse(v,k) {
  const {b,m,a,c}=theme(v);
  switch((v-5)*9+k){
    case 0:button(4,26,57,7,b);spines(12,26,5,3);cloud(44,18);for(let x of [9,27,48]){chain(x,33,x%5+9);star(x,47+x%5,7,butter)}break;
    case 1:chain(34,3,20);cloud(31,28,snow,10);cloud(20,27,linen);cloud(43,28);puff(32,34,11,8,butter);chain(48,31,17);facet(48,53,3,6,sky);star(27,27,8,sky);break;
    case 2:button(19,25,33,31,sky);cloud(34,34,snow);button(11,41,45,13,iris);arc(19,29,8,8,brass[5],0,1,3);for(let [x,y]of [[8,20],[16,10],[27,14],[33,5]]){oval(x,y,4,4,sky[3]);arc(x,y,5,5,sky[6]);glint(x-3,y-4)}knob(48,47);grille(19,43,20,8);break;
    case 3:cloud(32,34,sky,16);cloud(18,37);cloud(45,34);dial(32,30,17,sky);pair(32,()=>button(18,45,7,9,b));spark(14,23);break;
    case 4:arc(32,22,26,21,wood[3],.46,1.04,3);pair(32,()=>chain(12,11,28));puff(32,40,25,12,iris);pillow(32,36);cloud(32,47);bun(26,31);break;
    case 5:doubleDoor(b,sky,15,true);cloud(32,11,snow,5);daisy(32,38,5);ribbon(22,24,iris,0);break;
    case 6:arc(32,29,24,25,sky[3],0,1,3);pair(32,()=>chain(14,6,30));puff(32,43,24,10,m);cloud(32,40);book(16,38,25,6,tea);pillow(42,33,iris);star(30,13,7,lemon);break;
    case 7:casement(5,2);cloud(48,48,snow);break;
    case 8:button(11,34,43,20,sky);button(9,47,47,7,brass);
      cloud(32,31,snow,8);bun(30,18,linen,1);l(brass[4],46,40,56,40,56,34);knob(56,34);
      star(33,39,7,butter);spark(47,14);break;
    case 9:roundel(32,33,24,24,wood,linen[6]);button(27,4,11,8,brass);arc(32,33,18,18,jade[3]);
      for(let x of [24,38])for(let y of [23,36])puff(x,y,7,7,m);l(fern[3],31,33,38,48);break;
    case 10:button(5,16,55,13,b);daisy(32,19,v);for(let x of [13,30,48]){
      knob(x,24);chain(x,27,5);arc(x,36,4,4,brass[5],0,1,2);bar(x-1,40,3,brass[4],12);bar(x,48,6,brass[5],3)
    }break;
    case 11:tray(32,52,25,b);for(let x of [14,32,50]){
      const y=x===32?26:32;terracotta(x,49,9,49-y,tea);stem(x,y,-1,10);daisy(x,y-9,6)
    }break;
    case 12:button(12,11,41,43,b,2);box(15,14,35,37,silver[5]);box(18,17,29,31,sky[6]);
      for(let x of [26,37])for(let y of [24,35])puff(x,y,5,5,fern);
      l(fern[3],32,30,37,43);glint(18,16);spark(45,22);break;
    case 13:basket(32,36);puff(32,24,22,14,m);pillow(29,29,linen);puff(32,38,23,7,jade);daisy(32,43,6);vine(52,26,14);break;
    case 14:wagon(6);break;
    case 15:coatStand(v);vine(42,10,20);daisy(25,26,6);break;
    case 16:button(9,9,47,47,b,12);box(12,12,41,41,m[4],11);box(15,15,35,35,sky[3],9);moon(36,25,8,linen);bar(30,14,4,b[4],36);bar(13,31,39,b[5],3);pair(32,()=>{vine(13,21,19);daisy(14,41,6)});break;
    case 17:rod(10,55,39,23,wood);roundel(39,24,18,18,brass,sky[6]);for(let x of [34,44])for(let y of [19,29])puff(x,y,5,5,jade);glint(27,14);spark(53,28);break;
    case 18:button(4,18,57,16,b);for(let x of [14,32,50]){daisy(x,24,v);rod(x,32,x,39,brass);arc(x+4,39,4,5,brass[4],0,.5,2)}break;
    case 19:l(oak[2],3,13,33,23,61,12);for(let x of [12,32,52]){
      const n=x===32?linen:tea;poly(n[1],x-9,15,x+10,15,x,46);poly(n[4],x-7,16,x+8,16,x,43);daisy(x,24,v)
    }break;
    case 20:button(14,12,37,24,fern,4);box(17,15,31,18,linen[6],2);for(let xx of [20,29,43]){puff(xx,28,4,5,xx===29?tea:fern)}tin(32,39,tea,fern);daisy(32,38,7);bar(8,54,49,b[4],3);break;
    case 21:mug(29,37,linen);daisy(29,38,7);l(linen[5],24,18,22,13,25,8);bar(20,45,18,tea[4],2);break;
    case 22:pair(32,()=>{poly(tea[1],11,31,14,5,31,24);poly(tea[4],13,25,15,9,26,26);button(14,46,7,12,b)});
      puff(32,28,21,15,tea);seats(7,36,51,16,tea,b);pair(32,()=>puff(12,35,6,6,linen));daisy(32,28,v);break;
    case 23:fountain(tea);daisy(32,12,v);break;
    case 24:button(9,27,46,15,wood);seats(4,35,56,14,tea);pair(32,()=>button(9,46,8,10,b));
      arc(21,22,15,18,tea[3],.35,.89,8);arc(21,22,16,18,linen[6],.35,.5,7);daisy(37,25,v);break;
    case 25:vane(v);break;
    case 26:mug(28,42,tea);button(25,10,3,30,b);poly(fern[3],28,9,51,15,28,25);daisy(34,16,v);star(27,40,7,lemon);break;
    case 27:roundel(32,28,18,18,brass,b[2]);bell(32,28,linen);rod(32,30,32,52,brass);knob(32,51);puff(32,36,8,9,butter);
      for(let x=20;x<=44;x+=5)bar(x,17,2,brass[3],13);break;
    case 28:pair(32,()=>{puff(18,14,9,6,mint);button(17,44,6,10,b)});dial(32,32,20,silver);ribbon(32,13,sky,0);break;
    case 29:tray(32,49,25,silver);arc(32,34,21,21,sky[5],.5,1,3);pair(32,()=>bar(11,34,2,sky[5],13));
      knob(32,10,brass);cake(31,37,pink);for(let x of [20,45])plum(x,40,ruby,4);spark(18,24);break;
    case 30:tray(32,51,18,b);rod(29,49,15,29,sky);rod(15,29,36,10,silver);rod(37,10,47,17,sky);knob(15,29,brass);
      puff(45,24,11,9,lake);puff(46,30,6,6,butter);star(37,41,6,sky[6]);break;
    case 31:doubleDoor(wood,mint,18,true);puff(32,16,22,8,wood);filigree(32,14);tinyCup(44,29);tinyCup(21,29,a);break;
    case 32:button(14,6,37,52,silver,5);button(16,9,33,17,mint);button(16,27,33,28,linen);button(19,14,4,10,b);button(19,30,4,14,b);daisy(36,39,v);break;
    case 33:button(16,25,33,30,silver,6);button(19,18,27,9,mint);puff(32,17,20,7,mint);arc(19,33,6,8,silver[5]);bar(18,43,29,b[3],4);daisy(34,36,8);break;
    case 34:button(6,30,52,6,wood);for(let x of [16,32,48]){
      button(x-6,26,13,21,sky);button(x-4,20,9,7,mint);stem(x,23,-3,11);bloom(x-3,13,x%3?pink:linen,4)
    }break;
    case 35:button(18,18,28,38,mint);poly(snow[5],18,24,24,13,39,13,45,24);bar(21,25,19,linen[6],28);daisy(29,39,v);
      l(pink[4],32,29,32,7,42,3);l(sky[4],37,23,41,9,51,10);break;
    case 36:case 42:
      if(k===6){button(4,45,54,6,wood);button(12,51,6,5,oak);button(44,51,6,5,oak)}
      for(let j=0;j<6;j++){let x=15+j%3*17,y=17+(j%2)*10+floor(j/3)*17;
        if(k===6)[x,y]=[[12,35],[29,24],[46,35],[29,44],[46,15],[12,15]][j];
        star(x,y,12,oak[1],6,0,.87);star(x,y,11,brass[4],6,0,.87);star(x,y,8,oak[1],6,0,.87);
        if(k===6&&j===0)tinyCup(x,y);else if((j+k)%3===0)daisy(x,y,v);else if(j%2===0)star(x,y,5,lemon)
      }break;
    case 37:button(22,7,21,49,wood);button(28,10,9,40,linen);bar(31,20,3,ruby[4],23);puff(32,46,6,6,ruby);
      for(let y=13;y<41;y+=4)bar(37,y,4,oak[1]);daisy(29,10,v);break;
    case 38:star(32,34,24,chocolate[1],6,-.25,.86);star(32,34,22,m[4],6,-.25,.86);
      button(19,11,27,9,wood);bar(15,29,35,linen[6],14);daisy(32,36,9);bar(20,20,3,tea[3],8);break;
    case 39:button(12,42,40,9,ruby);puff(32,43,21,9,ruby);button(20,34,24,8,brass);puff(32,24,9,13,oak);knob(32,11,brass);daisy(32,23,9);break;
    case 40:pair(32,()=>{button(17,44,5,10,b);puff(20,20,10,9,snow)});puff(32,34,25,13,butter);
      for(let x of [16,27,38])button(x,23,5,21,chocolate);puff(46,31,10,10,butter);arc(50,32,3,2,oak[1],0,.5);break;
    case 41:doubleDoor(b,wood,15);for(let x of [21,43]){star(x,28,8,butter[5],6,0,.87);star(x,28,6,tea[3],6,0,.87)}daisy(32,11,9);break;
    case 43:arc(32,29,25,16,wood[4],.5,1,2);for(let x of [10,21,32,43,54]){const y=40+x%3*5;chain(x,x===10||x===54?20:14,y-18);
      if(x%2)daisy(x,y,v);else star(x,y,6,butter[5],6,0,.86)}bloom(32,12,linen);break;
    case 44:tray();poly(jade[2],10,24,32,7,54,24,54,47,10,47);poly(sky[6],13,25,32,10,51,25,51,44,13,44);
      leafy(22,44);sprig(42,43);bloom(34,39,butter);daisy(31,24,9);l(wood[2],8,24,32,5,56,24);break
  }
}
function coatStand(v){
  const {m,a,b}=theme(v);tray(32,54,17,b);rod(32,50,32,8,b);
  pair(32,()=>{rod(18,12,32,25,b);knob(18,12)});
  if(v===12){button(16,21,17,29,butter);puff(23,19,10,6,butter);bar(23,25,2,wood[3],24);facet(45,25,4,8,sky)}
}
function vane(v){
  rod(31,54,31,11,brass);button(17,52,29,5,wood);l(wood[4],5,35,60,35);poly(brass[4],56,30,62,35,56,40);
  poly(brass[4],5,29,14,35,5,41);daisy(32,24,v,6);arc(31,23,14,14,brass[5]);knob(31,8)
}
function fountain(m) {
  tray(32,51,20,m);button(29,16,7,32,m);mortar(32,34,m);puff(32,22,13,6,m);oval(32,31,19,5,sky[4]);pair(32,()=>{arc(26,29,7,9,sky[6],.5,1,2);bar(18,29,2,sky[4],6)})
}

export function vending(v,tall=false){
  const {b,m,a}=theme(v);
  button(13,6,39,52,m,3);button(16,11,33,25,b);box(18,13,29,21,b[0]);
  for(let j=0;j<2;j++)for(let x=19;x<45;x+=7){button(x,15+j*10,5,8,[a,m,sky,brass][((x-19)/7+j)%4],1);bar(x,19+j*10,5,bone)}
  bar(16,37,33,b[1],2);box(19,42,24,9,coalM[0]);bar(21,48,20,brass[4]);knob(46,42);
  if(tall){button(9,2,46,10,linen);star(32,7,5,butter);bar(16,53,15,wood[5],2);daisy(47,8,v)}
  else{daisy(32,7,v);bar(24,47,12,linen[6],8);stitch(25,51,11,m[1])}
}
export function pennant(x,y,m=tea){
  bar(x,y,2,wood[1],13);poly(m[0],x,y,x+10,y+3,x,y+7);poly(m[4],x+1,y+1,x+8,y+3,x+1,y+5)
}
export function shavedIce(v=11){
  const {m,a}=theme(v);button(23,49,19,8,silver);
  puff(32,32,19,16,snow);mortar(32,37,sky);oval(32,26,21,11,sky[5]);puff(32,21,16,11,snow);
  oval(32,20,14,7,m[4]);
  for(let x=18;x<=46;x+=6)bar(x,21,4,m[4],6+x%5);star(32,42,6,bone);
  rod(43,20,53,6,wood);plum(28,12,ruby,6);sprig(32,12)
}
function landscape(x,y,v,h=22){
  at(x,y,()=>{
    poly(lake[1],-19,h,-19,h-7,-10,3,1,11,9,0,19,h-6,19,h);
    poly(lake[3],-16,h,-10,4,-6,h);poly(fern[3],-4,h,9,1,3,h);
    poly(snow[6],4,7,9,0,13,6,10,4,8,6);moon(-10,-4,6,butter);
    for(let xx of [-15,-8,1,13])poly(fern[1],xx-3,h,xx,h-8,xx+3,h)
  })
}
function weatherPane(t,d=0){
  const m=t?wood:sky;
  roundel(32,30,20,20,m,sky[4]);
  dial(32,30,16,brass,t);
  arc(32,30,13,12,t?ruby[3]:sky[4],.5,1,2);dot(32,30,m);
  pair(32,()=>button(12,42,6,11,brown()));
  if(d)pair(32,()=>{rod(15,22,6,45,wood);knob(15,22)});
  function brown(){return t?oak:silver}
}
function pagoda(m,b,v=13){
  button(29,9,6,41,b);
  button(18,21,29,21,m);bar(22,23,21,butter[5],16);
  for(let x of [26,36])bar(x,21,2,b[1],21);
  button(15,40,35,5,b);poly(b[1],7,23,20,15,32,8,44,15,57,23);
  poly(m[4],13,20,32,10,51,20);l(b[5],7,22,56,22);
  pair(32,()=>{chain(13,23,9);facet(13,34,2,4,brass)});
  button(21,49,23,8,b);miniature(32,16,v)
}
function fan(v){
  const {m,b,c,a}=theme(v);
  for(let j=-5;j<6;j++){
    const x=32+round(26*sin(j*.266)),y=32-round(23*cos(j*.266)),n=j%2?m:a;
    poly(b[1],x-4,y,x+4,y,32,54);poly(n[4],x-3,y+1,x+3,y+1,32,49);
    l(n[6],x,y+2,32,53);if(j%2)diamond(x,y+3,3,4,c[4])
  }
  crest(v,32,28);chain(32,50,5);knob(32,51);facet(32,58,2,4,m)
}
function lectern(v){
  const {m,b}=theme(v);
  pair(32,()=>rod(15,55,25,29,b));button(19,41,27,6,b);
  poly(b[1],12,11,49,7,57,35,6,41);poly(b[4],14,12,48,9,54,34,8,38);
  poly(linen[6],16,13,44,10,49,31,13,34);l(m[1],30,14,18,31,31,24,43,26,36,15);
  button(5,35,54,6,b);if(v===14)rod(44,16,53,32,wood);else letter(32,24)
}
function van(){
  button(4,23,36,26,pink);button(38,32,22,17,sky);poly(sky[2],38,23,50,23,58,36,38,36);
  poly(sky[6],41,25,49,25,54,34,41,34);button(3,43,58,5,ruby);
  wheel(16,48);wheel(47,48);letter(22,34);knob(57,40);button(19,17,13,6,silver)
}
function bambooBench(v) {
  const {b,m,a}=theme(v);
  pair(32,()=>button(12,32,6,21,b));button(10,24,5,22,b);button(49,24,5,22,b);
  for(let y of [22,29,36,42]){
    button(6,y,53,6,v===13?fern:b);
    for(let x of [13,36,50])bar(x+(y%3),y,2,wood[5],5)
  }
  if(v===13){pillow(20,32,linen);tinyCup(44,32,mint)}else{pillow(19,30,sky);daisy(43,18,15);vine(53,24,16)}
}
export function trainClock(){
  rod(12,50,12,5,wood);button(5,7,51,7,brass);arc(26,14,14,14,brass[4],.26,.52,3);chain(38,14,10);
  dial(38,34,18,lake);button(25,48,27,7,brown());star(38,52,5,butter);
  function brown(){return oak}
}
function station(v,k){
  const {b,m,a,c}=theme(v);
  switch((v-10)*9+k){
    case 0:button(11,21,43,32,linen);l(wood[3],12,21,32,6,51,21);for(let i=0;i<4;i++)letter(21+20*(i%2),20+12*floor(i/2),i%2?pink:linen);
      box(11,33,43,22,pink[5]);for(let x=14;x<54;x+=7)bar(x,33,2,pink[3],21);for(let y=38;y<53;y+=5)bar(11,y,43,pink[3],2);ribbon(31,34,ruby);break;
    case 1:button(13,15,39,37,ruby,5);poly(ruby[1],6,20,32,5,58,20);bar(10,18,46,ruby[5],2);box(18,24,29,6,ink);letter(33,33);knob(31,46,brass);break;
    case 2:scales(v);break;
    case 3:button(8,19,48,23,sky);button(17,5,30,21,linen);for(let y=10;y<20;y+=4)bar(21,y,22,wood[2]);button(5,20,55,6,coalM);
      button(8,30,49,23,pink);for(let x=13;x<54;x+=6)for(let y=34;y<47;y+=6)puff(x,y,2,2,linen);bar(22,47,20,bone,3);rod(8,24,2,13,brass);break;
    case 4:button(18,15,29,41,ruby);puff(32,12,17,7,ruby);button(13,13,39,6,ruby);button(13,51,39,7,oak);box(21,22,23,5,ink);daisy(32,37,v);break;
    case 5:lectern(v);break;
    case 6:doubleDoor(b,m);for(let j=0;j<4;j++)for(let n=0;n<3;n++){button(12+n*13,15+j*9,13,9,b);bar(15+n*13,17+j*9,7,linen[5],3);p(18+n*13,22+j*9,brass[4])}letter(41,41);break;
    case 7:arc(32,32,22,19,brass[4],0,1,3);pair(32,()=>{wing(20,32,sky);wing(25,26,snow)});letter(32,37);ribbon(32,21,ruby,0);break;
    case 8:van();break;
    case 9:canopyShop(ruby);crest(11,32,14);pair(32,()=>{bloom(10,29,snow);vine(10,34,12)});break;
    case 10:l(wood[5],5,9,32,16,60,7);for(let x of [15,32,49]){const y=x===32?33:26;chain(x,12,y-16);puff(x,y,8,13,x===32?ruby:pink);for(let j=-2;j<=2;j++)bar(x-6,y+j*4,13,ruby[2]);button(x-5,y+10,11,5,brass);chain(x,y+13,7)}break;
    case 11:shavedIce(v);break;
    case 12:button(12,18,41,35,ruby,4);button(9,13,47,9,linen);button(14,44,37,12,oak);
      for(let j=0;j<2;j++)for(let x=19;x<49;x+=8)knob(x,27+j*8,j?brass:pink);
      bar(21,46,23,ink,5);bar(29,49,12,linen[6],11);stitch(30,54,11,oak[3]);crest(11,32,12);break;
    case 13:wagon(v);break;
    case 14:vending(v,true);break;
    case 15:rod(8,48,27,28,wood);rod(47,32,54,49,wood);poly(m[0],4,11,18,10,31,33,60,34,59,45,23,44);poly(m[4],6,13,17,12,29,34,58,35,57,42,25,42);pillow(19,21,linen);daisy(38,38,v);break;
    case 16:roundel(32,32,25,23,coalM,ink);heart(32,33,pink);arc(32,32,19,17,pink[4],.48,1.37,2);arc(32,32,17,15,pink[6],.48,1.37);
      for(let x of [23,32,41])blink(x,22,lemon);sprig(32,18);spark(50,43);break;
    case 17:button(17,21,31,36,mint,6);button(25,12,15,12,silver);button(24,10,29,6,coalM);bar(20,28,25,pink[4],23);bar(22,24,2,bone,24);
      for(let x=25;x<43;x+=5)arc(x,31+x%4,2,2,snow[6]);daisy(32,42,v);knob(51,17);break;
    case 18:button(6,7,52,8,b);for(let x of [16,32,48]){arc(x,18,4,5,brass[4],.36,1.15,2);poly(x===32?butter[4]:m[4],x-7,23,x+7,23,x,54);l(m[0],x-4,23,x,55);bar(x-4,36,8,linen[5],3);facet(x+5,54,2,4,sky)}break;
    case 19:chain(32,4,50,wood);for(let y=12;y<=46;y+=17){button(22,y,21,6,wood);poly(wood[2],22,y+5,42,y+5,34,y+12,29,y+12);facet(32,y+6,3,6,sky)}break;
    case 20:weatherPane(false);tray(32,55,23,b);facet(32,10,5,8,mint);break;
    case 21:weatherPane(true,true);cloud(32,16);facet(31,39,3,5,sky);break;
    case 22:boots(31,42,butter);button(4,46,56,9,fern);puff(50,45,10,7,fern);puff(56,39,3,3,linen);p(56,39,ink);for(let x of [48,52,56])diamond(x,47,2,2,snow[5]);break;
    case 23:coatStand(v);break;
    case 24:canopy(32,26,butter);button(29,25,7,31,wood);pair(32,()=>{button(14,41,6,13,m);rod(16,46,8,29,m)});tray(32,55,24,m);break;
    case 25:button(8,9,49,46,lake);bar(13,12,38,sky[4],38);for(let x=16;x<51;x+=9){bar(x,12,2,b[4],37);facet(x+4,22+x%5*4,3,6,mint)}bar(11,31,39,b[4],3);button(6,48,53,7,b);break;
    case 26:at(-7,4,()=>boots(29,42,butter));button(43,8,13,44,silver);bar(45,25,9,sky[4],24);for(let y=12;y<46;y+=5)bar(44,y,y%2?7:5,ink);facet(37,14,3,7,sky);break;
    case 27:roundel(32,32,26,26,brass,sky[3]);arc(32,32,20,20,sky[6]);fish(26,25);at(39,39,()=>fish(0,0,snow),true);ovalDots(32,32,24,24,8,(x,y)=>dot(x,y));break;
    case 28:fan(v);break;
    case 29:mortar(32,38,mint);oval(32,29,20,6,fern[3]);arc(32,29,12,4,fern[5]);blade(32,29,12,-4,fern);rod(21,27,10,9,wood);break;
    case 30:mortar(32,40,jade);rod(31,30,48,10,wood);rod(32,28,39,19,oak);filigree(32,41,linen);break;
    case 31:bambooBench(v);break;
    case 32:poly(wood[0],5,31,32,5,59,31,47,53,16,53);poly(wood[3],9,31,32,9,55,31,45,50,17,50);
      button(14,30,37,21,b);spines(18,43,6,2);button(11,45,42,6,jade);daisy(32,20,v);break;
    case 33:for(let j=0;j<3;j++){const x=6+17*j;button(x,10+j%2*4,18,43,b);bar(x+2,15+j%2*4,14,linen[6],31);rod(x+7,43,x+10,20,jade);blade(x+8,30,7,-6,fern);daisy(x+7,39,13)}break;
    case 34:for(let x=11;x<50;x+=10){button(x,10+x%7,10,39,fern);bar(x+1,18,8,bone,24)}for(let y=27;y<39;y+=4)arc(32,y,20,6,sky[4],0,.5,2);button(10,46,44,7,wood);break;
    case 35:poly(b[1],3,32,61,32,47,48,16,48);poly(jade[4],6,33,58,33,45,45,18,45);rod(31,34,15,15,b);l(snow[5],16,14,15,10,20,8,19,5);moon(45,22,10,brass);break;
    case 36:button(9,9,47,45,oak);for(let y of [31,49]){spines(11,y,8,y%7);button(5,y,54,5,brass)}filigree(31,11);break;
    case 37:button(11,13,6,37,wood);button(9,11,31,6,brass);chain(37,13,10);bell(37,32);ribbon(37,24,fern,0);chain(37,41,8);knob(37,51);break;
    case 38:tray(32,52,16,b);button(28,27,9,23,wood);puff(32,32,11,11,butter);poly(wood[0],11,32,22,8,42,8,53,32);poly(tea[4],13,31,23,10,41,10,51,31);bar(15,26,33,brass[6],4);book(7,48,23,7,fern);break;
    case 39:for(let x of [14,32,50])rod(32,34,x,54,b);puff(32,23,17,16,lake);arc(32,23,21,20,brass[4],.39,1.13,2);arc(32,23,8,16,fern[4]);arc(32,23,16,4,mint[5]);spark(21,14);break;
    case 40:ladder(true);break;
    case 41:lectern(v);break;
    case 42:button(10,33,44,25,b);drawer(13,37,37,15,wood);horn(35,17);break;
    case 43:casement(14,1);spines(12,51,6,2);feather(38,48,brass);break;
    case 44:pair(32,()=>button(10,12,6,39,b));button(5,12,54,6,b);button(5,48,54,7,b);book(18,38,30,11,tea);button(12,28,40,8,b);rod(31,10,31,29,silver);button(19,6,26,6,brass);break
  }
}

function tripod(x=32,y=27) {
  for(let a of [-19,0,19])rod(x+a,54+(a===0?4:0),x,y,oak);
  knob(x,y,brass)
}
function scope(v,wall=false){
  if(wall){roundel(22,33,17,17,brass,lake[1]);button(7,47,49,6,wood);daisy(22,40,v)}
  else tripod();
  rod(8,39,53,12,brass);poly(coal,14,30,44,7,57,23,22,37);
  poly(lake[3],16,30,44,9,54,23,22,36);l(sky[5],19,30,43,12);
  rod(26,24,32,33,brass);rod(43,8,54,25,brass);puff(51,15,6,8,iris);
  spark(52,12);knob(31,32,brass)
}
function meteor(x,y){
  at(x,y,()=>{
    poly(coal,-16,4,-5,-11,6,-12,16,-3,11,10,-5,14);
    poly(iris[3],-13,4,-5,-10,6,-11,13,-4,-5,10);
    poly(lake[3],12,-3,9,9,-4,12);poly(iris[5],-13,4,-5,-10,5,-11);
    diamond(-4,0,4,4,iris[1]);diamond(6,-3,3,3,iris[2]);l(brass[6],-8,7,0,4,4,8,13,-3);spark(5,7)
  })
}
function observatory(v,k){
  const {m,a,b,c}=theme(v);
  switch((v-15)*9+k){
    case 0:chain(31,5,13);bell(32,25,snow);daisy(32,24,15);chain(32,34,10);button(25,39,15,19,sky);feather(27,55,linen);break;
    case 1:banner(v);landscape(32,25,v);stitch(14,48,37,tea[3]);for(let x=10;x<=54;x+=5)chain(x,53,6);break;
    case 2:pair(32,()=>{bar(25,35,3,wood[4],16);button(20,49,11,5,brass)});arc(9,31,5,5,brass[5],0,1,3);rod(9,32,25,32,brass);
      puff(31,33,16,12,sky);puff(41,22,11,11,sky);bar(44,18,2,ink,4);p(45,18,white);poly(butter[4],50,20,58,23,50,26);wing(35,36,lake);sprig(41,13);break;
    case 3:button(29,38,7,14,wood);tray(32,52,18);roundel(32,32,24,11,brass,wood[5]);
      ovalDots(32,32,20,8,16,(x,y)=>p(x,y,oak[2]));poly(wood[0],27,31,43,12,44,32);poly(brass[4],31,30,42,16,42,31);daisy(24,20,v);break;
    case 4:bambooBench(v);break;
    case 5:pair(32,()=>{rod(9,48,24,27,wood);rod(9,27,24,48,wood)});seats(4,27,57,13,fern,b);bar(11,39,44,wood[4],3);pillow(15,25,linen);book(35,24,18,8,sky);daisy(48,29,v);break;
    case 6:arc(32,36,27,17,wood[3],.03,.47,5);rod(18,49,22,26,b);rod(40,50,45,29,b);rod(14,10,20,33,wood);
      seats(13,31,38,14,fern);pillow(23,24,sky);button(42,24,6,16,b);daisy(22,36,v);break;
    case 7:button(14,20,36,34,wood);poly(oak[1],7,25,32,4,57,25);poly(tea[3],9,23,32,7,55,23);arc(32,32,9,9,b[0],0,1,8);
      button(10,51,45,5,b);daisy(32,33,v);sprig(14,51);break;
    case 8:vane(v);wing(30,22,lake);star(31,37,4,lemon);break;
    case 9:roundel(32,25,17,22,wood,sky[2]);fountain(mint);bloom(32,15,pink,8);break;
    case 10:chain(32,4,10);l(wood[5],6,20,32,12,58,20);for(let x of [13,32,51]){let y=x===32?44:29;chain(x,17,y-17);bloom(x,y,x===32?pink:snow,6);facet(x,y+9,3,6,a)}break;
    case 11:tray(32,47,26,jade);roundel(32,41,24,11,sky,mint[4]);lotus(32,40,snow,fern,3);spark(32,25);break;
    case 12:puff(27,39,18,17,pink);bloom(27,41,snow,6);button(21,16,13,10,brass);arc(39,22,10,10,brass[5],.5,1.12,2);puff(49,30,10,7,iris);
      for(let i=0;i<4;i++)bar(42+i*4,26,1,iris[1],9);button(17,12,15,6,brass);blink(10,12);blink(7,18);break;
    case 13:pair(32,()=>button(14,40,7,16,b));lotus(32,39,linen,jade,4);puff(32,42,24,9,pink);arc(32,41,21,7,white,0,.5);sprig(14,36);bloom(32,44,snow);break;
    case 14:pagoda(jade,wood,16);break;
    case 15:tray(32,54,16,b);mortar(32,36,jade);lotus(32,45,snow,jade,0);for(let x of [25,39,32])flame(x,x===32?21:28);break;
    case 16:banner(v);lotus(32,43,pink,fern,1);blade(26,43,-9,-21,fern,3);bloom(47,15,pink,3);break;
    case 17:button(26,12,13,32,linen);flame(32,15);lotus(32,51,pink);tray(32,55,14,brass);break;
    case 18:chartFrame(iris,b);l(sky[5],14,44,31,31,48,22);l(pink[5],16,44,37,32,51,29);star(24,37,9,butter);puff(44,37,5,4,jade);spark(23,22);break;
    case 19:chartFrame(lake,wood);meteor(31,30);bar(22,44,21,brass[6],6);stitch(24,46,18,b[1]);break;
    case 20:tripod();meteor(32,26);arc(32,26,24,10,brass[5],0,1,2);arc(32,26,13,22,sky[5],0,1,2);knob(19,25);knob(56,26);break;
    case 21:button(4,22,57,22,wood);button(10,16,35,33,iris,1);bar(3,27,58,linen[6],11);
      for(let x=5;x<60;x+=3)bar(x,29,1,x%2?ink:sky[3],x%2?5:8);button(25,12,11,40,brass);star(30,21,5,snow);break;
    case 22:tripod(32,35);tray(32,33,18,brass);meteor(32,16);spark(19,10);break;
    case 23:scope(v);break;
    case 24:button(9,9,46,39,b);box(13,12,38,23,lake[1]);arc(31,23,14,9,jade[4]);l(mint[5],18,20,31,27,41,21);star(36,23,6,lemon);
      button(4,39,56,14,iris);for(let x=8;x<36;x+=5)for(let y of [42,47])bar(x,y,4,jade[5],2);knob(49,46);break;
    case 25:chain(32,4,13);arc(32,31,26,15,brass[4],.5,1,2);for(let x of [8,20,32,44,56]){
      const y=[36,41,48,37,45][[8,20,32,44,56].indexOf(x)];chain(x,x===8||x===56?23:17,y-19);star(x,y,7,butter[5]);spark(x,y)
    }moon(32,17,9,snow);break;
    case 26:button(8,12,29,40,wood);button(13,9,17,8,brass);for(let x=19;x<=38;x+=5)button(x,17,6,31,b);roundel(45,33,14,15,brass,sky[3]);roundel(45,33,10,10,coalM,iris[2]);glint(38,27);knob(12,40);break;
    case 27:chain(32,3,15);arc(32,32,20,20,silver[5],0,1,2);facet(32,31,12,20,jade);for(let x of [14,50]){chain(x,40,8);facet(x,51,3,6,iris)}spark(32,26);break;
    case 28:button(4,10,56,6,brass);pair(32,()=>{poly(jade[1],6,16,26,16,12,34,24,54,6,54);poly(mint[4],9,16,20,16,10,34,18,51,7,52);
        ribbon(13,35,iris,0)});chain(32,14,13);moon(32,34,11,brass);break;
    case 29:jar(32,34,mint,lake);for(let i=0;i<4;i++)l([sky[5],iris[5],jade[5],pink[5]][i],18,39+i,27,28+i,36,37+i,46,25+i);glint(22,28);spark(38,23);break;
    case 30:tray(32,53,22,lake);poly(iris[2],32,6,55,47,10,47);poly(jade[5],32,6,31,43,10,47);poly(sky[6],32,6,38,38,31,45);
      l(white,6,35,41,29,59,18);l(pink[4],40,31,59,26);l(jade[4],40,32,58,36);break;
    case 31:tray(32,53,19,coalM);rod(32,53,32,12,b);arc(32,27,21,24,silver[5],.25,1.25,2);facet(32,29,14,23,mint);star(32,27,9,white);spark(19,35);break;
    case 32:for(let j=0;j<3;j++){let x=7+17*j,y=j===1?6:13;button(x,y,17,43,b);bar(x+2,y+2,13,sky[4],38);facet(x+8,y+19,7,16,j%2?iris:mint);bar(x+1,y+20,15,snow[6])}break;
    case 33:button(8,17,48,37,lake);button(4,12,56,9,b);button(4,49,56,8,b);box(19,27,26,22,coal,4);
      pair(32,()=>{facet(14,34,5,15,mint);facet(12,15,5,5,sky)});for(let x of [25,39,32])flame(x,47,x===32?iris:sky);crest(v,32,14);break;
    case 34:fan(18);break;
    case 35:for(let j=-2;j<=2;j++){let x=32+j*7;const y=50+abs(j)*3;l(j%2?iris[4]:jade[4],x,22,x-3,34,x+3,41,x,y);facet(x,y,3,5,j%2?pink:sky)}
      puff(32,23,22,16,jade);for(let x=14;x<53;x+=9)puff(x,29,5,5,iris);glint(18,14);spark(39,13);break;
    case 36:chartFrame(sky,brass);button(24,4,17,15,brass);l(brass[5],13,42,20,25,31,36,37,21,46,30);for(let [x,y] of [[13,42],[20,25],[31,36],[37,21],[46,30]])spark(x,y);break;
    case 37:scope(v,true);break;
    case 38:roundel(24,29,19,20,brass,sky[0]);star(24,29,16,brass[4],8);star(24,29,12,sky[3],8);button(36,18,6,29,b);roundel(44,36,15,16,m,sky[1]);star(44,36,12,silver[4],4);daisy(23,29,v);break;
    case 39:rod(12,37,33,8,brass);rod(33,8,53,37,brass);arc(33,25,24,24,wood[2],.07,.43,5);arc(33,25,24,24,brass[5],.07,.43,2);rod(32,9,23,52,wood);rod(32,18,50,10,brass);knob(33,9);break;
    case 40:button(17,7,30,41,b);for(let j=0;j<3;j++){const y=17+j*15;oval(32,y,23,8,wood[2]);oval(32,y-2,23,8,sky[3]);if(j===0)daisy(32,y-2,v);if(j===1)for(let x of [18,31,44])button(x,y-6,9,9,brass);if(j===2)book(22,y-5,21,8,iris);pair(32,()=>bar(14,y-6,2,brass[4],14))}button(23,53,19,5,brass);break;
    case 41:doubleDoor(b,m);for(let j=0;j<4;j++)drawer(11,17+8*j,43,9,b);poly(wood[5],11,8,50,8,57,24,6,24);arc(32,16,13,6,sky[2]);star(32,16,6,sky[4]);break;
    case 42:pair(32,()=>button(8,8,6,49,b));for(let x=15;x<51;x+=4)bar(x,12,2,x%3?brass[4]:sky[5],38);
      button(8,8,48,6,wood);button(7,49,50,6,wood);box(16,17,33,22,sky[1]);daisy(32,28,19);spark(24,21);spark(44,33);rod(19,46,54,36,brass);break;
    case 43:rod(13,10,13,53,silver);rod(13,10,55,10,silver);arc(13,10,41,41,silver[4],0,.25,5);arc(13,10,35,35,sky[4],0,.25);rod(13,10,46,44,brass);star(20,18,6,brass);break;
    case 44:tray(32,54,18,b);button(29,24,7,26,brass);for(let j=0;j<3;j++)arc(32,21+6*j,15+j*6,6+j,brass[5]);puff(32,22,11,11,butter);
      for(let [x,y,n]of [[14,22,sky],[42,15,iris],[51,38,mint],[29,40,tea]])puff(x,y,5,5,n);spark(11,10);break
  }
}

export function paint(index){
  if(index<280||index>=780)return false;
  const v=floor((index-280)/25),k=keys.indexOf((index-280)%25);
  if(k===-1)return false;
  const fn=[bakery,greenhouse,station,observatory][floor(v/5)];if(!fn)return false;
  layer(()=>fn(v,k));
  return true
}
