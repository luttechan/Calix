import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial} from "./hearth.mjs";
import {rod,sword,lotus,compass,jar,mug,letter,basket,bell,waveCup} from "./rewards.mjs";

// These six collections revisit the same kinds of objects. Their hardware
// and inlays tell where they were found even in a greyscale inventory.
const locales=[
  [pink,linen,ruby,wood], [sky,brass,iris,coalM], [jade,sky,butter,oak],
  [iris,mint,snow,lake], [tea,wood,fern,chocolate], [fern,snow,sky,oak]
];
function sign(v,x,y,r=0){
  at(x,y,()=>{
    switch(v){
      case 0:blade(-2,1,-6,3,fern,2);blade(2,0,6,-3,fern,2);bloom(0,0,pink,4+r);break;
      case 1:star(0,0,7+r,brass[0]);star(0,-1,6+r,butter[4]);star(0,-1,4+r,bone);p(1,0,white);break;
      case 2:facet(0,0,5+r,7+r,sky);blink(-4,-4);break;
      case 3:moon(0,0,7+r,snow);blink(3,0,lemon);break;
      case 4:book(-8,-4,15+r,6,oak);book(-5,0,13,6,ruby);bar(2,3,2,brass[4],5);break;
      case 5:poly(lake[0],-9,5,-2,-6,2,-1,5,-3,11,5);
        poly(lake[4],-8,4,-2,-5,0,4);poly(bone,-6,-1,-2,-6,1,-1,-2,-2);
        blade(4,6,5,-6,fern,2);break
    }
  })
}
function trim(v,x,y,d=1){
  at(x,y,()=>{
    if(v===0){sprig(1,2,jade);rose(0,0,pink)}
    else if(v===1){chain(0,-5,8);sparkle(0,4,brass,5)}
    else if(v===2){oval(0,0,6,3,sky[4]);arc(0,0,6,3,snow[6],.1,.65);facet(-2,-4,2,4,sky);blink(3,2)}
    else if(v===3){wing(4,1,snow);puff(3,-1,4,4,mint)}
    else if(v===4){poly(ruby[1],-4,-6,4,-6,4,7,0,4,-4,7);bar(-3,-5,6,ruby[4],9);dot(0,0)}
    else {blade(2,2,-4,-10,fern);blade(2,2,-10,-4,jade);cone(2,1)}
  },d<0)
}
function jamPot(x,y,m,n) {
  at(x,y,()=>{
    button(-6,-5,13,15,m);button(-7,-8,15,5,n,1);
    star(0,2,4,bone,5);bar(-4,-3,1,m[6],5);stitch(-5,-6,10,n[6])
  })
}
function collections(i,v){
  const [m,n,a,b]=locales[v],d=v%3,e=v%2;
  layer(()=>{
    switch(i){
      case 0:{
        const r=21+d;
        chain(27+v,3,9);moon(29,34,r,m,.14);vine(14+d,21,21,fern,v);
        for(let j=0;j<4;j++)bloom(14+j*6,42+round(7*sin(j*.7)),j%2?a:n,3);
        chain(36,16,9+d*2);sign(v,37,31+d*2,2);
        trim(v,18,19);spark(52,41,n[6]);break
      }
      case 1:{
        const r=5+d*3;
        l(brass[3],19,13,32,3,45,13);
        button(10-d,10,45+d*2,47,b,r);box(13,13,39,40,brass[4],r-2);box(14,14,37,38,m[1],r-2);
        box(16,16,33,34,m[3],r-3);
        for(let x=21;x<=45;x+=7)for(let y=20;y<=49;y+=6)p(x,y,m[5]);
        puff(32,43,12,8,n);bun(32,37,v===4?peach:snow,e);ribbon(32,44,a,0);sign(v,32,12);
        pair(32,k=>{knob(16,51,brass);if(k===e)trim(v,15,45)});break
      }
      case 2:{
        const sep=11-d;
        button(10,14-d,45,34+d,b);bar(13,15,39,b[0],30);
        [32-sep-2,32,34+sep].forEach((x,j)=>jamPot(x,33-(j===e?5:0),[n,m,a][j],j===0?a:n));
        button(5,41,55,7,b);button(7,10,51,6,b);bar(11,43,42,n[5]);
        pair(32,k=>{button(10,47,6,7,brass);if(k===e)vine(11,13,17+d*2)});
        sign(v,32,12);trim(v,50,41,-1);break
      }
      case 3:{
        button(14-d,53,37+2*d,7,b);oval(32,53,15,4,n[4]);rod(22,53,22,19,b);
        arc(32,20,11,13,fern[2],.5,1,4);arc(32,20,10,12,fern[5],.5,1);
        blade(21,30,-11,-11,fern);blade(21,38,12,-8,jade);puff(45,37,6,6,butter);
        for(let j=-1;j<=1;j++){const dx=j*(7+d);const y=35-abs(j)*3;
          poly(m[1],41,18,49,18,dx+51,y,dx+44,y+3,dx+38,y);
          poly((j===0?n:m)[4],43,19,47,19,dx+49,y-1,dx+44,y+2,dx+39,y-1);
          l(m[6],42,20,dx+41,y-2)}
        sign(v,19,46);spark(55,43);break
      }
      case 4:{
        oval(32,53,24,5,b[1]);oval(32,52,23,4,n[4]);mug(29,39,m);
        oval(29,25,12,3,fern[2]);for(let j=-1;j<=1;j++){stem(29+j*6,25,j*3,12+d-j*j*4);bloom(29+j*9,12-d+j*j*4,j?n:a,4)}
        sign(v,29,37);if(!e)trim(v,46,49,-1);break
      }
      case 5:{
        button(11,14,42,32,b,6+d);button(13,15,38,27,n,5);heart(32,27,a);
        button(9,38,46,17,m,4);bar(13,45,37,n[6]);oval(32,39,20,4,brass[3]);arc(32,36,10,4,brass[6]);
        chain(32,29,8);sign(v,32,12);heart(32,48,a);
        l(brass[3],51,46,58,46,58,39);knob(58,38);
        if(v===1||v===3)pair(32,()=>wing(16,24,n));else trim(v,14,41);break
      }
      case 6:case 14:{
        const lift=i===14?3:0;
        for(const x of [16-d,41+d])button(x,34,8,20+lift,b);
        button(12,34,41,10,b);bar(12,37,41,n[5]);
        puff(32,28-lift,23+d,13+lift,m);arc(32,27-lift,22+d,10+lift,n[6],0,.5);
        if(lift){oval(32,20,24,9,b[1]);oval(32,18,23,9,b[3]);
          for(let y=14;y<23;y+=4)for(let x=16+(y%8);x<51;x+=7)l(b[5],x-2,y,x,y+2,x+2,y)
          blade(32,11,15,-6,fern);button(30,7,6,9,wood);sign(v,32,37)
        }else{trim(v,16,23);sign(v,32,31)}
        break
      }
      case 7:{
        button(29,3,7,8,brass);
        poly(m[0],6,24,32,7,58,24,58,54,8,54);bar(11,24,43,m[2],27);
        poly(m[4],6,24,32,7,58,24);poly(m[5],16,24,32,7,40,24);
        for(let x=12;x<56;x+=10)puff(x,23,5,4,n);
        pair(32,()=>{
          poly(m[1],7,23,22,24,14,43,21,58,6,57);poly(m[4],9,24,20,25,13,42,18,55,7,55);bar(7,40,10,n[5],3);
        });
        puff(32,52,18+d,7,n);ribbon(14,40,a,0);sign(v,32,14);
        chain(32,26,7);if(e)star(32,35,5,lemon);else heart(32,35,a);break
      }
      case 8:
        basket(32,35,b);bun(20+d*3,25,n,e);puff(43,27,9+d,8,a);
        star(44,26,6,n[6]);button(26,27,10,8,m);sign(v,32,41);trim(v,11,34);break;
      case 9:{
        puff(33,37,25,15,m);arc(33,36,24,13,n[6],.04,.53);
        poly(m[0],10,31,10,15,21,24,30,22,40,15,39,35);poly(m[4],12,31,12,18,22,26,31,24,38,18,36,34);
        poly(a[3],14,26,14,21,19,26);poly(a[3],32,26,37,21,36,26);
        oval(24,31,16,10,m[4]);oval(25,35,8,5,n[6]);bar(16,31,5,ink);bar(29,31,5,ink);
        p(24,34,m[0]);arc(44,38,15,13,m[0],-.2,.45,6);arc(44,38,14,12,n[4],-.2,.45,4);
        sign(v,41,41);if(e)trim(v,13,43);break
      }
      case 10:case 11:{
        if(i===10){
          const k=5+d;
          ovalDots(32,32,16+d,14,k,(x,y,j)=>puff(x,y,11,10,j%2?n:m),-.25,.75);
          ovalDots(32,32,15,13,k,(x,y,j)=>arc(x,y,7,6,bone,.33,.8),-.25,.75);
          puff(32,32,12,11,a);
        }else{
          pair(32,()=>{
            puff(18,42,11,10,m);puff(17-d,23,14,13,n);puff(16-d,22,8,7,m);
            star(15-d,20,6,bone);oval(18,42,7,5,n[4]);oval(17,41,4,3,a[4]);l(b[2],32,23,27,11,23,9);knob(23,9,a)
          });puff(32,33,5,15,b)
        }
        sign(v,32,32,1);break
      }
      case 12:{
        oval(32,53,17+d,5,b[1]);oval(32,51,16+d,5,n[4]);
        rod(32,50,32,20,fern);blade(32,44,13,-8,fern);blade(32,41,-11,-9,jade);
        lotus(32,32,m,n,d);puff(32,16,7,9,butter);sign(v,32,50);trim(v,15,22);break
      }
      case 13:
        roundel(32,31,23+d,23+d,b);roundel(32,31,21,21,n,sky[4]);
        mask(()=>oval(32,31,17,17,sky[4]),()=>{poly(sky[5],10,22,30,11,39,12,14,40);l(white,17,43,49,11);l(sky[6],20,46,50,16)});
        sign(v,32,9);trim(v,15,47);pair(32,()=>{diamond(8-d,31,4,4,m[5]);dot(8-d,31,a)});
        if(e)ribbon(32,49,a,0);break;
      case 15:{
        button(6,12,53,5,b);poly(m[0],13,17,51,17,51,58,32,49-d,13,58);poly(m[3],15,18,49,18,49,54,32,45-d,15,54);
        l(n[5],18,21,18,48,32,41,46,48,46,21);ribbon(32,18,n,2);trim(v,10,13);sign(v,32,33);break
      }
      case 16:{
        carpet(11,6,42,52,m,n,3+d);box(17,12,30,39,b[0],d+1);
        for(let j=0;j<2;j++)for(let x=21;x<46;x+=8)blink(x,15+j*31,n[5]);
        moon(31,32,13,n);sign(v,37,28);trim(v,13,48);break
      }
      case 17:{
        rod(14+e*5,55,39,24,m);star(40,22,19,brass[0]);star(40,21,17,brass[5]);star(40,21,13,m[3]);sign(v,40,21,1);trim(v,23,40);
        spark(17,15);break
      }
      case 18:{
        rod(15,56,38+e*4,22,b);puff(33,23,20+d,15,m);
        arc(34,23,18+d,14,n[6],.53,.89);button(12-d,10,9,27,b);button(44+d,10,9,27,b);
        button(10-d,10,6,27,n);button(50+d,10,6,27,n);
        blade(33,10,13,-6,fern);cone(31,11,b);sign(v,32,25);break
      }
      case 19:{
        pair(32,()=>{arc(32,30,19,22,b[0],.22,.59,6);arc(32,30,19,22,brass[4],.22,.59,3);
          blade(15,25,-7,-13,fern,4);blade(16,23,8,-11,jade,4)});
        for(let x=19;x<48;x+=5)bar(x,22,1,n[6],23);
        button(14,19,37,5,b);button(19,44,27,6,brass);button(22,50,21,6,m);
        sign(v,32,48);trim(v,15,26);break
      }
      case 20:{
        pair(32,()=>wing(16,32,n));arc(32,19,10,11,b[3],.45,1.05,4);
        button(14,20,37,33,m,5);button(13,19,39,19,b,5);bar(17,30,31,a[4],3);
        for(let x of [20,39])button(x,34,5,12,brass);
        sign(v,32,33);trim(v,48,15,-1);break
      }
      case 21:
        arc(32,22,20,16,brass[1],0,1,3);arc(32,22,19,15,brass[6]);plum(32,40,a,16);
        sprig(32,24);sign(v,32,40);trim(v,15,20);break;
      case 22:
        star(32,32,27,m[0]);star(32,31,25,m[4]);star(32,30,21,n[5]);star(32,32,17,m[3]);
        if(v===0||v===2)rainbow(32,22,15);if(v===1||v===3)pair(32,()=>wing(17,37,n));
        if(v===4||v===5)trim(v,16,41);
        sign(v,32,30);spark(9,17);spark(54,42);break
    }
  })
}
function pedestal(x=32,y=54,m=coalM,n=brass){
  button(x-19,y-4,39,8,m,2);button(x-14,y-9,29,6,n,1);bar(x-16,y+1,33,n[4]);facet(x,y-3,3,5,n)
}
function globe(x,y,r,m=sky,n=brass){
  roundel(x,y,r,r,n,m[0]);oval(x,y,r-3,r-3,m[1]);
  ovalDots(x,y,r-6,r-7,9,(u,v,k)=>k%4? p(u,v,m[6]):blink(u,v,n[6]));
  arc(x,y,r-3,r-3,m[4],.48,.68);arc(x,y,r-4,r-4,m[3],.72,.85);
  arc(x,y,r-3,r-3,m[3],.07,.35,2)
}
function cosmic(i) {
  if(i===227)return sword(snow,jade,2);
  layer(()=>{
    switch(i){
      case 200:
        poly(lake[0],12,30,21,34,39,9,51,4,45,29,19,58);poly(sky[3],14,31,25,33,39,10,49,6,43,29,19,55);
        poly(jade[5],19,55,25,35,48,9,40,31);poly(sky[6],27,34,43,15,29,36);poly(sky[1],23,48,39,31,42,21);
        facet(15,21,5,9,jade);facet(44,43,6,10,sky);spark(32,22);break;
      case 201:
        pedestal(32,55,lake,wood);arc(32,20,10,15,brass[4],.47,1.03,2);button(16,18,33,28,lake);
        bar(20,20,25,sky[4],24);bar(22,22,20,sky[5],21);moon(33,32,10,linen);
        for(let x of [21,41])bar(x,18,2,lake[1],27);
        poly(lake[0],9,20,31,8,55,20);poly(sky[3],14,18,31,9,39,18);button(10,18,45,4,brass);spark(33,32);break;
      case 202:
        moon(34,25,21,snow);oval(32,50,22,8,jade[1]);oval(32,48,22,7,jade[4]);
        lotus(32,44,snow,jade,2);facet(32,27,4,8,sky);spark(48,16);break;
      case 203:
        star(32,32,30,silver[1],8);star(32,32,27,snow[4],8);compass(32,32,21,silver,sky,1);
        pair(32,()=>{wing(16,37,snow);facet(11,33,3,5,sky)});break;
      case 204:
        button(27,8,11,22,sky);puff(32,38,19,20,sky);
        mask(()=>oval(32,38,17,17,jade[3]),()=>{
          oval(26,28,10,12,sky[5]);oval(25,38,8,9,lake[3]);arc(26,36,10,9,sky[6],.33,1,3);
          arc(30,39,10,8,mint[4],.21,.8,2);arc(39,31,13,14,white,.14,.49);
          fish(34,46,jade)
        });
        button(24,9,17,6,brass);button(27,4,11,7,wood);chain(45,22,10);facet(45,38,3,6,sky);glint(17,32);break;
      case 205:
        arc(32,32,28,13,brass[1],0,1,5);arc(32,32,27,13,brass[4],0,1,3);
        for(let j=-2;j<=2;j++){
          let y=36-abs(j)*3;
          facet(32+j*11,y,6,17-abs(j)*3,[sky,iris,jade][abs(j)]);
          spark(32+j*11,y-9)
        }
        pair(32,()=>wing(22,39,snow));sparkle(32,40,brass,6);break;
      case 206:
        pedestal(32,55,oak,chocolate);
        button(26,6,12,41,oak);
        poly(wood[0],9,13,44,13,56,20,44,27,9,27);poly(wood[3],11,14,43,14,54,20,43,25,11,25);
        poly(tea[1],6,35,16,29,52,29,52,41,16,41);l(tea[5],48,32,20,32,14,35,20,38,48,38);
        for(let x=15;x<=36;x+=6)diamond(x,19,2,3,bone);star(43,20,4,tea);flame(32,15);break;
      case 207:
        pedestal(32,54,coalM,tea);
        poly(coalM[0],10,32,23,16,36,12,51,22,53,40,40,48,20,46);
        poly(coalM[3],12,32,23,18,36,13,45,24,29,36,24,44);
        poly(coalM[4],12,32,23,18,34,14,27,30);poly(tea[2],18,27,32,25,42,27,49,35,31,32);
        l(tea[5],33,45,36,38,32,33,39,24);flame(31,26);flame(38,17,butter);spark(35,18);break;
      case 208:
        globe(32,32,23,tea);arc(32,32,10,24,brass[5]);arc(32,32,26,9,brass[4]);
        arc(32,32,21,21,tea[5],0,.5,2);star(32,32,14,butter[4],8);
        puff(32,32,7,7,tea);facet(32,9,3,7,ruby);facet(32,55,3,7,brass);break;
      case 209:
        poly(iris[0],35,5,55,4,36,24,50,21,34,44,13,60,26,35,12,38);
        poly(iris[3],36,6,52,5,31,27,46,23,33,43,17,55,28,33,15,36);
        poly(tea[4],40,9,27,30,38,29,21,51,32,31,21,33);
        l(white,43,10,25,31,36,30,23,47);l(iris[5],20,19,10,20,17,14,12,7);spark(36,23);spark(43,38,lemon);break;
      case 210:
        puff(32,39,22,17,tea);diamond(32,38,21,19,pink[2]);diamond(32,37,19,17,tea[3]);
        roundel(32,38,13,12,brass,grape[2]);oval(32,36,8,8,butter[5]);
        for(let j=0;j<3;j++)bar(21+j*2,39+3*j,23-4*j,grape[2]);
        button(22,16,21,8,brass);facet(32,10,10,8,ruby);ribbon(32,21,grape,0);break;
      case 211:
        rod(32,59,32,11);star(32,25,24,tea[2],10);star(32,25,21,brass[5],10);
        globe(32,25,13,tea);puff(32,25,8,8,ruby);pair(32,()=>wing(18,34,linen));
        facet(32,46,5,7,tea);spark(34,22);break;
      case 212:
        globe(32,32,25,sky,silver);star(32,28,17,butter[5]);star(32,29,13,iris[5]);
        for(let j=0;j<3;j++)arc(32,29+4*j,19-j*3,6,j===0?mint[5]:sky[4],.01,.47,2);
        facet(32,54,4,8,sky);break;
      case 213:case 221:{
        const dark=i===221;
        const m=dark?lake:iris,n=dark?jade:brass;
        for(let k=0;k<(dark?3:1);k++)book(12+k,45-k*7,43,9,m);
        poly(m[0],10,46,16,11,57,7,53,46);poly(m[1],12,45,18,12,55,9,51,44);
        poly(m[3],12,44,18,13,23,12,19,44);
        l(n[5],24,15,51,12,48,41,22,41,24,15);arc(37,27,11,12,n[4]);
        if(dark){l(sky[5],30,34,34,21,39,18,43,23,39,29,35,26,37,24);moon(34,28,7,jade);feather(45,25,snow)}
        else{star(37,26,10,n[5],4);puff(37,26,4,4,iris);l(n[4],24,28,29,30,47,23,51,25);facet(22,49,3,9,grape)}
        break
      }
      case 214:
        pedestal(32,55,silver,lake);arc(32,27,19,22,snow[5],.36,1.13,2);
        stem(31,45,4,23,jade);blade(32,39,12,-10,sky);blade(32,42,-15,-8,mint);
        ovalDots(34,20,7,6,7,(x,y,j)=>facet(x,y,6,8,j%2?sky:snow));
        rose(34,20,iris);spark(41,10);break;
      case 215:
        poly(iris[0],32,5,57,47,32,58,6,47);
        poly(iris[3],32,7,55,46,32,55);
        poly(sky[4],32,7,32,55,8,46);
        poly(jade[5],32,7,26,40,8,46);
        poly(pink[4],32,7,39,40,55,46);
        poly(iris[2],8,46,32,37,55,46,32,55);
        l(white,32,8,32,54,8,46,32,8,55,46,32,54);
        l(bone,1,33,27,33,43,26,62,23);l(pink[4],43,28,61,30);l(sky[5],43,30,59,37);spark(32,33);break;
      case 216:
        globe(32,30,23,lake,silver);arc(32,30,26,22,brass[3],0,1,2);
        for(let j=0;j<3;j++){const m=[sky,jade,lake][j];arc(23,36+3*j,9,5,m[5],.53,1,2);arc(41,36+3*j,9,5,m[5],0,.5,2)}
        moon(38,20,8,snow);l(white,31,30,19,16);knob(31,30);facet(32,54,4,7,sky);break;
      case 217:case 228:{
        const dusk=i===217;
        const m=dusk?iris:mint,n=dusk?brass:silver;
        rod(10,55,43,22,n);l(n[5],11,54,42,23);rod(14,50,22,57,n);
        if(dusk){rod(19,47,25,53,n);globe(42,21,16,m);moon(42,22,10,m)}
        else{rod(22,42,29,49,n);diamond(42,21,18,18,n[5]);diamond(42,21,15,15,m[1]);facet(42,21,10,14,sky);l(bone,30,21,54,21,42,21,42,8)}
        wing(35,15,m);at(48,26,()=>wing(0,0,dusk?snow:brass),true,true);facet(30,34,4,5,m);spark(50,12);break
      }
      case 218:
        pedestal(32,55);pair(32,()=>{arc(32,26,22,24,brass[4],.25,.64,2);chain(17,10,12)});
        star(32,25,20,iris[4],5,.25);star(32,25,15,pink[5],5,.25);facet(32,22,6,9,grape);
        sparkle(32,45,iris,4);chain(32,6,7);break;
      case 219:
        pedestal(32,54,coalM,iris);
        for(let j=0;j<3;j++){
          const m=[iris,lake,silver][j];arc(32,26,20-4*j,20-4*j,m[3],-.06+j*.14,.68-j*.06,4);
          arc(32,26,20-4*j,20-4*j,m[5],.26,.55);
        }
        facet(20,13,5,7,iris);facet(39,11,4,9,lake);facet(51,15,2,4,silver);spark(33,26);
        l(iris[6],17,42,12,36,23,28,18,18);break;
      case 220:
        pedestal(32,55,coalM,silver);globe(32,26,21,iris,silver);arc(32,26,27,8,iris[5],0,1,2);
        oval(32,26,13,13,coal);arc(32,26,13,13,ruby[4],.47,.97);
        l(brass[5],32,2,32,18);l(brass[5],32,33,32,47);l(iris[5],11,26,25,26);l(iris[5],39,26,54,26);spark(32,26);break;
      case 222:
        pedestal(32,55,coalM,silver);bar(14,20,37,coal,25);
        arc(32,23,18,17,coalM[3],.5,1,5);pair(32,()=>{button(12,20,7,26,silver);button(10,18,11,6,coalM)});
        button(28,31,9,14,linen);flame(32,31,sky);moon(32,14,7,brass);
        for(let x of [11,53])facet(x,41,4,7,iris);break;
      case 223:
        poly(ink,5,13,21,31,34,4,41,23,57,14,50,47,36,58,14,46);
        poly(coalM[2],7,16,21,34,34,6,40,27,55,18,48,46,36,55,16,44);
        poly(coalM[4],8,18,21,36,34,6,31,39,14,37);l(iris[4],10,23,19,43,36,51,48,44,54,21);
        l(iris[6],35,11,40,30,53,18);facet(33,34,8,13,grape);facet(17,39,3,5,iris);
        l(ink,50,27,46,33,49,37,41,40);spark(36,29);break;
      case 224:
        pedestal(32,55,wood,brass);globe(32,28,20,jade);plum(32,36,brass,8);
        stem(32,30,2,13);blade(34,20,-15,-7,jade,5);blade(34,17,13,-8,fern,4);
        for(const x of [13,50])bloom(x,39,pink,4);spark(31,30);break;
      case 225:
        rod(32,59,32,31,brass);arc(32,23,13,13,brass[1],0,.5,6);arc(32,23,12,12,butter[5],0,.5,3);
        pair(32,()=>{button(17,6,6,20,brass);facet(20,8,4,6,mint);arc(32,19,22,12,jade[5],.37,.63);arc(32,19,26,16,sky[5],.37,.63)});
        facet(32,20,5,9,sky);sparkle(32,38,brass,5);break;
      case 226:
        star(32,31,29,brass[3],12);globe(32,31,23,mint);globe(32,31,18,sky,silver);
        oval(32,31,12,11,sky[4]);arc(32,31,11,10,jade[5]);l(white,22,33,33,21);l(sky[6],24,37,38,23);
        pair(32,()=>facet(9,31,5,8,jade));facet(32,54,5,9,brass);break;
      case 229:
        star(32,31,28,brass[2],8);star(32,31,25,brass[5],8);
        ovalDots(32,31,16,15,8,(x,y,j)=>facet(x,y,7,11,j%2?snow:mint));
        globe(32,31,15,iris);star(32,31,11,snow[6],6);facet(32,31,6,8,sky);spark(32,28);spark(48,13);break
    }
  });
  if(i>=215){blink(11,8,iris[5]);spark(53,51,i>=224?lemon:sky[6],2)}
}
export function paint(i) {
  if(i>=62&&i<200)collections((i-62)%23,Math.floor((i-62)/23));
  else if(i>=200&&i<230)cosmic(i);
  else return false;
  return true;
}