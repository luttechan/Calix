// Render the sprites once. The application needs only one small PNG and its index.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { begin, finish, crop, blit, png } from "./loom.mjs";
const list = JSON.parse(readFileSync(new URL("rooms.json", import.meta.url)));
export const groups = {...list.build,...list.finish,personal:["clone-original","clone-berry-milk","clone-cocoa-check","clone-pear-blossom","clone-blueberry-stars","gana-original","gana-berry-milk","gana-cocoa-check","gana-pear-blossom","gana-blueberry-stars"]};
const brushes = {};
const pad=52;
export async function render(group, index){
  const id=groups[group][index];if(!id)throw Error("Unknown "+group+" "+index);
  const source={
    desk:"interior", lamp:"interior", screen:"seating", bay:"seating",
    window:"glass", curtain:"glass", ceiling:"trim", column:"trim",
    panel:"floor",platform:"floor", plan:"trusses",
    surface:"fabric", personal:"fabric", paper:"fabric", structure:"trusses"
  }[group];
  if(!brushes[source])brushes[source]=await import("./"+source+".mjs");
  begin(544,424,pad,!['paper','surface','personal'].includes(group));
  const rect=brushes[source][group](index,id),raw=finish(),ink=crop(raw);
  if(ink.count<96)throw Error("Missing ink for "+id);
  const [x,y,width,height] = rect??[ink.x-pad,ink.y-pad,ink.width,ink.height];
  begin(width,height,0,true);
  blit(raw,0,0,1,{x:x+pad,y:y+pad,width,height});
  const src=finish(),b={x:0,y:0,width,height,count:crop().count};
  return {src,b,id,clipped:ink.count-b.count}
}
export function write(name,data){
  const dest=fileURLToPath(new URL("../../src/"+name,import.meta.url));
  if(process.argv.includes("--check")){
    if(!readFileSync(dest).equals(Buffer.from(data)))throw Error("Rebuild "+name)
  } else writeFileSync(dest,data)
}
export async function compile(){
  const items=[],facades=[];
  const {glass}=await import("./glass.mjs");
  write("glazing.json",JSON.stringify(glass,(_,v)=>typeof v==="number"?Number(v.toFixed(3)):v)+"\n");
  for(const group of Object.keys(groups)){

    for(const [i,id] of groups[group].entries()){
      const result=await render(group,i);
      if(["paper","surface","personal"].includes(group)){write("assets/orchard-home-items-fabric-"+id+".png",png(result.src));continue}
      if(result.clipped&&!["window","panel","column","platform","ceiling","plan","structure"].includes(group))throw Error("cut "+id);
      if(group==="structure")facades.push(result);else items.push(result)
    }
  }
  begin(1200,1500,0,true);
  facades.forEach(({src},i)=>blit(src,i%3*400,Math.floor(i/3)*300));
  write("assets/orchard-home-items-frames.png",png());
  write("frameIndex.json",JSON.stringify(facades.map(v=>v.id))+"\n");
  const rects={},width=760;
  let x=2,y=2,h=0;
  for(const {b,id} of items.sort((a,b)=>b.b.height-a.b.height)){
    if(x+b.width+2>width){y+=h+4;h=0;x=2}
    rects[id]=[x,y,b.width,b.height];
    x+=b.width+4;h=Math.max(h,b.height);
  }
  begin(width,y+h+2,0,true);
  items.forEach(({id,src})=>blit(src,...rects[id].slice(0,2)));
  const data=png(); write("assets/orchard-home-items-architecture.png",data);
  write("joinery.json",JSON.stringify(rects,null,2)+"\n");
  console.log(items.length+" fitted parts",finish().width,finish().height,data.length+" bytes");
}
if(process.argv[1]===fileURLToPath(import.meta.url))await compile()
