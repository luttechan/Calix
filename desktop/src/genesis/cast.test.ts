import { describe, expect, it } from "vitest";
import { chapterTitle, chapterSubtitle, gateFor, sectionsFor, lisetteNames } from "./chapters";
import { readAs, resumeIndex, scriptForCast } from "./cast";
import { expression } from "./performance";
import { book, gateScripts } from "./script";
import { lisetteBook, lisetteScripts } from "./lisette";
import { cover, lisetteAlbums, picture } from "./library";
import manuscript from "./Lisette.ko.md?raw";

const lines=lisetteBook.chapters.flat();
describe("Companion cast",()=>{
  it("keeps the full original manuscript intact for a kit holder",()=>{
    for(const [stage,source] of gateScripts.entries()){
      expect(scriptForCast(stage,true)).toBe(source);
    }
    expect(scriptForCast(7,true,"home")).toBe(book.chapters[12]);
    expect(scriptForCast(7,true,"goodnight")).toBe(book.chapters[13]);
    expect(chapterTitle(5,true)).toBe("가나");
    expect(chapterSubtitle(5,true)).toBe("GANA");
    expect(cover(5,true)).toBe(picture("confession"));
    expect(book.chapters.flat().filter(l=>l.speaker)).toHaveLength(515);
  });
  it("preserves every Lisette line, speaker, stage note and choice in order",()=>{
    const dialogue=[...manuscript.replaceAll("\r","").matchAll(/\*\*([^*\n]+)\*\*\s*\n「(.+)」/g)].map(m=>[m[1],m[2]]);
    expect(dialogue).toHaveLength(1099);
    expect(lisetteBook.missing).toEqual([]);
    expect(lines.filter(l=>l.speaker).map(l=>[l.speaker,l.text])).toEqual(dialogue);
    expect(lines.some(l=>l.text.includes("〔")||l.text.includes("**"))).toBe(false);
    expect(lisetteBook.options).toEqual(["열차에 올라탄다.","승강장에 남는다.","그날의 나에게 손을 내민다."]);
    expect(lines.filter(l=>l.card==="reach")).toHaveLength(1);
    expect(lines.filter(l=>l.card==="still")).toHaveLength(5);
    expect(lines.find(l=>l.card==="blackout")?.duration).toBe(12000);
    expect(lines.at(-1)?.card).toBe("true-end");
    expect(lines.at(-1)?.text).toBe("「처음 뵙겠습니다, 제가 가장 사랑했던 사람.」");
    expect(lines.filter(l=>l.card==="dispatch").flatMap(l=>l.text.split("\n"))).toContain("판정 — 조건부 성공");
    expect(lines.some(l=>l.caption==="00:00:01")).toBe(true);
    expect(readAs(lines,"$&").find(l=>l.text.includes("$& 씨!"))).toBeTruthy();
    expect(lines.some(l=>l.text.includes("{PLAYER_NAME} 씨!"))).toBe(true);
  });
  it("selects all 17 sections without exposing private plates or original-route endings",()=>{
    expect(lisetteScripts).toHaveLength(8);
    expect(sectionsFor(false).flat()).toEqual(lisetteNames.slice(1).map((_,i)=>i+1));
    expect(lisetteAlbums).toHaveLength(17);
    expect(JSON.stringify(lines)).not.toMatch(/가나|Gana|예린/i);
    const privatePlates=new Set(["bridge","outage","recover","confession","tear","meet","smile","wake","hug","field","wind","together","running"]);
    const all=new Set([...lines.map(l=>l.art),...lisetteAlbums.flat()]);
    for(const [i,group] of lisetteScripts.entries()){
      expect(scriptForCast(i,false)).toBe(group);
      expect([...new Set(group.map(l=>l.chapter))]).toEqual(sectionsFor(false)[i]);
      for(const chapter of sectionsFor(false)[i]){
        expect(gateFor(chapter,false)).toBe(i);
        expect(cover(chapter),String(chapter)).toBeTruthy();
        expect(chapterTitle(chapter)+chapterSubtitle(chapter)).not.toMatch(/가나|Gana/i);
      }
      for(const [n,line] of group.entries()){
        expect(resumeIndex(group,{chapter:line.chapter,line:line.ordinal})).toBe(n);
        expect(line.card||line.text.trim()).toBeTruthy();
      }
      expect(resumeIndex(group,null)).toBe(-1);
      expect(resumeIndex(group,{chapter:99,line:0})).toBe(-1);
    }
    for(const art of all){
      expect(privatePlates.has(art),art).toBe(false);
      if(art!=="black"&&art!=="white"&&art!=="home"){
        for(const form of ["male","female"] as const)expect(picture(art,form),art).toBeTruthy();
      }
    }
    const lisette=lines.filter(l=>l.speaker==="리제트");
    expect(lisette).toHaveLength(536);
    expect(lines.filter(l=>l.speaker==="클로네")).toHaveLength(203);
    expect(new Set(lisette.map(expression)).size).toBe(18);
    expect(lisette.find(l=>l.text.includes("꽤 귀엽잖아요"))?.expression).toBe(14);
  });
});
