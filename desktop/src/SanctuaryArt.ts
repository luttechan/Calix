export type Sanctuary = "temple" | "sealedArchive" | "eternalTemple";

export function paintSanctuary(canvas: HTMLCanvasElement, scene: Sanctuary) {
  const width = 384, height = 216;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const colors = scene === "sealedArchive"
    ? ["#100e20", "#252039", "#4d3f51", "#705762", "#c08574", "#f2bd91"]
    : scene === "temple"
      ? ["#152034", "#273b4b", "#546879", "#8f8992", "#d7a784", "#ffe6ad"]
      : ["#17213a", "#384461", "#6d7296", "#a59bb0", "#e5bd9d", "#fff0c7"];
  const [ink, shadow, stone, mist, amber, light] = colors;
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const polygon = (points: readonly (readonly [number, number])[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x,y] of points.slice(1)) ctx.lineTo(x,y);
    ctx.fill();
  };
  const disc = (x: number, y: number, rx: number, ry: number, color: string) => {
    for (let row = -ry; row <= ry; row++) {
      const dx = Math.floor(rx * Math.sqrt(1 - (row / (ry+.15))**2));
      fill(x-dx,y+row,dx*2+1,1,color);
    }
  };
  let seed = 36071;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const floor = (top: number) => {
    fill(0,top,width,height-top,shadow);
    for(let level=0;level<8;level++) {
      const y=top+Math.round(level**1.55*3);
      fill(0,y,width,1,stone);
      for(let x=-9+(level%2)*12;x<width;x+=24+level*3) fill(x,y,1,4+level*2,ink);
    }
    for(let i=0;i<110;i++) fill(random()*width,top+random()*(height-top),2+random()*5,1,stone+"48");
  };
  const arch = (x: number, base: number, radius: number, archHeight: number, edge: string, inside: string) => {
    const spring = base - archHeight + radius;
    disc(x,spring,radius,radius,edge);
    fill(x-radius,spring,radius*2+1,base-spring,edge);
    disc(x,spring,radius-3,radius-4,inside);
    fill(x-radius+3,spring,radius*2-5,base-spring,inside);
  };
  const pier = (x: number, y: number, w: number, h: number) => {
    fill(x,y,w,h,stone);
    fill(x+w-4,y,4,h,shadow);
    fill(x+2,y,2,h,mist);
    for (let row=y+9;row<y+h;row+=12) fill(x,row,w,1,shadow+"b3");
    fill(x-4,y,w+8,4,mist);
    fill(x-5,y+h-4,w+10,4,amber);
  };
  const brazier = (x: number, y: number) => {
    disc(x,y-13,14,14,amber+"1f");
    fill(x-2,y,5,13,stone);
    fill(x-5,y+12,11,2,ink);
    polygon([[x-6,y-3],[x+6,y-3],[x+3,y+2],[x-3,y+2]],amber);
    polygon([[x-4,y-4],[x-2,y-11],[x,y-18],[x+4,y-5],[x+1,y-3]],light);
  };
  fill(0,0,width,height,ink);

  if (scene === "sealedArchive") {
    arch(192,159,76,146,stone,shadow);
    arch(192,157,38,110,mist,ink);
    fill(191,84,2,72,amber);
    for (let i=0;i<18;i++) {
      const y=88+i*3;
      fill(160,y,31,1,stone+"76");
      fill(193,y,31,1,stone+"76");
    }
    polygon([[192,87],[210,108],[192,130],[174,108]],amber);
    polygon([[192,93],[203,108],[192,123],[181,108]],ink);
    disc(192,108,3,4,light);
    for(const [x,w,y] of [[-12,78,15],[67,48,37],[272,45,37],[317,79,15]]) {
      fill(x,y,w,149-y,shadow);
      for(let shelf=y+20;shelf<149;shelf+=21) {
        for(let bx=x+4;bx<x+w-4;bx+=4) {
          const h=6+Math.floor(random()*10);
          fill(bx,shelf-h,3,h,random()>.5?stone:mist+"bb");
          if(random()>.55) fill(bx,shelf-h+3,3,1,amber);
        }
        fill(x,shelf,w,2,mist);
      }
      fill(x,y,3,149-y,stone);
    }
    floor(155);
    for(const x of [61,121,263,323]) brazier(x,150);
    polygon([[144,161],[240,161],[280,216],[105,216]],ink);
    fill(173,167,37,1,amber);
    return;
  }

  for(let step=0;step<7;step++) fill(0,step*20,width,21,[ink,shadow,stone,mist,mist,amber,amber][step]);
  const sunX = scene === "temple" ? 285 : 192;
  disc(sunX,87,27,26,light);
  for(let i=0;i<44;i++) {
    const y=48+random()*88;
    fill(random()*width,y,18+random()*50,1,i%3?mist+"9e":light+"86");
  }
  polygon([[0,136],[58,102],[78,115],[113,94],[147,130],[170,137],[215,119],[259,134],[303,106],[321,113],[353,90],[384,126],[384,160],[0,160]],stone);
  polygon([[0,128],[37,122],[56,129],[84,120],[101,135],[151,141],[184,142],[225,133],[270,146],[303,124],[345,124],[384,111],[384,157],[0,157]],shadow);
  fill(0,143,width,35,mist);
  for(let i=0;i<100;i++) {
    const x=random()*width,y=144+random()*30;
    fill(x,y,2+random()*16,1,Math.abs(x-sunX)<38-i%8?light+"b0":stone);
  }
  floor(175);
  if (scene === "temple") {
    for(const [x,y,w,h] of [[18,19,30,172],[77,42,17,132],[309,40,18,135],[357,20,28,169]]) pier(x,y,w,h);
    polygon([[18,25],[87,26],[119,9],[266,9],[305,27],[374,26],[374,0],[18,0]],ink);
    for(let i=0;i<6;i++) fill(152-i*6,163+i*4,80+i*12,2,mist);
    fill(169,147,45,15,stone);
    fill(162,146,59,3,amber);
    for(const x of [137,247]) brazier(x,161);
  } else {
    for(const [x,y,w,h] of [[38,23,17,154],[83,35,11,128],[290,35,11,128],[330,23,17,154]]) pier(x,y,w,h);
    arch(192,155,62,135,stone,shadow);
    arch(192,155,52,122,mist,amber);
    arch(192,155,46,112,light,"#d4af9c");
    disc(192,99,31,32,light);
    for(let i=0;i<7;i++) fill(160-i*7,156+i*6,64+i*14,3,mist);
    for(const x of [119,265]) brazier(x,166);
  }
}
