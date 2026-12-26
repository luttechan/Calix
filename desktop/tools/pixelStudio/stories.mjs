import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial,horn} from "./hearth.mjs";
import {rod,sword,lotus,compass,jar,mug,letter,basket,bell,waveCup,parasol,boots,canopy,watering} from "./rewards.mjs";
import {theme,daisy,miniature,crest,pillow,table,chair,stool,seats,casement,spines,drawer,tinyCup} from "./furniture.mjs";
import {pennant,vending,wheel,shavedIce,trainClock,canopyShop,mortar,grille,tray,cake} from "./specials.mjs";
function whale(x,y,m) {
  at(x,y,()=>{
    poly(m[1],8,0,22,-2,19,-14,27,-9,30,-13,28,0,18,9,5,11);
    poly(m[4],8,0,24,-1,21,-12,26,-7,29,-11,26,-2,20,5,10,6);
    puff(-5,0,21,14,m);oval(-5,6,18,7,snow[5]);arc(-5,1,19,8,m[1],.15,.48);
    oval(-16,0,2,2,ink);p(-16,-1,white);bar(-20,3,4,pink[4]);
    blade(-1,3,10,6,m,4);glint(-14,-10)
  })
}
function tinyRabbit(m=snow){bun(33,18,m);oval(33,29,10,7,m[4]);puff(29,32,4,4,m);puff(37,32,4,4,m);ribbon(33,25,pink,0)}
function orb(x,y,w,m){puff(x,y,w,w,sky);arc(x,y,w-1,w-1,m[6],.43,.92);spark(x-2,y-3)}
function draw(i){
  switch(i){
    case 780:
      pair(32,()=>chain(17,5,13));button(5,16,55,32,wood);box(8,19,49,25,linen[5]);stitch(11,42,42,oak[3]);
      bun(22,32,linen);puff(43,31,9,6,wood);l(bone,38,30,41,26);l(bone,43,30,46,26);ribbon(32,46,pink);break;
    case 781:
      tray(32,50,23,wood);pair(32,()=>puff(22,19,6,14,wood));button(14,19,37,29,wood,5);puff(32,24,20,11,brass);oval(32,34,16,11,linen[5]);
      for(let x of [25,39]){oval(x,32,2,2,ink);bar(x-2,35,4,blush)}l(ink,29,37,32,39,35,37);spark(55,16);break;
    case 782:
      button(39,4,11,22,oak);button(36,6,17,5,tea);button(11,21,42,35,tea);
      for(let j=0;j<5;j++)for(let x=10;x<51;x+=14)button(x+j%2*3,18+6*j,13,6,j%2?tea:wood);
      puff(32,39,17,14,oak);box(17,35,31,15,oak[0]);flame(31,40);button(7,48,51,9,brass);
      for(let x of [24,40]){puff(x,44,8,4,wood);bar(x-2,42,5,bone)}break;
    case 783:
      roundel(32,32,27,24,wood,brass[5]);
      for(let x=15;x<49;x+=9)for(let y=16;y<49;y+=8)button(x,y,8,8,brass);
      button(26,24,14,11,butter);plum(43,41,ruby,6);blade(43,34,8,-4,fern);
      break;
    case 784:
      button(7,12,51,41,lake);bar(11,17,42,sky[6],31);for(let j=0;j<4;j++)l(lake[5],12,19+j*8,52,19+j*8);
      l(ruby[3],14,23,35,23,46,34,46,43);l(fern[3],16,43,16,37,27,37,27,21,34,15);
      for(let [x,y]of [[16,37],[27,23],[46,34],[27,37],[35,23]])knob(x,y,sky);
      cloud(36,11,snow);facet(20,19,3,6,sky);break;
    case 785:
      rod(20,26,8,6,silver);button(9,20,47,30,fern,6);
      for(let x of [19,45]){puff(x,21,7,8,fern);oval(x,21,6,5,linen[6]);oval(x,21,2,4,ink);p(x,19,white)}
      grille(14,32,22,13);knob(45,36,brass);knob(45,43,sky);bar(26,28,12,fern[0]);break;
    case 786:
      for(let y of [26,33,41])button(6,y,53,7,wood);
      pair(32,()=>button(12,44,6,11,lake));button(9,8,4,33,lake);button(6,6,18,11,mint);bar(9,9,12,bone,3);
      for(let x of [24,34,45])facet(x,18+x%3,3,6,sky);book(32,37,16,7,sky);break;
    case 787:
      for(const [x,y,w,h]of [[18,36,14,11],[30,24,15,10],[43,35,17,13],[29,39,15,10]])oval(x,y,w,h,sky[4]);
      arc(28,34,11,6,white);arc(28,34,18,10,mint[6],.38,1.1);facet(30,20,4,7,sky);spark(49,31);break;
    case 788:
      chain(32,4,9);roundel(32,24,17,16,mint,sky[4]);fish(33,24);glint(20,15);chain(32,40,7);button(23,43,18,17,linen);daisy(32,51,13);break;
    case 789:shavedIce(5);fish(32,44,ruby);break;
    case 790:
      canopyShop(tea);button(6,38,53,17,wood);button(3,36,57,7,brass);for(let x of [14,26,38,50]){
        bar(x,27,2,wood[4],11);puff(x,29,5,6,ruby);glint(x-4,25)
      }letter(32,46);break;
    case 791:
      puff(32,34,28,20,jade);arc(32,33,25,16,snow[5]);fish(32,34,ruby);for(let [x,y]of [[18,28],[20,40],[39,21],[45,42]])bloom(x,y,linen,2);break;
    case 792:
      button(6,13,53,40,oak);for(let j=0;j<3;j++)for(let k=0;k<2;k++){
        button(10+j*15,17+k*14,14,13,wood);bar(11+j*15,20+k*14,12,ink,6)
      }
      button(4,44,57,8,wood);letter(28,24);feather(41,41,ruby);ribbon(18,45,ruby,0);break;
    case 793:
      puff(41,21,15,15,tea);puff(38,23,10,9,brass);puff(26,30,11,12,wood);puff(24,19,13,11,tea);
      pair(24,()=>{diamond(17,10,4,6,tea[3]);p(19,19,ink)});knob(24,22,chocolate);
      button(12,35,34,20,lake);button(17,31,23,7,brass);bar(23,40,11,linen[5],10);feather(38,34,sky);break;
    case 794:
      for(let x of [14,49]){wheel(x,45,12);oval(x,45,8,8,wood[4]);arc(x,45,6,6,sky[6]);knob(x,45)}
      l(tea[4],14,45,25,29,43,29,32,45,14,45,25,29,32,45);rod(49,45,43,19,ruby);rod(25,29,21,21,tea);button(14,20,15,5,oak);letter(47,29);blade(43,23,7,-12,tea);break;
    case 795:
      carpet(6,12,52,40,linen);poly(linen[3],11,17,32,40,53,17);poly(bone,11,16,32,33,53,16);heart(32,33,ruby);bloom(47,42,tea,4);break;
    case 796:rainbow(32,34,28);dial(32,37,18,sky);cloud(16,42,snow);cloud(48,43,snow);spark(21,11);break;
    case 797:
      tray(32,51,23);arc(32,28,20,20,snow[4],.5,1,3);pair(32,()=>bar(12,28,3,sky[5],20));knob(32,7);cloud(32,29);for(let x of [23,32,41])facet(x,39,2,4,sky);break;
    case 798:
      whale(30,24,sky);pair(30,()=>chain(17,35,12));button(13,45,34,9,wood);for(let x of [19,29,39])knob(x,49,brass);pennant(45,22,tea);spark(10,10);break;
    case 799:
      oval(32,33,29,21,mint[2]);arc(32,33,26,18,snow[4]);whale(30,32,sky);spark(38,18);blink(50,44);break;
    case 800:trainClock();moon(39,32,8,sky);star(37,54,4,lemon);break;
    case 801:
      button(7,37,50,10,lake);button(9,15,21,26,sky);bar(12,18,14,snow[6],12);
      button(26,27,29,14,lake);button(42,12,9,18,wood);button(40,11,13,5,brass);
      wheel(19,46,9);wheel(41,46,7);wheel(54,46,5);cloud(31,9,snow);star(34,34,6,butter);bar(5,12,28,brass[4],4);break;
    case 802:vending(19,false);moon(29,20,9,brass);star(43,16,5,bone);break;
    case 803:roundel(32,32,28,22,lake,sky[1]);moon(32,32,16,linen);arc(32,32,29,9,brass[4],.48,1.47,2);puff(48,39,5,5,iris);spark(29,26);break;
    case 804:rod(44,21,23,38,wood);poly(silver[0],4,58,12,33,23,27,36,40,28,52);poly(silver[5],6,55,14,34,24,29,33,39);poly(lake[4],6,55,31,37,27,50);poly(tea[4],30,32,42,10,54,22);sprig(48,17);break;
    case 805:watering(32,36,jade,1);break;
    case 806:rod(10,54,29,35,coalM);rod(21,44,53,10,iris);rod(19,40,48,8,pink);rod(24,46,55,13,sky);l(white,25,38,51,11);star(26,38,8,butter[5]);spark(48,15);break;
    case 807:button(4,16,57,33,lake);button(8,18,49,27,sky);bar(11,20,27,linen[6],23);moon(24,31,10,iris);bar(40,19,2,bone,25);for(let x=44;x<56;x+=3)bar(x,23,x%2?1:2,lake[0],17);star(42,43,7,lemon);break;
    case 808:parasol(fern,2);break;
    case 809:arc(36,11,9,8,brass[5],0,1,3);chain(36,19,6);boots(33,50,butter);break;
    case 810:rod(9,55,19,22,wood);arc(34,24,17,18,wood[5],.48,1.03,2);bar(51,23,1,snow[5],22);moon(49,47,10,butter);knob(15,39,brass);spark(38,23);break;
    case 811:lotus(32,37,pink);poly(snow[1],2,30,32,39,62,30,45,52,19,52);poly(snow[5],4,32,32,40,20,50);poly(iris[5],20,50,58,33,44,50);break;
    case 812:rod(8,56,45,19,lake);poly(lake[1],14,47,22,21,53,5,48,24,39,30,42,31,25,42);
      poly(sky[4],18,42,24,23,51,8,32,30);poly(iris[4],20,44,50,10,46,23);l(bone,14,49,40,20,51,10);band();break;
    case 813:book(13,12,37,42,fern);button(11,9,38,41,oak);box(15,13,30,32,tea[1]);bar(30,11,5,pink[4],46);ribbon(32,32,pink,2);filigree(30,20);break;
    case 814:
      rod(14,56,31,24,wood);
      for(let j=0;j<4;j++){const a=j*PI*.5,P=(x,y)=>[32+round(x*cos(a)-y*sin(a)),27+round(x*sin(a)+y*cos(a))];poly([ruby,tea,butter,pink][j][4],32,27,...P(0,-23),...P(17,-13));poly(bone,32,27,...P(0,-23),...P(7,-14))}knob(32,27);break;
    case 815:compass(32,32,23,wood,tea,1);oval(33,30,8,8,butter[5]);for(let y of [30,34,38])bar(18,y,29,ruby[3],2);star(32,14,4,bone);break;
  }
  function band(){rod(14,39,23,48,brass);spark(39,15)}
}
function stage(i){
  switch(i){
    case 816:
      button(7,12,50,41,coalM,6);l(pink[4],16,25,16,15,24,21,41,21,49,15,49,32,41,44,21,44,15,36,16,25);
      l(pink[6],17,25,17,18,23,22,42,22,48,17,48,31,41,43,21,43,16,36,17,25);pair(32,()=>{bar(23,27,3,mint[5],6);bar(9,32,12,pink[4]);bar(10,36,11,pink[4])});heart(32,35,ruby);spark(49,15);break;
    case 817:
      button(6,17,53,33,wood);button(7,13,51,33,ruby);roundel(29,28,16,14,coalM,ink);arc(29,28,10,9,silver[2]);
      puff(29,28,5,4,ruby);rod(51,21,38,33,silver);knob(51,21);plum(49,38,ruby,5);button(10,48,9,5,oak);button(45,48,9,5,oak);break;
    case 818:
      puff(32,25,21,21,wood);button(11,23,43,35,wood);puff(32,25,18,18,pink);roundel(32,25,15,14,brass,sky[2]);oval(32,28,8,6,pink[5]);
      for(let x of [23,29,35,41])oval(x,20+(x%3),2,3,pink[5]);
      grille(16,39,33,15);for(let x of [19,28,37,46])dot(x,44,brass);button(9,55,47,5,pink);break;
    case 819:
      carpet(4,14,56,36,coalM,brass);for(let x=10;x<55;x+=5)bar(x,21,4,bone,22);for(let x of [13,18,28,33,38,48,53])bar(x,21,3,ink,13);heart(32,16,ruby);break;
    case 820:
      button(4,15,57,34,tea);box(9,20,47,24,lake[1],4);for(let x=9;x<57;x+=6){blink(x,18);blink(x,46)}
      pair(32,()=>{rod(19,40,14,28,pink);rod(17,35,22,30,ruby);blade(20,38,5,-4,tea)});
      star(32,31,10,butter);spark(32,28);break;
    case 821:
      puff(32,23,23,15,pink);for(let i=-2;i<=2;i++)puff(32+8*i,23+3*abs(i),6,15,pink);
      oval(32,38,25,10,grape[2]);puff(32,42,24,13,pink);oval(32,38,23,8,iris[3]);
      puff(32,32,10,10,snow);glint(26,27);ribbon(32,49,grape,0);break;
    case 822:
      for(let x of [14,23,32,41,50]){l(iris[5],x,37,x-3,48,x+1,54);dot(x+1,55)}
      puff(32,24,22,16,iris);puff(32,35,25,11,sky);pillow(32,30,pink);for(let x of [14,23,32,41,50])puff(x,40,6,5,iris);spark(24,20);break;
    case 823:
      poly(iris[1],2,16,26,24,32,14,38,24,62,16,47,34,33,43,42,56,30,50,29,43,17,34);
      poly(sky[3],6,19,26,26,32,16,39,26,57,20,44,33,32,42,20,33);
      poly(iris[4],20,28,31,18,32,40);star(32,30,7,snow[6]);pair(32,()=>blink(17,27));break;
    case 824:moon(32,31,25,butter,.04);puff(32,31,16,16,jade);bun(32,33,snow);cloud(32,50);spark(45,15);break;
    case 825:mortar(32,38,iris);rod(32,31,49,10,brass);for(const [x,y] of [[23,16],[32,24],[20,26],[43,28],[24,41]])star(x,y,5,butter);spark(32,14);break;
    case 826:
      button(14,23,36,26,wood);poly(lake[1],9,27,34,7,56,27);poly(iris[4],12,26,34,10,51,26);
      box(20,30,10,17,wood[1]);bar(34,30,10,sky[6],9);
      arc(45,39,14,14,brass[4],0,1,4);ovalDots(45,39,12,12,8,(x,y)=>l(wood[4],45,39,x,y));knob(45,39,brass);
      cloud(18,47,snow);cloud(46,53,sky);break;
    case 827:roundel(32,32,26,21,jade,mint[4]);arc(32,32,21,16,snow[6]);moon(32,30,15,linen);
      for(const [x,y] of [[36,22],[41,31],[38,40]])bloom(x,y,pink,4);spark(23,28);break
  }
}
export function paint(i){
  if(i<780||i>827)return false;
  layer(()=>i>=816?stage(i):draw(i));
  return true
}
