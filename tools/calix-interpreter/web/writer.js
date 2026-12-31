import { trn, uiLocale } from "./language-ui.js";
import { $, el, input, select, button, glyph, define, reason } from "./ui.js";
import { saveNew, stem, size } from "./files.js";
import { askDiscard } from "./page-editor.js";
import { Editor } from "./writer-engine.js";
import { extensions, actions, findMatches } from "./writer-kit.js";
import { mdDoc, MAX_EDIT, readForWriting } from "./writer-model.js";
import { makeFile, markdown } from "./writer-output.js";

const formats=[["docx","Word (.docx)"],["md","Markdown (.md)"],["txt",trn("텍스트 (.txt)")],["epub",trn("전자책 (.epub)")]];
const fontOptions=[["",trn("기본 글꼴")],["Malgun Gothic",trn("맑은 고딕")],["Batang",trn("바탕")],["Georgia","Georgia"],["Consolas","Consolas"]];
const sizes=[["",trn("크기")],...[8,9,10,11,12,13,14,16,18,20,22,24,28,32,36,40,48].map(v=>[v+"pt",v+" pt"])];
const hOptions=[["0",trn("본문")],...[1,2,3,4,5,6].map(v=>[String(v),trn("제목 {0}", v)])];
const statusFor=kind=>({
  pdf:trn("현재 쪽의 텍스트  /  원래 배치는 페이지 수정에서 편집"),
  epub:trn("본문 편집  /  이미지와 원본 레이아웃 제외"),
  docx:trn("본문과 표  /  이미지와 복잡한 서식 제외"),
  md:trn("원문 모드에서 Markdown 문법 보존"),
  txt:trn("텍스트에는 글자 서식이 저장되지 않습니다."),
})[kind]||trn("새 문서");
const name=(node,title)=>{node.ariaLabel=title;node.title=title;return node};
function option(id,caption,items,value,fn){
  const opt=define(name(select(items,value),caption),"w-"+id);
  opt.onchange=()=>fn(opt.value,opt);
  return opt;
}
function separator(){return el("i","w-break")}
const group=(...kids)=>{const node=el("div","w-block");node.append(...kids);return node};
function setChoice(node,value){if([...node.options].some(o=>o.value===value))node.value=value;else node.selectedIndex=0;}
export async function openWriter(ctx,state) {
  const kind=ctx?(ctx.view.flow?ctx.view.pdf.kind:"pdf"):"";
  const original=ctx?.info.name;
  const firstName=original?stem(original)+(kind==="pdf"?trn("-{0}쪽", ctx.view.current):trn("-편집")):trn("새 문서");
  const dialog=define(el("dialog"),"writer-pane");
  dialog.ariaLabel=trn("본문 편집");
  const header=el("section","w-top"), bar=el("section","w-tools"),status=el("footer","w-status");
  const body=el("section","w-scroll"), paper=define(el("div","w-page"),"w-page");
  const draft=define(name(el("textarea","w-raw"),trn("Markdown 원문")),"w-raw");
  draft.spellcheck=false;
  draft.hidden=true;
  const note=el("span","w-note"), count=el("output","w-count"), dirty=el("span","w-dirty");
  note.role="status";
  const title=define(name(input(trn("문서 이름"),firstName),trn("파일 이름")),"w-title");
  title.dir="auto";
  title.maxLength=86;
  const format=define(name(select(formats,kind&&kind!=="pdf"?kind:"docx"),trn("저장 형식")),"w-format");
  const write=define(button(trn("사본 저장"),save,"primary"),"w-save");
  write.title=trn("사본 저장  Ctrl S");
  const source=define(button(trn("원문"),toggleSource),"w-source");
  source.title=trn("Markdown 원문");
  const back=define(glyph("x",trn("편집 닫기"),leave),"w-exit");
  const print=define(glyph("print",trn("인쇄 또는 PDF로 저장  Ctrl P"),printDoc),"w-print");
  const magnifier=define(glyph("search",trn("찾기 및 바꾸기  Ctrl F"),openSearch),"w-find");
  const search=el("section","w-find-bar");
  search.hidden=true;
  const query=define(name(input(trn("찾기")),trn("찾을 내용")),"w-query"), replace=define(name(input(trn("바꿀 내용")),trn("바꿀 내용")),"w-replace");
  const total=el("output","w-matches");
  const undo=define(name(button("↶",()=>editor.chain().focus().undo().run()),trn("실행 취소  Ctrl Z")),"w-undo");
  const redo=define(name(button("↷",()=>editor.chain().focus().redo().run()),trn("다시 실행  Ctrl Y")),"w-redo");
  let editor, changed=false, saving=false, editingSource=false, loading=true, countTimer=0;
  let verbatim=kind==="md"?ctx.view.pdf.source:undefined;
  let sourceBefore, switched=false;
  const toggles=[];
  const indicator=(text,problem=false)=>{
    note.textContent=text;note.title=text;note.classList.toggle("issue",problem);
  };
  function changedState(val){
    changed=val;
    dirty.textContent=changed?trn("편집 중"):"";
    if(changed&&note.dataset.saved){delete note.dataset.saved;indicator(statusFor(kind))}
  }
  function edit(){
    changedState(true);
    verbatim=undefined;
    clearTimeout(countTimer);
    countTimer=setTimeout(refreshCount,180);
  }
  function refreshCount(){
    if(loading)return;
    const data=editingSource?draft.value:editor.state.doc.textContent;
    count.textContent=trn("{0}자", data.length.toLocaleString(uiLocale));
    if(data.length>MAX_EDIT)indicator(trn("160만 자 이하로 줄여서 저장하세요."),true);
  }
  function updateBar(){
    if(!editor||loading||editingSource||editor.isDestroyed)return;
    if(editor.view.composing)return;
    for(const [node,mark] of toggles){
      node.setAttribute("aria-pressed",String(editor.isActive(mark)));
    }
    setChoice(heading,String(editor.getAttributes("heading").level||0));
    const active=editor.getAttributes("textStyle");
    setChoice(font,active.fontFamily||"");
    setChoice(sizeInput,active.fontSize||"");
    color.value=/^#[0-9a-f]{6}$/i.test(active.color)?active.color:"#243252";
    const block=editor.getAttributes(editor.isActive("heading")?"heading":"paragraph");
    setChoice(align,block.textAlign||"left");
    setChoice(line,String(block.lineHeight||""));
    undo.disabled=!editor.can().undo();redo.disabled=!editor.can().redo();
    const inTable=editor.isActive("table");
    for(const item of table.options)if(item.value)item.disabled=item.value==="insert"?inTable:!inTable;
  }
  function mark(id,label,caption,action,icon){
    const buttonNode=define(name(button(label,()=>editor.chain().focus()[action]().run(),"w-mark",icon),caption),"w-"+id);
    buttonNode.onmousedown=e=>e.preventDefault();
    toggles.push([buttonNode,id]);
    return buttonNode;
  }
  function paragraphStyle(attrs){
    editor.chain().focus().updateAttributes("paragraph",attrs).updateAttributes("heading",attrs).run();
  }
  const heading=option("heading",trn("문단 스타일"),hOptions,"0",v=>{
    const chain=editor.chain().focus();
    if(Number(v))chain.setHeading({level:Number(v)}).run();else chain.setParagraph().run();
  });
  const font=option("font",trn("글꼴"),fontOptions,"",v=>{
    const chain=editor.chain().focus();(v?chain.setFontFamily(v):chain.unsetFontFamily()).run();
  });
  const sizeInput=option("size",trn("글자 크기"),sizes,"",v=>{
    const chain=editor.chain().focus();(v?chain.setFontSize(v):chain.unsetFontSize()).run();
  });
  const align=option("align",trn("정렬"),[["left",trn("왼쪽 정렬")],["center",trn("가운데 정렬")],["right",trn("오른쪽 정렬")],["justify",trn("양쪽 정렬")]],"left",textAlign=>paragraphStyle({textAlign}));
  const line=option("leading",trn("줄 간격"),[["",trn("줄 간격")],...[1,1.35,1.5,1.8,2].map(v=>[v+"",trn("{0}배", v)])],"",v=>paragraphStyle({lineHeight:Number(v)||null}));
  const table=option("table",trn("표"),[["",trn("표")],["insert",trn("3 × 3 삽입")],["row",trn("아래에 행 추가")],["col",trn("오른쪽에 열 추가")],["dropRow",trn("행 삭제")],["dropCol",trn("열 삭제")],["remove",trn("표 삭제")]],"",(v,s)=>{
    s.value="";
    if(!v)return;
    if(v==="insert")actions.insert(editor);
    else { editor.commands.focus();actions[v](editor.state,editor.view.dispatch) }
    updateBar();
  });
  const color=define(name(input("","#243252","color"),trn("글자 색")),"w-color");
  color.onchange=()=>editor.chain().focus().setColor(color.value).run();
  const clear=define(name(button(trn("서식 지우기"),()=>editor.chain().focus().unsetAllMarks().clearNodes().run()),trn("서식 지우기")),"w-clear");
  const findBtn=button(trn("바꾸기"),()=>sub(false)), allBtn=button(trn("모두 바꾸기"),()=>sub(true));
  search.append(query,total,glyph("up",trn("이전 일치"),()=>moveMatch(-1)),glyph("down",trn("다음 일치"),()=>moveMatch(1)),replace,findBtn,allBtn,glyph("x",trn("찾기 닫기"),closeSearch));
  query.maxLength=500;replace.maxLength=5000;
  query.oninput=()=>moveMatch(0);
  bar.append(group(undo,redo),separator(),group(heading,font,sizeInput),separator(),
    group(mark("bold","B",trn("굵게  Ctrl B"),"toggleBold"),mark("italic","I",trn("기울임  Ctrl I"),"toggleItalic"),
      mark("underline","U",trn("밑줄  Ctrl U"),"toggleUnderline"),mark("strike","S",trn("취소선"),"toggleStrike"),color,
      mark("code","<>",trn("인라인 코드"),"toggleCode")),
    separator(),group(align,line),separator(),
    group(mark("bulletList","",trn("글머리 기호"),"toggleBulletList","list"),mark("orderedList","1.",trn("번호 매기기"),"toggleOrderedList"),
      mark("blockquote","",trn("인용"),"toggleBlockquote","quote"),table,clear));
  const ident=el("strong","w-label",ctx?trn("본문 편집"):trn("문서 작성"));
  header.append(ident,title,dirty,source,magnifier,print,format,write,back);
  status.append(note,count);body.append(paper,draft);
  dialog.append(header,bar,search,body,status);
  // Restore the document selection before the next keystroke, even within the same frame.
  bar.addEventListener("change",event=>{
    if(event.target instanceof HTMLSelectElement && editor && !editingSource && !loading && !saving)
      editor.view.focus();
  });
  function currentDoc(){
    return editingSource&&draft.value!==sourceBefore?mdDoc(draft.value):editor.getJSON();
  }
  function closeSearch(){
    search.hidden=true;
    if(!editor)return;
    if(editingSource)draft.focus();else editor.commands.focus();
  }
  function toggleSource() {
    if(saving||loading)return;
    try{
      if(!editingSource) {
        sourceBefore=verbatim??markdown(editor.getJSON());
        draft.value=sourceBefore;
        draft.setSelectionRange(0,0);
      } else if(sourceBefore!==draft.value) {
        const doc=mdDoc(draft.value);
        editor.commands.setContent(doc,{errorOnInvalidContent:true,emitUpdate:false});
        verbatim=draft.value;
      }
      editingSource=!editingSource;
      draft.hidden=!editingSource;paper.hidden=editingSource;
      bar.hidden=editingSource;
      source.textContent=editingSource?trn("서식"):trn("원문");
      source.ariaPressed=String(editingSource);
      source.title=editingSource?trn("서식 편집"):trn("Markdown 원문");
      if(editingSource)format.value="md";
      closeSearch();refreshCount();updateBar();
      indicator(editingSource?trn("Markdown 원문"):statusFor(kind));
    }catch(e){indicator(reason(e,trn("원문을 변환할 수 없습니다.")),true)}
  }
  draft.oninput=()=>{changedState(true);clearTimeout(countTimer);countTimer=setTimeout(refreshCount,180)};
  function openSearch(){
    if(loading||saving)return;
    const {from,to}=editor.state.selection;
    const selected=editingSource?draft.value.slice(draft.selectionStart,draft.selectionEnd):editor.state.doc.textBetween(from,to,"\n");
    if(selected&&selected.length<300&&!selected.includes("\n"))query.value=selected;
    search.hidden=false;query.focus();query.select();
    if(query.value)moveMatch(0);
  }
  function matches(){
    if(!editingSource)return findMatches(editor.state.doc,query.value);
    const result=[],text=draft.value,s=query.value;
    if(s)for(let i=text.indexOf(s);i>=0&&result.length<=10000;i=text.indexOf(s,i+s.length))result.push({from:i,to:i+s.length});
    return result;
  }
  function moveMatch(dir) {
    const all=matches(),n=all.length;
    if(!n){total.textContent=query.value?trn("0건"):"";return}
    const pos=editingSource?draft.selectionStart:editor.state.selection.from;
    let i=dir<0?all.findLastIndex(v=>v.from<pos):all.findIndex(v=>dir===0?v.from>=pos:v.from>pos);
    if(i<0)i=dir<0?n-1:0;
    const row=all[i];
    if(editingSource){
      const focus=document.activeElement;
      draft.focus();draft.setSelectionRange(row.from,row.to);draft.blur();draft.focus();
      if(search.contains(focus))focus.focus();
    }else editor.chain().setTextSelection(row).scrollIntoView().run();
    total.textContent=(i+1)+" / "+(n>10000?"10000+":n);
  }
  function sub(all) {
    if(loading||saving||!query.value)return;
    const rows=matches();
    if(!rows.length){total.textContent=trn("0건");return}
    const {from,to}=editingSource?{from:draft.selectionStart,to:draft.selectionEnd}:editor.state.selection;
    const targets=all?rows:rows.filter(v=>v.from===from&&v.to===to);
    if(!targets.length){moveMatch(0);return}
    if(targets.length>10000||targets.length*(replace.value.length-query.value.length)+(editingSource?draft.value.length:editor.state.doc.content.size)>MAX_EDIT){
      indicator(trn("치환 범위를 줄이세요."),true);return;
    }
    if(editingSource){
      if(all)draft.value=draft.value.replaceAll(query.value,()=>replace.value);
      else draft.setRangeText(replace.value,from,to,"end");
      changedState(true);refreshCount();
    }else{
      const {tr}=editor.state;
      for(const row of targets.reverse())tr.insertText(replace.value,row.from,row.to);
      editor.view.dispatch(tr);
    }
    moveMatch(0);indicator(trn("{0}건 변경", targets.length.toLocaleString(uiLocale)));
  }
  function blocked(v){
    saving=v;
    for(const item of [body,bar,header,search])item.inert=v;
    write.disabled=v;
  }
  async function save(){
    if(saving||loading)return;
    const focus=document.activeElement;
    const position=focus===draft?[draft.selectionStart,draft.selectionEnd,draft.selectionDirection]:null;
    blocked(true);
    indicator(trn("저장 중"));
    try{
      const type=format.value;
      const filename=title.value.replace(/[/\\:*?"<>|\u0000-\u001f]+/g,"-").trim().replace(/[. ]+$/,"")||trn("새 문서");
      const literal=editingSource?draft.value:verbatim;
      if((literal?.length||editor.state.doc.textContent.length)>MAX_EDIT)throw Error(trn("문서 길이가 160만 자를 넘습니다."));
      if(!editor.state.doc.textContent.trim()&&!literal?.trim())throw Error(trn("내용을 입력하세요."));
      const doc=editingSource&&type==="md"?null:currentDoc();
      const bytes=makeFile(doc,type,filename,literal);
      if(!bytes.length)throw Error(trn("저장할 본문이 없습니다."));
      const saved=await saveNew(filename+"."+type,bytes);
      if(!saved){indicator(trn("저장 취소"));return}
      changedState(false);
      indicator(trn("저장 완료  /  {0}  /  {1}", type.toUpperCase(), size(bytes.length)));
      note.dataset.saved="yes";
    }catch(e){indicator(reason(e,trn("저장하지 못했습니다. 다른 이름으로 다시 시도하세요.")),true)}
    finally{
      blocked(false);
      if(dialog.open && !editor.isDestroyed){
        if(focus===editor.view.dom)editor.view.focus();
        else if(position){draft.focus({preventScroll:true});draft.setSelectionRange(...position);}
        else if(dialog.contains(focus))focus.focus({preventScroll:true});
      }
    }
  }
  function printDoc() {
    if(saving||loading)return;
    if(editingSource)toggleSource();
    if(editingSource)return;
    const output=$("print-pages");
    const bodyCopy=editor.view.dom.cloneNode(true);
    bodyCopy.removeAttribute("contenteditable");bodyCopy.removeAttribute("tabindex");
    bodyCopy.className="w-text w-print";
    bodyCopy.querySelectorAll(".selectedCell").forEach(c=>c.classList.remove("selectedCell"));
    output.replaceChildren(bodyCopy);
    const done=()=>{if(bodyCopy.parentNode===output)output.replaceChildren()};
    window.addEventListener("afterprint",done,{once:true});
    try{window.print()}catch{done();indicator(trn("인쇄 창을 열 수 없습니다."),true)}
  }
  async function leave(){
    if(saving)return false;
    if(changed&&!(await askDiscard(trn("저장하지 않은 편집 내용을 버릴까요?"))))return false;
    if(dialog.open)dialog.close();
    return true;
  }
  dialog.oncancel=e=>{e.preventDefault();if(!search.hidden)closeSearch();else leave()};
  dialog.onkeydown=e=>{
    if(e.isComposing)return;
    const key=e.key.toLowerCase();
    if(e.key==="Enter"&&search.contains(e.target)&&(e.target===query||e.target===replace)){
      e.preventDefault();
      if(e.target===query)moveMatch(e.shiftKey?-1:1);else sub(false);
      return;
    }
    if(!(e.ctrlKey||e.metaKey))return;
    const fn={s:save,p:printDoc,h:openSearch,f:openSearch}[key];
    if(fn){e.preventDefault();fn()}
  };
  dialog.ondrop=e=>e.preventDefault();
  document.body.append(dialog);
  const end=new Promise(r=>dialog.onclose=()=>{
    clearTimeout(countTimer);
    editor?.destroy();dialog.remove();r();
  });
  dialog.showModal();
  state.confirmExit=leave;
  bar.inert=true;
  indicator(trn("문서 불러오는 중"));
  try{
    let doc;
    try{doc=await readForWriting(ctx)}catch(e){
      if(!ctx?.view.flow||!ctx.view.pdf.chapters.length||e?.code !== "edit-limit")throw e;
      doc=await readForWriting(ctx,true);
      verbatim=undefined;switched=true;
    }
    if(!dialog.open)return end;
    editor=new Editor({
      element:paper,content:doc,extensions:extensions(),injectCSS:false,autofocus:false,
      enableContentCheck:true,
      onContentError:()=>{throw Error(trn("문서 구조를 읽지 못했습니다."))},
      editorProps:{
        attributes:{class:"w-text",spellcheck:"false","aria-label":trn("편집 본문"),role:"textbox","aria-multiline":"true"},
        handlePaste:(view,event)=>{
          event.preventDefault();
          const text=event.clipboardData?.getData("text/plain");
          if(!text)return true;
          if(text.length+view.state.doc.content.size>MAX_EDIT||text.split("\n").length>40000){
            indicator(trn("붙여넣을 내용을 줄이세요."),true);return true;
          }
          // Never parse untrusted clipboard HTML.
          const lines=text.replace(/\r\n?/g,"\n").split("\n");
          if(lines.length===1||view.state.selection.$from.parent.type.spec.code)view.dispatch(view.state.tr.insertText(text).scrollIntoView());
          else editor.commands.insertContent(lines.map(line=>({type:"paragraph",content:line?[{type:"text",text:line}]:[]})));
          return true;
        },
        handleDrop:()=>true,
      },
      onUpdate:edit,onSelectionUpdate:updateBar,onTransaction:({transaction})=>{if(transaction.docChanged||transaction.storedMarksSet)queueMicrotask(updateBar)},
    });
    loading=false;bar.inert=false;
    indicator(switched?trn("장 단위 편집  /  현재 장만 불러왔습니다."):statusFor(kind));
    if(switched)title.value=trn("{0}-{1}장", stem(original), ctx.view.current);
    updateBar();refreshCount();editor.commands.focus("start");
  }catch(e){
    dialog.close();
    throw e;
  }
  return end;
}
