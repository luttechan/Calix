import { useLayoutEffect, useRef } from "react";

export const souvenirKeys = [
  "pencil", "cup", "umbrella", "jar", "ticket", "tape", "lamp", "parcel", "blossom",
  "fish", "watch", "letter", "camera", "telescope", "radio", "journal", "seed", "chalice",
  "stamp", "negative", "frame",
] as const;
export type Souvenir = typeof souvenirKeys[number];
type Sprite = Souvenir | "casket" | "lid";

const colors: Record<string, string> = {
  k:"#281c37", i:"#46304c", d:"#774459", c:"#ab6364", t:"#d68f74",
  a:"#ffbd75", g:"#ffe49a", w:"#fff4d9", h:"#fffdf6", s:"#e5b7b6",
  r:"#982952", f:"#de4763", p:"#ff8193", l:"#ffb4bb", u:"#92569b",
  b:"#3e447b", v:"#7369b7", m:"#afa5ef", n:"#f6ceff",
  e:"#265668", z:"#44858c", y:"#65d5c1", x:"#baffdc",
  j:"#4b735a", q:"#8cbd68", o:"#dfe47c", B:"#37235a", P:"#6b376c",
};

// Integer coordinates throughout. The two chest layers share a 48-pixel canvas and hinge.
function draw(ctx: CanvasRenderingContext2D, id: Sprite) {
  const box = (c: string, x: number, y: number, w=1, h=1) => {
    ctx.fillStyle = colors[c];
    ctx.fillRect(x, y, w, h);
  };
  function line(c:string, x:number, y:number, x2:number, y2:number, weight=1) {
    const steps=Math.max(Math.abs(x-x2),Math.abs(y-y2),1);
    for (let t=0;t<=steps;t++) box(c,Math.round(x+(x2-x)*t/steps),Math.round(y+(y2-y)*t/steps),weight,weight);
  }
  function oval(c:string, x:number, y:number, rx:number, ry=rx) {
    for(let dy=-ry;dy<=ry;dy++) {
      const dx=Math.floor((rx+.48)*Math.sqrt(1-(dy/(ry+.32))**2));
      box(c,x-dx,y+dy,dx*2+1);
    }
  }
  function gem(x:number,y:number,c="m") {
    box("i",x-2,y-3,5,7);box("i",x-3,y-2,7,5);
    box("d",x-2,y-2,5,5);box(c,x-2,y-2,5,4);box(c,x-1,y+2,3);
    box("h",x-1,y-2,2,2);box("w",x-2,y);
  }
  function star(x:number,y:number,c="w") {
    box(c,x-2,y,5);box(c,x,y-3,1,7);box(c,x-1,y-1,3,3);box("h",x,y);
  }
  function flower(x:number,y:number) {
    for (const [a,b] of [[0,-4],[4,-1],[-4,-1],[3,4],[-3,4]]) {
      oval("r",x+a,y+b,3);oval("l",x+a,y+b,3,2);oval("w",x+a,y+b-1,2);
      box("h",x+a-1,y+b-2,2);
    }
    oval("c",x,y,2);oval("a",x,y-1,2);box("g",x-1,y-2,2);
  }
  function sprig(x:number,y:number) {
    oval("j",x+4,y-3,4,2);line("q",x+1,y-3,x+7,y-5,2);
    oval("j",x-3,y-4,3,2);line("o",x-6,y-6,x-1,y-4,2);
    box("j",x-1,y-4,2,6);box("q",x-1,y-4,1,5);
  }
  function photo(x:number,y:number) {
    box("i",x,y,18,19);box("s",x+1,y+1,16,17);box("w",x+1,y+1,15,16);
    box("v",x+2,y+2,14,12);box("m",x+2,y+5,14,7);box("l",x+2,y+8,14,4);
    oval("g",x+11,y+6,2);box("e",x+2,y+11,14,3);box("z",x+4,y+10,6,3);
    box("j",x+12,y+9,4,4);box("o",x+13,y+9,2);
  }
  function ribbon(x:number,y:number) {
    for(const left of [true,false]) {
      const a=left?x-7:x+1;
      box("r",a,y-3,6,7);box("p",a+1,y-3,4,5);box("l",a+1,y-3,3);
      box("f",a+1,y-1,4,3);box("r",a+2,y,2);
      line("r",x+(left?-2:0),y+1,x+(left?-6:4),y+6,3);
      line("f",x+(left?-1:1),y+2,x+(left?-5:5),y+6,2);
    }
    oval("d",x,y,2);box("a",x-1,y-2,3,3);box("w",x-1,y-2);
  }

  switch(id) {
    case "pencil":
      line("d",5,21,20,6,6);line("t",5,21,20,6,5);line("g",5,21,20,6,3);
      line("w",5,21,20,6);line("a",6,22,20,8,2);
      line("s",17,8,22,13,2);line("b",18,7,23,12,2);line("x",19,6,24,11);
      line("r",20,5,22,3,6);line("f",20,5,22,3,5);line("l",20,5,22,3,3);
      line("t",5,22,3,26,4);line("w",5,22,3,26,2);line("k",4,26,2,28,2);
      box("u",18,23,10,5);box("s",18,21,10,5);box("w",19,20,8,4);
      oval("p",20,18,1,3);oval("p",25,18,1,3);box("i",20,22);box("i",25,22);box("f",22,23,2);
      break;
    case "cup":
      oval("d",15,26,13,2);oval("s",15,25,13,2);box("w",4,25,22);
      oval("s",24,16,5,6);oval("w",24,15,5,5);oval("d",25,16,3,3);oval("i",25,16,2,2);
      box("d",6,10,17,14);box("s",6,10,16,14);box("l",7,13,14,9);
      box("w",6,11,14,10);box("w",8,20,11,3);box("h",7,13,2,6);
      oval("t",14,10,9,2);oval("w",14,9,9,2);oval("d",14,9,7,1);box("c",12,9,5);
      oval("f",14,16,3,2);box("r",13,18,3,2);box("p",12,16,2,2);
      box("j",12,14,5);box("q",14,13,2,2);box("h",12,15);box("g",15,17);
      line("s",11,6,10,3);line("w",16,6,17,3);box("w",16,2);
      break;
    case "umbrella":
      box("d",15,3,2,24);box("w",15,4,1,22);
      oval("r",16,14,13,8);box("p",4,13,25,3);box("f",5,11,23,4);
      oval("l",16,11,9,5);box("g",15,3,2,3);box("w",10,8,4);
      for (const x of [3,12,21]) {
        oval("r",x+4,16,4,3);oval("l",x+4,15,4,3);oval(x===12?"p":"f",x+4,14,4,3);
        box("w",x+2,16,5);
      }
      line("r",15,6,11,13);line("r",16,6,21,13);box("i",15,19,2,9);box("a",15,20,1,7);
      box("a",10,26,6,2);box("t",11,28,4);box("a",9,24,2,3);box("g",9,24,2);
      box("y",4,22,2,3);box("x",4,21);box("y",24,20,2,4);box("x",24,19);
      break;
    case "jar":
      box("c",10,5,12,6);box("t",10,5,11,4);box("g",11,5,5);box("d",14,7,3);
      oval("b",16,19,10,9);box("b",8,14,17,13);oval("y",16,18,10,8);box("z",8,16,17,10);
      oval("x",15,16,8,5);box("w",9,10,14,2);box("v",8,12,16);box("y",12,26,9);
      for (const [a,b] of [[13,21],[19,22],[16,17],[21,18]]) {
        oval("r",a,b,2);box("p",a-1,b-1,3,3);box("h",a-1,b-1);
      }
      box("h",8,16,2,5);box("h",10,14,2);sprig(16,7);
      break;
    case "ticket":
      box("d",3,8,26,17);box("a",3,7,26,16);box("g",4,8,24,14);box("t",4,9,24,2);box("f",4,19,24,2);
      for(let i=8;i<23;i+=3)box("d",21,i,1,2);
      box("v",23,12,4,6);box("n",24,13,2,2);box("b",7,8,11,11);box("m",8,9,9,5);
      box("b",12,9,1,5);box("w",9,10,2);box("w",14,10,2);
      box("a",8,15,2,2);box("a",15,15,2,2);
      line("i",9,18,7,21);line("i",15,18,17,21);
      box("k",3,13,2,3);box("k",27,13,2,3);
      break;
    case "tape":
      box("i",3,7,26,19);box("u",3,6,26,18);box("p",4,7,24,14);box("w",5,8,22,10);
      box("m",6,9,20,3);box("c",6,12,20,5);box("k",8,12,16,5);box("v",13,13,6,3);
      for(const x of [10,21]){oval("w",x,14,2);box("d",x,13,1,3);box("d",x-1,14,3);}
      box("i",8,21,16,3);box("m",9,21,14,2);box("n",11,21,9);
      box("w",5,22);box("w",26,22);
      break;
    case "lamp":
      box("d",14,4,4,21);box("g",15,6,2,17);box("a",9,24,14,3);box("c",7,26,18,2);
      for(let row=0;row<11;row++){
        const r=6+Math.floor(row/2);
        box("r",16-r,5+row,r*2);box("t",17-r,5+row,r*2-2);
        box("g",19-r,5+row,r*2-6);box("w",14,5+row,4);
      }
      box("r",5,15,22,2);box("g",6,15,20);box("t",22,16,1,5);box("g",21,20,3,2);
      oval("w",16,17,2);box("w",10,24,6);
      break;
    case "parcel":
      box("d",6,12,20,15);box("f",6,12,19,14);box("l",7,14,16,10);
      box("r",4,10,24,6);box("p",4,10,24,4);box("n",5,11,18,2);box("r",14,13,4,13);box("f",15,13,2,12);
      ribbon(16,7);box("w",8,18,3,2);box("w",9,17,1,4);
      break;
    case "blossom":
      line("r",12,16,8,26,4);line("p",13,16,9,25,2);line("r",17,14,19,26,4);line("f",17,14,20,25,2);
      oval("j",22,16,5,3);line("q",19,17,26,13,2);oval("j",9,15,5,3);line("o",5,12,11,16,2);
      flower(15,11);
      break;
    case "fish":
      oval("b",16,18,11,10);oval("y",16,17,11,10);oval("x",16,16,10,8);box("m",8,11,16,3);
      oval("z",16,22,9,5);oval("y",16,19,10,5);box("w",8,7,16,2);box("z",10,9,12);
      oval("r",14,18,4,3);oval("a",14,17,4,3);box("f",14,16,4,3);
      line("f",18,17,22,14,2);line("f",18,18,22,21,2);box("k",12,17);box("g",13,15,3);
      box("h",7,15,2,6);box("h",10,12,2,2);box("w",18,11,2,2);box("w",11,25,9);
      break;
    case "watch":
      oval("a",16,6,5,4);oval("i",16,6,3,2);
      box("g",13,7,7,3);oval("d",16,18,11);oval("a",16,17,11);oval("w",16,16,10);
      oval("c",16,17,9);oval("b",16,17,8);oval("B",16,16,7);
      for(const [x,y] of [[16,10],[9,17],[16,24],[23,17]])box("g",x,y,1,2);
      line("w",16,17,13,13);line("g",16,17,21,14);box("p",15,16,2,2);
      break;
    case "letter":
      box("t",4,12,24,14);box("w",4,12,24,12);line("c",5,22,15,15);line("c",26,22,16,15);
      for(let y=0;y<9;y++)box("g",5+y,11+y,22-2*y);
      box("d",6,8,19,5);box("s",7,6,17,8);box("w",8,5,15,9);
      box("u",10,8,11);box("u",10,10,7);
      line("t",4,12,16,19);line("t",27,12,16,19);
      gem(16,19,"f");box("p",16,19);
      break;
    case "camera":
      box("k",7,9,18,17);box("d",7,7,5,3);box("t",7,7,4);
      box("b",15,5,9,5);box("m",16,5,6,4);box("i",17,6,4,3);box("x",18,6,2);
      box("b",3,10,26,16);box("m",3,10,26,5);box("w",4,10,22,2);
      box("i",3,14,26,10);box("c",4,14,23,9);box("d",5,14,20,9);
      box("m",4,23,24,2);box("h",23,12,4,2);box("f",6,13,2,2);
      oval("k",16,18,8);oval("a",16,17,7);oval("w",16,16,6);oval("b",16,17,6);
      oval("k",16,17,5);oval("e",16,17,4);oval("k",16,17,3);
      box("y",13,14,3,2);box("h",14,14,2,2);box("m",18,19,2);box("h",19,18);
      break;
    case "telescope":
      line("d",15,16,8,27,2);line("d",15,16,22,27,2);line("g",15,16,8,26);
      line("t",15,16,22,26);box("t",15,16,2,11);gem(16,16,"y");
      line("d",4,17,24,6,4);line("g",4,17,24,6);
      line("b",7,13,20,6,7);line("v",7,14,20,7,4);line("m",7,14,20,7,2);
      line("a",6,14,9,20,2);line("w",7,14,8,16);
      line("a",18,6,22,12,2);line("w",19,6,20,8);
      oval("g",24,8,3,5);oval("z",25,8,2,4);box("x",24,5,2,4);star(7,6);
      break;
    case "radio":
      line("s",10,11,22,3);box("l",21,2,3,2);box("a",6,9,4,3);box("a",21,9,4,3);
      box("d",3,11,26,16);box("z",3,10,26,16);box("y",4,10,23,14);box("x",5,10,19);
      oval("e",11,17,6);oval("b",11,17,5);
      for(let i=-3;i<4;i+=2)box("v",7,17+i,9);
      box("k",19,12,7,4);box("g",20,13,5,2);box("f",22,13,1,2);
      oval("d",22,21,3);oval("a",22,20,3);box("w",21,18,2,2);box("d",5,27,3);box("d",23,27,3);
      break;
    case "journal":
      box("i",5,6,22,21);box("c",6,4,20,21);box("d",7,5,18,17);box("t",7,5,2,18);
      box("g",10,6,14);box("g",10,20,14);box("g",10,6,1,14);box("g",23,6,1,14);
      box("w",8,23,18,2);box("r",18,23,4,6);box("f",18,23,2,5);
      oval("g",17,13,4);oval("d",18,12,3);box("w",20,16);box("w",16,11);
      box("r",21,12,6,3);box("a",22,12,2,2);
      break;
    case "seed":
      oval("v",16,17,10,12);oval("b",16,17,9,11);oval("B",16,17,8,10);oval("f",16,20,5);
      oval("a",16,19,4,5);oval("g",15,18,3,4);box("w",14,15,2,4);sprig(16,14);
      box("n",8,13,1,6);box("n",11,9,2);star(23,6);star(6,23,"y");
      break;
    case "chalice":
      for(const x of [7,24]){
        oval("a",x,13,5,5);oval("d",x,13,3,4);oval("i",x,13,3,2);box("w",x-1,8,3);
      }
      box("a",14,19,4,7);box("w",15,21,1,5);gem(16,21,"m");
      box("t",9,26,14,2);box("g",11,25,10,2);box("w",12,25,6);
      oval("a",16,12,10,8);oval("b",16,11,9,8);
      oval("v",16,10,8,6);oval("B",16,10,8,5);oval("m",16,8,7,3);
      oval("w",16,8,4,2);oval("B",16,8,3,1);box("g",6,6,20);
      line("w",10,12,21,8);star(17,10);box("l",20,14);box("l",11,10);
      break;
    case "stamp":
      box("t",5,5,22,23);box("w",5,4,22,23);
      for(let k=7;k<27;k+=4){box("i",k,4,2);box("i",k,26,2);box("i",5,k,1,2);box("i",26,k,1,2);}
      box("b",8,7,16,17);box("v",9,8,14,15);box("B",10,9,12,13);
      oval("p",16,16,5);oval("l",15,15,4);oval("a",14,14,2);line("g",9,19,22,13,2);
      star(20,10);box("x",11,12);box("w",17,21);
      break;
    case "negative":
      box("k",5,7,23,18);box("d",10,10,17,12);box("t",15,11,11,10);box("c",16,12,9,8);
      for(let x=11;x<=27;x+=4){box("w",x,8,2);box("w",x,23,2);}
      oval("g",21,15,2);line("B",14,19,22,16);box("b",15,19,11,2);
      box("d",3,6,11,20);box("a",4,8,9,16);box("g",4,8,3,16);
      box("r",4,13,9,7);box("p",4,13,3,7);box("w",5,10,5);box("i",5,21,6);
      break;
    case "frame":
      box("c",5,4,22,22);box("a",5,4,22,21);box("w",6,4,17);photo(7,5);
      box("c",10,26,3,2);box("c",19,26,3,2);
      oval("r",16,15,4);oval("f",16,14,4,3);box("j",14,11,5);box("q",15,10,2);
      box("h",13,13);box("i",15,14);box("i",18,14);box("d",16,16,2);
      star(24,6);box("g",6,22,2,2);
      break;
    case "casket":
      box("k",4,23,40,17);box("P",5,24,38,15);box("u",7,25,34,12);
      box("B",12,26,24,11);box("v",13,28,22,8);box("b",14,28,20,7);
      box("k",4,20,40,6);box("i",6,21,36,3);box("g",4,24,40);
      box("a",5,25,38);box("d",5,26,38);box("a",5,37,38,2);box("g",10,37,27);
      for(const x of [6,37]){
        box("c",x,25,5,15);box("a",x,26,4,12);box("g",x,28,2,8);
        box("w",x,28,2,2);box("d",x+1,32,2,2);box("g",x,37,5,2);
        box("d",x,40,5,2);box("a",x+1,40,3);box("h",x,24,5);
      }
      box("d",19,25,10,6);box("t",20,24,8,7);box("g",21,25,6,6);
      gem(24,28,"y");box("w",23,27,2,2);box("g",23,32,2,2);box("g",15,29);box("g",32,29);
      box("s",17,33);box("s",30,33);
      break;
    case "lid": {
      for(let i=0;i<14;i++) {
        const inset=[9,6,4,3,2,2,1,1,0,0,0,0,0,0][i];
        box("i",4+inset,10+i,40-2*inset);
        box(i<3?"m":i<7?"v":i<11?"b":"B",5+inset,10+i,38-2*inset);
        for(const x of [6+inset,37-inset]){
          box("c",x,10+i,5);box("a",x,10+i,4);box("g",x,10+i,2);
        }
      }
      box("g",13,10,22);box("w",14,10,8);box("n",16,13,9);
      box("a",4,21,40,2);box("g",6,21,36);box("h",6,21,8);
      for (const x of [7,38]) {box("w",x,15,2,3);box("d",x+1,19,2);}
      oval("c",24,17,5,5);oval("g",24,16,5);oval("P",25,15,4);
      star(27,15);box("w",21,14);box("p",14,18);box("w",32,17);
      break;
    }
  }
}

// A single outline at native pixel size keeps tiny pins legible against every wallpaper.
const cache = new Map<Sprite, HTMLCanvasElement>();
function sprite(id: Sprite, size:number) {
  const cached = cache.get(id);
  if(cached) return cached;
  const art = document.createElement("canvas");
  art.width = art.height = size;
  const ctx = art.getContext("2d")!;
  draw(ctx,id);
  const pixels = ctx.getImageData(0,0,size,size).data;
  ctx.fillStyle = colors.k;
  for(let y=0; y<size; y++) for(let x=0; x<size; x++) {
    const offset = (y*size+x)*4 + 3;
    if(!pixels[offset] && [4,-4,4*size,-4*size].some(n => pixels[offset+n])) ctx.fillRect(x,y,1,1);
  }
  cache.set(id,art);
  return art;
}

export function PocketArt({ id }: { id: Sprite }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = id==="casket" || id==="lid" ? 48 : 32;
  useLayoutEffect(()=>{
    const ctx = ref.current?.getContext("2d");
    if(!ctx) return;
    ctx.clearRect(0,0,size,size);
    ctx.drawImage(sprite(id,size),0,0);
  },[id,size]);
  return <canvas className="pocket-art" data-sprite={id} ref={ref} width={size} height={size} aria-hidden/>;
}
