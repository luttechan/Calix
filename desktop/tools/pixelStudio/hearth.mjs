import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

// The starter shelf. Individual objects also travel to the workshop and fruit equipment.
function berryLamp() {
  layer(()=>{
    arc(32,18,11,13,brass[1],.48,1.02,3);arc(32,18,10,12,brass[5],.48,1.02);
    button(19,50,27,6,brass);button(15,55,35,5,oak);
    oval(32,55,15,2,brass[4]);bar(20,54,19,brass[6]);
    poly(oak[2],18,21,23,52,41,52,46,21);
    poly(tea[2],21,23,25,49,39,49,43,23);
    poly(tea[4],22,26,27,48,37,48,42,26);
    oval(32,38,8,10,butter[4]);oval(32,39,6,8,butter[5]);flame(32,45,butter);
    pair(32,()=>{poly(pink[1],17,23,20,23,24,51,20,51);l(pink[4],18,25,21,49);l(brass[5],23,27,26,47)});
    poly(pink[1],11,23,19,16,28,13,36,13,45,16,53,23,53,26,11,26);
    poly(pink[3],13,22,22,16,30,14,35,14,43,16,51,22);
    poly(pink[4],15,21,23,16,31,15,29,21);
    bar(12,23,41,brass[5]);bar(14,26,36,oak[0]);
    for(let x=15;x<=51;x+=6)oval(x,26,2,2,brass[4]);
    button(25,11,15,5,brass);ribbon(32,18,ruby);puff(32,19,3,4,ruby);
    pts(lemon,31,18,33,18,32,20);diamond(32,51,3,4,brass[5]);p(32,50,white)
  });spark(12,35);blink(50,47)
}
function cocoaStove() {
  layer(()=>{
    bar(39,5,10,oak[2],25);bar(41,7,3,wood[4],21);button(37,4,14,5,oak);
    button(38,13,12,4,brass);
    pair(32,()=>{button(14,52,8,9,oak);button(11,58,11,4,wood,1)});
    button(11,25,43,31,chocolate,4);button(9,24,47,6,oak);bar(13,26,38,brass[5]);
    button(15,32,34,21,brass);box(17,33,30,17,oak[0],3);box(19,36,26,12,chocolate[2]);
    for(let x=22;x<=42;x+=5)flame(x,47,x===32?butter:tea);
    bar(18,38,28,oak[0]);for(let x=22;x<45;x+=7)bar(x,37,2,oak[0],13);
    button(49,33,7,13,oak);knob(52,36,brass);
    arc(35,15,6,6,brass[3],.68,1.32,3);puff(24,16,12,8,sky);button(13,9,23,4,snow);
    oval(24,10,9,1,chocolate[1]);bar(15,14,2,snow[6],4);heart(24,17,linen)
  });l(linen[5],19,6,17,3,18,1);l(white,27,5,29,2,28,0)
}
function postcard(){
  layer(()=>{
    button(6,14,53,38,linen);box(9,16,47,30,sky[1]);
    for(let i=0;i<5;i++)bar(10,17+i*5,45,[iris[1],iris[2],iris[3],pink[3],peach[4]][i],5);
    moon(39,26,8,butter);pts(white,12,19,16,24,20,21,33,20,29,30,52,23);spark(24,25);
    poly(lake[1],10,42,23,30,30,37,33,34,47,45,10,45);
    poly(lake[3],15,37,23,30,19,41,16,43);
    poly(white,18,35,23,30,27,35,23,33,22,35,21,34);
    poly(lake[0],28,45,45,34,51,37,54,34,54,45);
    for(let x=12;x<55;x+=7)bar(x,48,4,x%2?ruby[3]:sky[3]);
    button(25,7,13,12,wood);bar(29,7,2,wood[5],10);dot(31,12);
    button(46,37,10,11,pink,1);star(51,42,4,bone);
    l(coalM[2],39,41,43,40,47,41,50,40);l(coalM[2],39,43,43,42,47,43,50,42)
  })
}
function sproutJar(i){
  layer(()=>{
    if(i===4){
      stem(31,43,-2,27);blade(28,22,-19,-11,fern,6);
      blade(29,17,19,-12,jade,6);blade(29,29,20,-4,fern,5);
      stem(27,40,-9,14,jade);blade(19,32,-13,-9,jade,4);bloom(47,19,butter);
      terracotta(31,59,17,23,peach);bar(20,49,24,bone);star(31,48,7,lemon);dot(31,47)
    }else{
      terracotta(32,58,22,19,ruby);stitch(16,47,33,bone);stitch(18,52,30,bone);
      for(let i=0;i<3;i++){const x=16+i*16;stem(x,38,i*3-3,14+i%2*7);plum(x+i*3-3,24-i%2*7,ruby,6);sprig(x,38)}
      ribbon(32,43,pink)
    }
  })
}
function acornClock(){
  layer(()=>{
    sprig(29,15);blade(34,12,11,-7,jade);
    puff(32,35,20,24,wood);
    button(9,17,47,10,oak,5);
    oval(32,17,21,8,oak[3]);
    for(let k=0;k<3;k++)for(let x=16+(k%2)*4;x<52;x+=8){l(oak[1],x-3,k*4+14,x,k*4+17,x+3,k*4+14);l(wood[5],x-3,k*4+13,x,k*4+16)}
    button(29,3,7,12,wood);blade(33,6,15,-3,fern,3);
    dial(32,40,15,brass);
    knob(32,57,wood)
  })
}
export function dial(x,y,r,m=brass,night=false){
  roundel(x,y,r,r,m,night?lake[0]:linen[5]);oval(x,y,r-3,r-3,night?sky[1]:linen[6]);
  const c=night?bone:oak[1];
  ovalDots(x,y,r-4,r-4,12,(i,j,k)=>{p(i,j,c);if(k%3===0&&r>10){p(i+1,j,c);p(i,j+1,c)}});
  l(c,x-round(.4*r),y-round(.3*r),x,y,x+round(.4*r),y-round(.6*r));
  l(ruby[4],x,y,x+round(.3*r),y+round(.25*r));dot(x,y)
}
function shelf(){
  layer(()=>{
    button(8,13,49,41,oak);box(11,18,43,30,chocolate[0]);
    button(6,12,53,5,wood);button(5,49,55,6,wood);
    for(let i=0;i<4;i++){let y=20+i%3*3;book(12+5*i,y,5,49-y,[pink,brass,sky,fern][i])}
    button(33,18,4,32,wood);
    for(let j=0;j<2;j++){button(37,18+j*16,16,15,chocolate);knob(45,25+j*16)}
    for(let x=11;x<=53;x+=10)button(x-3,9,7,6,chocolate,1);
    bean(30,10);blade(33,7,8,-4,fern,2);
    button(14,55,6,4,wood);button(44,55,6,4,wood)
  })
}
function mobile(i){
  const drop=i===22;
  layer(()=>{
    chain(32,2,8);
    arc(32,28,24,17,brass[1],.5,1,3);
    arc(32,28,24,17,brass[5],.5,1);
    ribbon(32,11,drop?sky:pink,0);
    [8,18,32,46,56].forEach((x,k)=>{
      const y=[27,16,15,16,27][k],len=[11,10,15,18,14][k];
      chain(x,y,len);
      if(k===2){
        if(drop){moon(x-1,y+len+11,14,snow);facet(38,41,4,7,sky)}
        else{star(x,y+len+9,14,brass[1]);star(x,y+len+8,12,butter[4]);star(x-1,y+len+7,9,butter[5]);
          bar(29,37,1,ink,2);bar(35,37,1,ink,2);bar(31,40,3,oak[2]);}
      } else if(drop)facet(x,y+len+5,4,6,k%2?mint:sky);
      else if(k%2)moon(x,y+len+5,6,k===1?pink:sky);
      else star(x,y+len+4,6,k?pink[5]:iris[5])
    });
    chain(32,51,5);facet(32,57,2,3,brass)
  });spark(17,50,white);blink(48,54)
}
function fieldMap(){
  layer(()=>{
    poly(oak[1],4,15,20,11,37,16,55,11,59,49,40,55,22,50,7,55);
    poly(linen[5],6,16,19,13,22,48,8,53);
    poly(linen[4],20,13,36,17,39,53,23,48);
    poly(linen[6],37,17,53,13,57,48,40,52);
    poly(fern[4],11,31,15,20,23,19,26,25,36,29,42,23,51,24,48,32,52,41,40,45,32,40,17,45);
    l(sky[4],22,24,24,28,32,34,39,34,45,40,47,47);
    l(sky[4],21,24,23,28,31,34,38,34,44,40,46,47);
    for(let x of [14,19,29]){poly(jade[1],x,30,x+3,21,x+6,30);poly(jade[4],x,30,x+3,21,x+3,28)}
    for(let [x,y] of [[14,39],[18,37],[22,36],[26,37],[30,36],[33,32],[37,30],[41,29]])bar(x,y,2,oak[1],2);
    star(44,26,6,ruby[3]);diamond(44,25,2,3,bone);star(15,44,4,oak[2],4);
    button(6,13,5,44,wood);button(53,10,5,42,wood);
    knob(9,12);knob(55,9)
  })
}

function aquarium(){
  layer(()=>{
    button(6,48,53,9,oak);button(4,46,57,6,brass);
    box(5,13,55,35,lake[1],3);box(7,15,51,31,snow[5],1);
    bar(8,17,49,27,30);bar(8,18,49,sky[4],27);
    for(let j=0;j<3;j++)bar(8,23+j*8,49,lake[4-j],8);
    for(let i=0;i<5;i++){
      const x=[13,17,44,48,51][i];l(fern[5],x,44,x+2,38,x,32+i%3);
      blade(x+1,41,i%2?-5:4,-10+i,jade,2)
    }
    bar(8,43,49,brass[4],3);
    for(let i=0;i<45;i+=3)p(10+i,43+i%2,wood[3]);
    fish(24,27);at(38,35,()=>fish(0,0,butter),true);
    for(let [x,y] of [[34,19],[32,23],[45,24],[47,21],[26,38]])arc(x,y,1,1,white);
    l(sky[6],9,21,16,15);l(sky[6],9,27,20,16);l(sky[6],53,44,56,41);
    bar(6,13,54,oak[1],2);button(4,9,57,6,wood);
    knob(33,54);terracotta(16,12,6,6,tea);sprig(16,6)
  });spark(53,12)
}
export function horn(x,y) {
  at(x,y,()=>{
    poly(brass[1],-8,23,-8,28,2,29,8,25,13,13,16,0,-13,7,-7,15,3,17,2,22,-2,24);
    poly(brass[3],-7,25,-6,27,2,28,7,24,10,15,4,17,3,23,-2,25);
    poly(brass[4],4,15,5,22,10,15,15,2,-12,6,-6,13);
    l(brass[6],9,14,5,23,0,26,-6,26);l(brass[2],-5,12,4,15,9,14);
    mask(()=>oval(0,0,17,14,brass[3]),()=>{
      oval(-1,0,15,13,brass[4]);oval(-2,0,14,12,brass[2]);
      oval(-3,0,11,10,brass[1]);
      for(let i=0;i<9;i++)l(brass[3],-3,1,round(14*cos(i*PI*2/9)),round(11*sin(i*PI*2/9)));
      oval(-3,1,7,6,chocolate[0]);arc(-3,1,8,7,tea[4],.2,.64)
    });
    arc(0,0,17,14,brass[0]);arc(0,0,16,13,brass[6],.45,1.03,2);
    arc(0,0,16,13,brass[5],.13,.42);glint(-12,-8)
  })
}
function gramophone(){
  layer(()=>{
    button(10,41,45,17,oak);button(8,41,49,5,wood);button(8,56,49,5,oak);
    button(16,46,33,10,brass);button(18,47,29,8,wood);knob(32,50);
    oval(29,41,15,4,ink);arc(29,41,11,3,silver[3]);oval(29,40,5,2,ruby[3]);dot(30,39);
    horn(38,16);l(ink,47,35,48,39,40,42);l(brass[6],46,35,47,39,40,41);
    knob(14,54);knob(50,54)
  });spark(11,24);blink(55,5)
}
function cushion(i) {
  const m=i===11?pink:iris;
  layer(()=>{
    button(8,42,49,9,wood);
    for(let x of [13,46])button(x,48,5,8,wood);
    puff(32,35,27,12,m);
    arc(32,35,26,8,m[6],0,.5);arc(32,35,26,7,m[1],0,.5);
    if(i===11){
      puff(22,31,15,12,peach);puff(41,29,14,12,linen);
      bun(40,24,snow,1);ribbon(32,38,ruby,0);
      arc(22,26,7,5,wood[1],.54,.91);arc(22,26,5,3,wood[3],.54,.91)
    }else{
      for(let k=0;k<5;k++)puff(32+round(cos(k*1.257)*15),30+round(sin(k*1.257)*8),12,10,k%2===0?sky:iris);
      puff(32,30,8,7,iris);star(32,30,5,sky[1]);sprig(31,19,jade);
      for(let [x,y] of [[16,32],[44,29],[29,41]])blink(x,y)
    }
  })
}
function terrarium(){
  layer(()=>{
    button(16,50,33,8,oak);button(12,55,41,5,brass);
    roundel(32,33,24,22,jade,lake[3]);
    oval(32,37,20,14,jade[3]);oval(32,38,19,10,jade[2]);
    oval(32,40,15,6,fern[3]);oval(27,38,10,3,fern[5]);
    for(let j=0;j<2;j++){const m=j?linen:pink;
      for(let i=-2;i<=2;i++){const x=32+i*(7-2*j),y=24+abs(i)*4+j*4;
        poly(m[1],32,39,x-4,y+6,x,y,x+4,y+6);
        poly(m[4],32,38,x-3,y+6,x,y+1,x+2,y+6);l(m[6],32,37,x,y+1)}
    }
    facet(32,30,4,6,sky);arc(32,33,20,19,snow[6],.55,.65,2);arc(32,33,20,19,sky[5],.05,.16);
    button(21,9,23,6,brass);button(27,5,11,5,oak);knob(32,5,brass)
  });spark(47,17);blink(15,39)
}
function mirror(){
  layer(()=>{
    button(29,43,7,14,brass);button(19,55,27,6,brass);
    arc(32,25,22,24,brass[1],0,.5,4);arc(32,25,21,23,brass[5],0,.5);
    roundel(32,25,18,22,brass,sky[4]);oval(32,25,14,18,sky[2]);
    oval(32,26,13,17,sky[4]);mask(()=>oval(32,25,13,16,sky[4]),()=>{
      poly(sky[5],18,22,36,5,42,7,19,31);l(white,19,34,42,11);poly(sky[6],21,40,41,20,43,24,26,41)
    });
    moon(33,24,12,butter);knob(11,25);knob(53,25);facet(32,4,3,4,iris)
  });spark(44,37);blink(17,16)
}
function portrait() {
  layer(()=>{
    chain(32,2,8);button(9,10,47,48,wood);box(11,12,43,43,brass[4]);box(13,14,39,39,pink[5]);
    box(15,16,35,35,pink[2]);box(16,17,33,33,linen[6]);
    for(let y=20;y<50;y+=6)for(let x=18;x<48;x+=6)p(x,y,pink[4]);
    poly(ruby[1],21,26,24,22,41,22,44,26,44,32,35,45,29,45,21,32);
    poly(ruby[3],22,26,26,23,40,23,43,26,42,31,34,43,30,43,22,31);
    for(let y=28;y<=39;y+=4)for(let x=25+(y%8?-1:1);x<41;x+=5)if(abs(x-32)<(45-y)*.6)bar(x,y,1,butter[5],2);
    sprig(32,26);ribbon(32,17,pink,0);for(let x of [12,52])for(let y of [13,54])dot(x,y)
  })
}
function chocoStool(){
  layer(()=>{
    for(let x of [15,43]){button(x,34,7,22,chocolate);button(x-1,53,9,5,brass)}
    button(13,40,38,6,wood);button(9,23,46,19,chocolate,5);
    oval(32,24,22,10,linen[5]);oval(32,22,22,10,chocolate[1]);
    oval(32,21,21,9,chocolate[3]);arc(32,22,20,8,chocolate[5],.51,.79);
    for(let x=14;x<=51;x+=7)bar(x,27,4,chocolate[3],5+(x%5));
    arc(31,20,12,5,bone,.5,1);ribbon(32,35,tea,0);
    plum(36,16,ruby,4);blade(34,14,-10,-5,jade)
  })
}
function shadeLamp(i) {
  layer(()=>{
    oval(32,54,17,5,oak[1]);oval(32,53,17,4,brass[3]);oval(32,52,14,3,brass[5]);
    if(i===18){
      button(29,27,7,26,wood);knob(32,45);
      puff(32,25,17,15,butter);oval(32,29,12,9,butter[5]);glint(22,25);
      oval(32,18,20,10,oak[1]);oval(32,17,20,9,wood[2]);
      for(let j=0;j<3;j++)for(let k=0;k<4;k++){
        let x=17+8*k+4*(j%2),y=12+j*4;
        l(wood[0],x-3,y,x,y+2,x+3,y);l(wood[5],x-3,y-1,x,y+1,x+3,y-1)
      }
      button(29,4,7,9,wood);blade(33,9,14,-6,fern,4);filigree(32,29,tea)
    }else{
      book(10,48,41,9,wood);book(16,41,39,8,fern);
      l(ink,20,42,14,25,29,9,42,13);l(brass[5],22,42,16,25,30,11,42,15);
      for(let [x,y]of [[20,40],[15,25],[30,10],[42,14]])knob(x,y,brass);
      oval(42,29,8,7,butter[5]);
      poly(jade[1],27,28,35,15,49,15,57,28,57,31,27,31);
      poly(jade[3],29,28,36,16,47,16,53,28);poly(jade[5],30,27,36,17,39,17,36,27);
      bar(29,29,27,brass[5]);blink(42,36)
    }
  });spark(51,39)
}
function chandelier() {
  layer(()=>{
    chain(32,2,19);
    pair(32,()=>{
      arc(20,22,12,15,brass[1],0,.5,3);
      arc(20,22,11,14,brass[5],0,.5);
      arc(24,30,8,14,brass[4],0,.5,2);chain(13,32,9);facet(13,45,4,7,sky);
      star(9,21,8,pink[2]);star(9,20,7,pink[5]);spark(9,20);
      star(19,28,8,butter[3]);star(19,28,6,butter[5]);spark(19,28)
    });
    star(32,24,13,brass[1]);star(32,23,12,butter[4]);star(32,22,9,bone);facet(32,22,4,6,iris);
    button(27,29,11,14,brass);chain(32,43,5);facet(32,53,6,9,pink)
  });spark(21,52);blink(42,57)
}

export function carpet(x,y,w,h,m,b=linen,r=4){
  box(x,y,w,h,m[0],r);box(x+1,y+1,w-2,h-3,m[2],r);
  box(x+2,y+2,w-4,h-5,m[4],r);box(x+4,y+4,w-8,h-9,b[5],r-1);
  box(x+5,y+5,w-10,h-11,m[3],r-1);
  for(let i=y+3;i<y+h-3;i+=3){
    bar(x-2,i,3,b[4]);bar(x+w-1,i,3,b[4]);p(x-2,i+1,m[1]);p(x+w+1,i+1,m[1])
  }
  stitch(x+7,y+2,w-12,m[6]);stitch(x+7,y+h-4,w-12,m[6])
}
function textiles(i){
  layer(()=>{
    switch(i){
      case 3:
        for(const [x,m] of [[23,peach],[40,pink]])puff(x,33,20,18,m);
        oval(32,42,18,10,pink[3]);oval(32,40,17,9,peach[4]);
        arc(32,39,18,12,bone,.02,.47);
        blade(34,19,18,-12,fern,5);blade(33,18,-12,-9,jade);
        for(let j=0;j<5;j++)l(bone,28+j*2,26+abs(2-j),24+j*2,33+abs(2-j));bloom(44,39,linen,5);
        break;
      case 12:
        poly(iris[0],4,19,29,21,49,9,42,25,59,38,33,42,15,54,23,39,3,47,13,33,3,31,18,28);
        poly(sky[4],6,21,30,23,44,14,39,26,55,36,33,39,18,50,26,36,6,45,19,30);
        l(white,9,42,28,32,38,29);l(pink[5],12,24,35,28);l(white,21,46,35,36);
        star(41,29,21,grape[1]);star(41,28,19,pink[3]);star(41,27,16,linen[6]);star(41,27,13,butter[4]);heart(41,27,pink);blink(14,16);
        break;
      case 15:
        oval(32,32,29,21,iris[1]);oval(32,31,29,20,ruby[4]);oval(32,31,25,17,grape[3]);
        arc(32,31,23,15,butter[5]);star(32,31,15,butter[4]);star(32,31,12,linen[5]);
        ovalDots(32,31,27,18,18,(x,y,k)=>k%2?blink(x,y):p(x,y,pink[5]));plum(32,31,ruby,5);break;
      case 19:
        for(let x=11;x<=54;x+=9)for(const y of [20,43])puff(x,y,9,7,linen);
        box(6,18,51,27,linen[4],5);box(8,19,47,25,linen[6],6);
        for(let x=12;x<=52;x+=6)for(let y=22;y<44;y+=5){l(linen[3],x-2,y,x,y+2,x+2,y);l(white,x-2,y+1,x,y+3,x+2,y+1)}break;
      case 21:
        carpet(6,11,52,43,chocolate);
        for(let x=12;x<=46;x+=8)for(let y=17;y<45;y+=10){
          const m=(x/4+y)%4===1?peach:wood;
          button(x,y,8,10,m,1);p(x+4,y+5,bone)
        }
        heart(32,31,ruby);break;
      case 23:
        carpet(7,10,50,45,jade,linen,8);arc(32,32,18,15,linen[5]);
        for(let x of [25,39])for(let y of [26,37])puff(x,y,6,5,fern);
        sparkle(32,31,butter,4);break;
      case 27:
        carpet(4,17,56,30,sky,snow);bar(10,23,44,sky[1],17);moon(31,31,8,snow);
        for(let x of [16,47]){blade(x,29,-4,-5,fern,2);puff(x,33,5,5,iris);star(x,33,3,lake[1]);blink(x+5,26)}
        break;
    }
  })
}

export function paint(index){
  const brush=({
    3:textiles,9:aquarium,10:gramophone,11:cushion,12:textiles,13:terrarium,14:mirror,15:textiles,16:portrait,
    17:chocoStool,18:shadeLamp,19:textiles,21:textiles,23:textiles,24:cushion,25:shadeLamp,26:chandelier,27:textiles,
    0:berryLamp,1:cocoaStove,2:postcard,4:sproutJar,5:acornClock,6:shelf,7:mobile,8:fieldMap,20:sproutJar,22:mobile,
  })[index];
  if(!brush)return false;
  brush(index);return true;
}
