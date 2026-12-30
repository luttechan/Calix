import type { Resident } from "../companion/policy";
import { FINISH } from "./credits";
import clone from "./Clone.ko.md?raw";
import gana from "./Gana.ko.md?raw";
import lisette from "./Lisette.ko.md?raw";

// Separate, older character slides keep their original bookmark scale.
export const ARCHIVE_LIMIT_MS = 177_000;
export type Actor = Resident | "player";
export type Beat = {
  line: number;
  type: "line" | "choice" | "prose" | "card" | "stage" | "display" | "letter" | "question" |
        "archive" | "roll" | "review" | "end";
  text: string;
  speaker?: Actor;
  options?: string[];
  question?: number;
  branch?: [number, number];
  detail?: string;
};
export type Drama = {
  cast: Resident;
  title: string;
  titleCard: string;
  beats: Beat[];
  questions: number;
  roll: number;
  after: number;
  album: string[];
  review?: {front: string; back: string[]; grades: string[]; intervals: string[]; rounds: number; coda: string[]};
};
export type Playhead = {
  line: number;
  answers: number[];
  elapsed: number;
  round: number;
  face: number;
  coda: number;
};
export const initialHead = (line: number): Playhead =>
  ({ line, answers: [], elapsed: 0, round: 0, face: 0, coda: 0 });

const source = { clone, gana, lisette };
const markers = "①②③";
const labelled: Record<string, Actor> = { 리제트: "lisette", 클로네: "clone", 나: "player" };
// Unlabelled continuations after a stage direction or a change of speaker.
const senior = new Set([351, 487, 497, 499, 501, 519, 851, 881, 901, 903, 905, 1327, 1335, 1337, 1339, 1439, 1441, 1443]);
function speakerAt(cast: Resident, line: number, tag: string | undefined): Actor {
  if (tag && labelled[tag]) return labelled[tag];
  if (cast === "gana" && line > 1309) return "player";
  if (cast !== "lisette") return cast;
  if (senior.has(line)) return "clone";
  return line >= 1051 && line <= 1057 ? "player" : "lisette";
}

function cardGame(lines: string[]): NonNullable<Drama["review"]> {
  const quote = (s: string) => s.startsWith("> ");
  const rows = lines.filter(l => l.startsWith("|") && !l.startsWith("|:"))
    .map(s => s.split("|").slice(1, -1).map(x=>x.trim()));
  const fields = lines.filter(quote).map(l => l.slice(2));
  const result = {
    front: fields[0], back: fields.slice(1, 4), grades: rows[0], intervals: rows[1],
    rounds: lines.filter(l => l === "*다시.*").length,
    coda: lines.filter(l => l.startsWith("「")).map(l => l.slice(1, -1)),
  };
  if (result.rounds !== fields.length - 3 || rows.length !== 2 || rows.some(row=>row.length !== 4)
    || fields.slice(4).some(field => field !== result.front)) throw new Error("Graduation review script");
  return result;
}

// Source line numbers are also bookmark keys and shot cues. Keep blank lines when importing the script.
export function compile(cast: Resident, raw: string): Drama {
  const lines = raw.replace(/\r/g, "").split("\n").map(l => l.trim());
  const title = lines[2].split("「").at(-1)!.replace(/」$/, "");
  const titleCard = lines.find(s => s.includes("Graduation END") && s !== "**Graduation END**")
    ?.replaceAll("**", "") || "Gana Route — Graduation END";
  const beats: Beat[] = [];
  const album: string[] = [];
  let review: Drama["review"], current: Beat | undefined, branch: Beat["branch"];
  let questions = 0, after = 0, roll = 0, questionTitle = "";
  let i = 3;
  while (i < lines.length) {
    const l = lines[i++], line = i;
    if (!l) continue;
    const put = (type: Beat["type"], text = "", attrs?: Partial<Beat>) => {
      const beat: Beat = {line, type, text, ...(branch ? {branch} : {}), ...attrs};
      beats.push(beat);
      return beat;
    };
    if (l === "## STAFF ROLL") {
      // The shared music and credit roll starts after the character-specific memories.
      if (cast !== "clone") {
        while (i < lines.length && lines[i] !== "## After Credits") {
          if (lines[i].startsWith("- ")) album.push(lines[i].slice(2));
          i++;
        }
        i++;
        put("archive");
      } else {
        while (i < lines.length && lines[i] !== "*불이 꺼진 조종실.*") i++;
      }
      roll = cast === "clone" ? line : i;
      beats.push({line: roll, type: "roll", text: ""});
      after = i + 1;
      continue;
    }
    if (cast === "gana" && after && l === "> 가나") {
      review = cardGame(lines.slice(i - 1));
      put("review", review.front);
      break;
    }
    if (l === "## CALIX" || l === "**CALIX**") break;
    if (l.startsWith("### ")) {
      const number = Number(l.split(" ").at(-1));
      if (current || number !== questions + 1) throw new Error("Graduation question " + line);
      questions++;
      current = put("choice", "", { options: [], question: number });
      continue;
    }
    if (l.startsWith("- ")) {
      if (!current?.options || l[2] !== markers[current.options.length]) throw new Error("Graduation option " + line);
      current.options.push(l.slice(4));
      continue;
    }
    if (l === "**공통 진행**") {
      if (current?.options?.length !== 3) throw new Error("Graduation return " + line);
      current = undefined;
      branch = undefined;
      continue;
    }
    if (/^\*\*[①②③]/.test(l)) {
      const selection = markers.indexOf(l[2]);
      if (!current || current.options?.[selection] !== l.slice(4, -2)) throw new Error("Graduation branch " + line);
      branch = [questions - 1, selection];
      continue;
    }
    const spoken = l.match(/^(?:\*\*(.*?)\*\*\s*)?「(.*)」$/);
    if (spoken) {
      put("line", spoken[2], {speaker: speakerAt(cast, line, spoken[1])});
      continue;
    }
    if (l.startsWith("**")) {
      questionTitle = l.slice(2, -2);
      continue;
    }
    if (l.startsWith("> ")) {
      const body = l.slice(2);
      if (cast === "lisette") put("letter", body);
      else if (questionTitle || body === "가나.") {
        put("question", body, {detail: questionTitle, speaker: "player"});
        questionTitle = "";
      } else {
        const paragraphs = [body];
        while (lines[i] === "" && lines[i + 1]?.startsWith("> ")) {
          paragraphs.push(lines[i + 1].slice(2));
          i += 2;
        }
        put("display", paragraphs.join("\n"));
      }
      continue;
    }
    if (l.startsWith("## ")) put("card", l.slice(3));
    else if (l.startsWith("*")) {
      const value = l.slice(1, -1);
      if (cast === "lisette" && line === 5) continue;
      const heading = /^(?:졸업식까지|다음 날 |오[전후]|귀환|통신이 |수신 통화|발신 통화|통화 시간|캘릭스 호|제428차|개인 영상|촬영자|영상 종료|현재\.|회상|교문 앞|시내의|역 앞|기차역|열차 안)/;
      put(heading.test(value) ? "card" : "stage", value);
    } else put("prose", l);
  }
  if (!after || !roll || current || questionTitle || !title) throw new Error("Graduation manuscript");
  let last = lines.length;
  while (last && !lines[last - 1]) last--;
  beats.push({line: last, type: "end", text: title});
  return {cast, title, titleCard, beats, questions, roll, after, album, review};
}

const cached = new Map<Resident, Drama>();
export function dramaFor(cast: Resident): Drama {
  const existing = cached.get(cast);
  if (existing) return existing;
  const drama = compile(cast, source[cast]);
  cached.set(cast, drama);
  return drama;
}

export function sequence(drama: Drama, answers: number[]): Beat[] {
  return drama.beats.filter(b => !b.branch || answers[b.branch[0]] === b.branch[1]);
}

export function step(head: Playhead, beats: Beat[], delta: 1 | -1, reply?: number): Playhead {
  const index = beats.findIndex(beat=>beat.line === head.line);
  const beat = beats[index];
  if (!beat) return head;
  let answers = head.answers;
  if (delta > 0 && beat.type === "choice") {
    if (reply === undefined || !Number.isInteger(reply) || !beat.options?.[reply]) return head;
    answers = answers.slice(0, beat.question! - 1).concat(reply);
  }
  // The supplied list is the unfiltered script. Walk past other responses without visiting them.
  let at = index + delta;
  while (beats[at]?.branch) {
    const [q, a] = beats[at].branch!;
    if (answers[q] === a) break;
    at += delta;
  }
  if (delta < 0 && (beat.type === "roll" || beat.type === "archive")
    && answers.length !== beats.filter(b => b.type === "choice").length && beats[at]?.type !== "archive")
    return initialHead(beats[0].line);
  const next = beats[at];
  if (!next) return head;
  if (next.type === "choice") answers = answers.slice(0, next.question! - 1);
  return {...initialHead(next.line), answers};
}

export function restore(drama: Drama, saved: Playhead | null): Playhead {
  const initial = initialHead(drama.beats[0].line);
  if (!saved || !Array.isArray(saved.answers) || saved.answers.length > drama.questions ||
      saved.answers.some(a => !Number.isInteger(a) || a < 0 || a > 2)) return initial;
  const beats = sequence(drama, saved.answers);
  const index = beats.findIndex(b=>b.line === saved.line);
  if (index < 0) return initial;
  const beat = beats[index];
  if (beat.line < drama.roll && beat.type !== "archive" && beats.slice(0,index).filter(b=>b.type === "choice").length !== saved.answers.length)
    return initial;
  const result = {...initialHead(saved.line), answers: saved.answers};
  if (beat.type === "roll" || beat.type === "archive")
    result.elapsed = Number.isFinite(saved.elapsed) ? Math.max(0, Math.min(beat.type === "roll" ? FINISH * 1000 : ARCHIVE_LIMIT_MS, saved.elapsed)) : 0;
  if (beat.type === "review" && drama.review) {
    const {rounds, coda} = drama.review;
    if (Number.isInteger(saved.round) && saved.round >= 0 && saved.round < rounds) result.round = saved.round;
    if (saved.face === 1) result.face = 1;
    if (result.round === rounds - 1 && Number.isInteger(saved.coda)) result.coda = Math.max(0, Math.min(coda.length, saved.coda));
  }
  return result;
}
