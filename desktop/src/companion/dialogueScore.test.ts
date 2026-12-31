import { describe, expect, it } from "vitest";
import { direction, firstParagraph, marks, soundAt } from "../ending/effectScore";
import { dramaFor, initialHead, sequence, step } from "../ending/script";
import { book } from "../genesis/script";
import { lisetteBook } from "../genesis/lisette";
import { physicalCue, sequential } from "../genesis/physicalCues";
import { letters, pages, story } from "../memoryStories";
import { episodeCues } from "./comedyBook";
import { diaryCue } from "./diaryEffects";
import { memoryCue } from "./memoryEffects";
import { sounds } from "./soundIndex";
import type { Spot } from "./dialogueAudio";

const cast = ["clone", "gana", "lisette"] as const;
const name = (s: Spot) => typeof s === "string" ? s : s[0];

describe("graduation scene timing", () => {
  it.each(cast)("only reachable beats carry effects in %s", actor => {
    const script = dramaFor(actor);
    const reached = new Set<number>();
    for (const choice of [0, 1, 2]) {
      const lines = sequence(script, Array(script.questions).fill(choice));
      for (const beat of lines) {
        const spot = direction(actor, initialHead(beat.line));
        if (!spot) continue;
        expect(["choice", "archive", "roll", "end"]).not.toContain(beat.type);
        expect(beat.text.trim()).not.toBe("");
        if (beat.branch) expect(beat.branch[1]).toBe(choice);
        reached.add(beat.line);
      }
    }
    for (const line of Object.keys(marks[actor])) expect(reached.has(+line),line).toBe(true);
    expect(reached.size).toBe({ clone: 31, gana: 43, lisette: 76 }[actor]);
    expect(direction(actor, initialHead(script.roll))).toBeUndefined();
  });

  it("follows the chosen response, not the adjacent lines of the other branches", () => {
    const head = { ...initialHead(441), answers: Array(6).fill(0) };
    const { beats } = dramaFor("clone");
    const responses = [0,1,2].map(n => step(head, beats, 1, n));
    expect(responses.map(h => soundAt("clone", h))).toEqual(["hug", "wipe", "sit"]);
    for (const r of responses) expect(step(r, beats, -1).line).toBe(441);
  });

  it("turns only at actual letter boundaries and keeps the window farewell quiet", () => {
    const beats = dramaFor("lisette").beats;
    const letter = beats.filter(b => b.type === "letter");
    expect(letter).toHaveLength(34);
    letter.forEach((b,i) => {
      const transition = i > 0 && firstParagraph(i) !== firstParagraph(i-1);
      const spot = soundAt("lisette", initialHead(b.line));
      expect(!!spot).toBe(transition);
      if (spot) expect(["leaf", "page"]).toContain(spot);
    });
    for (const b of beats.filter(b=>b.line>1153 && b.line<1173)) {
      expect(soundAt("lisette",initialHead(b.line))).toBeUndefined();
    }
  });
});

describe("other companion readers", () => {
  for (const [title, chapters, count] of [
    ["original", book.chapters, 13],
    ["Lisette", lisetteBook.chapters, 52],
  ] as const) {
    it("does not double an existing stage direction in " + title, () => {
      const all = chapters.flat();
      const scored = all.filter(l => physicalCue(l));
      expect(scored).toHaveLength(count);
      for (const l of scored) {
        const n = all.indexOf(l);
        expect(sequential(all[n-1],l)).toBe(true);
        expect(sequential(l,l)).toBe(false);
        expect(sequential(all[n+1],l)).toBe(false);
        expect(sequential(undefined,l)).toBe(false);
        expect(physicalCue({...l,cue:[{fx:["steps"]}]})).toBeUndefined();
        expect(physicalCue({...l,cue:[{motion:"silence"}]})).toBeUndefined();
        expect(l.speaker).toBe("");
        expect(l.card).toBeUndefined();
      }
    });
  }

  it("leaves notices and locked issues silent, with distinct applause in episode one", () => {
    const all = episodeCues(1);
    expect(all).toHaveLength(307);
    const scored = all.filter(c => diaryCue(c.page,c.block));
    expect(scored).toHaveLength(24);
    for (const c of scored) expect(c.line.kind).toBe("prose");
    const matches = (part:string) => scored.filter(c => c.line.kind === "prose" && c.line.text.includes(part))
      .map(c=>name(diaryCue(c.page,c.block)!));
    expect(matches("짝짝짝")).toEqual(["claps", "ovation"]);
    expect(matches("그릇 하나가 깨졌다")).toEqual(["smash"]);
    for (let episode=2;episode<=10;episode++) expect(episodeCues(episode)).toEqual([]);
  });

  it("keeps each original memory shutter single", () => {
    for (const actor of cast) {
      expect(memoryCue(actor,"frame",2)).toBeUndefined();
      for (const key of [...pages, ...letters]) {
        const lines = story(key,actor);
        expect(lines.some((_,i)=>memoryCue(actor,key,i))).toBe(true);
        expect(memoryCue(actor,key,lines.length)).toBeUndefined();
      }
    }
  });
});

it("references every packed sound, with isolated boundaries in all four banks", () => {
  const used = new Set(["again","restore","reveal"]);
  const add = (s?: Spot) => { if (s) used.add(name(s)); };
  for (const actor of cast) {
    dramaFor(actor).beats.forEach(b=>add(direction(actor, initialHead(b.line))));
    for (const key of [...pages,...letters]) story(key,actor).forEach((_,i)=>add(memoryCue(actor,key,i)));
  }
  for (const line of [...book.chapters, ...lisetteBook.chapters].flat()) add(physicalCue(line));
  for (const line of episodeCues(1)) add(diaryCue(line.page,line.block));
  expect([...used].sort()).toEqual(Object.keys(sounds).sort());
  const ends = {touch:0,room:0,console:0,place:0};
  for (const [bank,start,length] of Object.values(sounds)) {
    expect(start - ends[bank]).toBeGreaterThanOrEqual(80);
    expect(length).toBeGreaterThan(0);
    ends[bank] = start + length;
  }
  const files = import.meta.glob("../assets/orchard-companion-fx-*.mp3");
  expect(Object.keys(files).length).toBe(4);
  for (const [bank,end] of Object.entries(ends)) {
    expect(files["../assets/orchard-companion-fx-"+bank+".mp3"]).toBeDefined();
    expect(end).toBeGreaterThan(0);
  }
  expect(sounds.alarm[2]).toBe(1950);
});
