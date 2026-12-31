import type { Resident } from "../companion/policy";
import type { Shot } from "./credits";

// Cue numbers are stable manuscript line IDs, not indexes into a filtered branch.
// Looking up the most recent cue also supports returning to a line or changing an answer.
type Cue = readonly [from:number, image:string, cell?:number];
const takes: Record<Resident, readonly Cue[]> = {
  clone: [
    [5,"greeting",0],[55,"greeting",1],[67,"greeting",2],[103,"greeting",3],
    [117,"remember",1],[153,"remember",0],[167,"remember",1],
    [193,"remember",2],[211,"window",0],[255,"window",1],[279,"remember",2],
    [305,"window",0],[325,"window",2],[341,"window",1],[377,"window",3],
    [415,"remember",3],[431,"gift",0],
    [449,"farewell"],[463,"gift",1],[477,"gift",0],[483,"farewell"],
    [491,"gift",0],[527,"gift",1],[539,"window",1],[551,"gift",0],
    [561,"gift",1],[587,"window",3],[591,"gift",2],[593,"key"],
    [641,"gift",0],[649,"remember",1],[657,"window",3],[681,"gift",1],
    [695,"window",1],[707,"gift",0],[723,"gift",3],[735,"farewell"],
    [753,"gift",0],[763,"gift",3],[805,"black"],
    [813,"alone",0],[815,"alone",1],[819,"alone",0],[829,"alone",2],[853,"alone",3],
  ],
  gana: [
    [5,"ceremony",0],[71,"ceremony",1],[139,"ceremony",2],[181,"ceremony",3],
    [191,"ceremony",2],[243,"study",1],[305,"study",0],[309,"study",2],
    [335,"reflect",0],[379,"study",1],[413,"reflect",1],[445,"study",2],
    [493,"study",3],[525,"reflect",2],[543,"game",0],[559,"study",3],
    [609,"reflect",2],[639,"game",0],[665,"reflect",3],[687,"study",0],
    [693,"game",1],[727,"study",1],[757,"reflect",0],[815,"game",3],
    [871,"game",2],[917,"reflect",0],[955,"study",2],[969,"midnight",0],
    [977,"game",3],[1021,"midnight",0],[1039,"reflect",3],[1073,"midnight",0],
    [1103,"midnight",1],[1145,"midnight",2],[1229,"key"],[1263,"midnight",3],
    [1285,"parting"],[1293,"black"],[1311,"spare",2],[1327,"spare",3],
  ],
  lisette: [
    [7,"signal",0],[45,"signal",1],[77,"signal",2],[91,"hello",0],
    [121,"hello",1],[145,"hello",2],[165,"hello",1],[205,"hello",3],
    [231,"signal",0],[251,"signal",1],[261,"signal",3],
    [267,"dress",0],[285,"dress",1],[303,"dress",2],[347,"dress",0],
    [353,"dress",3],[377,"night",0],[417,"night",1],[451,"night",2],
    [489,"night",1],[521,"night",3],[535,"eve",0],[575,"eve",1],
    [613,"eve",0],[649,"eve",1],[665,"eve",2],[687,"eve",3],
    [707,"morning",0],[723,"morning",1],[743,"morning",2],
    [799,"morning",3],[811,"gate"],[841,"camera",0],[859,"camera",1],
    [891,"camera",2],[903,"camera",3],[909,"tart",0],[923,"tart",1],
    [965,"tart",2],[1001,"tart",3],[1035,"tart",2],[1059,"tart",1],
    [1073,"train",0],[1121,"train",1],[1153,"train",2],[1175,"train",3],
    [1253,"platform",0],[1263,"platform",1],[1297,"platform",0],
    [1307,"platform",1],[1353,"platform",2],[1383,"platform",3],[1411,"tear"],
    [1435,"arms",0],[1447,"arms",1],[1465,"arms",2],[1467,"hello",0],
    [1471,"hello",1],[1475,"eve",3],[1479,"rehearsal",0],
    [1495,"rehearsal",1],[1501,"rehearsal",2],[1537,"rehearsal",3],
    [1549,"arms",2],[1575,"arms",3],[1577,"call",0],[1599,"call",1],
    [1635,"call",0],[1665,"call",2],[1681,"nightcall"],[1733,"call",3],
    [1789,"nightcall"],[1859,"video",0],[1891,"video",1],
    [1907,"video",2],[1925,"future",0],[1941,"future",2],[1957,"video",3],
    [1973,"future",1],[1991,"future",3],[1997,"recording",2],
    [2005,"recording",0],[2033,"recording",1],[2047,"recording",2],
    [2053,"recording",3],[2067,"black"],[2069,"terminal",0],
    [2075,"terminal",1],[2079,"terminal",2],[2107,"terminal",3],[2119,"black"],
  ],
};
function picture(cast:Resident,[,name,cell]:Cue): Shot | undefined {
  if(name==="black")return;
  return {sheet:name==="spare"?"pov-spare":"pov-"+cast+"-"+name,cell:cell??0,size:cell===undefined?1:2};
}

export function shotForLine(cast:Resident,line:number) {
  const track=takes[cast];
  let at=track.length-1;
  while(at>0 && track[at][0]>line)at--;
  const current=picture(cast,track[at]);
  // Only one asset ahead. Reuse the browser's decoded atlas while an expression changes.
  let next:Shot|undefined;
  for(let n=at+1;n<track.length;n++){
    next=picture(cast,track[n]);
    if(next?.sheet!==current?.sheet)break;
    next=undefined;
  }
  return {current,next};
}

export function sceneMood(cast:Resident,line:number) {
  if(cast==="clone")return line>809?"after":line>=723?"departure":"orbit";
  if(cast==="gana")return line>1309?"after":line<139?"morning":line<243?"day":"night";
  if(line>=1859 && line<2067)return "record";
  if(line>=1467 && line<1549)return "recall";
  if(line>=1073 && line<1577)return "sunset";
  if(line>=707 && line<1073)return "day";
  return "radio";
}
