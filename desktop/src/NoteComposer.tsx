import { useEffect, useMemo, useRef, useState } from "react";
import { Bold, Braces, CheckSquare, Columns2, Eye, Heading2, Highlighter, Link2, PenLine, Quote, Save } from "lucide-react";
import { Modal, useAutoSave, useCalix, useDraftExit } from "./App";
import { t } from "./i18n";
import { record, fields, tagList, type Entry } from "./researchData";
import { message, useDesk } from "./researchController";
import { noteKey, parseNote, renamed, type Network } from "./noteNetwork";
import { NotePage } from "./NotePage";
import { quickFind } from "./quickFind";

const tools=[
  [Heading2,"소제목","## ","",true],
  [Bold,"굵게","**","**",false],
  [Highlighter,"형광펜","==","==",false],
  [Quote,"인용","> ","",true],
  [CheckSquare,"할 일","- [ ] ","",true],
  [Link2,"문서 연결","[[","]]",false],
  [Braces,"코드","`","`",false],
] as const;
const tabs=[["write","작성",PenLine],["split","나란히 보기",Columns2],["read","미리보기",Eye]] as const;
export type Compose = {original:Entry; title?:string; body?:string; cursor?:number};
export function NoteComposer({draft,network,close,saved}:{
  draft:Compose;network:Network;close:()=>void;saved:(id:string)=>void;
}){
  const {batch,save}=useDesk();
  const {draft:guard}=useCalix();
  const [original,setOriginal]=useState(draft.original);
  const [title,setTitle]=useState(draft.title??original.title);
  const [body,setBody]=useState(draft.body??original.note);
  const [tags,changeTags]=useState(original.tags.join(", "));
  const [mode,modeTo]=useState<"read"|"split"|"write">("write");
  const [sync,setSync]=useState(true);
  const [err,error]=useState("");
  const [saving,setSaving]=useState(false);
  const [caret,at]=useState<number>();
  const [pick,select]=useState(0);
  const composing=useRef(false);
  const editor=useRef<HTMLTextAreaElement>(null);
  const waiting=useRef<Promise<void>|null>(null);
  const inputTag=tags===original.tags.join(", ")?original.tags:tagList(tags).map(v=>v.replace(/^#+/,""));
  const dirty=title!==original.title || body!==original.note || tags!==original.tags.join(", ");
  const next={...original,title:title.trim(),note:body,tags:inputTag};
  const info=useMemo(()=>parseNote(body),[body]);
  const rename=!!original.id && original.title!==next.title;
  const edits=useMemo(()=>rename&&sync?renamed(network,original,next):[next],
    [original,title,body,tags,network,sync,rename]);
  const exit=useDraftExit(close,()=>dirty,saving);
  const invalid=!next.title?"제목을 입력하세요.":
    next.title!==original.title&&network.resolve(next.title).some(id=>id!==original.id)?"같은 제목이 있습니다. 다른 제목을 입력하세요.":
    next.title!==original.title&&/[\[\]|#\n\r]/.test(next.title)?"제목에 대괄호, 세로줄, 우물정자는 쓸 수 없습니다.":
    inputTag.length>18||inputTag.some(v=>!v||v.length>40)?"태그는 각 40자 이내, 최대 18개입니다.":
    edits.length>120||edits.some(v=>v.note.length>fields.note)?"연결된 노트가 길거나 많습니다. 링크를 먼저 정리하세요.":"";
  useEffect(()=>{
    if(draft.cursor===undefined)return;
    const el=editor.current;
    if(!el)return;
    el.focus();
    el.setSelectionRange(draft.cursor,draft.cursor);
    el.scrollTop=el.scrollHeight;
  },[draft.cursor]);

  const suggestAt=caret===undefined?undefined:body.slice(0,caret).match(/(?:^|[^\\])\[\[([^\[\]\n|#]{0,150})$/);
  const needle=suggestAt?.[1];
  const options=useMemo(()=>{
    if(needle===undefined)return [];
    const match=quickFind(needle);
    return [...network.rows.values()].filter(c=>c.row.id!==original.id&&!/[\[\]|#]/.test(c.row.title)&&
      match(c.row.title,...c.info.aliases)).sort((a,b)=>
        Number(noteKey(b.row.title).startsWith(noteKey(needle)))-Number(noteKey(a.row.title).startsWith(noteKey(needle)))||
        Number(b.row.pinned)-Number(a.row.pinned)||b.row.updated.localeCompare(a.row.updated)).slice(0,7);
  },[needle,original.id,network]);
  const current=options.length?pick%options.length:0;
  const position=(n?:number)=>{at(n);select(0)};
  useEffect(()=>{
    if(!options.length)return;
    editor.current?.parentElement?.querySelector(".kn-suggest [aria-pressed=true]")?.scrollIntoView({block:"nearest"});
  },[current,options]);

  // Use the native text editing transaction for undo on WebView2. Fall back
  // to a range replacement when the OS text service does not support it.
  function replace(start:number,end:number,value:string,a:number,b=a){
    const el=editor.current;
    if(!el||saving)return;
    el.focus();
    el.setSelectionRange(start,end);
    const expected=el.value.slice(0,start)+value+el.value.slice(end);
    if(expected.length>fields.note)return;
    try{ document.execCommand("insertText",false,value); }catch{/* fallback below */}
    if(el.value!==expected)el.value=expected;
    setBody(expected);
    el.setSelectionRange(a,b);position(a===b?a:undefined);error("");
  }
  function insert(before:string,after:string,line:boolean){
    const el=editor.current;if(!el)return;
    const start=el.selectionStart,end=el.selectionEnd;
    const pre=(line&&start>0&&body[start-1]!=="\n"?"\n":"")+before;
    const text=body.slice(start,end);
    replace(start,end,pre+text+after,start+pre.length,start+pre.length+text.length);
  }
  function link(value:string){
    if(caret===undefined||needle===undefined)return;
    const start=caret-needle.length;
    const end=body.slice(caret).startsWith("]]")?caret+2:caret;
    replace(start,end,value+"]]",start+value.length+2);
    position();
  }
  function commit(done=false):Promise<void>{
    if(waiting.current)return waiting.current;
    if((!dirty&&original.id)||(!dirty&&!done)){if(done)close();return Promise.resolve()}
    if(invalid){error(t(invalid));return Promise.reject(new Error(t(invalid)))}
    setSaving(true);error("");
    const task=(async()=>{
      try{
        const item=edits.length===1?await save(record(edits[0])):(await batch(edits))[0];
        setOriginal(item);setTitle(item.title);setBody(item.note);changeTags(item.tags.join(", "));position();
        saved(item.id);
        if(done)close();
      }catch(err){error(message(err));throw err}
      finally{waiting.current=null;setSaving(false)}
    })();
    waiting.current=task;
    return task;
  }
  // Keep the original revision until the engine commits. A stale update or
  // an invalid title therefore never loses the visible source.
  const latest=useRef(commit);
  latest.current=commit;
  useEffect(()=>{
    const flush=()=>latest.current(false);
    const prior=guard.current;
    guard.current=flush;
    return ()=>{if(guard.current===flush)guard.current=prior};
  },[guard]);
  useAutoSave(async()=>{
    if(dirty&&!saving&&!invalid&&!rename&&!composing.current&&document.activeElement!==editor.current)
      await commit();
  },dirty);
  const write=mode!=="read";
  return <>
    <Modal wide title={t(original.id?"노트 편집":"새 노트")} className="kn-dialog"
      beforeClose={()=>!waiting.current&&exit.beforeClose()} onClose={close}
      headerActions={<div className="segmented" aria-label={t("보기")}>
        {tabs.map(([v,label,Icon])=><button key={v} type="button" title={t(label)}
          aria-label={t(label)} aria-pressed={mode===v} onClick={()=>{position();modeTo(v)}}>
          <Icon size={15}/><span>{t(label)}</span>
        </button>)}
      </div>}>
      <form className="kn-compose" onSubmit={e=>{e.preventDefault();void commit(true).catch(()=>{})}}
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing||e.altKey||e.shiftKey||!(e.ctrlKey||e.metaKey))return;
          const key=e.key.toLowerCase();
          if(key==="s"||key==="enter"){
            e.preventDefault();if(!e.repeat)void commit(key==="enter").catch(()=>{});
          }else if(e.target===editor.current&&(key==="b"||key==="k")){
            e.preventDefault();if(!e.repeat)insert(key==="b"?"**":"[[",key==="b"?"**":"]]",false);
          }
        }}>
        <input className="kn-title" placeholder={t("제목")} aria-label={t("제목")} value={title} readOnly={saving}
          maxLength={fields.title} data-initial-focus={!title?"":undefined}
          onChange={e=>{setTitle(e.target.value);error("")}} onKeyDown={e=>{
            if(!e.nativeEvent.isComposing&&e.key==="Enter"&&!e.ctrlKey&&!e.metaKey){e.preventDefault();editor.current?.focus()}
          }}/>
        {write && <div className="kn-format" role="group" aria-label={t("서식")}>
          {tools.map(([Icon,label,start,end,line])=><button type="button" className="icon-button" aria-label={t(label)}
            key={label} disabled={saving} title={t(label)+(label==="문서 연결"?"  Ctrl + K":label==="굵게"?"  Ctrl + B":"")}
            onMouseDown={e=>e.preventDefault()} onClick={()=>insert(start,end,line)}>
            <Icon size={16}/>
          </button>)}
          <input maxLength={780} aria-label={t("태그")} placeholder={t("태그 (쉼표로 구분)")} value={tags} readOnly={saving}
            onChange={e=>{changeTags(e.target.value);error("")}}/>
        </div>}
        <div className="kn-columns" data-mode={mode}>
          {write && <div className="kn-input">
            <textarea ref={editor} maxLength={fields.note} value={body} placeholder={t("노트 본문")} aria-label={t("노트 본문")}
              data-initial-focus={title?"":undefined} readOnly={saving} spellCheck={false}
              onChange={e=>{setBody(e.target.value);error("");position(e.target.selectionStart)}}
              onClick={e=>position(e.currentTarget.selectionStart===e.currentTarget.selectionEnd?e.currentTarget.selectionStart:undefined)}
              onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||composing.current||e.ctrlKey||e.altKey||e.metaKey)return;
                if(!options.length)return;
                if(e.key==="Escape"){e.preventDefault();e.stopPropagation();position()}
                if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();select((current+options.length+(e.key==="ArrowUp"?-1:1))%options.length)}
                if(e.key==="Enter"||e.key==="Tab"&&!e.shiftKey){e.preventDefault();if(!e.repeat)link(options[current].row.title)}
              }}
              onKeyUp={e=>{
                if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key))position(e.currentTarget.selectionStart);
              }}/>
            {!!options.length && <div className="kn-suggest" role="group" aria-label={t("문서 선택")}>
              {options.map((card,i)=><button type="button" key={card.row.id} aria-pressed={i===current}
                onMouseDown={e=>e.preventDefault()} onClick={()=>link(card.row.title)}>
                <Link2 size={14}/><span>{card.row.title}</span>
              </button>)}
            </div>}
          </div>}
          {mode!=="write"&&<div className="kn-preview"><NotePage card={{row:next,info}} data={network}/></div>}
        </div>
        {rename&&network.incoming.get(original.id)?.some(v=>v.via)&&
          <label className="kn-rename"><input type="checkbox" checked={sync} onChange={e=>setSync(e.target.checked)}/>
            {t("이 노트를 가리키는 링크도 수정")}</label>}
        {err&&<div className="kn-error" role="alert">{err}</div>}
        <div className="kn-save">
          <small role="status">{saving?t("저장 중"):dirty?t("저장 전"):original.id?t("저장됨"):""}</small>
          <span>{body.length.toLocaleString()} / 12,000</span>
          <button type="button" onClick={exit.cancel} disabled={saving}>{t("취소")}</button>
          <button type="submit" className="primary" title={t("저장")+"  Ctrl + Enter"} disabled={saving}>
            <Save size={15}/>{t("저장")}
          </button>
        </div>
      </form>
    </Modal>
    {exit.confirmation}
  </>;
}
