import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";

import {begin,finish,crop,blit} from "./loom.mjs";
import {horn,carpet,dial} from "./hearth.mjs";
import {lotus,bell,letter,mug,basket,gift,compass,jar,waveCup} from "./rewards.mjs";
import {tinyCup,drawer,spines,pillow,seats} from "./furniture.mjs";
import {beam,stile,swing,reed,hang,bird,lantern,teaPot,planter,rib,plank,tassel,archCap} from "./joinery.mjs";
function section(x, y, rx, ry, from, to) {
  const count = Math.ceil(Math.abs(to - from) / 12);
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / count) * Math.PI) / 180;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });
}

// Trace the *middle* of the rim. This keeps both the transparent outside of
// the sprite and the transparent panes usable over any location or wallpaper.
export const glass = {
  arch: [[10, 88], ...section(50, 42, 40, 34, 180, 360), [90, 88]],
  french: [
    [8, 13],
    [92, 13],
    [92, 88],
    [8, 88],
  ],
  moon: section(50, 47, 46, 43.5, 0, 360),
  dormer: [
    [20, 88],
    [20, 39],
    [80, 39],
    [80, 88],
  ],
  fan: [...section(50, 81, 42, 66, 180, 360)],
  porthole: section(50, 44, 40, 38, 0, 360),
  clover: [
    ...section(25, 49, 20, 20, 90, 282),
    ...section(50, 29, 20, 21, 175, 366),
    ...section(75, 49, 20, 20, 258, 450),
    ...section(50, 69, 20, 18, -2, 182),
  ],
  lancet: [
    [15, 87],
    [15, 45],
    [21, 33],
    [35, 25],
    [50, 31],
    [65, 25],
    [79, 33],
    [85, 45],
    [85, 87],
  ],
  shoji: [
    [8, 15],
    [92, 15],
    [92, 87],
    [8, 87],
  ],
  rose: section(50, 47, 45, 42, 0, 360),
  triptych: [
    [8, 87],
    [8, 41],
    ...section(18, 40, 11, 15, 180, 348),
    ...section(50, 33, 20, 21, 191, 348),
    ...section(82, 40, 11, 15, 191, 360),
    [92, 87],
  ],
  panorama: [
    [6, 86],
    [6, 21],
    [26, 15],
    [74, 15],
    [94, 21],
    [94, 86],
    [76, 88],
    [24, 88],
  ],
};

// A shared polygon drives the game's view of the outdoors and the printed
// bevel. Even the negative spaces of the clover remain independent of its wall.
export function window(i,id) {
  const [w,h]=[[122,138],[142,168],[130,138],[148,148],[186,114],[116,124],[134,142],[126,164],[158,146],[130,138],[178,162],[198,176]][i];
  const verts=glass[id.slice(7)].map(([x,y])=>[round(x*(w-1)/100),round(y*(h-1)/100)]);
  const xy=verts.flat(),x=round(w/2),y=round(h*.47);
  const m=[wood,oak,grape,oak,brass,lake,fern,oak,chocolate,pink,wood,mint][i];
  const n=[brass,peach,butter,tea,butter,brass,brass,brass,fern,brass,brass,wood][i];
  const bead=(u,v,r=2)=>{
    puff(u,v,r,r,n);p(u-1,v-1,n[6])
  }
  function rail(u,v,u2,v2,s=1){
    const isY=abs(u-u2)<abs(v-v2);
    for(let j=-s;j<=s;j++){
      const c=m[j===-s||j===s?0:j===1-s?5:3];
      l(c,u+isY*j,v+!isY*j,u2+isY*j,v2+!isY*j)
    }
  }
  mask(()=>poly(m[0],...xy),()=>{
    bar(0,0,w,0,h);
    switch(i){
      case 0: rail(0,57,w,57,3);rail(61,10,61,h,3);rail(0,89,w,89,2);
        for(let j=0;j<5;j++){const t=.51+.12*j;rail(61,57,61+60*cos(t*2*PI),57+59*sin(t*2*PI),1)}
        rib(61,56,21,20,.5,1,m,5);break;
      case 1: rail(x,0,x,h,4);for(let j of [53,85,117])rail(0,j,w,j,2);
        for(let j of [40,102])rail(j,0,j,h);pair(x,()=>{button(x-9,85,8,21,n);knob(x-6,95,n)});break;
      case 2: rib(x,y,54,54,0,1,n,3);rib(x,y,48,48,0,1,m,2);
        for(let j=0;j<12;j++){const t=j*PI/6;const a=52*cos(t),b=52*sin(t);bead(x+a,y+b)}
        moon(88,38,19,butter);sparkle(56,27,n,3);spark(39,39,snow[5]);break;
      case 3: rail(x,56,x,h,4);rail(10,90,w,90,2);beam(24,65,99,4,oak);
        pair(x,()=>{rail(46,62,46,92);rail(32,90,70,130);rail(70,90,30,130)});break;
      case 4: for(let j=1;j<8;j++){const t=PI*j/8;rail(x,92,x+87*cos(t),92-89*sin(t),2);bead(x+51*cos(t),92-52*sin(t))}
        rib(x,94,40,39,.5,1,n,6);rib(x,93,19,19,.5,1,m,6);break;
      case 5: rib(x,54,42,42,0,1,n,4);rib(x,54,38,38,0,1,m,2);
        pair(x,()=>{arc(39,70,13,9,sky[4],.54,.86,2);arc(39,69,13,9,sky[6],.59,.85)});
        break;
      case 6: rail(x,4,x,125,2);rail(5,70,129,70,2);rib(x,70,15,15,0,1,n,4);
        for(let j=0;j<4;j++){const t=j*PI/2;leafy(x+36*cos(t),73+35*sin(t),jade)}
        bloom(x,70,linen,5);break;
      case 7: rail(x,42,x,149,5);pair(x,()=>{rib(42,86,21,32,.5,1,n,4);rail(42,54,42,74);
          facet(42,78,5,10,mint);rail(12,109,66,109,2);rail(42,109,42,151,2)});break;
      case 8: for(let u=18;u<w;u+=15)rail(u,20,u,h,1);for(let v=27;v<133;v+=18)rail(6,v,152,v);
        rail(x,20,x,148,3);pair(x,()=>{stile(18,23,8,114,m);stile(44,23,6,114,m)});break;
      case 9: for(let j=0;j<8;j++){const t=PI*j/4;const u=x+cos(t)*32,v=y+sin(t)*32;
        rib(u,v,21,21,0,1,m,4);bead(x+cos(t)*55,y+sin(t)*55,4)}
        rib(x,y,24,24,0,1,n,4);bloom(x,y,peach,6);break;
      case 10:pair(x,()=>{
        stile(48,26,9,116,m);beam(46,62,14,7,n);beam(14,85,37,5,m);rail(31,40,31,156,1);
        rib(89,59,34,34,.51,.75,n,4);rail(57,76,89,76,2)
      });stile(86,20,7,128,m);break;
      case 11: pair(x,()=>{
        rail(46,22,46,157,4);rail(57,18,57,157,2);rail(5,59,53,54,2);rail(5,112,53,110,2);
        rail(50,50,x,50,2);
        for(let j=0;j<3;j++)facet(62+j*14,39,6,10,[sky,butter,pink][j]);
      });break;
    }
  });
  const thick=[6,6,4,7,6,8,5,6,6,6,6,6][i];
  // A carved run with a dark reveal inside the glass, then two accent lines.
  const contour=new Map();
  for(let j=0;j<verts.length;j++){
    const [a,b]=verts[j],[u,v]=verts[(j+1)%verts.length];
    const len=max(1,Math.hypot(u-a,v-b));
    for(let k=0;k<=len;k+=.5){
      const cx=round(a+(u-a)*k/len),cy=round(b+(v-b)*k/len);
      for(let dy=-thick;dy<=thick;dy++)for(let dx=-thick;dx<=thick;dx++){
        const r=round(sqrt(dx*dx+dy*dy));if(r>thick)continue;
        const index=cy*512+cx+512*dy+dx;
        const prev=contour.get(index);if(!prev||r<prev.r)contour.set(index,{r,light:dx+dy<0,x:cx+dx,y:cy+dy})
      }
    }
  }
  for(const {r,light,x:u,y:v} of contour.values())p(u,v,r===thick?m[0]:r===thick-1?(light?m[5]:m[1]):r===1?(light?n[4]:n[2]):r===2?m[1]:m[light?4:3]);
  if(i===3){
    pair(x,()=>{
      poly(m[0],4,66,4,54,x,1,x,66);poly(m[2],8,61,8,56,x,6,x,61);
      for(let j=0;j<6;j++){const a=12+j*11;stile(a,56-j*8,11,j*8+5,m)}
      rail(5,55,x,6,5);rail(10,59,x,10,3);
    });beam(10,56,129,10,m);dial(x,38,16,brass);pair(x,()=>{bloom(46,49,pink);blade(46,50,-14,2,fern)})
  }
  if(i===0||i===7||i===10){
    pair(x,()=>{
      const cx=i===7?18:12,cy=i===0?57:i===7?73:65;
      beam(cx-7,cy-4,16,8,n);beam(cx-7,h*.87-7,16,7,m);
      if(i===7){mask(()=>poly(m[2],17,69,24,37,46,14,64,9,64,52,43,39,24,50),()=>{
            for(let a=0;a<=6;a++)rail(19+a*8,9,19+a*8,56);
            rib(x,69,41,57,.5,.75,n,5)
          });rib(x,69,46,62,.5,.75,m,7);rib(x,69,48,62,.5,.75,n,2);facet(x-19,31,6,10,sky)}
      if(i===0){vine(8,52,32,fern);bloom(7,59,pink);bloom(10,75,peach)}
    });facet(x,i===10?17:10,7,9,n)
  }
  if(i===5){
    ovalDots(x,54,47,47,12,(a,b)=>bead(a,b,3));
    pair(x,()=>{poly(oak[0],26,87,14,116,45,116,44,99);poly(wood[2],27,90,18,114,42,114,42,101);
      l(wood[4],26,96,19,110,37,110);stile(17,102,6,17,brass)});
  }
  if(i===6){
    pair(x,()=>{stile(38,99,10,32,fern);beam(36,122,14,7,m);blade(44,101,-18,18,fern,7);blade(44,100,-15,2,fern,5);bloom(34,115,linen,5)});
  }
  if(i===9){
    ovalDots(x,y,57,57,12,(a,b)=>bloom(a,b,peach));
    pair(x,()=>{blade(38,113,-20,-3,fern);bloom(36,114,pink,5);blade(32,114,-10,10,fern)})
  }
  if(i===2){
    pair(x,()=>{puff(25,108,7,7,brass);beam(20,113,11,13,m);bloom(31,115,iris)})
  }
  if(i===8||i===1||i===11){beam(1,round(h*.13)-5,w-2,10,m);beam(4,round(h*.13)-7,w-8,4,n);
    pair(x,()=>{puff(12,round(h*.13),4,4,n);knob(12,round(h*.13))})}
  let sill=round(h*(i===4?.82:.9));
  const over=i===3?18:[2,6,9].includes(i)?13:1;
  beam(over,sill,w-2*over,7,m);beam(over+4,sill+6,w-2*over-8,min(h-sill-6,5),m);
  return [0,0,w,h]
}

// A pleat is a shaded band bounded by two asymmetric curves. For the
// long drapes the selvedge narrows into a tie, then opens at the hem.
function flounce(x,y,w,h,m,n,style=0) {
  for(let j=0;j<w;j++){
    const q=j/(w-1),dip=sin(q*PI),deep=cos(6*q*PI+2.2*dip);
    const end=y+round(h*(.24+.76*dip)+deep*1.4),top=y+round(2*sin(5*q*PI));
    const shade=max(1,min(5,round(3.35+deep*1.35+cos(10*q*PI-.4)*.5)));
    bar(x+j,top,1,m[0],end-top+3);bar(x+j,top+1,1,m[shade],end-top);
    const edge=y+round((end-y)*.72);
    bar(x+j,edge,1,m[min(6,1+shade)],2);
    bar(x+j,end,1,m[1],2);bar(x+j,end+1,1,n[5]);
    if(style===1&&j%8===4){facet(x+j,end+4,2,4,n)}
    if(style===2&&j%8===4){puff(x+j,end+2,4,4,n)}
  }
}
function fold(x,y,w,h,m,n,style){
  const tie=round(h*.69);
  for(let k=0;k<h;k++){
    const t=k/tie, a=t<1?12*sin(t*PI)-7*t:-5-18*(t-1);
    const left=round(x+a*.55),right=x+round(w*(.38+.62*(t<1?cos(PI*.5*t):1.45*(t-1)))+a*.6);
    bar(left,y+k,right-left+1,m[0]);
    for(let j=left+1;j<right;j++){
      const s=(j-left)/(right-left),fall=sin(t*PI)+t;
      let c=3+cos((7*s+.4*fall)*PI)+sin((13*s+.12*fall)*PI)*.8;
      if(k<8||abs(k-tie)<7)c-=1;
      if(k>h-6)c-=.8;
      p(j,y+k,m[round(max(1,min(5,c)))]);
    }
    p(right-3,y+k,m[5]);p(right-2,y+k,n[3]);
    if(k===h-5)bar(left+1,y+k,right-left-1,n[5]);
    if(k===h-2)bar(left+1,y+k,right-left-1,m[1])
  }
  const a=x+4,b=y+tie;
  if(style===0||style===5){ribbon(a,b,n,3);bloom(a+6,b-25,n);bloom(a+9,b-34,snow,2)}
  if(style===1||style===3){button(a-8,b-4,18,9,n);knob(a,b);hang(a+4,b+4,13,n,brass)}
  if(style===6){button(a-9,b-5,19,10,wood);bloom(a,b,n,4);vine(x+16,y+4,56,fern,1)}
  if(style===9){beam(a-8,b-3,19,7,brass);chain(a+7,b,9);tassel(a+7,b+10,brass)}
  for(let j=0;j<4;j++)puff(x-7+j*7,y+h-1,3,2,n)
}
export function curtain(i) {
  const m=[pink,tea,fern,lake,linen,iris,fern,sky,butter,ruby,mint,iris][i];
  const n=[ruby,snow,wood,brass,snow,brass,linen,linen,wood,brass,ruby,brass][i];
  // Daisy rings and the pole line up with the brackets of all windows.
  beam(5,5,152,6,n);pair(80,()=>{puff(5,8,5,6,brass);puff(12,8,3,4,wood)});
  for(let j=19;j<149;j+=19)button(j-2,3,6,14,n);
  switch(i){
    case 0:case 1:case 3:case 5:case 6:case 9:{
      const h=[133,106,0,116,0,124,121,0,0,126][i];
      pair(80,()=>{fold(16,12,i===1?26:39,h,m,n,i)});
      if(i===0){
        pair(80,()=>flounce(15,12,66,28,pink,linen,2));ribbon(80,16,ruby,2);
        pair(80,()=>{vine(18,12,16,fern);bloom(18,19,snow);bloom(19,32,peach)})
      }else if(i===1){
        for(let x=10;x<140;x+=20) {
          const d=x===130?20:21;
          bar(x,12,d,m[1],17);bar(x+1,12,d-2,(x%40===10?m:n)[5],14);
          puff(x+10,27,10,6,x%40===10?m:n);
        }
      }else if(i===3){
        pair(80,()=>{flounce(12,10,55,19,lake,brass,1);facet(12,14,5,6,n)});
        hang(80,8,8,brass,lake)
      }else if(i===5){
        for(let j=0;j<3;j++)flounce(11+46*j,12,47,j===1?34:22,m,n,1);
        pair(80,()=>{ribbon(56,13,grape,1);hang(56,17,18,brass,sky)});
        facet(80,25,6,10,butter)
      }else if(i===6){
        for(let x=17;x<151;x+=6){let y=13+round(sin(x*.1)*4);blade(x,y,5,8,fern);if(x%18===5)bloom(x,y,n)}
        pair(80,()=>{vine(11,9,42);vine(53,10,18);bloom(56,18,pink);bloom(12,37,snow);});
        hang(80,10,9,n,fern)
      }else {
        pair(80,()=>{flounce(11,10,70,32,ruby,n,1);flounce(12,10,67,21,grape,n)});
        for(let x of [20,80,140]){button(x-6,8,13,13,n,2);facet(x,14,5,7,tea);chain(x,19,10);tassel(x,30)}
      }
      break
    }
    case 2:
      for(let j=0;j<11;j++){
        beam(11,12+j*5,139,5,j%2===0?oak:wood);
        bar(12,13+j*5,137,wood[5]);
      }
      pair(80,()=>{bar(29,9,2,oak[1],62);bar(33,9,1,oak[1],62)});
      beam(10,64,141,8,fern);chain(124,65,13);tassel(124,78,ruby);break;
    case 4:
      for(let u=0;u<4;u++){
        let x=11+u*35;
        for(let a=0;a<35;a++){
          const h=round(19+17*sin(a/34*PI));
          bar(x+a,10,1,n[2],h);bar(x+a,10,1,n[5],h-2);
          if(a%6===0)bar(x+a,12,1,m[3],h-8);
          if(a%5===0)puff(x+a,10+h,2,2,snow)
        }
        bloom(x+16,27,mint,4);chain(x+17,45,6,silver);facet(x+17,53,3,5,mint)
      }break;
    case 7:
      for(let j=0;j<5;j++)flounce(10+28*j,12,29,21,m,n,2);for(let x=10;x<=150;x+=28){ribbon(x,14,mint,1);hang(x,19,6,brass,sky)}
      break;
    case 8: pair(80,()=>{
        for(let j=0;j<3;j++)rib(45,8,35,17+9*j,0,.5,j===1?wood:brass,4);
        chain(13,9,76);bell(13,85,brass);
        for(let j=0;j<5;j++)facet(13,16+j*13,3,4,j%2?mint:butter)
      });chain(80,9,35);bell(80,49,brass);break;
    case 10:
      for(let j=0;j<7;j++){
        let x=13+j*19;
        button(x,12,20,30,[peach,sky,fern,linen][j%4]);
        stitch(x+2,37,17,white,3);bloom(x+10,24,j%2?butter:ruby,3);puff(x+10,42,4,4,linen)
      }break;
    case 11:
      flounce(10,12,141,20,iris,brass);for(let j=0;j<7;j++){
        let x=17+j*21,h=20+round(16*sin(PI*j/6))+(j%2?8:0);chain(x,13,h);star(x,14+h,9,brass[1]);star(x,13+h,7,butter[5]);spark(x,12+h,white)
      }moon(80,24,11,linen);break;
  }
}
