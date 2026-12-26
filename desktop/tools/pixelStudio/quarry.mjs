// These IDs are stable across languages. Keep the recipes, drops and ownership in the engine.
import {readFileSync} from "node:fs";
import {begin,finish,crop,blit,png,layer} from "./loom.mjs";
import {write} from "./building.mjs";
const places = JSON.parse(readFileSync(new URL("minerals.json",import.meta.url)));
const draft=process.argv.find(v=>v.startsWith("--preview="))?.slice(10);
const groups = draft ? [draft] : ["grove","solar","lunar","umbra","zenith","remnant"];
const brushes={};
for(const theme of groups){
  const artists=(await import("./"+theme+".mjs")).default;
  for(const [key,set] of Object.entries(artists)){
    if(brushes[key]||places[key]?.length!==set.length)throw Error("Unexpected row "+key);
    brushes[key]=set;
  }
}
const cols=draft?6:16,size=48,icons={},items=[],shapes=new Map(),warnings=[];
for(const [site,parts] of Object.entries(places)){
  if(!brushes[site]&&draft)continue;
  parts.forEach((label,i)=>{
    const key=site+"/"+i,draw=brushes[site]?.[i];
    if(!draw)throw Error("Missing "+label+" "+key);
    begin(96,96,24,true);
    try{layer(draw)}catch(e){throw Error(key+" "+label+" "+e.message,{cause:e})}
    const b=crop(),src=finish();
    if(b.count<146||b.width>size-2||b.height>size-2)warnings.push([key,label,b.width,b.height,b.count]);
    begin(size,size,0,!draft);
    blit(src,Math.floor((size-b.width)/2),Math.floor((size-b.height)/2),1,b);
    const item=finish();
    const shape=Buffer.from(item.grid.map(c=>Number(!!c))).toString('base64');
    if(shapes.has(shape))warnings.push(["twin",key,shapes.get(shape)]);
    shapes.set(shape,key);
    icons[key]=items.length;
    items.push(item);
  });
}
const rows=Math.ceil(items.length/cols);
begin(size*cols,size*rows,0,true);
items.forEach((picture,i)=>blit(picture,i%cols*size,Math.floor(i/cols)*size));
const image=png();
console.log(items.length+" materials",image.length+" bytes",warnings);
if(draft){
  const {writeFileSync}=await import("node:fs");
  const {join}=await import("node:path");
  writeFileSync(join(process.env.QA,draft+"-proof.png"),image)
}else{
  if(warnings.length)throw Error("Check mineral sizes.");
  write("assets/orchard-home-items-minerals.png",image);
  write("mineralIndex.json",JSON.stringify({cols,rows,icons},null,2)+"\n")
}
