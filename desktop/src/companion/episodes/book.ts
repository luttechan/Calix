import type { Resident } from "../policy";

export type Route = Exclude<Resident, "lisette">;
export const routes = (unlocked: boolean): readonly Route[] => unlocked ? ["clone", "gana"] : ["clone"];
export const episodes = Array.from({length:20}, (_, i) => ({ episode:i+1, label:"EP." + String(i+1).padStart(2,"0"), published:i===0 }));
export const catalog = {
  clone: { name:"클로네 로랑", latin:"Cloné Laurent", title:"이번 학기부터는 진짜로", date:"3월 2일", time:"16:12" },
  gana: { name:"가나", latin:"Gana", title:"아침에 일어나는 방법", date:"4월 1일", time:"23:37" },
} as const;

export type Beat = {
  line: number;
  kind: "voice"|"narration"|"insert"|"caption"|"choice"|"end";
  text: string;
  speaker?: string;
  question?: number;
  options?: string[];
};
type Question = { prompt: Beat; paths: Beat[][] };
export type Script = { route:Route; blocks:(Beat | Question)[]; questions:number; last:number };
export type Bookmark = { line:number; picks:number[]; read:boolean };

export async function loadEpisode(route:Route, episode:number, unlocked:boolean) {
  if (!routes(unlocked).includes(route) || !episodes.some(row => row.episode===episode && row.published)) {
    throw new Error("Unpublished episode");
  }
  const source = route==="clone" ? await import("./clone.ko.md?raw") : await import("./gana.ko.md?raw");
  return compile(route,source.default,unlocked);
}

// A shorter conversation for the two-person welcome screen. The original
// three-person script remains intact on profiles that have the third seat.
const twoCrew: Record<number,string> = {
  49:"*화면에 두 명의 여자아이가 나타났다.*",
  173:"「옆에 한 명 더.」",
  177:"「아, 리제?」",
  193:"「좋은 애야. 리제는……」",
  294:"「근데 리제랑은 얘기해 봤어?」",
  302:"", 304:"", 306:"",
};

export function compile(route:Route, source:string, unlocked:boolean):Script {
  if (route==="gana" && !unlocked) throw new Error("Unavailable route");
  const rows = source.trimEnd().split(/\r?\n/);
  const blocks:Script["blocks"] = [];
  let q:Question|undefined, branch:Beat[]|undefined, speaker = "", questions = 0;
  function add(beat:Beat) { if (branch) branch.push(beat); else blocks.push(beat); }
  function join() {
    if (q && (q.paths.length!==3 || q.paths.some(path=>!path.length) || q.prompt.options?.length!==3)) {
      throw new Error("Incomplete choice " + q.prompt.line);
    }
    q = undefined;
    branch = undefined;
    speaker = "";
  }
  // Use source line numbers as stable scene cues, independent of choices.
  for (let i=0; i<rows.length; i++) {
    const line = i+1;
    const raw = !unlocked ? twoCrew[line] ?? rows[i] : rows[i];
    const s = raw.trim();
    if (!s || line<=5 || s==="*공통 진행.*" || s==="**EP. 01 END**") continue;
    if (s==="---") { join(); continue; }
    if (s.startsWith("### ")) { add({line,kind:"caption",text:s.slice(4)}); continue; }
    if (/^\*\*선택지 /.test(s)) {
      if (q) throw new Error("Nested choice");
      q = {prompt:{line, kind:"choice", text:"", question:questions++, options:[]}, paths:[]};
      blocks.push(q);
      continue;
    }
    if (s.startsWith("- ") && q) { q.prompt.options!.push(s.slice(4)); continue; }
    if (/^\*\*[①②③]/.test(s) && q) {
      if (s.slice(4,-2)!==q.prompt.options?.[q.paths.length]) throw new Error("Choice label " + line);
      branch = [];
      q.paths.push(branch);
      speaker = route==="clone" ? "클로네" : line<162 ? "???" : "가나";
      continue;
    }
    if (s.startsWith("**")) { speaker = s.slice(2,-2); continue; }
    if (s.startsWith("「")) {
      if (!speaker || !s.endsWith("」")) throw new Error("Missing speaker or quote " + line);
      add({line,kind:"voice",speaker,text:s.slice(1,-1)});
      continue;
    }
    if (s.startsWith("*")) { add({line,kind:"narration",text:s.slice(1,-1)}); continue; }
    if (s.startsWith(">") || s.startsWith("▶")) {
      const lines:string[] = [];
      if (s.startsWith(">")) {
        while (rows[i]?.startsWith(">")) {
          lines.push(rows[i++].replace(/^> ?/,"").replaceAll("**","").trim());
        }
        i--;
      } else { lines.push(s,rows[++i].trim()); }
      add({line,kind:"insert",text:lines.filter(Boolean).join("\n")});
      continue;
    }
    throw new Error("Unsupported script row " + line);
  }
  join();
  const last = rows.length+1;
  blocks.push({line:last,kind:"end",text:"EP.01 END"});
  return {route,blocks,questions,last};
}

export function pathFor(book:Script, answers:readonly number[]) {
  const path:Beat[] = [];
  for (const item of book.blocks) {
    if (!("prompt" in item)) { path.push(item); continue; }
    path.push(item.prompt);
    const pick = answers[item.prompt.question!];
    if (!Number.isInteger(pick) || pick<0 || pick>=item.paths.length) break;
    path.push(...item.paths[pick]);
  }
  return path;
}

export function readBookmark(book:Script, value:string|null):Bookmark {
  let saved:Partial<Bookmark>|null;
  try { saved = value && value.length<2048 ? JSON.parse(value) : null; }
  catch { saved = null; }
  const picks:number[] = [];
  if (Array.isArray(saved?.picks)) {
    for (const x of saved.picks.slice(0,book.questions)) {
      if (!Number.isInteger(x) || x<0 || x>2) break;
      picks.push(x);
    }
  }
  const path = pathFor(book,picks);
  const line = Number.isSafeInteger(saved?.line) ? saved!.line! : 0;
  // If a scene was shortened, resume on the closest reachable prior line.
  const step = path.reduce((best,beat) => beat.line<=line ? beat : best, path[0]);
  const index = path.indexOf(step);
  const answered = path.slice(0,index).filter(b=>b.kind==="choice").length;
  return {line:step.line, picks:picks.slice(0,answered), read:saved?.read===true || step.kind==="end"};
}

export function advance(book:Script, path:readonly Beat[], current:Bookmark, pick?:number):Bookmark {
  const i = path.findIndex(row=>row.line===current.line);
  if (i<0 || path[i].kind==="end") return current;
  const q = path[i].question;
  let picks = current.picks;
  let next = path[i+1];
  if (q!==undefined) {
    if (pick===undefined || !Number.isInteger(pick) || pick<0 || pick>2) return current;
    picks = [...picks.slice(0,q),pick];
    next = pathFor(book,picks)[i+1];
  }
  if (!next) return current;
  return {line:next.line,picks,read:current.read || next.kind==="end"};
}

export function previous(path:readonly Beat[], current:Bookmark, line?:number):Bookmark {
  const pos = path.findIndex(row=>row.line===current.line);
  const target = line===undefined ? pos-1 : path.findIndex(row=>row.line===line);
  if (target<0 || target>=pos) return current;
  const choices = path.slice(0,target).filter(row=>row.kind==="choice").length;
  return {line:path[target].line,picks:current.picks.slice(0,choices),read:current.read};
}
