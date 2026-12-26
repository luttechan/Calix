import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;

// Small marquetry, glass, leaves and upholstery shared by the collections.
export function spark(x,y,c=bone,r=2){
  bar(x-r,y,2*r+1,c);bar(x,y-r,1,c,2*r+1);
  if(r>=3)bar(x-1,y-1,3,c,3);
  p(x,y,white)
}
export function blink(x,y,c=bone){spark(x,y,c,1)}
export function glint(x,y,c=white){bar(x+1,y,3,c);bar(x,y+1,3,c);p(x,y+2,c)}
export function dot(x,y,m=brass){bar(x-1,y-1,3,m[1],3);bar(x-1,y-1,2,m[4],2);p(x-1,y-1,m[6])}
export function sparkle(x,y,m=brass,r=3){
  star(x,y,r+1,m[1],4,0,.44);star(x,y,r,m[5],4,0,.44);blink(x,y,white)
}
export function roundel(x,y,rx,ry,m=brass,c=m[2]){
  oval(x,y,rx,ry,m[0]);oval(x,y-1,rx,ry-1,m[2]);oval(x-1,y-1,rx-1,ry-1,m[4]);
  oval(x,y,rx-2,ry-2,c);
  arc(x,y,rx,ry,m[6],.56,.74);arc(x,y,rx-1,ry-1,m[5],.09,.19)
}
export function puff(x,y,a,b,m=sky){
  oval(x,y,a,b,m[0]);oval(x,y-1,a,b-1,m[2]);oval(x-1,y-2,a-1,b-2,m[3]);
  if(b>=3){oval(x-1,y-2,max(1,a-2),max(1,b-3),m[4]);arc(x,y,a-1,b-1,m[5],.56,.74)}
  if(b>=5){oval(x-round(a*.29),y-floor(b*.6),max(2,floor(a/3)),max(1,floor(b/5)),m[5]);bar(x-floor(a*.4),y-floor(b*.6),2,m[6]);arc(x,y,a-2,b-1,m[4],.04,.18)}
}
export function button(x,y,w,h,m=wood,r=2){
  box(x,y,w,h,m[0],r);box(x,y,w,h-1,m[2],r);
  box(x,y,w-1,h-2,m[3],r);
  if(h>4&&w>4){
    box(x+1,y+1,w-3,h-4,m[4],r-1);
    bar(x+r,y,w-2*r-1,m[5]);bar(x+r,y+1,max(1,floor(w/3)),m[5]);
    bar(x+1,y+r,1,m[5],max(1,h-r*2-1));p(x+r,y,m[6]);
    bar(x+w-2,y+r,1,m[2],max(1,h-r*2))
  }
}
export function knob(x,y,m=brass){puff(x,y,2,2,m);p(x-1,y-1,m[6]);p(x+1,y,m[4])}
export function ribbon(x,y,m=pink,r=1){
  at(x,y,()=>{
    pair(0,()=>{
      poly(m[1],-1,1,-2,6+r*2,-5,5+r*2,-8,6+r*2,-4,1);
      poly(m[3],-2,1,-3,4+r*2,-6,4+r*2,-4,0);
      l(m[5],-3,2,-5,4+r*2);
      poly(m[0],-1,-1,-7,-5,-10,-4,-10,2,-8,4,-2,2);
      poly(m[3],-1,-1,-7,-4,-9,-3,-9,2,-7,3,-2,1);
      poly(m[4],-2,-1,-6,-3,-9,-3,-8,1);
      l(m[6],-8,-3,-7,-3,-6,-2);l(m[1],-5,1,-3,0,-2,0)
    });knob(0,0,m)
  });
}
export function bloom(x,y,m=pink,r=3){
  if(r<=2){bar(x-1,y-1,3,m[4],3);bar(x,y-2,1,m[5],5);bar(x-2,y,5,m[5]);p(x,y,brass[3]);return}
  ovalDots(x,y,r-1,r-1,5,(i,j)=>oval(i,j,ceil(r*.54),ceil(r*.54),m[1]),-.25,.75);
  ovalDots(x,y,r-1,r-1,5,(i,j,k)=>{oval(i,j,floor(r*.53),floor(r*.53),k>1&&k<4?m[4]:m[5]);p(i,j-1,m[6])},-.25,.75);
  dot(x,y,butter)
}
export function rose(x,y,m=ruby){
  at(x,y,()=>stamp(-4,-4,"...1111../.1455541./145323451/143553431/153235431/154354321/134543221/.1322221./..11111..",m))
}
export function blade(x,y,dx,dy,m=fern,w=3){
  const a=x+dx,b=y+dy,t=max(1,abs(dx),abs(dy)),u=round(-dy*w/t),v=round(dx*w/t);
  const A=x+round(dx*.42),B=y+round(dy*.42);
  poly(m[1],x,y,A+u,B+v,a,b,A-u,B-v);
  poly(m[3],x,y,A-u,B-v,a,b);
  l(m[4],x,y,A,B,a,b);l(m[5],A,B,a,b);
  p(A-u,B-v,m[4]);
}
export function stem(x,y,dx,h,m=fern){
  l(m[1],x+1,y,x+round(dx*.4)+1,y-floor(h*.58),x+dx+1,y-h);
  l(m[4],x,y,x+round(dx*.4),y-floor(h*.58),x+dx,y-h);
  if(h>8){
    blade(x+round(dx*.35),y-round(h*.45),-6,-5,m,2);
    blade(x+round(dx*.56),y-round(h*.63),5,-4,m,2)
  }
}
export function vine(x,y,h,m=fern,v=0){
  let prev=x;
  for(let i=0;i<=h;i++){
    const a=x+round(1.6*sin(i*.36+v));
    l(m[1],prev,y+max(0,i-1),a,y+i);prev=a;
    if(i%4===0)blade(a,y+i,i%8===0?-4:4,3+i%3,m,2)
  }
}
export function sprig(x,y,m=fern){blade(x,y,-8,-6,m);blade(x,y,1,-10,m,3);blade(x,y,8,-4,m,2)}
export function plum(x,y,m=pink,r=4){
  l(oak[0],x,y-r+2,x+1,y-r-2,x+3,y-r-4);blade(x+1,y-r-1,-5,-3,fern,2);
  puff(x,y,r,r,m);
  if(r>3){l(m[2],x-1,y-r+1,x+1,y-r+1);glint(x-r+1,y-r+2,m[6])}
}
export function diamond(x,y,rx,ry,c){poly(c,x,y-ry,x+rx,y,x,y+ry,x-rx,y)}
export function facet(x,y,rx=5,ry=7,m=jade){
  diamond(x,y,rx,ry,m[0]);diamond(x,y-1,rx-1,ry-1,m[2]);
  poly(m[4],x,y+ry-2,x,y-ry+1,x+rx-1,y);
  poly(m[3],x,y,x,y-ry+1,x-rx+1,y);
  poly(m[5],x,y,x,y-ry+1,x+rx-1,y);
  l(m[6],x-rx+1,y,x,y-ry+1,x,y);bar(x-1,y-1,2,white)
}
export function moon(x,y,r,m=butter,rot=0){
  const dx=round(r*(.45+rot)),dy=-round(r*(.25-rot)),rad=r-.6;
  for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
    const d=Math.hypot(i,j),q=Math.hypot(i-dx,j-dy);
    if(d<r+.4&&q>rad)p(x+i,y+j,d>=r-.6?m[1]:q<rad+1.3?m[6]:i+j>r*.62?m[3]:j<=0?m[5]:m[4])
  }
  if(r>8)spark(x+ceil(r*.45),y-ceil(r*.2),m[5],2)
}
export function heart(x,y,m=pink){
  at(x,y,()=>stamp(-5,-4,".000...000./04550.04430/05554044330/04544444320/03444443320/.034443320./..0333320../...03220.../....020..../.....0.....",m))
}
export function bun(x,y,m=snow,k=0){
  at(x,y,()=>{
    pair(0,i=>{
      const d=k&&i?2:0;
      oval(-4,-8+d,2,6-d,m[0]);oval(-4,-8+d,1,5-d,m[5]);
      bar(-4,-11+d,1,pink[4],6-d)
    });
    puff(0,0,8,6,m);oval(0,1,7,4,m[5]);bar(-3,-1,1,black,2);bar(3,-1,1,black,2);
    pts(chocolate[1],0,1,-1,2,1,2);bar(-6,1,2,blush);bar(5,1,2,blush)
  })
}
export function cloud(x,y,m=snow,r=0){
  at(x,y,()=>{
    for(let i=0;i<=2;i++){const c=m[[0,3,5][i]];
      oval(0,-3,7+r-i,7+r-i,c);
      oval(-7-r,0,5-i,5-i,c);oval(7+r,-1,5-i,6-i,c);
      box(-8-r+i,-2,19+r*2-i*2,8-i,c,2)}
    l(m[6],-5,-6,-3,-8,1,-8);bar(-10,0,4,m[6]);dots();
    function dots(){pts(m[4],7,2,8,2,6,3,5,3)}
  })
}
export function wing(x,y,m=snow){
  at(x,y,()=>{
    for(let i=2;i>=0;i--){const d=i*3;
      poly(m[0],0,1,-12+d,-5+d,-15+d,-10+d,-15+d,-13+d,-9+d,-9+d,0,-6+d);
      poly(m[4],0,0,-11+d,-5+d,-14+d,-10+d,-14+d,-11+d,-9+d,-8+d,0,-5+d);
      l(m[6],-13+d,-10+d,-9+d,-7+d,-6+d,-6+d);
      l(m[2],-9+d,-5+d,-4+d,-3+d,-2,-1+d)
    }
  });
}
export function book(x,y,w,h,m=sky){
  box(x,y,w,h,m[0],1);bar(x+1,y+1,w-2,m[4],h-2);
  bar(x+2,y+1,w-4,m[5]);bar(x+w-4,y+1,2,m[2],h-2);bar(x+3,y+1,1,m[6],h-2);
  if(w>6&&h>4){bar(x+2,y+2,w-3,linen[4],h-4);bar(x+3,y+2,w-4,linen[5]);bar(x+3,y+h-3,w-5,linen[3])}
  else bar(x+1,y+h-4,w-2,brass[5])
}
export function terracotta(x,y,r=9,h=12,m=tea){
  const a=y-h;
  poly(m[0],x-r,a,x+r,a,x+r-3,y,x-r+3,y);
  poly(m[3],x-r+1,a+1,x+r-1,a+1,x+r-4,y-2,x-r+4,y-2);
  poly(m[4],x-r+2,a+3,x+2,a+3,x+1,y-3,x-r+5,y-3);
  l(m[5],x-r+3,a+4,x-r+5,y-4);
  bar(x-r+4,y-1,2*r-7,m[2]);button(x-r-1,a-1,2*r+3,5,m,1);
  oval(x,a,r,2,m[6]);oval(x,a,r-1,1,oak[1])
}
export function feather(x,y,m=sky){
  at(x,y,()=>{
    poly(m[0],0,0,2,-10,11,-17,18,-20,16,-13,14,-10,11,-8,14,-8,9,-4,4,-2);
    poly(m[3],2,-2,3,-10,10,-15,17,-19,16,-17,9,-8);
    poly(m[5],2,-2,6,-10,15,-17,11,-10,7,-5);
    l(m[4],3,-3,9,-5,11,-7);l(m[6],5,-6,10,-10,15,-16);l(brass[4],-2,3,5,-6)
  })
}
export function fish(x,y,m=tea){
  at(x,y,()=>{
    poly(m[1],-4,0,-11,-5,-10,0,-11,5);poly(m[4],-4,0,-10,-3,-8,0,-10,4);
    poly(m[2],-4,-3,-3,-6,4,-3);puff(0,0,7,4,m);
    arc(0,0,5,3,snow[5],.04,.43);l(bone,0,-3,-1,-1,-1,1);p(4,-1,ink);p(-4,2,m[5])
  })
}
export function flame(x,y,m=tea){
  at(x,y,()=>{
    poly(m[2],0,0,-4,-2,-5,-5,-3,-8,-2,-6,0,-14,4,-7,5,-4,3,-1);
    poly(m[4],0,-1,-3,-2,-3,-5,-1,-4,1,-10,3,-5,3,-3);
    poly(m[6],0,0,-2,-2,0,-6,2,-2);p(0,-2,white)
  })
}
export function chain(x,y,n,m=brass){
  bar(x,y,1,m[1],n);
  for(let j=0;j<=n-2;j+=3){bar(x-1,y+j,2,m[4],2);p(x-1,y+j,m[6]);p(x+1,y+j+1,m[1])}
}
export function stitch(x,y,w,c=bone,d=4){for(let i=0;i<w-1;i+=d)bar(x+i,y,2,c)}
export function bean(x,y,m=chocolate){
  puff(x,y,6,7,m);
  l(m[0],x-2,y+5,x-2,y+3,x+2,y-3,x+1,y-6);l(m[5],x-1,y+4,x+3,y-3)
}
export function cone(x,y,m=chocolate){
  puff(x,y,6,7,wood);p(x,y+7,wood[0]);oval(x,y-4,7,4,m[1]);oval(x,y-5,7,3,m[3]);
  bar(x-1,y-11,2,m[2],5);
  for(let i=-5;i<=5;i+=3){p(x+i,y-6,m[5]);p(x+i+1,y-4,m[4])}
}
export function leafy(x,y,m=fern){
  blade(x,y,3,-13,m,4);blade(x,y,-7,-11,m,3);
  blade(x,y,11,-7,m,3);blade(x,y,-10,-4,m,3);
  blade(x,y,-3,-7,m,3);blade(x,y,6,-4,m,2)
}
export function filigree(x,y,m=brass){
  at(x,y,()=>{pair(0,()=>l(m[5],-12,1,-9,1,-7,-1,-5,-1,-5,0,-6,1,-7,1,-6,0,-3,0,-1,-2));diamond(0,-1,2,3,m[4]);p(0,-2,m[6])})
}
export function rainbow(x,y,r){
  [pink,butter,jade,sky,iris].forEach((m,i)=>{arc(x,y,r-i*2,r-i*2,m[3],.5,1);arc(x,y,r-i*2-1,r-i*2-1,m[5],.5,1)})
}
