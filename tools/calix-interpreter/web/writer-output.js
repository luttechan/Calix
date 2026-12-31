import { trn } from "./language-ui.js";
// No document relationships, markup, URLs or macros are imported from the source package.
import { zipSync } from "./fflate.js";
import { textData } from "./files.js";

const safe = s => String(s??"").replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,"\uFFFD")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const nodes = n=>n.content||[];
const runs = (n,type)=>n.marks?.find(m=>m.type===type);
const style = n=>runs(n,"textStyle")?.attrs||{};
const cell = s=>s.replaceAll("|","\\|").replace(/\n/g," ");
const esc = s=>s.replace(/[\\*~_\x60[\]]/g,"\\$&");
const protectBlock = s=>s
  .replace(/^([ \t]*)(?=#{1,6}\s|>|[-+]\s|(?:-{3,}|={3,})\s*$)/gm,"$1\\")
  .replace(/^([ \t]*\d{1,9})([.)])(?=\s)/gm,"$1\\$2");
function ticks(value,min){
  let width=min;
  for(const run of value.matchAll(/\x60+/g)) width=Math.max(width,run[0].length+1);
  return "\x60".repeat(width);
}
const listStart=n=>Number.isSafeInteger(n.attrs?.start)&&n.attrs.start>=0?n.attrs.start:1;
function inline(n,md) {
  if(n.type==="hardBreak")return md?"  \n":"\n";
  const raw=n.text||"";
  if(!md)return raw;
  if(runs(n,"code")){
    const fence=ticks(raw,1);
    const pad=/^\x60|\x60$/.test(raw)||(raw.startsWith(" ")&&raw.endsWith(" ")&&raw.trim())?" ":"";
    return fence+pad+raw+pad+fence;
  }
  let s=esc(raw);
  if(runs(n,"bold"))s="**"+s+"**";
  if(runs(n,"italic"))s="*"+s+"*";
  if(runs(n,"strike"))s="~~"+s+"~~";
  const link=runs(n,"citation")?.attrs;
  if(link?.address)s=(link.picture?"!":"")+"["+s+"]("+link.address+")";
  return s;
}
function lines(n,md) {
  const body=nodes(n);
  const children=(sep="\n")=>body.map(v=>lines(v,md)).join(sep);
  switch(n.type){
    case "text": case "hardBreak":return inline(n,md);
    case "horizontalRule":return "---";
    case "heading": return (md?"#".repeat(n.attrs.level)+" ":"")+children("");
    case "paragraph":return md?protectBlock(children("")):children("");
    case "codeBlock":{
      const literal=body.map(c=>inline(c,false)).join("");
      const fence=ticks(literal,3);
      const language=/^[\w#+.-]{1,80}$/.test(n.attrs?.language||"")?n.attrs.language:"";
      return md?fence+language+"\n"+literal+"\n"+fence:literal;
    }
    case "blockquote":return md?children().replace(/^/gm,"> "):children();
    case "orderedList": case "bulletList": return body.map((item,i)=>{
      const marker=n.type==="bulletList"?(md?"- ":"• "):(listStart(n)+i)+". ";
      let value=lines(item,md);
      if (md&&n.type==="bulletList") value=value.replace(/^☐ /,"[ ] ").replace(/^☑ /,"[x] ");
      return marker+value.replace(/\n/g,"\n"+" ".repeat(marker.length));
    }).join("\n");
    case "table": {
      if(!md)return children();
      const rows=body.map(row=>"| "+nodes(row).map(item=>cell(lines(item,md))).join(" | ")+" |");
      if(body[0])rows.splice(1,0,"| "+"--- | ".repeat(nodes(body[0]).length).trim());
      return rows.join("\n");
    }
    case "tableRow":return children("\t");
    case "doc":return children(md?"\n\n":"\n");
    default:return children();
  }
}
export const markdown = doc=>lines(doc,true);
export const plain = doc=>lines(doc,false);
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relations="http://schemas.openxmlformats.org/package/2006/relationships";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const w='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const align=n=>({center:"center",right:"right",justify:"both"})[n.attrs?.textAlign]||"left";
function asRun(n,size,bold,mono=false) {
  if(n.type==="hardBreak")return "<w:r><w:br/></w:r>";
  const attr=style(n);
  const font=mono||runs(n,"code")?"Consolas":attr.fontFamily||"Malgun Gothic";
  let tags='<w:rFonts w:ascii="'+safe(font)+'" w:eastAsia="'+safe(font)+'" w:hAnsi="'+safe(font)+'"/>';
  if(bold||runs(n,"bold"))tags+="<w:b/>";
  if(runs(n,"italic"))tags+="<w:i/>";
  if(runs(n,"underline")||runs(n,"citation"))tags+='<w:u w:val="single"/>';
  if(runs(n,"strike"))tags+="<w:strike/>";
  if(/^#[0-9a-f]{6}$/i.test(attr.color||""))tags+='<w:color w:val="'+attr.color.slice(1)+'"/>';
  if(/^#[0-9a-f]{6}$/i.test(attr.backgroundColor||""))tags+='<w:shd w:val="clear" w:fill="'+attr.backgroundColor.slice(1)+'"/>';
  tags+='<w:sz w:val="'+Math.round(2*(parseFloat(attr.fontSize)||size))+'"/>';
  const body=safe(n.text).replaceAll("\t",'</w:t><w:tab/><w:t xml:space="preserve">').replaceAll("\n",'</w:t><w:br/><w:t xml:space="preserve">');
  return '<w:r><w:rPr>'+tags+'</w:rPr><w:t xml:space="preserve">'+body+'</w:t></w:r>';
}
function wordPart(n,indent=0,prefix="",heavy=false){
  const list=nodes(n);
  if(n.type==="table"){
    const count=Math.max(1,nodes(list[0]||{}).length);
    const width=Math.floor(9354/count);
    const edges=["top","left","bottom","right","insideH","insideV"].map((k)=>"<w:"+k+' w:val="single" w:sz="6" w:color="B0BCCF"/>').join("");
    return '<w:tbl><w:tblPr><w:tblW w:type="pct" w:w="5000"/><w:tblBorders>'+edges+'</w:tblBorders></w:tblPr><w:tblGrid>'+
        ('<w:gridCol w:w="'+width+'"/>').repeat(count)+'</w:tblGrid>'+list.map(r=>{
          const header=nodes(r).every(c=>c.type==="tableHeader");
          return "<w:tr>"+(header?"<w:trPr><w:tblHeader/></w:trPr>":"")+nodes(r).map(c=> {
            const content=nodes(c).map(v=>wordPart(v,0,"",header)).join("");
            return '<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="'+width+'"/>'+(header?'<w:shd w:fill="E8EEFB"/>':"")+
              "</w:tcPr>"+content+(content.endsWith("</w:p>")?"":"<w:p/>")+"</w:tc>";
          }).join("")+"</w:tr>";
        }).join("")+"</w:tbl>";
  }
  if(n.type==="bulletList"||n.type==="orderedList"){
    return list.map((li,i)=>nodes(li).map((ch,k)=>wordPart(ch,indent+240,k?"":n.type==="orderedList"?(listStart(n)+i)+". ":"• ")).join("")).join("");
  }
  if(n.type==="blockquote")return list.map(c=>wordPart(c,indent+360,"│ ")).join("");
  const level=n.type==="heading"?n.attrs.level:0;
  let prop=level?'<w:pStyle w:val="Heading'+level+'"/><w:keepNext/>':"";
  if(n.type==="horizontalRule")prop+='<w:pBdr><w:bottom w:val="single" w:sz="8" w:color="B1BAD2"/></w:pBdr>';
  const spacing=Math.min(3,Math.max(1,parseFloat(n.attrs?.lineHeight)||1.5));
  prop+='<w:spacing w:after="100" w:line="'+Math.round(240*spacing)+'" w:lineRule="auto"/>';
  if(indent)prop+='<w:ind w:left="'+indent+'"/>';
  prop+='<w:jc w:val="'+align(n)+'"/>';
  if(level)prop+='<w:outlineLvl w:val="'+(level-1)+'"/>';
  return "<w:p><w:pPr>"+prop+"</w:pPr>"+(prefix?asRun({text:prefix},11):"")+
    list.map(c=>asRun(c,[11,22,18,16,14,13,12][level],!!level||heavy,n.type==="codeBlock")).join("")+"</w:p>";
}
function asWord(doc){
  const body = nodes(doc).map(n=>wordPart(n)).join("");
  return zipSync({
    "[Content_Types].xml":textData(head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'),
    "_rels/.rels":textData(head+'<Relationships xmlns="'+relations+'"><Relationship Id="rId1" Type="'+rel+'officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/_rels/document.xml.rels":textData(head+'<Relationships xmlns="'+relations+'"><Relationship Id="rId1" Type="'+rel+'styles" Target="styles.xml"/></Relationships>'),
    "word/styles.xml":textData(head+"<w:styles "+w+'><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'+
      [1,2,3,4,5,6].map(k=>'<w:style w:type="paragraph" w:styleId="Heading'+k+'"><w:name w:val="heading '+k+'"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="'+(k-1)+'"/></w:pPr></w:style>').join("")+"</w:styles>"),
    "word/document.xml":textData(head+"<w:document "+w+"><w:body>"+body+
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1276" w:right="1276" w:bottom="1276" w:left="1276" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>'),
  },{level:5});
}
function html(n) {
  if(n.type==="text") {
    let s=safe(n.text);
    for (const [mark,tag] of [["bold","strong"],["italic","em"],["underline","u"],["strike","s"],["code","code"]])
      if(runs(n,mark))s="<"+tag+">"+s+"</"+tag+">";
    return s;
  }
  if(n.type==="hardBreak")return "<br/>";
  if(n.type==="horizontalRule")return "<hr/>";
  const name=({heading:"h"+n.attrs?.level, paragraph:"p",codeBlock:"pre",table:"table",tableHeader:"th",tableCell:"td",
    tableRow:"tr",blockquote:"blockquote",orderedList:"ol",bulletList:"ul",listItem:"li"})[n.type];
  const inside=nodes(n).map(html).join("");
  if(!name)return inside;
  const extra=align(n)==="left"?"":' style="text-align:'+(align(n)==="both"?"justify":align(n))+'"';
  const start=name==="ol" && listStart(n)!==1?' start="'+listStart(n)+'"':"";
  return "<"+name+start+extra+">"+(name==="table"?"<tbody>"+inside+"</tbody>":inside)+"</"+name+">";
}
function asBook(doc,title){
  const tag=safe(title);
  const top=head+'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="ko"><head><title>'+tag+'</title></head><body>';
  const utc=new Date().toISOString().slice(0,19)+"Z";
  return zipSync({
    mimetype:[textData("application/epub+zip"),{level:0}],
    "META-INF/container.xml":textData(head+'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    "EPUB/content.opf":textData(head+'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">'+
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:'+crypto.randomUUID()+'</dc:identifier><dc:title>'+tag+
      '</dc:title><dc:language>ko</dc:language><meta property="dcterms:modified">'+utc+'</meta></metadata>'+
      '<manifest><item id="nav" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/><item id="text" href="body.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="text"/></spine></package>'),
    "EPUB/nav.xhtml":textData(top+'<nav epub:type="toc"><h1>목차</h1><ol><li><a href="body.xhtml">'+tag+'</a></li></ol></nav></body></html>'),
    "EPUB/body.xhtml":textData(top+html(doc)+"</body></html>"),
  },{level:5});
}
export function makeFile(doc,format,title,source) {
  if(format==="docx")return asWord(doc);
  if(format==="epub")return asBook(doc,title);
  if(format==="md")return textData(source??markdown(doc));
  if(format==="txt")return textData(plain(doc));
  throw Error(trn("저장 형식을 선택하세요."));
}
