import { dayStamp } from "./dateEra";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookText, CalendarDays, ChevronRight, CirclePlus, Download, FileText,
  FileUp, FolderKanban, Hash, Link2, ListChecks, Network as Nodes, NotebookPen, PanelRight,
  Pin, PinOff, Play, Search, Users, X,
} from "lucide-react";
import { Modal } from "./App";
import { t, useLanguage } from "./i18n";
import { empty, kindName, studyLink, type Entry } from "./researchData";
import { message, useDesk } from "./researchController";
import { browse, mentions, network, noteKey, toggleTask, type Card, type Reference } from "./noteNetwork";
import { NoteComposer, type Compose } from "./NoteComposer";
import { NoteImport } from "./NoteImport";
import { NotePage, excerpt } from "./NotePage";
import NoteGraph from "./NoteGraph";
import "./notes.css";

const filters=[
  ["any","전체"],["note","노트와 미팅"],["pinned","고정"],["todo","미완료"],["orphan","연결 없음"],["broken","미연결 링크"]
] as const;
const icons={note:BookText,meeting:Users,paper:FileText,project:FolderKanban,task:ListChecks} as const;
type PickKind=typeof filters[number][0];
function Icon({item}:{item:Entry}){
  const Mark=icons[item.kind as keyof typeof icons]||BookText;
  return <Mark size={15} aria-hidden/>;
}
type Route = { stack:string[]; offset:number };
const initial=(id:string):Route=>({stack:id?[id]:[],offset:id?0:-1});

export default function ConnectedNotes(){
  useLanguage();
  const {entries,all,page,save,update,busy,today,jump,setPreview,exportText,projects,study,plan}=useDesk();
  const data=useMemo(()=>network(entries,all),[entries,all]);
  const [query,search]=useState("");
  const [filter,choose]=useState<PickKind>("any");
  const [graph,map]=useState(false),[local,setLocal]=useState(false);
  const [open,panel]=useState(true);
  const [draft,edit]=useState<Compose>();
  const [importing,take]=useState(false);
  const [resolve,ask]=useState<{matches:string[];heading:string}>();
  const [error,warn]=useState("");
  const [limit,more]=useState(40);
  const [route,move]=useState(()=>initial(page.id||""));
  const [anchor,mark]=useState<{id:string;title:string}>();
  const [cursor,hover]=useState<string>();
  const rows=useMemo(()=>browse(data,query,filter),[data,query,filter]);
  const visible=useMemo(()=>query||filter!=="any"?new Set(rows.map(c=>c.row.id)):undefined,[query,filter,rows]);
  const tags=useMemo(()=>[...data.tags].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),[data]);
  const fallback=useMemo(()=>browse(data,"")[0],[data]);
  const id=route.stack[route.offset];
  const card=data.rows.get(id)||rows[0]||fallback;
  const row=card?.row;
  const reader=useRef<HTMLDivElement>(null), rail=useRef<HTMLDivElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const saving=useRef(false);
  const [suggest,reveal]=useState(false);
  const candidates=useMemo(()=>suggest&&card?mentions(data,card):[],[suggest,card,data]);
  const inLinks=data.incoming.get(row?.id)||[],outLinks=data.outgoing.get(row?.id)||[];
  const unresolved=data.unresolved.get(row?.id)||[];
  const lines=useMemo(()=>card?.info.blocks.filter(b=>b.kind==="heading")||[],[card]);
  const outgoing=useMemo(()=>outLinks.map(e=>data.rows.get(e.to)!),[data,outLinks]);
  const incoming=useMemo(()=>inLinks.map(e=>data.rows.get(e.from)!),[data,inLinks]);

  useEffect(()=>{
    move(initial(page.id||""));map(false);mark(undefined);ask(undefined);
    if (page.noteAction === "new") {reset(); fresh()}
    if (page.noteAction === "daily") {reset(); daily()}
  },[page.serial,page.id,page.noteAction]);
  useLayoutEffect(()=>{
    warn("");reveal(false);reader.current?.scrollTo(0,0);
  },[row?.id]);
  useLayoutEffect(()=>{
    if(!anchor||graph||anchor.id!==row?.id)return;
    const found=Array.from(reader.current?.querySelectorAll<HTMLElement>("[data-head]")||[])
      .find(el=>el.dataset.head===noteKey(anchor.title));
    if(found){
      found.focus({preventScroll:true});
      found.scrollIntoView({block:"nearest"});
    }else warn(t("소제목을 찾지 못했습니다."));
    mark(undefined);
  },[anchor,row?.id,graph]);
  function reset(){
    search("");choose("any");more(40);hover(undefined);
  }
  function tag(name:string){
    choose("any");search("#"+name);more(40);hover(undefined);
    rail.current?.scrollTo(0,0);
  }
  function show(key:string,title=""){
    if(!key)return;
    warn("");ask(undefined);map(false);hover(undefined);
    if(title)mark({id:key,title});else mark(undefined);
    if(key!==row?.id)reader.current?.scrollTo(0,0);
    move(prev=>{
      if(prev.stack[prev.offset]===key)return prev;
      const list=prev.stack.slice(0,prev.offset+1);
      if(!list.length && row && row.id!==key)list.push(row.id);
      const stack=[...list,key].slice(-60);
      return {stack,offset:stack.length-1};
    });
  }
  function back(step:number){
    const next=route.offset+step;
    if(next<0||next>=route.stack.length)return;
    move({...route,offset:next});map(false);mark(undefined);
  }
  // Keep a note reached through a link in view, including when new notes
  // or edited titles have reordered the library.
  useEffect(()=>{
    if(!row?.id || cursor || !rail.current)return;
    const list=rail.current;
    const index=rows.findIndex(it=>it.row.id===row.id);
    if(index<0)return;
    if(index>=limit){more(index+20);return}
    const btn=list.querySelector<HTMLElement>("[aria-pressed=true]");
    if(!btn)return;
    const area=list.getBoundingClientRect(), item=btn.getBoundingClientRect();
    if(item.top<area.top)list.scrollTop+=item.top-area.top-5;
    else if(item.bottom>area.bottom)list.scrollTop+=item.bottom-area.bottom+5;
  },[row?.id,limit]);
  function fresh(title="",body=""){
    const item={...empty("note"),type:"idea",day:today};
    edit({original:item,title,body,cursor:title?body.length:undefined});
  }
  function follow(link:Reference){
    const matches=data.resolve(link.name,row);
    if(matches.length===1){show(matches[0],link.heading);return}
    if(matches.length){ask({matches,heading:link.heading});return}
    fresh(link.name,link.heading?"## "+link.heading+"\n":"");
  }
  function daily(){
    const matches=data.resolve(today).filter(key=>data.rows.get(key)?.row.kind==="note");
    if(matches.length===1){show(matches[0]);return}
    if(matches.length){ask({matches,heading:""});return}
    fresh(today,"## "+t("오늘의 계획")+"\n- [ ] ");
  }
  async function toggle(offset:number){
    if(!row||busy||saving.current)return;
    saving.current=true;
    warn("");
    try{await save({...row,note:toggleTask(row.note,offset)})}
    catch(e){warn(message(e))}
    finally{saving.current=false}
  }
  function visit(item:Entry){
    if(item.kind==="paper")setPreview(item.id);
    else jump(item);
  }
  function snippet(source:Entry){
    const via=inLinks.find(e=>e.from===source.id)?.via;
    if(!via)return "";
    const l=source.note.lastIndexOf("\n",via.start-1);
    return source.note.slice(Math.max(l+1,via.start-35),via.start+65).split("\n")[0];
  }
  function section(label:string,cards:Card[],backlink=false){
    return cards.length?<section>
      <h4>{t(label)} <span>{cards.length}</span></h4>
      {cards.slice(0,45).map(({row:r})=><button type="button" key={r.id} onClick={()=>show(r.id)}>
        <Icon item={r}/><span>{r.title}{backlink&&snippet(r)&&<small>{snippet(r)}</small>}</span></button>)}
    </section>:null;
  }
  const q=rows.findIndex(r=>r.row.id===cursor);
  const selectedIndex=q<0?0:q;
  const pageLinks=row?[["question","연구 질문"],["method","연구 방법"],["finding","주요 결과"],["quote","인용 구절"],
    ["limits","한계"],["action","후속 작업"]].map(([key,label])=>({text:String(row[key as keyof Entry]||""),label})).filter(v=>v.text):[];
  return <section className="kn" aria-label={t("연결 노트")}>
    <div className="kn-toolbar">
      <div className="segmented" aria-label={t("보기")}>
        <button type="button" aria-pressed={!graph} onClick={()=>map(false)}><BookText size={16}/>{t("노트")}</button>
        <button type="button" aria-pressed={graph} disabled={!data.rows.size} onClick={()=>map(true)}><Nodes size={16}/>{t("연결 그래프")}</button>
      </div>
      <span className="kn-spacer"/>
      <button type="button" onClick={()=>take(true)}><FileUp size={15}/>{t("Markdown 가져오기")}</button>
      <button type="button" onClick={daily}><CalendarDays size={15}/>{t("오늘 노트")}</button>
      <button type="button" className="primary" onClick={()=>fresh()}><CirclePlus size={16}/>{t("새 노트")}</button>
    </div>
    <div className="kn-layout" data-info={open||undefined}>
      <aside className="glass kn-list">
        <div className="kn-filters">
          <div className="kn-search">
            <Search size={15} aria-hidden/>
            <input type="search" placeholder={t("제목, 본문, #태그")} aria-label={t("노트 검색")} ref={field}
              value={query} onChange={e=>{search(e.target.value);more(40);hover(undefined);rail.current?.scrollTo(0,0)}}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
                if(e.key==="Escape"){e.preventDefault();reset();return}
                if(!rows.length)return;
                if(e.key==="ArrowDown"||e.key==="ArrowUp"){
                  e.preventDefault();
                  const n=Math.max(0,Math.min(rows.length-1,selectedIndex+(e.key==="ArrowDown"?1:-1)));
                  if(n>=limit)more(n+30);
                  hover(rows[n].row.id);
                  requestAnimationFrame(()=>rail.current?.querySelector('[data-cursor]')?.scrollIntoView({block:"nearest"}));
                }
                if(e.key==="Enter"&&!e.repeat){e.preventDefault();show(rows[selectedIndex].row.id)}
              }}/>
          </div>
          <div className="kn-tools">
            <select aria-label={t("노트 필터")} value={filter} onChange={e=>{
              choose(e.target.value as PickKind);more(40);hover(undefined);rail.current?.scrollTo(0,0);
            }}>
              {filters.map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}
            </select>
            <small aria-live="polite">{rows.length.toLocaleString()}</small>
            {(query||filter!=="any")&&<button className="icon-button" type="button" aria-label={t("필터 초기화")} title={t("필터 초기화")} onClick={reset}><X size={14}/></button>}
          </div>
          {!!tags.length && <details className="kn-taglist"><summary><Hash size={13}/>{t("태그")} <small>{tags.length}</small></summary>
            <div className="kn-tags">{tags.slice(0,200).map(([name,n])=><button key={name} type="button" onClick={()=>tag(name)}>#{name} <small>{n}</small></button>)}</div>
          </details>}
        </div>
        <div className="kn-files" ref={rail}>
          {rows.slice(0,limit).map(c=>{
            const entry=c.row;
            return <button type="button" key={entry.id} aria-pressed={row?.id===entry.id} data-kind={entry.kind}
              data-cursor={entry.id===cursor||undefined} title={entry.title} onClick={()=>show(entry.id)}>
              <span><Icon item={entry}/><strong>{entry.title}</strong>{entry.pinned&&<Pin size={12}/>}</span>
              <small>{excerpt(c)||kindName(entry)}</small>
            </button>;
          })}
          {limit<rows.length&&<button className="kn-more" type="button" onClick={()=>more(v=>v+60)}>{t("더보기")}</button>}
          {!rows.length&&<div className="kn-missing">{t(data.rows.size?"검색 결과 없음":"노트 없음")}</div>}
        </div>
      </aside>
      {card&&row ? <section className="glass kn-document">
        <header className="kn-tools">
          <button type="button" className="icon-button" disabled={route.offset<=0} title={t("이전 노트")} aria-label={t("이전 노트")} onClick={()=>back(-1)}><ArrowLeft size={16}/></button>
          <button type="button" className="icon-button" disabled={route.offset>=route.stack.length-1} title={t("다음 노트")} aria-label={t("다음 노트")} onClick={()=>back(1)}><ArrowRight size={16}/></button>
          <span className="kn-category"><Icon item={row}/>{kindName(row)}</span>
          <span className="kn-spacer"/>
          <button type="button" className="icon-button" disabled={busy} aria-pressed={row.pinned}
            title={t(row.pinned?"고정 해제":"고정")} aria-label={t(row.pinned?"고정 해제":"고정")}
            onClick={()=>void update(row,{pinned:!row.pinned})}>{row.pinned?<PinOff size={16}/>:<Pin size={16}/>}</button>
          <button type="button" className="icon-button" disabled={busy}
            title={t("학습 타이머로 이동")} aria-label={t("학습 타이머로 이동")}
            onClick={()=>study({...studyLink(row,projects.get(row.project)),id:row.id})}><Play size={15}/></button>
          <button type="button" className="icon-button" disabled={busy} aria-label={t("플래너에 추가")} title={t("플래너에 추가")}
            onClick={()=>plan(row)}><CalendarDays size={15}/></button>
          {!!row.note&&<button type="button" className="icon-button" aria-label={t("Markdown 저장")} title={t("Markdown 저장")}
            onClick={()=>void exportText("md",row.note)}><Download size={16}/></button>}
          <button type="button" className="icon-button" aria-label={t("연결 정보")} title={t("연결 정보")} aria-pressed={open}
            onClick={()=>panel(v=>!v)}><PanelRight size={16}/></button>
        </header>
        {error&&<div role="alert" className="kn-error">{error}</div>}
        {graph?<NoteGraph data={data} center={row.id} go={show} filter={visible} local={local} setLocal={setLocal}/>:
          <div className="kn-scroll" ref={reader}>
            <article>
              <h2>{row.title}</h2>
              <div className="kn-byline">
                {(row.day||row.updated)&&<time>{dayStamp(row.day||row.updated.slice(0,10))}</time>}
                {row.author&&<span>{row.author}</span>}
                {(row.kind==="note"||row.kind==="meeting") && <button type="button" onClick={()=>edit({original:row})}>
                  <NotebookPen size={14}/>{t("노트 편집")}</button>}
                <button type="button" onClick={()=>visit(row)}>{t(row.kind==="paper"?"논문 열기":"상세 보기")}<ChevronRight size={14}/></button>
              </div>
              {!!card.info.tags.length&&<div className="kn-tags">{card.info.tags.map(v=><button type="button" key={v} onClick={()=>tag(v)}>#{v}</button>)}</div>}
              {!!row.note&&<NotePage card={card} data={data} tag={tag} jump={follow} toggle={busy||!row.rev?undefined:toggle}/>}
              {pageLinks.map(({text,label})=><div key={label} className="kn-property"><h4>{t(label)}</h4><p>{text}</p></div>)}
              {!row.note&&!pageLinks.length&&row.kind==="note"&&<button className="kn-start" type="button"
                onClick={()=>edit({original:row})}>{t("내용 작성")}</button>}
            </article>
          </div>}
      </section> : <section className="glass kn-empty">
        <div className="kn-demo" aria-hidden><span><BookText size={26}/></span><span><FileText size={23}/></span><Nodes size={42}/></div>
        <h2>{t("연결 노트")}</h2>
        <p>{t("[[제목]]으로 노트를 연결하세요.")}</p>
        <button className="primary" type="button" onClick={()=>fresh()}>{t("첫 노트 쓰기")}</button>
      </section>}
      {open&&card&&<aside className="glass kn-rail" aria-label={t("연결 정보")}>
        {!!lines.length&&<section>
          <h4>{t("목차")}</h4>
          {lines.slice(0,70).map(b=><button key={b.offset} type="button" style={{paddingLeft:8+6*((b.level||1)-1)}}
            onClick={()=>{map(false);mark({id:row.id,title:b.text});warn("")}}><span>{b.text}</span></button>)}
        </section>}
        {section("역링크",incoming,true)}
        {section("보내는 링크",outgoing)}
        {!!unresolved.length&&<section><h4>{t("미연결 링크")} <span>{unresolved.length}</span></h4>
          {unresolved.slice(0,32).map(link=><button type="button" key={link.start} onClick={()=>follow(link)}>
            <Link2 size={14}/><span>{link.name}</span></button>)}
        </section>}
        {!lines.length&&!incoming.length&&!outgoing.length&&!unresolved.length&&<p>{t("연결된 노트 없음")}</p>}
        <section>
          <button type="button" className="kn-scan" aria-expanded={suggest} onClick={()=>reveal(!suggest)}>
            <Search size={15}/>{t("본문에서 언급 찾기")}</button>
          {suggest&&(!candidates.length?<p>{t("검색 결과 없음")}</p>:candidates.map(entry=>
            <button key={entry.id} type="button" onClick={()=>show(entry.id)}><Icon item={entry}/><span>{entry.title}</span></button>))}
        </section>
      </aside>}
    </div>
    {draft&&<NoteComposer network={data} draft={draft} close={()=>edit(undefined)} saved={key=>{reset();show(key)}}/>}
    {importing&&<NoteImport data={data} close={()=>take(false)} select={key=>{reset();show(key)}}/>}
    {resolve&&<Modal title={t("문서 선택")} className="kn-disambiguate" onClose={()=>ask(undefined)}>
      {resolve.matches.map(id=>data.rows.get(id)).filter((c):c is Card=>!!c).map(c=>
        <button type="button" key={c.row.id} onClick={()=>show(c.row.id,resolve.heading)}>
          <span>{kindName(c.row)} / {c.row.title}</span><small>{dayStamp(c.row.day)} {excerpt(c)}</small></button>)}
    </Modal>}
  </section>;
}
