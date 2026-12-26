// Postcards under the growth display. Right aligned so the orchard and the pet
// line up even with long names or the text size set to large.
import {begin,finish,blit,png,p,bar,l,poly,oval,arc,box} from "./loom.mjs";
import {write} from "./building.mjs";

const W=196, H=80;
const {round,floor,cos,sin,min,max,PI}=Math;
function colors(s){return s.split(" ").map(c=>(parseInt(c,16)*256+255)>>>0)}
const palettes=[
  "232d55 364778 495e9c 8679b1 eb9692 ffc28b fff0ae 36395c 365165 327178 589066 8ec05f d4dc73 e86868 fea258 ffefca",
  "212649 333d7a 5059a8 7287d6 73c5e3 b5e9fd fffeda 303155 3e437b 516aa4 638abe 82cfcb b0edde fda4bb ffb7ae fff8e7",
  "1a1c45 292458 443483 6649a2 846cc6 f18db1 ffc899 2b2358 403977 5751a5 8f76bc b598db eeb5d2 fbaa88 fce6a3 fff9c0",
  "1c172f 2e1e3b 542144 892d48 bd4353 fd906b ffdc9f 271b30 3b203a 5b2a41 a5414c b96153 f2895c ffaf70 f7d88e fff8cc"
].map(colors);

function scene(n){
  let seed=521+n*332;
  const rand=k=>{seed=seed*16807%2147483647;return Math.floor(seed/2147483647*k)};
  const c=palettes[n], horizon=41;
  begin(W,H,0);
  for(let y=0;y<H;y++)bar(0,y,W,c[y>=horizon?7:min(5,floor(1+(y/40)**1.44*5))]);
  for(let i=0;i<94;i++){
    const x=rand(W),y=rand(horizon);
    if(rand(11)<3)bar(x,y,rand(14)+5,c[min(5,floor(1+((y-3)/40)**1.25*5)||1)]);
    else if(y<30){
      const k=c[[3,4,5,15][rand(4)]];
      p(x,y,k);if(i%14===0){bar(x-1,y,3,k);bar(x,y-2,1,k,5);p(x,y,c[15])}
    }
  }
  const light=(x,y)=>{const r=n===3?15:8;
    for(let k=0;k<3;k++)arc(x,y,r+3+k*3,r+3+k*3,c[n===3?4-k:5-k],.56,.93);
    oval(x,y,r,r,c[n===3?0:6]);
    if(n===1)oval(x-3,y-3,r-1,r-1,c[2]);
    if(n===2) {arc(x,y,r+6,3,c[14],-.09,.61);arc(x,y+1,r+6,3,c[13],-.1,.37)}
    if(n===3){
      arc(x,y,r,r,c[14],0,1,2);arc(x,y,r-1,r-1,c[5]);
      arc(x,y,37,4,c[13],-.05,.56,2);arc(x,y,35,4,c[15],-.05,.55)
    }
  };
  light(122,21);
  for(let j=0;j<25;j++) {
    let x=rand(W),y=16+rand(23),w=5+rand(31);
    if(x>105&&x<130&&y<28)continue;
    const b=c[y<24?4:5];
    bar(x,y,w,b);bar(x+3,y-1,w*.6,b);
    if(j%3===0){oval(x+7,y-1,5,2,b);bar(x+2,y,8,c[6]);bar(x+11,y+2,6,c[5])}
  }
  const hills=(y,color,off,noise)=>{
    for(let x=0;x<W;x++){
      let a=sin(x/19+off)*6+cos(x/7+off/2)*3+sin(x/5)*1.5;
      let b=floor(y+a-rand(noise));
      bar(x,b,1,c[color],H-b);
      p(x,b,c[color+1]);if(rand(5)===0)p(x,b+2,c[color+1])
    }
  };
  hills(39,10,5,2);
  if(n===1){
    for(let k=0;k<3;k++){
      const a=81+k*35,b=32+k*3;
      poly(c[9],a-28,b+12,a-13,b-5,a,b-17,a+12,b-5,a+28,b+12);
      poly(c[10],a,b-17,a+12,b-5,a+26,b+10,a+5,b+6);
      poly(c[6],a-12,b-5,a,b-17,a+14,b-4,a+7,b-7,a+6,b-4,a,b-8,a-6,b-3,a-5,b-7);
    }
  }
  hills(43,8,2,4);
  bar(0,43,W,c[10],18);
  for(let i=0;i<270;i++){
    const x=rand(W), y=rand(15)+43;
    bar(x,y,rand(9)+2,c[Math.abs(x-121)<rand(14)+4?13+rand(3):8+rand(4)]);
  }
  function pine(x,y,h,base=7){
    bar(x-1,y-h,2,c[base],h);
    for(let i=0;i<3;i++){
      let w=round(h/8)+i,b=y-h*.7+floor(i*h*.3);
      poly(c[base],x-w,b,x,b-h*.45,x+w,b);
      l(c[base+1],x-w,b,x,b-h*.45)
    }
  }
  function tree(x,y){
    bar(x-1,y-13,3,c[7],13);
    const a=n===1?13:10;
    for(let j=0;j<4;j++){let u=x-9+j*5,v=y-12-(j===1||j===2?4:0);
      oval(u,v,6,6,c[8]);oval(u,v-2,5,5,c[a]);oval(u-1,v-4,4,3,c[a+1]);bar(u-3,v-6,3,c[a+2]);
      for(let i=0;i<3;i++){let b=u-3+rand(9),d=v+rand(6)-4;p(b,d,c[a-1]);p(b+1,d,c[a]);if(n===0&&i===0)box(b,d,2,2,c[13],0)}
    }
  }
  function home(x,y,tower=false){
    const h=tower?16:10,w=tower?6:10;
    bar(x-w,y-h,w*2,c[7],h);bar(x-w,y-h,w,c[9],h);
    const a=y-h,b=a-w-1-(tower?6:0);
    poly(c[7],x-w-2,a+1,x,b,x+w+2,a+1);
    poly(c[n<2?13:9],x-w-1,a-1,x,b,x+1,b+3,x+1,a-1);
    l(c[14],x-w-1,a-1,x,b,x,b-4);
    bar(x,b-4,4,c[13]);bar(x,b-3,2,c[14]);bar(x,b+6,1,c[14],2);
    bar(x-4,a+3,2,c[15],4);bar(x+2,a+3,2,c[14],4);
    if(!tower){bar(x-9,a+3,2,c[13],4);bar(x+6,a+3,2,c[14],4)}
  }
  if(n<2){
    pine(141,49,14);pine(145,49,19);
    home(155,50);tree(194,55);
    if(n===1)pine(104,48,14);
  } else if(n===2){
    for(let i=0;i<4;i++){
      const x=80+i*31;
      bar(x,39,5,c[7],22);
      arc(x+17,55,16,18,c[7],.5,1,5);arc(x+17,52,16,17,c[11],.5,1)
    }
    bar(79,33,137,c[7],6);bar(80,32,135,c[14],1);
    home(150,34,true);home(180,42,true);home(187,38);
  }else{
    for(let i=0;i<26;i++){
      const x=80+rand(118), y=10+rand(46);
      if(Math.abs(x-122)<28&&y<35)continue;
      const r=rand(4)+1;
      poly(c[7],x-r,y,x,y-r,x+r+2,y,x-1,y+2*r);
      l(c[13],x-r,y,x,y-r,x+r+2,y);
    }
    poly(c[8],124,46,144,35,144,41,162,25,177,48,197,33,197,53);
  }
  hills(61,7,1,2);
  if(n<2){
    tree(88,59);tree(110,62);pine(181,63,25);pine(194,58,31);
    for(let i=0;i<26;i++){let x=75+rand(122),y=55+rand(9);bar(x,y,rand(6)+1,c[9]);bar(x+1,y-1,rand(5),c[10])}
  }
  // Wall under the feet. The center of the pet is 32 logical pixels from the right.
  for(let k=0;k<4;k++){
    const x=136+16*k;
    box(x,41,15,9,c[7],1);bar(x+1,41,13,c[12]);bar(x+1,42,14,c[10],4);
    bar(x+1,43,7,c[11]);bar(x+13,42,2,c[9],4);
  }
  for(let j=0;j<7;j++){
    const x=141+j*8;
    bar(x,47,7,c[8],6);bar(x,47,5,c[9],4);bar(x,48,3,c[10]);
  }
  for(const x of [138,185]){
    box(x,32,6,10,c[7],1);bar(x+1,33,4,c[14],4);bar(x+2,33,2,c[15],4);
    poly(c[8],x-1,32,x+2,28,x+6,32);p(x+2,28,c[14]);bar(x-1,37,8,c[8]);
  }
  for(let i=0;i<10;i++){
    const x=135+rand(62), y=53+rand(5);
    oval(x,y,3,4,c[8]);bar(x-1,y-3,3,c[11]);p(x,y-4,c[12]);if(i%2===0)bar(x,y-2,2,c[13],2)
  }
  return finish()
}

const cards=[0,1,2,3].map(scene);
begin(W,H*cards.length,0,true);
cards.forEach((image,i)=>blit(image,0,H*i));
write("assets/orchard-home-items-postcards.png",png());
console.log(cards.length+" growth cards",png().length+" bytes");