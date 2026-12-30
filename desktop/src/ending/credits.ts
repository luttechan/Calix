import type { Resident } from "../companion/policy";
import type { GraduationSnapshot } from "../types";
import type { Playhead } from "./script";
import creditLicenses from "./creditLicenses.json";
import manuscript from "./Credits.ko.md?raw";

export type Look = {
  resident: Resident;
  theme: string;
  scene: string;
  stage: number;
  appearance: string;
  grape?: boolean;
  clock?: Record<string, string>;
  room?: Record<string, string>;
  layout?: Record<string, [number, number]>;
  fruit?: Record<string, string>;
  interior?: Record<string, string>;
  building?: object;
};
export type Album = {
  dates: string[];
  looks: Record<string, Look>;
  gap: boolean;
  courses: string[];
  timetable: { name: string; term: string; day: number; start: string; end: string; online: boolean }[];
  exams: string[];
  ankiSessions: number;
  sessions: number;
  completedCourses: number | null;
  harvestedFruits: number;
  collectedMemories: number;
  days: number | null;
  course: string;
  hour: number | null;
  timer: string;
  head: Playhead | null;
  protected: boolean;
  ganaUnlocked: boolean;
};
export type Shot = { sheet: string; cell: number; size: number };
export const residentNames = { clone:"클로네 로랑", gana:"가나", lisette:"리제트 로셰" };
export const studioNames = { clone:"Cloné Laurent", gana:"Kana", lisette:"Lisette Rocher" };
// The source manuscript has a 2:46 lead-in and an eleven-second final shot.
// The logo sequence begins only after the full 184-second reel.
export const FINISH = 184;
export const LAST = FINISH - 11;
export const SCORE_END_MS = 8_811_528 / 48; // decoded 48 kHz stereo frames
// No player model is loaded, including in photographs and reflections.
const shared = new Set(["desk","season","study","spare"]);
const sheets = {
  desk: [0, 7, 11, 16],
  season: [21, 23, 29, 33],
  study: [37, 41, 43, 19],
  spare: [48, 49, 50, 51],
  first: [1, 2, 42, 46],
  cap: [20, 30, 44, 45],
  last: [47],
  campus: [3, 4, 5, 6, 8, 9, 10, 12, 13],
  home: [14, 15, 17, 18, 22, 24, 25, 26, 27],
  books: [28, 31, 32, 34, 35, 36, 38, 39, 40],
};
const groups = new Map<number,[string,number,number]>();
for (const [name,cells] of Object.entries(sheets))
  cells.forEach((id,index)=>groups.set(id,[name,index,Math.sqrt(cells.length)]));

export function shot(index: number, cast: Resident, gap = true): Shot {
  const id = !gap && index===23 ? 48 : !gap && index===24 ? 49 : index;
  const item = groups.get(id);
  if (!item) throw new RangeError("Graduation still "+id);
  const [section,cell,size] = item;
  const sheet = "pov-"+(shared.has(section)?"":cast+"-")+section;
  return {sheet,cell,size};
}

type Chapter = { start: number; end: number; left: string[]; right: string[] };
const seconds = (value: string) => {
  const [m,s] = value.split(":").map(Number);
  return m*60 + s;
};

export const chapters: Chapter[] = manuscript.replace(/\r/g, "").split(/^## /m)
  .filter(chunk=>/^\d\d:\d\d-/.test(chunk)).map(chunk=>{
    const start = seconds(chunk.slice(0,5)), end = seconds(chunk.slice(6,11));
    const rows = chunk.split("\n").filter(row=>row.startsWith("| ")).slice(1)
      .map(row=>row.split("|").slice(1,3).map(s=>s.trim()));
    return {start, end, left: rows.map(row=>row[0]).filter(Boolean), right:rows.map(row=>row[1])};
  });
const pacing = LAST / chapters.at(-1)!.start;
export const photoDescriptions = chapters.flatMap(c=>c.left);
export const photoTimes = chapters.flatMap(({start,end,left})=>left.map((_,i)=>{
  if(start===137) return [137,140.1,143.4,146.8,150.4][i]*pacing;
  // Leave enough time for the final graduation print to fade all the way to black.
  if(start===154) return LAST-3.65-(left.length-1-i)*3.03;
  return (start+i*(end-start)/left.length)*pacing;
})).concat(LAST);

// The two adjacent prints share one dissolve. The final print fades up from black.
// Short montage shots need a little more time at full opacity. Both
// neighbours use exactly the same overlap, including on a paused frame.
function overlap(i: number) {
  const before = photoTimes[i] - photoTimes[i - 1];
  const after = photoTimes[i + 1] - photoTimes[i];
  return Math.min(1.1, .29 * Math.min(before, after));
}
export const photoCues = photoTimes.map((at,i)=>{
  const last = i===photoTimes.length-1;
  const exit = photoTimes[i+1];
  if(last) return {begin:LAST, full:LAST+4, dim:FINISH-4, end:FINISH};
  const incoming = i === 0 ? 0 : overlap(i);
  const outgoing = exit === LAST ? 0 : overlap(i+1);
  return {
    begin: at-incoming,
    full: i===0 ? 2.1 : at+incoming,
    dim: exit===LAST ? exit-1.6 : exit-outgoing,
    end: exit+outgoing,
  };
});
export type PhotoCue = typeof photoCues[number];

export function exposure(cue: PhotoCue, t:number) {
  if (t<=cue.begin || t>=cue.end) return 0;
  if (t>=cue.full && t<=cue.dim) return 1;
  const f = t<cue.full ? (t-cue.begin)/(cue.full-cue.begin) : (cue.end-t)/(cue.end-cue.dim);
  return f*f*(3-2*f);
}

// Time is the moment the centre of a line reaches the centre of the screen.
// One screen takes 16 seconds, even for several semesters' worth of courses.
export const STAFF_SPEED = 100/16;
export const STAFF_START = 50;
export type Role = "studio" | "credit" | "name" | "title" | "tools" | "vesper" | "section" | "small" | "you";
export type Label = { time:number; value:string; role:Role; license?:string };

const billing = [
  ["Executive Producer & Director", "Jinyeong Oh"],
  ["Assistant Director", "Haruki Mizuno"],
  ["Project Management", "Seoyeon Han"],
  ["Lead Programmer", "Jinyeong Oh"],
  ["System Programming", "Minseok Kang", "Takumi Fujisawa"],
  ["Application Programming", "Hyunwoo Lee", "Shota Miyahara"],
  ["Database Engineering", "Jisung Park"],
  ["Cloud Infrastructure", "Kenta Morishita"],
  ["Cross-Platform Development Support", "Junwoo Hwang", "Minjae Kim"],
  ["Original Character Design", "Jinyeong Oh", "Yelin Chae"],
  ["Character Illustration", "Miyu Hanazawa", "Saki Amamiya"],
  ["Costume Design", "Akari Shinohara"],
  ["Motion Graphics", "Taichi Sakurai"],
  ["Scenario Writers", "Jinyeong Oh", "Seohyun Yoon"],
  ["Audio", "Shota Miyahara", "PureBinaural", "RadioOAF", "Universfield"],
  ["Ending Theme", "“Until Tomorrow”"],
  ["English Localization", "Emily Bennett", "Daniel Park"],
  ["Japanese Localization", "Misaki Takahashi", "Ryo Kitagawa"],
  ["Quality Assurance", "Yelin Chae"],
  ["Additional Testing", "Junseo Lim", "Yuna Matsui", "Daiki Hayashi", "Chaewon Jung"],
  ["Development Support"],
  ["Calix Vesper Team", "Junwoo Hwang", "Minjae Kim"],
  ["Sponsor", "Harrison Noh"],
  ["Special Thanks", "Kazunori Mizunuma", "Ryousuke Sawai", "Jaeseung Lim", "Jiwoo Ahn", "Seoyoon Hwangbo", "Gyeongeun Min", "Mingeon Park"],
];

// The legal index uses the same manifest as the accessible, unabridged list
// in Credits. Break only between package names, never inside a name.
function noticeLines() {
  const notes:{value:string;license?:string}[]=[];
  for (const [heading,packages] of Object.entries(creditLicenses)) {
    let line="", license:string|undefined=heading;
    for(const name of Object.keys(packages)) {
      const next=line ? line+" · "+name : name;
      if (line && next.length+(license?.length??0)>91) {
        notes.push({value:line,license});
        license=undefined;
        line=name;
      } else line=next;
    }
    if (line) notes.push({value:line,license});
  }
  return notes;
}
const notices=noticeLines();
const count=new Intl.NumberFormat("en-US");
const launchDate=new Intl.DateTimeFormat("en-US",{
  dateStyle:"long",timeZone:"UTC",calendar:"gregory",
});
function firstLaunch(first:string|null) {
  if (!first) return "—";
  const date = new Date(first.slice(0,10)+"T00:00:00Z");
  return Number.isNaN(date.getTime()) ? "—" : launchDate.format(date);
}
function total(value:number|null|undefined, unit?:string) {
  if (value==null || !Number.isFinite(value)) return "—";
  return count.format(value)+(unit?" "+unit+(value===1?"":"s"):"");
}

export function schedule(album:Album, snap:GraduationSnapshot, cast:Resident) {
  type Row = Omit<Label,"time"> & {space:number;weight:number};
  const rows:Row[]=[];
  const add=(value:string,role:Role,space:number,weight=0,license?:string)=>{
    rows.push({value,role,space,weight,license});
  };
  add("LUTEIN STUDIO","studio",0);
  add("presents","credit",9);
  add("CALIX AURORA COMPANION","title",17);
  add("A Lutein Studio Production","credit",14);

  for (const [label,...people] of billing) {
    if(label==="Calix Vesper Team") add(label,"vesper",8);
    else add(label,"credit",8,1);
    people.forEach((name,i)=>add(name,"name",i===0?6.35:5.3));
    if (label==="Cross-Platform Development Support") {
      add("Programming Tools","credit",9,1);
      add("Codex · ChatGPT","tools",8);
    }
  }
  add("And Everyone Who Helped","name",10,1.3);
  add("Make Calix Possible","name",5.5);
  add("Developed & Published by","credit",10,1.2);
  add("LUTEIN STUDIO","studio",11);

  add("Licenses & Notices","credit",13,1.2);
  notices.forEach(({value,license},i)=>add(value,"small",i===0?6:license?2.41:1.83,0,license));

  const statistic=(label:string,value:string)=>{
    add(label,"credit",8,1.1);
    add(value,"name",6.35);
  };
  const hours=Math.floor(snap.focus_seconds/3600), minutes=Math.floor(snap.focus_seconds/60)%60;
  add("Your Journey","section",14,1.7);
  statistic("First Launch",firstLaunch(snap.first_use));
  statistic("Days Together",total(album.days,"Day"));
  statistic("Total Focus Time",total(hours,"Hour")+" "+total(minutes,"Minute"));
  statistic("Courses Completed",total(album.completedCourses));
  statistic("Assignments Submitted",total(snap.completed_assignments));
  statistic("Focus Sessions",total(album.sessions));
  statistic("Fruits Harvested",total(album.harvestedFruits));
  statistic("Memories Collected",total(album.collectedMemories));
  statistic("Your Companion",studioNames[cast==="gana" && !album.ganaUnlocked ? "lisette" : cast]);
  statistic("Pilot",snap.nickname || "—");
  add("And Special Thanks To","credit",12,1.7);
  add("You.","you",10,0.55);

  // Times refer to the centre of each line. Only section gaps stretch, so
  // the credits never accelerate when a transcript or a license list grows.
  // The first mark is centred at 110% of the viewport at t=0. Even its
  // top edge starts below the frame; retain the original scroll velocity.
  const first=(110-STAFF_START)/STAFF_SPEED, last=LAST-9.65;
  const available=(last-first)*STAFF_SPEED;
  const fixed=rows.reduce((sum,row)=>sum+row.space,0);
  const free=Math.max(0,available-fixed)/rows.reduce((sum,row)=>sum+row.weight,0);
  let time=first;
  const lines:Label[]=rows.map(({space,weight,...label})=>{
    time+=(space+weight*free)/STAFF_SPEED;
    return {...label,time};
  });
  return {lines,speed:STAFF_SPEED};
}
