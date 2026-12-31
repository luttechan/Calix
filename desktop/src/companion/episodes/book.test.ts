import { describe, expect, it } from "vitest";
import { advance, compile, episodes, loadEpisode, pathFor, previous, readBookmark, routes, type Route } from "./book";
import { effect, prompt, scene } from "./scenes";
import clone from "./clone.ko.md?raw";
import gana from "./gana.ko.md?raw";

const sources = { clone, gana };
const all = (id:Route,unlocked=true) => compile(id,sources[id],unlocked);

describe("Companion episode publication",()=>{
  it("opens only EP.01 and checks the Gana grant on entry", async()=>{
    expect(episodes.map(e=>e.label)).toEqual(Array.from({length:20},(_,n)=>"EP."+String(n+1).padStart(2,"0")));
    expect(episodes.filter(e=>e.published)).toEqual([episodes[0]]);
    expect(routes(false)).toEqual(["clone"]);
    expect(routes(true)).toEqual(["clone","gana"]);
    await expect(loadEpisode("gana",1,false)).rejects.toThrow();
    await expect(loadEpisode("gana",1,true)).resolves.toMatchObject({questions:7});
    await expect(loadEpisode("clone",1,false)).resolves.toMatchObject({questions:8});
    for (const id of routes(true)) for (let n=2;n<=20;n++)
      await expect(loadEpisode(id,n,true)).rejects.toThrow();
    await expect(loadEpisode("clone",0,true)).rejects.toThrow();
  });

  it("never reveals Gana in any of the two-passenger branches",()=>{
    expect(JSON.stringify(all("clone",false))).not.toMatch(/가나|세 명의 여자|두 명 더/);
    expect(JSON.stringify(all("clone"))).toContain("가나랑 리제");
    expect(()=>all("gana",false)).toThrow();
    const mark=readBookmark(all("clone",false),JSON.stringify({picks:[0,1],line:306}));
    expect(mark).toMatchObject({picks:[0,1],line:298});
  });
});

for(const id of routes(true))describe(id+" EP.01",()=>{
  const book=all(id);
  const complete=book.blocks.flatMap(row=>"prompt" in row?[row.prompt,...row.paths.flat()]:[row]);
  const paths=3**book.questions;
  it("preserves every quote and speaker exactly once in order",()=>{
    const voices=complete.filter(row=>row.kind==="voice");
    const script=sources[id].split(/\r?\n/).filter(line=>line.startsWith("「"));
    expect(voices.map(row=>"「"+row.text+"」")).toEqual(script);
    expect(voices).toHaveLength(id==="clone"?668:381);
    expect(voices.every(row=>!!row.speaker)).toBe(true);
    expect(complete.every((row,i)=>row.line>(complete[i-1]?.line||0))).toBe(true);
    for(const row of complete){
      if(row.kind!=="choice" && (!row.text || row.text.includes("공통 진행.")))throw Error("Cue "+row.line);
    }
  });
  it("resolves all "+paths+" sets of choices without crossing into a sibling branch",()=>{
    const questions=book.blocks.filter(row=>"prompt" in row);
    expect(questions).toHaveLength(id==="clone"?8:7);
    const visited=new Set<number>();
    for(let n=0;n<paths;n++){
      const picks=questions.map((_,i)=>Math.floor(n/3**i)%3);
      const path=pathFor(book,picks);
      let index=0;
      for(const row of book.blocks){
        if("prompt" in row){
          if(path[index++]!==row.prompt)throw Error("Prompt "+row.prompt.line);
          for(const beat of row.paths[picks[row.prompt.question!]]){
            if(path[index++]!==beat)throw Error("Branch "+beat.line);
            visited.add(beat.line);
          }
        } else if(path[index++]!==row)throw Error("Missing join "+row.line);
      }
      if(index!==path.length || path[index-1].kind!=="end")throw Error("Ending "+n);
    }
    expect(visited.size).toBe(questions.flatMap(q=>q.paths.flat()).length);
  });
  it("saves and resumes at every prompt, reply and common line",()=>{
    for(const answer of [0,1,2]){
      let mark=readBookmark(book,null);
      let path=pathFor(book,mark.picks);
      for(let i=0;i<complete.length;i++) {
        const current=path[i];
        if(mark.line!==current.line)throw Error("Position "+mark.line);
        const restored=readBookmark(book,JSON.stringify(mark));
        if(JSON.stringify(restored)!==JSON.stringify(mark))throw Error("Resume "+mark.line);
        if(current.kind==="end")break;
        if(current.kind==="choice"){
          expect(advance(book,path,mark)).toBe(mark);
          expect(advance(book,path,mark,3)).toBe(mark);
          const reply=advance(book,path,mark,answer);
          path=pathFor(book,reply.picks);
          expect(previous(path,reply)).toEqual(mark);
          mark=reply;
        } else mark=advance(book,path,mark);
      }
      expect(mark).toEqual({line:book.last,picks:Array(book.questions).fill(answer),read:true});
      expect(advance(book,path,mark)).toBe(mark);
      const firstChoice=path.find(row=>row.kind==="choice")!;
      expect(previous(path,mark,firstChoice.line)).toEqual({line:firstChoice.line,picks:[],read:true});
    }
  });
  it("repairs corrupt or out-of-path bookmarks without skipping an unanswered choice",()=>{
    for(const value of [null,"{","[]","no",JSON.stringify({line:"400",picks:[true],read:1})])
      expect(readBookmark(book,value)).toEqual({line:7,picks:[],read:false});
    const first=pathFor(book,[]).at(-1)!;
    expect(readBookmark(book,JSON.stringify({line:10000,picks:[-3,1]}))).toEqual({line:first.line,picks:[],read:false});
  });
});

it("places interactive beats, the cut to black, and only the three actual ringing alarms",()=>{
  expect(scene("gana",1117).art).toBe("black");
  expect(scene("gana",1121).time).toBe("");
  expect(scene("gana",1123)).toMatchObject({time:"06:30",date:"4월 2일"});
  expect(scene("clone",738).art).toBe("c-gasp");
  expect(scene("clone",746).art).not.toBe("c-gasp");
  expect(scene("gana",856).art).toBe("g-hush");
  expect(scene("gana",866).art).not.toBe("g-hush");
  for(const n of [1127,1135,1195]) {
    expect(prompt("gana",n)).toBe(true);
    expect(effect("gana",n)).toEqual(["alarm",.42]);
    expect(effect("gana",n+2)).toBe("muted");
  }
  expect(effect("gana",1143)).toBeUndefined();
  for(const n of [27,53,227,446,1994,2434,2442,2804,2852])expect(prompt("clone",n)).toBe(true);
});
