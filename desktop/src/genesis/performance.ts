import { book, type Line } from "./script";

// Per-speaker beats, in manuscript order. Grouped by four for review.
// 0 neutral   1 startled    2 calling out  3 lowered eyes
// 4 soft      5 tears       6 laughing     7 looking away
const acting: Record<number, Partial<Record<"클로네"|"가나", string>>> = {
  1: { 가나: "2221 1210 3171 311", 클로네: "2123 1043 1301 1211 13" },
  3: { 가나: "2111 7133 173", 클로네: "1221 0740 7116 447" },
  4: { 가나: "2221 2153 3731", 클로네: "2322 3122 1371 3122 170" },
  5: { 가나: "3104 1741 6731 0415 5522 1352 22", 클로네: "422" },
  6: { 클로네: "1132 2176 7113 0213 7277 7144 7741 4734 0551 41" },
  7: { 클로네: "3" },
  9: { 가나: "1111 2212 3742 2", 클로네: "1032 2222 142" },
  10: { 클로네: "1153 5553 3111 4314 3416", 가나: "1155 1311 4117 14" },
  11: { 가나: "4126", 클로네: "0124 2" },
  12: { 가나: "4461 4", 클로네: "4270 3772 6" },
  13: { 클로네: "4717 6464" },
};

const key=(line:Line)=>line.chapter+":"+line.ordinal;
const beats=new Map<string,number>();
for(const [n,row] of Object.entries(acting)){
  for(const [speaker,pattern] of Object.entries(row)){
    const lines=book.chapters[Number(n)].filter(line=>line.speaker===speaker);
    const moods=pattern.replaceAll(" ","");
    // A new line in a draft must never shift the remaining expressions.
    if(moods.length===lines.length) lines.forEach((line,i)=>beats.set(key(line),Number(moods[i])));
  }
}

export function expression(line:Line) {
  if(line.route==="lisette")return line.expression??0;
  if(line.speaker==="가나"||line.speaker==="클로네") return beats.get(key(line))??0;
  if(line.art==="snow" || line.text.includes("울어")) return 5;
  if(line.text.includes("하하")||line.text.includes("……응!")) return 6;
  return 0;
}

export function unscoredLines() {
  return book.chapters.flat().filter(line=>(line.speaker==="가나"||line.speaker==="클로네")&&!beats.has(key(line)));
}
