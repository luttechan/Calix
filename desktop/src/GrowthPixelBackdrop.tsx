import { useLayoutEffect, useRef } from "react";
import { paintPixelFruit } from "./pixelFruitArt";

const stagePalettes = [
  ["#081620", "#244453", "#7ab3c3", "#d2ebe1"],
  ["#191825", "#4d3b37", "#af7951", "#f8ce7a"],
  ["#101026", "#312b57", "#7966a1", "#e9cef3"],
  ["#211321", "#573541", "#b16c57", "#ffd2a4"],
  ["#0d1d27", "#214c50", "#579c8c", "#a6f5d7"],
  ["#0d1b21", "#334c3b", "#809356", "#d5dda0"],
  ["#13192c", "#3b4e67", "#8aaac1", "#e0f4ff"],
  ["#16112c", "#40315e", "#8973b6", "#edd0f7"],
  ["#0b1227", "#29395f", "#627dae", "#c2dcff"],
  ["#222037", "#615767", "#c19b87", "#ffdfb5"],
  ["#171326", "#3d3157", "#847198", "#e6d0ee"],
  ["#171323", "#513b46", "#a97a65", "#ffe1a6"],
  ["#0c1624", "#293c5c", "#6b9dc6", "#d7f3f6"],
  ["#141927", "#423d49", "#a28153", "#f4d58d"],
  ["#0e1d26", "#24495b", "#6d91ad", "#d7cadb"],
  ["#0b1d2a", "#1d465d", "#468aa4", "#bfe9ea"],
  ["#231928", "#583c56", "#ab798b", "#ffe0ad"],
  ["#20182a", "#463a50", "#a37b59", "#f2d5a5"],
  ["#17152c", "#423559", "#9a7eb4", "#ecdef3"],
  ["#141124", "#3b2d50", "#835a87", "#efb5a2"],
  ["#1e192a", "#4e3b50", "#b29173", "#ffe4a9"],
] as const;

function paintStage(ctx: CanvasRenderingContext2D, tier: number) {
  const index = tier - 8;
  const [dark, mid, lit, bright] = stagePalettes[index];
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function disk(x: number, y: number, rx: number, ry: number, color: string) {
    for (let row = -ry; row <= ry; row++) {
      const half = Math.floor(rx * Math.sqrt(1 - (row / (ry + .1)) ** 2));
      box(x - half, y + row, half * 2 + 1, 1, color);
    }
  }
  function pillar(x: number, top: number, width: number, height: number) {
    box(x - 2, top, width + 4, 3, lit);
    box(x, top + 3, width, height - 6, mid);
    box(x + 2, top + 5, 2, height - 10, lit);
    box(x - 3, top + height - 3, width + 6, 3, lit);
  }
  function polygon(points: readonly (readonly [number, number])[], color: string) {
    const first = Math.min(...points.map(([, y]) => y));
    const last = Math.max(...points.map(([, y]) => y));
    for (let y = first; y < last; y++) {
      const intersections: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) intersections.push(ax + (bx - ax) * (y - ay) / (by - ay));
      }
      intersections.sort((a,b) => a - b);
      for (let i = 0; i + 1 < intersections.length; i += 2) {
        box(intersections[i], y, intersections[i + 1] - intersections[i], 1, color);
      }
    }
  }
  function glints(x: number, y: number, size: number, color: string) {
    box(x-size, y, size*2+1, 1, color);
    box(x, y-size, 1, size*2+1, color);
  }
  function branches(x: number, y: number, scale: number) {
    polygon([[x-5*scale,y],[x-1*scale,y-32*scale],[x-24*scale,y-53*scale],[x-10*scale,y-50*scale],
      [x+2*scale,y-40*scale],[x+20*scale,y-55*scale],[x+31*scale,y-53*scale],[x+8*scale,y-30*scale],
      [x+12*scale,y-3*scale],[x+26*scale,y+7*scale],[x+7*scale,y+4*scale],[x-23*scale,y+7*scale]], mid);
    for (let i = 0; i < 22; i++) {
      const offset = (random()-.5) * 82*scale, height = (random()-.5) * 35*scale;
      disk(Math.round(x+offset), Math.round(y-55*scale+height), Math.floor(4*scale+random()*12*scale), Math.floor(3*scale+random()*7*scale), i%3 ? lit+"70" : mid);
    }
  }
  let seed = 4099 + tier * 331;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  box(0, 0, 320, 180, dark);
  box(0, 62, 320, 38, mid + "40");
  for (let i = 0; i < 78; i++) {
    box(random() * 320, random() * 96, i % 11 === 0 ? 2 : 1, 1, i % 5 === 0 ? lit : mid);
  }

  const ridge = (y: number, amplitude: number, frequency: number, color: string) => {
    for (let x=0; x<320; x++) {
      const crest = y - Math.abs(Math.sin(x/frequency)*amplitude + Math.sin(x/7)*4);
      box(x,crest,1,180-crest,color);
    }
  };
  const stairs = (y: number) => {
    for (let i = 0; i < 9; i++) {
      box(127-i*8,y+i*5,66+i*16,2,lit+"aa");
      box(127-i*8,y+i*5+2,66+i*16,3,mid);
    }
  };
  switch(index) {
    case 0: // Lotus pond
      disk(71, 34, 19, 18, mid);
      disk(71, 34, 15, 15, bright);
      ridge(103,37,63,mid);
      ridge(112,27,35,dark);
      box(0,111,320,69,mid);
      for(let i=0;i<105;i++) {
        const x=random()*320,y=113+random()*67;
        box(x,y,3+random()*13,1,Math.abs(x-71)<12+(y-110)*.5 ? bright+"99" : lit+"5e");
      }
      for(const [x,y,r] of [[31,139,15],[82,147,10],[228,121,9],[280,145,19],[107,118,7]]) {
        disk(x,y,r,3,dark);
        polygon([[x-4,y],[x-7,y-5],[x-1,y-3],[x+2,y-8],[x+4,y-3],[x+7,y-5],[x+5,y]],bright);
      }
      break;
    case 1: // Terraced apple orchard
      disk(241,39,22,22,lit);
      ridge(106,26,44,mid);
      ridge(126,25,39,lit+"66");
      polygon([[0,111],[96,117],[182,105],[320,121],[320,180],[0,180]],mid);
      for(const [x,y,z] of [[18,119,1.5],[54,106,.85],[98,103,.6],[238,110,.7],[283,119,1.2],[316,129,1.6]]) {
        branches(x,y,z);
        for(let i=0;i<8;i++) disk(Math.round(x+(random()-.5)*45*z), Math.round(y-(45+random()*22)*z),2,2,bright);
      }
      for(let x=7;x<320;x+=25) { box(x,133+(x%7),3,11,lit); box(x,135+(x%7),23,2,lit+"88"); }
      break;
    case 2: // Star fruit on a floating platform
      for(let i=0;i<9;i++) glints(31+i*31,22+(i*41)%62, i%3===0 ? 4 : 2,bright);
      polygon([[0,81],[47,85],[74,95],[63,105],[39,116],[19,111],[0,115]],mid);
      polygon([[214,107],[266,86],[320,85],[320,115],[268,123],[235,120]],mid);
      polygon([[76,124],[107,111],[216,111],[250,124],[216,150],[160,162],[107,148]],mid);
      polygon([[76,124],[107,111],[216,111],[250,124],[214,131],[111,132]],lit);
      for (let i=0;i<12;i++) glints(83+i*13,140+(i*7)%24,1,bright);
      break;
    case 3: // Ambrosia banquet
      for(const x of [18,66,237,283]) pillar(x,30,14,107);
      polygon([[26,119],[110,101],[210,101],[294,119],[263,168],[61,168]],mid);
      polygon([[26,119],[110,101],[210,101],[294,119],[277,133],[47,133]],lit);
      polygon([[123,105],[192,105],[208,165],[107,165]],dark+"bb");
      for(const x of [65,91,226,251]) {
        disk(x,119,11,4,bright);
        disk(x,119,6,2,mid);
        box(x,91,2,23,lit);
        disk(x,89,2,4,bright);
      }
      break;
    case 4: // Elixir laboratory
      for (let x=13;x<310;x+=28) {
        if (x>110 && x<210) continue;
        pillar(x,51,4,88);
        box(x,86,25,2,lit);
        box(x,115,25,2,lit);
        for (const shelf of [84,113]) {
          disk(x+8,shelf-8,4,6,lit);
          box(x+7,shelf-18,2,6,bright);
          box(x+14,shelf-7,6,6,mid);
        }
      }
      for(const x of [47,266]) { box(x,22,2,53,lit); box(x-9,29,20,2,lit); glints(x,77,5,bright); }
      polygon([[89,118],[230,118],[247,133],[73,133]],lit);
      box(82,133,156,47,mid);
      box(95,139,130,2,dark);
      break;
    case 5: // Yggdrasil and roots
      ridge(101,48,58,mid+"b0");
      for(const [x,y,z] of [[19,125,1],[306,115,1.15],[55,107,.6],[253,109,.5]]) branches(x,y,z);
      branches(160,138,2.3);
      polygon([[147,83],[161,63],[170,121],[227,151],[189,142],[167,152],[118,169],[126,153],[81,155],[125,131]],mid);
      polygon([[154,92],[165,78],[158,121],[124,149],[142,123]],lit);
      for(let i=0;i<37;i++) { const x=random()*320,y=random()*132; if(x<110||x>205||y<51) glints(x,y,1,bright); }
      break;
    case 6: // Silver dew over an alpine spring
      ridge(111,57,53,mid);
      ridge(125,34,26,lit+"70");
      polygon([[217,82],[230,81],[207,136],[107,180],[61,180],[184,134]],lit);
      polygon([[221,82],[225,83],[196,136],[93,180],[77,180],[191,136]],bright+"92");
      for(let i=0;i<50;i++) {
        const x=random()*320,y=117+random()*63;
        if(x<90||x>238) box(x,y,2,4+random()*9,mid);
      }
      disk(161,120,31,4,dark);
      break;
    case 7: // Quintessence crystal cavern
      for(const [x,y,w,h] of [[2,141,48,90],[61,133,25,45],[276,143,42,72],[249,125,18,46],[308,139,33,98]]) {
        polygon([[x-w/2,y],[x-w/2,y-h+17],[x,y-h],[x+w/2,y-h+17],[x+w/2,y]],mid);
        polygon([[x,y-h],[x+w/2,y-h+17],[x+w/2,y],[x,y-8]],lit);
        glints(x+3,y-h+14,4,bright);
      }
      stairs(118);
      break;
    case 8: // Astrum, ringed planet
      disk(224,56,55,38,mid);
      disk(219,49,48,32,lit);
      disk(207,40,36,25,lit+"99");
      for(let i=0;i<115;i++) {
        const x=164+i,y=79-Math.floor(i*.27);
        box(x,y,1,i%3 ? 2 : 3,bright+"a9");
      }
      polygon([[0,113],[51,105],[91,121],[110,141],[233,147],[320,107],[320,180],[0,180]],mid);
      for(let i=0;i<16;i++) glints(11+(i*71)%299,15+(i*29)%87,1,bright);
      break;
    case 9: // Empyreum gate
      for(let i=0;i<25;i++) {
        const x=random()*320,y=87+random()*49;
        disk(Math.round(x),Math.round(y),Math.round(20+random()*39),Math.round(4+random()*11),i%3 ? mid : lit+"76");
      }
      for(const [x,y,w,h] of [[42,39,19,97],[81,52,12,70],[227,52,12,70],[259,39,19,97]]) pillar(x,y,w,h);
      disk(160,79,33,37,lit);
      disk(160,80,29,32,bright);
      stairs(119);
      break;
    case 10: // Aeternitas, clock chamber
      disk(161,71,61,62,mid);
      disk(161,71,57,58,lit);
      disk(161,71,54,55,dark);
      for(let i=0;i<12;i++) {
        const angle=i*Math.PI/6;
        disk(161+50*Math.cos(angle),71+50*Math.sin(angle),1,2,bright);
      }
      polygon([[157,73],[160,28],[162,28],[164,72],[196,89],[194,92]],lit);
      for(const x of [26,281]) pillar(x,23,13,111);
      stairs(122);
      break;
    case 12: // Lumen Prima, first light in the grotto
      for (let band = 0; band < 12; band++) {
        disk(160,69,110-band*7,72-band*4,band%2 ? "#77b7ff0e" : "#6c89e01a");
      }
      for (const [top,left,wide,color] of [[5,55,31,"#a788db"],[10,105,25,"#9adafa"],[6,188,32,"#fff5c2"],[9,242,22,"#dca8ee"]] as const) {
        polygon([[left,top],[left+wide,top+8],[188,125],[132,111]],color+"29");
        polygon([[left,top],[left+4,top+2],[186,123],[166,115]],color+"62");
      }
      polygon([[161,16],[182,45],[177,98],[160,116],[142,95],[140,45]], lit);
      polygon([[161,16],[161,67],[140,45]], bright);
      polygon([[161,67],[182,45],[177,98],[160,116]], mid);
      for (const [x,y] of [[14,130],[58,118],[267,115],[302,133]]) {
        polygon([[x-20,y],[x-15,y-28],[x,y-44],[x+17,y-24],[x+21,y]], mid);
        polygon([[x,y-44],[x+17,y-24],[x+21,y],[x+1,y-12]], lit);
      }
      stairs(121);
      for (let i=0;i<45;i++) {
        const x=12+random()*297, y=27+random()*119;
        if (Math.abs(x-160)>36) glints(x,y,i%9===0 ? 2 : 1,["#b3d3ff","#fff4bf","#bc9bef"][i%3]+"a0");
      }
      break;
    case 13: // Astrolabium, the old observatory
      disk(160, 74, 104, 65, "#64639c38");
      disk(160, 74, 79, 61, mid);
      disk(160, 74, 75, 57, "#262645");
      disk(160, 74, 63, 51, "#172239");
      for (let i=0;i<12;i++) {
        const a = i*Math.PI/6;
        glints(160+62*Math.cos(a), 74+52*Math.sin(a), i%3 ? 1 : 3, bright);
      }
      for (let i=0;i<380;i++) {
        const a=i*Math.PI/190;
        const x=160+97*Math.cos(a);
        const y=72+25*Math.sin(a);
        box(x,y+(x-160)*.26,1,1,"#c099cc99");
        box(x,y-(x-160)*.26,1,1,"#f4d58d99");
      }
      polygon([[69,102],[105,91],[221,46],[251,37],[246,42],[224,52],[108,97],[69,105]], lit);
      for (const x of [51,254]) pillar(x,42,14,96);
      stairs(126);
      break;
    case 14: // Sea of Stars, suspended roots above a luminous sea
      for(let x=0;x<320;x++) {
        const arc=37+Math.sin(x/55)*14+Math.sin(x/23)*5;
        box(x,arc-10,1,21,"#9082cb38");
        box(x,arc,1,12,"#4bc6bf55");
        box(x,arc+5,1,2,"#a1defa7a");
      }
      box(0,89,320,91,"#162b42");
      box(0,111,320,69,"#1f3a58");
      box(0,144,320,36,"#22334f");
      for(let i=0;i<220;i++){
        const x=random()*320,y=94+random()*78;
        box(x,y,2+random()*14,1,i%4===0 ? "#9fdbd18c" : "#628cb968");
      }
      for(const [x,y,w] of [[29,38,64],[274,49,70],[224,26,31],[96,22,30]]) {
        polygon([[x-w/2,y],[x-10,y-6],[x+13,y-7],[x+w/2,y],[x+17,y+4],[x+7,y+14],[x-7,y+8]],"#48557e");
        box(x-w/2+4,y-1,w-8,2,"#b8b8e0");
        for(let i=0;i<5;i++) {
          const tail=11+i*5;
          for(let j=0;j<tail;j++) box(x+(i-2)*5+Math.sin(j*.25+i)*4,y+3+j,1,1,i%2 ? "#7ee1d0a6" : "#9c8de19a");
        }
      }
      for(const [x,y,z] of [[106,37,3],[182,20,3],[212,63,4],[76,64,2],[153,46,2]]) glints(x,y,z,bright);
      polygon([[119,115],[143,110],[171,109],[200,116],[184,122],[166,143],[157,149],[146,138],[138,123]],"#253c57");
      box(142,112,39,2,"#b2ebe763");
      break;
    case 15: // Oceanus, a rising tide
      disk(72,39,18,18,bright);
      ridge(111,27,63,mid);
      box(0,105,320,75,mid);
      for (let i=0;i<115;i++) {
        const x=random()*320,y=108+random()*72;
        box(x,y,3+random()*14,1,i%5 ? lit+"77" : bright+"aa");
      }
      polygon([[199,105],[216,81],[246,66],[276,62],[300,70],[309,84],[307,96],
        [292,78],[272,75],[249,84],[233,105]], lit);
      polygon([[245,66],[275,62],[300,70],[308,82],[292,76],[278,71],[260,73]], bright);
      for (let i=0;i<4;i++) polygon([[20+i*39,172],[61+i*38,102],[83+i*39,92],[102+i*39,98],[80+i*39,127],[56+i*39,161]],"#6fd7df19");
      for (let i=0;i<70;i++) {
        const x=random()*320,y=107+random()*60;
        box(x,y,2+random()*5,1,["#bcf8f79a","#8dc4fb88","#6dcac280"][i%3]);
      }
      break;
    case 16: // Elysium, the quiet garden
      disk(241,51,48,43,"#e8a7a83d");
      disk(241,51,33,31,lit);
      disk(241,51,24,24,"#ffd2a4");
      ridge(109,24,41,mid);
      for(const [x,y,w] of [[22,74,34],[83,52,37],[277,81,34],[314,66,28]]) {
        disk(x,y,w,5,"#e3abc275");
        disk(x+8,y+4,w+9,4,"#bb83a04b");
      }
      for (const [x,y,z] of [[24,122,1],[61,111,.75],[260,114,.8],[295,128,1.2]]) branches(x,y,z);
      polygon([[134,108],[183,108],[225,179],[89,179]],mid);
      box(137,108,47,2,lit);
      for (const [x,y] of [[34,127],[60,145],[103,131],[235,133],[263,146],[289,122]]) {
        box(x,y,2,6,lit);
        disk(x,y-2,10,8,"#ffbf7826");
        disk(x,y-2,4,3,bright);
      }
      for(let i=0;i<5;i++) box(110-i*3,123+i*8,101+i*6,1,"#e4aaad7a");
      break;
    case 17: // Chronos, the hourglass hall
      for (const x of [24,78,229,282]) pillar(x,32,13,101);
      box(125,19,70,5,lit);
      box(125,104,70,4,lit);
      polygon([[134,24],[186,24],[179,45],[166,61],[179,75],[186,104],[134,104],[141,75],[155,61],[141,45]], mid);
      polygon([[139,31],[181,31],[160,51]], lit);
      polygon([[160,76],[181,102],[139,102]], bright+"a6");
      box(159,51,2,26,bright+"9a");
      for (const [x,y] of [[65,69],[249,72],[28,93],[288,99]]) {
        disk(x,y,16,14,"#a47b5b62");
        disk(x,y,10,9,dark);
        for(let tooth=0;tooth<8;tooth++){
          const a=tooth*Math.PI/4;
          box(x+14*Math.cos(a)-2,y+12*Math.sin(a)-1,4,3,lit);
        }
      }
      for (let i=0;i<28;i++) {
        const x=random()*320;
        if (Math.abs(x-160)>45) box(x,106+random()*60,1,2,"#ffdb9a76");
      }
      stairs(121);
      break;
    case 18: // Monad, converging paths
      for(let i=0;i<5;i++){
        const n=22+i*12;
        polygon([[160,16+i*3],[160+n,48+i*5],[160,84+i*8],[160-n,48+i*5]],["#5758872c","#687ec032","#704c9c24"][i%3]);
      }
      for (const [x,y] of [[36,70],[95,43],[160,28],[224,43],[284,70]]) {
        polygon([[x,y],[161,110],[161,115],[x-3,y+4]],lit+"88");
        glints(x,y,4,bright);
      }
      polygon([[160,18],[190,44],[160,73],[130,44]],mid);
      polygon([[160,24],[182,44],[160,65],[138,44]],lit);
      polygon([[98,119],[125,107],[195,107],[222,119],[202,132],[118,132]],mid);
      for (const x of [26,63,118,207,256,297]) {
        polygon([[x,105],[x+9,110],[x+7,129],[x-4,131],[x-7,116]],"#777fb970");
        glints(x,115,2,"#d4fff9");
      }
      break;
    case 19: // Apeiron, the rim of the void
      for(let i=0;i<8;i++) disk(160,70,120-i*7,68-i*4,["#6a449331","#8667b53b","#b479b72b"][i%3]);
      disk(160,70,55,42,"#100e1e");
      for (let i=0;i<760;i++) {
        const a=i*Math.PI/85, radius=59+(i%18)*2.6;
        const x=160+radius*Math.cos(a);
        box(x,74+radius*.54*Math.sin(a)-(x-160)*.19,i%7 ? 2 : 4,1,
          ["#8569c98f","#e8acac86","#8369b0aa","#ffd6ae8f"][i%4]);
      }
      for (const [x,y,r] of [[27,34,3],[96,22,2],[257,36,3],[306,65,2],[82,123,3]]) glints(x,y,r,bright);
      break;
    case 20: // Absolutum, the empty throne
      for (let band = 0; band < 9; band++)
        disk(160,59,95-band*7,56-band*4,["#bb87a930","#ffc87a29","#b6a0e529"][band%3]);
      for (const [x,y] of [[37,25],[80,44],[235,44],[277,25]]) {
        pillar(x,y,11,124-y);
        const a=y+35;
        polygon([[x-17,a+32],[x+1,a+9],[x+8,a],[x+22,a+21],[x+18,a+30],[x+6,a+36]],"#9f7cd15e");
        polygon([[x+8,a],[x+22,a+21],[x+9,a+33]],"#ffe3a9a6");
        glints(x+10,a+5,3,bright);
      }
      polygon([[119,96],[119,56],[132,56],[143,31],[160,51],[177,31],[188,56],[201,56],[201,96]],mid);
      polygon([[133,92],[133,62],[151,62],[160,49],[169,62],[187,62],[187,92]],lit);
      polygon([[160,55],[166,64],[160,73],[154,64]],bright);
      stairs(118);
      break;
  }

  disk(160, 121, 42, 5, dark);
  ctx.imageSmoothingEnabled = false;
  const [x, y] = [[127,82], [125,70], [125,60], [126,64], [125,66], [123,67],
    [125,69], [126,63], [128,70], [125,64], [125,68], [125,68],
    [125,68], [125,66], [125,67], [125,68], [125,68], [125,67], [125,66], [125,65], [125,65]][index];
  const sprite = document.createElement("canvas");
  sprite.width = 40;
  sprite.height = 32;
  const spriteContext = sprite.getContext("2d");
  if (spriteContext) {
    paintPixelFruit(spriteContext, tier, false, false);
    if (tier >= 20) ctx.drawImage(sprite, 120, 61, 80, 64);
    else ctx.drawImage(sprite, x, y, 70, 56);
  }
  // The lower band keeps the title legible above the terrain.
  box(0, 141, 320, 40, dark + "78");
}

export function GrowthPixelBackdrop({ tier, onReady }: { tier: number; onReady?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ready = useRef(onReady);
  ready.current = onReady;
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    paintStage(ctx, tier);
    ready.current?.();
  }, [tier]);
  return <canvas ref={canvas} width={320} height={180} className="growth-stage-art" aria-hidden="true" />;
}
