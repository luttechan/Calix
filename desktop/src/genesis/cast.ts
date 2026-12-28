import type { Line } from "./script";
import { gateScripts, book } from "./script";
import { lisetteScripts } from "./lisette";

export function scriptForCast(stage:number, original:boolean, after?:"home"|"goodnight"):Line[]{
  if(!original)return lisetteScripts[stage];
  return after ? book.chapters[after==="home"?12:13] : gateScripts[stage];
}

// Interpolate only text in the selected playthrough, never the authored file.
export function readAs(lines:Line[], name:string){
  return lines.map(line=>line.text.includes("{PLAYER_NAME}") ?
    {...line,text:line.text.replaceAll("{PLAYER_NAME}",()=>name||"나")} : line);
}

export function resumeIndex(lines:Line[], mark?:{chapter:number;line:number}|null){
  if(!mark)return -1;
  const next=lines.findIndex(l=>l.chapter===mark.chapter && l.ordinal>=mark.line);
  if(next!==-1)return next;
  // Older revisions may have a longer chapter.
  for(let i=lines.length-1;i>=0;i--){
    if(lines[i].chapter===mark.chapter)return i;
  }
  return -1;
}
