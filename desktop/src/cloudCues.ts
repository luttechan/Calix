import {rpc} from "./bridge";
import {slotIds, localCue, restoreCues, type LocalFile} from "./practiceAudio";

export type CueList = Record<string,{name:string;count:number}>;
const limit = 384*1024;
const bytesToText = (array:Uint8Array) => {
  let s="";
  for (let i=0;i<array.length;i+=16384) s+=String.fromCharCode(...array.subarray(i,i+16384));
  return btoa(s);
};

export async function stageCues(profile:string) {
  const saved:Record<string,LocalFile>={};
  for (const slot of slotIds) {
    const cue=await localCue(profile,slot);
    if(cue) saved[slot]=cue;
  }
  if (Object.values(saved).reduce((s,c)=>s+c.file.size,0)>48*1024*1024) throw Error("size");
  if (Object.keys(saved).length===0) return {saved,stage:""};
  const start=await rpc<{stage?:string;error?:string}>("cloud.beginAudio");
  if(!start.stage) throw Error(start.error || "local");
  for(const [slot, cue] of Object.entries(saved)) {
    for(let i=0;i*limit<cue.file.size;i++) {
      const piece=await cue.file.slice(i*limit,(i+1)*limit).arrayBuffer();
      const ack=await rpc<{state:string;error?:string}>("cloud.addAudio",{stage:start.stage,slot,index:i,name:cue.name,part:bytesToText(new Uint8Array(piece))});
      if (ack.state!=="accepted") throw Error(ack.error || "local");
    }
  }
  return {saved,stage:start.stage};
}

export async function downloadCues(profile:string,token:string,list:CueList) {
  const files:Record<string,LocalFile>={};
  for (const [slot,{name,count}] of Object.entries(list)) {
    const chunks:BlobPart[]=[];
    for(let index=0;index<count;index++) {
      const reply=await rpc<{part?:string;error?:string}>("cloud.readAudio",{token,slot,index});
      if(!reply.part) throw Error(reply.error || "local");
      const bytes=atob(reply.part);
      const part=new Uint8Array(bytes.length);
      for(let n=0;n<bytes.length;n++)part[n]=bytes.charCodeAt(n);
      chunks.push(part);
    }
    const mime:Record<string,string>={mp3:"mpeg",m4a:"mp4",aac:"aac",ogg:"ogg",wav:"wav"};
    files[slot]={name,file:new Blob(chunks,{type:"audio/"+mime[name.split(".").pop()!.toLowerCase()]})};
  }
  await restoreCues(profile,files);
}
