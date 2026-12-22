// A fixed virtual pixel grid keeps the cockpit and horizon crisp at every size.
const W = 384, H = 216;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function seed(n: number) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}
export function renderWorldEnd(ctx: CanvasRenderingContext2D, phase: "approach" | "release" | "sky", time: number, still = false) {
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
  };
  const disc = (x: number, y: number, radius: number, color: string) => {
    for (let dy = -Math.ceil(radius); dy <= radius; dy++) {
      const dx = Math.sqrt(Math.max(0, radius * radius - dy * dy));
      rect(x - dx, y + dy, dx * 2 + 1, 1, color);
    }
  };
  rect(0, 0, W, H, "#070b1a");
  const sky = phase === "sky" || (phase === "release" && time >= 8);
  if (sky) {
    const dawn = phase === "sky" ? 1 : clamp((time - 8) / 3);
    const bands = ["#131833","#202246","#322b54","#50375f","#734564","#9a576d","#be7174","#e09880","#f3ba91"];
    for (let y = 0; y < 172; y += 2) {
      const band = Math.min(7, Math.floor(y / 19));
      const mix = clamp(y / 19 - band);
      const rgb = [1,3,5].map(i => {
        const a = parseInt(bands[band].slice(i,i+2),16);
        const b = parseInt(bands[band+1].slice(i,i+2),16);
        return Math.round(a + (b-a)*mix);
      });
      rect(0,y,W,2,`rgb(${rgb.join(",")})`);
    }
    for (let i = 0; i < 85; i++) rect(seed(i)*W,seed(i+90)*110,1,1,i%5 ? "#9797af" : "#f6dabf");
    const sun = 160 - 36 * dawn;
    disc(236,sun,17,"#ffc998"); disc(236,sun,12,"#ffe3ae");
    // Thin, wind-sheared cloud banks catch the light on their lower edges.
    for (let i=0;i<22;i++) {
      const x=seed(i+419)*W, y=65+seed(i+618)*63, width=8+seed(i+722)*33;
      ctx.globalAlpha=.38;
      rect(x,y,width,1,"#ffc799");rect(x+3,y-1,width*.68,1,"#f3a99c");
      rect(x+width*.45,y-2,width*.35,1,"#c48c9b");
    }
    ctx.globalAlpha=1;
    for (let x = 0; x < W; x++) {
      const ridge = (scale: number) => Math.sin(x/scale) + .46*Math.sin(x/(scale*.41));
      const far = 144 + ridge(33)*8, mid = 157 + ridge(46)*8, near = 177 + ridge(57)*6;
      rect(x, far, 1, H-far,"#6d526f"); rect(x,mid,1,H-mid,"#453e5c"); rect(x,near,1,H-near,"#282e46");
    }
    for(let i=0;i<160;i++) {const x=seed(i+6)*W,y=186+seed(i+45)*30;rect(x,y,1,2,i%4?"#3c4357":"#78616b");}
    for(let i=0;i<44;i++){
      const x=seed(i+332)*W,y=162+Math.sin(x/46)*7,h=3+seed(i+90)*6;
      rect(x,y-h,1,h,"#48455e");rect(x-1,y-h*.6,3,h*.4,"#48455e");
    }
    for(const [x,y,scale] of [[18,189,1.12],[48,184,.63],[344,185,.74],[377,193,1.18]]) {
      const trunk="#303044", leaf="#36384e";
      rect(x-2*scale,y-22*scale,4*scale,22*scale,trunk);
      for(let k=0;k<8;k++){
        const angle=k*.84;
        const cx=x+Math.cos(angle)*9*scale,cy=y-(24+Math.sin(angle)*5)*scale;
        disc(cx,cy,5*scale,leaf);
        rect(cx+2*scale,cy-4*scale,3*scale,scale,"#766073");
      }
    }
    if (phase === "release") {ctx.globalAlpha = 1-dawn;rect(0,0,W,H,"#10162a");ctx.globalAlpha=1;}
    return;
  }
  const approach = phase === "approach";
  const collapse = approach ? 0 : clamp(time / 1.4);
  const burst = approach ? 0 : clamp((time - 2) / 3);
  for (let i=0;i<220;i++) {
    const x=seed(i)*W,y=seed(i+900)*H;
    if(approach && time > .7+seed(i+75)*4) continue;
    if(!approach && time < 2) continue;
    const a=seed(i+1)*Math.PI*2, r=16+seed(i+11)*205;
    const dist = burst*(1.9-burst)*r;
    const angle=a+(still?0:Math.max(0,time-4)*.026);
    const px=approach?x:192+Math.cos(angle)*dist, py=approach?y:102+Math.sin(angle)*dist*.67;
    rect(px,py,i%19?1:2,1,["#efdbb8","#85afc6","#a29cd9"][i%3]);
  }
  if (approach || time < 1.5) {
    ctx.globalAlpha=1-collapse;
    for(let x=0;x<W;x++){
      const edge=158+26*Math.sin(Math.PI*x/W);
      rect(x,edge,1,H-edge,"#192437"); rect(x,edge-2,1,2,"#41546b");
    }
    for(const x of [0,370]) rect(x,0,14,H,"#182234");
    for(let i=0;i<12;i++) rect(55+i*24,194+(i%3),i%2?6:3,2,i%3?"#668a98":"#dfaf68");
    ctx.globalAlpha=1;
    const s=1-collapse;
    for(let row=0;row<16;row++){
      const width=row<7?13-row:row<13?2:8;
      rect(192-width*s,102+(row-8)*s,width*2*s+1,Math.max(1,s),row%4===0?"#ffedbc":"#c7955e");
    }
  }
  if(!approach && time>=1.4 && time<5) {
    const r=Math.max(1,(time-2)*102);
    if(time<2) rect(192,102,1,1,"#fff3cf");
    else {ctx.strokeStyle="#f3c18e";ctx.lineWidth=still?1:3;ctx.beginPath();ctx.ellipse(192,102,r,r*.78,0,0,Math.PI*2);ctx.stroke();
      disc(192,102,Math.max(1,9*(1-burst)),"#fff0cd");}
  }
  if(!approach && time>5){
    const zoom=clamp((time-5)/3);
    disc(236,150+zoom*100,4+zoom*130,"#e5b690");
    disc(236,152+zoom*100,4+zoom*129,"#5b6987");
  }
}
