import {p,pts,bar,at,pair,l,poly,oval,arc,ovalDots,star,box,layer,edge,mask,stamp,
  ink,black,white,bone,lemon,blush,coal,wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver} from "./loom.mjs";
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
import {spark,blink,glint,dot,sparkle,roundel,puff,button,knob,ribbon,bloom,rose,blade,stem,vine,sprig,plum,diamond,facet,moon,heart,bun,cloud,wing,book,terracotta,feather,fish,flame,chain,stitch,bean,cone,leafy,filigree,rainbow} from "./ornaments.mjs";
import {carpet,dial} from "./hearth.mjs";

export function rod(x,y,xx,yy,m=wood) {
  const k=xx-x,j=y-yy,N=Math.max(abs(k),abs(j));
  for(let i=0;i<=N;i++){
    const a=x+i*k/N,b=y-i*j/N;
    bar(a-2,b-1,5,m[0],3);bar(a-1,b-2,3,m[0],5)
  }
  for(let i=0;i<=N;i++){
    const a=x+i*k/N,b=y-i*j/N;
    bar(a-1,b-1,3,m[2],3);p(a-1,b,m[5]);p(a,b-1,m[4]);p(a,b,m[4]);if(i%6===0)p(a,b,m[6])
  }
  knob(x,y,brass)
}
export function sword(m=sky,n=iris,style=0){
  layer(()=>{
    rod(10,54,28,36,oak);
    for(let x=13;x<=23;x+=4)l(n[4],x-2,62-x,x+1,65-x);
    facet(10,54,4,5,n);
    poly(m[0],19,34,44,8,59,4,55,19,30,45);
    poly(m[2],22,34,46,10,57,6,53,18,30,42);
    poly(m[4],21,34,45,9,57,6,26,38);
    poly(m[6],22,33,45,10,51,9,28,34);
    poly(m[5],56,8,53,18,32,39,31,35);
    l(white,26,38,56,8);
    if(style===0){sprig(21,32);blade(30,42,3,11,fern);blade(32,43,11,-1,fern);plum(25,39,ruby,6)}
    if(style===1){
      wing(20,35,sky);at(29,43,()=>{wing(0,0,snow)},true,true);
      poly(brass[1],12,24,26,34,39,52,36,53,11,28);
      l(brass[5],13,26,24,36,37,51);star(25,39,11,brass[0]);star(25,38,10,butter[4]);facet(25,38,4,5,n)
    }
    if(style===2){
      l(brass[5],35,25,42,18,44,21,49,16);
      poly(brass[1],6,17,19,25,35,42,39,57,30,48,12,34);
      poly(brass[5],8,20,18,26,25,34,36,50,30,45,12,33);
      facet(22,40,7,10,n);spark(22,35);
    }
  });spark(54,9);blink(40,12,n[6])
}
export function lotus(x,y,m=pink,n=jade,r=1){
  at(x,y,()=>{
    blade(0,0,-17,-3,n,4);blade(0,0,17,-3,n,4);
    for(let i of [-1,1,0]){
      const a=13*i,b=-22-3*r+abs(i)*6;
      poly(m[1],0,2,a-6,b+11,a,b,a+6,b+11);
      poly(m[3],0,0,a-5,b+11,a,b+1,a+5,b+11);
      poly(m[5],1,0,a-4,b+10,a,b+2,a+1,b+12);
      l(m[6],a-3,b+10,a,b+2)
    }
    for(let i of [-1,1]){
      poly(m[1],0,3,15*i,0,19*i,-10,8*i,-8,0,-5);
      poly(m[4],0,1,12*i,-1,18*i,-9,7*i,-6);
      l(m[6],4*i,-4,17*i,-9)
    }
    oval(0,1,6,2,brass[3]);bar(-4,0,9,brass[5])
  })
}
export function canopy(x,y,m=pink,t=0){
  at(x,y,()=>{
    button(-2,-23,5,5,brass);
    for(let i=0;i<4;i++){
      let x=-28+i*14,xx=x+14,k=i===0||i===3?0:1;
      const n=(i%2===0&&t===1)?linen:m;
      poly(n[0],x,4,x+3,-6+abs(x/5),0,-19,xx,-3,xx,4,xx-3,0,x+4,0);
      puff(x+7,-1,7,5,n);
      poly(n[3+k],x+1,0,x+4,-8,0,-18,xx-4,-9,xx-1,-1);
      l(n[6],x+1,0,x+4,-8,0,-18);
      if(!i)l(n[5],x+2,-3,x+6,-10,-10,-17,0,-18);
      p(x+7,-2,n[6]);dot(x,4,brass)
    }
    poly(m[3],15,-4,0,-18,13,-16,22,-10,27,-1);
    l(m[1],0,-19,13,-17,22,-11,28,-1,28,4);dot(28,4,brass);
    l(m[2],-28,0,-25,-9,-15,-16,0,-19,14,-7,15,0);l(m[4],-26,-6,-21,-12,-15,-15,-5,-18);
    if(t===2){puff(-13,-14,6,6,fern);puff(13,-14,6,6,fern);for(const i of [-13,13]){oval(i,-14,4,4,white);oval(i,-14,2,3,ink);p(i,-15,white)}l(ink,-4,-7,-2,-5,2,-5,4,-7)}
  })
}
export function parasol(m=fern,t=0){
  layer(()=>{bar(30,20,5,oak[1],34);bar(31,21,2,wood[5],34);
    arc(38,53,6,6,brass[2],0,.5,3);arc(38,53,5,5,butter[6],0,.5);knob(44,52,brass);
    canopy(32,30,m,t);if(t!==2){sprig(32,15);plum(32,17,ruby,5);ribbon(32,38,pink,0)}
  });spark(10,38);blink(51,8)
}
export function waveCup(x,y,m=brass,n=ruby){
  at(x,y,()=>{
    pair(0,()=>{
      arc(-13,-4,7,7,m[0],0,1,4);arc(-13,-4,6,6,m[4],0,1,2);arc(-13,-4,5,5,m[6],.23,.68);
    });
    button(-3,2,7,11,m);button(-10,11,21,5,m);
    oval(0,-4,13,11,m[1]);oval(0,-6,12,11,m[3]);
    poly(m[4],-14,-11,14,-11,11,-3,3,4,-5,4,-12,-3);
    poly(m[6],-12,-11,-6,-11,-3,4,-7,1);
    button(-15,-15,31,6,m,2);oval(0,-14,13,3,m[6]);oval(0,-14,12,2,n[1]);
    facet(0,-4,4,6,n);pair(0,()=>blink(-9,-6))
  })
}
function gear(i){
  switch(i){
    case 28:return sword(ruby,fern);
    case 29:layer(()=>{
      poly(wood[0],4,23,16,30,26,32,41,27,50,17,52,5,58,4,60,18,53,38,42,49,28,53,17,49,7,37);
      poly(butter[3],6,26,16,32,26,34,42,28,54,14,58,11,57,26,51,38,41,48,27,51,18,47,9,36);
      poly(butter[5],7,27,17,33,26,35,43,28,55,13,53,27,41,39,27,43,14,38);
      l(butter[6],11,31,23,37,35,34,44,29,52,20);
      l(brass[2],15,41,28,46,41,42,53,31);button(51,5,7,8,wood);
      blade(53,12,-9,-5,fern);star(30,42,7,brass[1]);star(30,41,6,linen[6]);dot(30,41)
    });spark(18,20);break;
    case 30:layer(()=>{
      poly(wood[0],6,15,32,5,58,15,55,37,45,52,32,61,19,52,9,37);
      poly(brass[4],8,16,32,7,56,16,53,36,43,50,32,58,21,50,11,36);
      poly(oak[2],11,18,32,10,53,18,50,35,42,47,32,55,22,47,14,35);
      roundel(32,30,20,20,wood,fern[4]);
      ovalDots(32,30,16,16,16,(x,y,k)=>{if(k%2)l(fern[5],32,30,x,y);else l(fern[3],32,30,x,y)});
      oval(32,30,8,7,fern[6]);ovalDots(32,30,11,10,12,(x,y)=>bar(x,y,2,ink,2));
      knob(32,30);for(let [x,y]of [[12,18],[52,18],[32,54]])dot(x,y)
    });break;
    case 31:layer(()=>{
      rod(14,56,37,23);puff(39,24,17,15,tea);puff(44,17,12,12,butter);
      oval(39,23,12,12,butter[4]);oval(37,21,9,8,butter[5]);glint(30,18);
      blade(44,10,-18,-5,fern,5);ribbon(27,37,ruby);star(42,21,6,pink[5])
    });spark(55,33);break;
    case 32:layer(()=>{
      for(let a=-4;a<=4;a++){
        const x=32+round(28*sin(a*.33)), y=34-round(23*cos(a*.33)),m=a%2?grape:pink;
        poly(m[1],32,55,x-4,y+3,x,y-3,x+4,y+3);poly(m[4],32,51,x-3,y+4,x,y-2,x+3,y+4);
        l(brass[5],32,55,x,y+6);
        if(a%2===0)bloom(x,y+4,linen,2)
      }
      knob(32,53);plum(32,31,grape,8);ribbon(32,52,ruby,0)
    });break;
    case 33:layer(()=>{
      arc(39,25,16,15,oak[1],.39,1.18,3);arc(39,25,15,14,pink[4],.39,1.18);
      button(27,29,31,13,brass);bar(47,29,11,butter[5],3);
      puff(23,37,18,16,butter);blade(23,24,-12,-9,jade,4);
      box(14,28,15,5,chocolate[0]);oval(22,40,9,5,butter[3]);
      l(bone,13,35,18,38,19,42,23,43,26,40,30,40);spark(45,40);facet(54,26,4,6,jade)
    });break;
    case 34:layer(()=>{
      button(10,6,5,54,wood);knob(12,5);
      poly(fern[1],15,10,27,9,44,14,59,12,51,26,58,37,44,39,27,35,15,36);
      poly(fern[4],16,12,27,11,44,16,56,14,49,26,55,35,44,37,27,33,16,34);
      l(fern[6],17,14,28,13,44,18,52,16);puff(31,23,10,9,jade);arc(31,23,5,8,fern[6]);arc(31,23,8,4,fern[6]);sprig(31,15);
      ribbon(13,36,tea)
    });break;
    case 35:layer(()=>{
      rod(12,56,38,22);
      poly(tea[1],11,23,28,6,54,31,37,48);
      poly(butter[3],14,22,28,9,51,32,37,45);
      mask(()=>poly(butter[3],14,22,28,9,51,32,37,45),()=>{
        for(let y=7;y<=45;y+=6)for(let x=10+(y%12===1?0:4);x<52;x+=8){
          diamond(x,y,4,4,brass[2]);diamond(x,y-1,3,3,butter[4]);p(x-1,y-2,bone);
        }
        l(brass[1],23,13,47,37);l(white,25,13,48,36)
      });
      rod(11,23,27,7,wood);rod(37,48,54,31,wood);leafy(38,17);blade(39,16,15,-6,fern)
    });break;
    case 36:layer(()=>{
      rod(24,56,35,15,brass);
      for(let j=3;j>=0;j--)for(let k=0;k<4-j;k++)puff(21+j*4+k*9,17+7*j,6,6,k%2?grape:iris);
      blade(36,12,-16,-7,fern,4);blade(37,12,11,-10,jade,4);facet(24,56,4,6,iris)
    });spark(51,25);break;
    case 37:return sword(snow,pink,1);
    case 38:layer(()=>{rod(32,58,32,25,fern);lotus(32,34,pink,jade);facet(32,19,7,12,sky);facet(32,55,4,7,jade);chain(42,33,8);facet(42,45,3,5,sky)});spark(20,13);blink(49,18);break;
    case 39:layer(()=>{rod(32,57,32,28,brass);waveCup(32,28,brass,grape);plum(32,12,ruby,7);pair(32,()=>{wing(19,24,snow);facet(19,32,3,5,sky)});facet(32,55,4,6,grape)});spark(48,8);break;
    default:return false
  }
  return true
}
export function mug(x,y,m=pink,drink=chocolate){
  at(x,y,()=>{
    arc(12,-4,9,9,m[0],.68,1.3,5);arc(12,-4,8,8,m[4],.68,1.3,3);
    button(-15,-16,31,27,m,6);oval(0,-14,15,5,m[0]);oval(0,-14,14,4,m[6]);oval(0,-14,12,3,drink[1]);
    arc(0,-14,9,2,drink[4],.09,.42);bar(-12,-8,2,m[6],10);bar(11,-7,2,m[3],12)
  })
}
export function letter(x,y,m=linen,seal=ruby){
  at(x,y,()=>{
    box(-11,-7,23,16,m[1]);bar(-10,-6,21,m[5],14);poly(m[4],-10,6,0,-3,10,6);
    poly(m[2],-10,-6,0,4,10,-6);poly(m[6],-10,-6,0,2,10,-6);
    knob(0,1,seal)
  })
}
export function gift(x,y,m=chocolate,n=pink){
  at(x,y,()=>{
    button(-18,-8,37,27,m,2);
    for(let i=0;i<3;i++)for(let j=0;j<2;j++)button(-17+12*i,-6+12*j,11,12,m);
    button(-20,-14,41,10,m);bar(-4,-13,9,n[1],31);bar(-3,-13,7,n[4],31);bar(-1,-13,2,n[6],30);
    ribbon(0,-11,n,2);heart(6,1,n);
    l(brass[3],8,3,14,7,11,11);spark(13,9)
  })
}
export function watering(x=32,y=34,m=jade,t=0){
  at(x,y,()=>{
    arc(12,-3,14,15,m[0],.6,1.3,6);
    arc(12,-3,14,15,m[4],.6,1.3,4);arc(12,-3,12,15,m[6],.6,.88);
    poly(m[0],-6,3,-22,-9,-26,-6,-13,14,-4,14);poly(m[4],-8,3,-21,-7,-24,-5,-12,11);
    poly(brass[1],-28,-5,-20,-13,-18,-6,-21,-3);l(brass[5],-29,-6,-21,-14);
    button(-13,-8,31,27,m,5);button(-14,-10,33,6,m);
    oval(2,-9,13,2,fern[0]);
    if(!t){leafy(2,-10);bloom(2,5,butter,6)}else{bun(3,-10,snow);heart(3,6,ruby)}
  })
}
export function compass(x,y,r,m=brass,n=sky,a=0){
  roundel(x,y,r,r,m,n[0]);arc(x,y,r-4,r-4,n[5]);
  ovalDots(x,y,r-6,r-6,16,(u,v,k)=>k%4===0?blink(u,v):p(u,v,m[5]));
  const w=r-6;
  star(x,y,w,n[4],4,-.25,.24);star(x,y,w-2,n[3],4,-.125,.25);
  at(x,y,()=>{poly(ruby[4],-2,-3,w-4,-w+3,3,3);poly(bone,-2,-3,-w+4,w-3,3,3);knob(0,0,m)},!!a)
}
export function jar(x,y,m=sky,c=sky){
  at(x,y,()=>{
    button(-10,-21,21,12,m);
    button(-17,-14,35,34,m,6);box(-15,-12,31,29,c[2],5);
    box(-14,-10,29,25,c[3],5);bar(-14,4,29,c[4],7);bar(-12,11,26,c[1],2);
    button(-12,-23,25,6,m);button(-9,-28,19,6,wood);
    l(m[6],-14,-6,-12,-9,-6,-10);bar(-14,-3,2,m[6],7);bar(13,5,1,m[5],5)
  })
}
export function basket(x,y,m=wood){
  at(x,y,()=>{
    arc(0,0,16,21,m[0],.48,1,5);arc(0,0,16,21,m[4],.5,1,3);arc(0,0,15,20,m[5],.55,.78);
    poly(m[1],-22,-2,22,-2,17,19,-17,19);poly(m[4],-20,-1,20,-1,16,17,-16,17);
    for(let j=1;j<5;j++)for(let i=-2;i<=2;i++)bar(i*6-3+(j%2)*2,j*3,5,(i+j)%2?m[2]:m[5],2);
    button(-23,-4,47,6,m)
  })
}
function accessory(i) {
  layer(()=>{
    switch(i) {
      case 40:mug(29,39,iris);moon(29,37,8,butter);l(bone,24,19,22,14,24,10);l(snow[5],33,19,35,14,32,10,33,6);break;
      case 41:
        star(32,33,28,wood[0]);star(32,32,26,pink[3]);
        ovalDots(32,32,25,25,5,(x,y,k,t)=>{poly(k%2?pink[5]:peach[5],32,32,x,y,32+12*cos(t-.63),32+12*sin(t-.63));l(bone,32,32,x,y)},-.25,.75);
        star(32,33,9,brass[5]);spark(32,32);break;
      case 42:basket(32,34);for(const [x,y,m]of [[24,27,fern],[38,27,butter],[46,32,ruby],[17,31,tea],[31,30,ruby]])plum(x,y,m,6);ribbon(32,36,linen,0);break;
      case 43:gift(32,33);break;
      case 44:break;
      case 45:case 47:jar(32,35,i===45?sky:jade,i===45?lake:mint);
        if(i===45){for(const [x,y]of [[25,31],[41,36],[30,44]]){oval(x,y,4,4,jade[4]);spark(x,y,lemon,3)}
          l(bone,24,18,39,18,44,23);chain(44,22,5);star(44,28,4,butter[4])}
        else{letter(32,38);sprig(44,22);bloom(44,23,pink,5);bloom(19,48,linen)}
        break;
      case 46:puff(32,34,24,21,iris);oval(32,32,20,17,sky[3]);moon(31,31,15,snow);glint(14,20);spark(42,40);arc(32,34,21,19,iris[6],.06,.16);break;
      case 48:
        button(30,9,5,20,brass);arc(26,9,6,5,brass[4],0,1,3);arc(38,9,6,5,brass[4],0,1,3);
        puff(32,40,19,16,wood);puff(32,43,11,11,brass);star(32,43,8,wood[1],8);knob(32,43);
        bun(32,30,snow,1);button(13,53,14,6,oak);button(37,53,14,6,oak);ribbon(32,37,tea,0);break;
      case 49:arc(32,10,7,6,brass[4],0,1,3);compass(32,36,23);blink(49,20);break
    }
  });
  if(i===44)parasol();
  if([41,45,46,49].includes(i)){spark(11,13);blink(55,52)}
}
export function boots(x,y,m=tea) {
  at(x,y,()=>{
    for(let [u,v,c] of [[4,-4,m],[-12,0,m]]){
      button(u,v-23,15,29,c);button(u-9,v-5,24,13,c,4);
      bar(u+2,v-9,11,c[4],9);button(u-2,v-26,19,6,c);bar(u-9,v+5,24,oak[1],4);
      bar(u-5,v-3,7,c[6]);star(u+7,v-12,4,bone)
    }
  })
}
export function bell(x,y,m=brass){
  at(x,y,()=>{
    knob(0,10,m);puff(0,0,11,11,m);
    poly(m[1],-10,-3,10,-3,15,9,-15,9);
    poly(m[3],-10,-4,10,-4,13,7,-13,7);
    poly(m[5],-7,-5,-2,-5,-2,7,-9,7);
    button(-15,6,31,6,m);arc(0,-10,4,4,m[4],.43,1.09,2)
  })
}
function region(i){
  layer(()=>{
    switch(i){
      case 50:watering();for(let x of [4,9,13])facet(x,36+x,2,4,sky);break;
      case 51:
        carpet(6,12,52,42,ruby);
        for(let x=12;x<52;x+=5)for(let y=18;y<47;y+=5)bar(x,y,5,(x+y)%2?linen[6]:pink[4],5);
        oval(32,33,13,12,wood[1]);oval(32,32,12,11,bone);plum(32,33,ruby,7);break;
      case 52:
        button(6,47,53,10,wood);button(10,10,45,37,sky);box(13,13,39,33,iris[1]);
        moon(41,22,8,butter);
        for(let x=13;x<53;x+=8){let y=27+(x*5)%11;
          bar(x,y,7,lake[0],46-y);for(let a=0;a<6;a+=3)for(let b=y+2;b<43;b+=5)bar(x+1+a,b,2,(a+b)%3?brass[5]:sky[3],2)
        }
        bar(30,15,1,silver[5],16);dot(30,15);filigree(32,50);break;
      case 53:
        button(29,32,7,24,oak);button(17,55,31,6,wood);button(8,10,48,32,sky,9);
        bar(11,22,12,sky[3],16);bar(10,26,2,sky[5],8);box(25,10,31,32,sky[0],9);box(27,12,27,28,lake[3],8);bar(30,22,21,ink,3);letter(40,31);
        button(12,10,4,20,ruby,1);button(11,6,17,9,ruby,1);dot(14,27);star(40,18,5,butter[5]);break;
      case 54:button(6,51,53,8,wood);arc(32,28,24,16,silver[2],.48,1.03,3);button(7,27,4,26,brass);button(53,27,4,26,brass);boots(34,43,butter);facet(32,12,5,8,sky);break;
      case 55:
        chain(32,3,14);cloud(32,22,snow,4);cloud(19,19,sky,1);cloud(42,19,snow,1);cloud(30,11,snow,1);arc(32,22,15,6,sky[6],.08,.42);
        for(let x of [15,26,38,49]){const len=[14,23,16,10][[15,26,38,49].indexOf(x)];chain(x,26,len);facet(x,32+len,4,7,x%2?mint:sky)}break;
      case 56:
        arc(32,30,23,25,brass[3],.395,1.105,2);moon(34,22,12,butter);spark(39,18);
        lotus(32,47,pink);button(17,49,31,6,oak);button(13,54,39,5,brass);break;
      case 57:
        oval(32,32,30,23,lake[1]);oval(32,31,29,22,sky[4]);
        for(let j=0;j<4;j++)arc(32,31,27-6*j,20-4*j,j%2?jade[3]:sky[6],0,1,2);fish(28,23);at(36,39,()=>fish(0,0,pink),true);break;
      case 58:
        for(let j=0;j<4;j++){const x=8+(j%3)*3;book(x,47-j*9,43,10,[jade,sky,grape,wood][j]);bar(x+30,51-j*9,5,ruby[4],10)}
        stem(32,20,10,11);blade(32,20,-16,-8,fern);bloom(43,10,pink,6);bloom(21,17,linen,4);break;
      case 59:
        button(6,5,53,6,wood);
        pair(32,()=>{
          poly(fern[0],10,11,30,11,23,35,28,56,8,56);poly(jade[3],11,11,28,11,21,35,26,54,9,54);
          poly(fern[4],13,11,19,11,16,34,19,54,12,54);button(10,32,15,5,brass);vine(22,14,14);
          blade(18,36,4,11,fern);blade(18,36,-5,8,fern);
        });book(23,9,19,7,tea);break;
      case 60:
        button(6,8,53,46,oak);bar(10,12,45,sky[3],38);oval(43,21,7,7,bone);
        for(let [x,y,m]of [[20,25,iris],[43,28,lake],[31,19,fern]]){
          poly(m[2],x-12,47,x,y,x+12,47);poly(m[4],x-12,47,x,y,x-1,37);
          poly(snow[5],x-4,y+10,x,y,x+5,y+11,x,y+8,x-2,y+11)
        }
        for(let x=10;x<54;x+=4)poly(jade[1],x-2,49,x,40+x%6,x+3,49);
        button(5,49,55,7,wood);filigree(32,51);break;
      case 61:chain(32,3,10);bell(32,29,brass);ribbon(32,14,jade);chain(32,40,7);facet(32,52,4,7,sky);sprig(41,18);break
    }
  })
}
export function paint(i){
  if(i>=28&&i<40)gear(i);
  else if(i>=40&&i<50)accessory(i);
  else if(i>=50&&i<62)region(i);
  else return false;
  return true
}
