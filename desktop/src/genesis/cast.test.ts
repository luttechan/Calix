import { describe, expect, it } from "vitest";
import { chapterTitle, chapterSubtitle, sections } from "./chapters";
import { includesGana, resumeIndex, scriptForCast } from "./cast";
import { expression } from "./performance";
import { book, gateScripts } from "./script";
import { cover, picture } from "./library";

const sectionsAndEpilogues=[...gateScripts,...book.chapters.slice(12)];

describe("Companion cast",()=>{
  it("uses the original script unchanged for a Master Kit user",()=>{
    for(const source of sectionsAndEpilogues)expect(scriptForCast(source,true)).toBe(source);
    expect(chapterTitle(5,true)).toBe("가나");
    expect(chapterSubtitle(5,true)).toBe("GANA");
    expect(cover(5,true)).toBe(picture("confession"));
  });
  it("excludes private dialogue, chapter titles, group paintings and queued scene changes",()=>{
    expect(cover(5)).toBe(picture("engine"));
    for(const source of sectionsAndEpilogues){
      const shown=scriptForCast(source,false);
      expect(JSON.stringify(shown)).not.toMatch(/가나|Gana|예린/i);
      expect(shown.filter(l=>l.card).map(l=>l.card)).toEqual(source.filter(l=>l.card).map(l=>l.card));
      for(const line of shown){
        expect(chapterTitle(line.chapter)+chapterSubtitle(line.chapter)).not.toMatch(/가나|Gana/i);
        expect(includesGana(line.art)).toBe(false);
        for(const direction of line.cue)if(direction.setting?.art)expect(includesGana(direction.setting.art)).toBe(false);
        if(!["white","black","home"].includes(line.art)){
          for(const form of ["male","female"] as const)expect(picture(line.art,form)).toBeTruthy();
        }
        const uncut=book.chapters[line.chapter][line.ordinal];
        expect(expression(line)).toBe(expression(uncut));
        expect(line.speaker).toBe(uncut.speaker);
        expect(line.card || line.text.trim()).toBeTruthy();
      }
    }
    expect(book.chapters.flat().some(l=>l.speaker==="가나")).toBe(true);
  });
  it("keeps all stages, choices, credits and safe resume points in both directions",()=>{
    for(const [gate,source] of gateScripts.entries()){
      const solo=scriptForCast(source,false);
      expect([...new Set(solo.map(l=>l.chapter))]).toEqual(sections[gate]);
      for(const line of source){
        const saved={chapter:line.chapter,line:line.ordinal};
        const visible=solo[resumeIndex(solo,saved)];
        expect(visible.chapter).toBe(line.chapter);
        expect(source[resumeIndex(source,{chapter:visible.chapter,line:visible.ordinal})].ordinal).toBe(visible.ordinal);
        if(solo.some(l=>l.chapter===line.chapter&&l.ordinal===line.ordinal))expect(visible.ordinal).toBe(line.ordinal);
      }
      expect(resumeIndex(solo,null)).toBe(-1);
      expect(resumeIndex(solo,{chapter:99,line:0})).toBe(-1);
    }
  });
});
