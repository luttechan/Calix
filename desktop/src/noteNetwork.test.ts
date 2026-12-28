import { describe, expect, it } from "vitest";
import { empty, type Entry } from "./researchData";
import { browse, fragments, mentions, network, noteKey, parseNote, readMarkdown, renamed, toggleTask } from "./noteNetwork";
import { basis,graphHeight,graphWidth,noteLayout,zoomAround } from "./noteLayout";

const row=(id:string,title:string,note="",extra:Partial<Entry>={}):Entry=>({...empty("note"),id,title,note,rev:"1",...extra});
const ids=(data:ReturnType<typeof browse>)=>data.map(card=>card.row.id);
const files=[
  row("1","배움","## 개요\n[[메모#실험|실험 계획]]과 [[과제]]\n\n[[메모]]\n- [ ] 시작 #심리/인지"),
  row("2","메모","---\naliases: [기록, 일지]\ntags:\n - 배움\n - 인지\n---\n# 실험\n[다시 보기](%EB%B0%B0%EC%9B%80.md#개요)\n\n[[결과]]"),
  row("3","과제","보고서 작성 #글",{kind:"task",project:"4",links:["6"],pinned:true}),
  row("4","기말 보고서","배움과 학습에 관해",{kind:"project"}),
  row("5","이전 항목","[[메모]]",{archived:true}),
  row("6","연구","`배움`",{kind:"paper"}),
  row("7","독립","```\n[[배움]]\n```"),
];

describe("linked notes",()=>{
  it("detects tags and tasks, skips source code, math, escapes and URLs",()=>{
    const body=["---","tags: [기억, 학기]","aliases:"," - 단기 기억","---",
      "## 실험","- [x] [[제목]] #기억","  * [ ] [[메모#실험|열기]] #연구/발제","`[[코드]]`",
      "```js","[[숨김]] #비활성","```","$$","[[공식]]","$$","\\[[문자]]","[웹](https://example.org/a.md)","![[그림]]"].join("\n");
    const info=parseNote(body,["심리"]);
    expect(info.aliases).toEqual(["단기 기억"]);
    expect(info.tags).toEqual(["심리","기억","학기","연구/발제"]);
    expect(info.links.map(v=>v.name)).toEqual(["제목","메모","그림"]);
    expect(info.links[1]).toMatchObject({heading:"실험",label:"열기",embed:false});
    expect(info.links[2].embed).toBe(true);
    for(const link of info.links)expect(body.slice(link.pathStart,link.pathEnd)).toBe(link.name);
    expect(info.todos).toBe(1);expect(info.completed).toBe(1);
    const offset=info.blocks.find(b=>b.checked===false)!.toggle!;
    expect(toggleTask(body,offset)).toBe(body.replace("[ ]","[x]"));
    expect(toggleTask(body,offset+1)).toBe(body);
    expect(fragments("[안전](javascript:alert) [[C:\\문서]] [문서](file:///etc)").some(f=>f.kind==="link")).toBe(false);
  });
  it("deduplicates references, combines real research records and excludes archived entries",()=>{
    const data=network(files);
    expect(data.rows.size).toBe(6);
    expect(data.incoming.get("2")?.map(r=>r.from)).toEqual(["1"]);
    expect(data.outgoing.get("3")?.map(r=>r.to)).toEqual(["6","4"]);
    expect(data.incoming.get("1")?.[0].via?.markdown).toBe(true);
    expect(data.unresolved.get("2")?.map(r=>r.name)).toEqual(["결과"]);
    expect(data.resolve("기록")).toEqual(["2"]);
    expect(data.resolve("이전 항목")).toEqual([]);
    expect(data.resolve("",files[0])).toEqual(["1"]);
    expect(mentions(data,data.rows.get("1")!).map(x=>x.id)).toEqual(["4"]);
  });
  it("distinguishes same-name notes in different folders and resolves relative paths",()=>{
    const a=row("a","역사/일지"),b=row("b","국어/일지"),c=row("c","국어/개요","[[일지]]\n[연표](../역사/일지.md)"),d=row("d","목록","[[일지]]");
    const data=network([a,b,c,d]);
    expect(data.resolve("일지")).toEqual(["a","b"]);
    expect(data.resolve("일지",c)).toEqual(["b"]);
    expect(data.resolve("../역사/일지",c)).toEqual(["a"]);
    expect(data.resolve("../../국어/일지",c)).toEqual([]);
    expect(data.unresolved.get("d")).toHaveLength(1);
    const next=renamed(data,b,{...b,title:"국어/이번 주"});
    expect(next[1].note).toBe("[[국어/이번 주]]\n[연표](../역사/일지.md)");
    expect(next.map(item=>item.id)).toEqual(["b","c"]);
  });
  it("rewrites only identified paths, retaining excerpts, labels, headings, revisions and code",()=>{
    const a=row("a","기말","- [ ] [[기말]]\n[[#문단]]"),b=row("b","시험","[[기말#문단|정리]]과 [[기말]]\n![[기말]]\n`[[기말]]`\n[기말](기말.md#문단)\n기말",{rev:"3"});
    const copy=[a,b].map(e=>({...e}));
    const out=renamed(network([a,b]),a,{...a,title:"New (1)"});
    expect(out[0].note).toBe("- [ ] [[New (1)]]\n[[#문단]]");
    expect(out[1].note).toBe("[[New (1)#문단|정리]]과 [[New (1)]]\n![[New (1)]]\n`[[기말]]`\n[기말](New%20%281%29.md#문단)\n기말");
    expect(out[1].rev).toBe("3");
    expect([a,b]).toEqual(copy);
    expect(network(out).incoming.get("a")).toHaveLength(1);
  });
  it("searches nested tags, Korean initial consonants, aliases and saved states",()=>{
    const data=network(files);
    expect(ids(browse(data,"#심리"))).toEqual(["1"]);
    expect(ids(browse(data,"#심리 시작"))).toEqual(["1"]);
    expect(ids(browse(data,"ㄱㅁ ㅂㄱㅅ"))).toEqual(["4"]);
    expect(ids(browse(data,"기록"))).toEqual(["2"]);
    expect(ids(browse(data,"","orphan"))).toEqual(["7"]);
    expect(ids(browse(data,"","pinned"))).toEqual(["3"]);
    expect(ids(browse(data,"","broken"))).toEqual(["2"]);
    expect(ids(browse(data,"","todo"))).toEqual(["1"]);
    expect(noteKey("  Memory   KiT.MD ")).toBe("memory kit");
  });
  it("preserves Markdown source and excludes hidden folders, malformed data and oversized notes",()=>{
    const day="2026-12-27";
    expect(readMarkdown("수업\\문헌.MD","\uFEFF한글\r\n단락",day)).toMatchObject({title:"수업/문헌",day,note:"한글\n단락"});
    for(const path of ["a.txt",".git/data.md","../a.md","x/.cache/a.md","/x.md",".md"])
      expect(readMarkdown(path,"ok",day)).toBeUndefined();
    for(const bad of ["a\0b","x".repeat(12001),"\ufffd"])expect(readMarkdown("a.md",bad,day)).toBeUndefined();
  });
});

describe("map layout",()=>{
  it("draws only the chosen radius, filters, and uses a bounded deterministic layout",()=>{
    const data=network(files);
    const local=noteLayout(data,"1",true);
    expect(local.pins.map(p=>p.id).sort()).toEqual(["1","2","3"]);
    expect(local.edges).toHaveLength(2);
    const small=noteLayout(data,"1",false,new Set(["2","6"]));
    expect(small.pins.map(p=>p.id).sort()).toEqual(["1","2","6"]);
    const many=Array.from({length:310},(_,i)=>row("n"+i,"문서 "+i,"[[문서 "+((i+1)%310)+"]]"));
    const big=noteLayout(network(many),"n2",false);
    expect(big.total).toBe(310);expect(big.pins).toHaveLength(80);
    expect(big.pins).toEqual(noteLayout(network(many.reverse()),"n2",false).pins);
    for(const p of big.pins)expect(p.x>=0 && p.y>=0 && p.x<=graphWidth && p.y<=graphHeight).toBe(true);
  });
  it("preserves the pointer position when zooming and clamps extreme sizes",()=>{
    const view=zoomAround(basis,2,30,42);
    expect(view).toEqual({x:-30,y:-42,k:2});
    expect(zoomAround(view,1,30,42)).toEqual(basis);
    expect(zoomAround(view,90).k).toBe(4);
    expect(zoomAround(view,.1).k).toBe(.6);
  });
});
