import { describe, expect, it } from "vitest";
import { episodeTitles, publishedEpisode, artwork, readingPlace, cueIndex, episodeCues } from "./comedyBook";

describe("Lisette's side story",()=>{
  it("restores a location only within its own section",()=>{
    expect(readingPlace('{"page":1,"block":2,"ratio":0.625}',1)).toEqual({block:2,ratio:0.625});
    for(const raw of [null,"0","{", "null", '{"page":0,"block":2,"ratio":0.625}', '{"page":1,"block":-1,"ratio":0}', '{"page":1,"block":2,"ratio":1.2}']){
      expect(readingPlace(raw,1)).toBeUndefined();
    }
  });
  it("keeps the original order, the door cut and old positions without interleaving dialogue",()=>{
    const cues=episodeCues(1);
    expect(episodeCues(2)).toEqual([]);
    const original=publishedEpisode(1)!.flatMap(p=>p.blocks).filter(b=>b.kind!=="illustration"&&b.kind!=="pause");
    expect(cues.map(c=>c.line)).toEqual(original);
    expect(cues[0].line).toMatchObject({speaker:"리제트"});
    expect(cues[1].line).toMatchObject({speaker:"클로네"});
    expect(new Set(cues.map(c=>c.image))).toEqual(new Set(artwork));
    cues.forEach(({page,block},i)=>expect(cueIndex(cues,page,block)).toBe(i));
    expect(cueIndex(cues,-4,0)).toBe(0);
  });
  it("keeps episode two through ten unavailable, including invalid deep links",()=>{
    expect(episodeTitles).toHaveLength(10);
    for(const n of [-1,0,1.5,2,3,4,5,6,7,8,9,10,11,900,NaN]){
      expect(publishedEpisode(n)).toBeNull();
    }
  });
  it("keeps the introduction, ten sections, all speakers, notices and illustrations",()=>{
    const pages=publishedEpisode(1)!;
    expect(pages).toHaveLength(11);
    expect(pages[0].title).toBe(episodeTitles[0]);
    const body=pages.flatMap(p=>p.blocks);
    expect(body.filter(b=>b.kind==="dialogue")).toHaveLength(257);
    expect(body.filter(b=>b.kind==="dialogue"&&b.speaker==="리제트")).toHaveLength(94);
    expect(body.filter(b=>b.kind==="notice")).toHaveLength(8);
    expect(body.at(-1)).toMatchObject({kind:"notice",lines:expect.arrayContaining(["**[긴급 공지]**"])});
    expect([...pages.map(p=>p.image),...body.flatMap(b=>b.kind==="illustration"?[b.image]:[])]).toEqual(artwork);
    expect(JSON.stringify(body)).not.toMatch(/가나|^###/m);
  });
});
