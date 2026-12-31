"use strict";

const batchNames = {
    addTags:"태그 추가",removeTags:"태그 삭제",replaceField:"찾아서 바꾸기",
    forget:"처음부터 다시 학습",reposition:"새 카드 순서 변경",setDue:"복습일 지정"
};
function fieldPicker(name){
    const fields=[...new Set(state.book.models.flatMap(m=>m.fields))];
    const chosen=name||state.filter?.field||fields[0];
    return optionBox("targetField","필드",fields.map(s=>opt(s,fieldNames[s]?fieldNames[s]+"  /  "+s:s,chosen)).join(""));
}
function batchForm(action){
    let body="", focus="";
    if(action==="addTags"||action==="removeTags"){
        body=formText("태그","batchTags","",'autocomplete="off" maxlength="8192" placeholder="기말고사 어려운단어"')+
            hint(action==="addTags"?"여러 태그는 띄어쓰기로 구분합니다.":"하위 태그도 함께 지워집니다.");
        focus="#batchTags";
    }else if(action==="replaceField"){
        body=fieldPicker()+formText("찾을 내용","findValue","",'maxlength="512"')+formText("바꿀 내용","replaceValue","",'maxlength="4096"')+
            tickbox("caseSensitive","대소문자 구분",true)+hint("선택한 필드의 원문에서 찾습니다. HTML 태그와 파일 이름도 바뀔 수 있습니다.");
        focus="#findValue";
    }else if(action==="setDue"){
        body=formText("며칠 뒤에 볼까요?","targetDay","0",'type="number" min="0" max="36500"')+
          hint("오늘은 0, 내일은 1입니다. 새 카드도 복습 카드로 바뀝니다.")+
          tickbox("newInterval","복습 간격도 같은 일수로 변경",false);
        focus="#targetDay";
    }else if(action==="reposition"){
        body=toolGrid(formText("시작 번호","firstNew","1",'type="number" min="0" max="99999999"'),
            formText("번호 간격","stepNew","1",'type="number" min="1" max="100000"'))+
            tickbox("shuffleNew","순서 섞기",false)+tickbox("moveNew","뒤에 있는 다른 카드도 순서대로 밀기",false);
        focus="#firstNew";
    }else if(action==="forget"){
        body=hint("학습 중인 카드와 복습 카드를 새 카드로 돌립니다. 이전 평가 내역은 남습니다.")+
            tickbox("originalOrder","원래 위치로 복원",true)+tickbox("resetStats","복습 횟수와 잊은 횟수 초기화",false);
    }else return;
    modal("batch",batchNames[action],`<div class="settings-flow">${body}</div>`,
        toolClose()+button("batchCheck","대상 확인","right","primary",`data-action="${action}"`),"",focus);
}
async function checkBatch(action){
    const values={
        tags:one("#batchTags")?.value,field:one("#targetField")?.value,
        source:one("#findValue")?.value,target:one("#replaceValue")?.value,case:one("#caseSensitive")?.checked,
        days:one("#targetDay")?.value,resetInterval:one("#newInterval")?.checked,
        start:one("#firstNew")?.value,step:one("#stepNew")?.value,
        random:one("#shuffleNew")?.checked,shift:one("#moveNew")?.checked,
        resetCounts:one("#resetStats")?.checked,original:one("#originalOrder")?.checked
    };
    const r=await api("plan",{...selectParams(),action,...values});
    if(!r.count)throw new Error("변경할 항목이 없습니다.");
    const n=r.unit==="notes"?`노트 ${count(r.count)}개`:`카드 ${count(r.count)}장`;
    let text="";
    if(r.tags){
        text=`<div class="batch-diff"><strong>${h(deckPath(r.tags))}</strong></div>`;
        if(r.children?.length)text+=hint("함께 삭제할 하위 태그 예시　"+r.children.map(deckPath).join(", "));
    }else if(action==="replaceField"){
        text=`<p>필드　${h(r.field)}　/　${count(r.hits)}곳</p><div class="batch-diff">${r.samples.map(([a,b])=>
            `<div><del dir="auto">${h(a)}</del>${ico("arrow",16)}<ins dir="auto">${h(b)||"빈칸"}</ins></div>`).join("")}</div>`;
    }else if(action==="setDue"){
        text=`<p>복습일　<strong>${h(r.date)}</strong></p>`+
            hint("학습 중이거나 아직 보지 않은 카드도 복습 단계로 넘어갑니다."+(r.reset?" 기존 복습 간격을 초기화합니다.":""));
    }else if(action==="reposition"){
        text=hint(`${count(r.start)}번부터 ${count(r.step)}씩 ${r.random?"무작위로 ":""}배치합니다.`+(r.shift?" 다른 카드도 밀립니다.":""));
    }else if(action==="forget"){
        text=hint(r.reset?"새 카드로 되돌리고 복습 횟수와 잊은 횟수를 초기화합니다.":"새 카드로 되돌립니다. 복습 횟수는 유지합니다.");
    }
    text=`<p>선택한 ${count(r.selected)}장 중 <b>${n}</b>${r.unit==="notes"?"를":"을"} 변경합니다.</p>`+text+
        (r.unit==="notes"?hint("같은 노트에서 만든 다른 카드에도 반영됩니다."):"")+hint("변경 직후 실행 취소할 수 있습니다.");
    const destructive=["removeTags","forget"].includes(action)||action==="replaceField"&&!r.target;
    confirmBox(batchNames[action],text,"변경",async()=>{
        const updated=await api("apply",{token:r.token});await redraw();
        notify(`${batchNames[action]}  /  ${count(updated.count)}${r.unit==="notes"?"개":"장"}`);
    },"check",destructive);
}
function duplicateForm(){
    modal("duplicates","중복 노트 찾기",`<div class="settings-flow">${fieldPicker()}
        ${optionBox("dupeDeck","덱",deckOptions("",true))}
        ${hint("선택한 필드의 내용이 같은 노트를 묶어 보여 줍니다.")}</div>`,
        toolClose()+button("batchFind","찾기","search","primary"));
}
async function showDuplicates(offset=0){
    const field=one("#targetField").value,deck=one("#dupeDeck").value;
    const result=await api("duplicates",{field,where:{deck},offset});
    const end=offset+result.items.length;
    const pager=(label,index,disabled)=>button("batchFind",label,"","subtle sm",`data-offset="${index}" ${disabled?"disabled":""}`);
    one("#dupes")?.remove();
    const view=document.createElement("section");
    view.id="dupes";
    view.innerHTML=`<h3>${count(result.total)}묶음　/　노트 ${count(result.notes)}개</h3>`+
        result.items.map((item,i)=>`<div class="dupe-row"><span dir="auto">${h(item.text||"빈칸")}</span>
            <small>${count(item.count)}개</small>${item.query?button("batchList","카드 보기","right","outline sm",`data-idx="${i}"`):"<small>덱을 좁혀 주세요.</small>"}</div>`).join("")+
        (result.total>result.page?`<div class="flex between">${pager("이전",offset-result.page,!offset)}<span>${offset+1} ~ ${end}</span>${pager("다음",end,end>=result.total)}</div>`:"");
    view.queries=result.items.map(item=>item.query);
    const body=one(".modal-body",dlg);
    body.insertBefore(view,one(".modal-error",dlg));
    body.scrollTop=0;
}
async function batchCmd(cmd,data){
    if(cmd==="batchEdit")return batchForm(data.action);
    if(cmd==="batchCheck")return checkBatch(data.action);
    if(cmd==="batchDuplicates")return duplicateForm();
    if(cmd==="batchFind")return showDuplicates(Number(data.offset)||0);
    if(cmd==="batchList"){
        const q=one("#dupes").queries[Number(data.idx)];
        if(q){closeDialog();return browse({q,advanced:true});}
    }
}
