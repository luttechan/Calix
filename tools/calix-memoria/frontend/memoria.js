"use strict";
const one = (selector, parent = document) => parent.querySelector(selector);
const all = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));
const main = one("#main"), side = one("#side"), dlg = one("#popup"), meter = one("#meter");
const invoke = (action, args) => window.__TAURI__.core.invoke("memoria", {action, args});
const win = window.__TAURI__.window.getCurrentWindow();
const h = value => String(value ?? "").replace(/[&<>"']/g, x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const count = n => new Intl.NumberFormat("ko-KR").format(n);
const emptySearch = () => ({q:"", field:"", filter:"all", advanced:false, deck:"", offset:0});
const filters = {all:"전체",unknown:"모르는 단어",miss:"7일간 틀린 카드",due:"복습할 카드",new:"새 카드",review:"복습 중",suspended:"보류",buried:"내일까지 숨김",leech:"자주 틀림",flag:"깃발",today:"오늘 학습"};
const labels = {new:"새 카드",learning:"학습 중",review:"복습",buried:"숨김",suspended:"보류",preview:"미리 보기",other:"기타"};
// These are display names only. Keep the original field keys for Anki searches,
// card templates, CSV imports and saving, including custom note types.
const fieldNames = Object.assign(Object.create(null),{
    Front:"앞면",Back:"뒷면",Text:"본문","Back Extra":"뒷면 추가","Add Reverse":"역방향 카드 추가",
    Header:"제목",Comments:"메모",Image:"이미지",Occlusion:"가림 영역",
    "表面":"앞면","裏面":"뒷면","テキスト":"본문","ヘッダー":"제목","裏面追記":"뒷면 추가",
    "コメント":"메모","画像":"이미지","逆方向カードを追加":"역방향 카드 추가",
});
const modelNames = Object.assign(Object.create(null),{
    Basic:"기본", "Basic (and reversed card)":"앞뒤 양방향", "Basic (optional reversed card)":"선택형 양방향",
    "Basic (type in the answer)":"답 직접 입력", Cloze:"빈칸 채우기","Image Occlusion":"이미지 가리기",
    "基本":"기본","穴埋め":"빈칸 채우기","画像穴埋め":"이미지 가리기","画像遮蔽":"이미지 가리기",
});
function fieldLabel(name,fields){
    const label=fieldNames[name]||name;
    return label!==name && fields.some(other=>other!==name && (fieldNames[other]||other)===label)
        ? `${label} (${name})` : label;
}
const state = {home:null, book:null, page:"start", filter:emptySearch(), selected:new Set(),
    whole:false, list:null, queue:null, review:null, draft:null, confirm:null, saving:false,
    mute:false, runs:0, final:null, busy:false, preview:null, generation:0, modal:null, appClosing:false};
let queryTimer, flashTimer, progressTimer, mediaGeneration=0, operationCount=0;
function button(action, text="", icon="", cls="", attrs=""){
    const glyph = icon ? ico(icon,18,cls.includes("solidIcon")) : "";
    return `<button type="button" class="btn ${cls}" data-cmd="${action}" ${attrs}>${glyph}${text?`<span>${h(text)}</span>`:""}</button>`;
}
function small(action,label,icon,cls="",attrs=""){
    return button(action,"",icon,"icon "+cls,`aria-label="${h(label)}" title="${h(label)}" ${attrs}`);
}
function opt(value, name, selected){
    return `<option value="${h(value)}" ${value===selected?"selected":""}>${h(name)}</option>`;
}

function deckPath(name){
    return String(name||"").split("::").join(" › ");
}
function deckLocation(parent="",except=""){
    const skip=state.book.decks.find(d=>d.id===except);
    const choices=state.book.decks.filter(d=>!d.filtered&&d.id!==except&&(!skip||!d.name.startsWith(skip.name+"::")));
    return optionBox("parentDeck","상위 덱",opt("","없음",parent)+choices.map(d=>opt(d.id,deckPath(d.name),parent)).join(""));
}
function deckParent(id){
    return state.book.decks.find(d=>d.id===id)?.parent||"";
}
function deckTitle(id){
    const name=one("#"+id).value.trim(),parent=one("#parentDeck")?.value;
    if(!name)throw new Error("덱 이름을 입력하세요.");
    if(name.includes("::")||name.startsWith(":")||name.endsWith(":"))
        throw new Error("콜론을 연달아 쓰거나 이름의 처음과 끝에 쓸 수 없습니다.");
    const deck=parent&&state.book.decks.find(d=>d.id===parent);
    if(parent&&!deck)throw new Error("상위 덱을 다시 선택하세요.");
    const full=deck?deck.name+"::"+name:name;
    if(full.length>150)throw new Error("상위 덱 이름을 포함해 150자 이내로 줄이세요.");
    return full;
}
function renderBranch(d){
    const title=deckPath(d.name),open=!d.collapsed;
    return `<div class="branch-key${d.parent?" sub":""}" style="--indent:${Math.min(d.level-1,7)}">
      ${d.branch?small("foldDeck",d.short+(open?" 접기":" 펼치기"),"right","branch-toggle",`data-id="${d.id}" aria-expanded="${open}"`):'<span class="branch-pad"></span>'}
      <button class="deck-name" data-cmd="deck" data-id="${d.id}" title="${h(title)} 카드 전체 보기">
          ${ico(d.filtered?"search":d.branch?"folder":d.parent?"card":"decks",d.parent?16:18)}
          <span>${h(d.short)}</span>${d.filtered?"<em>필터</em>":""}</button></div>`;
}
function filterBranches(text=""){
    const term=text.trim().normalize("NFC").toLowerCase();
    const decks=state.book.decks;
    const show=new Set();
    if(term)for(let i=decks.length-1;i>=0;i--){
        const d=decks[i];
        if(show.has(d.id)||deckPath(d.name).toLowerCase().includes(term)){
            show.add(d.id);if(d.parent)show.add(d.parent);
        }
    }
    const collapsed=new Set();
    for(const [i,el] of all("#deck-list .deck-row,.deck-setting-row").entries()){
        const d=decks[i];
        el.hidden=term?!show.has(d.id):collapsed.has(d.parent);
        if(el.nextElementSibling?.classList.contains("under-deck"))el.nextElementSibling.hidden=el.hidden;
        if(el.hidden||d.collapsed)collapsed.add(d.id);
        const twist=one(".branch-toggle",el);
        if(twist){
            const expanded=!!term||!d.collapsed;
            const label=d.short+(expanded?" 접기":" 펼치기");
            twist.setAttribute("aria-expanded",expanded);
            twist.setAttribute("aria-label",label);
            twist.title=label;
            twist.disabled=!!term;
        }
    }
    const empty=one("#notfound");
    if(empty)empty.hidden=!term||!!show.size;
}
async function foldDeck(id){
    const row=state.book.decks.find(d=>d.id===id);
    if(!row?.branch)return;
    const value=!row.collapsed;
    row.collapsed=value;filterBranches();
    try{await api("collapse",{deck:id,collapsed:value});}
    catch(e){row.collapsed=!value;filterBranches();throw e;}
}

function deckOptions(id, blank=false, normal=false){
    return (blank?opt("","모든 덱",id):"")+state.book.decks.filter(d=>!normal||!d.filtered).map(d=>opt(d.id,deckPath(d.name),id)).join("");
}
function notify(text, error=false){
    clearTimeout(flashTimer);
    const el=one("#message");
    el.hidden=false; el.className=error?"failure":"";
    el.innerHTML=ico(error?"info":"check")+`<span>${h(text)}</span>`+small("dismiss","닫기","x");
    flashTimer=setTimeout(()=>el.hidden=true,error?6900:3000);
}
function fail(err){
    const msg=typeof err==="string"?err:err?.message||"작업을 완료할 수 없습니다.";
    if(err?.code==="closed"||msg.includes("엔진과 연결이 끊겼습니다")){
        if(dlg.open) closeDialog();
        start().catch(()=>startupError(msg));
    }
    if(err?.code==="link"&&!dlg.open){
        const details=state.book?.profile;
        confirmBox("Anki 연결이 끊겼습니다",`<p>서재를 다시 열고 마지막 변경 사항을 확인하세요.</p>${details?formatProfile(details):""}`,
            "서재 다시 찾기",async()=>{closeDialog();await start(state.book?.live?await api("close"):null);},"sync");
        return;
    }
    if(err?.code==="busy"){
        confirmBox("다른 앱에서 사용 중입니다", `<p class="tip">Anki에서 동기화를 마치고 이 프로필을 닫은 뒤 다시 연결하세요.</p>`,
          "다시 연결", async()=>openLibrary(state.lastOpen), "sync");
    } else if(dlg.open){
        const box=one(".modal-error",dlg);
        if(box){box.textContent=msg;box.hidden=false;box.scrollIntoView({block:"nearest"});}
    }else notify(msg,true);
}
// Reuse only a recent, read-only snapshot of this private library. Live Anki
// profiles still refresh against the host; any unclassified action invalidates.
let freshUntil=0;
const reads=new Set(["search","edit","statistics","syncInfo","preview","cardHistory","styleFiles","theme","irisInfo","irisStatus","liveRevision","examList"]);
async function api(action, args={}){
    if(++operationCount===1){
        progressTimer=setTimeout(()=>{meter.hidden=false;},160);
    }
    try{
        const res=await invoke(action,{...args,_generation:state.book?.generation,session:state.book?.session ?? null});
        if(!res.ok) throw Object.assign(new Error(res.error),{code:res.code,kind:res.kind});
        if(["open","create","importCollection","overview"].includes(action))freshUntil=performance.now()+6000;
        else if(!reads.has(action))freshUntil=0;
        return res.result;
    }finally{
        if(!--operationCount){clearTimeout(progressTimer);meter.hidden=true;}
    }
}
// Show a full progress screen only while changing libraries. Quick menu
// changes must never wait for an animation or a minimum display time.
const entry=one("#entry");
const entryLabels=Object.create(null);
for(const [label,commands] of [
    ["서재 불러오는 중","open switch reload resume rescan nameSave syncOpen syncNew"],
    ["카드 불러오는 중","deck deckAdd retryFace browse unknown miss preview add edit maskNew changeType"],
    ["학습 준비 중","study practiceSel drill repeatNow repeatOne examGo examWrong examAllAgain examNextRound"],
    ["Anki 여는 중","startAnki syncStart syncManual"],
    ["불러오는 중","home exam examAll examExit endSession tools stats files iris credits sync prefs studioStyle studioDeck studioOptions studioFilter cardHistory"],
])for(const cmd of commands.split(" "))entryLabels[cmd]=label;
function commandLabel(cmd){
    if(cmd==="confirm"&&state.modal==="confirm")return "처리 중";
    return entryLabels[cmd];
}
function showEntry(label){
    one("span",entry).textContent=label;
    entry.classList.toggle("compact",label!=="서재 불러오는 중");
    one("#shell").setAttribute("aria-busy","true");
    entry.hidden=false;
    if(dlg.open && entry.showPopover){
        entry.setAttribute("popover","manual");entry.showPopover();
    }
}
function hideEntry(){
    if(entry.hasAttribute("popover")){
        entry.hidePopover();entry.removeAttribute("popover");
    }
    entry.hidden=true;
    one("#shell").removeAttribute("aria-busy");
}
async function run(work,label){
    if(state.busy)return;
    state.busy=true;
    let delayed;
    try{
        if(label){
            one("#shell").setAttribute("aria-busy","true");
            if(label==="서재 불러오는 중")showEntry(label);
            else delayed=setTimeout(()=>showEntry(label),260);
        }
        await work();
        const frame=one(".card-face",state.preview?dlg:main);
        if(frame?.inert&&frame.presented)await frame.presented;
    }catch(e){fail(e);}
    finally{clearTimeout(delayed);if(label)hideEntry();state.busy=false;}
}
function closeDialog(){
    forgetTool();
    state.modal=null;
    state.confirm=null;
    state.draft=null;
    state.preview=null;
    if(dlg.open) dlg.close();
    dlg.innerHTML="";
    stopMedia();
}
function modal(name,title,body,foot="",style="",focus=""){
    state.modal=name;
    dlg.className=style;
    dlg.innerHTML=`<div class="modal-top"><h2 id="popupHeading">${h(title)}</h2>${small("cancel","닫기","x")}</div>
        <div class="modal-body">${body}<div class="modal-error" role="alert" hidden></div></div>${foot?`<div class="modal-bottom">${foot}</div>`:""}`;
    if(!dlg.open)dlg.showModal();
    one(".modal-body",dlg).scrollTop=0;
    const el=focus&&one(focus,dlg);
    (el||one("[data-cmd=cancel]",dlg))?.focus({preventScroll:true});
}
function confirmBox(title,body,text,callback,icon="check",danger=false){
    state.confirm=callback;
    modal("confirm",title,body,button("cancel","취소","","subtle")+button("confirm",text,icon,danger?"danger":"primary"),"",danger?".modal-bottom [data-cmd=cancel]":"[data-cmd=confirm]");
}
function setTheme(mode){
    document.documentElement.dataset.theme=mode;
    state.home.theme=mode;
}
function themePicker(){
    const mode=state.home?.theme||"system";
    return `<label class="compact-select">${ico("theme",16)}<select aria-label="화면 테마" id="theme">${opt("system","시스템",mode)}${opt("light","라이트",mode)}${opt("dark","다크",mode)}</select></label>`;
}
function formatProfile(p){
    const base=p.path.replaceAll("\\","/").split("/");
    let location=p.managed?"Memoria 서재":base.slice(-2).join(" / ");
    if(state.home?.libraries.some(v=>v.name===p.name&&v.id!==p.id)){
        location=p.managed?"Memoria 서재　"+base.at(-2).slice(0,6):p.path;
    }
    return `<div class="book-id"><span class="badge">${ico(p.managed?"decks":"folder",22)}</span>
      <div><strong>${h(p.name)}</strong><small title="${h(p.path)}">${h(location)}</small></div></div>`;
}
function usePage(name,html,hasSide=true){
    clearTimeout(handoverTimer);if(name!=="handover")state.final=null;
    clearPacing();clearTimeout(queryTimer);state.generation++;
    one("#message").hidden=true;
    state.page=name;
    if(name!=="review"){stopMedia();state.review=null;state.queue=null;}
    side.hidden=!hasSide;
    if(hasSide) navigation();
    one("#titleContext").textContent=state.book?.profile.name||"";
    main.className=name;
    main.innerHTML=html;main.scrollTop=0;
    main.focus({preventScroll:true});
}
function startupError(text){
    usePage("start",`<div class="welcome"><h1>서재를 열 수 없습니다</h1><p>${h(text)}</p>${button("reload","다시 시도","sync","primary")}</div>`,false);
}
async function start(data){
    clearTimeout(liveTimer);irisStopWatch();resetExam();
    const home=data||await api("libraries");
    state.book=null;state.home=home;
    setTheme(home.theme);
    const rows=home.libraries.map(p=>`<button class="profile-entry" data-cmd="open" data-id="${h(p.id)}">${formatProfile(p)}
        ${p.live?`<span class="pill">Anki 연결</span>`:p.id===home.last?`<span class="pill">최근 사용</span>`:""}${ico("right",17)}</button>`).join("");
    usePage("start",`<div class="welcome">
        <div class="welcome-title"><img src="memoria.svg" alt="" width="60" height="60"/><div><p class="eyebrow">CALIX MEMORIA</p>
        <h1>${rows?"서재 선택":"서재 연결"}</h1></div></div>
        ${rows?`<div class="recent listbox">${rows}</div>`:""}
        ${button("pickSync","AnkiWeb 동기화","cloud","outline sync-entry")}
        <div class="library-grid"><button class="connect tile" data-cmd="chooseFolder"><span class="badge">${ico("folder",22)}</span>
           <strong>Anki 서재 연결</strong><small>Anki2, 프로필, collection.media 폴더</small>${ico("arrow")}</button>
           <button class="tile" data-cmd="newLibrary"><span class="badge">${ico("plus",22)}</span>
           <strong>새 서재 만들기</strong><small>빈 서재 또는 .apkg 파일</small>${ico("arrow")}</button></div>
        <div class="flex between gap wrap">${button("chooseFile","collection.anki2 열기","file","link")}${button("fullRestore","전체 백업 복원","arrowIn","link")}${button("linkSetup","Anki와 함께 쓰기","sync","link")}${button("reload","다시 찾기","sync","link")}</div>
        <footer><div class="flex gap">${button("otherPc","다른 PC에서 이어서 공부하기","arrow","link")}</div><div class="flex gap">${themePicker()}${small("about","앱 정보와 오픈소스","info")}</div></footer>
        </div>`,false);
}
function otherPc(){
    modal("otherPc","다른 PC에서 이어서 공부하기",`<div class="resources">
      ${resource("sync","AnkiWeb에서 가져오기","Anki에서 기존 계정으로 로그인하세요.","pickSync","서재 선택")}
      ${resource("decks","전체 백업","새 서재로 복원할 .colpkg 파일","fullRestore","백업 복원")}
      ${resource("folder","옮겨 둔 서재","collection.anki2와 collection.media가 있는 폴더","otherFolder","폴더 선택")}
    </div>`,button("cancel","닫기","","subtle")+button("rescan","서재 다시 찾기","sync","primary"));
}
function createForm(kind,initial=""){
    const restoring=kind==="fullRestore",library=kind==="newLibrary"||restoring, renaming=kind==="rename";
    const parent=renaming?deckParent(state.rename):"";
    modal(kind,restoring?"전체 백업 복원":library?"새 서재":renaming?"덱 이름 변경":"새 덱",
      `<label class="field">${library?"서재 이름":"덱 이름"}<input id="name" value="${h(initial)}" autocomplete="off" maxlength="${library?48:150}" placeholder="${library?"내 서재":"기초 단어"}"></label>`+
      (restoring?`<p class="tip">새 서재에 복원합니다. 기존 서재는 그대로 남습니다.</p>`:library?"":`${deckLocation(parent,renaming?state.rename:"")}`),
      button("cancel","취소","","subtle")+button("nameSave",restoring?"백업 파일 선택":renaming?"저장":"만들기","check","primary"),"","#name");
    one("#name").select();
}
async function openLibrary(id, createName=null, sync=false){
    state.lastOpen=id;
    const row=state.home.libraries.find(p=>p.id===id);
    const perform=async()=>{
        state.book=await api(state.modal==="fullRestore"?"importCollection":createName?"create":"open",createName?{name:createName}:{id});
        if(!state.book)return;
        state.home.last=state.book.profile.id;
        closeDialog();
        state.filter=emptySearch();resetSelection();
        if(sync){watchLink();await syncPage();return;}
        await today(false);watchLink();
        irisOpen(false).catch(()=>{});
    };
    if(!createName && row&&!row.managed&&state.home.last!==id){
        confirmBox("이 Anki 서재를 연결할까요?",`${formatProfile(row)}
            <p class="tip">이 서재에서 공부한 기록과 편집 내용이 원본에도 저장됩니다. 열기 전에 복구용 사본을 만듭니다.</p>`,
            "연결",perform,"folder");
    }else await perform();
}
function nav(key,name,icon,number=null){
    const active=state.page===key;
    return `<button class="nav${active?" active":""}" ${active?'aria-current="page"':""} data-cmd="${key}">
      ${ico(icon)}<span>${name}</span>${number!==null?`<b>${count(number)}</b>`:""}</button>`;
}
function navigation(){
    const b=state.book;
    side.innerHTML=`<button class="switch-user" data-cmd="switch"><span>${h(b.profile.name[0]?.toUpperCase())}</span>
       <span><strong>${h(b.profile.name)}</strong><small>${b.live?"Anki 연결 중":b.profile.managed?"Memoria 서재":"Anki 프로필"}</small></span>${ico("down",16)}</button>
       <div class="nav-group">${nav("home","오늘의 학습","study")}${nav("exam","다시 복습","sync")}${nav("browse","카드 탐색","search")}${nav("unknown","모르는 단어","mark",b.score.unknown)}
       ${nav("stats","학습 기록","chart")}</div>
       <div class="nav-group"><p>관리</p>${nav("tools","덱과 카드","decks")}${nav("iris","아이리스","iris")}${nav("files","파일 관리","folder")}${nav("sync","AnkiWeb 동기화","cloud")}</div>
       <div class="space"></div><div class="credits-nav">${nav("credits","Anki 제작진","spark")}</div><div class="nav-footer">${themePicker()}${small("help","단축키","keyboard")}${small("about","정보","info")}</div>`;
    irisBadge();
}
function head(title,actions="",sub=""){
    return `<div class="heading"><div>${sub?`<p class="kicker">${h(sub)}</p>`:""}<h1>${h(title)}</h1></div><div class="flex gap wrap">${actions}</div></div>`;
}
function barButtons(){
    const b=state.book;
    return `<div class="bar-buttons">
        ${small("undo",b.undo?b.undo+" 취소 (Ctrl+Z)":"실행 취소","undo","",b.undo?"":"disabled")}
        ${small("redo",b.redo?b.redo+" 다시 실행 (Ctrl+Y)":"다시 실행","redo","",b.redo?"":"disabled")}</div>`;
}
function amount(d){return d.new+d.learning+d.review;}
function deckCardCount(d){
    return `<button class="deck-total" data-cmd="deckCards" data-id="${d.id}" aria-expanded="false"
        aria-label="${h(deckPath(d.name))} 카드 ${count(d.total)}장" title="카드 펼치기">
        ${count(d.total)}장 ${ico("right",13)}</button>`;
}
async function deckCards(id,offset){
    const d=state.book.decks.find(item=>item.id===id);
    const toggle=one(`[data-cmd="deckCards"][data-id="${id}"]`);
    if(!d||!toggle)return;
    const key="under-"+id;
    const existing=document.getElementById(key);
    if(existing&&offset===undefined){
        toggle.setAttribute("aria-expanded","false");toggle.removeAttribute("aria-controls");
        toggle.title="카드 펼치기";existing.remove();return;
    }
    const panel=existing||document.createElement("section");
    if(!existing){
        panel.className="under-deck";panel.id=key;
        panel.setAttribute("aria-label",deckPath(d.name)+" 카드");
        const row=toggle.closest(".deck-row,.deck-setting-row");
        panel.hidden=row.hidden;row.after(panel);
        toggle.setAttribute("aria-expanded","true");toggle.setAttribute("aria-controls",key);
        toggle.title="카드 접기";
    }
    panel.setAttribute("aria-busy","true");
    const pending=setTimeout(()=>{
        if(!existing&&panel.isConnected)panel.innerHTML='<div class="loading-label" role="status"><i></i>카드 불러오는 중</div>';
    },180);
    try{
        const list=await api("search",{deck:id,view:"deck",offset:Number(offset)||0});
        if(!panel.isConnected)return;
        const {items,limit,total,offset:first}=list;
        const page=(icon,text,direction)=>small("deckSlice",text,icon,"",`data-id="${id}" data-offset="${first+limit*direction}"
            ${(direction<0?first===0:first+limit>=total)?"disabled":""}`);
        panel.dataset.offset=first;
        panel.innerHTML=`<div class="under-head">
            <span>${d.branch?"하위 덱 포함 ":"전체 "}${count(total)}장</span><span class="space"></span>
            ${total||d.filtered?"":button("deckAdd","카드 추가","plus","outline sm",`data-id="${id}"`)}
            ${button("deck","카드 탐색","search","outline sm",`data-id="${id}"`)}</div>
            ${items.length?items.map(row=>rowMarkup(row,true)).join(""):'<p class="under-empty">카드가 없습니다.</p>'}
            ${total>limit?`<div class="pager">${page("left","이전 카드",-1)}
            <span>${count(first+1)} – ${count(first+items.length)} / ${count(total)}</span>
            ${page("right","다음 카드",1)}</div>`:""}`;
        if(existing){
            one(".pick-card",panel)?.focus({preventScroll:true});
            panel.scrollIntoView({block:"nearest"});
        }else if(!panel.hidden&&offset===undefined){
            one(".under-card,.under-empty",panel)?.scrollIntoView({block:"nearest"});
        }
    }catch(e){
        const retryOffset=Number(offset)||0;
        panel.innerHTML=`<div class="under-head">카드를 불러오지 못했습니다.${button("deckSlice","다시 시도","sync","outline sm",`data-id="${id}" data-offset="${retryOffset}"`)}</div>`;
        throw e;
    }finally{clearTimeout(pending);panel.removeAttribute("aria-busy");}
}
function deckRow(d){
    return `<div class="deck-row" style="--level:${Math.min(5,d.level-1)}">
        ${renderBranch(d)}${deckCardCount(d)}
        <span class="blue">${count(d.new)}</span><span class="orange">${count(d.learning)}</span><span class="teal">${count(d.review)}</span>
        ${small("studioDeck","덱 관리","edit","dim",`data-id="${d.id}"`)}
        ${amount(d)?button("study","학습","play","micro",`data-id="${d.id}" aria-label="${h(deckPath(d.name))} 학습"`):
               button(d.total||d.filtered?"deck":"deckAdd",d.total||d.filtered?"보기":"추가",d.total||d.filtered?"right":"plus","micro secondary",`data-id="${d.id}"`)}</div>`;
}
async function refresh(reuse=false){
    if(reuse&&state.book&&!state.book.live&&performance.now()<freshUntil)return;
    state.book=await api("overview");watchLink();
    if(!side.hidden)navigation();
}
function deckList(decks){
    return `<div class="panel table-box"><div class="deck-row headrow"><span>덱 이름</span><span>전체 카드</span><span>새 카드</span><span>학습 중</span><span>복습</span></div>
        <div id="deck-list">${decks.map(deckRow).join("")}</div><p id="notfound" hidden class="empty-msg">일치하는 덱이 없습니다.</p></div>`;
}
async function today(reload=true){
    if(reload)await refresh();
    const {decks,score}=state.book;
    const roots=decks.filter(d=>d.level===1);
    const counts=["new","learning","review"].map(k=>roots.reduce((sum,d)=>sum+d[k],0));
    const remaining=counts.reduce((a,b)=>a+b,0);
    const next=roots.find(d=>amount(d)>0);
    const hero=`<article class="feature">
        <div class="feature-main">
            <h2>${score.total?"오늘 남은 카드":"저장된 카드 없음"}</h2>
            ${score.total?`<div class="amount"><strong>${count(remaining)}</strong>장</div>
            <div class="progress-bar" role="img" aria-label="오늘 ${score.done}장 학습"><i style="width:${100*score.done/(remaining+score.done||1)}%"></i></div>
            <div class="legend">${counts.map((n,i)=>`<span class="${["blue","orange","teal"][i]}"><i></i>${["새 카드","학습 중","복습"][i]} <b>${count(n)}</b></span>`).join("")}</div>`:
        ""}
            <div class="flex gap wrap">${next?button("study","학습 시작","play","primary",`data-id="${next.id}"`):
                score.total?button("exam","끝낸 카드 연습","sync","primary",'data-group="seen"'):button("add","카드 추가","plus","primary")}
                ${next?`<small class="next" title="${h(deckPath(next.name))}">${h(deckPath(next.name))}</small>`:!score.total?button("files","덱 가져오기","arrowIn","outline"):""}</div>
        </div>
        <div class="art" aria-hidden="true"><i></i><i></i><i>${ico("mark",38,true)}</i>${ico("spark",28,true)}${ico("spark",16,true)}</div>
        </article>`;
    const links=`<div class="quick panel">
       <button data-cmd="unknown"><i class="badge peach">${ico("mark")}</i><span>모르는 단어</span><b>${count(score.unknown)}</b>${ico("right",16)}</button>
       <button data-cmd="miss"><i class="badge violet">${ico("sync")}</i><span>7일간 틀린 카드</span><b>${count(score.miss)}</b>${ico("right",16)}</button>
       <button data-cmd="stats"><i class="badge mint">${ico("check")}</i><span>오늘 학습</span><b>${count(score.done)}</b>${ico("right",16)}</button></div>`;
    usePage("home",head("오늘의 학습",barButtons()+(score.total?button("exam","다시 복습","sync","outline")+button("add","카드 추가","plus","primary"):""),new Date().toLocaleDateString("ko-KR",{month:"long",day:"numeric",weekday:"long"}))+
        `<div class="summary">${hero}${links}</div><div class="section-title"><h2>내 덱 <span>${count(decks.length)}</span></h2>
        <div class="flex gap">${decks.length>4?`<label class="mini-search">${ico("search",15)}<input type="search" autocomplete="off" id="deck-search" aria-label="덱 검색" placeholder="덱 검색"></label>`:""}${button("deckNew","새 덱","plus","outline sm")}</div></div>`+
        deckList(decks));
    filterBranches();
}

function resetSelection(){
    state.selected.clear();state.whole=false;
}
function selectParams(){
    return state.whole?{allMatches:true,count:state.list.total,search:{...state.filter}}:{ids:[...state.selected]};
}
function selectedCount(){
    return state.whole?state.list.total:state.selected.size;
}
function dueLabel(row){
    if(row.due===null)return labels[row.state];
    if(row.due===0)return "오늘";
    if(row.due===1)return "내일";
    return row.due<0?`${-row.due}일 지남`:`${row.due}일 후`;
}
async function browse(args={},unknown=false){
    await refresh(true);
    state.filter={...emptySearch(),...args};
    const f=state.filter;
    if(unknown) f.filter="unknown";
    resetSelection();
    const fields=[...new Set(state.book.models.flatMap(m=>m.fields))];
    const tools = unknown?button("drill","모르는 단어만 연습","play","primary"):button("add","카드 추가","plus","primary");
    const deckbar=`<div class="flex gap wrap filterrow">
      <select id="deckFilter" aria-label="덱 필터">${deckOptions(f.deck,true)}</select>
      ${unknown?"":`<select id="kind" aria-label="카드 상태">${Object.entries(filters).map(([k,s])=>opt(k,s,f.filter)).join("")}</select>`}
      <button id="advanced" data-cmd="advanced" aria-pressed="${f.advanced}" class="chip">${ico("search",15)}Anki 검색식</button>
      <span class="space"></span>${button("searchReset","초기화","sync","link sm")}</div>`;
    const findbar=`<div class="findbox"><select id="field" aria-label="필드별 검색" ${f.advanced?"hidden":""}>${opt("","모든 필드",f.field)}
      ${fields.map(s=>opt(s,fieldLabel(s,fields),f.field)).join("")}</select>
      <label>${ico("search",19)}
       <input type="search" id="needle" autocomplete="off" maxlength="1800" aria-label="카드 검색" value="${h(f.q)}"
        placeholder="${f.advanced?"예: deck:영어 is:due":"단어나 뜻으로 찾기"}"><kbd>/</kbd></label></div>`;
    usePage(unknown?"unknown":"browse",
      head(unknown?"모르는 단어":"카드 탐색",barButtons()+tools)+
      `${unknown?`<p class="notice">${ico("mark",16)} 같은 노트의 카드에 함께 표시됩니다. 연습해도 복습일은 바뀌지 않습니다.</p>`:""}
        <div class="search-block">${findbar}${deckbar}</div><div id="selection"></div><span class="sr-only" id="result-count" role="status"></span>
        <section id="results" aria-label="검색 결과"><div class="wait"><i></i>카드 검색 중</div></section>`);
    await query();
}
function rowMarkup(row,compact=false){
    const stateText=dueLabel(row);
    const star=button("star","", "mark","marker "+(row.unknown?"active solidIcon":""),`data-id="${row.id}" aria-pressed="${row.unknown}" aria-label="${row.unknown?"모름 표시 해제":"모르는 단어로 표시"}" title="${row.unknown?"모름 표시 해제":"모르는 단어로 표시"}"`);
    const flag=row.flag?`<i class="flag flag-${row.flag}">${ico("flag",14,true)}</i>`:"";
    return `<div class="cardrow${compact===true?" under-card":""}" data-row="${row.id}">
        ${compact===true?"":`<input type="checkbox" aria-label="${h(row.first)} 선택" data-pick="${row.id}"/>
        ${star}`}<button class="pick-card" data-cmd="edit" title="카드 수정" data-id="${row.id}">
        <span class="front">${flag}<strong>${h(row.first||"빈 앞면")}</strong><small>${h(deckPath(row.deck))}</small></span>
        <span class="secondary-text">${h(row.second)}</span>
        <span class="due status-${row.state}">${h(stateText)}</span>
        <span class="edit-label">${ico("edit",14)}수정</span>
        </button>${small("preview","카드 미리 보기","eye","dim",`data-id="${row.id}"`)}</div>`;
}
function drawSelection(){
    if(!state.list||!one("#selection"))return;
    const n=selectedCount();
    const total=state.list.total;
    const check=one("#checkall");
    let visible=0;
    all("[data-pick]").forEach(el=>{
        const checked=state.whole||state.selected.has(el.dataset.pick);
        el.checked=checked; el.closest("[data-row]").classList.toggle("checked",checked);
        if(checked)visible++;
    });
    if(check){
        check.checked=visible===state.list.items.length;
        check.indeterminate=visible>0&&!check.checked;
        check.disabled=false;
    }
    one("#selection").innerHTML=!n?`<div class="selection-empty"><strong>${count(total)}장</strong>${total>state.list.limit?`<span>${count(state.list.offset+1)}–${count(state.list.offset+state.list.items.length)}장 표시</span>`:""}</div>`:
        `<div class="selection-actions">
          ${small("resetSel","선택 해제","x")}<strong>${count(n)}장 선택</strong>
          ${n<total&&total<=20000?button("allSel","전체 선택","","link sm"):""}
          <div class="space"></div>
          ${button("mark",state.page==="unknown"?"모름 해제":"모름","mark","sm")}
          ${button("postpone","복습 미루기","calendar","sm")}
          ${button("actions","더보기","down","sm")}</div>`;
}
function emptyCards(){
    const {q,deck,field,filter}=state.filter;
    const unknown=state.page==="unknown";
    const filtered=q.trim()||deck||field||filter!==(unknown?"unknown":"all");
    const title=filtered?"검색 결과 없음":unknown?"모름으로 표시한 카드 없음":"저장된 카드 없음";
    const help=unknown&&!filtered?'<p>카드 옆 책갈피 또는 학습 중 <kbd>M</kbd></p>':"";
    const action=filtered?button("searchReset","필터 초기화","sync","outline"):
        unknown?button("browse","카드 탐색","arrow","outline"):button("add","카드 추가","plus","outline");
    return `<div class="empty">${ico(unknown?"mark":"search",32)}<h2>${title}</h2>${help}${action}</div>`;
}
function drawResults(data){
    state.list=data;
    const {items,total,limit,offset}=data;
    const result=one("#results");
    const checkall=`<div class="cardrow headrow"><input id="checkall" aria-label="이 페이지 선택" type="checkbox"/>
      <span></span><div class="pick-card"><span>첫 번째 필드</span><span>두 번째 필드</span><span>다음 복습</span></div><span></span></div>`;
    const foot=`<div class="pager">${small("prev","이전 페이지","left","",offset===0?"disabled":"")}
        <span>${count(offset+1)} – ${count(offset+items.length)} / ${count(total)}</span>
        ${small("next","다음 페이지","right","",offset+limit>=total?"disabled":"")}</div>`;
    result.innerHTML=items.length?`<div class="panel table-box card-table">${checkall}${items.map(row=>rowMarkup(row)).join("")}</div>${total>limit?foot:""}`:
        emptyCards();
    one("#result-count").textContent=`검색 결과 ${count(total)}장`;
    if(state.page==="unknown")one('[data-cmd="drill"]').disabled=!total;
    drawSelection();setUndo(data);
}
async function query(){
    const results=one("#results");
    if(!results)return;
    clearTimeout(queryTimer);
    const mark=++state.generation;
    const snapshot={...state.filter};
    results.setAttribute("aria-busy","true");
    results.inert=true;
    try{
        const data=await api("search",snapshot);
        if(mark===state.generation){
            state.filter.offset=data.offset;
            drawResults(data);
        }
    }catch(e){
        if(mark===state.generation){
            resetSelection();
            state.list=null;
            one("#selection").replaceChildren();
            one("#result-count").textContent="카드 검색 실패";
            const message=e?.message||"카드를 불러오지 못했습니다.";
            results.innerHTML=`<div class="empty"><p role="alert">${h(message)}</p>${button("retrySearch","다시 검색","sync","outline")}</div>`;
            if(one('[data-cmd=drill]'))one('[data-cmd=drill]').disabled=true;
        }
    }finally{
        if(mark===state.generation){
            results.inert=false;
            results.removeAttribute("aria-busy");
        }
    }
}
function inputSearch(){
    clearTimeout(queryTimer);
    const f=state.filter;
    f.q=one("#needle").value;
    f.deck=one("#deckFilter").value;
    f.field=f.advanced?"":one("#field").value;
    f.filter=one("#kind")?.value||"unknown";
    f.offset=0;
    resetSelection();state.generation++;
    drawSelection();
    const results=one("#results");
    results.inert=true;
    results.setAttribute("aria-busy","true");
    if(one('[data-cmd=drill]'))one('[data-cmd=drill]').disabled=true;
    queryTimer=setTimeout(query,160);
}
async function clearSearch(){
    const unknown=state.page==="unknown";
    state.filter=emptySearch();
    if(unknown)state.filter.filter="unknown";
    for(const id of ["needle","field","deckFilter"])one("#"+id).value="";
    if(!unknown)one("#kind").value="all";
    one("#field").hidden=false;
    one("#advanced").setAttribute("aria-pressed","false");
    const input=one("#needle");
    input.placeholder="단어나 뜻으로 찾기";
    input.focus();
    resetSelection();
    drawSelection();
    await query();
}
function setUndo(data){
    Object.assign(state.book,{undo:data.undo||"",redo:data.redo||""});
    const el=one(".bar-buttons");
    if(el)el.outerHTML=barButtons();
}
async function redraw(){
    const sections=all(".under-deck").map(el=>[el.id.slice(6),el.dataset.offset||"0"]);
    const scroll=main.scrollTop;
    const filter=one("#deck-search")?.value;
    if(dlg.open)closeDialog();
    if(["unknown","browse"].includes(state.page)){
        await refresh();resetSelection();await query();
    }else if(state.page==="files"){await refresh();files();}
    else if(state.page==="iris"){await refresh();await irisOpen(true);}
    else if(state.page==="credits"){await refresh();ankiCredits();}
    else if(state.page==="tools"){await refresh();toolsPage();}
    else if(state.page==="exam")await examPage();
    else await today();
    if(sections.length&&["tools","home"].includes(state.page)){
        if(filter&&one("#deck-search")){one("#deck-search").value=filter;filterBranches(filter);}
        for(const [id,offset] of sections)await deckCards(id,offset);
        main.scrollTop=scroll;
    }
}
async function mark(ids,enable,stay=false){
    const {count:n,undo}=await api("mark",{...ids,enable});
    if(stay){
        state.review.card.unknown=enable;
        state.review.undo=undo;state.review.markUndone=true;
        const btn=one("[data-cmd=undoReview]");
        if(btn&&undo){btn.disabled=false;btn.title=undo;btn.setAttribute("aria-label",undo);}
        updateMarker();
        return;
    }
    await redraw();
    notify(enable?`노트 ${count(n)}개에 모름 표시`:`노트 ${count(n)}개 표시 해제`);
}
function actionSheet(){
    const ops=[["practiceSel","선택 카드 연습","play"],["postpone","복습 미루기","calendar"],
        ["move","다른 덱으로 이동","move"],["clearMark","모름 표시 해제","mark"],
        ["suspend","학습 보류","pause"],["restore","보류 해제","play"],
        ["bury","내일까지 숨기기","clock"],["unbury","숨김 해제","sync"],
        ["tableSelected","선택한 카드 내보내기","arrowOut"],["delete","노트 삭제","delete"]];
    modal("actions",`${count(selectedCount())}장 편집`,`<div class="action-grid">${ops.map(([cmd,n,i])=>button(cmd,n,i,cmd==="delete"?"tint danger-text":"tint")).join("")}</div>
      <h3>여러 카드 편집</h3><div class="action-grid">${Object.entries(batchNames).map(([action,name],i)=>button("batchEdit",name,["tag","minus","search","undo","decks","calendar"][i],"tint",`data-action="${action}"`)).join("")}</div>
      <h3>깃발</h3><div class="flags">${["없음","빨강","주황","초록","파랑","분홍","청록","보라"].map((name,i)=>small("flag",name,i?"flag":"x",`flag-${i} ${i?"solidIcon":""}`,`data-flag="${i}"`)).join("")}</div>`);
}
function postponeForm(){
    modal("postpone","복습 미루기",`<p class="tip">선택한 ${count(selectedCount())}장 중 새 날짜보다 복습일이 빠른 카드만 미룹니다.</p>
      <div class="flex gap wrap day-buttons">${[1,2,3,7,14].map(v=>button("days",v===1?"내일":v+"일 후","","outline",`data-days="${v}" aria-pressed="${v===1}"`)).join("")}</div>
      <label class="field">며칠 뒤로 미룰까요?<input id="days" type="number" min="1" max="365" step="1" value="1"/></label>`,
      button("cancel","취소","","subtle")+button("previewDelay","대상 확인","right","primary"),"","#days");
}
async function plan(action,opts={}){
    const result=await api("plan",{...selectParams(),action,...opts});
    const labels={delete:"노트 삭제",move:"덱 이동",suspend:"학습 보류",restore:"보류 해제",bury:"내일까지 숨기기",unbury:"숨김 해제",postpone:"복습 미루기"};
    const {count:n,notes,selected,token}=result;
    let body="";
    if(action==="postpone"){
        body=`<div class="figures"><div><small>변경할 복습일</small><strong>${h(result.date)}</strong></div><div><small>변경 대상</small><strong>${count(n)}장</strong></div></div>
            <p class="tip">제외 대상　지정일 이후 ${count(result.later)}장, 학습 전이나 학습 중 또는 보류한 카드 ${count(result.other)}장</p>
            <p class="tip">FSRS 설정에 따라 복습 간격도 바뀔 수 있습니다.</p>`;
    }else if(action==="delete"){
        body=`<p>노트 <b>${count(notes)}개</b>와 연결된 카드 <b>${count(n)}장</b>을 삭제합니다. 같은 노트에서 만든 카드는 선택하지 않아도 삭제됩니다.</p><p class="tip">삭제 직후 실행 취소할 수 있습니다. 동기화하면 다른 기기에도 반영됩니다.</p>`;
    }else if(action==="move"){
        body=`<p>${count(n)}장을 <strong>${h(deckPath(result.deck))}</strong> 덱으로 옮깁니다.</p>`;
    }else{
        const detail={suspend:"직접 해제할 때까지 학습에 나오지 않습니다.",restore:"복습 일정에 따라 학습에 다시 나옵니다.",bury:"Anki 학습일이 바뀌면 다시 나옵니다.",unbury:"숨긴 카드를 다시 표시합니다."};
        body=`<p>선택한 카드 ${count(selected)}장 중 <strong>${count(n)}장</strong></p><p class="tip">${detail[action]}</p>`;
    }
    if(!n){
        modal("none","변경할 카드가 없습니다",body,button("cancel","닫기","","outline"));
        return;
    }
    confirmBox(labels[action],body,`${count(n)}장 ${({delete:"삭제",move:"이동",postpone:"미루기",suspend:"보류",restore:"보류 해제",bury:"숨기기",unbury:"숨김 해제"})[action]}`,async()=>{
        const done=await api("apply",{token});await redraw();
        notify(`${labels[action]}  /  ${count(done.count)}장`);
    },action==="delete"?"delete":"check",action==="delete");
}

function editorText(text,plainMode){
    if(!plainMode)return text;
    const el=document.createElement("textarea");
    el.innerHTML=text.replace(/<br\s*\/?>/gi,"\n").replaceAll("<","&lt;");
    return el.value;
}
async function editor(cardId=null,modelId=null,deckId=null,initialField=0){
    const model=modelId||state.book.models.find(m=>m.id===state.book.defaultModel&&!m.occlusion)?.id||state.book.models.find(m=>!m.cloze&&m.fields.length===2)?.id||state.book.models[0].id;
    const data=await api("edit",cardId?{id:cardId}:{model});
    if(cardId&&(String(data?.id)!==String(cardId)||!data.version))throw new Error("수정할 카드를 다시 선택하세요.");
    if(dlg.open)closeDialog();
    const deck=cardId?data.deck:deckId||state.filter.deck||(state.book.prefs?.adding_defaults_to_current_deck===false&&data.preferredDeck)||state.book.current;
    const cache=cardId?{source:data,values:new Map(),layouts:new Map(),pictures:new Map(),tags:data.tags}:null;
    renderEditor(data,deck,initialField,cache);
}
function renderEditor(data,deck,initialField,cache){
    const info=state.book.models.find(m=>m.id===data.model);
    if(!info)throw new Error("노트 유형 목록을 새로 고치세요.");
    const isEdit=!!data.id;
    const html=data.fields.map(f=>/<(?!br\s*\/?>)[a-z!]/i.test(f.value));
    state.draft={...data,cache,html,initialHtml:html.slice(),dirty:false};
    const type=state.book.models.map(m=>opt(m.id,modelNames[m.name]||m.name,data.model)).join("");
    const names=data.fields.map(field=>field.name);
    const entries=data.fields.map((field,index)=>{
        const raw=state.draft.html[index];
        const label=fieldLabel(field.name,names);
        return `<div class="note-field">
           <div class="between flex"><div class="flex"><label for="f-${index}" title="${h(field.name)}">${h(label)}</label>
           ${isEdit?button("restoreField","되돌리기","undo","field-reset",`hidden data-idx="${index}" aria-label="${h(label)} 필드만 되돌리기"`):""}</div><div class="flex">
           ${["b","i","u"].map((k,j)=>button("format",["B","I","U"][j],"","chip tiny fmt-"+k,`data-idx="${index}" data-type="${k}" aria-label="${["굵게","기울임","밑줄"][j]}" title="Ctrl+${k.toUpperCase()}"`)).join("")}
           ${button("html","HTML","","chip tiny",`data-idx="${index}" aria-pressed="${raw}"`)}
           ${small("attach","사진과 음성 첨부","image","",`data-idx="${index}"`)}</div></div>
           <textarea id="f-${index}" data-index="${index}" class="${raw?"raw":""}" rows="${data.masks||index===0?2:3}" dir="auto" spellcheck="false"></textarea></div>`;
    }).join("");
    const focus=isEdit&&data.fields[initialField]?initialField:data.fields.findIndex(f=>!f.value);
    modal("edit",isEdit?"카드 수정":"카드 추가",
       `${placementFields(data,deck,type)}
       ${info.cloze&&!data.masks?`<p class="tip">${ico("info",14)} 본문에서 단어를 선택하고 ${button("cloze","빈칸 만들기","plus","link sm")} 또는 Ctrl+Shift+C</p>`:""}
       ${data.cardCount>1?`<p class="tip">덱 변경은 이 카드에만, 필드와 노트 유형 변경은 카드 ${data.cardCount}장에 적용됩니다.</p>`:""}
       <div id="fieldInputs">${entries}</div>
       <label class="field">태그<input id="tags" maxlength="8192" value="${h(data.tags)}" placeholder="띄어쓰기로 구분"></label>`,
       `<span class="soft">Ctrl+Enter로 저장</span><span class="space"></span>`+button("cancel","취소","","subtle")+
       (isEdit?"":button("saveMore","저장 후 계속","","outline"))+button("save",isEdit?"변경 사항 저장":"저장","check","primary"),"wide",`#f-${focus===-1?0:focus}`);
    for(const [index,field] of data.fields.entries()){
        const input=one("#f-"+index);
        input.defaultValue=editorText(field.value,!html[index]).replace(/\r\n?/g,"\n");
    }
    showDeckPath();
    if(isEdit)restoreEditorDraft();
    if(data.masks){
        const shown=isEdit?{...data,fields:data.fields.map((f,i)=>({...f,value:fieldValue(i)}))}:data;
        setupMaskEditor(shown);
        if(initialField!==-1)one("#maskCanvas").focus({preventScroll:true});
    }
    if(isEdit)setupFieldNavigation(names);
    if(!data.masks&&focus>0)one("#f-"+focus).scrollIntoView({block:"nearest"});
    if(initialField===-1)one("#noteType").focus({preventScroll:true});
}
function fieldValue(index){
    const el=one("#f-"+index);
    if(state.draft.id&&originalField(index,el))return state.draft.fields[index].value;
    if(state.draft.html[index])return el.value;
    return h(el.value).replaceAll("\n","<br>");
}
function toMarkup(index){
    const f=one("#f-"+index),raw=state.draft.html[index];
    if(raw&&/<(?!br\s*\/?>)[a-z!]/i.test(f.value)){
        const error=one(".modal-error",dlg);
        error.textContent="서식이 있는 필드는 HTML로 편집합니다.";error.hidden=false;
        return;
    }
    const next=raw?editorText(f.value,true):fieldValue(index);
    f.value=next;f.classList.toggle("raw",!raw);
    state.draft.html[index]=!raw;
    one(`[data-cmd=html][data-idx="${index}"]`,dlg).setAttribute("aria-pressed",String(!raw));
    if(state.draft.id)fieldChanged(index);
    f.focus();
}
async function attach(index){
    const f=one("#f-"+index);
    const pos=f.selectionEnd;
    const media=await api("attach");
    if(!media||!state.draft)return;
    if(media.markup.startsWith("<")&&!state.draft.html[index]){
        f.value=h(f.value.slice(0,pos)).replaceAll("\n","<br>")+media.markup+h(f.value.slice(pos)).replaceAll("\n","<br>");
        state.draft.html[index]=true;f.classList.add("raw");
        one(`[data-cmd=html][data-idx="${index}"]`,dlg).setAttribute("aria-pressed","true");
    }else f.setRangeText(media.markup,pos,pos,"end");
    fieldChanged(index);f.focus();
}
function cloze(){
    if(state.draft.maskEditor||!state.book.models.find(m=>m.id===state.draft.model)?.cloze)return;
    const f=one("#f-0");
    const n=Math.max(0,...Array.from(f.value.matchAll(/\{\{c(\d+)::/g),v=>Number(v[1])))+1;
    const start=f.selectionStart, end=f.selectionEnd;
    const before=`{{c${n}::`;
    f.setRangeText(before+(f.value.slice(start,end)||"정답")+"}}",start,end,"end");
    if(start===end) f.setSelectionRange(start+before.length,start+before.length+2);
    fieldChanged(0);f.focus();
}
async function saveNote(again=false,allowDuplicate=false,confirmLoss=false){
    const d=state.draft;
    const values=d.fields.map((_,i)=>fieldValue(i));
    if(!d.id||d.conversion||d.maskEditor?.history.length||d.maskEditor?.imgMarkup)maskValues(values);
    const args={id:d.id,version:d.version,deck:one("#noteDeck").value,model:d.model,fields:values,tags:one("#tags").value,allowDuplicate};
    if(d.id&&(!args.deck||one("#noteType").value!==d.model))throw new Error("덱과 노트 유형을 확인하세요.");
    if(d.conversion){
        args.mapping=d.conversion.mapping;
        args.schema=d.conversion.schema;
        args.omittedDraft=d.cache.source.fields.flatMap((field,i)=>
            !args.mapping.includes(i)&&!field.value&&d.cache.values.get(i)?[i]:[]);
        args.confirmLoss=confirmLoss&&d.pendingLoss===JSON.stringify(args);
    }
    try{
        await api("save",args);
    }catch(e){
        if(e.code==="confirmLoss"&&d.conversion){
            d.pendingLoss=JSON.stringify(args, (key,v)=>key==="confirmLoss"?undefined:v);
            const box=one(".modal-error",dlg);
            box.hidden=false;
            box.innerHTML=`<p>${h(e.message)}</p><div class="flex gap">${button("reviewMapping","필드 연결 확인","","outline sm")}${button("confirmTypeLoss","삭제하고 저장","","danger sm")}</div>`;
            box.scrollIntoView({block:"nearest"});
            one("[data-cmd=reviewMapping]",box).focus({preventScroll:true});
            return;
        }
        if(e.code==="duplicate"){
            const box=one(".modal-error",dlg);
            box.hidden=false;box.innerHTML=`${h(e.message)} ${button("saveDuplicate","한 장 더 추가","","outline sm",`data-more="${again}"`)}`;
            d.duplicate=JSON.stringify(args);
            box.scrollIntoView({block:"nearest"});
            return;
        }
        throw e;
    }
    closeDialog();
    if(again){
        await editor(null,args.model,args.deck);
        one("#tags").value=args.tags;
        const tip=one(".modal-bottom .soft");
        if(tip)tip.textContent="저장했습니다";
        return;
    }
    const origin=document.activeElement?.closest(".under-deck,#results")?.id;
    await redraw();
    if(d.id&&origin){
        const list=document.getElementById(origin);
        list?.querySelector(`button.pick-card[data-id="${CSS.escape(d.id)}"]`)?.focus({preventScroll:true});
    }
    const moved=d.id&&args.deck!==d.deck;
    const name=state.book.decks.find(item=>item.id===args.deck)?.short;
    notify(moved&&name?`‘${name}’ 덱으로 옮겼습니다.`:d.id?"변경 사항을 저장했습니다.":"카드를 추가했습니다.");
}
let trackQueue=null;
function stopMedia(){
    trackQueue=null;mediaGeneration++;
    for(const frame of all('.card-face'))cardSignal(frame,'stop');
    for(const el of all("#player audio,.face-media video,#player video")){el.pause();el.removeAttribute("src");el.load();}
    one("#player").replaceChildren();
    if("speechSynthesis" in window)speechSynthesis.cancel();
}
function replay(automatic=false){
    const holder=state.preview||state.review;
    const append=automatic&&holder?.shown&&holder.options?.interrupt===false&&trackQueue&&!one(".face-media video");
    if(!append||state.mute)stopMedia();
    if(!holder||state.mute)return;
    const face=holder[holder.shown?"back":"front"];
    if(face.commands?.length&&!face.media.length&&!face.tts.length){
        if(cardSignal(one(".card-face",dlg.open?dlg:main),"replay"))return;
    }
    const ordered=f=>f.order?f.order.map(n=>n>=0?f.media[n]:f.tts[-1-n]):[...f.media,...f.tts];
    const gen=mediaGeneration;
    const front=!automatic&&holder.shown&&holder.options?.replayFront!==false?ordered(holder.front):[];
    const list=[...front,...ordered(face)];
    if(append){trackQueue.push(...list);return;}
    trackQueue=list;
    function advance(){
        if(gen!==mediaGeneration)return;
        if(!list.length){trackQueue=null;return;}
        const entry=list.shift();
        if(entry.text&&"speechSynthesis"in window){
            const speech=new SpeechSynthesisUtterance(entry.text);
            speech.lang=entry.lang.replace("_","-");
            speech.rate=entry.speed||1;
            speech.onend=advance;speech.onerror=advance;
            speechSynthesis.speak(speech);return;
        }
        if(!entry.url){advance();return;}
        const el=document.createElement(entry.video?"video":"audio");
        const target=entry.video?one(".face-media",dlg.open?dlg:main):one("#player");
        if(!target){advance();return;}
        target.replaceChildren(el);
        el.controls=entry.video;el.src=entry.url;
        let done=false;
        const finish=()=>{if(!done){done=true;advance();}};
        el.onended=finish;el.onerror=finish;
        el.play().catch(()=>{if(gen===mediaGeneration&&!done)notify("소리나 영상을 재생할 수 없습니다.",true);finish();});
    }
    advance();
}
function drawFace(q,container){
    const face=q[q.shown?"back":"front"];
    const hasSound=!!(face.media.length||face.tts.length);
    const host=one(".face-wrap",container),view=document.createElement("template");
    view.innerHTML=`<iframe class="card-face" sandbox="allow-same-origin" allow="autoplay" referrerpolicy="no-referrer" title="${q.shown?"카드 뒷면":"카드 앞면"}"></iframe>
      <div class="face-media"></div>
      ${hasSound&&!q.options?.hideAudio?button("replay","다시 듣기","volume","listen outline sm"):""}
      ${face.missing.length?`<details class="missing"><summary>이 PC에 없는 파일 ${count(face.missing.length)}개</summary>
        <div>${face.missing.map(n=>`<span>${h(n)}</span>`).join("")}</div>
        <p>Anki에서 미디어를 동기화하거나 파일 관리에서 가져오세요.</p></details>`:""}
      ${face.blocked?`<p class="missing">이 카드의 일부 동작은 Anki에서만 사용할 수 있습니다.</p>`:""}`;
    const frame=one(".card-face",view.content);
    const status=document.createElement("div");
    status.className="face-status loading-label";
    status.setAttribute("role","status");
    status.innerHTML='<i aria-hidden="true"></i>카드 불러오는 중';
    frame.after(status);
    frame.presented=new Promise(resolve=>{
        const timeout=setTimeout(()=>{
            if(frame.isConnected){
                status.innerHTML=button("retryFace","카드 다시 불러오기","sync","outline");
            }
            resolve();
        },12000);
        frame.addEventListener("presented",()=>{
            clearTimeout(timeout);status.remove();resolve();
        },{once:true});
    });
    const preserve=q.shown&&q.options?.interrupt===false&&!one(".face-media video");
    if(!preserve)stopMedia();
    activateCard(frame,face,q,!!state.preview);
    host.replaceChildren(view.content);
    if(!state.preview&&!q.shown&&q.expected!==null){
        one("#typed").focus({preventScroll:true});
    }
    if((!face.iris||!face.commands?.length)&&hasSound&&q.options?.autoplay!==false)replay(true);
}
async function preview(id){
    const q=await api("preview",{id});
    state.preview=q;
    modal("preview","카드 미리 보기",`<div class="face-wrap"></div>`,
        button("cardHistory","학습 기록","clock","subtle",`data-id="${id}"`)+button("edit","카드 수정","edit","outline",`data-id="${id}"`)+button("flip","뒷면","sync","primary"),"wide peek");
    drawFace(q,dlg);
}
function updateMarker(){
    const marked=state.review.card.unknown;
    one("#marker").innerHTML=button("markReview",marked?"모름 표시됨":"모르는 단어","mark",marked?"marked solidIcon":"outline",`aria-pressed="${marked}" title="모름 표시 전환 (M)"`);
}
function queueBar(q){
    if(q.counts&&q.options?.counts===false)return "<span></span>";
    return q.counts?`<div class="legend">${q.counts.map((n,i)=>`<span class="${["blue","orange","teal"][i]}"><i></i>${["새 카드","학습 중","복습"][i]} <b>${count(n)}</b></span>`).join("")}</div>`:
        `<span class="muted">연습  /  ${count(q.remaining)}장 남음</span>`;
}
function reviewInterval(value){
    const raw=String(value??"").trim();
    // Anki supplies the actual interval. Preserve its upper bound, don't round it.
    const short=raw.replace(/[\u2066-\u2069]/g,"").match(/^<\s*(\d+(?:[.,]\d+)?\s*(?:초|분|시간|일|주|개월|년))$/);
    return short?short[1]+" 미만":raw;
}
function ratingBar(q){
    if(q.mode==="exam")return examGrades();
    if(q.mode==="drill"){
        return `<div class="grades practice">${button("pass","계속 연습","right","outline")}${button("learned","모름 표시 해제","check","primary")}</div>`;
    }
    const labels=["다시","어려움","알맞음","쉬움"];
    return `<div class="grades" role="group" aria-label="복습 평가">${labels.map((label,i)=>{
        const time=q.options?.intervals===false?"":reviewInterval(q.choices?.[i]);
        return `<button class="grade g${i+1}" data-cmd="rate" data-rate="${i+1}" aria-keyshortcuts="${i+1}">
            <span>${label}<kbd aria-hidden="true">${i+1}</kbd></span>${time?`<strong>${h(time)}</strong>`:""}</button>`;
    }).join("")}</div>`;
}
function displayReview(q){
    stopMedia();
    if(q.done){
        const n=state.runs;
        const wasDrill=state.queue?.drill;
        const deck=q.counts?.deck||state.queue?.deck||"";
        usePage("done",`<div class="finish"><i>${ico("check",34)}</i>
            <h1>${n?`${count(n)}회 ${wasDrill?"연습":"학습"} 완료`:wasDrill?"연습할 카드가 없습니다":"지금 복습할 카드는 없습니다"}</h1>
            <p>${h(finishMessage(q,wasDrill))}</p>
            <div class="flex wrap gap">${q.counts&&!q.counts.filtered&&(q.counts.new||q.counts.review)?button("extend","오늘 더 공부하기","plus","outline",`data-id="${deck}"`):""}${n&&q.undo&&!wasDrill?button("undoReview","마지막 답변 취소","undo","outline"):""}${button("exam","다시 복습","sync","outline",`data-group="${wasDrill?"unknown":n?"today":"seen"}" data-deck="${deck}"`)}${button("home","오늘의 학습","arrow","primary")}</div></div>`,false);
        return;
    }
    state.review=q;
    usePage("review",`<div class="review-top"><div class="flex gap">${button("home","나가기","left","subtle")}</div>
      <span title="${h(deckPath(q.card.deck))}">${h(deckPath(q.card.deck))}</span><div class="flex">
      ${q.mode==="review"?small("undoReview",q.undo||"실행 취소","undo","",q.undo?"":"disabled"):""}
      ${small("mute",state.mute?"소리 켜기":"음소거",state.mute?"mute":"volume")}${small("fullscreen","전체 화면 (F11)","expand")}${small("help","단축키","keyboard")}</div></div>
      <div class="review-body"><div class="review-label">${queueBar(q)}<span class="flex gap review-actions">${q.mode==="review"&&q.options?.timer?'<span id="elapsed" role="timer">0:00</span>':""}${autoSwitch(q)}<span id="marker"></span></span></div>
       <article class="sheet"><div class="face-wrap"></div>
        ${q.expected!==null?`<div class="type-answer"><input id="typed" autocomplete="off" spellcheck="false" aria-label="내 답" placeholder="정답을 입력하고 Enter" dir="auto"/></div>`:""}
       </article>
       <div id="grades"><button class="show-answer" data-cmd="answer">정답 보기 <kbd>Space</kbd></button></div>
      </div>`,false);
    updateMarker();drawFace(q,main);timeReview(q,true);pauseOnLimit(q);
}
function flip(){
    if(state.preview){
        state.preview.shown=!state.preview.shown;
        one("[data-cmd=flip] span",dlg).textContent=state.preview.shown?"앞면":"뒷면";
        drawFace(state.preview,dlg);
        return;
    }
    const q=state.review;
    if(!q||q.shown)return;
    q.shown=true;q.flippedAt=performance.now();
    if(q.mode==="exam")examFlip();
    if(q.expected!==null){
        const actual=one("#typed").value;q.given=actual;
        const normalized=t=>t.normalize("NFC").trim().replace(/\s+/g," ");
        one(".type-answer").innerHTML=`<div class="typed-result">${ico(normalized(actual)===normalized(q.expected)?"check":"info")}<span>내 답　${h(actual||"—")}</span><b>정답　${h(q.expected)}</b></div>`;
    }
    drawFace(q,main);timeReview(q,false);
    if(q.expected!==null)compareTyped(q,q.given);
    one("#grades").innerHTML=ratingBar(q);
    one("#grades button")?.blur();
    main.focus({preventScroll:true});
}
async function learn(params){
    if(dlg.open)closeDialog();
    newSession();state.runs=0;state.queue=params;
    displayReview(await api("start",params));
}
async function grade(rating,mastered=false){
    const q=state.review;
    if(!q?.shown)return;
    const result=await api("answer",{token:q.token,rating,mastered});
    state.runs++;displayReview(result);
}

function resource(icon,title,desc,action,buttonText){
    return `<div class="resource"><i class="badge">${ico(icon,20)}</i><div><h3>${h(title)}</h3>${desc?`<p>${h(desc)}</p>`:""}</div>${button(action,buttonText,"","outline sm",`aria-label="${h(title)} ${h(buttonText)}"`)}</div>`;
}
function files(){
    const p=state.book.profile;
    usePage("files",head("파일 관리")+
        `<div class="panel file-info">${formatProfile(p)}<p>현재 미디어 폴더</p>
         <div class="between flex gap"><details class="path-detail"><summary>${h(p.name)} / collection.media</summary><code dir="ltr">${h(p.media)}</code></details>${small("reveal","미디어 폴더 열기","folder")}</div></div>
        <div class="panel resources">
        ${resource("arrowIn","Anki 덱 가져오기",".apkg 파일에서 복습 기록과 미디어까지 가져옵니다. 기존 노트는 유지합니다.","import","파일 선택")}
        ${resource("file","표 가져오기","CSV, TSV, TXT의 열을 노트 필드와 태그에 연결","tableIn","파일 선택")}
        ${resource("decks","카드 양식","누락된 글꼴과 미디어","styleFiles","파일 확인")}
        ${resource("image","미디어 가져오기","다른 collection.media 폴더에서 새 파일만 복사합니다.","media","폴더 선택")}
        ${resource("arrowOut","모든 덱 내보내기",".apkg 파일에 태그, 학습 기록, 미디어 포함","export","내보내기")}
        ${resource("arrowOut","표로 내보내기","덱별 노트 또는 카드 앞뒷면을 TSV로 저장","tableOut","내보내기")}
        ${state.book.live?"":resource("decks","서재 전체 백업",".colpkg 파일에 카드, 복습 기록, 덱 설정, 미디어 포함","tableBackup","백업")}
        ${resource("clock","열기 전 복구본","미디어 파일 제외","recovery","폴더 열기")}
        </div>`);
}
async function styleFiles(){
    const refs=await api("styleFiles",{iris:state.page==="iris"});
    const lost=refs.filter(f=>!f.present);
    const rows=[...lost,...refs.filter(f=>f.present)].map(f=>`<li>
        <span class="${f.present?"present":"missing-file"}">${ico(f.present?"check":"info",15)}${f.present?"확인":"없음"}</span>
        <div><strong>${h(f.name)}</strong><small>${f.models.map(h).join(", ")}</small></div></li>`).join("");
    modal("styleFiles",lost.length?`누락된 양식 파일 ${count(lost.length)}개`:"양식 파일 확인",`
       <p class="file-path">${h(state.book.profile.media)}</p>
       ${lost.length?'<p>Anki에서 미디어를 동기화하거나 원본 폴더를 선택하세요.</p>':""}
       ${rows?`<ul class="style-files">${rows}</ul>`:"<p>별도 파일을 쓰는 양식이 없습니다.</p>"}`,
       button("cancel","닫기","","outline")+(lost.length?button("missingMedia","누락 파일 가져오기","arrowIn","primary"):""));
}
async function importMedia(missing=false){
    const p=await api("mediaPlan",{missing,iris:state.page==="iris"});
    if(!p)return;
    const countLabel=`${count(p.count)}개 가져오기`;
    const body=`<p class="file-path">${h(p.folder)}</p><div class="figures">
        <div><small>복사할 파일</small><strong>${count(p.count)}개</strong></div>
        <div><small>합계</small><strong>${count(Math.ceil(p.bytes/1024/1024*10)/10)} MB</strong></div></div>
        <p class="tip">동일 파일 ${count(p.same)}개  /  이름 충돌 ${count(p.conflicts)}개  /  그 외 제외 ${count(p.skipped)}개</p>
        ${p.names.length?`<p class="tip">기존 파일을 유지합니다.<br>${p.names.map(h).join("<br>")}</p>`:""}
        ${p.skipped?`<p class="tip">하위 폴더, 링크, 100MB 초과 파일, 빈 파일과 지원하지 않는 형식은 제외합니다.</p>`:""}`;
    if(!p.count){
        modal("none","새 파일이 없습니다",body,button("cancel","닫기","","outline"));return;
    }
    confirmBox(missing?"누락 파일 가져오기":"미디어 가져오기",body,countLabel,async()=>{
        state.stopImport=false;
        modal("importing","미디어 복사 중",`<p id="progressLabel" role="status">0 / ${count(p.count)}</p><progress value="0" max="${p.count}"></progress>`,
            button("cancel","복사 중단","","outline"));
        let r;
        while(!state.stopImport){
            r=await api("mediaApply",{token:p.token});
            one("#progressLabel",dlg).textContent=`${count(r.processed)} / ${count(r.count)}`;
            one("progress",dlg).value=r.processed;
            if(r.done)break;
        }
        if(state.page==="iris")await irisAssets();
        modal("importDone",r?.done?"가져오기 완료":"가져오기 중단",
          `<p>${count(r?.copied||0)}개를 복사했습니다.</p>
          ${r?.errors?`<p class="tip">저장할 수 없는 파일 ${count(r.errors)}개<br>${r.names.map(h).join("<br>")}</p>`:""}
          ${r?.renamed?`<p class="tip">Anki에서 파일 이름 ${count(r.renamed)}개를 조정했습니다.</p>`:""}`,button("cancel","확인","","primary"));
    },"arrowIn");
}
function linkSetup(){
    modal("linkSetup","Anki와 함께 쓰기",
        `<p><b>AnkiWeb 동기화</b>에서 <b>Anki로 동기화</b>를 누르면 Memoria Link를 자동으로 설치합니다.</p>
        <h3>직접 설치</h3>
        <ol class="link-steps">
        <li>Anki에서 <b>도구 → 확장 프로그램 → 파일에서 설치</b>를 선택하세요.</li>
        <li>설치 폴더의 <b>Memoria-Link.ankiaddon</b>을 선택한 뒤 Anki를 다시 시작하세요.</li>
        <li>Memoria에서 <b>다시 찾기</b>를 누르고 ‘Anki 연결’이 표시된 서재를 여세요.</li>
        </ol>`,button("cancel","닫기","","outline")+button("linkFolder","설치 폴더 열기","folder","primary"));
}
let liveTimer=0;
function watchLink(){
    clearTimeout(liveTimer);
    const current=state.book;
    if(!current?.live||document.hidden)return;
    const check=async()=>{
        if(document.hidden||state.book?.session!==current.session||!state.book?.live)return;
        try{
            if(!state.busy&&!operationCount&&!dlg.open&&["home","unknown","browse","stats","tools","files"].includes(state.page)){
                const rev=await api("liveRevision");
                if(!state.busy&&!dlg.open&&state.book===current&&rev!==current.generation){
                    await run(async()=>{
                        if(state.page==="stats")await stats();
                        else if(["browse","unknown"].includes(state.page))await browse({...state.filter},state.page==="unknown");
                        else await redraw();
                    });
                }
            }
        }catch(e){
            if(state.book===current&&!dlg.open&&e.code!=="inuse"){
                if(e.code==="link")return fail(e);
            }
        }
        if(current===state.book)liveTimer=setTimeout(check,5200);
    };
    liveTimer=setTimeout(check,300);
}
window.addEventListener("focus",watchLink);
document.addEventListener("visibilitychange",watchLink);

function pickSyncLibrary(){
    const home=state.home;
    const rows=home.libraries.map(p=>`<button class="profile-entry" data-cmd="syncOpen" data-id="${h(p.id)}">
        ${formatProfile(p)}${ico("right",16)}</button>`).join("");
    modal("pickSync","동기화할 서재 선택",`${rows?`<div class="recent listbox">${rows}</div>`:""}
        <label class="field">새 서재 이름<input id="syncName" maxlength="48" placeholder="내 서재" autocomplete="off"></label>`,
        button("cancel","취소","","subtle")+button("syncNew","새 서재로 연결","plus","primary"),"",rows?"[data-cmd=syncOpen]":"#syncName");
}
async function syncPage(){
    const p=state.book.profile;
    const header=head("AnkiWeb 동기화",button("sync","다시 확인","sync","outline sm"));
    let info;
    try{info=await api("syncInfo");}
    catch(e){
        usePage("sync",header+`<div class="panel handoff sync-panel">${formatProfile(p)}
            <p>연결 상태를 확인하지 못했습니다.</p></div>`);
        throw e;
    }
    const canLink=info.link||info.install||info.update;
    const action=!info.available?"Anki 설치 안내":info.busy?"동기화 중":
        info.manual?"서재 닫기":canLink?"Anki로 동기화":"Anki 열기";
    const description=info.custom?"이 프로필은 별도 동기화 서버를 사용합니다.":
        !info.available?"PC 서재를 동기화하려면 Windows용 Anki가 필요합니다.":
        info.busy?"Anki에서 동기화가 끝나면 다시 확인하세요.":
        info.manual?"이 서재를 닫고 Anki에서 같은 프로필을 여세요.":
        info.blocked?"기존 확장 프로그램은 그대로 둡니다. Anki에서 직접 동기화하세요.":
        info.install?"첫 동기화 시 Anki에 Memoria Link를 설치합니다.":
        info.update?"동기화를 시작할 때 Anki의 Memoria Link를 업데이트합니다.":
        info.connected?"현재 Anki 계정을 사용합니다.":
        info.link?"로그인은 Anki에서 진행합니다.":
        "Anki에서 같은 프로필을 열고 동기화 버튼을 누르세요.";
    const last=info.lastSync?new Date(info.lastSync).toLocaleString("ko-KR",{dateStyle:"medium",timeStyle:"short"}):"기록 없음";
    const link=info.live?"연결됨":info.blocked?"확인 필요":info.update?"업데이트 예정":info.link?"설치됨":info.install?"자동 설치":"수동 동기화";
    usePage("sync",header+`<section class="panel handoff sync-panel">
        ${formatProfile(p)}
        <dl class="sync-meta">
            <div><dt>마지막 서재 동기화</dt><dd>${h(last)}</dd></div>
            <div><dt>Memoria Link</dt><dd>${link}</dd></div>
        </dl>
        <p>${description}</p>
        <div class="flex wrap gap sync-actions">
          ${info.custom?"":button("syncStart",action,canLink?"sync":"arrow","primary",info.busy?"disabled":"")}
          ${info.install||info.update?button("syncManual","Anki만 열기","arrow","outline"):""}
          ${info.live?button("export","덱 내보내기","arrowOut","outline"):button("tableBackup","전체 백업","arrowOut","outline")}
        </div>
        <p class="sync-notice">${ico("info",16)}전체 동기화 시 올리면 AnkiWeb의 서재를, 내려받으면 이 PC의 서재를 덮어씁니다.</p>
    </section>`);
}
async function syncStart(autoLink=true){
    const profile=state.book.profile;
    try{
        const reply=await api("sync",{autoLink,openDialog:autoLink});
        waitingSync(reply);
    }catch(e){
        if(e.code==="manual"){
            confirmBox("직접 연결한 프로필",`<p>${h(e.message)}</p>${formatProfile(profile)}`,"서재 닫기",async()=>{
                await api("close");closeDialog();waitingSync({profile,launched:false});
            });
        }else if(e.code==="anki"){
            modal("noAnki","Anki 설치",`<p>Windows용 Anki를 설치한 뒤 다시 시도하세요.</p>
            <p class="tip">https://apps.ankiweb.net/</p>`,button("cancel","닫기","","primary"));
        }else throw e;
    }
}
let handoverTimer;
function waitingSync(reply){
    const p=reply.profile;
    clearTimeout(liveTimer);irisStopWatch();state.book=null;state.final=reply;
    usePage("handover",`<div class="welcome">
       <h1>${reply.live?"Anki에 요청했습니다":reply.launched?"Anki에서 계속하기":"서재를 닫았습니다"}</h1>
       <div class="panel handoff">${formatProfile(p)}
        <div class="handover-status" role="status" id="syncMessage"></div>
        ${reply.token?button("syncCheck","AnkiConnect로 요청","sync","outline sm","hidden"):""}
        <p class="tip" id="syncTip"></p>
       </div><div class="flex gap">${button("resume","서재 다시 열기","arrow","primary")}${button("reload","다른 서재","","outline")}</div>
       </div>`,false);
    if(reply.auto){
        syncMessage(reply.live?"syncing":"waiting");
        handoverTimer=setTimeout(()=>watchAnki(reply),380);
    }else syncMessage(reply.live?"sent":"manual");
}
const syncProgressText={
    waiting:"Anki 여는 중", busy:"Anki 작업이 끝나기를 기다리는 중",
    login:"Anki에서 로그인하세요.", syncing:"서재 동기화 중", media:"미디어 동기화 중",
};
function syncMessage(status){
    const target=one("#syncMessage");
    if(!target||target.dataset.status===status)return;
    target.dataset.status=status;
    const manual=status==="manual"||status==="mismatch";
    const pending=Object.hasOwn(syncProgressText,status);
    const check=one("[data-cmd=syncCheck]");
    if(check)check.hidden=!manual;
    one("[data-cmd=resume]").disabled=pending;
    one("#syncTip").textContent=pending?"동기화가 끝나면 이 서재를 다시 엽니다.":
        status==="cancelled"||status==="complete"?"":"미디어 동기화가 끝나면 서재를 다시 여세요. Memoria Link가 없으면 Anki를 먼저 종료하세요.";
    if(pending){
        target.innerHTML=`<span class="loading-label"><i></i>${syncProgressText[status]}</span>`;
    }else if(manual){
        target.innerHTML=`${status==="mismatch"?"다른 프로필이 열려 있습니다. ":""}Anki에서 위 프로필을 열고 <kbd>Y</kbd>를 눌러 로그인하거나 동기화하세요.`;
    }else{
        target.textContent=status==="sent"?"Anki에서 로그인과 동기화를 진행하세요.":
            status==="cancelled"?"동기화를 취소했습니다.":status==="complete"?"동기화를 마쳤습니다.":
            "동기화 결과를 확인하지 못했습니다. Anki에서 진행 상황을 확인하세요.";
    }
}
async function watchAnki(reply){
    if(state.final!==reply||state.page!=="handover")return;
    if(state.busy||operationCount){
        handoverTimer=setTimeout(()=>watchAnki(reply),500);return;
    }
    let status;
    try{({status}=await api("syncWait",{token:reply.token}));}
    catch{status="check";}
    if(state.final!==reply||state.page!=="handover")return;
    syncMessage(status);
    if(Object.hasOwn(syncProgressText,status)){
        handoverTimer=setTimeout(()=>watchAnki(reply),status==="waiting"?550:900);
    }else if(status==="complete"&&!state.busy&&!dlg.open){
        await run(async()=>{
            await openLibrary(reply.profile.id);
            if(state.book?.profile.id===reply.profile.id)notify("동기화를 마쳤습니다.");
        },"서재 불러오는 중");
    }
}
async function checkSync(){
    const reply=await api("syncCheck",{token:state.final.token});
    syncMessage(reply.status);
    if(reply.status==="manual")one("#syncMessage").textContent="AnkiConnect에 연결할 수 없습니다. Anki에서 Y를 눌러 주세요.";
}
async function stats(){
    await refresh(true);
    const {days}=await api("statistics");
    const n=days.reduce((v,d)=>v+d.count,0);
    const again=days.reduce((v,d)=>v+d.again,0);
    const seconds=days.reduce((v,d)=>v+d.seconds,0);
    const peak=Math.max(...days.map(d=>d.count),1);
    const data=days.map((d,i)=>{
        const date=new Date(d.day+"T12:00:00");
        return `<div class="day ${i===6?"today":""}" title="${h(d.day)}  /  ${count(d.count)}회  /  다시 ${count(d.again)}회">
          <strong>${count(d.count)}</strong><div class="pole"><i style="height:${100*d.count/peak}%"></i></div>
          <span>${date.getMonth()+1}.${date.getDate()}</span><small>${"일월화수목금토"[date.getDay()]}</small></div>`;
    }).join("");
    usePage("stats",head("학습 기록","","최근 7일")+
      `<div class="numbers">${[["카드 학습",`${count(n)}회`],["다시",`${count(again)}회`],["학습 시간",seconds<60?`${Math.round(seconds)}초`:`${count(Math.floor(seconds/60))}분`]].map(([title,value])=>`<div class="panel"><small>${title}</small><strong>${value}</strong></div>`).join("")}</div>
       <div class="panel chart"><h2>날짜별 학습 횟수</h2><div class="poles">${data}</div></div>
       <div class="flex gap wrap">${button("miss","틀린 카드 보기","right","outline")}${button("unknown","모르는 단어","mark","outline")}</div>`);
}

function ankiCredits(){
    // Names selected for Anki's own About dialog (26.11, qt/aqt/about.py).
    const contributors=[
        "AMBOSS MD Inc.",
        "Aaron Harsh",
        "Abdo",
        "Adnane Taghi",
        "Akash Reddy",
        "Alan Du",
        "Alex Fraser",
        "Andreas Klauer",
        "Andrew Wright",
        "Anon_0000",
        "Antoine Q.",
        "Aristotelis P.",
        "Arman High",
        "Arthur Milchior",
        "Asuka Minato",
        "Ben Nguyen",
        "Bernhard Ibertsberger",
        "Bilolbek Normuminov",
        "Brayan Oliveira",
        "C. van Rooyen",
        "Carlos Duarte",
        "Cenaris Mori",
        "Charlene Barina",
        "Christian Krause",
        "Christian Rusche",
        "Christos Longros",
        "Daniel Vieira Memoria10X",
        "Danika_Dakika",
        "Dave Druelinger",
        "David Culley",
        "David Smith",
        "Dmitry Mikheev",
        "Dotan Cohen",
        "Edgar Benavent Català",
        "Emilio Wuerges",
        "Emmanuel Jarri",
        "Erez Volk",
        "Eros Cardoso",
        "Evandro Coan",
        "Frank Harper",
        "Gregor Skumavc",
        "Gregory Abrasaldo",
        "Guillem Palau Salvà",
        "Gustavo Costa",
        "Gustavo Sales",
        "H. Mijail",
        "Harvey Randall (hnvy)",
        "Henrik Enggaard Hansen",
        "Henrik Giesel",
        "Hikaru Yoshiga",
        "Houssam Salem",
        "Ian Lewis",
        "Ian Samir Yep Manzano",
        "Ijgnd",
        "Immanuel Asmus",
        "Iroiro",
        "Jarrett Ye",
        "Jarvik7",
        "Jin Eun-Deok",
        "Jo Nakashima",
        "Johanna Lindh",
        "Joseph Lorimer",
        "Julien Baley",
        "Junseo Park",
        "Jussi Määttä",
        "Kieran Black",
        "Kieran Clancy",
        "LaC",
        "Laurent Steffan",
        "Luc Mcgrady",
        "Luca Ban",
        "Lucas Scharenbroch",
        "Luciano Esposito",
        "Luka Warren",
        "Marcelo Vasconcelos",
        "Marco Giancotti",
        "Marcus Rubeus",
        "Mari Egami",
        "Mark Wilbur",
        "Market345",
        "Marko Sisovic",
        "Mateusz Wojewoda",
        "Matthew Duggan",
        "Matthew Holtz",
        "Matthias Metelka",
        "Meelis Vasser",
        "Michael Jürges",
        "Michael Keppler",
        "Michael Montague",
        "Michael Penkov",
        "Michal Čadil",
        "Morteza Salehi",
        "Mukunda Madhav Dey",
        "Mumtaz Hajjo Alrifai",
        "Nathanael Law",
        "Nguyễn Hào Khôi",
        "Nicholas Flint",
        "Nick Cook",
        "Niklas Laxström",
        "Norbert Nagold",
        "Ole Guldberg",
        "Pcsl88",
        "Petr Michalec",
        "Piotr Kubowicz",
        "Rai (Michael Pokorny)",
        "Richard Colley",
        "Roland Sieker",
        "RumovZ",
        "Sagiv Marzini",
        "Samson Melamed",
        "Sergio Quintero",
        "Silja Ijas",
        "Snezana Lukic",
        "Soren Bjornstad",
        "Stefaan De Pooter",
        "Susanna Björverud",
        "Sylvain Durand",
        "Tacutu",
        "Taylor Obyen",
        "Thomas Kahn",
        "Timm Preetz",
        "Timo Paulssen",
        "Tobias Predel",
        "Tuncay Kaptan",
        "Ursus",
        "Valerie Enfys",
        "Victor Suba",
        "Volker Jansen",
        "Volodymyr Goncharenko",
        "Xtru",
        "Yoonchae Lee",
        "Yuki",
        "Zhanibek Rassululy",
        "hafatsat anki",
        "ready-research",
        "zjosua",
        "Ádám Szegi",
        "余时行",
        "叶峻峣",
        "学习骇客",
        "赵金鹏",
        "黃文龍",
        "🦙 (siid)"
    ];
    usePage("credits",head("Anki 제작진",button("license","라이선스","file","outline sm")+button("notices","출처","info","outline sm"))+
      `<div class="panel credits-book">
        <header><div><p>ANKI ${h(state.home.engine||"26.11")}</p><h2>Damien Elmes</h2><span>Anki 개발</span></div>
            <div class="credit-star" aria-hidden="true">${ico("spark",58,true)}</div></header>
        <div class="credit-names">
            <h3>함께 만든 사람들</h3>
            <ul>${contributors.map(name=>`<li>${h(name)}</li>`).join("")}</ul>
            <p>그 밖에 개발과 번역, 사용자 지원에 참여한 모든 분께 감사드립니다.</p>
        </div>
        <footer><p>© Anki Software, LLC and contributors</p>
            <p>GNU Affero General Public License v3.0 or later</p>
            <p>github.com/ankitects/anki</p></footer>
      </div>`);
}
function about(){
    modal("about","Calix Memoria",`<div class="flex gap"><img src="memoria.svg" width="48" height="48" alt="">
      <div><h3>Lutein Studio</h3><small>Windows  /  Anki ${h(state.home?.engine||"26.11")}  /  AGPL-3.0</small></div></div>
      <p>Memoria는 Lutein Studio가 독립적으로 개발한 학습 프로그램입니다. AnkiWeb 동기화에는 공식 Anki가 필요합니다.</p>
      <p class="tip">사용자 카드의 외부 콘텐츠와 스크립트는 실행하지 않습니다. 특수 템플릿과 추가 기능은 Anki에서 확인하세요.</p>
      <p class="tip">소스 코드　https://github.com/luttechan/Calix<br>공식 Anki　https://apps.ankiweb.net/</p>`,
      button("notices","구성 요소와 출처","file","outline sm")+button("license","라이선스","","outline sm")+button("cancel","닫기","","primary sm"));
}
function help(){
    const entries=[["Ctrl+K","카드 탐색"],["/","검색창으로 이동"],["Ctrl+N","새 카드"],["Ctrl+Enter","카드 저장"],["Ctrl+Z","실행 취소"],["M","모름 표시 전환"],["R","다시 듣기"],["Space","정답 보기 또는 알맞음"],["1  2  3  4","다시, 어려움, 알맞음, 쉬움"],["F11","전체 화면"],["Esc","닫기  /  학습 종료"]];
    modal("help","단축키",`<div class="shortcuts">${entries.map(([a,b])=>`<div><span>${b}</span><kbd>${a}</kbd></div>`).join("")}</div>`,button("cancel","확인","","primary"));
}

function cancel(){
    if(state.modal==="importing"){state.stopImport=true;return;}
    if((state.modal==="edit"&&state.draft?.dirty)||toolDirty()){
        const box=one(".modal-error",dlg);
        box.innerHTML="변경 내용을 저장하지 않고 닫을까요? "+button("resumeEdit","계속 편집","","outline sm")+" "+button("discard","저장 안 함","","danger sm");
        box.hidden=false;box.scrollIntoView({block:"nearest"});
        one("[data-cmd=resumeEdit]",box).focus({preventScroll:true});
        return;
    }
    closeDialog();
}
async function act(cmd, data={}){
    const id=data.id;
    if(["flip","answer","pass","learned","rate","examYes","examNo"].includes(cmd)
        &&one(".card-face",state.preview?dlg:main)?.inert){
        one("[data-cmd=retryFace]",state.preview?dlg:main)?.focus();
        return;
    }
    if(cmd.startsWith("table"))return tableCommand(cmd,id);
    if(cmd.startsWith("mask"))return maskCommand(cmd);
    if(cmd==="format")return formatSelection(Number(data.idx),data.type);
    if(cmd.startsWith("batch"))return batchCmd(cmd,data);
    if(cmd.startsWith("iris"))return irisCmd(cmd,data);
    if(cmd==="foldDeck")return foldDeck(id);
    if(cmd==="deckCards"||cmd==="deckSlice")return deckCards(id,cmd==="deckSlice"?data.offset||"0":undefined);
    if(cmd==="restoreField")return restoreField(Number(data.idx));
    if(cmd==="deckAdd")return editor(null,null,id);
    if(cmd==="tools"){await refresh(true);return toolsPage();}
    if(cmd.startsWith("studio"))return studioCmd(cmd,data);
    if(cmd.startsWith("exam")||cmd.startsWith("repeat"))return examCmd(cmd,data);
    switch(cmd){
        case "cancel":return cancel();
        case "resumeEdit":{
            one(".modal-error",dlg).hidden=true;
            one("textarea:not(:disabled),[contenteditable=true],input:not(:disabled),select:not(:disabled)",dlg)?.focus();
            return;
        }
        case "discard":return closeDialog();
        case "dismiss":one("#message").hidden=true;return;
        case "confirm":{const callback=state.confirm;if(callback)await callback();return;}
        case "pickSync":return pickSyncLibrary();
        case "syncOpen":return openLibrary(id,null,true);
        case "syncNew":{
            const name=one("#syncName").value.trim();
            if(!name)throw new Error("서재 이름을 입력하세요.");
            return openLibrary(null,name,true);
        }
        case "syncManual":return syncStart(false);
        case "open":case "resume":return openLibrary(id||state.final.profile.id);
        case "otherPc":return otherPc();
        case "startAnki":return api("startAnki");
        case "rescan":closeDialog();return start();
        case "otherFolder":closeDialog();return act("chooseFolder");
        case "linkSetup":return linkSetup();
        case "linkFolder":return api("linkFolder");
        case "reload":return start();
        case "chooseFile":case "chooseFolder":{
            const p=await api(cmd);
            if(!p)return;
            if(p.profiles){
                const all=[...p.profiles,...state.home.libraries.filter(l=>!p.profiles.some(v=>v.id===l.id))];
                await start({...state.home,libraries:all});return;
            }
            if(!state.home.libraries.some(l=>l.id===p.id))state.home.libraries.unshift(p);
            return openLibrary(p.id);
        }
        case "switch":{
            const home=await api("close");
            return start(home);
        }
        case "fullRestore":case "newLibrary":case "deckNew":return createForm(cmd);
        case "rename":state.rename=id;return createForm(cmd,state.book.decks.find(d=>d.id===id).short);
        case "nameSave":{
            const name=one("#name").value.trim();
            if(!name)throw new Error("이름을 입력하세요.");
            if(state.modal==="newLibrary"||state.modal==="fullRestore")return openLibrary(null,name);
            if(state.modal==="rename")await api("deckRename",{deck:state.rename,name:deckTitle("name")});
            else await api("deckCreate",{name:deckTitle("name")});
            closeDialog();return today();
        }
        case "home":await refresh(true);return today(false);
        case "browse":return browse();
        case "unknown":return browse({},true);
        case "miss":return browse({filter:"miss"});
        case "deck":return browse({deck:id});
        case "stats":return stats();
        case "sync":return syncPage();
        case "syncStart":return syncStart();
        case "syncCheck":return checkSync();
        case "about":return about();
        case "credits":return ankiCredits();
        case "help":return help();
        case "files":return files();
        case "license":case "notices":case "recovery":case "reveal":return api(cmd);
        case "import":{
            confirmBox("Anki 덱 가져오기","<p>새 노트와 미디어를 추가합니다. 기존 노트는 덮어쓰지 않습니다.</p><p class='tip'>가져오기는 실행 취소할 수 없습니다.</p>","파일 선택",async()=>{
                const r=await api("importPackage");
                if(!r)return;
                closeDialog();
                await today();notify(`새 카드 ${count(r.count)}장 추가`);
            },"arrowIn");return;
        }
        case "export":{
            const r=await api("exportPackage");
            if(r)notify(`저장한 파일　${r.name}`);
            return;
        }
        case "media":return importMedia();
        case "styleFiles":return styleFiles();
        case "missingMedia":return importMedia(true);
        case "advanced":{
            const f=state.filter;
            f.advanced=!f.advanced;
            one("#advanced").setAttribute("aria-pressed",f.advanced);
            one("#field").hidden=f.advanced;
            one("#needle").placeholder=f.advanced?"예: deck:영어 is:due":"단어나 뜻으로 찾기";
            one("#needle").focus();inputSearch();return;
        }
        case "searchReset":return clearSearch();
        case "retrySearch":return query();
        case "prev":case "next":{
            state.filter.offset=Math.max(0,state.filter.offset+(cmd==="prev"?-1:1)*state.list.limit);
            await query();main.scrollTop=0;return;
        }
        case "resetSel":resetSelection();return drawSelection();
        case "allSel":state.whole=true;return drawSelection();
        case "star":return mark({ids:[id]},!state.list.items.find(row=>row.id===id).unknown);
        case "mark":case "clearMark":return mark(selectParams(),cmd!=="clearMark"&&state.page!=="unknown");
        case "actions":return actionSheet();
        case "flag":await api("flag",{...selectParams(),flag:Number(data.flag)});return redraw();
        case "postpone":return postponeForm();
        case "days":one("#days").value=data.days;updateDays();return;
        case "previewDelay":return plan("postpone",{days:one("#days").value});
        case "move":
            modal("move","다른 덱으로 이동",`<label class="field">옮길 덱<select id="dest">${deckOptions(state.book.current,false,true)}</select></label>`,
              button("cancel","취소","","subtle")+button("dest","확인","right","primary"),"","#dest");return;
        case "dest":return plan("move",{deck:one("#dest").value});
        case "delete":case "suspend":case "restore":case "bury":case "unbury":return plan(cmd);
        case "undo":case "redo":await api(cmd);return redraw();
        case "preview":return preview(id);
        case "retryFace":return drawFace(state.preview||state.review,state.preview?dlg:main);
        case "flip":case "answer":return flip();
        case "add":return editor();
        case "edit":
            if(!id)throw new Error("수정할 카드를 다시 선택하세요.");
            return editor(id,null,null,data.fieldIndex||0);
        case "html":return toMarkup(Number(data.idx));
        case "attach":return attach(Number(data.idx));
        case "cloze":return cloze();
        case "save":case "saveMore":return saveNote(cmd==="saveMore");
        case "saveDuplicate":return saveNote(data.more==="true",true);
        case "confirmTypeLoss":return saveNote(false,false,true);
        case "reviewMapping":{
            const box=one(".field-mapping");
            box.open=true;one("summary",box).focus();
            box.scrollIntoView({block:"start"});return;
        }
        case "prefs":return preferenceForm();
        case "prefsSave":return preferenceSave();
        case "extend":return moreToday(id);
        case "extendSave":return extendToday();
        case "autoAdvance":return chooseAdvance();
        case "endSession":closeDialog();return today();
        case "cardHistory":return cardHistory(id,Number(data.offset)||0);
        case "study":return learn({deck:id});
        case "drill":{
            const list=await api("search",{...state.filter,offset:0});
            if(!list.total)return notify("연습할 카드가 없습니다.");
            return learn({drill:true,search:{...state.filter},count:list.total,allMatches:true});
        }
        case "practiceSel":{
            const args=selectParams();
            const selected={...args,drill:true};
            return learn(selected);
        }
        case "markReview":return mark({ids:[state.review.card.id]},!state.review.card.unknown,true);
        case "replay":return replay();
        case "mute":
            state.mute=!state.mute;
            for(const frame of all(".card-face"))cardSignal(frame,"mute",state.mute);
            one("[data-cmd=mute]").outerHTML=small("mute",state.mute?"소리 켜기":"음소거",state.mute?"mute":"volume");
            return replay();
        case "undoReview":{
            const reply=await api("undo",{review:true});
            if(!state.review?.markUndone)state.runs=Math.max(0,state.runs-1);displayReview(reply);return;
        }
        case "pass":case "learned":return grade(3,cmd==="learned");
        case "rate":return grade(Number(data.rate));
        case "fullscreen":return win.setFullscreen(!await win.isFullscreen());
    }
}
function updateDays(){
    for(const b of all("[data-days]"))b.setAttribute("aria-pressed",b.dataset.days===one("#days").value);
}
function selectPage(checked){
    if(!checked && state.whole)resetSelection();
    for(const row of state.list.items)checked?state.selected.add(row.id):state.selected.delete(row.id);
    drawSelection();
}
function toggleSelection(box){
    if(state.whole){
        state.whole=false;
        state.selected=new Set(state.list.items.map(r=>r.id));
        if(state.list.total>state.list.items.length)notify("현재 페이지의 선택만 유지했습니다.");
    }
    if(box.checked)state.selected.add(box.dataset.pick);
    else state.selected.delete(box.dataset.pick);
    drawSelection();
}
document.addEventListener("change",event=>{
    const el=event.target;
    if(el.id==="theme"){
        const mode=el.value;
        setTheme(mode);api("theme",{mode}).catch(fail);
    }else if(el.id==="noteDeck"){
        showDeckPath();updateEditorDirty();
    }else if(el.matches("[data-map-field]")){
        remapField(Number(el.dataset.mapField),Number(el.value));
    }else if(el.id==="noteType"){
        const deck=one("#noteDeck").value,value=el.value;
        el.value=state.draft.model;
        if(state.draft.id){
            if(value!==state.draft.model)run(()=>switchExistingType(value),commandLabel("changeType"));
            return;
        }
        if(state.draft.dirty){
            const box=one(".modal-error",dlg);
            box.hidden=false;
            box.innerHTML="유형을 바꾸면 작성한 내용이 사라집니다. "+button("changeType","유형 변경","","outline sm",`data-id="${h(value)}"`);
            box.scrollIntoView({block:"nearest"});
        }else run(()=>editor(null,value,deck));
    }else if(el.id==="checkall")selectPage(el.checked);
    else if(el.dataset.pick)toggleSelection(el);
    else if(["field","deckFilter","kind"].includes(el.id))inputSearch();
});
document.addEventListener("input",event=>{
    const el=event.target;
    if(el.id==="needle"){if(!event.isComposing)inputSearch();return;}
    if(el.id==="days")updateDays();
    if(el.id==="deck-search")filterBranches(el.value);
    if(dlg.open&&state.modal==="edit"&&el.id!=="fieldJump"){
        if(el.matches("textarea[data-index]"))fieldChanged(Number(el.dataset.index));
        else if(el.id==="tags")updateEditorDirty();
        else if(!el.matches("select"))state.draft.dirty=true;
        one(".modal-error",dlg).hidden=true;
    }
});
document.addEventListener("compositionend",e=>{if(e.target.id==="needle")inputSearch();});
document.addEventListener("click",event=>{
    const el=event.target.closest("button");
    if(!el||el.disabled)return;
    if(el.dataset.light){
        const action=el.dataset.light;
        if(action==="minimize")win.minimize();
        else if(action==="close")win.close();
        else win.toggleMaximize();
        return;
    }
    const cmd=el.dataset.cmd;
    if(!cmd)return;
    if(cmd==="cancel"&&state.modal==="importing"){state.stopImport=true;return;}
    if(cmd==="changeType"){run(()=>editor(null,el.dataset.id,one("#noteDeck").value),commandLabel(cmd));return;}
    if(cmd==="edit"&&event.target.closest(".secondary-text")){
        run(()=>act(cmd,{id:el.dataset.id,fieldIndex:1}),commandLabel(cmd));
        return;
    }
    run(()=>act(cmd,el.dataset),commandLabel(cmd));
});
dlg.addEventListener("cancel",e=>{
    e.preventDefault();
    if(!state.busy||state.modal==="importing")cancel();
});
document.addEventListener("keydown",e=>{
    if(!entry.hidden){e.preventDefault();return;}
    if(e.isComposing||e.altKey||e.keyCode===229)return;
    const control=e.ctrlKey||e.metaKey;
    const edit=e.target.matches("input,select,textarea,[contenteditable]");
    const key=e.key.toLowerCase();
    let cmd="",data={};
    if(dlg.open){
        if(state.modal==="edit"&&control&&e.shiftKey&&e.code==="KeyC")cmd="cloze";
        else if(state.modal==="edit"&&control&&!e.shiftKey&&(key==="enter"||e.code==="KeyS"))cmd="save";
        else if(key==="enter"&&e.target.id==="toolName")cmd="studioCopySave";
        else if(key==="enter"&&control&&tool)cmd=one(".modal-bottom .primary",dlg)?.dataset.cmd;
        else if(key==="enter"&&e.target.id==="name")cmd="nameSave";
        else if(key==="enter"&&e.target.id==="days")cmd="previewDelay";
        else if(key===" "&&state.preview&&!e.target.matches("button"))cmd="flip";
    }else if(key==="f11")cmd="fullscreen";
    else if(key==="escape"){
        if(state.page==="review"&&state.review?.mode==="exam"||state.page==="done"&&one("[data-cmd=examExit]"))cmd="examExit";
        else if(state.page==="review"||state.page==="done")cmd="home";
        else if(selectedCountSafe())cmd="resetSel";
    }else if(key==="enter"&&["typed","examInput"].includes(e.target.id))cmd="answer";
    else if(edit)return;
    else if(state.page==="review"){
        const q=state.review;
        if(q.mode==="exam"&&q.shown&&!control&&(key==="1"||key==="2"))cmd=key==="1"?"examNo":"examYes";
        else if(q.mode==="exam"&&control&&e.code==="KeyZ"&&q.meter.answered)cmd="examUndo";
        else if(e.code==="KeyM"&&!control)cmd="markReview";
        else if(e.code==="KeyR"&&!control)cmd="replay";
        else if(e.code==="KeyZ"&&control&&q.mode==="review")cmd="undoReview";
        else if([" ","enter"].includes(key)&&!e.target.matches("button")){
            if(!q.shown)cmd="answer";
            else if(q.mode!=="exam"){cmd=q.mode==="review"?"rate":"pass";data.rate=3;}
        }else if(!control&&q.shown&&/^[1-4]$/.test(key)&&q.mode==="review"){cmd="rate";data.rate=key;}
    }else if(state.book){
        if(control&&e.code==="KeyK"){e.preventDefault();run(async()=>{await browse();one("#needle").focus();},commandLabel("browse"));return;}
        if(control&&e.code==="KeyN")cmd="add";
        if(control&&e.code==="KeyZ")cmd="undo";
        if(control&&e.code==="KeyY")cmd="redo";
        if(key==="/"&&one("#needle")){e.preventDefault();one("#needle").focus();return;}
        if(control&&e.code==="KeyA"&&one("#checkall")&&!one("#results").inert){e.preventDefault();selectPage(true);return;}
    }
    if(cmd){e.preventDefault();if(!e.repeat)run(()=>act(cmd,data),commandLabel(cmd));}
});
function selectedCountSafe(){return state.list&&one("#selection")&&selectedCount();}
window.addEventListener("beforeunload",stopMedia);
win.onCloseRequested(e=>{
    if(state.appClosing)return;
    if(state.modal==="importing"||state.busy){
        e.preventDefault();
        if(state.modal==="importing")state.stopImport=true;
        else notify("작업이 끝나면 닫을 수 있습니다.");
        return;
    }
    if(state.draft?.dirty||toolDirty()){
        e.preventDefault();
        cancel();
    }
});
run(async()=>{
    try{await start();}
    catch(e){startupError(e?.message||String(e));}
},"서재 불러오는 중");
