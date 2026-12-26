// node desktop/tools/pixelStudio/compile.mjs [--check]
// The registry fixes the order for the art book, never the order in the save.
import {readFileSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {begin,finish,crop,blit,bar,png,edge} from "./loom.mjs";
export const registry=JSON.parse(readFileSync(new URL("registry.json", import.meta.url)));
import {trim} from "./trims.mjs";
const tiles=[];
for(const file of ["hearth","rewards","wayfarer","furniture","atelier","specials","stories"]){
  const path=new URL(file+".mjs",import.meta.url);
  const {paint}=await import(path);
  tiles.push(paint);
}
export function draw(index){
  const [id]=registry[index];begin(96,96,16,true);
  for(const paint of tiles) {
    if(paint(index,id)){
      trim(index);
      const src=finish(),b=crop(src);
      return {src,b,id,index};
    }
  }
  throw Error("Missing drawing "+id);
}
const size=80,cols=12,rows=12,unit=cols*rows;
export function bake(){
  const atlas=[],indices={},bounds=[],errors=[],duplicates=new Map(),shapes=new Map();
  function write(name,data){
    const dest=fileURLToPath(new URL("../../src/"+name,import.meta.url));
    if(process.argv.includes("--check")){
      if(!readFileSync(dest).equals(Buffer.from(data)))throw Error("Rebuild "+name)
    } else writeFileSync(dest,data)
  }
  for(let i=0;i<registry.length;i++){
    try{
      const {src,b,id}=draw(i);
      if(b.count<124||b.width+2>size||b.height+2>size)throw Error("Check ink bounds "+JSON.stringify(b));
      if(Object.hasOwn(indices,id))throw Error("Duplicate id "+id);
      indices[id]=i;
      bounds.push([b.width,b.height]);
      const next=Math.floor(i/unit);
      if(!atlas[next]){begin(cols*size,rows*size,0);atlas[next]=finish()}
      begin(size,size,0);
      blit(src,Math.floor((size-b.width)/2),Math.floor((size-b.height)/2),1,b);
      const cell=finish(),hash=bytes=>createHash("sha256").update(bytes).digest("hex");
      const sig=hash(cell.grid);
      if(duplicates.has(sig))throw Error("Identical to "+duplicates.get(sig))
      duplicates.set(sig,id);
      const outline=hash(Uint8Array.from(cell.grid,v=>v?1:0));
      shapes.set(outline,(shapes.get(outline)||[]).concat(i));
      const sheet=atlas[next],x=i%cols*size,y=Math.floor((i%unit)/cols)*size;
      for(let j=0;j<size;j++)sheet.grid.set(cell.grid.subarray(j*size,j*size+size),(y+j)*sheet.width+x);
    }catch(e){errors.push({i,id:registry[i][0],message:String(e)})}
  }
  if(errors.length){console.error("Failed",errors.length,JSON.stringify(errors.slice(0,18)));process.exitCode=1;return}
  for(const [i,page] of atlas.entries()){
    const data=png(page);write("assets/orchard-home-items-volume-"+i+".png",data);
    console.log("Sheet",i,Math.ceil(data.length/1024),"KiB");
  }
  write("pixelIndex.json",JSON.stringify({size,cols,rows,indices,bounds})+"\n");
  const shared=[...shapes.values()].filter(x=>x.length>1);
  if(shared.length)process.exitCode=1;
  console.log("Distinct sprites",duplicates.size,"Unique outlines",shapes.size,"Shared silhouettes",JSON.stringify(shared))
}
if(process.argv[1]===fileURLToPath(import.meta.url))bake();
