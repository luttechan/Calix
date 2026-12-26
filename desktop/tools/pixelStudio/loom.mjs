// The Orchard pixel brush. Offline only. Coordinates are whole pixels;
// round *after* offsets for the alternating 2:1 strokes of a foreshortened edge.
import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";

const color = s => (parseInt(s,16)*256+255)>>>0;
const pal = s => s.split(" ").map(color);
export const [ink,black,white,bone,lemon,blush,coal] = pal("362339 201b32 fffef6 fff1c8 ffe774 ffa6ac 211b2d");
export const wood = pal("492838 713744 995242 c8734d e6955c f7bb71 ffdfa3");
export const oak = pal("382438 523043 703d43 945444 b97148 e49954 f3bd7c");
export const brass = pal("612e3e 9a4639 cd6a35 e69442 febf4d ffdf79 fff5b2");
export const linen = pal("62415d 875a73 a87c85 d49f91 efbfa6 ffe2bc fff6dc");
export const snow = pal("504064 6e5a84 9a8fb2 bfb9d7 e2dcee fff7ef fffffd");
export const coalM = pal("241b36 302541 453757 5d4c68 716883 9b98bc bbc7de");
export const fern = pal("233649 285052 257062 449260 79be63 b1e278 e5fa92");
export const jade = pal("203150 245064 28766e 389e82 56ccb0 92edd0 d6ffe2");
export const mint = pal("263658 355579 3a808d 4ba8a7 77d1bc a3f3ce e6ffda");
export const sky = pal("262952 353971 4255a4 437cc5 61b3e1 94dcf5 caf8f6");
export const lake = pal("23274a 313b61 395887 4578a4 609dbd 8acddb bef7ed");
export const iris = pal("3a2049 543271 684593 8967c0 a286e6 c6aff8 ecd6ff");
export const grape = pal("3e1e4d 642961 8e3a78 a74d9d c878bc eeaced ffd4ed");
export const ruby = pal("57213f 88203f c13651 e94557 fe7163 ff9a82 ffc699");
export const pink = pal("522748 893052 b84665 de627d fa8694 ffafae ffe0ca");
export const tea = pal("532541 86323f bc463e e1653b f78d38 ffc257 ffdf91");
export const butter = pal("713545 ac4e37 d77632 f1a138 ffcd4d ffea77 fff9bc");
export const peach = pal("5c2c49 8d4458 b85e63 e78373 f89f81 ffc8a0 ffe8b8");
export const chocolate = pal("3b2238 572b38 773636 9f4634 c36948 e69263 ffb079");
export const silver = pal("222642 354161 4b5e7c 7286a8 9caecf c8e6ee eafffa");
export const shades = {wood,oak,brass,linen,snow,coalM,fern,jade,mint,sky,lake,iris,grape,ruby,pink,tea,butter,peach,chocolate,silver};
const {floor,ceil,round,abs,min,max,sqrt,cos,sin,PI}=Math;
let x0=0,y0=0,step=1,n=0,h=0,grid,ox=0,oy=0,sy=1,guard=false;
export function begin(width=80,height=80,pad=8,strict=false) {
  n=width; h=height;
  x0=y0=pad;
  ox=oy=0; step=sy=1; guard=strict;
  grid=new Uint32Array(n*h);
}
export function finish(){return {width:n,height:h,grid}}
export function p(x,y,c) {
  if(c==null || !Number.isFinite(x+y+c)) throw Error("Bad pixel "+[x,y,c]);
  const i=x0+round(ox+x*step),j=y0+round(oy+y*sy);
  if(i>=0&&i<n&&j>=0&&j<h) grid[j*n+i]=c;
  else if(guard) throw Error("Out of bounds "+[x,y,i,j,n,h]);
}
export function pts(c,...a){for(let i=0;i<a.length;i+=2)p(a[i],a[i+1],c)}
export function at(x,y,fn,flip=false,up=false){
  const a=ox,b=oy,s=step,v=sy;
  ox+=x*s; oy+=y*v; if(flip)step=-s;if(up)sy=-v;
  fn();ox=a;oy=b;step=s;sy=v;
}
export function pair(cx,fn){fn(0); at(2*cx,0,()=>fn(1),true)}
export function bar(x,y,w,c,height=1){
  w=round(w);height=round(height);
  for(let j=0;j<height;j++)for(let i=0;i<w;i++)p(x+i,y+j,c)
}
export function l(c,...a) {
  for(let i=0;i<a.length-2;i+=2){
    const x=a[i],y=a[i+1],dx=a[i+2]-x,dy=a[i+3]-y,N=ceil(max(abs(dx),abs(dy),1));
    for(let j=0;j<=N;j++)p(x+j*dx/N,y+j*dy/N,c);
  }
}
export function poly(c,...a){
  const ys=a.filter((_,i)=>i%2);
  for(let y=ceil(min(...ys));y<=max(...ys);y++){
    const t=[];
    for(let i=0;i<a.length;i+=2){
      const x=a[i],v=a[i+1],b=a[(i+2)%a.length],d=a[(i+3)%a.length];
      if((y<v)!=(y<d))t.push(x+(b-x)*(y-v)/(d-v));
    }
    t.sort((a,b)=>a-b);
    for(let i=0;i<t.length;i+=2)bar(ceil(t[i]),y,ceil(t[i+1])-ceil(t[i]),c);
  }
  l(c,...a,a[0],a[1]);
}
export function oval(x,y,rx,ry,c){
  if(rx<0||ry<0)return;
  for(let j=-floor(ry);j<=ry;j++){
    const r=floor((rx+.36)*sqrt(max(0,1-j*j/(ry+.36)**2)));
    bar(x-r,y+j,2*r+1,c);
  }
}
export function arc(x,y,rx,ry,c,t0=0,t1=1,thick=1){
  // start at 3 o'clock. positive clockwise.
  const m=ceil((rx+ry)*6*abs(t1-t0))+1;
  for(let k=0;k<thick;k++)for(let j=0;j<=m;j++){
    const t=2*PI*(t0+(t1-t0)*j/m);
    p(x+cos(t)*(rx-k),y+sin(t)*(ry-k),c);
  }
}
export function ovalDots(x,y,rx,ry,num,fn,t0=0,t1=1){
  for(let j=0;j<num;j++){let t=2*PI*(t0+j*(t1-t0)/num);fn(round(x+rx*cos(t)),round(y+ry*sin(t)),j,t)}
}
export function box(x,y,w,h,c,r=1) {
  r=min(floor(w/2),floor(h/2),r);
  bar(x,y+r,w,c,h-2*r);
  for(let i=0;i<r;i++){const d=ceil((r-i)*.9);bar(x+d,y+i,w-2*d,c);bar(x+d,y+h-1-i,w-2*d,c)}
}
export function stamp(x,y,rows,keys){
  rows.split("/").forEach((row,j)=>[...row].forEach((k,i)=>{if(k!==".")p(x+i,y+j,keys[k])}))
}
export function star(x,y,r,m=brass,tips=5,offset=-.25,k=.53){
  const a=[];for(let i=0;i<tips*2;i++){
    const t=PI*(i/tips+offset*2);
    a.push(round(x+r*(i%2?k:1)*cos(t)),round(y+r*(i%2?k:1)*sin(t)))
  }
  poly(typeof m==="number"?m:m[4],...a);
}
export function edge(c=ink){
  const src=grid.slice();
  for(let i=0;i<src.length;i++){
    if(!src[i]&&(i%n&&src[i-1]||i%n<n-1&&src[i+1]||src[i+n]||src[i-n]))grid[i]=c;
  }
}
export function layer(fn,c=ink){
  const saved=grid;grid=new Uint32Array(n*h);fn();if(c)edge(c);
  for(let i=0;i<grid.length;i++)if(grid[i])saved[i]=grid[i];grid=saved;
}
export function mask(body,paint){
  const saved=grid;grid=new Uint32Array(n*h);body();const cut=grid;grid=cut.slice();paint();
  for(let i=0;i<grid.length;i++)if(cut[i])saved[i]=grid[i];grid=saved;
}
export function crop(data=finish()){
  let {width:w,height:h,grid:d}=data,x0=w,y0=h,x1=-1,y1=-1,count=0;
  for(let i=0;i<d.length;i++)if(d[i]){
    const x=i%w,y=floor(i/w);x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y);count++;
  }
  return {x:x0,y:y0,width:x1+1-x0,height:y1+1-y0,count};
}
export function blit(src,x,y,z=1,rect={x:0,y:0,width:src.width,height:src.height}){
  for(let j=0;j<rect.height;j++)for(let i=0;i<rect.width;i++){
    const c=src.grid[(j+rect.y)*src.width+rect.x+i];
    if(c)bar(x+i*z,y+j*z,z,c,z)
  }
}
function word(k){const b=Buffer.alloc(4);b.writeUInt32BE(k);return b}
function chunk(id,bytes){
  const data=Buffer.concat([Buffer.from(id),bytes]);
  return Buffer.concat([word(bytes.length),data,word(crc32(data))]);
}
export function png(src=finish()){
  const {width:w,height:h,grid}=src;
  const rows=Buffer.alloc(h*(w*4+1));
  for (let y=0;y<h;y++)for(let x=0;x<w;x++)rows.writeUInt32BE(grid[y*w+x],y*(w*4+1)+1+x*4);
  const header=Buffer.concat([word(w),word(h),Buffer.from([8,6,0,0,0])]);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),chunk("IDAT",deflateSync(rows,{level:9})),chunk("IEND",Buffer.alloc(0))]);
}
export function save(path,src=finish()){writeFileSync(path,png(src))}
