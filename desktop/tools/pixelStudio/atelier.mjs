import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial,horn} from "./hearth.mjs";
import {rod,sword,lotus,compass,jar,mug,letter,basket,bell,waveCup,parasol,boots,canopy,watering} from "./rewards.mjs";
import {theme,daisy,miniature,crest,pillow,table,chair,stool,seats,casement,spines,drawer,tinyCup} from "./furniture.mjs";

// Collectible terraria are tiny habitats, drawn under a glass shell.
function cloche(v){
  const {m,a,b,c,d,e,u}=theme(v);
  const x=32,y=48,k=16+u;
  function shape(color,t){
    let r=k-t;
    if(d===0){box(x-r,15+t,r*2+1,35-t,color,4);oval(x,16+t,r,6,color)}
    if(d===1){oval(32,32,r+2,r+1,color);bar(24,42,17,color,7)}
    if(d===2){poly(color,11+t,32,20+t,16+t,43-t,16+t,53-t,32,44-t,51-t,20+t,51-t)}
    if(d===3){poly(color,13+t,50,13+t,24+t,32,7+t,51-t,24+t,51-t,50)}
    if(d===4){oval(x,26,r,r-3,color);bar(x-r,26,2*r+1,color,23)}
  }
  layer(()=>{
    shape(b[0],0);shape(sky[5],1);
    mask(()=>shape(lake[1],2),()=>{
      bar(9,27,46,lake[2],22);bar(11,32,41,lake[3],18);
      oval(32,48,23,9,b[1]);oval(32,45,20,6,fern[3]);oval(32,44,16,5,fern[4]);
      sprig(22,42);sprig(45,41);
      if(v===0){rod(32,43,30,26,wood);for(let [x,y]of [[26,24],[36,25],[32,19]]){puff(x,y,7,6,fern);bloom(x,y,linen)}plum(32,29,ruby,3)}
      if(v===1){oval(32,34,14,9,jade[1]);oval(32,33,13,8,mint[3]);blade(29,31,-8,-10,fern);daisy(32,34,1,6)}
      if(v===2){for(let x of [22,32,42]){button(x-3,33,7,10,linen);puff(x,33-(x%3),6,5,grape);dot(x-1,30,linen)}}
      if(v===3){daisy(30,36,3);bar(23,25,17,oak[1],4);terracotta(32,28,7,7,wood);blade(32,20,8,-3,jade)}
      if(v===4){bun(32,29,linen);daisy(32,39,4,4)}
      if(v===5){rainbow(32,32,15);cloud(26,37,snow);cloud(42,39,snow);star(34,25,6,butter)}
      if(v===6){for(let x of [20,31,42]){stem(x,43,1,14-x%3);daisy(x,30,6)}bloom(29,19,pink,4)}
      if(v===7){daisy(31,36,7);puff(39,39,6,4,tea);daisy(28,23,15)}
      if(v===8){puff(29,36,8,7,snow);daisy(38,28,8);sparkle(26,21,sky)}
      if(v===9){for(let x of [26,37])star(x,22,7,butter[5],6,-.25,.86);daisy(33,32,9);bloom(26,38,linen)}
      if(v===10){button(29,26,5,16,b);button(22,22,19,11,ruby,4);bar(25,25,13,ink,2);daisy(36,39,v)}
      if(v===11){for(let x of [23,32,41]){plum(x,40-x%3,ruby,4);daisy(x,28-x%6,v)}}
      if(v===12){cloud(32,23,snow);for(let x of [22,34,43])facet(x,34+x%6,2,5,sky)}
      if(v===13){oval(32,40,22,10,mint[4]);arc(32,37,14,8,sky[5]);fish(32,36);moon(31,20,6,snow)}
      if(v===14){spines(22,43,4,6);book(23,23,21,6,tea);feather(23,24,brass)}
      if(v===15){poly(fern[1],12,43,31,16,46,44);poly(fern[4],12,43,31,16,29,40);
        poly(snow[5],26,24,31,16,36,26,31,23);daisy(38,24,15)}
      if(v===16){oval(32,42,21,7,jade[3]);lotus(32,42,pink)}
      if(v===17){arc(33,33,16,8,sky[4]);star(33,32,10,iris[5]);l(brass[6],32,31,46,16);puff(23,32,4,4,tea)}
      if(v===18){for(let x of [22,31,42])facet(x,30+x%5,5,x===31?15:9,x%2?jade:iris);spark(39,23)}
      if(v===19){star(32,31,14,brass[3],8);puff(32,31,9,9,iris);arc(32,33,14,4,brass[5],0,.5,2)}
    });
    if(d===0){button(15,8,35,7,b);knob(32,6)}
    if(d===1){button(23,10,19,8,b);button(25,6,15,7,wood)}
    if(d===2){button(19,12,27,5,brass);arc(32,13,9,9,m[5],.5,1,2);pair(32,()=>l(nc(v),12,32,23,32,29,17))}
    if(d===3){pair(32,()=>{rod(10,24,32,6,b);bar(13,23,3,b[4],27)})}
    if(d===4){knob(32,9,b);arc(32,25,k-2,k-5,white,.54,.73)}
    button(9+u,48,47-2*u,8,b);button(13+u,55,39-2*u,4,a);
    if(e===0)ribbon(32,52,m,0);
    if(e===1)pair(32,()=>bloom(16,51,a));
    if(e===2)filigree(32,51,brass);
    if(e===3){facet(32,52,4,7,a);spark(49,36)}
    glint(17,23);bar(17,28,1,snow[5],5);blink(44,19)
  })
  function nc(v){return v===12?lake[5]:brass[4]}
}
function mosaic(v){
  const {m,a,b,c,d,e,u}=theme(v);
  const w=26+(e===1?3:0),h=19+u;
  function outline(color,t){
    if(d===0)box(32-w+t,32-h+t,2*(w-t)+1,2*(h-t)+1,color,2+e);
    else if(d===1)oval(32,32,w-t,h-t,color);
    else if(d===2)poly(color,3+t,32,18+t,9+t,46-t,9+t,61-t,32,46-t,55-t,18+t,55-t);
    else if(d===3)box(32-w+t,32-h+t,2*(w-t)+1,2*(h-t)+1,color,10-t);
    else diamond(32,32,30-t,26-t,color)
  }
  layer(()=>{
    outline(b[0],0);outline(a[4],1);outline(b[2],3);
    mask(()=>outline(m[1],4),()=>{
      for(let j=-4;j<=4;j++)for(let k=-5;k<=5;k++){
        const x=32+6*k,y=32+6*j,delta=abs(j)+abs(k);
        const tile=[m,a,c,b][[delta%4,abs(k)%3,abs(j)%3,(delta+abs(j*k))%4][e]];
        if(e===0)diamond(x,y,5,5,tile[4]);
        if(e===1)box(x-2,y-2,5,5,tile[4],1);
        if(e===2){poly(tile[4],x-2,y+2,x+2,y-2,x+2,y+2);poly(tile[3],x-2,y+2,x-2,y-2,x+1,y-2)}
        if(e===3)star(x,y,4,tile[4],4);
        p(x-1,y-1,tile[5])
      }
    });
    roundel(32,32,12,11,b,linen[6]);arc(32,32,9,8,m[3]);daisy(32,32,v);
    if(e===0)pair(32,()=>{button(9,30,4,6,b);dot(11,32)});
    if(e===1)pair(32,()=>bloom(8,32,a,3));
    if(e===2)pair(32,()=>{ribbon(13,33,a,0)});
    if(e===3)pair(32,()=>facet(10,32,4,6,m));
  })
}
function paw(x,y,m=tea) {
  oval(x,y+2,4,3,m[5]);for(let i=-1;i<=1;i++)oval(x+i*4,y-3+abs(i),1,2,m[5])
}
function mat(v,t) {
  if(t===3)return mosaic(v);
  const {m,a,b,c,d,e,u}=theme(v);
  layer(()=>{
    if(t===2){
      if(v===5){cloud(16,33);cloud(47,33);cloud(32,30,sky,2);return}
      if(v===14){for(let j=0;j<3;j++)book(6-j%2*3,15+j*12,53,12,[fern,oak,ruby][j]);return}
      if(v===16){for(let x=8;x<=56;x+=6){puff(x,32+round(sin(x/8)*7),5,5,x%4?pink:snow)}lotus(32,37,pink);return}
      if(v===12||v===6){for(let j=0;j<5;j++){let x=11+10*j,y=26+12*(j%2);puff(x,y,8,7,m);daisy(x,y,v)}return}
      if(v===7){
        poly(wood[0],3,24,18,32,40,18,59,27,52,43,33,45,15,50,5,39);
        poly(tea[4],6,27,18,35,40,20,57,28,51,40,31,43,16,48,7,38);
        poly(linen[6],5,26,19,33,20,43,15,47,6,38);arc(43,31,9,7,tea[2],.55,1.55,2);return
      }
      carpet(5,16+u,54,33-2*u,m,a,2+e);
      if(v===0){for(let i=0;i<4;i++)bloom(14+i*12,38-4*i,pink,4)}
      if(v===1){for(let i=14;i<52;i+=6)bar(i,22,2,linen[6],18);for(let y=22;y<42;y+=5)bar(11,y,42,tea[3],2)}
      if(v===2){l(wood[1],12,41,31,31,36,31,48,22);for(let i=0;i<4;i++)bloom(16+i*10,37-i*4,linen,2)}
      if(v===3||v===18){for(let j=0;j<2;j++)for(let x=13;x<48;x+=12)l([a[4],c[5]][j],x,30+j*5,x+5,25+j*5,x+10,30+j*5)}
      if(v===4){for(let x=14;x<=50;x+=6)for(let y=25;y<=38;y+=6)oval(x,y,2,2,oak[1])}
      if(v===8){for(let j=0;j<3;j++)for(let x=12;x<51;x+=6)l(nc(),x,24+j*6,x+3,27+j*6,x+5,24+j*6)}
      if(v===9){for(let x=16;x<=50;x+=10){star(x,32,7,wood[2],6,0,.87);star(x,32,5,butter[4],6,0,.87)}}
      if(v===10){for(let x of [19,45])arc(x,32,7,7,b[2]);l(ruby[4],14,29,27,34,41,29,50,32);daisy(32,32,v)}
      if(v===11){for(let x=13;x<=47;x+=5)bar(x,37-floor((x-12)/5)*2,5,linen[5],3)}
      if(v===13){for(let j=0;j<3;j++)l(j===0?sky[6]:sky[4],11,26+j,34,26+j,22,35+j,51,35+j)}
      if(v===15){for(let j=0;j<4;j++){blade(13+j*11,38-j*3,8,-5,fern,3);p(18+j*11,38-j*3,bone)}}
      if(v===17){for(let x=16;x<=44;x+=13){l(m[5],x,36,x+9,26);star(x,36,5,lemon)}}
      if(v===19){l(a[6],12,35,22,28,29,33,38,26,48,35);for(let x of [12,22,29,38,48])spark(x,x===22?28:x===38?26:34)}
      return
    }
    switch(v*2+t){
      case 0:ovalDots(32,32,17,14,5,(x,y)=>{puff(x,y,11,10,pink);arc(x,y,8,7,linen[6])},-.25,.75);puff(32,32,8,8,butter);break;
      case 1:case 2:{
        if(v===0){plum(32,35,ruby,22);oval(32,35,17,16,linen[6]);for(let x of [28,35])oval(x,35,2,4,oak[1])}
        else{arc(32,22,26,24,butter[3],0,.5,6);arc(32,22,20,18,linen[5],0,.5,18);for(let i=0;i<5;i++)l(butter[2],32,22,32+round(21*cos(i*PI/4)),22+round(19*sin(i*PI/4)));bar(5,20,55,butter[5],4)}
        break
      }
      case 3:carpet(10,8,44,49,fern);box(16,14,32,36,linen[6]);oval(32,32,12,10,butter[4]);daisy(32,32,1);star(21,19,4,tea);star(43,45,4,tea);break;
      case 4:jar(32,35,grape,pink);daisy(32,34,v);bar(20,13,24,pink[6],3);break;
      case 5:carpet(6,11,52,43,grape);for(let j=0;j<4;j++)for(let k=0;k<5;k++)bar(12+k*8,16+j*8,8,(j+k)%2?iris[3]:grape[5],8);daisy(32,31,2);break;
      case 6:for(let x=9;x<55;x+=16)for(let y=9;y<55;y+=16){button(x,y,16,16,m);button(x+3,y+3,10,10,m);bar(x+5,y+6,6,wood[4])}break;
      case 7:for(let [x,y]of [[17,37],[47,37],[32,24]]){roundel(x,y,14,13,brass,wood[3]);bean(x,y)}break;
      case 8:button(11,18,43,35,wood);puff(32,21,24,13,wood);bar(15,18,35,bone,30);oval(32,21,18,9,bone);button(26,24,14,10,butter);break;
      case 9:for(let j=0;j<3;j++)for(let k=0;k<4;k++){puff(14+k*12,19+j*13,8,8,wood);button(11+k*12,16+j*13,8,8,brass)}break;
      case 10:cloud(32,33,snow,13);cloud(17,37);cloud(45,37);stitch(17,39,31,sky[4]);break;
      case 11:ovalDots(32,32,21,14,10,(x,y)=>puff(x,y,8,7,snow));oval(32,32,18,10,sky[4]);blink(23,31);spark(37,34);break;
      case 12:for(let x of [21,43])for(let y of [21,43]){puff(x,y,12,12,fern);l(fern[6],x,y,32,32)}spark(32,32);break;
      case 13:for(let [x,y]of [[16,23],[43,39],[25,41],[50,18]]){roundel(x,y,11,9,wood,linen[5]);daisy(x,y,6)}break;
      case 14:puff(32,34,26,18,tea);puff(27,36,16,9,linen);pair(25,()=>{poly(tea[3],7,27,11,10,22,23);arc(18,33,4,3,ink,0,.5)});knob(25,37,oak);arc(38,34,18,12,tea[5],-.19,.35,6);break;
      case 15:carpet(5,12,54,41,tea,linen);for(let x=15;x<=48;x+=11)paw(x,28+x%2*9,linen);break;
      case 16:ovalDots(32,32,23,17,17,(x,y)=>{puff(x,y,5,5,linen);oval(x,y,2,2,m[1])});roundel(32,32,21,16,snow,m[4]);bloom(32,32,snow,7);break;
      case 17:mask(()=>box(6,13,52,39,mint[2],7),()=>{for(let x=5;x<59;x++)for(let y=12;y<54;y++){if((x+y)%7===0)p(x,y,white);if((x-y)%7===0)p(x,y,sky[6])}});break;
      case 18:ovalDots(32,32,18,15,6,(x,y)=>{star(x,y,11,wood[2],6,0,.87);star(x,y,9,butter[4],6,0,.87)});daisy(32,32,v);break;
      case 19:carpet(4,19,56,28,brass);for(let x=11;x<51;x+=5)l(wood[1],x+4,25,x,32,x+4,38);break;
      case 20:button(5,10,41,31,a);letter(25,26);button(18,24,41,31,pink);letter(38,39);break;
      case 21:carpet(6,14,52,36,pink);bar(7,29,50,bone,6);bar(29,15,7,bone,31);ribbon(32,31,ruby,3);break;
      case 22:puff(32,31,23,22,ruby);sprig(32,19);for(let j=0;j<3;j++)for(let k=-1;k<=1;k++)diamond(32+k*9+(j%2?4:0),24+j*9,1,2,bone);break;
      case 23:star(32,32,28,oak[1]);star(32,32,25,brass[4]);star(32,32,19,linen[6]);daisy(32,32,v);break;
      case 24:canopy(32,32,sky);bar(30,33,4,wood[2],12);arc(38,43,6,6,brass[4],0,.5,3);break;
      case 25:poly(sky[2],9,47,44,12,56,22,13,51);poly(sky[4],12,47,45,14,50,18);l(sky[5],6,53,48,18);arc(50,16,7,7,brass[4],.54,1.27,3);break;
      case 26:roundel(32,32,26,21,sky,jade[4]);fish(27,23);at(37,41,()=>fish(0,0,snow),true);star(32,32,4,lemon);break;
      case 27:oval(32,32,29,21,sky[4]);arc(32,39,24,18,wood[1],.5,1,6);arc(32,39,24,18,wood[5],.5,1,2);for(let x=15;x<52;x+=8)bar(x,38+x%7,5,snow[6]);moon(31,36,8,butter);break;
      case 28:pair(32,()=>{poly(b[1],6,16,21,12,32,19,32,53,18,45,6,48);poly(linen[6],8,18,21,15,31,20,31,49,19,43,8,45);for(let j=0;j<5;j++)l(linen[3],12,22+j*4,20,21+j*4,28,24+j*4)});break;
      case 29:book(9,17,47,34,fern);button(11,11,45,33,fern);box(16,16,35,20,fern[2]);daisy(32,26,v);bar(43,42,4,ruby[3],12);break;
      case 30:carpet(6,9,52,46,fern);poly(tea[2],14,44,31,19,47,44);poly(bone,31,19,45,43,36,39);poly(wood[1],22,43,31,28,34,43);moon(43,21,5,snow);break;
      case 31:for(let y=0;y<4;y++)poly([sky,lake,jade,fern][y][4],4,49,18,15+6*y,27,22+6*y,39,7+8*y,60,47,56,52,11,52);break;
      case 32:oval(32,35,28,18,jade[4]);arc(32,34,23,12,sky[6]);lotus(32,40,snow);break;
      case 33:star(32,32,30,jade[1],6,0,.87);star(32,32,27,jade[5],6,0,.87);lotus(32,42,pink);break;
      case 34:arc(35,10,25,34,iris[3],.09,.43,9);arc(35,10,24,33,pink[5],.1,.4,3);star(16,31,13,butter[5]);star(45,10,5,snow[5]);break;
      case 35:poly(iris[2],5,38,19,20,59,7,37,44,19,55);poly(iris[4],9,38,24,26,51,13,34,40,18,52);puff(22,39,13,11,iris);star(22,39,8,pink[6]);break;
      case 36:for(let j=0;j<5;j++)poly([iris,sky,jade,mint,sky][j][4],4,30+j*6,16,10+j*6,33,20+j*6,46,7+j*6,60,24+j*6,50,17+j*6,34,28+j*6,18,19+j*6);break;
      case 37:moon(32,32,25,mint,.19);star(39,27,11,iris[5]);spark(45,41);break;
      case 38:oval(32,32,29,15,sky[1]);arc(32,32,27,13,brass[4],0,1,2);arc(32,32,13,27,brass[4],0,1,2);daisy(32,32,v);star(50,22,5,snow[5]);break;
      case 39:star(32,32,29,sky[1]);star(32,32,26,brass[5]);star(32,32,23,sky[2]);ovalDots(32,32,15,15,5,(x,y)=>spark(x,y));facet(32,32,6,10,butter);break
    }
  })
  function nc(){return mint[6]}
}
export function paint(index){
  if(index<280||index>=780)return false;
  const v=floor((index-280)/25),key=(index-280)%25;
  if(key===10)cloche(v);
  else if(key>=18&&key<=21)mat(v,key-18);
  else return false;
  return true
}
