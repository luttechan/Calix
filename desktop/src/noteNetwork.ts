import { quickFind } from "./quickFind";
import { empty, fields, type Entry, type Paper } from "./researchData";

export type Reference = {
  name: string; heading: string; label: string; embed: boolean; markdown: boolean;
  // Offsets refer to original source and do not change with preview mode.
  start: number; end: number; pathStart: number; pathEnd: number;
};
export type Block = { kind:"line"|"fence"|"meta"|"heading"|"task"|"rule"|"quote"|"bullet"|"math";
  text: string; offset: number; level?: number; checked?:boolean; toggle?:number; code?:string };
export type PageInfo = {
  aliases:string[]; tags:string[]; links:Reference[]; blocks:Block[];
  todos:number; completed:number;
};

export function noteKey(text:string) {
  return text.trim().normalize("NFC").toLowerCase().replace(/\.md$/i,"").replace(/\s+/g," ");
}
const titlePart=(text:string)=>text.split("/").at(-1) ?? text;
const clean=(s:string)=>s.trim().replace(/^(['"])(.*)\1$/,"$2");
const tagKey=(s:string)=>s.replace(/^#+/,"").trim().normalize("NFC").toLowerCase();
const yamlParts=(s:string)=>s.trim().replace(/^\[(.*)\]$/,"$1").split(",").map(clean).filter(Boolean);
function meta(text:string) {
  const tags:string[]=[], aliases:string[]=[];
  let group:string[]|undefined;
  for(const line of text.split("\n")){
    const def=line.match(/^([a-z]+):\s*(.*)$/i);
    if(def){
      const name=def[1].toLowerCase();
      group=name==="tags"||name==="tag"?tags:name==="alias"||name==="aliases"?aliases:undefined;
      group?.push(...yamlParts(def[2]));
    }else if(group){
      const item=line.match(/^\s*-\s+(.+)$/);
      if(item)group.push(clean(item[1]));else if(line.trim())group=undefined;
    }
  }
  return {tags,aliases};
}

export type Fragment =
 | {kind:"link"; text:string; link:Reference}
 | {kind:"tag"|"code"|"plain"|"strong"|"em"|"cut"|"mark"|"math"; text:string};

// Tokenize, never evaluate input as HTML, code or an external URL.
// Count escaped delimiters and code spans before recognizing a link.
const token = /\\[\\`\[\]#!*$~]|`[^`\n]+`|!?\[\[[^\[\]\n]{1,700}\]\]|\[[^\]\n]{1,500}\]\([^\s()\n]{1,800}\)|(?<![\p{L}\p{N}_/])#[\p{L}\p{N}_\p{M}-]+(?:\/[\p{L}\p{N}_\p{M}-]+)*|\*\*[^*\n]+\*\*|==[^=\n]+==|~~[^~\n]+~~|\*[^*\n]+\*|\$[^\s$\n][^$\n]{0,500}\$/gu;
function decode(s:string) {try{return decodeURIComponent(s)}catch{return s}}
export function fragments(text:string,offset=0): Fragment[] {
  const parts:Fragment[]=[];
  let at=0;
  for(const match of text.matchAll(token)){
    const raw=match[0],start=match.index!;
    if(start>at)parts.push({kind:"plain",text:text.slice(at,start)});
    at=start+raw.length;
    if(raw[0]==="\\"){parts.push({kind:"plain",text:raw.slice(1)});continue}
    if(raw.startsWith("[")||raw.startsWith("!")){
      const embed=raw[0]==="!",markdown=!(embed||raw.startsWith("[["));
      const prefix=markdown?raw.indexOf("](")+2:embed?3:2;
      const content=raw.slice(prefix,markdown?-1:-2);
      const sep=markdown?-1:content.indexOf("|");
      const target=sep<0?content:content.slice(0,sep);
      const hash=target.indexOf("#");
      const path=hash<0?target:target.slice(0,hash);
      const plain=markdown?decode(path):path;
      const name=plain.trim().replace(/\.md$/i,"");
      const heading=decode(hash<0?"":target.slice(hash+1)).trim();
      const label=(markdown?raw.slice(1,prefix-2):sep<0?"":content.slice(sep+1)).trim()||name||heading;
      if((!name&&!heading)||/^(?:[a-z][a-z0-9+.-]*:|[/\\])|[\x00-\x1f[\]|]/i.test(name)
          ||markdown&&/\.[a-z0-9]{1,5}$/i.test(path)&&!path.match(/\.md$/i)){
        parts.push({kind:"plain",text:raw});continue;
      }
      const pathStart=offset+start+prefix;
      const link={name,heading,label,embed,markdown,start:offset+start,end:offset+at,pathStart,pathEnd:pathStart+path.length};
      parts.push({kind:"link",text:raw,link});
    } else if(raw[0]==="#"){
      const valid=/[\p{L}_-]/u.test(raw);
      parts.push({kind:valid?"tag":"plain",text:valid?raw.slice(1):raw});
    }else{
      const kind=raw[0]==="`"?"code":raw[0]==="$"?"math":raw.startsWith("**")?"strong":raw.startsWith("==")?"mark":raw.startsWith("~~")?"cut":"em";
      const width=kind==="strong"||kind==="mark"||kind==="cut"?2:1;
      parts.push({kind,text:raw.slice(width,-width)});
    }
  }
  if(at<text.length)parts.push({kind:"plain",text:text.slice(at)});
  return parts;
}

export function parseNote(source:string, explicit:string[]=[]): PageInfo {
  const blocks:Block[]=[], links:Reference[]=[];
  const lines=source.split("\n"), aliases:string[]=[], tags=[...explicit];
  let p=0, todos=0, completed=0;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const start=p;
    p+=line.length+1;
    if(i===0&&line.trim()==="---"){
      const end=lines.findIndex((s,n)=>n>0 && /^(---|\.\.\.)\s*$/.test(s));
      if(end>0){
        const body=lines.slice(1,end).join("\n");
        const info=meta(body);
        aliases.push(...info.aliases);tags.push(...info.tags);
        blocks.push({kind:"meta",offset:0,text:body});
        while(i<end)p+=lines[++i].length+1;
        continue;
      }
    }
    const fence=line.match(/^ {0,3}(`{3,}|~{3,}|\$\$)\s*([^`]*)$/);
    if(fence && (fence[1]!=="$$"||!fence[2])){
      const marks=fence[1],code=marks==="$$"?"":fence[2].trim();
      const rows:string[]=[];
      while(i+1<lines.length){
        const row=lines[++i];p+=row.length+1;
        if(row.trim().startsWith(marks)&&[...row.trim()].every(c=>c===marks[0]))break;
        rows.push(row);
      }
      blocks.push({kind:marks==="$$"?"math":"fence",text:rows.join("\n"),code,offset:start});
      continue;
    }
    const h=line.match(/^ {0,3}(#{1,6})[ \t]+/);
    const task=line.match(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s*/);
    const bullet=line.match(/^\s*(?:[-*+]|\d+[.)])\s+/);
    const quote=line.match(/^ *> ?/);
    const prefix=(h||task||bullet||quote)?.[0]||"";
    const text=line.slice(prefix.length),offset=start+prefix.length;
    if(h)blocks.push({kind:"heading",level:h[1].length,text,offset});
    else if(task){
      const checked=task[1]!==" ";
      if(!checked)todos++;else completed++;
      blocks.push({kind:"task",toggle:start+prefix.indexOf("[")+1,text,offset,checked});
    }
    else if(quote)blocks.push({kind:"quote",text,offset});
    else if(bullet)blocks.push({kind:"bullet",text,offset,code:prefix.trim()});
    else if(/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line))blocks.push({kind:"rule",text:"",offset});
    else blocks.push({kind:"line",text,offset});
    if(!/[[#]/.test(text))continue;
    for(const piece of fragments(text,offset)){
      if(piece.kind==="tag")tags.push(piece.text);
      if(piece.kind==="link")links.push(piece.link);
    }
  }
  return {blocks,links,todos,completed,aliases:[...new Set(aliases.filter(Boolean))],
    tags:[...new Set(tags.map(tagKey).filter(Boolean))]};
}
export function toggleTask(body:string,offset:number){
  return body[offset-1]==="["&&body[offset+1]==="]"&&/^[ xX]$/.test(body[offset])?
    body.slice(0,offset)+(body[offset]===" "?"x":" ")+body.slice(offset+1):body;
}
function add<K,V>(map:Map<K,V[]>,k:K,v:V){
  const old=map.get(k);
  if(old)old.push(v);else map.set(k,[v]);
}
function pathName(path:string,from:string) {
  if(!/^\.\.?\//.test(path))return path;
  const stack=from.split("/").slice(0,-1);
  for(const segment of path.split("/")){
    if(segment===".."){if(!stack.length)return "";stack.pop()}
    else if(segment!==".")stack.push(segment);
  }
  return stack.join("/");
}

export type NoteEdge = { from:string; to:string; type:"link"|"paper"|"project"; via?:Reference };
export type Card = { row:Entry; info:PageInfo };
export type Network = ReturnType<typeof network>;
export function network(entries:Entry[],papers:Paper[]=[]) {
  const rows=new Map<string,Card>(), titles=new Map<string,string[]>(), aliases=new Map<string,string[]>();
  const incoming=new Map<string,NoteEdge[]>(), outgoing=new Map<string,NoteEdge[]>();
  const unresolved=new Map<string,Reference[]>(),tags=new Map<string,number>();
  const all=new Map<string,Entry>();
  for(const row of [...entries,...papers]){
    if(!row.archived&&row.id&&row.title&&(row.kind==="note"||row.kind==="meeting"||row.kind==="paper"||row.kind==="project"||row.kind==="task"))
      all.set(row.id,row);
  }
  for(const row of all.values()){
    const info=parseNote(row.note,row.tags);
    rows.set(row.id,{row,info});
    add(titles,noteKey(row.title),row.id);
    const other=new Set([...info.aliases,titlePart(row.title)].map(noteKey).filter(v=>v&&v!==noteKey(row.title)));
    for(const name of other)add(aliases,name,row.id);
    for(const tag of info.tags)tags.set(tag,1+(tags.get(tag)||0));
  }
  function resolve(name:string,from?:Entry){
    if(!name)return from?[from.id]:[];
    const path=pathName(name,from?.title||"");
    if(!path)return [];
    const key=noteKey(path);
    if(from?.title.includes("/")&&!name.includes("/")){
      const folder=noteKey(from.title.slice(0,from.title.lastIndexOf("/")+1)+name);
      const near=titles.get(folder);
      if(near)return near;
    }
    return titles.get(key)||aliases.get(key)||[];
  }
  for(const {row,info} of rows.values()){
    const targets=new Set<string>();
    function edge(to:string,type:NoteEdge["type"],via?:Reference){
      if(!rows.has(to)||row.id===to||targets.has(to))return;
      targets.add(to);
      const e={from:row.id,to,type,via};
      add(incoming,to,e);add(outgoing,row.id,e);
    }
    for(const link of info.links){
      const ids=resolve(link.name,row);
      if(ids.length===1)edge(ids[0],"link",link);
      else add(unresolved,row.id,link);
    }
    for(const paper of row.links)edge(paper,"paper");
    if(row.project)edge(row.project,"project");
  }
  return {rows, incoming, outgoing, unresolved, tags, resolve};
}

// Only rewrite parsed links which resolve to a single document. The caller
// submits the whole set in one revision-checked research.batch transaction.
export function renamed(data:Network,initial:Entry,next:Entry){
  if(!initial.id||initial.title===next.title)return [next];
  const changed=[next];
  for(const {row,info} of data.rows.values()){
    const self=row.id===initial.id;
    const source=self?next:row;
    const links=self?parseNote(next.note).links:info.links;
    if(!links.length||!source.rev)continue;
    let body=source.note;
    for(const link of [...links].reverse()){
      if(!link.name)continue;
      const targets=data.resolve(link.name,row);
      if(targets.length!==1 || targets[0]!==initial.id)continue;
      const orig=source.note.slice(link.pathStart,link.pathEnd);
      const path=next.title+(/\.md$/i.test(orig)?".md":"");
      const encoded=link.markdown?encodeURIComponent(path).replace(/%2F/g,"/").replace(/\(/g,"%28").replace(/\)/g,"%29"):path;
      body=body.slice(0,link.pathStart)+encoded+body.slice(link.pathEnd);
    }
    if(body!==source.note){
      const item={...source,note:body};
      if(self)changed[0]=item;else changed.push(item);
    }
  }
  return changed;
}

export function browse(data:Network,query:string,kind:"any"|"note"|"pinned"|"todo"|"orphan"|"broken"="any"){
  const words=query.trim().split(/\s+/);
  const selected=words.filter(w=>w.startsWith("#")&&w.length>1).map(tagKey);
  const text=words.filter(w=>!w.startsWith("#")||w.length===1).join(" ");
  const match=quickFind(text);
  const exact=noteKey(text);
  return [...data.rows.values()].filter(({row,info})=>{
    if(kind==="note"&&row.kind!=="note"&&row.kind!=="meeting" ||
       kind==="pinned"&&!row.pinned || kind==="todo"&&!info.todos ||
       kind==="orphan"&&(data.incoming.has(row.id)||data.outgoing.has(row.id))||
       kind==="broken"&&!data.unresolved.has(row.id))return false;
    if(!selected.every(tag=>info.tags.some(value=>value===tag||value.startsWith(tag+"/"))))return false;
    return !exact||match(row.title,row.author,row.note,row.topic,row.question,row.finding,row.method,row.quote,row.limits,row.action,...info.aliases,...info.tags);
  }).sort(({row:a},{row:b})=>
    (exact? Number(noteKey(b.title)===exact)-Number(noteKey(a.title)===exact):0)||
    Number(b.pinned)-Number(a.pinned)|| Number(b.kind==="note")-Number(a.kind==="note") ||
    b.updated.localeCompare(a.updated)||a.title.localeCompare(b.title));
}
export function mentions(data:Network,active:Card){
  const {row,info}=active;
  const names=[row.title,...info.aliases].map(noteKey).filter(x=>x.length>1);
  if(!names.length)return [];
  const skip=new Set([row.id,...(data.incoming.get(row.id)??[]).map(e=>e.from)]);
  const list:Entry[]=[];
  for(const {row:r,info:i} of data.rows.values()){
    if(skip.has(r.id)||!r.note)continue;
    if(i.blocks.some(b=>!["fence","meta","math"].includes(b.kind)&&fragments(b.text).some(p=>p.kind!=="code"&&p.kind!=="link"&&names.some(n=>noteKey(p.text).includes(n)))))list.push(r);
    if(list.length===16)break;
  }
  return list;
}
export function readMarkdown(name:string, text:string, day:string):Entry|undefined {
  const title=name.replace(/\\/g,"/").replace(/\.md$/i,"").trim().normalize("NFC");
  const note=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  if(!/\.md$/i.test(name)||!title||title.length>fields.title||note.length>fields.note ||
    title.split("/").some(part=>!part||part.startsWith("."))||/[\r\n\t\p{Cc}]/u.test(title)||
    /[\x00-\x08\x0b-\x1f\x7f-\x9f\ufffd]/.test(note))return;
  return {...empty("note"),type:"idea",day,title,note};
}
