import {describe,expect,it} from "vitest";
import {chapterNames,gateFor,sections} from "./chapters";
import {book,gateScripts,speakerName} from "./script";
import {expression,unscoredLines} from "./performance";
import {checkTrackNames,soundtrack} from "./score";
import {picture, playerScenes, characterSheet, cover} from "./library";
import original from "./Genesis.ko.md?raw";

describe("창세 원고와 연출",()=>{
  const lines=book.chapters.flat();
  it("keeps every spoken line, punctuation and speaker in order",()=>{
    const words=[...original.replaceAll("\r","").matchAll(/\*\*([^*\n]+)\*\*\s*\n「(.+)」/g)].map(m=>[m[1],m[2]]);
    expect(words.length).toBe(515);
    expect(lines.filter(l=>l.speaker).map(l=>[l.speaker,l.text])).toEqual(words);
    expect(book.missing).toEqual([]);
    expect(lines.some(l=>l.text.includes("〔") || l.text.includes("**"))).toBe(false);
  });
  it("uses a directed expression for each of the two speakers, in all 247 takes",()=>{
    expect(unscoredLines()).toEqual([]);
    const actors=lines.filter(l=>l.speaker==="가나"||l.speaker==="클로네");
    expect(actors).toHaveLength(247);
    for(const name of ["가나","클로네"]) expect([...new Set(actors.filter(l=>l.speaker===name).map(expression))].sort()).toEqual([0,1,2,3,4,5,6,7]);
    expect(expression(actors[0])).toBe(2);
    expect(expression(actors.at(-2)!)).toBe(6);
    expect(expression(actors.find(l=>l.text==="……나도." && l.chapter===12)!)).toBe(7);
  });
  it("maps eleven chapters to the eight original reward ids with no omissions",()=>{
    expect(gateScripts).toHaveLength(8);
    expect([...sections.flat()]).toEqual([1,2,3,4,5,6,7,8,9,10,11]);
    for (const l of lines.filter(l=>l.chapter<12)) expect(gateScripts[gateFor(l.chapter)]).toContain(l);
    expect(chapterNames.slice(1,12)).toEqual([...original.matchAll(/^### \d{2}\. (.*)$/gm)].map(m=>m[1].trim()));
    expect(gateScripts.flat().some(l=>l.chapter>11)).toBe(false);
  });
  it("doesn't reveal the name early, and has an anonymous fallback",()=>{
    const first=lines.findIndex(l=>l.speaker==="{PLAYER_NAME}");
    expect(first).toBeGreaterThan(lines.findIndex(l=>l.card==="ident"));
    expect(speakerName("{PLAYER_NAME}","Dawn")).toBe("Dawn");
    expect(speakerName("???","Dawn")).toBe("???");
    expect(speakerName("{PLAYER_NAME}","")).toBe("나");
    expect(lines.some(l=>l.text.includes("PLAYER_NAME"))).toBe(false);
  });
  it("blocks autoplay at the last choice and respects pauses",()=>{
    expect(book.options).toEqual(["가방을 받아 든다.","열차에 올라탄다.","그날의 나에게 손을 내민다."]);
    expect(lines.filter(l=>l.card==="reach").map(l=>[l.chapter,l.duration])).toEqual([[8,undefined]]);
    expect(lines.find(l=>l.card==="blackout")?.duration).toBe(5000);
    expect(lines.find(l=>l.text==="네가 해낸 건데.")?.music).toBe("return");
    expect(lines.find(l=>l.text==="전부 네가 살아온 날들이잖아.")?.music).toBe("silence");
    expect(book.chapters[13].at(-1)?.text).toBe("내일 또 만나자.");
    expect(checkTrackNames()).toEqual([]);
  });
  it("confines Moonlight to the bleak memory and never reprises it at the reunion or credits",()=>{
    const memory=lines.filter(line=>line.music==="moonlight");
    expect(new Set(memory.map(l=>l.chapter))).toEqual(new Set([2]));
    expect(memory[0].text).toMatch(/^다들 내일이 오는 게/);
    expect(memory.at(-1)?.text).toBe("해가 뜨지 않았으면 좋겠어.");
    expect(lines.find(l=>l.text==="……기억나?" && l.chapter===2)?.music).toBe("silence");
    expect(lines.find(l=>l.card==="credits")?.music).toBe("credits");
    expect(lines.find(l=>l.art==="smile")?.text).toBe("가나는 눈물을 닦으며 웃었다.");
    expect(new Set(lines.map(l=>l.music))).toEqual(new Set(["silence",...soundtrack]));
  });
  it("loads the correct cast for both versions of every plate and reveals no player on chapter covers",()=>{
    const distinct=new Set(lines.map(l=>l.art));
    expect([...playerScenes].every(id=>distinct.has(id))).toBe(true);
    expect(playerScenes.size).toBe(11);
    expect(characterSheet("female")).not.toBe(characterSheet("male"));
    for (const id of distinct) {
      if (["home","white","black"].includes(id)) continue;
      const male=picture(id,"male"),female=picture(id,"female");
      expect(male,id).toBeTruthy();
      expect(female,id).toBeTruthy();
      expect(male!==female,id).toBe(playerScenes.has(id));
      if(playerScenes.has(id)) {
        expect(picture(id)).toBe("");
        for(let ch=1;ch<=11;ch++){
          expect(cover(ch)).toBeTruthy();
          expect([male,female]).not.toContain(cover(ch));
        }
      }
    }
    expect(lines.find(l=>l.cue.some(c=>c.motion==="wave"))?.text).toBe("오늘도 수고했어.");
  });
});
