import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial} from "./hearth.mjs";
import {rod,sword,lotus,compass,jar,mug,letter,basket,bell,waveCup,parasol,boots} from "./rewards.mjs";

// [upholstery, contrast, joinery, piping] chosen for each little room.
const swatches=[
 [ruby,pink,wood,fern],[butter,fern,jade,linen],[grape,pink,oak,iris],[chocolate,peach,oak,brass],
 [brass,tea,wood,linen],[sky,snow,lake,iris],[fern,butter,wood,jade],[tea,linen,oak,fern],
 [mint,snow,silver,sky],[butter,wood,chocolate,linen],[pink,sky,wood,ruby],[ruby,linen,oak,pink],
 [lake,jade,coalM,butter],[jade,ruby,wood,mint],[tea,fern,oak,brass],[sky,wood,oak,fern],
 [pink,jade,lake,snow],[iris,pink,coalM,sky],[jade,iris,lake,silver],[sky,brass,coalM,iris]
];
export function theme(v){
  const [m,a,b,c]=swatches[v];
  return {v,m,a,b,c,d:v%5,e:floor(v/5),u:v%4}
}
export function daisy(x,y,v,r=3){
  const {m,a,b,c}=theme(v);
  at(x,y,()=>{
    if(v===0){plum(0,0,m,r+1);blade(0,-r,-4,-2,fern,2)}
    if(v===1){oval(0,0,r+2,r,m[1]);oval(0,-1,r+1,r-1,m[4]);bar(-3,-2,4,m[6]);blade(2,-2,3,-3,fern,2)}
    if(v===2){plum(-2,0,m,r);plum(3,1,iris,r)}
    if(v===3)bean(0,0,chocolate);
    if(v===4){button(-4,-2,9,8,wood,1);puff(0,-3,5,3,wood);bar(-3,-2,7,bone,7);bar(-2,-1,4,butter[4],3)}
    if(v===5){oval(-3,1,4,3,sky[4]);oval(3,0,4,3,snow[6]);oval(0,-2,4,4,snow[5]);star(2,2,3,brass[5])}
    if(v===6){for(let x of [-2,2])for(let y of [-2,2])puff(x,y,2,2,fern);p(0,0,lemon)}
    if(v===7){poly(m[1],-6,-6,-3,-2,2,-2,6,-6,5,2,0,5,-5,2);
      poly(m[4],-5,-4,-3,-1,3,-1,5,-4,4,2,0,4,-4,2);pts(ink,-2,1,2,1,0,3);bar(-1,2,3,bone)}
    if(v===8){button(-4,-3,9,9,snow);bar(-2,-6,5,snow[6],5);bar(-3,-7,7,jade[3],2);heart(0,1,lake)}
    if(v===9){oval(-3,-4,3,2,snow[5]);oval(2,-4,3,2,snow[5]);puff(0,1,6,4,butter);bar(-2,-2,2,b[0],7);bar(2,-2,1,b[0],6);p(4,0,ink)}
    if(v===10){bar(-6,-4,13,b[1],10);bar(-5,-3,11,bone,8);l(a[3],-5,-2,0,2,5,-2);dot(0,1,ruby)}
    if(v===11){puff(0,0,5,5,ruby);diamond(0,1,4,5,ruby[3]);pts(bone,-2,0,2,0,0,2);blade(0,-3,-5,-3,fern,2);blade(0,-3,3,-4,fern,2)}
    if(v===12)facet(0,0,4,6,sky);
    if(v===13){puff(0,0,5,3,ruby);poly(tea[4],-3,0,-7,-4,-7,4);p(3,0,ink);bar(0,-2,1,bone,5)}
    if(v===14){book(-6,-4,12,5,fern);book(-5,0,12,5,ruby);bar(2,1,2,butter[4],6)}
    if(v===15){poly(sky[1],-8,-5,1,-2,8,-5,5,0,0,5,-3,0);poly(sky[5],-6,-4,0,0,6,-4,2,1,0,4,-1,1)}
    if(v===16){for(let x of [-5,5,0])diamond(x,0,3,x?4:7,x?m[4]:a[5]);bar(-4,3,9,linen[6])}
    if(v===17){l(a[4],-3,2,8,-6);l(a[5],0,3,8,-2);star(-2,2,5,butter[5])}
    if(v===18)facet(0,0,5,7,jade);
    if(v===19){puff(0,0,5,5,a);arc(0,1,8,2,iris[5],-.16,.66,2);blink(4,-5)}
  })
}
export function miniature(x,y,v){
  const {m,a}=theme(v);
  if(v===0||v===2||v===16)bloom(x,y,v===0?linen:m,3);
  else if(v===6||v===10||v===13||v===15)daisy(x,y,v);
  else if(v===9||v>16)star(x,y,4,a[5]);
  else if(v===1||v===12||v===8)facet(x,y,3,4,m);
  else if(v===3||v===14)knob(x,y,brass);
  else heart(x,y,a)
}
export function crest(v,x,y){
  const {m,a,c,d,b}=theme(v);
  at(x,y,()=>{
    switch(v){
      case 0:blade(0,0,-10,2,fern);blade(0,0,11,-3,fern);bloom(0,-1,pink,5);break;
      case 1:blade(1,0,12,-5,fern);blade(-2,-1,-9,-5,fern);daisy(0,0,v,5);break;
      case 2:blade(0,-2,8,-5,fern);daisy(0,1,v,4);break;
      case 3:bar(-10,-3,21,brass[2],6);stitch(-9,-1,19,bone);daisy(0,0,v);break;
      case 4:ribbon(0,-3,a,0);daisy(0,0,4);break;
      case 5:cloud(0,1,snow,1);blink(4,3,lemon);break;
      case 6:blade(-4,-1,-8,5,fern);blade(2,1,10,-5,fern);daisy(0,0,6);break;
      case 7:case 10:case 11:ribbon(0,0,a,0);daisy(0,0,v);break;
      case 8:case 16:pair(0,()=>blade(-2,0,-9,3,mint));bloom(0,0,v===8?snow:pink,4);break;
      case 9:pair(0,()=>{star(-10,1,5,butter[3],6,-.25,.84);star(-10,1,3,bone)});daisy(0,0,v);break;
      case 12:case 13:pair(0,()=>arc(-6,-2,6,5,a[4],0,.5,2));daisy(0,0,v);break;
      case 14:case 15:filigree(0,1);daisy(0,0,v);break;
      case 17:case 18:case 19:pair(0,()=>{diamond(-9,1,4,3,a[3]);blink(-9,1)});daisy(0,0,v);break;
    }
  })
}
// Curved furniture frames. The rail, glass and inner trim share a
// profile so the same contour is cut at every depth.
function contour(type,x,y,w,h,color){
  const z=x+w-1,k=y+h-1,r=floor(w/2),cy=y+min(r,round(.39*h));
  switch(type){
    case 0:
      oval(x+r,cy,r,cy-y,color);bar(x,cy,w,color,k-cy+1);break;
    case 1:
      box(x,y,w,h,color,3);break;
    case 2:
      poly(color,x,cy,x+3,y+9,x+r,y,z-3,y+9,z,cy,z,k,x,k);break;
    case 3:
      box(x,y,w,h,color,min(9,r));break;
    case 4:
      oval(x+r,y+floor(h/2),r,floor(h/2),color);break;
    case 5:
      poly(color,x,y+7,x+8,y+7,x+8,y+3,x+14,y+3,x+14,y,z-14,y,z-14,y+4,z-8,y+4,z-8,y+7,z,y+7,z,k,x,k);break;
  }
}
function skyThrough(v,y=10){
  const {d,u}=theme(v);
  const stops=[
    [sky[3],sky[5],sky[6],jade[5],fern[4]],
    [iris[2],pink[4],peach[5],butter[5],tea[4]],
    [lake[0],lake[2],sky[3],sky[4],mint[5]],
    [iris[1],iris[3],sky[4],pink[4],linen[4]],
    [sky[0],lake[1],sky[2],jade[3],sky[4]]
  ][d];
  for(let j=0;j<5;j++)bar(3,y+j*9-2,58,stops[j],10);
  if(d===0||d===1)oval(24+u*5,y+16,5,5,bone);
  else moon(23+u*5,y+12,6,butter);
  if(d===2)for(let j=0;j<8;j++)l(sky[6],17+j*5,13+j%3*7,15+j*5,18+j%3*7);
  if(d===4)for(let j=0;j<3;j++)l([iris[5],mint[4],jade[5]][j],10,24+j,24,14+j,38,23+j,55,14+j);
  if(d===3||d===4)pts(white,22,20,29,16,45,21,15,22,37,30,43,14);
  poly((d===0?fern:lake)[3],6,42,16,31,25,39,39,28,55,42,56,58,8,58);
  poly((d===0?fern:lake)[1],9,36,29,47,49,35,56,47,56,58,6,58);
  for(let x=14;x<53;x+=6)poly((d===0?jade:sky)[1],x-3,48,x,36+x%5,x+3,48)
}
export function casement(v,style=0){
  const {m,a,b,c,d,e,u}=theme(v);
  const type=style?[0,1,2,3,4][style-1]:[0,1,5,2,3,4,0,2,3,5,1,0,2,4,5,3,2,4,0,2][v];
  const y=8+e,w=39+2*(v%3),x=32-floor(w/2),h=47-e;
  layer(()=>{
    for(let j=0;j<5;j++)contour(type,x+j,y+j,w-j*2,h-j*2,[b[0],b[3],b[5],m[2],a[4]][j]);
    mask(()=>contour(type,x+5,y+5,w-10,h-10,sky[2]),()=>{
      skyThrough(style?style-1:v);
      if(type===4){
        arc(32,31,14,17,b[0]);arc(32,31,13,15,b[5]);
        for(let k=0;k<4;k++)l(a[4],32+round(5*cos(k*PI/2)),31+round(5*sin(k*PI/2)),32+round(14*cos(k*PI/2)),31+round(16*sin(k*PI/2)))
      }else {
        let count=[1,2,1,2][u];
        for(let j=0;j<count;j++){let pos=count===1?31:24+j*14;
          bar(pos,10,3,b[0],43);bar(pos,11,1,linen[5],41)}
        bar(10,25+d,45,b[1],3);bar(11,25+d,44,b[5]);
        if(u>1){bar(13,39,42,b[0],2);bar(14,39,42,b[4])}
        if(type===0)pair(32,()=>l(b[4],32,25+d,19,13));
        if(v===18||v===19){facet(32,28,6,10,v===18?jade:iris);pair(32,()=>diamond(20,39,4,7,sky[5]))}
      }
      l(sky[6],17,26,24,19);l(sky[6],19,27,22,24)
    });
    button(x-4,53,w+8,6,b);bar(x-1,54,w,linen[5]);
    if(style===2||!style&&[3,7,10,11].includes(v)){
      pair(32,k=>{
        poly(m[1],7,14,21,14,16,33,18,51,6,51,9,32);
        poly(m[4],8,15,19,15,14,33,16,49,8,49,11,31);
        bar(8,32,10,a[5],4);knob(13,34,brass)
      });button(5,11,55,5,b)
    }else if(type===4||v>=16){
      pair(32,()=>{facet(10,34,4,6,a);chain(11,40,5);knob(11,47)})
    }else if(v===14||v===15){
      for(let j=0;j<4;j++)book(x+j*4,42+(j%3)*3,4,12-(j%3)*3,[ruby,jade,brass,wood][j]);
    }else {
      vine(x+2,22,15+e*2,fern,e);vine(x+w-3,16,11+d,fern,d);bloom(x+w-4,24,m,3)
    }
    if(style===2)ribbon(32,13,pink,2);
    else if(style===3){for(let x of [13,32,50])facet(x,53,3,5,sky)}
    else if(style===4){star(32,9,7,lemon);chain(32,12,7)}
    else if(style===5){moon(30,18,12,brass);spark(37,18)}
    else crest(v,32,10+e);
    if(!style){if(e===0)miniature(22,50,v);if(e===1)miniature(44,51,v);if(e===2)filigree(32,55,a);if(e===3)pair(32,()=>knob(x,55,brass))}
  })
}
function clock(v,style=0){
  const {m,a,b,c,d,u,e}=theme(v);
  layer(()=>{
    const r=style===1?17:style===5?21:style===4?16:14+v%4;
    const cy=style===1?34:style===5?31:27+e;
    if(style===1){
      puff(25,34,21,19,peach);puff(41,33,18,20,pink);blade(29,16,-16,-9,fern,5);blade(30,17,16,-8,jade,4)
    }else if(style===4){
      button(4,4,8,53,silver);button(6,7,50,6,wood);chain(34,12,9);arc(22,10,13,14,brass[3],.2,.51,2)
    }else if(style===5){
      star(32,31,28,brass[4],12);arc(32,31,29,21,iris[4]);moon(37,24,17,snow)
    }else{
      if(style===2||style===3||v%3===0){
        button(14,12,37,37,b);button(10,39,45,7,b);button(17,43,31,11,b);
        poly(b[0],6,20,32,1,58,20,51,21,32,10,13,21);l(b[5],7,19,32,3,57,19);l(m[4],9,19,32,5,55,19)
      }else if(v%3===1){
        box(10,9,45,40,b[1],d+4);button(11,8,43,40,b,d+4);pair(32,()=>{button(8,12,6,31,m);dot(11,16,a);dot(11,40,a)})
      }else{
        arc(32,cy,r+6,r+6,b[2],0,1,4);arc(32,cy,r+5,r+5,b[5]);pair(32,()=>miniature(11,cy,v))
      }
      let lean=[0,-5,6,0][u];
      l(brass[4],32,38,32+lean,55);knob(32+lean,55);
      for(let x of [21,43]){chain(x,43,7+d);facet(x,53+d,3,4,a)}
    }
    dial(32,cy,r,b,style===5||!style&&v>=15);
    if(style===1)bloom(46,46,linen,3);
    if(style===2){sprig(32,11);daisy(32,13,15);puff(32,53,4,5,fern)}
    if(style===3){bean(32,12);bean(31,54)}
    if(style===4)button(24,44,17,6,brass);
    if(style===5){moon(25,34,8,brass);arc(32,31,28,8,brass[4],.02,.46);spark(41,24)}
    if(!style){crest(v,32,cy-r-1);miniature(32+[-1,-4,5,0][u],54,v)}
  })
}

export function tinyCup(x,y,m=linen){
  at(x,y,()=>{
    arc(5,0,4,3,m[1],.66,1.26,2);
    puff(0,0,6,5,m);oval(0,-3,6,2,m[6]);oval(0,-3,5,1,chocolate[1]);bar(-6,5,13,m[5]);bar(-5,6,11,m[1])
  })
}
export function drawer(x,y,w,h,m=oak,n=brass){
  button(x,y,w,h,m,2);bar(x+3,y+2,w-6,m[3]);knob(x+floor(w/2),y+floor(h/2),n)
}
export function spines(x,y,M=5,h=0){
  for(let j=0;j<M;j++){
    const a=10+(j*5+h*3)%7,m=[fern,ruby,oak,iris,lake,brass,pink][(j+h)%7];
    bar(x+j*5,y-a,5,m[0],a);bar(x+j*5+1,y-a+1,4,m[3],a-2);bar(x+j*5+1,y-a+1,1,m[5],a-2);
    bar(x+j*5+1,y-a+3,4,brass[5]);bar(x+j*5+1,y-4,4,m[1])
  }
}
function display(v,style=0){
  const {m,a,b,c,d,e,u}=theme(v);
  layer(()=>{
    if(!style&&d<2){pair(32,()=>{chain(11,8,38);knob(11,8)})}
    else{button(9,12,47,39,b,4);bar(12,15,41,b[0],35);button(6,10,53,6,b,2)}
    button(5,47,55,6,b);button(7,30,51,5,b);pair(32,()=>button(10,51,7,6,b));
    if(style===1){for(let j=0;j<2;j++)for(let k=0;k<3;k++){
      const x=12+k*14,y=16+j*16;drawer(x,y,13,15,j%2?b:wood);blade(x+5,y+6,4,-3,fern,2)
    }sprig(32,11)}
    else if(style===2){for(let i=0;i<6;i++)tinyCup(18+13*(i%3),23+floor(i/3)*17,i%2?pink:mint);ribbon(32,11,pink)}
    else if(style===3){for(let j=0;j<2;j++)for(let k=0;k<3;k++){
      const x=12+k*14,y=16+j*16;button(x,y,13,15,k%2?wood:chocolate);bar(x+4,y+2,3,peach[5],11);bar(x,y+6,13,peach[5]);
    }bean(32,12)}
    else if(style===4){spines(12,30,8,2);spines(12,47,4,4);book(32,41,20,6,wood);book(36,35,16,6,jade);feather(35,20,peach)}
    else if(style===5){
      for(let j=0;j<4;j++)facet(17+j*10,23,4,7,[pink,iris,sky,jade][j]);moon(24,41,7,snow);star(42,40,7,butter);
      for(let x of [24,34,44])bar(x,14,1,brass[4],34);spark(42,12)
    }else{
      if(u===0)spines(12,30,4,e);
      else if(u===1)tinyCup(19,23,m);
      else if(u===2){terracotta(21,29,7,8,m);sprig(21,21)}
      else{drawer(13,16,19,14,b);miniature(23,23,v)}
      daisy(42,23,v,4);
      if(e===0){drawer(12,34,20,14,b);drawer(32,34,21,14,b)}
      if(e===1){book(14,40,24,7,a);book(18,35,17,6,m);miniature(45,40,v)}
      if(e===2){tinyCup(18,40,a);tinyCup(41,40,c)}
      if(e===3){daisy(17,40,v);spines(24,47,6,d)}
      if(d===0)vine(53,24,19);
      if(d===1)pair(32,()=>button(9,11,6,4,a));
      if(d===2)pair(32,()=>{chain(11,14,8);knob(11,24,a)});
      if(d===3)pair(32,()=>{bar(8,15,2,c[4],32);knob(9,11)});
      if(d===4){l(a[3],6,12,32,2,58,12);l(a[5],7,13,32,3,57,13)}
      crest(v,32,10)
    }
  })
}
export function mirror(v){
  const {m,a,b,c,u,d,e}=theme(v);
  layer(()=>{
    const type=[4,0,3,2,5,4,0,3,1,5,2,0,2,4,5,3,4,2,0,5][v];
    for(let j=0;j<6;j++)contour(type,11+j,8+j,43-2*j,47-2*j,[b[0],b[4],b[2],a[4],a[6],m[1]][j]);
    mask(()=>contour(type,17,14,31,35,sky[4]),()=>{
      bar(17,14,31,silver[3],4);bar(17,18,31,lake[4],9);bar(17,38,31,snow[4],11);
      poly(sky[5],17,30,39,10,48,12,17,42);
      l(white,16,44,50,10);l(snow[6],18,48,54,12);l(sky[5],28,50,47,30)
    });
    if(e===0) {vine(13,26,16+d);bloom(16,44,a,4)}
    if(e===1) {pair(32,()=>{puff(13,28,7,7,b);daisy(13,27,v)})}
    if(e===2) {button(7,51,51,6,b);ribbon(42,48,m,1)}
    if(e===3){pair(32,()=>{arc(12,29,6,16,a[4],.25,.75,2);l(a[4],12,13,19,13);facet(12,44,3,6,m)});facet(32,54,4,7,a)}
    crest(v,32,9);spark(40,23)
  })
}
function lamp(v,style=0){
  const {m,a,b,c,u,d,e}=theme(v);
  layer(()=>{
    if(style){
      button(17,49,31,6,b);button(12,54,41,6,brass);button(29,26,7,24,b);
      if(style===1){for(let i=0;i<3;i++){stem(30,48,(i-1)*14,i%2?22:12);bloom(30+(i-1)*14,i%2?20:32,peach,9);puff(30+(i-1)*14,i%2?20:32,4,5,butter)}}
      if(style===2){jar(32,32,linen,butter);bar(20,22,25,butter[5],18);star(32,30,9,brass[4]);spark(32,30)}
      if(style===3){
        cloud(32,24,snow,5);cloud(19,29,linen);cloud(42,30,snow);ribbon(32,37,sky);
        star(32,19,10,butter[4]);spark(32,19);blink(13,17)
      }
      if(style===4){arc(32,29,22,21,sky[5],0,1,2);puff(32,29,20,19,mint);fish(28,23,tea);at(35,37,()=>fish(0,0,ruby),true);glint(19,16);spark(46,34)}
      if(style===5){rainbow(32,34,26);puff(32,32,13,13,iris);facet(32,31,10,15,mint);star(32,30,6,bone);spark(48,16)}
      return
    }
    button(16+d,54,33-2*d,6,b);
    if(u===0){button(22,48,21,7,brass);rod(32,51,32,22,b);puff(32,44,8,8,m)}
    if(u===1){pair(32,()=>rod(26,55,31,27,b));rod(32,53,32,26,brass)}
    if(u===2){arc(32,38,10,14,b[3],0,1,4);arc(32,38,9,13,c[4]);facet(32,40,6,10,a)}
    if(u===3){button(24,32,17,22,b,5);filigree(32,46,a)}
    puff(32,29,10,10,butter);chain(44,28,12);dot(44,41);
    if(d===0||d===3){
      poly(m[0],9,32,19,12,45,12,55,32);poly(m[4],11,31,20,13,44,13,53,31);
      for(let j=-2;j<=2;j++)l(m[2],31+j*5,14,31+j*9,31);
      button(11,29,43,5,a);button(18,10,29,5,a);
      if(d===3)for(let x=13;x<55;x+=6)puff(x,33,4,3,a)
    }else if(d===1){puff(32,19,18,13,m);button(12,28,41,6,a);bar(13,29,39,bone)}
    else if(d===2){button(14,10,37,24,m,4);bar(19,14,27,butter[5],16);pair(32,()=>bar(18,12,2,b[1],20))}
    else{poly(m[0],11,27,16,15,32,7,48,15,53,27,32,36);facet(32,21,19,14,m);pair(32,()=>facet(16,26,4,9,a))}
    crest(v,32,15+e*2);if(u===0||u===3)miniature(32,48,v);if(e===3)spark(51,38)
  })
}
export function teapot(v,style=0){
  const {m,a,b,c,d,e,u}=theme(v);
  layer(()=>{
    arc(47,33,13,13,m[0],.65,1.31,6);arc(47,33,13,13,m[4],.65,1.31,4);
    arc(47,33,12,12,m[6],.75,.96);button(22,51,24,6,b);
    poly(m[0],26,37,12,29,10,21,1,21,7,38,24,48);
    poly(m[4],26,39,10,30,9,22,3,22,8,37,23,45);l(m[6],5,24,10,34,18,37);button(1,19,11,5,a);
    if(style===1||d===0){puff(32,36,20,17,m);puff(30,34,17,16,m);blade(32,18,16,-10,fern,4)}
    else if(style===3||d===2){button(15,19,35,35,m,6);oval(33,47,16,6,m[3]);bar(18,27,28,m[4],20)}
    else if(style===5||d===4){puff(33,30,14,15,m);puff(33,41,20,13,a);bar(17,40,33,m[5],3)}
    else {puff(33,39,18+e,14+u,m);button(18,20,31,11,m)}
    button(18,18,30,7,a);puff(33,18,12,5,m);knob(33,12,b);
    if(style===1){plum(33,13,ruby,5);bloom(32,36,linen,4)}
    else if(style===2){ribbon(33,20,ruby);star(33,38,7,bone);sprig(33,12)}
    else if(style===3){for(let x=21;x<50;x+=7)for(let y=29;y<47;y+=7)oval(x,y,2,2,snow[6]);facet(33,13,4,8,sky)}
    else if(style===4){bar(18,31,31,bone,13);for(let x=20;x<48;x+=7)diamond(x,37,3,5,lake[3]);arc(33,17,18,12,silver[3],.43,1.01,3)}
    else if(style===5){moon(34,35,11,tea);star(35,33,6,butter);for(let x of [22,40,45])blink(x,38)}
    else{
      if(e===1)arc(32,23,17,17,b[3],.47,1.03,3);
      if(e===2)pair(33,()=>chain(18,22,9));
      if(e===3)pair(32,()=>facet(17,21,3,7,c));
      daisy(33,12,v);crest(v,33,36);arc(33,40,14,9,c[6],.1,.4)
    }
  })
}
export function planter(v,style=0) {
  const {m,a,b,c,d,e,u}=theme(v);
  layer(()=>{
    if(style===4){oval(32,48,26,10,lake[1]);oval(32,45,26,9,jade[4]);lotus(32,42,snow,jade,2);return}
    const h=15+2*u;
    if(u===0||style===1||style===3){terracotta(32,58,19,h,m);button(16,55,32,5,b)}
    else if(u===1){puff(32,48,17,11,m);button(15,38,35,6,a)}
    else if(u===2){button(11,37,43,20,b);button(9,36,47,6,m);stitch(15,51,35,brass[5])}
    else{waveCup(32,44,b,m);button(15,56,35,5,b)}
    if(style===1){for(let j=-2;j<=2;j++){
      const x=32+j*10,y=14+abs(j)*6;stem(32,40,j*10,40-y);for(let k=0;k<3;k++)blade(x-j*k,y+k*3,4-j,-4,jade,2)
    }sprig(32,40)}
    else if(style===2){leafy(23,36);leafy(40,34);bun(32,26,snow);for(let x of [15,45,32])daisy(x,40-x%9,6)}
    else if(style===3){
      rod(32,43,28,20,oak);rod(32,37,46,23,wood);rod(29,30,16,25,oak);
      for(let [x,y]of [[16,21],[28,15],[47,22],[29,25],[38,16]]){puff(x,y,11,9,pink);bloom(x-4,y-3,linen);bloom(x+4,y+3,pink)}
    }else if(style===5){stem(32,41,-7,25,jade);stem(31,37,10,17);star(25,14,12,iris[4]);star(43,20,8,pink[4]);spark(25,14);spark(43,20);leafy(30,38,jade)}
    else {
      for(let j=-1;j<=1;j++){
        const x=32+j*(12+e),y=11+(j===0?0:10)+((j+1)*v)%6;
        stem(32+j*5,40,x-32-j*5,40-y,v===18?jade:fern);
        if(!j)daisy(x,y,v,5);else if(v===14||v===13||v===12||v===19)miniature(x,y,v);else bloom(x,y,j===1?m:a,4)
      }
      leafy(31,39,e===3?jade:fern);crest(v,32,47);
      if(e===0)vine(14,32,15);if(e===2)vine(49,32,10);if(e===3)spark(47,12);
    }
  })
}

export function seats(x,y,w,h,m=tea,a=wood){
  at(x,y,()=>{
    button(0,0,w,h,a,4);
    button(0,0,w,h-3,m,4);box(3,1,w-6,h-7,m[5],3);
    box(3,3,w-5,h-8,m[4],3);bar(3,h-5,w-6,m[2]);stitch(7,h-4,w-13,m[6])
  })
}
export function chair(v,style=0){
  const {m,a,b,c,d,u,e}=theme(v);
  const wide=style===3||style===5||style===4;
  const r=wide?28:20+d;
  layer(()=>{
    pair(32,()=>button(15-(r-20),43,7,16,b));
    if(style===4){
      button(10,7,45,37,b);bar(13,11,40,sky[3],30);
      mask(()=>bar(14,11,36,sky[3],30),()=>skyThrough(16));
      bar(31,10,3,b[2],29);bar(12,23,40,b[2],3);spines(13,36,3)
    }else{
      if(style===2||v===7){pair(32,()=>{puff(17,14,7,7,b);puff(17,14,5,5,a)})}
      if(style===5||v===18){pair(32,()=>{wing(17,23,snow);facet(10,15,3,7,jade)})}
      const s=style===1?4:style===3?1:style===5?0:[0,3,1,5,3,4,0,3,2,5,3,4,1,2,5,2,0,4,2,3][v];
      const w=r-4,y=11+(wide?4:u);
      for(let j=0;j<5;j++)contour(s,32-w+j,y+j,w*2+1-j*2,35-j*2,[b[0],b[3],b[5],m[1],m[3]][j]);
      if(style===3){for(let x=15;x<=50;x+=7)for(let yy=23;yy<34;yy+=6)diamond(x,yy,4,4,x%2?chocolate[2]:wood[3])}
      else if(style===2){
        puff(32,29,8,6,linen);knob(32,27,oak);pair(32,()=>bar(24,21,2,ink,3));bar(31,31,3,ink)
      }else {
        for(let x=23;x<=41;x+=6){p(x,24,m[0]);p(x-1,25,m[5]);p(x+1,23,m[2]);bar(x,31,2,m[1])}
        if(style===1)plum(32,14,grape,7);else if(style===5)arc(32,27,15,8,c[5],.52,1);else crest(v,32,y+3);
      }
    }
    if(!style&&[1,6,14,15,19].includes(v)){
      pair(32,()=>{button(31-r,20,6,33,b);knob(34-r,19,brass)})
    }
    seats(32-r,35,r*2+1,17,m,b);
    if(wide){bar(32,37,1,m[1],10);bar(33,38,1,m[5],7)}
    pair(32,()=>{
      const x=31-r;
      if(e===1&&!style){
        button(x,28,11,20,a);button(x+1,26,9,10,m);dot(x+5,31,brass)
      }else{
        button(x,28,10,21,m,4);puff(x+4,32,6,6,m);dot(x+4,32,brass)
      }
    });
    if(!style&&u===0){puff(26,33,9,7,a);daisy(26,33,v)}
    else if(!style&&e===3){pair(32,()=>facet(36-r,32,3,5,a))}
    else if(!style&&d%2)stitch(22,42,21,c[5]);
    if(style===5)pair(32,()=>{puff(19,32,8,7,iris);star(19,32,5,snow[5])});
    if(style===4){book(39,35,14,6,jade);book(42,30,13,6,ruby)}
  })
}
export function pillow(x,y,m=snow,a=linen){
  at(x,y,()=>{
    poly(m[1],-11,1,-9,-7,8,-6,11,4,0,7,-10,5);
    poly(m[4],-10,1,-8,-6,7,-5,9,3,0,6,-9,4);
    poly(m[5],-8,-5,7,-5,4,-2,-8,2);
    l(m[6],-9,1,-8,-4,-7,-5,5,-5);l(a[3],-5,2,1,3,7,1)
  })
}
export function bed(v,style=0){
  const {m,a,b,c,d,u,e}=theme(v);
  layer(()=>{
    const tint=style===4?snow:style===5?sky:m;
    if(style===5||!style&&[5,10,16,18,19].includes(v)){
      for(let x of [6,53])button(x,11,5,35,b);
      if(style===5||e===3){
        poly(tint[0],1,15,32,3,63,15);poly(tint[4],4,14,32,5,60,14);moon(32,12,8,snow)
      }
      button(3,13,59,6,b);
      for(let x=8;x<59;x+=10)puff(x,18,5,4,tint);
      pair(32,()=>{poly(a[2],6,16,16,16,10,36,3,37);poly(a[5],8,16,13,16,9,35,4,36)});
      if(v===10)ribbon(32,14,ruby,1);
    }else if(style===3||v===0||v===8){
      l(b[1],10,35,16,16,32,13,46,15,57,11);for(let [x,y] of [[17,16],[24,12],[39,14],[52,12]]){blade(x,y,5,-5,fern,2);bloom(x,y,tint,4)}
    }else{
      const tp=style===1?0:[3,1,0,3,5][d];
      contour(tp,6,19-u,51,28,b[0]);contour(tp,8,21-u,47,25,b[4]);contour(tp,10,23-u,43,22,b[2]);
      if(style===2){for(let x=18;x<=50;x+=10)star(x,27,6,butter[5],6,0,.83)}
      else if(style===4){cloud(21,24);cloud(40,25)}
      else crest(v,31,19)
    }
    pair(32,()=>button(7,45,7,12,b));
    button(5,38,55,15,b);button(4,33,57,16,linen);
    pillow(19,31,style===3?peach:linen,a);pillow(42,30,a,b);
    button(5,34,55,14,tint,3);
    if(style===1||!style&&u===0){
      for(let i=0;i<7;i++)for(let j=0;j<2;j++)bar(8+i*7,35+j*5,7,(i+j)%2?tint[5]:a[3],5);
      stitch(10,40,42,bone)
    }else if(style===2||e===0){
      for(let x=10;x<=53;x+=6)bar(x,34,3,tint[5],11);
      bar(6,44,52,linen[5],2)
    }else{
      for(let x=9;x<=53;x+=8)diamond(x,40,3,4,tint[5]);stitch(7,44,48,tint[2])
    }
    pair(32,()=>{
      button(3,31,6,21,b);knob(6,31,brass);
      if(v%2===0)button(3,46,8,5,b)
    });
    if(style===1)heart(33,43,pink);
    else if(style===2)ribbon(32,42,brass);
    else if(style===3)bloom(31,44,pink,5);
    else if(style===4)star(34,42,7,lemon);
    else if(style===5){spark(55,17);moon(32,41,7,snow)}
    else daisy(33,42,v)
  })
}
export function table(v,style=0){
  const {m,a,b,d,e,u}=theme(v);
  const r=style===5?19:25+v%3,top=style===5?40:31;
  layer(()=>{
    if(style===3||style===5||!style&&[1,5,7,13,16,19].includes(v)){
      button(27,top,11,56-top,b);
      button(15,52,35,6,b);button(23,47,19,7,b);knob(32,44,brass);
      if(!style&&e>1)pair(32,()=>blade(32,50,-13,-10,m,3))
    }else {
      pair(32,()=>{button(12+u,top,7,56-top,b);button(11+u,51,9,6,b);if(d===3)rod(32,top+7,17,top+20,b)});
      button(12,top,41,10,b);filigree(32,top+5,brass)
    }
    if(style===3||style===4||style===5||!style&&u%2){
      oval(32,top,r+1,9,b[0]);oval(32,top-2,r+1,9,b[3]);oval(32,top-5,r+1,9,b[5]);
      oval(32,top-5,r-2,7,m[3]);arc(32,top-5,r-4,6,m[5]);
    }else{
      button(32-r,top-6,r*2+1,12,b);poly(b[5],32-r,top-5,37-r,top-12,27+r,top-12,32+r,top-5);
      bar(37-r,top-10,2*r-10,m[4],6);
      if(style===2)for(let x=10;x<=54;x+=7)puff(x,top-4,4,5,brass)
    }
    if(style===1){tinyCup(21,21,sky);daisy(35,24,4);plum(46,19,ruby,4)}
    else if(style===2){puff(32,22,13,6,wood);puff(32,20,12,5,brass);bar(28,15,8,lemon,5);blink(24,16)}
    else if(style===3){button(28,11,9,14,mint);bloom(32,10,pink,6);tinyCup(18,24);tinyCup(46,24,pink)}
    else if(style===4){tinyCup(18,24,jade);tinyCup(44,22,mint);puff(32,18,7,6,sky);knob(32,11,brass);moon(32,36,6,butter)}
    else if(style===5){puff(32,21,14,14,iris);moon(33,20,11,snow);arc(32,22,20,5,brass[5],0,1,2);spark(43,11)}
    else{
      if(e===0){tinyCup(45,24,linen);tinyCup(18,24,a);}
      else if(e===1){book(12,20,16,6,a);tinyCup(45,21,m)}
      else if(e===2){terracotta(19,25,6,8,m);sprig(19,16);tinyCup(45,24,cup(v))}
      else{puff(32,15,11,9,b);pair(32,()=>facet(15,22,3,6,m))}
      crest(v,32,19);miniature(32,34,v)
    }
  })
  function cup(n){return n===10?pink:linen}
}
export function stool(v) {
  const {m,a,b,d,u,e}=theme(v);
  layer(()=>{
    if(u===0){button(19,32,27,25,b);drawer(20,37,25,14,b)}
    else if(u===1)pair(32,()=>rod(12,55,25,30,b));
    else if(u===2){button(26,31,13,21,b);button(15,50,35,8,b);knob(32,43,brass)}
    else{pair(32,()=>button(13,39,8,18,b));button(18,35,28,11,b)}
    if(d===4)puff(32,35,26,13,a);
    else button(11,27,43,17,b,5);
    if(d===1||d===3){for(let x of [18,32,46])puff(x,25,10,10,m);button(8,25,49,10,m)}
    else{puff(32,27,21+u,12,m);arc(32,25,20+u,10,m[6],0,.5)}
    if(e===1)pair(32,()=>trimStitch(15,32));
    if(e===2)ribbon(32,40,a,0);
    if(e===3)pair(32,()=>facet(11,32,4,8,a));
    crest(v,32,23)
  })
  function trimStitch(x,y){l(a[5],x,y,x+8,y+3,x+13,y-1);knob(x+7,y+3,brass)}
}
function carpets(style){
  layer(()=>{
    if(style===1){carpet(8,10,48,43,pink);bun(32,32,snow);
      for(let [x,y]of [[17,18],[46,36],[17,42],[45,21]]){oval(x,y,3,2,pink[6]);pts(bone,x-2,y-4,x,y-4,x+2,y-4)}}
    if(style===2){for(let x=0;x<3;x++)for(let y=0;y<(x===1?3:2);y++){let i=16+x*16,j=15+y*17+(x===1?0:9);star(i,j,11,brass[0],6,0,.87);star(i,j,10,brass[4],6,0,.87);star(i,j,7,brass[5],6,0,.87);star(i,j,5,tea[3],6,0,.87)}daisy(32,32,9)}
    if(style===3){oval(32,33,29,22,lake[1]);for(let j=0;j<7;j++)oval(32,32,28-j*4,21-j*3,j%2?sky[6]:sky[3]);facet(33,27,6,10,jade)}
    if(style===4){carpet(5,11,54,42,lake);for(let i=0;i<3;i++)for(let x of [15,32,49])arc(x,33+i*6,8,7,sky[4+i],.5,1,3);moon(34,24,8,butter)}
    if(style===5){carpet(5,8,54,49,iris);star(32,32,21,brass[1],8);star(32,31,19,brass[5],8);star(32,31,14,sky[4],8);facet(32,31,7,10,snow);pair(32,()=>{spark(16,18);spark(16,43)})}
  })
}

const series=[[0,10,12,5,18],[0,6,3,15,19],[0,8,3,14,19],[0,8,5,13,18],[0,4,12,8,17],[6,6,0,16,17],[2,4,3,14,18],[0,9,4,5,13],[0,4,15,13,19],[0,9,12,13,19]];
export function paint(i){
  if(i>=230 && i<280){
    const k=floor((i-230)/5),variant=(i-230)%5,v=series[k][variant];
    const fn=[casement,clock,display,lamp,teapot,planter,chair,bed,table,(_,style)=>carpets(style)][k];
    if(!fn)return false;
    fn(v,variant+1);return true
  }
  if(i>=280&&i<780){
    const v=floor((i-280)/25),k=(i-280)%25;
    const fn=({0:casement,1:clock,2:display,5:mirror,6:lamp,7:teapot,8:planter,12:chair,13:bed,14:table,17:stool})[k];
    if(!fn)return false;
    fn(v);return true
  }
  return false
}
