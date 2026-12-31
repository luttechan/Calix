import { trn } from "./language-ui.js";
import { markdownRows, plainRuns } from "./writer-markdown.js";
import { readSelected } from "./files.js";
import { contents, xml } from "./book-source.js";

export const MAX_EDIT = 1_600_000;
const tooLong = () => Object.assign(Error(trn("한 번에 160만 자까지 편집할 수 있습니다. 편집 범위를 줄이세요.")), { code: "edit-limit" });
const textNode = (text,marks=[]) => ({ type:"text",text,...(marks.length?{marks}:{}) });
const p = (content=[],attrs) => ({ type:"paragraph",content,attrs });
export const empty = () => ({type:"doc",content:[p()]});
const heading = (content,level,attrs) => level ? { type:"heading",attrs:{...attrs,level},content } : p(content,attrs);
export function tableCell(header=false,content=[]) {
  return {type:header?"tableHeader":"tableCell",content:content.length?content:[p()]};
}
export function makeTable(rows=3,cols=3) {
  return {type:"table",content:Array.from({length:rows},(_,r)=>({
    type:"tableRow",content:Array.from({length:cols},()=>tableCell(r===0)),
  }))};
}
const lines = s => s.split("\n").flatMap((str,i) => [...(i?[{type:"hardBreak"}]:[]),...(str?[textNode(str)]:[])]);
export function plainDoc(s) {
  if (s.length>MAX_EDIT) throw tooLong();
  const all=s.split("\n");
  if(all.length>40000)throw tooLong();
  return {type:"doc",content:all.map(v=>p(v?[textNode(v)]:[]))};
}
function richRuns(runs) {
  return runs.filter(x=>x.text).map(run=>{
    const marks = ["code","bold","italic","strike"].filter(type=>run[type]).map(type=>({type}));
    if (run.link && !run.code) marks.push({type:"citation",attrs:{address:run.link,picture:run.picture}});
    return textNode(run.text,marks);
  });
}
export function mdDoc(s) {
  if (s.length>MAX_EDIT) throw tooLong();
  const result=[];
  let count=0, prev="", joinNext=false;
  for(const row of markdownRows(s)) {
    const {block,runs}=row;
    if (++count > 40000)throw tooLong();
    const tail=result.at(-1);
    if (block==="space") {prev="";joinNext=false;continue;}
    if (block==="pre") {
      const value=plainRuns(runs);
      if(prev===block&&!row.first){
        const old=tail.content[0]?.text;
        tail.content=[textNode((old || "")+"\n"+value)];
      }else result.push({type:"codeBlock",attrs:{language:row.language||null},content:value?[textNode(value)]:[]});
    }else if (block==="hr") result.push({type:"horizontalRule"});
    else if (block==="tr"){
      const cells=row.cells.map(c=>tableCell(row.header,[p(richRuns(c))]));
      const line={type:"tableRow",content:cells};
      if (prev===block)tail.content.push(line);
      else result.push({type:"table",content:[line]});
    }else if(block==="ul"||block==="ol"){
      const li={type:"listItem",content:[p(richRuns(runs))]};
      if(prev===block)tail.content.push(li);
      else result.push({type:block==="ul"?"bulletList":"orderedList",
        ...(block==="ol"?{attrs:{start:row.start}}:{}),content:[li]});
    }else if(block==="blockquote")result.push({type:"blockquote",content:[p(richRuns(runs))]});
    else if (block==="p" && joinNext) tail.content.push({type:"hardBreak"},...richRuns(runs));
    else result.push(heading(richRuns(runs),/^h[1-6]$/.test(block)?Number(block[1]):0));
    joinNext=block==="p" && row.hardBreak;
    prev=block;
  }
  return result.length?{type:"doc",content:result}:empty();
}

const byName = (node,tag)=>Array.from(node?.children||[]).find(n=>n.localName===tag);
const val = node => node?.getAttribute("w:val") ?? node?.getAttribute("val");
const on = element => !!element && !/^(false|off|0)$/.test(val(element));
function readWordParagraph(node) {
  const style=byName(node,"pPr");
  const level=Number(/^(?:Heading|제목|見出し)\s*([1-6])$/iu.exec(val(byName(style,"pStyle"))||"")?.[1]) ||
    Number(val(byName(style,"outlineLvl"))??10)+1;
  const align=val(byName(style,"jc"));
  const textAlign = ({center:"center",right:"right",both:"justify"})[align]||"left";
  const content=[];
  for (const run of node.getElementsByTagNameNS("*","r")) {
    if (run.closest("del,moveFrom") || run.parentElement?.localName==="del") continue;
    const prop=byName(run,"rPr");
    const marks=[];
    for(const [tag,type] of [["b","bold"],["i","italic"],["u","underline"],["strike","strike"]])
      if(on(byName(prop,tag)) && val(byName(prop,tag))!=="none")marks.push({type});
    const color=val(byName(prop,"color"));
    const size=Number(val(byName(prop,"sz")))/2;
    const attrs={};
    if(size>=6&&size<=96)attrs.fontSize=size+"pt";
    if(/^[0-9a-f]{6}$/i.test(color||""))attrs.color="#"+color;
    if(Object.keys(attrs).length)marks.push({type:"textStyle",attrs});
    for(const item of run.children) {
      if(item.localName==="t"&&item.textContent)content.push(textNode(item.textContent,marks));
      if(item.localName==="tab")content.push(textNode("\t",marks));
      if(item.localName==="br"||item.localName==="cr")content.push({type:"hardBreak"});
      if(item.localName==="drawing")content.push(textNode(trn("[그림]")));
    }
  }
  return heading(content,level>0&&level<=6?level:0,{textAlign});
}
async function wordDoc(info) {
  const parts=await contents("docx",await readSelected(info));
  const body=xml(parts.get("word/document.xml")).getElementsByTagNameNS("*","body")[0];
  if(!body || body.textContent.length>MAX_EDIT)throw tooLong();
  const blocks=[];
  for(const element of body.children) {
    if(element.localName==="p")blocks.push(readWordParagraph(element));
    if(element.localName!=="tbl")continue;
    const rows=[];
    for(const row of element.children) {
      if(row.localName!=="tr")continue;
      const cells=[];
      for(const col of row.children) {
        if(col.localName!=="tc")continue;
        const ps=Array.from(col.children).filter(n=>n.localName==="p").map(readWordParagraph);
        cells.push(tableCell(!!byName(byName(row,"trPr"),"tblHeader"),ps));
      }
      if(cells.length)rows.push({type:"tableRow",content:cells});
    }
    if(rows.length)blocks.push({type:"table",content:rows});
  }
  return blocks.length ? {type:"doc",content:blocks}:null;
}
export async function readForWriting(ctx,part=false) {
  if(!ctx)return empty();
  const {view,info}=ctx,book=view.pdf;
  if (view.flow) {
    if (!part) {
      if(book.kind==="md")return mdDoc(book.source);
      if(book.kind==="txt")return plainDoc(book.source);
      if(book.kind==="docx"){
        const copy=await wordDoc(info);
        if(copy)return copy;
      }
    }
    const rows=(part?[view.chapter()]:book.chapters).flatMap(ch=>ch.items);
    if(rows.length>40000||rows.reduce((n,t)=>n+t.str.length,0)>MAX_EDIT)throw tooLong();
    return {type:"doc",content:rows.map(t=>heading(lines(t.str),t.level))};
  }
  return readPDFPages(view,[view.current]);
}
export async function readPDFPages(view,pages) {
  const blocks=[];
  let total=0;
  for(const page of pages) {
    const {items}=await view.content(page);
    let row="";
    for (const item of items||[]) {
      const add = item.str||"";
      total+=add.length;
      if(total>MAX_EDIT||blocks.length>40000)throw tooLong();
      row+=add;
      if(item.hasEOL){if(row.trim())blocks.push(p(lines(row)));row="";}
    }
    if(row.trim())blocks.push(p(lines(row)));
  }
  if(!blocks.length)throw Error(trn("선택한 쪽에 본문이 없습니다. 문자 인식 후 다시 여세요."));
  return {type:"doc",content:blocks};
}
