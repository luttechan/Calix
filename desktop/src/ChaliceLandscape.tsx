import { useLayoutEffect, useRef } from "react";

export function ChaliceLandscape({ omnium = false }: { omnium?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const ctx = context;
    const [w, h, shore] = [480, 270, 158];
    let seed = 291;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const ink = (x: number, y: number, width: number, height: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    };
    const bands = omnium
      ? ["#090e24", "#101934", "#182341", "#243252", "#354263", "#475271", "#5e657f", "#7b758d"]
      : ["#090c20", "#0d132c", "#151a39", "#22254a", "#332e55", "#483b61", "#5b4968", "#795666"];
    const peaks = [
      [[0,118],[46,104],[72,108],[105,80],[117,87],[139,104],[163,111],[184,97],[213,123],[260,135],[291,110],[325,90],[341,104],[362,78],[376,94],[420,121],[449,101],[480,110]],
      [[0,123],[39,111],[56,128],[82,123],[104,135],[142,137],[167,128],[192,140],[218,133],[265,145],[302,127],[329,140],[391,112],[416,107],[430,117],[447,106],[480,129]],
      [[0,136],[25,132],[58,146],[97,150],[130,149],[169,154],[208,154],[255,155],[291,149],[332,152],[386,138],[421,140],[458,122],[480,121]],
    ];
    bands.forEach((color,i) => ink(0, i*20, w, 20, color));
    if (omnium) {
      for (let x=0;x<w;x++) {
        const y=126-Math.sin(x*Math.PI/w)*105;
        const arc2=137-Math.sin(x*Math.PI/w)*84+Math.sin(x/40)*5;
        ink(x,y,x%4===0?2:1,17,"#b38cd833");
        ink(x,y+6,1,8,"#a2cbff77");
        ink(x,y+10,1,2,"#f5dfa79c");
        ink(x,arc2,1,11,"#9be6de45");
        if (x%6===0) ink(x,arc2+6,2,1,"#dffbeeac");
      }
      for(const [x,y,r] of [[45,82,3],[92,50,6],[171,27,4],[268,29,5],[378,61,5],[438,92,4]]) {
        ink(x-r,y,r*2+1,1,"#d2c6f7");
        ink(x,y-r*2,1,r*4+1,"#f9dea5");
        ink(x,y,1,1,"#fffdf3");
      }
    }
    for(let i=0;i<420;i++) {
      const x=random()*w,y=random()*129;
      const arc=34+Math.sin((x+22)/98)*24;
      if (i<70 || Math.abs(arc-y)<22 && random()>.35)
        ink(x,y,i%29===0?2:1,1,i%19===0?"#f6dfbd":i%4?"#667fac":"#a6b4d2");
    }
    for(let row=-10;row<=10;row++) {
      const width=Math.floor(Math.sqrt(101-row*row));
      ink(327-width, 50+row, width*2, 1, row>5?"#cab8bd":"#fae3ba");
    }
    for(const [i, points] of peaks.entries()) {
      const color=(omnium ? ["#505b78","#303d59","#1a263f"] : ["#594962","#303451","#1a2640"])[i];
      for(let segment=0;segment<points.length-1;segment++) {
        const [a, low]=points[segment], [b, high]=points[segment+1];
        for(let x=a;x<b;x++) {
          const y=Math.round(low+(high-low)*(x-a)/(b-a)+Math.sin(x*.53)*1.3);
          ink(x,y,1,shore-y,color);
          if(i===0 && high<105 && x%4!==1) ink(x,y,1,1+random()*5,"#998092");
        }
      }
    }
    for(let i=0;i<5;i++) ink(0,shore+i*23,w,24,["#51435c","#382c49","#28253f","#1c2037","#121a30"][i]);
    for (let i=0;i<490;i++) {
      const depth=random(),x=random()*w;
      const reflected=Math.abs(x-326)<5+depth*28;
      const omniumGlow=omnium && Math.abs(x-240)<12+depth*64;
      ink(x,shore+depth*95,1+random()*(3+depth*15),1,omniumGlow ? (i%4?"#a3d7ed78":"#f3e3b2") :
        reflected ? (i%4?"#b28b8a88":"#d8a98e") : i%4?"#a9a4bf29":"#e4b09938");
    }
    for(const side of [0,1]) {
      for(let x=0;x<98;x++){
        const edge=Math.round(193+x*.67+Math.sin(x/9)*9);
        ink(side?479-x:x,edge,1,h-edge,"#101724");
        if(x%4===1) ink(side?479-x:x,edge,1,2,"#384252");
      }
      for(let i=0;i<56;i++) {
        const x=random()*85 + 4;
        const px=side ? w-x : x;
        ink(px,234+random()*35,2,2,i%3?"#263746":"#877f76");
      }
    }
    // The old steps and paired lamps anchor the final reveal in the foreground.
    for(let i=0;i<9;i++){
      const x=202-i*8,y=221+i*5;
      ink(x,y,w-x*2,2,"#625269");
      ink(x,y+2,w-x*2,3,"#251f37");
      for(let k=1;k<5;k++) ink(x+(w-x*2)*k/5+i%2*3,y+2,1,3,"#140f28");
    }
    for(const x of [157,323]) {
      ink(x-4,229,9,18,"#191a2e");
      ink(x-5,230,11,3,"#7e6b78");
      ink(x-2,224,5,7,"#b88162");
      ink(x,221,2,8,"#ffd78b");
    }
  }, [omnium]);
  return <canvas ref={ref} width={480} height={270} className="focus-finale-landscape" aria-hidden="true" />;
}
