import { describe, it, expect } from "vitest";
import { dramaFor, initialHead, step, restore, sequence } from "./script";
import { chapters, photoTimes, schedule, shot, photoCues, exposure, STAFF_SPEED, STAFF_START, FINISH, SCORE_END_MS, LAST, type Album } from "./credits";
import creditLicenses from "./creditLicenses.json";
import { imageUrl } from "./Artwork";
import { soundAt } from "./foley";
import { shotForLine } from "./storyboard";
import type { GraduationSnapshot } from "../types";

const matrix = [["clone",11],["gana",16],["lisette",12]] as const;

describe("the three graduation manuscripts",()=>{
  for (const [cast,count] of matrix) {
    const d=dramaFor(cast);
    it(cast+" covers every branch without leaking other replies",()=>{
      expect(d.questions).toBe(count);
      const visited = new Set<number>();
      for (let reply=0; reply<3; reply++) {
        const script = sequence(d,Array.from({length:count},()=>reply));
        let state = initialHead(script[0].line);
        for (const beat of script) {
          expect(state.line).toBe(beat.line);
          visited.add(state.line);
          expect(restore(d,state)).toEqual(state);
          if (beat.type === "choice") {
            expect(beat.options).toHaveLength(3);
            expect(step(state,d.beats,1)).toEqual(state);
          }
          const advanced = step(state,d.beats,1,reply);
          if (beat.type !== "end") {
            expect(advanced.line).toBeGreaterThan(state.line);
            expect(step(advanced,d.beats,-1).line).toBe(beat.line);
          }
          state=advanced;
        }
        expect(state.answers.length).toBe(count);
      }
      expect(visited.size).toBe(d.beats.length);
      expect(d.beats.at(-1)?.type).toBe("end");
      expect(d.beats.find(b=>b.line===d.roll)?.type).toBe("roll");
      expect(d.beats.filter(b=>b.type==="line").every(b=>Boolean(b.speaker) && !/\*\*|「$/.test(b.text))).toBe(true);
    });

    it(cast+" handles stale saves and rewinding after manually opening credits",()=>{
      const first=initialHead(d.beats[0].line);
      const roll=initialHead(d.roll);
      expect(restore(d,{...roll,elapsed:1e10}).elapsed).toBe(184000);
      for(const elapsed of [176900,177000,183999,184000])
        expect(restore(d,{...roll,elapsed}).elapsed).toBe(elapsed);
      expect(restore(d,{...roll,answers:[3]})).toEqual(first);
      expect(restore(d,initialHead(99999))).toEqual(first);
      const prev = step(roll,d.beats,-1);
      expect(prev.line === first.line || step(prev,d.beats,-1).line===first.line).toBe(true);
      expect(restore(d,prev)).toEqual(prev);
    });
    for(const gap of [true,false]) it(cast+" POV prints, gap="+gap,()=>{
      {
        const unique = new Set<string>();
        for(let i=0;i<48;i++) {
          const {sheet,size,cell}=shot(i,cast,gap);
          expect(sheet).toMatch(/^pov-/);
          expect(imageUrl(sheet),"Missing "+sheet).toBeTruthy();
          expect(cell).toBeGreaterThanOrEqual(0);
          expect(cell).toBeLessThan(size*size);
          unique.add(sheet+"-"+cell);
        }
        expect(unique.size).toBe(48);
      }
    });
  }
  it("includes only approved POV art in every cue, archive and roll",()=>{
    const used = new Set<string>();
    const grids = new Map<string,number>();
    for (const [cast] of matrix){
      for(const beat of dramaFor(cast).beats) {
        const {current,next}=shotForLine(cast,beat.line);
        for (const frame of [current,next]) {
          if(!frame)continue;
          expect(frame.sheet).toMatch(new RegExp("^pov-("+cast+"-|spare)"));
          expect(frame.cell).toBeGreaterThanOrEqual(0);
          expect(frame.cell).toBeLessThan(frame.size*frame.size);
          expect(imageUrl(frame.sheet),frame.sheet).toBeTruthy();
          if(frame===current && !["review","roll","archive","end"].includes(beat.type)) {
            used.add(frame.sheet+"."+frame.cell);
            grids.set(frame.sheet,frame.size);
          }
        }
        if(next && current) expect(next.sheet).not.toBe(current.sheet);
      }
      for(const gap of [true,false])for(let i=0;i<48;i++) {
        const {sheet,size,cell}=shot(i,cast,gap);
        used.add(sheet+"."+cell);
        grids.set(sheet,size);
      }
    }
    const album=dramaFor("lisette").album;
    album.forEach((_,i)=>used.add("pov-lisette-memories."+i));
    grids.set("pov-lisette-memories",3);
    expect(grids.size).toBe(57);
    for(const [sheet,size] of grids) {
      expect(imageUrl(sheet),sheet).toBeTruthy();
      for(let cell=0;cell<size**2;cell++)
        expect(used.has(sheet+"."+cell),"Unused image "+sheet+"."+cell).toBe(true);
    }
  });

  it("places shutter, phone and keyboard effects outside the silent credits",()=>{
    for (const [cast] of matrix) {
      expect(soundAt(cast,initialHead(dramaFor(cast).roll))).toBeUndefined();
    }
    for(const line of [115,163])expect(soundAt("clone",initialHead(line))).toBe("camera");
    expect(soundAt("lisette",initialHead(907))).toBe("camera");
    expect(soundAt("gana",initialHead(305))).toBe("keys");
    for(const line of [1313,1315,1319,1323])expect(soundAt("gana",initialHead(line))).toBe("alarm");
    expect(soundAt("gana",initialHead(1325))).toBeUndefined();
    expect(soundAt("gana",initialHead(1335))).toBeUndefined();
    expect(soundAt("gana",{...initialHead(1335),face:1})).toBe("reveal");
    expect(soundAt("lisette",initialHead(1313))).toBeUndefined();
  });

  it("keeps the five again presses and ten questions in source order",()=>{
    const d=dramaFor("gana");
    expect(d.review?.rounds).toBe(5);
    expect(d.review?.front).toBe("가나");
    expect(d.review?.back.length).toBe(3);
    expect(d.review?.coda).toHaveLength(6);
    expect(d.review?.grades).toEqual(["다시","어려움","알맞음","쉬움"]);
    expect(d.review?.intervals).toEqual(["1분","6분","10분","4일"]);
    const q=d.beats.filter(b=>b.type==="question");
    expect(q).toHaveLength(11);
    expect(q.at(-1)?.text).toBe("가나.");
    expect(q.slice(0,-1).every(b=>b.detail?.endsWith("질문."))).toBe(true);
    expect(d.beats.filter(b=>b.type==="line" && b.line>d.roll).every(b=>b.speaker==="player")).toBe(true);
  });
  it("retains the entire folded letter and all nine calls",()=>{
    const d=dramaFor("lisette");
    expect(d.album).toHaveLength(9);
    expect(d.beats.filter(b=>b.type==="letter")).toHaveLength(34);
    expect(d.beats.find(b=>b.line===1439)?.speaker).toBe("clone");
    expect(d.beats.find(b=>b.line===375)?.speaker).toBe("lisette");
    expect(d.beats.find(b=>b.line===1053)?.speaker).toBe("player");
  });
});

describe("184-second staff roll",()=>{
  it("fades the last print in place for four seconds, holds for three and fades for four",()=>{
    expect(chapters).toHaveLength(12);
    expect(photoTimes).toHaveLength(48);
    expect(FINISH).toBe(184);
    expect(FINISH*1000-SCORE_END_MS).toBe(426.5);
    expect(photoTimes[47]).toBe(173);
    expect(photoTimes.every((at,i)=>!i||at-photoTimes[i-1]>=2.8)).toBe(true);
    const final = photoCues.at(-1)!;
    expect(final).toEqual({begin:173,full:177,dim:180,end:184});
    expect([173,175,177,180,182,184].map(t=>exposure(final,t))).toEqual([0,.5,1,1,.5,0]);
  });
  it("dissolves every pair in a fixed position and keeps the last photo separate",()=>{
    expect(photoCues.length).toBe(48);
    expect(exposure(photoCues[0],0)).toBe(0);
    for (let i=1;i<47;i++){
      const before=photoCues[i-1], after=photoCues[i];
      expect(before.dim).toEqual(after.begin);
      expect(before.end).toEqual(after.full);
      expect(after.full-after.begin).toBeGreaterThanOrEqual(1.7);
      expect(after.full-after.begin).toBeLessThanOrEqual(2.201);
      expect(after.dim-after.full).toBeGreaterThan(1.15);
      for (let f=0;f<=10;f++) {
        const t=before.dim+f/10*(before.end-before.dim);
        expect(exposure(before,t)+exposure(after,t)).toBeCloseTo(1,8);
      }
    }
    expect(photoCues[46].end).toBe(photoCues[47].begin);
  });
  const snap={nickname:"홍길동",first_use:null,focus_seconds:5456,completed_assignments:7} as GraduationSnapshot;
  const data={days:null,courses:[] as string[],sessions:46,completedCourses:null,harvestedFruits:0,
    collectedMemories:0,ganaUnlocked:false} as Album;
  it("bills the complete cast in order, with a separate production-tools credit",()=>{
    const sample={...data,days:1462,completedCourses:48,harvestedFruits:1208,collectedMemories:286,sessions:5624};
    const {lines}=schedule(sample,{...snap,first_use:"2027-03-02",nickname:"하늘",
      focus_seconds:3847*3600+26*60,completed_assignments:317},"clone");
    expect(lines.filter(l=>l.role!=="small" && l.role!=="tools" &&
      l.value!=="Programming Tools" && l.value!=="Licenses & Notices").map(x=>x.value)).toEqual([
      "LUTEIN STUDIO", "presents",
      "CALIX AURORA COMPANION",
      "A Lutein Studio Production",
      "Executive Producer & Director", "Jinyeong Oh",
      "Assistant Director", "Haruki Mizuno",
      "Project Management", "Seoyeon Han",
      "Lead Programmer", "Jinyeong Oh",
      "System Programming", "Minseok Kang", "Takumi Fujisawa",
      "Application Programming", "Hyunwoo Lee", "Shota Miyahara",
      "Database Engineering", "Jisung Park",
      "Cloud Infrastructure", "Kenta Morishita",
      "Cross-Platform Development Support", "Junwoo Hwang", "Minjae Kim",
      "Original Character Design", "Jinyeong Oh", "Yelin Chae",
      "Character Illustration", "Miyu Hanazawa", "Saki Amamiya",
      "Costume Design", "Akari Shinohara",
      "Motion Graphics", "Taichi Sakurai",
      "Scenario Writers", "Jinyeong Oh", "Seohyun Yoon",
      "Audio", "Shota Miyahara", "PureBinaural", "RadioOAF", "Universfield",
      "Ending Theme", "“Until Tomorrow”",
      "English Localization", "Emily Bennett", "Daniel Park",
      "Japanese Localization", "Misaki Takahashi", "Ryo Kitagawa",
      "Quality Assurance", "Yelin Chae",
      "Additional Testing", "Junseo Lim", "Yuna Matsui", "Daiki Hayashi", "Chaewon Jung",
      "Development Support",
      "Calix Vesper Team", "Junwoo Hwang", "Minjae Kim",
      "Sponsor", "Harrison Noh",
      "Special Thanks", "Kazunori Mizunuma", "Ryousuke Sawai", "Jaeseung Lim", "Jiwoo Ahn", "Seoyoon Hwangbo", "Gyeongeun Min", "Mingeon Park",
      "And Everyone Who Helped", "Make Calix Possible",
      "Developed & Published by", "LUTEIN STUDIO",
      "Your Journey",
      "First Launch", "March 2, 2027",
      "Days Together", "1,462 Days",
      "Total Focus Time", "3,847 Hours 26 Minutes",
      "Courses Completed", "48",
      "Assignments Submitted", "317",
      "Focus Sessions", "5,624",
      "Fruits Harvested", "1,208",
      "Memories Collected", "286",
      "Your Companion", "Cloné Laurent",
      "Pilot", "하늘",
      "And Special Thanks To",
      "You.",
    ]);
    const tools=lines.findIndex(row=>row.role==="tools");
    expect(lines.slice(tools-1,tools+2).map(l=>l.value)).toEqual([
      "Programming Tools","Codex · ChatGPT","Original Character Design"]);
  });
  it("carries every license, keeping wrapped package names intact",()=>{
    const {lines}=schedule(data,snap,"clone");
    const fine=lines.filter(l=>l.role==="small");
    expect(fine.map(l=>l.license).filter(Boolean)).toEqual(Object.keys(creditLicenses));
    expect(fine.flatMap(l=>l.value.split(" · "))).toEqual(Object.values(creditLicenses).flatMap(m=>Object.keys(m)));
    expect(lines.findIndex(l=>l.role==="small")).toBeGreaterThan(lines.map(l=>l.role).lastIndexOf("studio"));
    expect(lines.map(l=>l.role).lastIndexOf("small")).toBeLessThan(lines.findIndex(l=>l.value==="Your Journey"));
  });
  for(const n of [0,1,20,200,250]) it("keeps a sixteen-second scroll with "+n+" courses and no example data",()=>{
    const courses=Array.from({length:n},(_,i)=>"수강 "+i);
    const {lines,speed}=schedule({...data,courses},snap,"lisette");
    expect(speed).toBe(100/16);
    expect(speed).toBe(STAFF_SPEED);
    expect(lines[0]).toMatchObject({role:"studio",value:"LUTEIN STUDIO"});
    // Include the half-height of the opening Lutein mark.
    expect(STAFF_START + lines[0].time * speed - 5).toBeGreaterThan(100);
    expect(lines.at(-1)!.time).toBeCloseTo(163.35,5);
    expect(lines.at(-1)!.time+55/speed).toBeLessThan(LAST);
    for(let i=1;i<lines.length;i++){
      const gap=(lines[i].time-lines[i-1].time)*speed;
      expect(gap).toBeGreaterThan(lines[i].role==="small"?1.82:5.29);
    }
    const ending=lines.slice(lines.findIndex(l=>l.role==="section")).map(l=>l.value);
    expect(ending).toEqual(["Your Journey","First Launch","—","Days Together","—",
      "Total Focus Time","1 Hour 30 Minutes","Courses Completed","—","Assignments Submitted","7",
      "Focus Sessions","46","Fruits Harvested","0","Memories Collected","0",
      "Your Companion","Lisette Rocher","Pilot","홍길동","And Special Thanks To","You."]);
  });
  it("never exposes a locked companion, including on repeat viewings",()=>{
    expect(schedule(data,snap,"gana").lines.map(l=>l.value)).not.toContain("Kana");
    expect(schedule({...data,ganaUnlocked:true},snap,"gana").lines.map(l=>l.value)).toContain("Kana");
  });
  it("honours calendar-only dates and singular units",()=>{
    const values=schedule({...data,days:1},{...snap,first_use:"2028-02-29",focus_seconds:3660},"clone").lines.map(l=>l.value);
    expect(values).toEqual(expect.arrayContaining(["February 29, 2028","1 Hour 1 Minute","1 Day"]));
  });
});
