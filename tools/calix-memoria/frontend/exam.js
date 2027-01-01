"use strict";
const examGroups={seen:"공부한 카드",today:"오늘 공부",ahead:"다음 복습 전",miss:"7일간 오답",unknown:"모르는 단어",week:"최근 7일",due:"복습 예정",all:"모든 카드",new:"새 카드"};
const examDefaults=()=>({deck:"",group:"seen",q:"",field:"",offset:0,includeHidden:false,limit:0,goal:1,shuffle:true,
    reverse:false,typed:false,ids:new Set(),result:null,question:null,written:"",repeat:null,returnPage:"exam"});
const exam=examDefaults();
function resetExam(){clearTimeout(examTimer);examGeneration++;Object.assign(exam,examDefaults());}
let examTimer,examGeneration=0;
function toggled(value){return value?" checked":"";}
function pickOption(values,selected){return Object.entries(values).map(([key,title])=>opt(key,title,String(selected))).join("");}
function examQuery(){
    const {deck,group,q,field,includeHidden,offset}=exam;
    return {deck,group,q,field,includeHidden,offset};
}
function optionBox(id,title,body){
    return `<label class="field"><span>${h(title)}</span><select id="${id}">${body}</select></label>`;
}
function tickbox(id,title,value,detail=""){
    return `<label class="tick"><input type="checkbox" id="${id}"${toggled(value)}><span>${h(title)}${detail?`<small>${h(detail)}</small>`:""}</span></label>`;
}
async function examPage(data={}){
    if(dlg.open)closeDialog();
    await refresh();
    if(data.deck!==undefined||data.group!==undefined){
        Object.assign(exam,{deck:data.deck||"",group:data.group||"seen",q:"",field:"",includeHidden:false,offset:0});
        exam.ids.clear();
    }
    if(exam.deck&&!state.book.decks.some(d=>d.id===exam.deck))exam.deck="";
    exam.returnPage="exam";
    const fields=[...new Set(state.book.models.flatMap(m=>m.fields))];
    if(!fields.includes(exam.field))exam.field="";
    const groupList=["seen","today","ahead","miss","unknown","all"];
    usePage("exam",head("다시 복습",button("examSetup","시험 모드","study","primary"),"정규 복습일은 그대로 유지됩니다")+
       `<div class="panel redo-controls"><div class="banks">
        <div class="flex wrap gap">${groupList.map(k=>button("examTab",examGroups[k],"","chip",`data-key="${k}" aria-pressed="${k===exam.group}"`)).join("")}
        <select id="examMore" aria-label="추가 범위">${opt("","다른 범위","")}${pickOption({week:"최근 7일",due:"복습 예정",new:"새 카드"},exam.group)}</select></div>
        <div class="bank-search">
        <select id="examDeck" aria-label="덱">${deckOptions(exam.deck,true)}</select>
        <select id="examField" aria-label="검색 필드">${opt("","전체 필드",exam.field)}${fields.map(f=>opt(f,fieldLabel(f,fields),exam.field)).join("")}</select>
        <label class="mini-search">${ico("search",15)}<input type="search" autocomplete="off" id="examSearch" aria-label="연습 카드 검색" placeholder="단어 또는 뜻" maxlength="1800" value="${h(exam.q)}"></label></div>
        </div><div class="bank-footer">${tickbox("examHidden","숨긴 카드와 보류한 카드 포함",exam.includeHidden)}<div class="flex gap" id="examSelection"></div></div></div>
        <span id="examCount" class="sr-only" role="status"></span><div id="examList" aria-busy="true"></div>`);
    await examList();
}
function examSelection(){
    const target=one("#examSelection");
    if(!target)return;
    const n=exam.ids.size||exam.result?.total||0;
    target.innerHTML=`${exam.ids.size?button("examClear","선택 해제","","subtle sm"):""}
      ${button("repeatNow",`${exam.ids.size?"선택 ":""}${count(n)}장 연습`,"play","outline sm",n?"":"disabled")}`;
    const check=one("#examCheck");
    if(check){
        const n=exam.result.items.filter(i=>exam.ids.has(i.id)).length;
        check.checked=n===exam.result.items.length;
        check.indeterminate=!!n&&!check.checked;
    }
    for(const el of all("[data-exam-pick]"))el.checked=exam.ids.has(el.dataset.examPick);
    one("[data-cmd=examSetup]").disabled=!n;
}
function emptyBank(){
    const searched=exam.q.trim()||exam.field;
    const title=searched?"검색 결과 없음":exam.group==="today"?"오늘 학습한 카드 없음":
        exam.group==="seen"?"학습한 카드 없음":exam.group==="miss"?"최근 7일간 오답 없음":
        exam.group==="unknown"?"모름으로 표시한 카드 없음":"이 범위에 카드 없음";
    const action=searched?button("examReset","검색 초기화","sync","outline"):
        exam.group!=="all"?button("examAll","모든 카드 보기","right","outline"):
        exam.deck?button("examDecks","모든 덱 보기","decks","outline"):
        !exam.includeHidden?button("examHiddenCards","숨긴 카드와 보류한 카드 포함","eye","outline"):button("add","카드 추가","plus","outline");
    return `<div class="empty">${ico(searched?"search":"decks",32)}<h2>${title}</h2>${action}</div>`;
}
function paintBank(){
    const {total,items,limit,offset}=exam.result;
    const parent=one("#examList");
    if(!parent)return;
    parent.innerHTML=`<div class="bank-caption"><strong>${h(examGroups[exam.group])} <b>${count(total)}장</b></strong>
       ${total>limit?`<div class="flex gap">${small("examPrev","이전 페이지","left","",offset?"":"disabled")}
       ${count(offset+1)}–${count(offset+items.length)} ${small("examNext","다음 페이지","right","",offset+limit>=total?"disabled":"")}</div>`:""}
       </div>`+
       (total?`<div class="panel exam-table"><div class="exam-row exam-titles">
        <input type="checkbox" id="examCheck" aria-label="현재 페이지 선택"><span>앞면</span><span>마지막 학습</span><span>정규 복습</span><span></span></div>
       ${items.map(i=>`<div class="exam-row">
        <input type="checkbox" data-exam-pick="${i.id}" aria-label="${h(i.first||"카드")} 선택"${toggled(exam.ids.has(i.id))}>
        <button class="exam-front" title="${h(i.first)}" data-id="${i.id}" data-cmd="preview">
            <strong>${i.unknown?ico("mark",14,"solidIcon"):""}${h(i.first||"카드 보기")}</strong>
            <small>${h(deckPath(i.deck))}${i.lapses?", 오답 "+count(i.lapses):""}</small>
        </button>
        <span>${h(i.last||"—")}</span><span>${h(dueLabel(i))}</span>
        ${small("repeatOne","이 카드만 반복","play","dim",`data-id="${i.id}"`)}</div>`).join("")}</div>`:
        emptyBank());
    one("#examCount").textContent=`${examGroups[exam.group]} ${count(total)}장`;
    examSelection();
}
async function examList(){
    const parent=one("#examList"), selection=one("#examSelection");
    if(!parent)return;
    const id=++examGeneration;
    const current=()=>id===examGeneration&&parent.isConnected;
    parent.inert=true;
    selection.inert=true;
    parent.setAttribute("aria-busy","true");
    one("[data-cmd=examSetup]").disabled=true;
    try{
        const result=await api("examList",examQuery());
        if(!current())return;
        exam.result=result;
        paintBank();
    }catch(e){
        if(!current())return;
        exam.result=null;
        selection.replaceChildren();
        parent.innerHTML=`<div class="empty"><p role="alert">${h(e?.message||"카드를 불러오지 못했습니다.")}</p>${button("examRetry","다시 검색","sync","outline")}</div>`;
    }finally{
        if(current()){
            parent.inert=false;
            selection.inert=false;
            parent.removeAttribute("aria-busy");
            selection.removeAttribute("aria-busy");
        }
    }
}
function changeBank(delay=0){
    exam.ids.clear();exam.offset=0;examGeneration++;
    clearTimeout(examTimer);
    const parent=one("#examList"), selection=one("#examSelection");
    if(!parent)return;
    parent.inert=true;
    parent.setAttribute("aria-busy","true");
    selection.inert=true;
    selection.setAttribute("aria-busy","true");
    one("[data-cmd=examSetup]").disabled=true;
    examTimer=setTimeout(()=>{if(parent.isConnected)examList().catch(fail);},delay);
}
function examSetup(){
    const size=exam.ids.size||exam.result.total;
    modal("examSetup","시험 모드",
    `<div class="session-blurb"><i class="badge violet">${ico("study",22)}</i>
     <div><strong>${h(deckPath(state.book.decks.find(d=>d.id===exam.deck)?.name||"모든 덱"))}</strong>
     <p>${exam.ids.size?"직접 고른 카드":h(examGroups[exam.group])}  /  ${count(size)}장</p></div></div>
     <div class="two">
       ${optionBox("examLimit","한 번에",opt(0,"전부",exam.limit)+[10,20,30,50,100].filter(n=>n<size).map(n=>opt(n,n+"장",exam.limit)).join(""))}
       ${optionBox("examGoal","통과 기준",pickOption({1:"한 번 맞히기",2:"연속 2회 정답",3:"연속 3회 정답"},exam.goal))}
     </div>
     <div class="exam-checks">${tickbox("examShuffle","순서 섞기",exam.shuffle)}
       ${tickbox("examTyped","답을 입력한 뒤 직접 채점",exam.typed)}
       ${tickbox("examReverse","뜻을 보고 단어 떠올리기",exam.reverse,"두 번째 필드가 있는 기본 카드만 뒤집습니다.")}
     </div><p class="tip">시험 결과는 복습일과 FSRS에 반영되지 않습니다.</p>`,
     button("cancel","취소","","subtle")+button("examGo","시작","play","primary"));
}
async function goExam(id,custom){
    if(custom){
        exam.limit=Number(one("#examLimit").value);
        exam.goal=Number(one("#examGoal").value);
        for(const k of ["Shuffle","Typed","Reverse"])exam[k.toLowerCase()]=one("#exam"+k).checked;
    }
    const params={...examQuery(),count:exam.result.total,ids:id?[id]:[...exam.ids],
      ...(custom?{limit:exam.limit,goal:exam.goal,shuffle:exam.shuffle,reverse:exam.reverse,typed:exam.typed}:{})};
    await showExam(await api("examStart",params));
}

function showExam(q){
    if(dlg.open)closeDialog();
    const m=q.meter;
    exam.question=q;exam.written="";
    if(q.done){
        const passed=m.total-m.missed;
        usePage("done",`<div class="finish exam-summary"><i>${ico("check",35)}</i>
        <p class="kicker">${count(m.round)}회차  /  복습 일정 유지</p>
        <h1>${count(m.total)}장 중 ${count(passed)}장 정답</h1>
        <div class="progress-bar"><i style="width:${100*passed/m.total}%"></i></div>
        ${m.unfinished?`<p>${m.goal>1?"연속 "+m.goal+"회 정답까지 ":""}남은 카드 ${count(m.unfinished)}장</p>`:""}
        <div class="flex wrap gap">${m.missed?button("examWrong",`틀린 ${count(m.missed)}장만`,"sync","primary"):""}
        ${m.unfinished&&m.unfinished!==m.missed?button("examNextRound","남은 카드 계속","play",m.missed?"outline":"primary"):""}
        ${button("examAllAgain","전부 다시","sync",m.unfinished?"outline":"primary")}</div>
        <div class="flex gap">${button("examUndo","마지막 답 취소","undo","subtle sm") }${button("examExit","목록으로","left","subtle sm")}</div>
        </div>`,false);
        return;
    }
    displayReview(q);
    const back=one(".review-top [data-cmd=home]");
    back.dataset.cmd="examExit";
    const caption=one(".review-label>span");
    caption.innerHTML=`<span class="exam-caption">${m.round}회차  /  ${count(m.answered+1)} / ${count(m.total)} ${m.goal>1?"  /  연속 "+q.streak+"/"+m.goal:""}${q.standardSide?"  /  기본 방향":""}</span>`;
    const start=one(".review-top .flex");
    start.insertAdjacentHTML("beforeend",small("examUndo","직전 답 취소","undo","",m.answered?"":"disabled"));
    if(m.typed&&q.expected===null){
        one(".sheet").insertAdjacentHTML("beforeend",`<div class="type-answer"><input autocomplete="off" id="examInput" dir="auto" aria-label="내 답" placeholder="답을 적고 Enter"></div>`);
        one("#examInput").focus({preventScroll:true});
    }
}
function examFlip(){
    const reply=one("#examInput");
    if(reply){
        exam.written=reply.value;
        reply.parentElement.innerHTML=`<div class="typed-result"><span>내 답　${h(exam.written||"—")}</span></div>`;
    }
}
function examGrades(){
    return `<div class="grades practice" role="group" aria-label="시험 채점">
        <button type="button" class="btn outline" data-cmd="examNo" aria-keyshortcuts="1">오답 <kbd aria-hidden="true">1</kbd></button>
        <button type="button" class="btn primary" data-cmd="examYes" aria-keyshortcuts="2">정답 <kbd aria-hidden="true">2</kbd></button>
    </div>`;
}
async function examCmd(cmd,data){
    switch(cmd){
        case "exam":return examPage(data);
        case "examReset":
            exam.q=exam.field="";
            one("#examField").value="";
            one("#examSearch").value="";
            one("#examSearch").focus();
            return changeBank();
        case "examRetry":return examList();
        case "examDecks":exam.deck="";one("#examDeck").value="";return changeBank();
        case "examHiddenCards":exam.includeHidden=one("#examHidden").checked=true;return changeBank();
        case "examAll":return examCmd("examTab",{key:"all"});
        case "examTab":exam.group=data.key;one("#examMore").value="";
            all("[data-cmd=examTab]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.key===exam.group));return changeBank();
        case "examSetup":return examSetup();
        case "examClear":exam.ids.clear();return examSelection();
        case "examPrev":case "examNext":
            exam.offset=Math.max(0,exam.offset+exam.result.limit*(cmd==="examNext"?1:-1));
            await examList();one("#examList")?.scrollIntoView({block:"nearest"});return;
        case "examGo":case "repeatNow":case "repeatOne":return goExam(data.id,cmd==="examGo");
        case "examYes":case "examNo":
            if(!state.review?.shown||state.review.mode!=="exam")return;
            return showExam(await api("examGrade",{token:state.review.token,correct:cmd==="examYes"}));
        case "examExit":await api("examEnd");return examPage();
        case "examUndo":return showExam(await api("examUndo"));
        case "examAllAgain":case "examNextRound":case "examWrong":
            return showExam(await api("examAgain",{kind:cmd==="examWrong"?"wrong":cmd==="examAllAgain"?"all":"next"}));
    }
}
document.addEventListener("input",e=>{
    if(e.target.id==="examSearch"&&!e.isComposing){exam.q=e.target.value;changeBank(220);}
});
document.addEventListener("compositionend",e=>{
    if(e.target.id==="examSearch"){exam.q=e.target.value;changeBank(90);}
});
document.addEventListener("change",e=>{
    const el=e.target;
    if(el.dataset.examPick){
        if(el.checked)exam.ids.add(el.dataset.examPick);else exam.ids.delete(el.dataset.examPick);
        examSelection();
    }else if(el.id==="examCheck"){
        for(const i of exam.result.items)el.checked?exam.ids.add(i.id):exam.ids.delete(i.id);
        examSelection();
    }else if(el.id==="examMore"){
        if(!el.value){el.value=exam.group;return;}
        exam.group=el.value;
        all("[data-cmd=examTab]").forEach(b=>b.setAttribute("aria-pressed","false"));changeBank();
    }else if(["examDeck","examField","examHidden"].includes(el.id)){
        exam.deck=one("#examDeck").value;exam.field=one("#examField").value;exam.includeHidden=one("#examHidden").checked;
        changeBank();
    }
});
