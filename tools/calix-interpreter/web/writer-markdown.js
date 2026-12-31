import { trn } from "./language-ui.js";
// Small, inert Markdown model. Never put the input into innerHTML, resolve links,
// or fetch inline images. Unrecognised syntax is retained by the source editor.
const fence = /^ {0,3}(`{3,}|~{3,})/;
const single = /^(#{1,6})[ \t]+(.+)$/;
const rule = /^\s*(?:-{3,}|={3,}|\*{3,}|_{3,})\s*$/;
const grid = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/;
const oneColumn = /^\|\s*:?-{2,}:?\s*\|$/;
const cellText = (line) => line.trim().replace(/^\||\|$/g,"").split(/(?<!\\)\|/).map(a=>a.trim().replaceAll("\\|","|"));
const unescapeText = s => s.replace(/\\([\\*_\x60~[\]#>+.)=\-])/g,"$1");

function inline(text) {
  // Bound the search window even on very long lines of invalid punctuation.
  const part = /\\[\\*_\x60~[\]#>+.)=\-]|\*\*\*(?:\\.|[^*\\\n]){1,1600}\*\*\*|\*\*(?:\\.|[^*\\\n]){1,1600}\*\*|__(?:\\.|[^_\\\n]){1,1600}__|\*(?:\\.|[^*\\\n]){1,1600}\*|\x60+|~~(?:\\.|[^~\\\n]){1,1600}~~|!?\[(?:\\.|[^\]\\\n]){0,700}\]\((?:[^()\n]|\([^()\n]{0,200}\)){1,1500}\)/g;
  const runs = [];
  let offset=0;
  let match;
  while ((match=part.exec(text))) {
    if (match.index > offset) runs.push({text:text.slice(offset,match.index)});
    const s = match[0];
    offset=match.index+s.length;
    if (s[0]==="\\") runs.push({text:s.slice(1)});
    else if (s[0]==="["||s[0]==="!") {
      const pos=s.lastIndexOf("]("), label=s.slice(s.indexOf("[")+1,pos);
      runs.push({text:unescapeText(label) || (s[0]==="!"?trn("그림"):s.slice(pos+2,-1)),link:s.slice(pos+2,-1),picture:s[0]==="!"});
    } else if(s[0]==="`") {
      const rest=text.slice(offset,offset+2500+s.length);
      const closing=/\x60+/g;
      let end;
      while((end=closing.exec(rest)) && end[0].length!==s.length) { /* different fence width */ }
      if (!end) {runs.push({text:s});continue;}
      let value=rest.slice(0,end.index);
      if (value.startsWith(" ") && value.endsWith(" ") && value.trim()) value=value.slice(1,-1);
      runs.push({text:value,code:true});
      offset=part.lastIndex=offset+closing.lastIndex;
    }
    else if(s[0]==="~") runs.push({text:unescapeText(s.slice(2,-2)),strike:true});
    else if(s.startsWith("***")) runs.push({text:unescapeText(s.slice(3,-3)),bold:true,italic:true});
    else if(s[0]===s[1]) runs.push({text:unescapeText(s.slice(2,-2)),bold:true});
    else runs.push({text:unescapeText(s.slice(1,-1)),italic:true});
  }
  if(offset<text.length||!runs.length)runs.push({text:text.slice(offset)});
  return runs;
}
export function* markdownRows(raw) {
  let marker="",language="",first=false;
  let skip=false, gridRow=false;
  const lines = raw.replace(/\r\n?/g,"\n").split("\n");
  if(lines.length>250000) throw Error(trn("문서의 줄 수가 너무 많습니다."));
  for(let i=0;i<lines.length;i++) {
    if(skip){skip=false;continue;}
    const line=lines[i],s=line.trim(),next=lines[i+1]?.trim()||"";
    if(marker) {
      if(s.startsWith(marker) && /^(?:`+|~+)$/.test(s) && /^ {0,3}[`~]/.test(line)) {
        if (first) yield {block:"pre",first,language,runs:[]};
        marker="";
      } else {
        yield {block:"pre",first,language,runs:[{text:line,code:true}]};
        first=false;
      }
      continue;
    }
    const tick=fence.exec(line);
    if(tick && (tick[1][0]!=="`" || !line.slice(tick[0].length).includes("`"))){
      marker=tick[1]; first=true; gridRow=false;
      const tag=line.slice(tick[0].length).trim().split(/\s+/,1)[0];
      language=/^[\w#+.-]{1,80}$/.test(tag)?tag:"";
      continue;
    }
    if(!s){gridRow=false;yield {block:"space",runs:[]};continue;}
    if(s.includes("|") && (gridRow||grid.test(next)||oneColumn.test(next))) {
      if(!gridRow)skip=true;
      const cells=cellText(s);
      if(cells.length>128)throw Error(trn("표의 열 수가 너무 많습니다."));
      yield {block:"tr",header:!gridRow,cells:cells.map(inline),runs:[{text:cells.join("    ")}]};
      gridRow=true;
      continue;
    }
    gridRow=false;
    const h=single.exec(s);
    if(h)yield {block:"h"+h[1].length,runs:inline(h[2].replace(/\s+#+\s*$/,""))};
    else if(!rule.test(s)&&/^(?:={3,}|-{3,})$/.test(next)) {
      skip=true;
      yield {block:next[0]==="="?"h1":"h2",runs:inline(s)};
    } else if(rule.test(s))yield {block:"hr",runs:[]};
    else if(/^>/.test(s))yield {block:"blockquote",runs:inline(s.replace(/^>\s?/,""))};
    else if(/^[-*+]\s+/.test(s)){
      const bullet=s.replace(/^[-*+]\s+/,"");
      yield {block:"ul",runs:inline(bullet.replace(/^\[ \] /,"☐ ").replace(/^\[[xX]\] /,"☑ "))};
    } else if(/^\d{1,9}[.)]\s+/.test(s))yield {block:"ol",start:parseInt(s,10),runs:inline(s.replace(/^\d{1,9}[.)]\s+/,""))};
    else {
      const hardBreak=!!next && / {2,}$/.test(line);
      yield {block:"p",hardBreak,runs:inline(hardBreak?line.trimEnd():line)};
    }
  }
}
export const plainRuns = (runs)=>runs.map(r=>r.text).join("");
export const prefixFor = (row,num)=>row.block==="ul"?"• ":row.block==="ol"?num+". ":"";
