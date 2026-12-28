import manuscript from "./Genesis.ko.md?raw";
import { chapterNames, sections } from "./chapters";
import { runDirection, sceneForLine, type StoryDirection, type Setting } from "./stageDirections";

export type Speaker = "리제트" | "섭정" | "직원" | "가나" | "클로네" | "???" | "나" | "과거의 나" | "{PLAYER_NAME}" | "";
export type Interlude = "dispatch" | "subtitle" | "genesis" | "still" | "fin" | "true-end" | "opening" | "ident" | "reach" | "hold" | "roll" | "credits" | "blackout" | "relay";
export type Line = Readonly<Setting & {
  chapter: number;
  ordinal: number;
  route?: "lisette";
  expression?: number;
  caption?: string;
  speaker: Speaker;
  text: string;
  card?: Interlude;
  duration?: number;
  cue: readonly StoryDirection[];
}>;
export const closingCaption = manuscript.match(/\*(今日.+?)\*/)?.[1] ?? "";
export const overture = manuscript.match(/\*― (.+?)\*/)?.[1] ?? "";
export const speakers = ["가나","클로네","???","나","과거의 나","{PLAYER_NAME}"] as const;

// Keep the author's plain text editable. Never evaluate markup, URLs, or
// arbitrary instructions. Effects are selected from a closed cue sheet.
export function compileBook(source: string) {
  const chapters: Line[][] = Array.from({length: chapterNames.length}, () => []);
  const missing: string[] = [];
  let chapter = 0;
  let speaker: Speaker = "";
  let setting: Setting = {art: "orbit", music: "silence", weather: "none"};
  let cue: StoryDirection[] = [];
  let inChoice = false;
  const options: string[] = [];
  function line(text="", card?: Interlude, duration?: number) {
    chapters[chapter].push({
      ...setting, chapter, speaker, text, card, duration,
      ordinal: chapters[chapter].length, cue,
    });
    speaker = "";
    cue = [];
  }
  function direction(key: string) {
    const action = runDirection(key, chapter);
    if (!action) {missing.push(key); return;}
    const {card, duration, ...other} = action;
    if (other.setting) setting = {...setting, ...other.setting};
    if (other.fx || other.motion) cue.push(other);
    if (card) line("", card, duration);
  }
  for (const raw of source.split(/\r?\n/)) {
    const part = raw.trim();
    if (!part || part==="---") continue;
    const title = part.match(/^### (\d+)\. /);
    if (title || part==="### Epilogue" || part.startsWith("그리고 창세 이후,")) {
      chapter = title ? Number(title[1]) : part==="### Epilogue" ? 12 : 13;
      if (!chapters[chapter]) throw new Error("구성에 없는 장 번호 " + chapter);
      cue = [];
      setting = {art: chapter>=12 ? "home" : "black", music:"silence", weather:"none"};
      if (chapter===1) line(overture, "opening", 3900);
      continue;
    }
    if (!chapter || part.startsWith("평소보다 조금 긴 작별") || part.startsWith("*今日")) continue;
    if (part === "## FINAL BATTLE") {direction("군주의 이름"); continue;}
    if (part.startsWith("#") || part.startsWith("*최초")) continue;
    if (part.startsWith("〔") && part.endsWith("〕")) {
      const key = part.slice(1,-1);
      if (key === "선택지") {inChoice = true; continue;}
      if (key.startsWith("몇 초 후 두 선택지")) continue;
      direction(key);
      continue;
    }
    if (inChoice) {
      options.push(part.replace(/^\*\*▶ |^\s+|\*\*$/g, ""));
      if (part.startsWith("**▶")) {line("", "reach"); inChoice=false;}
      continue;
    }
    if (part.startsWith("**")) {
      speaker = speakers.find(name => name === part.slice(2,-2)) ?? "";
      if (!speaker) missing.push(part);
      continue;
    }
    const text = part.startsWith("「") && part.endsWith("」") ? part.slice(1,-1) : part;
    if (part.startsWith("「") && !speaker) missing.push(part);
    const change = sceneForLine(chapter, text);
    if (change) {
      if (change.setting) setting = {...setting, ...change.setting};
      if (change.motion || change.fx) cue.push(change);
    }
    line(text);
  }
  return { chapters, options, missing };
}

export const book = compileBook(manuscript);
export const gateScripts = sections.map(group => group.flatMap(ch => book.chapters[ch]));
export function speakerName(who: Speaker, name: string) {
  if (who === "{PLAYER_NAME}") return name || "나";
  return who;
}
