import type { Line } from "./script";
import type { Plate, StoryDirection } from "./stageDirections";

// Includes group illustrations and both player variants of the same scene.
const alternatePlates:Partial<Record<Plate,Plate>>={
  bridge:"lip", outage:"black", recover:"call", confession:"engine", tear:"engine",
  meet:"engine", smile:"rupture", wake:"white", hug:"daybreak", field:"daybreak",
  wind:"daybreak", together:"city", running:"morning",
};
export const includesGana=(plate:Plate)=>alternatePlates[plate]!==undefined;
const soloPlate=(plate:Plate)=>alternatePlates[plate]??plate;
function soloCue(cue:StoryDirection):StoryDirection {
  const setting=cue.setting;
  if(!setting?.art || !includesGana(setting.art))return cue;
  return {...cue,setting:{...setting,art:soloPlate(setting.art)}};
}

// Omit responses to the absent speaker. The recruit's eventual script has
// its own entry point below. IDs refer to the uncut manuscript, never a filtered index.
const cuts:Record<number,readonly number[]>={
  1:[2,7,9,11,13,15,17,19,27,29,31],
  3:[1,3,10,16,19],
  4:[4,6,31,33,35,37,39],
  9:[6,8,10,12,14,20,22,24],
  10:[18,21,35,36,54,56,60,67],
  11:[1,3],
  12:[3],
};

// Retain the original speakers. Only trim names and adjust agreement.
const edits:Record<string,readonly [string,string]>={
  "1:46":["클로네. 가나.","클로네."],
  "1:49":["두 사람 다, ",""],
  "2:14":["클로네랑 가나는?","클로네는?"],
  "2:17":["둘이서 ",""],
  "3:24":["왜 나한테 그 배를 태우고, 왜 그 두 사람까지","왜 날 그 배에 태우고, 왜 클로네까지"],
  "3:41":["저 애들이랑","클로네랑"],
  "3:52":["저 애들이랑","클로네랑"],
  "4:9":["두 사람은 ",""],
  "6:2":["대단들 하네","대단하네"],
  "6:5":["걔들","걔"],
  "6:18":["너희는","너는"],
  "6:19":["우리야","나야"],
  "7:4":["저 애들이랑","클로네랑"],
  "8:2":["저 애들","클로네가"],
  "8:26":[", 가나가 내 앞에서 엉엉 울던 날도……","……"],
  "9:18":["우리끼리","나 혼자"],
  "10:22":["두 사람이","클로네가"],
  "11:6":["두 사람이","클로네가"],
};

function soloLine(line:Line):Line|undefined {
  const {chapter,ordinal,speaker}=line;
  if(speaker==="가나" || cuts[chapter]?.includes(ordinal))return;
  // Chapter 5 is a two-way exchange with Gana. Keep Cloné's sighting and the
  // ignition cut, so slot 4 and its transition into chapter 6 are still intact.
  if(chapter===5 && ordinal!==40 && ordinal!==43)return;
  const id=chapter+":"+ordinal;
  const edit=edits[id];
  const text=edit ? line.text.replace(...edit) : line.text;
  if(/가나|예린|\bGana\b/i.test(text))return;
  const cue=line.cue.map(soloCue);
  let art=soloPlate(line.art);
  switch(id){
    case "1:4": cue.push({fx:["metal","alarm"]});break;
    case "3:13":cue.push({fx:["metal"]});break;
    case "4:17":cue.push({fx:["gun"],motion:"quake"});break;
    case "5:40":cue.push({fx:["shock"],motion:"hit"});break;
    case "5:43":art="engine";cue.push({fx:["boost"]});break;
    case "9:1":cue.push({fx:["crack","metal"],motion:"quake"});break;
    case "9:16":art="call";cue.push({fx:["alarm"]});break;
    case "9:27":cue.push({fx:["boost"]});break;
    case "10:41":cue.push({motion:"match"});break;
    case "11:5":cue.push({fx:["chicks","steps"]});break;
  }
  return {...line,art,text,cue};
}

export function scriptForCast(lines:Line[], unlocked:boolean):Line[] {
  if(unlocked)return lines;
  return lines.map(soloLine).filter((line):line is Line=>!!line);
}

export function resumeIndex(lines:Line[], mark?:{chapter:number;line:number}|null){
  if(!mark)return -1;
  const next=lines.findIndex(l=>l.chapter===mark.chapter && l.ordinal>=mark.line);
  if(next!==-1)return next;
  // A cut at the end of a chapter resumes on its final visible beat.
  for(let i=lines.length-1;i>=0;i--){
    if(lines[i].chapter===mark.chapter)return i;
  }
  return -1;
}
